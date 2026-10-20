import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { applyVroCommand, createVroWorkspace, defaultVroRequestFields, calculateVroValue, VroConflictError } from "../shared/vroAgent";
import { applyVroPortfolio, createVroPortfolio, vroPortfolioTotals, vroRecommendations, vroActionHistory, validateVroSkill, defaultPropertySample, type VroPortfolioCommand } from "../shared/vroPortfolio";
import { appendVroSkillRun } from "../server/vroPortfolioStore";

const now = "2026-10-20T12:00:00.000Z";
test("a completed current-version skill finding produces stable actionable advice, not fabricated native execution", () => {
  const state = createVroPortfolio(now), skill = state.skills.find(s => s.skill === "policy-review")!, benefit = state.benefits[0];
  state.skillRuns.unshift({ id: randomUUID(), skillVersionId: skill.id, benefitId: benefit.id, at: now,
    status: "completed", runtime: "application-validation", input: { benefit: structuredClone(benefit) },
    findings: validateVroSkill(state, skill, benefit.id), output: "Validation completed." });
  const first = vroRecommendations(state, now).filter(r => r.id.includes(":skill:"));
  assert.equal(first.length, 1);
  assert.match(first[0].action, /authorized underwriter/);
  assert.deepEqual(vroRecommendations(state, now).filter(r => r.id.includes(":skill:")), first);
  state.benefits[0].version++;
  assert.equal(vroRecommendations(state, now).filter(r => r.id.includes(":skill:")).length, 0);
});
test("returning a previously approved baseline raises the review recommendation again", () => {
  const h = harness(), benefit = h.state.benefits[0];
  h.run({ type: "review", benefitId: benefit.id, kind: "baseline", decision: "approve", amount: 0, notes: "Review complete." });
  assert.ok(!vroRecommendations(h.state, now).some(r => r.id === `${benefit.id}:baseline`));
  h.run({ type: "review", benefitId: benefit.id, kind: "baseline", decision: "return", amount: 0, notes: "Clarify the baseline." });
  assert.ok(vroRecommendations(h.state, now).some(r => r.id === `${benefit.id}:baseline`));
});
test("action history retains attributable completion evidence and the original due date after reopening", () => {
  const h = harness(), action = h.state.actions[0];
  h.run({ type: "save_action", action: { ...action, status: "done", evidence: "Signed vendor amendment attached." } });
  h.run({ type: "save_action", action: { ...action, status: "open", dueDate: "2026-12-01", evidence: "Reopened for scope change." } });
  const history = vroActionHistory(h.state, action.id);
  assert.equal(history.length, 2);
  assert.equal(history[0].action.status, "open");
  assert.equal(history[1].action.dueDate, action.dueDate);
  assert.equal(history[1].action.evidence, "Signed vendor amendment attached.");
  assert.equal(history[1].actor, "reviewer");
  assert.equal(vroActionHistory(h.state, "another-action").length, 0);
});
function harness() {
  let state = createVroPortfolio(now);
  return { get state() { return state; }, run(command: VroPortfolioCommand) {
    state = applyVroPortfolio(state, { id: randomUUID(), expectedVersion: state.version, command }, "reviewer", now);
    return state;
  } };
}
test("the call's annual bridge is €2.97M capacity and €1.782M cash, with investment-based payback", () => {
  const b = createVroPortfolio(now).benefits[0], v = calculateVroValue(b.inputs);
  assert.equal(v.netCapacity, 2_970_000);
  assert.equal(v.annualCashValue, 1_782_000);
  assert.equal(calculateVroValue({ ...b.inputs, cashConversionPct: 30 }).annualCashValue, 891_000);
  assert.equal(calculateVroValue({ ...b.inputs, implementationCost: 0 }).paybackMonths, null);
});
test("opportunities do not inflate enterprise totals before explicit adoption, and duplicate project benefits are blocked", () => {
  const h = harness();
  assert.equal(vroPortfolioTotals(h.state).forecast, 0);
  h.run({ type: "adopt_benefit", benefitId: "policy-amendment", projectId: "allianz-project" });
  assert.equal(vroPortfolioTotals(h.state).forecast, 1_782_000);
  const { version, adopted, ...second } = h.state.benefits[0];
  h.run({ type: "save_benefit", benefit: { ...second, id: "second" } });
  assert.throws(() => h.run({ type: "adopt_benefit", benefitId: "second", projectId: "allianz-project" }), /already has/);
});
test("commands are idempotent and reject stale versions or reused IDs", () => {
  const state = createVroPortfolio(now);
  const e = { id: randomUUID(), expectedVersion: 1, command: { type: "gate" as const, benefitId: "policy-amendment", decision: "adjust" as const, notes: "Close conversion gaps first." } };
  const next = applyVroPortfolio(state, e, "owner", now);
  assert.deepEqual(applyVroPortfolio(next, e, "owner", now), next);
  assert.throws(() => applyVroPortfolio(next, { ...e, id: randomUUID() }, "owner", now), VroConflictError);
  assert.throws(() => applyVroPortfolio(next, { ...e, command: { ...e.command, decision: "scale" } }, "owner", now), VroConflictError);
});
test("Finance approval requires resolved actions and a current approved baseline; edits invalidate old approval without changing history", () => {
  const h = harness();
  h.run({ type: "adopt_benefit", benefitId: "policy-amendment", projectId: "project" });
  const review = { type: "review" as const, benefitId: "policy-amendment", kind: "finance" as const, decision: "approve" as const, amount: 1_500_000, notes: "Finance reviewed the bridge and evidence." };
  assert.throws(() => h.run(review), /baseline/);
  for (const a of [...h.state.actions].filter(a => a.cadence !== "quarterly"))
    h.run({ type: "save_action", action: { ...a, status: "done", evidence: "Supporting conversion evidence attached." } });
  h.run({ ...review, kind: "baseline", amount: 0 });
  h.run(review);
  assert.equal(vroPortfolioTotals(h.state).delivered, 1_500_000);
  const old = structuredClone(h.state.reviews[0]);
  const { version, adopted, ...benefit } = h.state.benefits[0];
  h.run({ type: "save_benefit", benefit: { ...benefit, inputs: { ...benefit.inputs, cashConversionPct: 30 } } });
  assert.equal(vroPortfolioTotals(h.state).delivered, 0);
  assert.deepEqual(h.state.reviews[0], old);
  h.run({ ...review, kind: "baseline", amount: 0 });
  h.run({ ...review, kind: "baseline", decision: "return", amount: 0 });
  assert.throws(() => h.run({ ...review, amount: 500_000 }), /baseline/);
});
test("actions have real due dates, evidence and recalculated recommendations", () => {
  const h = harness(), a = h.state.actions[0];
  assert.throws(() => h.run({ type: "save_action", action: { ...a, dueDate: "2026-02-31" } }), /valid due/);
  assert.throws(() => h.run({ type: "save_action", action: { ...a, status: "done" } }), /supporting result/);
  assert.ok(vroRecommendations(h.state, "2026-12-31").some(r => r.id.includes("overdue:")));
  h.run({ type: "recommendation", recommendationId: "policy-amendment:conversion", status: "dismissed" });
  assert.ok(!vroRecommendations(h.state, now).some(r => r.id === "policy-amendment:conversion"));
});
test("skill revisions are immutable, must be tested before activation and reproduce findings against the same snapshot", () => {
  const h = harness(), old = structuredClone(h.state.skills[0]);
  h.run({ type: "draft_skill", skill: "policy-review", instructions: `${old.instructions} Escalate changes above the approved limit.`, threshold: 3_000_000, requirement: old.requirement, controlId: old.controlId });
  const revision = h.state.skills[0];
  assert.equal(revision.version, 2);
  assert.deepEqual(h.state.skills.find(s => s.id === old.id), old);
  assert.equal(validateVroSkill(h.state, old, "policy-amendment")[0].passed, false);
  const findings = validateVroSkill(h.state, revision, "policy-amendment");
  assert.equal(findings[0].passed, true);
  assert.throws(() => h.run({ type: "activate_skill", versionId: revision.id }), /Test this skill/);
  const state = appendVroSkillRun(h.state, h.state.version, { id: randomUUID(), skillVersionId: revision.id, benefitId: "policy-amendment", at: now,
    runtime: "application-validation", status: "completed", input: { sample: defaultPropertySample }, findings, output: "Deterministic validator results." }, "reviewer");
  const activated = applyVroPortfolio(state, { id: randomUUID(), expectedVersion: state.version, command: { type: "activate_skill", versionId: revision.id } }, "reviewer", now);
  assert.equal(activated.skills.find(s => s.id === revision.id)?.active, true);
  assert.equal(activated.skills.find(s => s.id === old.id)?.active, false);
});
test("Commercial property amendments retain their fields and trigger a real human review when insured exposure increases", () => {
  let state = createVroWorkspace();
  state = applyVroCommand(state, { type: "create_run", id: "property-risk-request", area: "commercial", profile: "property", risk: "low",
    fields: defaultVroRequestFields("commercial", "high", "property") }, "operator", now);
  const run = state.runs[0];
  assert.equal(run.profile, "property"); assert.equal(run.status, "awaiting_review");
  assert.equal(run.fields.requestedSumInsured, "7500000");
  state = applyVroCommand(state, { type: "decide", runId: run.id, decisionId: randomUUID(), expectedVersion: run.version, action: "approve", surchargePct: 5, notes: "Property exposure reviewed." }, "underwriter", now);
  assert.equal(state.runs[0].status, "completed");
  const low = applyVroCommand(state, { type: "create_run", id: "property-contact-request", area: "commercial", profile: "property", risk: "low",
    fields: defaultVroRequestFields("commercial", "low", "property") }, "operator", now);
  assert.equal(low.runs[0].status, "completed");
  assert.equal(state.runs.find(r => r.id === "starter-commercial-high")?.fields.cargo, "Hazardous chemicals");
});
