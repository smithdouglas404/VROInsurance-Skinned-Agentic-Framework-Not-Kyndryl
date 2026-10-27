import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { db, pool } from "../server/db";
import { vroPortfolioWorkspaces } from "../shared/schema";
import { createVroPortfolioStore, ensureVroPortfolioSchema } from "../server/vroPortfolioStore";
import { createDatabaseVroAgentStore } from "../server/vroAgentStore";
import { ALLIANZ_VRO_CONFIG_ID as tenant, defaultVroRequestFields } from "../shared/vroAgent";
import { buildVroSkillInput, createVroPortfolio, defaultPropertySample, vroSkillRuleFingerprint,
  vroSkillRunRecommendations, validateVroSkill } from "../shared/vroPortfolio";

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
    const input = buildVroSkillInput(state, revision, "policy-amendment", defaultPropertySample);
    const inputFingerprint = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const skillFingerprint = createHash("sha256").update(vroSkillRuleFingerprint(revision)).digest("hex");
    const findings = validateVroSkill(state, revision, "policy-amendment");
    const output = "Versioned validator completed.";
    const at = new Date().toISOString();
    const savedInput = { ...input, fingerprint: inputFingerprint };
    state = await store.recordRun(tenant, state.version, { id: randomUUID(), skillVersionId: revision.id,
      benefitId: "policy-amendment", at, status: "completed", runtime: "application-validation",
      input: savedInput, findings, output, snapshot: {
        configId: tenant, actorId: "test-reviewer", agentId: "allianz-vro-agent", skillVersionId: revision.id,
        skillFingerprint, inputFingerprint,
        dependenciesFingerprint: createHash("sha256").update(JSON.stringify({
          configId: tenant, skillFingerprint, inputFingerprint,
        })).digest("hex"),
        sourceRevision: { portfolioVersion: state.version, benefitVersion: state.benefits[0].version },
        effectiveAsOf: null, recordedAt: at, ontologyVersion: null, mappingVersion: null,
        skill: structuredClone(revision), input: savedInput,
        result: { authority: "advisory-only", status: "completed", runtime: "application-validation", findings,
          recommendations: vroSkillRunRecommendations(state.benefits[0], revision, findings), output },
      } }, "test-reviewer");
    const persistedRun = (await store.load(tenant)).skillRuns[0];
    assert.equal(persistedRun.snapshot?.inputFingerprint, inputFingerprint);
    assert.deepEqual(persistedRun.snapshot?.result.recommendations,
      vroSkillRunRecommendations(state.benefits[0], revision, findings));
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
