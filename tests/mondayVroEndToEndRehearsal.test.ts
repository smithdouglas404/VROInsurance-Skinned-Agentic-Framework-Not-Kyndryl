import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "../server/db";
import { webhookEvents, type WebhookEvent } from "@shared/schema";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { ensureMondayVroTemporalFactSchema, processMondayWebhookEvent } from "../server/mondayWebhookProcessor";

// INN-408 / F10 — local end-to-end acceptance rehearsal of the Monday canonical
// path using ISOLATED FIXTURES (no live Monday), with real status/body/persistence
// assertions. node:test exits non-zero on any failed assertion (the required
// "failed-test exit code"), replacing any success-on-any-response sample.
//
// Covered: durable webhook receipt (FK-backed) → authorized re-read → typed
// mapping → durable temporal-graph projection → tenant-scoped refresh; replay
// idempotency (no duplicate canonical fact); a source change recording a NEW
// temporal version without rewriting the prior; as-of reproducibility; unmapped-
// column ignore; unmapped-board (scope) rejection; legitimate-zero vs missing;
// and protected actuals (an unmapped Realized Financial Value is never written).
//
// Isolation: runs under the real Allianz config (the mapping schema pins it) but
// with a UNIQUE board/item per run, cleaning up only its own rows by board /
// source-record key / event id — never by config_id. Tenant cross-isolation is
// covered by tests/vroTemporalGraph.test.ts and tests/vroQueryInvalidation.test.ts.
//
// Externally gated and NOT exercised here (documented on INN-408): production
// webhook subscription registration, live provider read-back and post-publish
// evidence; and the Excel Import Center arm (covered by vroImportCenterFlow).

const dbAvailable = Boolean(process.env.DATABASE_URL);
const config = ALLIANZ_VRO_CONFIG_ID;
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

type RefreshCall = { configId: string; details?: { entityId?: string; entityType?: string; targetFields?: string[] } };

function mapping(boardId: string) {
  return {
    configId: config,
    boardId,
    version: "1",
    entityType: "business_case",
    columns: {
      modeled_value: { targetField: "modeledValue" },
      evaluation_notes: { targetField: "evaluationNotes" },
    },
  };
}

function item(boardId: string, itemId: string, opts: { modeled: number; note: string; updatedAt: string }) {
  return {
    id: itemId,
    name: "Rehearsal business case",
    state: "active",
    board: { id: boardId },
    group: { id: "g1", title: "Business Case Under Review" },
    updated_at: opts.updatedAt,
    column_values: [
      { id: "modeled_value", title: "Modeled Value", type: "numeric", text: String(opts.modeled), value: JSON.stringify({ number: String(opts.modeled) }) },
      { id: "evaluation_notes", title: "Evaluation Summary", type: "long_text", text: opts.note, value: null as unknown as string },
      // Deliberately UNMAPPED — a realized/actual value that must never become a fact.
      { id: "actual_value", title: "Realized Financial Value", type: "numeric", text: "90000", value: JSON.stringify({ number: "90000" }) },
    ],
  };
}

function webhook(payloadEvent: Record<string, unknown>, ids: { eventId: string; deliveryId: string }): WebhookEvent {
  return {
    id: ids.eventId,
    webhookEndpointId: null,
    eventType: "monday:change_column_value",
    externalEventId: ids.deliveryId,
    payload: JSON.stringify({ event: payloadEvent }),
    headers: null,
    signature: null,
    signatureValid: "true",
    status: "received",
    processingError: null,
    syncJobRunId: null,
    receivedAt: new Date(),
    processedAt: null,
  };
}

function deps(
  map: ReturnType<typeof mapping>,
  rereadItem: (boardId: string, itemId: string) => Promise<ReturnType<typeof item>>,
  refreshes: RefreshCall[],
) {
  return {
    store: {
      async getMcpAdapters() {
        return [{ id: "monday-rehearsal", adapterType: "monday", configuration: JSON.stringify({ mondayVroMapping: map }) }];
      },
      async getWebhookEvents() { return []; },
      async updateWebhookEventStatus() {},
    },
    rereadItem: rereadItem as unknown as (boardId: string, itemId: string) => Promise<any>,
    publishRefresh(configId: string, details?: RefreshCall["details"]) { refreshes.push({ configId, details }); },
  };
}

// Durably record the inbound webhook (satisfies the facts table FK), then process
// it through the real canonical path. onConflictDoNothing makes a replay of the
// same delivery a no-op at the receipt layer.
async function run(evt: WebhookEvent, dependencies: ReturnType<typeof deps>) {
  await db.insert(webhookEvents).values(evt).onConflictDoNothing();
  return processMondayWebhookEvent(evt, dependencies);
}

async function liveModeled(key: string): Promise<Array<{ value: unknown; recorded_at: string | Date }>> {
  const r: any = await db.execute(sql`
    SELECT f.value, f.recorded_at FROM vro_graph_facts f
    WHERE f.config_id=${config} AND f.source_record_key=${key} AND f.property_key='modeledValue'
      AND NOT EXISTS (SELECT 1 FROM vro_graph_facts s
        WHERE s.config_id=f.config_id AND s.supersedes_fact_id=f.id)`);
  return (r.rows ?? r) as Array<{ value: unknown; recorded_at: string | Date }>;
}

async function asOfModeled(key: string, asOf: Date): Promise<unknown> {
  const r: any = await db.execute(sql`
    SELECT f.value FROM vro_graph_facts f
    WHERE f.config_id=${config} AND f.source_record_key=${key} AND f.property_key='modeledValue'
      AND f.recorded_at <= ${asOf}
      AND NOT EXISTS (SELECT 1 FROM vro_graph_facts s
        WHERE s.config_id=f.config_id AND s.supersedes_fact_id=f.id AND s.recorded_at <= ${asOf})`);
  return (r.rows ?? r)[0]?.value;
}

test("INN-408 Monday→VRO canonical-path rehearsal (isolated fixtures)", { skip: !dbAvailable }, async () => {
  await ensureMondayVroTemporalFactSchema();
  const tag = randomUUID();
  const board = `rehearsal-board-${tag}`;
  const itemId = `rehearsal-item-${tag}`;
  const key = `monday:${board}:${itemId}`;
  const refreshes: RefreshCall[] = [];
  const map = mapping(board);
  const withItem = (modeled: number, note: string, updatedAt: string) =>
    deps(map, async () => item(board, itemId, { modeled, note, updatedAt }), refreshes);

  try {
    // 1. Receipt → re-read → typed mapping → graph projection → refresh.
    const e1 = webhook({ boardId: board, itemId }, { eventId: `e1-${tag}`, deliveryId: `d1-${tag}` });
    const first = await run(e1, withItem(1_000_000, "Initial modeled estimate.", "2026-10-01T00:00:00.000Z"));
    assert.deepEqual(first, { status: "processed", factCount: 2 });
    const refresh = refreshes.find(r => r.configId === config);
    assert.ok(refresh, "a tenant-scoped refresh is published");
    assert.equal(refresh!.details?.entityType, "business_case");
    assert.ok(refresh!.details?.targetFields?.includes("modeledValue"));

    let live = await liveModeled(key);
    assert.equal(live.length, 1, "one live modeled-value fact after the first event");
    assert.equal(Number(live[0].value), 1_000_000);

    // Protected actuals: the unmapped Realized Financial Value is never a fact.
    const realized: any = await db.execute(sql`
      SELECT count(*)::int AS n FROM vro_graph_facts
      WHERE config_id=${config} AND source_record_key=${key} AND property_key='realizedValue'`);
    assert.equal((realized.rows ?? realized)[0].n, 0);
    // The modeled value is recorded as a forecast, never a realized/actual fact.
    const factType: any = await db.execute(sql`
      SELECT fact_type FROM vro_graph_facts
      WHERE config_id=${config} AND source_record_key=${key} AND property_key='modeledValue'
      ORDER BY recorded_at DESC LIMIT 1`);
    assert.equal((factType.rows ?? factType)[0].fact_type, "modeled_forecast");

    const firstRecordedAt = new Date(live[0].recorded_at as string | Date);
    firstRecordedAt.setTime(firstRecordedAt.getTime() + 10);

    // 2. Replay the SAME event → idempotent, no duplicate canonical fact.
    const replay = await run(e1, withItem(1_000_000, "Initial modeled estimate.", "2026-10-01T00:00:00.000Z"));
    assert.equal(replay.status, "processed");
    assert.equal((await liveModeled(key)).length, 1, "replay creates no duplicate fact");

    // 3. Source value change (new delivery) → NEW temporal version, prior preserved.
    await sleep(25);
    const e2 = webhook({ boardId: board, itemId }, { eventId: `e2-${tag}`, deliveryId: `d2-${tag}` });
    const changed = await run(e2, withItem(2_000_000, "Revised modeled estimate.", "2026-10-15T00:00:00.000Z"));
    assert.equal(changed.status, "processed");
    live = await liveModeled(key);
    assert.equal(live.length, 1, "current view shows a single live modeled-value fact");
    assert.equal(Number(live[0].value), 2_000_000, "current view reflects the revision");

    // 4. As-of reproducibility: the earlier recorded-time answer is unchanged.
    assert.equal(Number(await asOfModeled(key, firstRecordedAt)), 1_000_000,
      "as-of query reproduces the prior value without rewriting it");

    // 5. Unmapped column change is ignored (no re-read, no fact).
    const e3 = webhook({ boardId: board, itemId, type: "change_column_value", columnId: "vro_human_review_outcome" }, { eventId: `e3-${tag}`, deliveryId: `d3-${tag}` });
    const ignored = await run(e3, deps(map, async () => { throw new Error("unmapped-column change must not re-read"); }, refreshes));
    assert.deepEqual(ignored, { status: "ignored", factCount: 0 });

    // 6. Scope failure: an event for an unmapped board is rejected (not silently dropped).
    const e4 = webhook({ boardId: `unmapped-${tag}`, itemId }, { eventId: `e4-${tag}`, deliveryId: `d4-${tag}` });
    await assert.rejects(() => run(e4, withItem(1, "x", "2026-10-20T00:00:00.000Z")), /no unique, saved allianz vro field mapping/i);

    // 7. Legitimate zero is recorded as 0 (distinct from a missing/null value).
    await sleep(10);
    const e5 = webhook({ boardId: board, itemId }, { eventId: `e5-${tag}`, deliveryId: `d5-${tag}` });
    const zero = await run(e5, withItem(0, "Zero modeled value is a real answer.", "2026-10-20T00:00:00.000Z"));
    assert.equal(zero.status, "processed");
    live = await liveModeled(key);
    assert.equal(live.length, 1);
    assert.equal(Number(live[0].value), 0, "legitimate zero persists, not dropped as missing");
  } finally {
    await db.execute(sql`DELETE FROM monday_vro_temporal_facts WHERE config_id=${config} AND board_id=${board}`);
    await db.execute(sql`DELETE FROM vro_graph_facts WHERE config_id=${config} AND source_record_key=${key}`);
    await db.execute(sql`DELETE FROM vro_graph_relationships WHERE config_id=${config} AND source_record_key=${key}`);
    await db.execute(sql`DELETE FROM vro_graph_entity_versions WHERE config_id=${config} AND source_record_key=${key}`);
    await db.execute(sql`DELETE FROM vro_graph_entities WHERE config_id=${config} AND source_record_key=${key}`);
    await db.execute(sql`DELETE FROM webhook_events WHERE id LIKE ${`%${tag}`}`);
  }
});
