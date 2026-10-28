import assert from "node:assert/strict";
import test from "node:test";
import {
  buildApprovedMondayOpportunityProjection,
  buildMondayOpportunityGatekeeperProjections,
  mondayReviewSourceRevisionMatches,
  resolveMondayVroReviewDecisionColumns,
} from "../server/mondayVroReviewDecision";
import { captureOpportunityGatekeeperOutput } from "@shared/opportunityGatekeeper";

const gatekeeperOutput = {
  schemaVersion: 1,
  authority: "advisory-only",
  summary: "The intake is reviewable, with one field still unresolved.",
  requiredFieldStates: [
    { field: "opportunityTitle", state: "present", evidence: ["Monday item title"] },
    { field: "basicDescription", state: "present", evidence: ["Monday item description"] },
    { field: "businessSegment", state: "unknown", evidence: ["Submitter selected Not sure yet"] },
    { field: "opportunityType", state: "missing", evidence: [] },
  ],
  uncertainties: ["The opportunity type needs owner confirmation."],
  followUpQuestions: [{ question: "Which opportunity type should the owner select?", required: true }],
  duplicateCandidates: [{
    duplicateCandidateId: "existing-opportunity-21",
    title: "Claims automation",
    rationale: "Both records address the same claims intake workflow.",
    coverageLimit: "Compared the saved title and description only.",
    reviewState: "needs_human_review",
    sourceReferences: ["Existing opportunity 21"],
  }],
  strategicFit: {
    score: 4,
    evidence: ["Approved strategy: improve claims service"],
    rationale: "The stated outcome aligns with the supplied claims-service objective.",
  },
};
const gatekeeperSource = {
  executionVerified: false as const,
  sourceColumnId: "agent_findings",
  sourceColumnTitle: "Agent Findings / Evidence",
  sourceEventId: "event-gatekeeper-1",
  sourceRevision: "monday-revision-7",
  mappingVersion: "mapping-v3",
  capturedAt: "2026-10-28T12:00:00.000Z",
};

test("resolves only the dedicated human decision mirror columns", () => {
  const resolved = resolveMondayVroReviewDecisionColumns([
    { id: "ai_status", title: "Pre-validation Status", type: "status" },
    { id: "ai_findings", title: "Agent Findings / Evidence", type: "long_text" },
    { id: "decision", title: "VRO Human Review Outcome", type: "text" },
    { id: "note", title: "VRO Human Review Note", type: "long_text" },
  ]);

  assert.deepEqual(resolved, { outcomeColumnId: "decision", noteColumnId: "note" });
});

test("rejects missing, duplicate, or incompatible human decision columns", () => {
  assert.throws(
    () => resolveMondayVroReviewDecisionColumns([]),
    /exactly one text column named "VRO Human Review Outcome"/,
  );
  assert.throws(
    () => resolveMondayVroReviewDecisionColumns([
      { id: "one", title: "VRO Human Review Outcome", type: "text" },
      { id: "two", title: "VRO Human Review Outcome", type: "text" },
      { id: "note", title: "VRO Human Review Note", type: "long_text" },
    ]),
    /exactly one text column named "VRO Human Review Outcome"/,
  );
  assert.throws(
    () => resolveMondayVroReviewDecisionColumns([
      { id: "outcome", title: "VRO Human Review Outcome", type: "status" },
      { id: "note", title: "VRO Human Review Note", type: "long_text" },
    ]),
    /exactly one text column named "VRO Human Review Outcome"/,
  );
});

test("builds the approved Opportunity graph projection from the reviewed source snapshot", () => {
  const projection = buildApprovedMondayOpportunityProjection({
    configId: "allianz",
    reviewId: "review-1",
    boardId: "board-1",
    itemId: "item-1",
    itemName: "Claims document automation",
    sourceEventId: "event-1",
    sourceRevision: "2026-10-27T12:00:00.000Z",
    mappingVersion: "v2",
    ontologyVersion: "1.0.0",
    approvedEntityId: "vro-opportunity-1",
    candidateSnapshot: {
      values: [{
        targetField: "agentFindings",
        sourceColumnId: "findings",
        sourceColumnTitle: "Agent Findings / Evidence",
        value: "Needs human validation.",
        factType: "agent_output",
      }],
      relationships: [{
        predicate: "in_segment",
        entityType: "business_segment",
        entityId: "segment-1",
        displayName: "Claims",
        referenceOnly: true,
      }],
      evidence: { sourceUpdatedAt: "2026-10-27T12:00:00.000Z" },
    },
  });

  assert.equal(projection.mappedEntityType, "opportunity");
  assert.equal(projection.mappedEntityId, "vro-opportunity-1");
  assert.equal(projection.sourceRecordKey, "monday:board-1:item-1");
  assert.equal(projection.sourceSystem, "monday");
  assert.equal(projection.values[0].factType, "agent_output");
  assert.equal(projection.relationships?.[0].entityId, "segment-1");
  assert.equal(projection.sourceUpdatedAt?.toISOString(), "2026-10-27T12:00:00.000Z");
});

test("only mirrors a decision onto its reviewed source revision, except for idempotent retries", () => {
  const reviewedAt = "2026-10-27T12:00:00.000Z";
  assert.equal(mondayReviewSourceRevisionMatches(reviewedAt, reviewedAt, false), true);
  assert.equal(mondayReviewSourceRevisionMatches(reviewedAt, "2026-10-27T12:01:00.000Z", false), false);
  assert.equal(mondayReviewSourceRevisionMatches(undefined, reviewedAt, false), false);
  assert.equal(mondayReviewSourceRevisionMatches(reviewedAt, "2026-10-27T12:01:00.000Z", true), true);
});

test("captures only strict Gatekeeper JSON and keeps native execution explicitly unverified", () => {
  const capture = captureOpportunityGatekeeperOutput(JSON.stringify(gatekeeperOutput), gatekeeperSource);
  assert.equal(capture?.status, "validated");
  if (capture?.status !== "validated") throw new Error("Expected validated output.");
  assert.equal(capture.executionVerified, false);
  assert.equal(capture.output.authority, "advisory-only");
  assert.equal(capture.output.duplicateCandidates[0].reviewState, "needs_human_review");

  const attemptedDecision = captureOpportunityGatekeeperOutput(
    JSON.stringify({ ...gatekeeperOutput, decision: "approve" }),
    gatekeeperSource,
  );
  assert.equal(attemptedDecision?.status, "invalid");
  if (attemptedDecision?.status !== "invalid") throw new Error("Expected invalid output.");
  assert.ok(attemptedDecision.errors.some(error => error.includes("Unrecognized key")));

  const malformed = captureOpportunityGatekeeperOutput("{not json", gatekeeperSource);
  assert.equal(malformed?.status, "invalid");
  assert.deepEqual(buildMondayOpportunityGatekeeperProjections({
    configId: "allianz",
    reviewId: "review-1",
    boardId: "board-1",
    itemId: "item-1",
    itemName: "Claims automation",
    sourceEventId: "event-gatekeeper-1",
    sourceRevision: "monday-revision-7",
    mappingVersion: "mapping-v3",
    ontologyVersion: "1.0.0",
    approvedEntityId: "opportunity-1",
    gatekeeperOutput: malformed,
  }), []);
});

test("projects validated Gatekeeper findings, questions and duplicate candidates without decisions", () => {
  const capture = captureOpportunityGatekeeperOutput(JSON.stringify(gatekeeperOutput), gatekeeperSource);
  assert.ok(capture);
  const projections = buildMondayOpportunityGatekeeperProjections({
    configId: "allianz",
    reviewId: "review-1",
    boardId: "board-1",
    itemId: "item-1",
    itemName: "Claims automation",
    sourceEventId: "event-gatekeeper-1",
    sourceRevision: "monday-revision-7",
    mappingVersion: "mapping-v3",
    ontologyVersion: "1.0.0",
    approvedEntityId: "opportunity-1",
    gatekeeperOutput: capture,
  });

  const run = projections.find(projection => projection.mappedEntityType === "agent_run");
  assert.ok(run);
  assert.equal(run.mappedEntityId, run.itemId);
  assert.equal(run.sourceEvidence?.executionVerified, false);
  assert.equal(run.values.find(value => value.targetField === "status")?.value, "output_received_unverified");
  assert.equal(run.relationships?.[0].entityId, "opportunity-1");
  assert.equal(projections.filter(projection => projection.mappedEntityType === "insight").length, 6);
  assert.equal(projections.filter(projection => projection.mappedEntityType === "question").length, 1);
  const duplicate = projections.find(projection => projection.mappedEntityType === "duplicate_candidate");
  assert.ok(duplicate);
  assert.equal(duplicate.values.find(value => value.targetField === "reviewState")?.value, "needs_human_review");
  assert.equal(duplicate.relationships?.[0].predicate, "identified_duplicate_candidate");
  assert.ok(!projections.some(projection => projection.values.some(value =>
    ["approve", "reject", "merge", "stage", "funding"].includes(value.targetField))));
});
