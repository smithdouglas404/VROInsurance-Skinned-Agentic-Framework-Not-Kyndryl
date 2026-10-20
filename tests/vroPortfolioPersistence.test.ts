import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db, pool } from "../server/db";
import { vroPortfolioWorkspaces } from "../shared/schema";
import { createVroPortfolioStore, ensureVroPortfolioSchema } from "../server/vroPortfolioStore";
import { createDatabaseVroAgentStore } from "../server/vroAgentStore";
import { ALLIANZ_VRO_CONFIG_ID as tenant, defaultVroRequestFields } from "../shared/vroAgent";
import { createVroPortfolio, validateVroSkill } from "../shared/vroPortfolio";

test.after(async () => { await pool.end(); });
test("database transactions preserve VRO edits, immutable skill runs and active policy enforcement without retaining test data", async () => {
  await ensureVroPortfolioSchema();
  const rollback = new Error("rollback verification transaction");
  await assert.rejects(db.transaction(async tx => {
    await tx.insert(vroPortfolioWorkspaces).values({ configId: tenant, state: createVroPortfolio() })
      .onConflictDoUpdate({ target: vroPortfolioWorkspaces.configId, set: { state: createVroPortfolio() } });
    const store = createVroPortfolioStore(tx as typeof db);
    let state = await store.load(tenant);
    const active = state.skills.find(s => s.skill === "policy-review")!;
    state = await store.command(tenant, { id: randomUUID(), expectedVersion: state.version, command: {
      type: "draft_skill", skill: "policy-review", instructions: active.instructions,
      requirement: active.requirement, controlId: active.controlId, threshold: 3_000_000,
    } }, "test-reviewer");
    const revision = state.skills[0];
    state = await store.recordRun(tenant, state.version, { id: randomUUID(), skillVersionId: revision.id,
      benefitId: "policy-amendment", at: new Date().toISOString(), status: "completed", runtime: "application-validation",
      input: { currentSumInsured: 5_000_000, requestedSumInsured: 7_500_000 },
      findings: validateVroSkill(state, revision, "policy-amendment"), output: "Versioned validator completed." }, "test-reviewer");
    state = await store.command(tenant, { id: randomUUID(), expectedVersion: state.version, command: {
      type: "activate_skill", versionId: revision.id,
    } }, "test-reviewer");
    assert.equal((await store.load(tenant)).skills.find(s => s.active && s.skill === "policy-review")?.id, revision.id);
    const policy = createDatabaseVroAgentStore(tx as typeof db);
    const workspace = await policy.mutate(tenant, { type: "create_run", id: randomUUID(), area: "commercial", profile: "property", risk: "low",
      fields: defaultVroRequestFields("commercial", "high", "property") }, "test-underwriter");
    assert.equal(workspace.runs[0].risk, "low");
    assert.equal(workspace.runs[0].status, "completed");
    assert.equal(workspace.runs[0].ruleVersionId, revision.id);
    await assert.rejects(store.load("nextera"), /Allianz/);
    throw rollback;
  }), error => error === rollback);
});
