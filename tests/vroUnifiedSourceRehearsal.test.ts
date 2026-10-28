import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "../server/db";
import { webhookEvents, type WebhookEvent } from "@shared/schema";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { ensureMondayVroTemporalFactSchema, processMondayWebhookEvent } from "../server/mondayWebhookProcessor";
import { buildExcelVroGraphProjection } from "../server/vroImportCenter";
import { appendVroSourceProjection } from "../server/vroTemporalGraph";

// INN-408 / F10 step 2 — "both inbound sources through the same canonical path".
// Proves a Monday webhook item AND an Excel workbook row project into the SAME
// temporal graph (one config), coexist, carry source lineage, re-import without
// duplicates, record a new temporal version on change (as-of reproduces the
// prior), and never cross-contaminate each other. Read-only use of the importer's
// exported buildExcelVroGraphProjection — the importer and its flow test are not
// modified. node:test exits non-zero on failure (required failed-test exit code).
//
// Isolation: real Allianz config, UNIQUE source keys per run, cleanup only by
// those keys / board / event id — never by config_id.

const dbAvailable = Boolean(process.env.DATABASE_URL);
const config = ALLIANZ_VRO_CONFIG_ID;

type RefreshCall = { configId: string };

function mondayDeps(board: string, itemId: string, modeled: number, updatedAt: string, refreshes: RefreshCall[]) {
  const map = {
    configId: config, boardId: board, version: "1", entityType: "business_case",
    columns: { modeled_value: { targetField: "modeledValue" } },
  };
  return {
    store: {
      async getMcpAdapters() {
        return [{ id: "unified-rehearsal", adapterType: "monday", configuration: JSON.stringify({ mondayVroMapping: map }) }];
      },
      async getWebhookEvents() { return []; },
      async updateWebhookEventStatus() {},
    },
    async rereadItem() {
      return {
        id: itemId, name: "Unified rehearsal case", state: "active",
        board: { id: board }, group: { id: "g1", title: "Business Case Under Review" },
        updated_at: updatedAt,
        column_values: [
          { id: "modeled_value", title: "Modeled Value", type: "numeric", text: String(modeled), value: JSON.stringify({ number: String(modeled) }) },
        ],
      } as any;
    },
    publishRefresh(configId: string) { refreshes.push({ configId }); },
  };
}

function mondayEvent(board: string, itemId: string, tag: string, n: number): WebhookEvent {
  return {
    id: `uni-${n}-${tag}`, webhookEndpointId: null, eventType: "monday:change_column_value",
    externalEventId: `uni-d${n}-${tag}`, payload: JSON.stringify({ event: { boardId: board, itemId } }),
    headers: null, signature: null, signatureValid: "true", status: "received",
    processingError: null, syncJobRunId: null, receivedAt: new Date(), processedAt: null,
  };
}

const excelMapping = {
  displayNameColumn: "Project Name",
  fields: [
    { sourceColumn: "Project Name", sourceColumnId: "project-name", targetField: "title" },
    { sourceColumn: "Methodology", sourceColumnId: "methodology", targetField: "methodology" },
    { sourceColumn: "Phase", sourceColumnId: "phase", targetField: "waterfall_phase" },
  ],
} as Parameters<typeof buildExcelVroGraphProjection>[0]["mapping"];

function excelProjection(tag: string, sourceKey: string, phase: string) {
  return buildExcelVroGraphProjection({
    configId: config,
    batchId: `batch-${phase}-${tag}`,
    entityType: "project",
    mappingIdentity: `map-${tag}`,
    mappingVersion: "v1",
    sourceKey,
    raw: { "Project ID": sourceKey, "Project Name": "Unified rehearsal project", Methodology: "waterfall", Phase: phase },
    mapped: { title: "Unified rehearsal project", methodology: "waterfall", waterfall_phase: phase },
    mapping: excelMapping,
    headers: ["Project ID", "Project Name", "Methodology", "Phase"],
    rowNumber: 2,
    sourceFileName: "unified-plan.xlsx",
    sourceFileSha256: "b".repeat(64),
    sheetName: "Projects",
  });
}

async function liveFact(key: string, prop: string, asOf?: Date) {
  const cutoff = asOf
    ? sql`AND f.recorded_at <= ${asOf} AND NOT EXISTS (SELECT 1 FROM vro_graph_facts s WHERE s.config_id=f.config_id AND s.supersedes_fact_id=f.id AND s.recorded_at <= ${asOf})`
    : sql`AND NOT EXISTS (SELECT 1 FROM vro_graph_facts s WHERE s.config_id=f.config_id AND s.supersedes_fact_id=f.id)`;
  const r: any = await db.execute(sql`
    SELECT f.value, f.recorded_at FROM vro_graph_facts f
    WHERE f.config_id=${config} AND f.source_record_key=${key} AND f.property_key=${prop} ${cutoff}`);
  return (r.rows ?? r) as Array<{ value: unknown; recorded_at: string | Date }>;
}

test("INN-408 unified Monday+Excel canonical-path rehearsal (same graph)", { skip: !dbAvailable }, async () => {
  await ensureMondayVroTemporalFactSchema();
  const tag = randomUUID();
  const board = `uni-board-${tag}`;
  const itemId = `uni-item-${tag}`;
  const mondayKey = `monday:${board}:${itemId}`;
  const excelSourceKey = `PRJ-${tag}`;
  const excelKey = `excel:${config}:project:map-${tag}:${excelSourceKey}`;
  const refreshes: RefreshCall[] = [];

  try {
    // --- Monday arm ---
    const e1 = mondayEvent(board, itemId, tag, 1);
    await db.insert(webhookEvents).values(e1).onConflictDoNothing();
    const mondayResult = await processMondayWebhookEvent(e1, mondayDeps(board, itemId, 1_000_000, "2026-10-01T00:00:00.000Z", refreshes));
    assert.equal(mondayResult.status, "processed");

    // --- Excel arm (importer's exported projection) ---
    const p1 = excelProjection(tag, excelSourceKey, "Execution");
    // Lineage check: the projection carries workbook/sheet/row cell evidence.
    assert.equal(p1.sourceSystem, "excel");
    assert.ok(p1.sourceEvidence?.cells?.some((c: any) => c.cellAddress === "D2" && c.value === "Execution"),
      "Excel projection carries source workbook/sheet/row (cell) lineage");
    await appendVroSourceProjection(p1);

    // 1. Both sources coexist in the SAME graph (one config).
    const mondayLive = await liveFact(mondayKey, "modeledValue");
    const excelLive = await liveFact(excelKey, "waterfall_phase");
    assert.equal(Number(mondayLive[0]?.value), 1_000_000, "Monday fact is in the graph");
    assert.equal(excelLive[0]?.value, "Execution", "Excel fact is in the same graph");
    const entities: any = await db.execute(sql`
      SELECT source_system FROM vro_graph_entities
      WHERE config_id=${config} AND source_record_key IN (${mondayKey}, ${excelKey})`);
    const systems = new Set((entities.rows ?? entities).map((row: any) => row.source_system));
    assert.ok(systems.has("monday") && systems.has("excel"), "one graph holds both source systems");

    const excelRecordedAt = new Date(excelLive[0].recorded_at as string | Date);
    excelRecordedAt.setTime(excelRecordedAt.getTime() + 10);

    // 2. Re-apply the unchanged Excel row → idempotent, no duplicate.
    await appendVroSourceProjection(excelProjection(tag, excelSourceKey, "Execution"));
    assert.equal((await liveFact(excelKey, "waterfall_phase")).length, 1, "unchanged re-import creates no duplicate");

    // 3. Change the Excel row → new temporal version; as-of reproduces the prior.
    await new Promise(r => setTimeout(r, 25));
    await appendVroSourceProjection(excelProjection(tag, excelSourceKey, "Closeout"));
    const changed = await liveFact(excelKey, "waterfall_phase");
    assert.equal(changed.length, 1);
    assert.equal(changed[0].value, "Closeout", "current view reflects the revised phase");
    assert.equal((await liveFact(excelKey, "waterfall_phase", excelRecordedAt))[0]?.value, "Execution",
      "as-of query reproduces the prior phase without rewriting it");

    // 4. No cross-contamination: the Monday record is untouched by the Excel change.
    assert.equal(Number((await liveFact(mondayKey, "modeledValue"))[0]?.value), 1_000_000,
      "the Monday record is unaffected by Excel changes");
  } finally {
    for (const key of [mondayKey, excelKey]) {
      await db.execute(sql`DELETE FROM vro_graph_facts WHERE config_id=${config} AND source_record_key=${key}`);
      await db.execute(sql`DELETE FROM vro_graph_relationships WHERE config_id=${config} AND source_record_key=${key}`);
      await db.execute(sql`DELETE FROM vro_graph_entity_versions WHERE config_id=${config} AND source_record_key=${key}`);
      await db.execute(sql`DELETE FROM vro_graph_entities WHERE config_id=${config} AND source_record_key=${key}`);
    }
    await db.execute(sql`DELETE FROM monday_vro_temporal_facts WHERE config_id=${config} AND board_id=${board}`);
    await db.execute(sql`DELETE FROM webhook_events WHERE id LIKE ${`%${tag}`}`);
  }
});
