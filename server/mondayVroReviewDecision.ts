import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "./db";
import { getMondayApiToken, MondayClient, type MondayBoardColumn } from "./mondayClient";
import { mondaySourceRecordKey } from "./mondayWebhookProcessor";
import { storage } from "./storage";
import { VRO_ONTOLOGY_VERSION } from "@shared/vroOntology";
import { opportunityGatekeeperCaptureSchema, type OpportunityGatekeeperCapture } from "@shared/opportunityGatekeeper";
import { appendVroSourceProjections, type MondayGraphProjection } from "./vroTemporalGraph";

export const MONDAY_VRO_REVIEW_OUTCOME_COLUMN = "VRO Human Review Outcome";
export const MONDAY_VRO_REVIEW_NOTE_COLUMN = "VRO Human Review Note";

export type MondayVroReviewDecisionSync =
  | {
      status: "synced";
      message: string;
      decisionSyncStatus: "synced";
      graphProjectionStatus: "succeeded" | "not_required";
    }
  | {
      status: "failed";
      message: string;
      decisionSyncStatus: "pending" | "failed" | "synced";
      graphProjectionStatus: "pending" | "failed" | "succeeded" | "not_required";
    };

export function resolveMondayVroReviewDecisionColumns(columns: MondayBoardColumn[]) {
  const outcome = columns.filter(column => column.title === MONDAY_VRO_REVIEW_OUTCOME_COLUMN);
  const note = columns.filter(column => column.title === MONDAY_VRO_REVIEW_NOTE_COLUMN);
  if (outcome.length !== 1 || outcome[0].type !== "text") {
    throw new Error(`Monday board must have exactly one text column named "${MONDAY_VRO_REVIEW_OUTCOME_COLUMN}".`);
  }
  if (note.length !== 1 || note[0].type !== "long_text") {
    throw new Error(`Monday board must have exactly one long_text column named "${MONDAY_VRO_REVIEW_NOTE_COLUMN}".`);
  }
  return { outcomeColumnId: outcome[0].id, noteColumnId: note[0].id };
}

export function mondayReviewSourceRevisionMatches(
  reviewedAt: string | null | undefined,
  currentUpdatedAt: string | null | undefined,
  alreadyMirrored: boolean,
): boolean {
  if (alreadyMirrored) return true;
  if (!reviewedAt || !currentUpdatedAt) return false;
  const reviewed = Date.parse(reviewedAt);
  const current = Date.parse(currentUpdatedAt);
  return Number.isFinite(reviewed) && Number.isFinite(current) && reviewed === current;
}

function adapterMapsReviewBoard(configuration: string | null, configId: string, boardId: string): boolean {
  try {
    const parsed = JSON.parse(configuration || "{}") as Record<string, unknown>;
    const mapping = parsed.mondayVroMapping as Record<string, unknown> | undefined;
    return mapping?.configId === configId && String(mapping.boardId || "") === boardId;
  } catch {
    return false;
  }
}

function safeErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "Monday returned an unknown error.";
  return message
    .replace(/(authorization|token|api[_ -]?key)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .slice(0, 500);
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`The saved Monday ${label} is malformed.`);
  }
  return value as Record<string, unknown>;
}

function asDate(value: unknown, label: string): Date | null | undefined {
  if (value == null) return value === null ? null : undefined;
  if (typeof value !== "string") throw new Error(`The saved Monday ${label} is not a valid timestamp.`);
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error(`The saved Monday ${label} is not a valid timestamp.`);
  return date;
}

export function validateMondayOpportunityReviewSnapshot(candidateSnapshot: unknown): string[] {
  const errors: string[] = [];
  if (!candidateSnapshot || typeof candidateSnapshot !== "object" || Array.isArray(candidateSnapshot)) {
    return ["The staged Monday submission is malformed."];
  }
  const snapshot = candidateSnapshot as Record<string, unknown>;
  if (snapshot.entityType !== "opportunity") {
    errors.push("Only a mapped Opportunity submission can be approved into the graph.");
  }
  if (!Array.isArray(snapshot.values)) {
    return [...errors, "The staged Monday submission has no mapped field values."];
  }

  const values = new Map<string, unknown>();
  for (const raw of snapshot.values) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const field = (raw as Record<string, unknown>).targetField;
    if (typeof field === "string") values.set(field, (raw as Record<string, unknown>).value);
  }
  for (const [field, label] of [
    ["title", "Opportunity title"],
    ["description", "Basic description"],
    ["businessSegment", "Business Segment"],
    ["opportunityType", "Opportunity Type"],
  ] as const) {
    const value = values.get(field);
    if (typeof value !== "string" || !value.trim()) {
      errors.push(`${label} is required before this submission can be approved.`);
    }
  }
  return errors;
}

export function buildApprovedMondayOpportunityProjection(input: {
  configId: string;
  reviewId: string;
  boardId: string;
  itemId: string;
  itemName: string;
  sourceEventId: string;
  sourceRevision: string;
  mappingVersion: string;
  ontologyVersion: string;
  approvedEntityId: string;
  candidateSnapshot: unknown;
}): MondayGraphProjection {
  const snapshot = asRecord(input.candidateSnapshot, "review snapshot");
  const evidence = asRecord(snapshot.evidence, "review evidence");
  if (!Array.isArray(snapshot.values) || snapshot.values.length === 0) {
    throw new Error("The approved Monday Opportunity has no mapped values to project.");
  }
  const values: MondayGraphProjection["values"] = snapshot.values.map((raw, index) => {
    const value = asRecord(raw, `review value ${index + 1}`);
    if (typeof value.targetField !== "string" || typeof value.sourceColumnId !== "string") {
      throw new Error("The approved Monday Opportunity contains an incomplete mapped value.");
    }
    const factType = value.factType;
    if (factType !== undefined &&
        factType !== "source_annotation" &&
        factType !== "modeled_forecast" &&
        factType !== "agent_output") {
      throw new Error("The approved Monday Opportunity contains an unsupported fact type.");
    }
    return {
      targetField: value.targetField,
      sourceColumnId: value.sourceColumnId,
      ...(typeof value.sourceColumnTitle === "string" ? { sourceColumnTitle: value.sourceColumnTitle } : {}),
      value: value.value,
      ...(factType ? { factType } : {}),
      ...(typeof value.unit === "string" || value.unit === null ? { unit: value.unit } : {}),
      ...(typeof value.currency === "string" || value.currency === null ? { currency: value.currency } : {}),
      ...(typeof value.periodLabel === "string" || value.periodLabel === null ? { periodLabel: value.periodLabel } : {}),
      ...(value.validFrom !== undefined ? { validFrom: asDate(value.validFrom, "effective start") } : {}),
      ...(value.validTo !== undefined ? { validTo: asDate(value.validTo, "effective end") } : {}),
    };
  });
  const relationships: NonNullable<MondayGraphProjection["relationships"]> = [];
  if (snapshot.relationships !== undefined && !Array.isArray(snapshot.relationships)) {
    throw new Error("The approved Monday Opportunity relationships are malformed.");
  }
  for (const [index, raw] of (snapshot.relationships as unknown[] | undefined || []).entries()) {
    const relationship = asRecord(raw, `relationship ${index + 1}`);
    if (typeof relationship.predicate !== "string" ||
        typeof relationship.entityType !== "string" ||
        typeof relationship.entityId !== "string") {
      throw new Error("The approved Monday Opportunity contains an incomplete relationship.");
    }
    if (relationship.direction !== undefined &&
        relationship.direction !== "incoming" && relationship.direction !== "outgoing") {
      throw new Error("The approved Monday Opportunity contains an unsupported relationship direction.");
    }
    relationships.push({
      predicate: relationship.predicate,
      entityType: relationship.entityType,
      entityId: relationship.entityId,
      ...(typeof relationship.displayName === "string" ? { displayName: relationship.displayName } : {}),
      ...(relationship.direction ? { direction: relationship.direction } : {}),
      ...(relationship.referenceOnly === true ? { referenceOnly: true } : {}),
      ...(relationship.validFrom !== undefined ? { validFrom: asDate(relationship.validFrom, "relationship start") } : {}),
      ...(relationship.validTo !== undefined ? { validTo: asDate(relationship.validTo, "relationship end") } : {}),
    });
  }
  return {
    configId: input.configId,
    boardId: input.boardId,
    itemId: input.itemId,
    itemName: input.itemName,
    mappedEntityType: "opportunity",
    mappedEntityId: input.approvedEntityId,
    sourceSystem: "monday",
    sourceRecordKey: mondaySourceRecordKey(input.boardId, input.itemId),
    sourceEventId: input.sourceEventId,
    sourceRevision: input.sourceRevision,
    sourceUpdatedAt: asDate(evidence.sourceUpdatedAt, "source update time") || null,
    mappingVersion: input.mappingVersion,
    ontologyVersion: input.ontologyVersion,
    sourceEvidence: {
      provider: "monday",
      boardId: input.boardId,
      itemId: input.itemId,
      itemName: input.itemName,
      sourceEventId: input.sourceEventId,
      sourceRevision: input.sourceRevision,
      mappingVersion: input.mappingVersion,
      ontologyVersion: input.ontologyVersion,
      reviewId: input.reviewId,
      humanReviewed: true,
    },
    relationships,
    values,
  };
}

function gatekeeperHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function gatekeeperProjectionValue(targetField: string, value: unknown): MondayGraphProjection["values"][number] {
  return {
    targetField,
    sourceColumnId: `gatekeeper:${targetField}`,
    sourceColumnTitle: "VRO Opportunity Gatekeeper",
    value,
    factType: "agent_output",
  };
}

/**
 * Projects only schema-validated advisory output. The node explicitly records
 * that a Monday column supplied it and that native execution was not verified.
 */
export function buildMondayOpportunityGatekeeperProjections(input: {
  configId: string;
  reviewId: string;
  boardId: string;
  itemId: string;
  itemName: string;
  sourceEventId: string;
  sourceRevision: string;
  mappingVersion: string;
  ontologyVersion: string;
  approvedEntityId: string;
  gatekeeperOutput: unknown;
}): MondayGraphProjection[] {
  const captureResult = opportunityGatekeeperCaptureSchema.safeParse(input.gatekeeperOutput);
  if (!captureResult.success || captureResult.data.status !== "validated") return [];
  const capture: OpportunityGatekeeperCapture & { status: "validated" } = captureResult.data;
  const output = capture.output;
  const outputFingerprint = gatekeeperHash(output);
  const runId = `monday-gatekeeper:${input.reviewId}:${outputFingerprint.slice(0, 20)}`;
  const sourceRevision = gatekeeperHash({ sourceRevision: input.sourceRevision, outputFingerprint });
  const capturedAt = new Date(capture.capturedAt);
  const base = {
    configId: input.configId,
    boardId: input.boardId,
    sourceSystem: "monday-vro-advisory",
    sourceEventId: input.sourceEventId,
    sourceRevision,
    sourceUpdatedAt: capturedAt,
    mappingVersion: input.mappingVersion,
    ontologyVersion: input.ontologyVersion || VRO_ONTOLOGY_VERSION,
    factType: "agent_output" as const,
    sourceEvidence: {
      reviewId: input.reviewId,
      boardId: input.boardId,
      itemId: input.itemId,
      sourceEventId: capture.sourceEventId,
      sourceRevision: capture.sourceRevision,
      mappingVersion: capture.mappingVersion,
      sourceColumnId: capture.sourceColumnId,
      sourceColumnTitle: capture.sourceColumnTitle,
      capturedAt: capture.capturedAt,
      skillId: "opportunity-gatekeeper",
      schemaVersion: output.schemaVersion,
      authority: output.authority,
      executionVerified: false,
    },
  };
  const runProjection: MondayGraphProjection = {
    ...base,
    itemId: runId,
    itemName: `Gatekeeper output for ${input.itemName}`,
    sourceRecordKey: `monday-gatekeeper-output:${input.reviewId}:${outputFingerprint}`,
    mappedEntityType: "agent_run",
    mappedEntityId: runId,
    relationships: [{
      predicate: "has_agent_run",
      entityType: "opportunity",
      entityId: input.approvedEntityId,
      displayName: input.itemName,
      direction: "incoming",
    }],
    values: [
      gatekeeperProjectionValue("status", "output_received_unverified"),
      gatekeeperProjectionValue("agent", "Unverified Monday VRO Agent output"),
      gatekeeperProjectionValue("inputReference", capture.sourceRevision),
      gatekeeperProjectionValue("summary", output.summary),
    ],
  };
  const insight = (
    suffix: string,
    title: string,
    description: string,
    kind: string,
    evidenceReferences: string[],
  ): MondayGraphProjection => {
    const id = `${runId}:insight:${suffix}`;
    return {
      ...base,
      itemId: id,
      itemName: title,
      sourceRecordKey: `monday-gatekeeper-insight:${input.reviewId}:${suffix}:${outputFingerprint}`,
      mappedEntityType: "insight",
      mappedEntityId: id,
      relationships: [{
        predicate: "generated_insight",
        entityType: "agent_run",
        entityId: runId,
        displayName: runProjection.itemName,
        direction: "incoming",
      }],
      values: [
        gatekeeperProjectionValue("title", title),
        gatekeeperProjectionValue("description", description),
        gatekeeperProjectionValue("status", "advisory"),
        gatekeeperProjectionValue("kind", kind),
        gatekeeperProjectionValue("evidenceReferences", evidenceReferences),
        gatekeeperProjectionValue("generatedAt", capture.capturedAt),
      ],
    };
  };
  const requiredFieldInsights = output.requiredFieldStates.map(field =>
    insight(
      `field:${field.field}`,
      `Required field: ${field.field}`,
      `State: ${field.state}${field.evidence.length ? `\nEvidence: ${field.evidence.join("; ")}` : ""}`,
      "opportunity_required_field_state",
      field.evidence,
    ));
  const uncertaintyInsights = output.uncertainties.map((uncertainty, index) =>
    insight(`uncertainty:${index + 1}`, `Uncertainty ${index + 1}`, uncertainty, "opportunity_uncertainty", []));
  const strategicFit = insight(
    "strategic-fit",
    output.strategicFit.score === null
      ? "Strategic fit: not scored"
      : `Strategic fit: ${output.strategicFit.score}/5`,
    output.strategicFit.rationale,
    "opportunity_strategic_fit",
    output.strategicFit.evidence,
  );
  const questionProjections: MondayGraphProjection[] = output.followUpQuestions.map((question, index) => {
    const id = `${runId}:question:${index + 1}`;
    return {
      ...base,
      itemId: id,
      itemName: question.question,
      sourceRecordKey: `monday-gatekeeper-question:${input.reviewId}:${index + 1}:${outputFingerprint}`,
      mappedEntityType: "question",
      mappedEntityId: id,
      relationships: [
        { predicate: "asks_question", entityType: "agent_run", entityId: runId, direction: "incoming" as const },
        { predicate: "has_question", entityType: "opportunity", entityId: input.approvedEntityId, direction: "incoming" as const },
      ],
      values: [
        gatekeeperProjectionValue("text", question.question),
        gatekeeperProjectionValue("required", question.required),
        gatekeeperProjectionValue("status", "open"),
        gatekeeperProjectionValue("askedAt", capture.capturedAt),
        gatekeeperProjectionValue("sourceReferences", []),
      ],
    };
  });
  const duplicateProjections: MondayGraphProjection[] = output.duplicateCandidates.map(candidate => {
    const candidateKey = gatekeeperHash(candidate.duplicateCandidateId);
    const id = `${runId}:duplicate:${candidateKey.slice(0, 20)}`;
    return {
      ...base,
      itemId: id,
      itemName: candidate.title,
      sourceRecordKey: `monday-gatekeeper-duplicate:${input.reviewId}:${candidateKey}`,
      mappedEntityType: "duplicate_candidate",
      mappedEntityId: id,
      relationships: [{
        predicate: "identified_duplicate_candidate",
        entityType: "agent_run",
        entityId: runId,
        direction: "incoming",
      }],
      values: [
        gatekeeperProjectionValue("candidateKey", candidate.duplicateCandidateId),
        gatekeeperProjectionValue("kind", "opportunity_duplicate_candidate"),
        gatekeeperProjectionValue("title", candidate.title),
        gatekeeperProjectionValue("description", `${candidate.rationale}\nCoverage: ${candidate.coverageLimit}`),
        gatekeeperProjectionValue("status", "pending_human_review"),
        gatekeeperProjectionValue("reviewState", candidate.reviewState),
        gatekeeperProjectionValue("sourceReferences", candidate.sourceReferences),
      ],
    };
  });
  return [runProjection, ...requiredFieldInsights, strategicFit, ...uncertaintyInsights, ...questionProjections, ...duplicateProjections];
}

export async function syncSavedMondayVroReviewDecision(
  configId: string,
  reviewId: string,
): Promise<MondayVroReviewDecisionSync> {
  const result = await db.execute(sql`
    SELECT board_id, item_id, item_name, source_event_id, source_revision,
      mapping_version, ontology_version, candidate_snapshot, gatekeeper_output, approved_entity_id,
      candidate_snapshot #>> '{evidence,sourceUpdatedAt}' AS source_updated_at,
      status, decision_note, decision_sync_status, graph_projection_status
    FROM monday_vro_opportunity_reviews
    WHERE id=${reviewId} AND config_id=${configId}
  `);
  const review = result.rows[0] as {
    board_id: string;
    item_id: string;
    item_name: string;
    source_event_id: string;
    source_revision: string;
    mapping_version: string;
    ontology_version: string;
    candidate_snapshot: unknown;
    gatekeeper_output: unknown;
    source_updated_at: string | null;
    approved_entity_id: string | null;
    status: string;
    decision_note: string | null;
    decision_sync_status: string;
    graph_projection_status: string;
  } | undefined;
  if (!review) throw new Error("The Monday review was not found in the selected workspace.");
  if (review.status !== "approved" && review.status !== "rejected") {
    throw new Error("Only a saved human approval or rejection can be mirrored to Monday.");
  }
  const graphIsComplete = review.status === "rejected" ||
    review.graph_projection_status === "succeeded" ||
    review.graph_projection_status === "not_required";
  if (review.decision_sync_status === "synced" && graphIsComplete) {
    return {
      status: "synced",
      message: "The human review decision is mirrored to Monday and its graph projection is complete.",
      decisionSyncStatus: "synced",
      graphProjectionStatus: review.graph_projection_status as "succeeded" | "not_required",
    };
  }

  let graphProjectionStatus = review.graph_projection_status;
  let decisionSyncStatus = review.decision_sync_status;
  let graphError: string | null = null;
  let decisionError: string | null = null;

  if (review.status === "approved" &&
      (graphProjectionStatus === "pending" || graphProjectionStatus === "failed")) {
    await db.execute(sql`
      UPDATE monday_vro_opportunity_reviews
      SET graph_projection_status='pending', graph_projection_error=NULL, updated_at=now()
      WHERE id=${reviewId} AND config_id=${configId} AND status='approved'
    `);
    try {
      if (!review.approved_entity_id) throw new Error("The reviewed Opportunity draft is missing its VRO record ID.");
      await appendVroSourceProjections([
        buildApprovedMondayOpportunityProjection({
        configId,
        reviewId,
        boardId: review.board_id,
        itemId: review.item_id,
        itemName: review.item_name,
        sourceEventId: review.source_event_id,
        sourceRevision: review.source_revision,
        mappingVersion: review.mapping_version,
        ontologyVersion: review.ontology_version,
        approvedEntityId: review.approved_entity_id,
        candidateSnapshot: review.candidate_snapshot,
        }),
        ...buildMondayOpportunityGatekeeperProjections({
          configId,
          reviewId,
          boardId: review.board_id,
          itemId: review.item_id,
          itemName: review.item_name,
          sourceEventId: review.source_event_id,
          sourceRevision: review.source_revision,
          mappingVersion: review.mapping_version,
          ontologyVersion: review.ontology_version,
          approvedEntityId: review.approved_entity_id,
          gatekeeperOutput: review.gatekeeper_output,
        }),
      ]);
      await db.execute(sql`
        UPDATE monday_vro_opportunity_reviews
        SET graph_projection_status='succeeded', graph_projection_error=NULL,
          graph_projected_at=now(), updated_at=now()
        WHERE id=${reviewId} AND config_id=${configId} AND status='approved'
      `);
      graphProjectionStatus = "succeeded";
    } catch (error) {
      graphError = safeErrorMessage(error);
      await db.execute(sql`
        UPDATE monday_vro_opportunity_reviews
        SET graph_projection_status='failed', graph_projection_error=${graphError}, updated_at=now()
        WHERE id=${reviewId} AND config_id=${configId} AND status='approved'
      `);
      graphProjectionStatus = "failed";
    }
  }

  if (decisionSyncStatus !== "synced") {
    await db.execute(sql`
      UPDATE monday_vro_opportunity_reviews
      SET decision_sync_status='pending', decision_sync_error=NULL, updated_at=now()
      WHERE id=${reviewId} AND config_id=${configId} AND status IN ('approved', 'rejected')
    `);
    try {
      const adapters = await storage.getMcpAdapters();
      const configuredBoard = adapters.some(adapter =>
        adapter.adapterType === "monday" &&
        adapterMapsReviewBoard(adapter.configuration, configId, review.board_id),
      );
      if (!configuredBoard) {
        throw new Error("The review board is not part of the selected workspace's saved Monday VRO mapping.");
      }
      const token = getMondayApiToken();
      if (!token) throw new Error("The Monday API token is not configured.");
      const client = new MondayClient({ apiKey: token });
      const columns = resolveMondayVroReviewDecisionColumns(await client.getBoardColumns(review.board_id));
      const decision = review.status === "approved" ? "Approved" : "Rejected";
      const note = review.decision_note || "";
      const currentItem = await client.getItem(review.board_id, review.item_id);
      const currentOutcome = currentItem.column_values?.find(column => column.id === columns.outcomeColumnId)?.text || "";
      const currentNote = currentItem.column_values?.find(column => column.id === columns.noteColumnId)?.text || "";
      const alreadyMirrored = currentOutcome === decision && currentNote === note;
      if (!mondayReviewSourceRevisionMatches(review.source_updated_at, currentItem.updated_at, alreadyMirrored)) {
        throw new Error("The Monday source changed after review; the saved decision was not written to the newer item.");
      }
      if (!alreadyMirrored) {
        await client.changeItemColumnValues(review.board_id, review.item_id, {
          [columns.outcomeColumnId]: decision,
          [columns.noteColumnId]: note,
        });
      }
      await db.execute(sql`
        UPDATE monday_vro_opportunity_reviews
        SET decision_sync_status='synced', decision_sync_error=NULL,
          decision_synced_at=now(), updated_at=now()
        WHERE id=${reviewId} AND config_id=${configId} AND status IN ('approved', 'rejected')
      `);
      decisionSyncStatus = "synced";
    } catch (error) {
      decisionError = safeErrorMessage(error);
      await db.execute(sql`
        UPDATE monday_vro_opportunity_reviews
        SET decision_sync_status='failed', decision_sync_error=${decisionError}, updated_at=now()
        WHERE id=${reviewId} AND config_id=${configId} AND status IN ('approved', 'rejected')
      `);
      decisionSyncStatus = "failed";
    }
  }

  const allComplete = decisionSyncStatus === "synced" &&
    (review.status === "rejected" || graphProjectionStatus === "succeeded" || graphProjectionStatus === "not_required");
  if (allComplete) {
    return {
      status: "synced",
      message: "The human review decision is mirrored to Monday and its graph projection is complete.",
      decisionSyncStatus: "synced",
      graphProjectionStatus: graphProjectionStatus as "succeeded" | "not_required",
    };
  }
  const unresolved: string[] = [];
  if (review.status === "approved" && graphProjectionStatus !== "succeeded" && graphProjectionStatus !== "not_required") {
    unresolved.push("the Opportunity graph projection");
  }
  if (decisionSyncStatus !== "synced") unresolved.push("the Monday decision mirror");
  return {
    status: "failed",
    message: `The decision is saved in VRO, but ${unresolved.join(" and ")} still needs attention. Retry from the Monday integration screen.`,
    decisionSyncStatus: decisionSyncStatus === "synced" ? "synced" : "failed",
    graphProjectionStatus: graphProjectionStatus as "pending" | "failed" | "succeeded" | "not_required",
  };
}
