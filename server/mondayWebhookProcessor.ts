import { sql } from "drizzle-orm";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import {
  VRO_IMPORTABLE_ENTITY_TYPES,
  VRO_ONTOLOGY_VERSION,
  VRO_SAFE_ENTITY_TYPES,
  VRO_WATERFALL_ENTITY_TYPES,
  type VroImportableEntityType,
} from "@shared/vroOntology";
import { mondayVroTemporalFacts, type WebhookEvent } from "@shared/schema";
import { db } from "./db";
import { MondayClient, getMondayApiToken, type MondayItem } from "./mondayClient";
import { storage } from "./storage";
import { broadcastVroRefresh } from "./websocket";
import { persistMondayWebhookProjection, type MondayGraphProjection } from "./vroTemporalGraph";
import { getVroMappedTarget, resolveVroCanonicalReference } from "./vroMappingService";
import { captureOpportunityGatekeeperOutput } from "@shared/opportunityGatekeeper";

type TargetField = string;
type EntityType = VroImportableEntityType;
type MondayVroMethodology = "waterfall" | "safe";
interface MondayVroMapping {
  configId: string;
  boardId: string;
  version?: string;
  entityType: EntityType;
  reviewRequired?: boolean;
  methodology?: MondayVroMethodology;
  columns: Record<string, { targetField: TargetField }>;
  itemLinks?: Record<string, { entityType: EntityType; entityId: string }>;
}

const WATERFALL_PROJECT_FIELDS = new Set(["waterfallphase", "waterfallmilestone", "wbscode"]);
const SAFE_PROJECT_FIELDS = new Set(["artid", "piid", "featureid", "storyid"]);

/** Stable Monday source locator; deliberately independent of methodology and mapping version. */
export function mondaySourceRecordKey(boardId: string, itemId: string): string {
  return `monday:${boardId}:${itemId}`;
}

function projectProfileIsValid(mapping: Partial<MondayVroMapping>): boolean {
  if (mapping.methodology !== undefined &&
      (mapping.methodology !== "waterfall" && mapping.methodology !== "safe")) {
    return false;
  }
  const entityType = mapping.entityType;
  const waterfallNative = entityType !== undefined &&
    VRO_WATERFALL_ENTITY_TYPES.includes(entityType as (typeof VRO_WATERFALL_ENTITY_TYPES)[number]);
  const safeNative = entityType !== undefined &&
    VRO_SAFE_ENTITY_TYPES.includes(entityType as (typeof VRO_SAFE_ENTITY_TYPES)[number]);
  if ((waterfallNative && mapping.methodology !== "waterfall") ||
      (safeNative && mapping.methodology !== "safe") ||
      (mapping.methodology && entityType !== "project" && !waterfallNative && !safeNative)) return false;
  const nativeFields: string[] = Object.values(mapping.columns || {}).map(target =>
    String((target as { targetField?: unknown } | null)?.targetField || "").replaceAll("_", "").toLowerCase(),
  );
  const hasWaterfall = nativeFields.some(field => WATERFALL_PROJECT_FIELDS.has(field));
  const hasSafe = nativeFields.some(field => SAFE_PROJECT_FIELDS.has(field));
  if (mapping.methodology === "waterfall" && hasSafe) return false;
  if (mapping.methodology === "safe" && hasWaterfall) return false;
  for (const target of Object.values(mapping.columns || {})) {
    const targetField = String((target as { targetField?: unknown } | null)?.targetField || "");
    if (targetField === "modeledValue" || targetField === "evaluationNotes") continue;
    const mappedTarget = entityType ? getVroMappedTarget(entityType, targetField) : undefined;
    if (mappedTarget?.kind !== "relationship") continue;
    const relationType = mappedTarget.relationship.entityType;
    const relationIsWaterfall = VRO_WATERFALL_ENTITY_TYPES.includes(
      relationType as (typeof VRO_WATERFALL_ENTITY_TYPES)[number],
    );
    const relationIsSafe = VRO_SAFE_ENTITY_TYPES.includes(relationType as (typeof VRO_SAFE_ENTITY_TYPES)[number]);
    if ((relationIsWaterfall && mapping.methodology !== "waterfall") ||
        (relationIsSafe && mapping.methodology !== "safe")) return false;
  }
  // Keep prior single-profile mappings readable, but fail closed when a legacy
  // profile mixes native Waterfall and SAFe identifiers without declaring one.
  if (!mapping.methodology && hasWaterfall && hasSafe) return false;
  return true;
}
interface MondayEventBody {
  event?: {
    boardId?: string | number;
    itemId?: string | number;
    pulseId?: string | number;
    type?: string;
    columnId?: string | number;
  };
}
interface ProcessorStore {
  getWebhookEvents(webhookEndpointId?: string, limit?: number): Promise<WebhookEvent[]>;
  getMcpAdapters(): Promise<Array<{ id: string; adapterType: string; configuration: string | null }>>;
  getWebhookEndpoint?(id: string): Promise<{ mcpAdapterId: string | null } | undefined>;
  updateWebhookEventStatus(id: string, status: string, error?: string): Promise<void>;
}

function parseMapping(configuration: string | null): MondayVroMapping | null {
  try {
    const parsed = JSON.parse(configuration || "{}") as Record<string, unknown>;
    const mapping = parsed.mondayVroMapping as Partial<MondayVroMapping> | undefined;
    if (!mapping || mapping.configId !== ALLIANZ_VRO_CONFIG_ID ||
        typeof mapping.boardId !== "string" || !mapping.boardId.trim() ||
         !VRO_IMPORTABLE_ENTITY_TYPES.includes(mapping.entityType as EntityType) ||
        (mapping.reviewRequired !== undefined && typeof mapping.reviewRequired !== "boolean") ||
        (mapping.reviewRequired === true && mapping.entityType !== "opportunity") ||
        !mapping.columns || typeof mapping.columns !== "object" || Array.isArray(mapping.columns) ||
        !projectProfileIsValid(mapping)) return null;
    if (mapping.itemLinks !== undefined) {
      if (!mapping.itemLinks || typeof mapping.itemLinks !== "object" || Array.isArray(mapping.itemLinks)) return null;
        const allowedEntityTypes = new Set<string>(VRO_IMPORTABLE_ENTITY_TYPES);
      for (const link of Object.values(mapping.itemLinks)) {
        if (!link || typeof link !== "object" ||
            !allowedEntityTypes.has(String((link as { entityType?: unknown }).entityType)) ||
            typeof (link as { entityId?: unknown }).entityId !== "string" ||
            !(link as { entityId: string }).entityId.trim()) return null;
        const linkedType = (link as { entityType: EntityType }).entityType;
        const linkedIsWaterfall = VRO_WATERFALL_ENTITY_TYPES.includes(
          linkedType as (typeof VRO_WATERFALL_ENTITY_TYPES)[number],
        );
        const linkedIsSafe = VRO_SAFE_ENTITY_TYPES.includes(linkedType as (typeof VRO_SAFE_ENTITY_TYPES)[number]);
        if (mapping.methodology && linkedType !== "project" && !linkedIsWaterfall && !linkedIsSafe) return null;
        if (linkedIsWaterfall && mapping.methodology !== "waterfall") return null;
        if (linkedIsSafe && mapping.methodology !== "safe") return null;
        for (const target of Object.values(mapping.columns)) {
          const field = String((target as { targetField?: unknown } | null)?.targetField || "");
          if (field !== "modeledValue" && field !== "evaluationNotes" &&
              !getVroMappedTarget(linkedType, field)) return null;
        }
      }
    }
    const columns = Object.fromEntries(Object.entries(mapping.columns).filter(([, target]) => {
      const targetField = String((target as { targetField?: unknown } | null)?.targetField || "");
      return targetField === "modeledValue" || targetField === "evaluationNotes" ||
        Boolean(getVroMappedTarget(mapping.entityType as EntityType, targetField));
    })) as MondayVroMapping["columns"];
    if (Object.keys(columns).length !== Object.keys(mapping.columns).length) return null;
    return { ...mapping as MondayVroMapping, columns };
  } catch {
    return null;
  }
}

function parseEvent(payload: string): {
  boardId: string;
  itemId: string;
  columnId?: string;
  type?: string;
} | null {
  try {
    const event = (JSON.parse(payload) as MondayEventBody).event;
    const boardId = event?.boardId == null ? "" : String(event.boardId);
    const itemId = event?.itemId ?? event?.pulseId;
    if (!boardId || itemId == null) return null;
    return {
      boardId,
      itemId: String(itemId),
      ...(event?.columnId == null ? {} : { columnId: String(event.columnId) }),
      ...(event?.type ? { type: event.type } : {}),
    };
  } catch {
    return null;
  }
}

/** Monday Connect Boards columns expose linked item IDs in value JSON; display text contains names only. */
export function mondayConnectedItemReferences(value: string | null | undefined, text: string | null | undefined): string | null {
  if (value) {
    try {
      const raw = JSON.parse(value) as unknown;
      if (raw && typeof raw === "object" && "linkedPulseIds" in raw) {
        const links = (raw as { linkedPulseIds?: unknown }).linkedPulseIds;
        if (!Array.isArray(links)) return null;
        const ids = links.map(link => {
          if (!link || typeof link !== "object" || !("linkedPulseId" in link)) return "";
          const id = (link as { linkedPulseId?: unknown }).linkedPulseId;
          return id === null || id === undefined ? "" : String(id).trim();
        }).filter(Boolean);
        return ids.length ? [...new Set(ids)].join(",") : null;
      }
    } catch {
      // Plain-text relationship columns remain supported when the source explicitly contains IDs.
    }
  }
  const direct = (text || "").trim();
  return direct || null;
}

export function mapMondayValue(
  item: MondayItem,
  columnId: string,
  targetField: TargetField,
  entityType: EntityType,
): string | number | boolean | Record<string, unknown> | unknown[] | null {
  const column = item.column_values?.find(value => value.id === columnId);
  if (!column) return null;
  if (targetField === "evaluationNotes") {
    const value = (column.text || "").trim();
    return value ? value.slice(0, 6000) : null;
  }
  const target = getVroMappedTarget(entityType, targetField);
  if (target?.kind === "relationship") {
    return mondayConnectedItemReferences(column.value, column.text);
  }
  const kind = targetField === "modeledValue" ? "number" : target?.kind;
  if (!kind) throw new Error(`Monday target "${targetField}" is not a supported ontology field.`);
  if (kind === "text") {
    if ((column.type === "status" || column.type === "dropdown") && !column.value) return null;
    const value = (column.text || "").trim();
    return value ? value.slice(0, 6000) : null;
  }
  let raw: unknown;
  try { raw = column.value ? JSON.parse(column.value) : null; } catch { raw = null; }
  if (kind === "date") {
    const candidate = raw && typeof raw === "object" && "date" in raw
      ? String((raw as { date?: unknown }).date || "")
      : String(column.text || "");
    if (!candidate) return null;
    if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/.test(candidate)) {
      throw new Error(`Mapped Monday column ${columnId} must contain an ISO date.`);
    }
    return candidate;
  }
  if (kind === "boolean") {
    const candidate = raw && typeof raw === "object" && "checked" in raw
      ? (raw as { checked?: unknown }).checked
      : raw ?? column.text;
    if (candidate === null || candidate === undefined || candidate === "") return null;
    if (typeof candidate === "boolean") return candidate;
    const normalized = String(candidate).trim().toLowerCase();
    if (["true", "yes", "1", "checked"].includes(normalized)) return true;
    if (["false", "no", "0", "unchecked"].includes(normalized)) return false;
    throw new Error(`Mapped Monday column ${columnId} must contain a boolean value.`);
  }
  if (kind === "json") {
    const textValue = String(column.text || "").trim();
    const candidate = textValue || raw;
    if (candidate === null || candidate === "") return null;
    if (typeof candidate !== "string") return candidate as Record<string, unknown> | unknown[];
    try {
      return JSON.parse(candidate) as Record<string, unknown> | unknown[];
    } catch {
      throw new Error(`Mapped Monday column ${columnId} must contain valid JSON.`);
    }
  }
  const candidate = raw && typeof raw === "object" && "number" in raw
    ? (raw as { number?: unknown }).number
    : raw && typeof raw === "object" && "rating" in raw
      ? (raw as { rating?: unknown }).rating
      : raw;
  if (candidate === null || candidate === undefined || candidate === "") return null;
  const numeric = typeof candidate === "number" ? candidate :
    typeof candidate === "string" && /^-?\d+(?:\.\d+)?$/.test(candidate.trim()) ? Number(candidate) : NaN;
  if (!Number.isFinite(numeric)) throw new Error(`Mapped Monday column ${columnId} is not a plain numeric value.`);
  return numeric;
}

export async function ensureMondayVroTemporalFactSchema() {
  await db.execute(sql`CREATE TABLE IF NOT EXISTS monday_vro_temporal_facts (
    id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
    config_id text NOT NULL,
    board_id text NOT NULL,
    item_id text NOT NULL,
    item_name text NOT NULL,
    entity_type text NOT NULL,
    entity_id text NOT NULL,
    target_field text NOT NULL,
    source_column_id text NOT NULL,
    value jsonb NOT NULL,
    source_event_id varchar NOT NULL REFERENCES webhook_events(id) ON DELETE CASCADE,
    mapping_version text NOT NULL,
    source_updated_at timestamp,
    recorded_at timestamp NOT NULL DEFAULT now()
  )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS monday_vro_temporal_facts_event_field_uidx
    ON monday_vro_temporal_facts(source_event_id, source_column_id)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS monday_vro_temporal_facts_entity_history_idx
    ON monday_vro_temporal_facts(config_id, entity_type, entity_id, recorded_at)`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS monday_vro_opportunity_reviews (
    id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
    config_id text NOT NULL,
    board_id text NOT NULL,
    item_id text NOT NULL,
    item_name text NOT NULL,
    source_event_id varchar NOT NULL UNIQUE REFERENCES webhook_events(id) ON DELETE CASCADE,
    source_revision text NOT NULL,
    mapping_version text NOT NULL,
    ontology_version text NOT NULL,
    candidate_snapshot jsonb NOT NULL,
    gatekeeper_output jsonb,
    status text NOT NULL DEFAULT 'pending_review'
      CHECK (status IN ('pending_review', 'approved', 'rejected', 'superseded')),
    decision_note text,
    reviewed_by text,
    reviewed_at timestamp,
    decision_sync_status text NOT NULL DEFAULT 'not_attempted',
    decision_sync_error text,
    decision_synced_at timestamp,
    graph_projection_status text NOT NULL DEFAULT 'not_required',
    graph_projection_error text,
    graph_projected_at timestamp,
    approved_entity_id text,
    created_at timestamp NOT NULL DEFAULT now(),
    updated_at timestamp NOT NULL DEFAULT now(),
    UNIQUE (config_id, board_id, item_id, source_revision, mapping_version)
  )`);
  await db.execute(sql`ALTER TABLE monday_vro_opportunity_reviews
    ADD COLUMN IF NOT EXISTS decision_sync_status text NOT NULL DEFAULT 'not_attempted'`);
  await db.execute(sql`ALTER TABLE monday_vro_opportunity_reviews
    ADD COLUMN IF NOT EXISTS decision_sync_error text`);
  await db.execute(sql`ALTER TABLE monday_vro_opportunity_reviews
    ADD COLUMN IF NOT EXISTS decision_synced_at timestamp`);
  await db.execute(sql`ALTER TABLE monday_vro_opportunity_reviews
    ADD COLUMN IF NOT EXISTS graph_projection_status text NOT NULL DEFAULT 'not_required'`);
  await db.execute(sql`ALTER TABLE monday_vro_opportunity_reviews
    ADD COLUMN IF NOT EXISTS graph_projection_error text`);
  await db.execute(sql`ALTER TABLE monday_vro_opportunity_reviews
    ADD COLUMN IF NOT EXISTS graph_projected_at timestamp`);
  await db.execute(sql`ALTER TABLE monday_vro_opportunity_reviews
    ADD COLUMN IF NOT EXISTS approved_entity_id text`);
  await db.execute(sql`ALTER TABLE monday_vro_opportunity_reviews
    ADD COLUMN IF NOT EXISTS gatekeeper_output jsonb`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS monday_vro_opportunity_reviews_pending_idx
    ON monday_vro_opportunity_reviews(config_id, status, created_at DESC)`);
}

export async function persistMondayOpportunityReview(
  facts: typeof mondayVroTemporalFacts.$inferInsert[],
  projection: MondayGraphProjection,
) {
  await ensureMondayVroTemporalFactSchema();
  const candidateSnapshot = {
    entityType: projection.mappedEntityType,
    values: projection.values,
    relationships: projection.relationships || [],
    evidence: {
      system: projection.sourceSystem || "monday",
      boardId: projection.boardId,
      itemId: projection.itemId,
      sourceEventId: projection.sourceEventId,
      sourceRevision: projection.sourceRevision,
      sourceUpdatedAt: projection.sourceUpdatedAt?.toISOString() || null,
      mappingVersion: projection.mappingVersion,
      ontologyVersion: projection.ontologyVersion || VRO_ONTOLOGY_VERSION,
      factCount: facts.length,
    },
  };
  const agentFindings = projection.values.find(value => value.targetField === "agentFindings");
  const rawGatekeeperOutput = agentFindings?.value;
  const gatekeeperOutput = agentFindings && typeof rawGatekeeperOutput === "string" && rawGatekeeperOutput.trim().startsWith("{")
    ? captureOpportunityGatekeeperOutput(rawGatekeeperOutput, {
        executionVerified: false,
        sourceColumnId: agentFindings.sourceColumnId,
        sourceColumnTitle: agentFindings.sourceColumnTitle || "Agent Findings",
        sourceEventId: projection.sourceEventId,
        sourceRevision: projection.sourceRevision,
        mappingVersion: projection.mappingVersion,
        capturedAt: new Date().toISOString(),
      })
    : null;
  await db.execute(sql`
    UPDATE monday_vro_opportunity_reviews
    SET status='superseded', decision_note='A newer source revision or mapping was received.',
      updated_at=now()
    WHERE config_id=${projection.configId} AND board_id=${projection.boardId}
      AND item_id=${projection.itemId} AND status='pending_review'
      AND (source_revision<>${projection.sourceRevision} OR mapping_version<>${projection.mappingVersion})
  `);
  await db.execute(sql`
    INSERT INTO monday_vro_opportunity_reviews
      (config_id, board_id, item_id, item_name, source_event_id, source_revision,
       mapping_version, ontology_version, candidate_snapshot, gatekeeper_output)
    VALUES
      (${projection.configId}, ${projection.boardId}, ${projection.itemId}, ${projection.itemName},
       ${projection.sourceEventId}, ${projection.sourceRevision}, ${projection.mappingVersion},
       ${projection.ontologyVersion || VRO_ONTOLOGY_VERSION}, ${JSON.stringify(candidateSnapshot)}::jsonb,
       ${gatekeeperOutput ? JSON.stringify(gatekeeperOutput) : null}::jsonb)
    ON CONFLICT DO NOTHING
  `);
}

export async function processMondayWebhookEvent(
  event: WebhookEvent,
  dependencies: {
    store: ProcessorStore;
    rereadItem: (boardId: string, itemId: string) => Promise<MondayItem>;
    persist?: (facts: typeof mondayVroTemporalFacts.$inferInsert[]) => Promise<void>;
    projectGraph?: (projection: MondayGraphProjection) => Promise<void>;
    stageOpportunityReview?: (
      facts: typeof mondayVroTemporalFacts.$inferInsert[],
      projection: MondayGraphProjection,
    ) => Promise<void>;
    publishRefresh?: (
      configId: string,
      details?: { entityId?: string; entityType?: string; targetFields?: string[] },
    ) => void;
  },
): Promise<{ status: "processed" | "staged" | "ignored"; factCount: number }> {
  const parsed = parseEvent(event.payload);
  if (!parsed) throw new Error("Stored Monday event is missing its board or item ID.");
  const linkedAdapterId = event.webhookEndpointId
    ? (await dependencies.store.getWebhookEndpoint?.(event.webhookEndpointId))?.mcpAdapterId
    : null;
  const adapters = await dependencies.store.getMcpAdapters();
  const candidates = adapters.flatMap(adapter => {
    if (adapter.adapterType !== "monday" || (linkedAdapterId && adapter.id !== linkedAdapterId)) return [];
    const mapping = parseMapping(adapter.configuration);
    return mapping?.boardId === parsed.boardId ? [{ mapping }] : [];
  });
  if (candidates.length !== 1) {
    throw new Error("No unique, saved Allianz VRO field mapping exists for this Monday board.");
  }
  const { mapping } = candidates[0];
  const eventType = `${event.eventType || ""} ${parsed.type || ""}`;
  const isColumnChange = /change.*column|column.*change/i.test(eventType);
  if (isColumnChange && parsed.columnId && !Object.hasOwn(mapping.columns, parsed.columnId)) {
    return { status: "ignored", factCount: 0 };
  }
  const item = await dependencies.rereadItem(parsed.boardId, parsed.itemId);
  const link = mapping.itemLinks?.[item.id];
  const entityType = link?.entityType || mapping.entityType;
  const sourceRecordKey = mondaySourceRecordKey(parsed.boardId, item.id);
  const entityId = link?.entityId || sourceRecordKey;
  const facts: typeof mondayVroTemporalFacts.$inferInsert[] = [];
  const relationships: NonNullable<MondayGraphProjection["relationships"]> = [];
  for (const [columnId, { targetField }] of Object.entries(mapping.columns)) {
    const value = mapMondayValue(item, columnId, targetField, entityType);
    if (value === null) continue;
    const target = getVroMappedTarget(entityType, targetField);
    if (target?.kind === "relationship") {
      const references = (target.relationship.multiple ? String(value).split(/[;,]/) : [String(value)])
        .map(reference => reference.trim())
        .filter(Boolean);
      for (const reference of references) {
        const resolved = await resolveVroCanonicalReference(mapping.configId, target.relationship.entityType, reference);
        if (resolved.status === "missing") {
          throw new Error(`Monday ${target.relationship.label} reference "${reference}" does not resolve to a canonical VRO record or stable source locator.`);
        }
        if (resolved.status === "ambiguous") {
          throw new Error(`Monday ${target.relationship.label} reference "${reference}" resolves to multiple VRO records or source locators.`);
        }
        relationships.push({
          predicate: target.relationship.predicate,
          entityType: target.relationship.entityType,
          entityId: resolved.entityId,
          displayName: resolved.displayName,
        });
      }
    }
    facts.push({
      configId: mapping.configId,
      boardId: parsed.boardId,
      itemId: item.id,
      itemName: item.name.slice(0, 500),
      entityType,
      entityId,
      targetField,
      sourceColumnId: columnId,
      value,
      sourceEventId: event.id,
      mappingVersion: mapping.version || "1",
      sourceUpdatedAt: item.updated_at ? new Date(item.updated_at) : null,
    });
  }
  if (facts.length) {
    const projection: MondayGraphProjection = {
      configId: mapping.configId,
      boardId: parsed.boardId,
      itemId: item.id,
      itemName: item.name.slice(0, 500),
      mappedEntityType: entityType,
      ...(link ? { mappedEntityId: link.entityId } : {}),
      sourceSystem: "monday",
      sourceRecordKey,
      sourceEventId: event.id,
      sourceRevision: item.updated_at || event.externalEventId || event.id,
      sourceUpdatedAt: item.updated_at ? new Date(item.updated_at) : null,
      mappingVersion: mapping.version || "1",
      ontologyVersion: VRO_ONTOLOGY_VERSION,
      relationships,
      values: facts.map(fact => ({
        targetField: fact.targetField,
        sourceColumnId: fact.sourceColumnId,
        sourceColumnTitle: item.column_values?.find(column => column.id === fact.sourceColumnId)?.title,
        value: fact.value,
        factType: ["agentFindings", "initialStrategicScore"].includes(fact.targetField)
          ? "agent_output"
          : fact.targetField === "modeledValue" ? "modeled_forecast" : "source_annotation",
      })),
    };
    if (mapping.reviewRequired && entityType === "opportunity" && !link) {
      if (!dependencies.stageOpportunityReview) {
        throw new Error("The configured opportunity mapping requires human review, but no review queue is available.");
      }
      await dependencies.stageOpportunityReview(facts, projection);
      dependencies.publishRefresh?.(mapping.configId, {
        entityId,
        entityType,
        targetFields: ["mondayOpportunityReview"],
      });
      return { status: "staged", factCount: facts.length };
    }
    if (dependencies.persist) {
      await dependencies.persist(facts);
      await dependencies.projectGraph?.(projection);
    } else {
      await persistMondayWebhookProjection(facts, projection);
    }
    dependencies.publishRefresh?.(mapping.configId, {
      entityId,
      entityType,
      targetFields: [...new Set(facts.map(fact => fact.targetField))],
    });
    return { status: "processed", factCount: facts.length };
  }
  return { status: "ignored", factCount: 0 };
}

let workerTimer: NodeJS.Timeout | null = null;
let workerRun: Promise<void> | null = null;

export function startMondayWebhookWorker(options: {
  store?: ProcessorStore;
  intervalMs?: number;
  client?: MondayClient;
  onRefresh?: (configId: string) => void;
} = {}) {
  if (workerTimer) return;
  const store = options.store || storage;
  const token = getMondayApiToken();
  const client = options.client || (token ? new MondayClient({ apiKey: token }) : null);
  const schemaReady = ensureMondayVroTemporalFactSchema().then(() => true).catch(error => {
    console.error("[Monday VRO] Temporal fact schema initialization failed:", error instanceof Error ? error.message : "unknown");
    return false;
  });
  const run = async () => {
    if (workerRun) return workerRun;
    workerRun = (async () => {
      try {
        if (!await schemaReady) return;
        const events = await store.getWebhookEvents(undefined, 200);
        for (const event of events) {
          if (event.status !== "received" || !event.eventType?.startsWith("monday:")) continue;
          await store.updateWebhookEventStatus(event.id, "processing");
          try {
            if (!client) throw new Error("Monday API token is not configured for source re-reads.");
            const result = await processMondayWebhookEvent(event, {
              store,
              rereadItem: (boardId, itemId) => client.getItem(boardId, itemId),
              stageOpportunityReview: persistMondayOpportunityReview,
              publishRefresh: options.onRefresh || broadcastVroRefresh,
            });
            await store.updateWebhookEventStatus(event.id, result.status);
          } catch (error) {
            const message = error instanceof Error ? error.message.slice(0, 1000) : "Monday source processing failed.";
            await store.updateWebhookEventStatus(event.id, "failed", message);
            console.error("[Monday VRO] Event processing failed:", message);
          }
        }
      } catch (error) {
        console.error("[Monday VRO] Worker poll failed:", error instanceof Error ? error.message : "unknown");
      }
    })().finally(() => { workerRun = null; });
    return workerRun;
  };
  void run();
  workerTimer = setInterval(() => { void run(); }, options.intervalMs ?? 3000);
  workerTimer.unref?.();
}

