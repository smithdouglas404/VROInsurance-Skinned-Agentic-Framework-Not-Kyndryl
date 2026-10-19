import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db, pool } from "../server/db";
import { createDatabaseVroAgentStore, databaseVroAgentStore, ensureVroAgentSchema } from "../server/vroAgentStore";
import { ALLIANZ_VRO_CONFIG_ID, defaultVroRequestFields } from "../shared/vroAgent";

test("database VRO saves and decisions survive reload, serialize versions and roll back without leaving fixture data", async () => {
  await ensureVroAgentSchema();
  const id = randomUUID();
  const rollback = new Error("Intentional persistence-test rollback");
  await assert.rejects(db.transaction(async tx => {
    const store = createDatabaseVroAgentStore(tx as unknown as typeof db);
    const original = await store.load(ALLIANZ_VRO_CONFIG_ID);
    await store.mutate(ALLIANZ_VRO_CONFIG_ID, {
      type: "create_run", area: "commercial", risk: "high", id,
      fields: defaultVroRequestFields("commercial", "high"),
    }, "test-reviewer");
    const reloaded = await store.load(ALLIANZ_VRO_CONFIG_ID);
    const run = reloaded.runs.find(r => r.id === id)!;
    assert.equal(run.status, "awaiting_review");
    assert.equal(run.events[0].actor, "test-reviewer");
    const command = {
      type: "decide" as const, runId: id, expectedVersion: run.version,
      decisionId: randomUUID(), action: "approve" as const, notes: "Reviewed in transaction.", surchargePct: 8,
    };
    await store.mutate(ALLIANZ_VRO_CONFIG_ID, command, "test-reviewer");
    await store.mutate(ALLIANZ_VRO_CONFIG_ID, command, "test-reviewer");
    const approved = (await store.load(ALLIANZ_VRO_CONFIG_ID)).runs.find(r => r.id === id)!;
    assert.equal(approved.status, "completed");
    assert.equal(approved.events.length, 2);
    assert.equal(approved.version, 2);
    assert.deepEqual(reloaded.scenarios, original.scenarios);
    await assert.rejects(store.load("another-tenant"), /available for Allianz/);
    throw rollback;
  }), error => error === rollback);
  assert.ok(!(await databaseVroAgentStore.load(ALLIANZ_VRO_CONFIG_ID)).runs.some(r => r.id === id));
});

test.after(async () => { await pool.end(); });
