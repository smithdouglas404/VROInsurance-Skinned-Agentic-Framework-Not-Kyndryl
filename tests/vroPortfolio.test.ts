import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { applyVroCommand, businessCaseVroInputs, createVroWorkspace, defaultVroRequestFields, calculateVroValue, VroConflictError } from "../shared/vroAgent";
import { applyVroPortfolio, approvedVroBaseline, createVroPortfolio, vroPortfolioTotals, vroRecommendations, vroActionHistory,
  vroSkillRunFreshness, validateVroSkill, defaultPropertySample, type VroPortfolioCommand } from "../shared/vroPortfolio";
import { calculateCaseFinancials } from "../shared/businessCaseLifecycle";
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
  assert.deepEqual(vroSkillRunFreshness(state, state.skillRuns[0]), { status: "unknown", reasons: [] },
    "Legacy runs do not gain fabricated dependency history.");
  assert.deepEqual(vroRecommendations(state, now).filter(r => r.id.includes(":skill:")), first);
  state.benefits[0].version++;
  assert.equal(vroRecommendations(state, now).filter(r => r.id.includes(":skill:")).length, 0);
});
test("recommendations connect current KPI evidence to linked project delivery risk and a next action", () => {
  const state = createVroPortfolio(now);
  state.benefits[0].projectId = "delayed-project";
  const recommendations = vroRecommendations(state, now, [{
    id: "delayed-project", name: "Claims Service Modernization", status: "Delayed", divisionId: "pc", divisionName: "Property-Casualty",
    valueStreamId: "claims-stream", owner: "Delivery lead", description: "Claims operating model",
  }]);
  const kpi = recommendations.find(r => r.id === "policy-amendment:kpi");
  const delivery = recommendations.find(r => r.id === "policy-amendment:delivery");
  assert.match(kpi?.reason ?? "", /Self-service containment: 12% against 15%/);
  assert.match(kpi?.action ?? "", /servicing owner/);
  assert.equal(delivery?.projectId, "delayed-project");
  assert.match(delivery?.reason ?? "", /Claims Service Modernization: Delayed/);
  assert.match(delivery?.action ?? "", /delivery dependencies/);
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
test("business-case conversion preserves adoption, benefit, operating-cost and AI-cost assumptions in the VRO bridge", () => {
  const financials = {
    volume: 10_000, unitCost: 10, expectedBenefitPct: 25, operatingCost: 1_000,
    cashConversionPct: 50, implementationCost: 100_000, currency: "EUR", period: "FY2027",
    adoptionPct: 100, containmentPct: 25, handlingReductionPct: 100, aiRunCostPerUnit: 2,
  };
  const caseValue = calculateCaseFinancials(financials);
  const vroValue = calculateVroValue(businessCaseVroInputs(financials));
  assert.equal(vroValue.grossCapacity, caseValue.grossAnnualBenefit);
  assert.equal(vroValue.netCapacity, caseValue.netAnnualCapacity);
  assert.equal(vroValue.annualCashValue, caseValue.annualCashBenefit);
});
test("enterprise totals separate forecast, Finance-validated cash, value at risk, attention and baseline period", () => {
  const state = createVroPortfolio(now);
  const benefit = state.benefits[0];
  state.benefits[0] = { ...benefit, adopted: true, projectId: "annual-project" };
  state.benefits.push({ ...benefit, id: "prior-period-benefit", adopted: true, projectId: "prior-period-project", baselinePeriod: "FY2025" });
  state.actions = [{ id: "open-conversion", benefitId: benefit.id, title: "Convert capacity", owner: "Operations", dueDate: "2026-11-01", status: "open", evidence: "", cause: "Conversion dependency", cadence: "once" }];
  state.reviews = [];

  const forecast = calculateVroValue(benefit.inputs).annualCashValue;
  const pending = vroPortfolioTotals(state);
  assert.equal(pending.period, "Annual");
  assert.equal(pending.forecast, forecast);
  assert.equal(pending.delivered, 0);
  assert.equal(pending.atRisk, forecast);
  assert.equal(pending.adoptedBenefits, 1);
  assert.equal(pending.openActions, 1);

  state.actions[0].status = "done";
  state.reviews.unshift({ id: "finance-review", benefitId: benefit.id, benefitVersion: benefit.version, kind: "finance", decision: "approve",
    amount: 1_250_000, notes: "Evidence reviewed.", actor: "CFO", at: now, snapshot: structuredClone(state.benefits[0]) });
  const validated = vroPortfolioTotals(state);
  assert.equal(validated.forecast, forecast);
  assert.equal(validated.delivered, 1_250_000);
  assert.equal(validated.atRisk, 0);
  assert.equal(validated.adoptedBenefits, 1);
  assert.equal(validated.openActions, 0);
});
test("saved VRO financial inputs retain precision beyond their compact display", () => {
  const h = harness();
  const source = h.state.benefits[0];
  const updated = h.run({ type: "save_benefit", benefit: {
    id: source.id, name: source.name, projectId: source.projectId, owner: source.owner, route: source.route, phase: source.phase,
    baselinePeriod: source.baselinePeriod, baselineReference: "Benefit baseline workbook, tab 4",
    inputs: { ...source.inputs, implementationCost: 12_345.6789, baselineCost: 123.4567 },
    metric: source.metric, baseline: 1.234567, target: 9.876543, current: 4.567891, unit: source.unit,
  } });
  assert.equal(updated.benefits[0].inputs.implementationCost, 12_345.6789);
  assert.equal(updated.benefits[0].inputs.baselineCost, 123.4567);
  assert.equal(updated.benefits[0].baseline, 1.234567);
  assert.equal(updated.benefits[0].target, 9.876543);
  assert.equal(updated.benefits[0].current, 4.567891);
  assert.equal(updated.benefits[0].baselineReference, "Benefit baseline workbook, tab 4");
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
test("accepting and dismissing recommendations persist distinct reviewer decisions", () => {
  const h = harness();
  const [first, second] = vroRecommendations(h.state, now);
  h.run({ type: "recommendation", recommendationId: first.id, status: "accepted" });
  h.run({ type: "recommendation", recommendationId: second.id, status: "dismissed" });
  assert.equal(h.state.recommendationReviews.find(r => r.id === first.id)?.status, "accepted");
  assert.equal(h.state.recommendationReviews.find(r => r.id === second.id)?.status, "dismissed");
  assert.ok(vroRecommendations(h.state, now).some(r => r.id === first.id));
  assert.ok(!vroRecommendations(h.state, now).some(r => r.id === second.id));
  assert.equal(h.state.events.filter(e => e.type === "recommendation").length, 2);
});
test("benefit creation and revision require a nonempty baseline source reference", () => {
  const seeded = createVroPortfolio(now);
  assert.ok(seeded.benefits.every(b => b.baselineReference.trim()));
  const h = harness(), source = h.state.benefits[0];
  const { version, adopted, ...fields } = source;
  const incomplete = { ...fields, id: "missing-baseline-reference", baselineReference: "  " };
  assert.throws(() => applyVroPortfolio(h.state, {
    id: randomUUID(), expectedVersion: h.state.version,
    command: { type: "save_benefit", benefit: incomplete },
  }, "owner", now));
  assert.equal(h.state.benefits.length, 1, "a rejected incomplete revision leaves the saved record unchanged");
  const next = applyVroPortfolio(h.state, {
    id: randomUUID(), expectedVersion: h.state.version,
    command: { type: "save_benefit", benefit: { ...fields, id: "supported-benefit", baselineReference: "research/baseline.md" } },
  }, "owner", now);
  const supported = next.benefits.find(b => b.id === "supported-benefit")!;
  assert.equal(supported.baselineReference, "research/baseline.md");
  const { version: savedVersion, adopted: savedAdoption, ...unchanged } = supported;
  assert.throws(() => applyVroPortfolio(next, {
    id: randomUUID(), expectedVersion: next.version,
    command: { type: "save_benefit", benefit: unchanged },
  }, "owner", now), /change/);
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
test("owner action evidence unlocks a new Finance review after return without replacing the approved baseline", () => {
  const h = harness();
  h.run({ type: "adopt_benefit", benefitId: "policy-amendment", projectId: "project" });
  h.run({ type: "review", benefitId: "policy-amendment", kind: "baseline", decision: "approve", amount: 0, notes: "Baseline measures, period and source reviewed." });
  const baselineReview = approvedVroBaseline(h.state, h.state.benefits[0])!;
  const returned = { type: "review" as const, benefitId: "policy-amendment", kind: "finance" as const, decision: "return" as const, amount: 0, notes: "Attach capacity and cash-conversion evidence." };
  h.run(returned);
  assert.throws(() => h.run(returned), /material value or conversion-action change/);
  const versionBeforeOwnerResponse = h.state.benefits.find(b => b.id === "policy-amendment")!.version;
  for (const action of [...h.state.actions].filter(a => a.benefitId === "policy-amendment" && a.cadence !== "quarterly"))
    h.run({ type: "save_action", action: { ...action, status: "done", evidence: "Capacity and cash bridge workpapers reconciled to the same period." } });
  const revised = h.state.benefits.find(b => b.id === "policy-amendment")!;
  assert.ok(revised.version > versionBeforeOwnerResponse);
  assert.equal(approvedVroBaseline(h.state, revised)?.id, baselineReview.id, "action evidence does not replace an unchanged approved baseline");
  const latestAction = h.state.actions.find(a => a.benefitId === "policy-amendment" && a.cadence !== "quarterly")!;
  assert.throws(() => h.run({ type: "save_action", action: latestAction }), /change or new supporting evidence/);
  h.run({ type: "review", benefitId: "policy-amendment", kind: "finance", decision: "approve", amount: 1_500_000, notes: "Re-review the revised owner evidence and confirm the annual cash bridge." });
  assert.equal(h.state.reviews[0].decision, "approve");
  assert.equal(vroPortfolioTotals(h.state).delivered, 1_500_000);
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
