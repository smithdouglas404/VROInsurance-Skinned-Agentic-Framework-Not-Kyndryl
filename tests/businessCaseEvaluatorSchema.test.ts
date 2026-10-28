import test from "node:test";
import assert from "node:assert/strict";
import {
  BUSINESS_CASE_EVALUATOR_OUTPUT_VERSION,
  benefitCostRatio,
  budgetProgressGap,
  businessCaseEvaluatorModelSchema,
  businessCaseEvaluatorOutputSchema,
  forecastScenarioValue,
  npv,
  roi,
} from "../shared/businessCaseEvaluator";

// ---- Deterministic math ----

test("NPV, ROI and benefit/cost ratio are distinct computations", () => {
  // benefits 300 over cost 100 (all at t=0 for NPV simplicity).
  const totalBenefit = 300, totalCost = 100;
  assert.equal(roi(totalBenefit, totalCost), 2); // (300-100)/100
  assert.equal(benefitCostRatio(totalBenefit, totalCost), 3); // 300/100
  // NPV of [-100, 110] at 10% = -100 + 110/1.1 = 0 (within float tolerance)
  assert.ok(Math.abs(npv([-100, 110], 0.1) as number) < 1e-9);
  // The three are not the same number for the same scenario.
  assert.notEqual(roi(totalBenefit, totalCost), benefitCostRatio(totalBenefit, totalCost));
});

test("NPV discounts by (1+r)^t and is deterministic", () => {
  const a = npv([-1000, 500, 500, 500], 0.08);
  const b = npv([-1000, 500, 500, 500], 0.08);
  assert.equal(a, b); // deterministic
  const expected = -1000 + 500 / 1.08 + 500 / 1.08 ** 2 + 500 / 1.08 ** 3;
  assert.ok(Math.abs((a as number) - expected) < 1e-9);
});

test("unknown/insufficient inputs return null, never 0", () => {
  assert.equal(roi(300, 0), null); // divide by zero → null, not 0
  assert.equal(benefitCostRatio(300, 0), null);
  assert.equal(roi(Number.NaN, 100), null);
  assert.equal(npv([], 0.1), null);
  assert.equal(npv([-100, Number.NaN], 0.1), null);
  assert.equal(npv([-100, 110], -1), null); // rate <= -1
});

test("budget-progress gap is 'unknown' (not On Track) when inputs are missing", () => {
  const unknown = budgetProgressGap({ approvedBudget: null, actualSpend: 50, progressPct: 40 });
  assert.equal(unknown.status, "unknown");
  assert.equal(unknown.gapPct, null);
  assert.notEqual(unknown.status, "on_track");

  const onTrack = budgetProgressGap({ approvedBudget: 100, actualSpend: 45, progressPct: 40 }); // burn 45, gap 5
  assert.equal(onTrack.status, "on_track");
  assert.equal(onTrack.gapPct, 5);
  assert.equal(onTrack.unit, "percentage_points");

  const review = budgetProgressGap({ approvedBudget: 100, actualSpend: 80, progressPct: 40 }, 15); // gap 40 > 15
  assert.equal(review.status, "review");
});

test("forecast scenario is labeled forecast, never realized, and null on missing inputs", () => {
  const f = forecastScenarioValue({ targetValue: 1000, progressPct: 50, healthMultiplier: 0.85 });
  assert.equal(f?.label, "forecast-scenario");
  assert.equal(f?.realized, false);
  assert.equal(f?.modeledValue, 1000 * 0.5 * 0.85);
  assert.equal(forecastScenarioValue({ targetValue: 1000, progressPct: null, healthMultiplier: 0.85 }), null);
  assert.equal(forecastScenarioValue({ targetValue: 1000, progressPct: 50, healthMultiplier: 1.5 }), null); // health out of range
});

// ---- Output schema ----

const validOutput = () => ({
  schemaVersion: BUSINESS_CASE_EVALUATOR_OUTPUT_VERSION,
  authority: "advisory-only" as const,
  summary: "Target value and implementation cost are currency-comparable; ROI exceeds the proposed 10x trigger and is flagged for Finance review.",
  completeness: [
    { field: "currency", state: "present", evidence: ["case:BC-1/currency=EUR"] },
    { field: "period", state: "present", evidence: ["case:BC-1/period=FY26"] },
    { field: "cashFlow", state: "present", evidence: ["case:BC-1/cashflows"] },
    { field: "baseline", state: "missing", evidence: [] },
    { field: "kpi", state: "present", evidence: ["case:BC-1/kpi/combined-ratio"] },
    { field: "evidence", state: "invalid", evidence: ["case:BC-1/attachment"] },
  ],
  financials: { npv: 12_000_000, roi: 11.2, benefitCostRatio: 12.2, discountRate: 0.08, basis: "NPV over a 5-year ramp; ROI and BCR over total discounted benefit and cost." },
  forecastScenario: { label: "forecast-scenario" as const, realized: false as const, targetValue: 1_000_000, progressPct: 50, healthMultiplier: 0.85, modeledValue: 425_000 },
  budgetProgress: { burnPct: 80, progressPct: 40, gapPct: 40, thresholdPct: 15, unit: "percentage_points" as const, status: "review" as const, interpretation: "Spend is 40.0pp ahead of progress (> 15pp proposed trigger); flag for human review." },
  reviewTriggers: [
    { kind: "roi_above_threshold" as const, threshold: 10, observed: 11.2, action: "flag_for_review" as const, note: "ROI exceeds the proposed 10x configurable review trigger; not an auto-rejection." },
  ],
  riskNotes: ["Involves core policy administration and PII; recommend specialist review."],
  uncertainties: ["Baseline is missing, so ROI cannot be anchored to a validated starting point."],
});

test("a complete advisory evaluation is accepted", () => {
  assert.equal(businessCaseEvaluatorOutputSchema.safeParse(validOutput()).success, true);
});

test("null financial measures are accepted (unknown, not fabricated)", () => {
  const out = validOutput();
  out.financials = { npv: null, roi: null, benefitCostRatio: null, discountRate: 0.08, basis: "Inputs incomplete; measures left null rather than defaulted to zero." };
  assert.equal(businessCaseEvaluatorOutputSchema.safeParse(out).success, true);
});

test("BOUNDARY: a review trigger may only flag for review, never reject", () => {
  const out = validOutput();
  (out.reviewTriggers[0] as { action: string }).action = "reject";
  assert.equal(businessCaseEvaluatorOutputSchema.safeParse(out).success, false);
});

test("BOUNDARY: no approval / sign-off / advance / realized-value field is allowed", () => {
  for (const extra of [
    { decision: "approved" },
    { approved: true },
    { signOff: "finance" },
    { actuarialSignOff: "pending" },
    { advanceToStage: "Approved" },
    { realizedFinancialValue: 5_000_000 },
    { fundingApproved: true },
  ]) {
    assert.equal(businessCaseEvaluatorOutputSchema.safeParse({ ...validOutput(), ...extra }).success, false);
  }
});

test("BOUNDARY: the forecast scenario cannot declare itself realized", () => {
  const out = validOutput();
  (out.forecastScenario as { realized: boolean }).realized = true;
  assert.equal(businessCaseEvaluatorOutputSchema.safeParse(out).success, false);
});

test("output must declare advisory-only authority and the pinned schema version", () => {
  assert.equal(businessCaseEvaluatorOutputSchema.safeParse({ ...validOutput(), authority: "authoritative" }).success, false);
  assert.equal(businessCaseEvaluatorOutputSchema.safeParse({ ...validOutput(), schemaVersion: 2 }).success, false);
});

test("duplicate completeness entries for the same field are rejected", () => {
  const out = validOutput();
  out.completeness.push({ field: "currency", state: "present", evidence: [] });
  assert.equal(businessCaseEvaluatorOutputSchema.safeParse(out).success, false);
});

test("transport model schema accepts the shape without array bounds", () => {
  const many = validOutput();
  many.reviewTriggers = Array.from({ length: 30 }, () => ({
    kind: "other" as const, threshold: 1, observed: null, action: "flag_for_review" as const, note: "Configurable review trigger flagged for a human.",
  }));
  assert.equal(businessCaseEvaluatorModelSchema.safeParse(many).success, true);
  assert.equal(businessCaseEvaluatorOutputSchema.safeParse(many).success, false); // >12 triggers
});
