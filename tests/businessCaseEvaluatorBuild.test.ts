import test from "node:test";
import assert from "node:assert/strict";
import { buildBusinessCaseEvaluation } from "../server/businessCaseAiops";
import { businessCaseEvaluatorOutputSchema } from "../shared/businessCaseEvaluator";

const financials = () => ({
  volume: 100_000,
  unitCost: 10,
  expectedBenefitPct: 50,
  operatingCost: 100_000,
  cashConversionPct: 60,
  implementationCost: 2_000_000,
  currency: "EUR",
  period: "FY26",
});

test("builds a schema-valid advisory evaluation from case financials", () => {
  const out = buildBusinessCaseEvaluation({ financials: financials() });
  assert.equal(businessCaseEvaluatorOutputSchema.safeParse(out).success, true);
  assert.equal(out.authority, "advisory-only");
  assert.equal(out.financials.discountRate, 0.08);
  // NPV, ROI and benefit/cost ratio are present, distinct numbers.
  assert.equal(typeof out.financials.npv, "number");
  assert.equal(typeof out.financials.roi, "number");
  assert.equal(typeof out.financials.benefitCostRatio, "number");
  assert.notEqual(out.financials.roi, out.financials.benefitCostRatio);
});

test("configurable triggers fire as flag_for_review, never reject", () => {
  const out = buildBusinessCaseEvaluation({
    financials: financials(),
    actuals: { combinedRatioImpactPct: 3, approvedBudget: 100, actualSpend: 90, progressPct: 30 },
  });
  const kinds = out.reviewTriggers.map(t => t.kind);
  assert.ok(kinds.includes("combined_ratio_impact_above_threshold"));
  assert.ok(kinds.includes("budget_progress_gap"));
  assert.ok(out.reviewTriggers.every(t => t.action === "flag_for_review"));
  assert.equal(out.budgetProgress.status, "review");
});

test("forecast scenario is emitted only when requested, labeled forecast and not realized", () => {
  const withForecast = buildBusinessCaseEvaluation({
    financials: financials(),
    actuals: { targetValue: 1_000_000, progressPct: 50, healthMultiplier: 0.85 },
  });
  assert.equal(withForecast.forecastScenario?.label, "forecast-scenario");
  assert.equal(withForecast.forecastScenario?.realized, false);
  assert.equal(withForecast.forecastScenario?.modeledValue, 1_000_000 * 0.5 * 0.85);

  const noForecast = buildBusinessCaseEvaluation({ financials: financials() });
  assert.equal(noForecast.forecastScenario, null);
});

test("zero total cost yields null ROI/BCR (never Infinity or 0) and still validates", () => {
  const out = buildBusinessCaseEvaluation({
    financials: { ...financials(), implementationCost: 0, operatingCost: 0 },
  });
  assert.equal(out.financials.roi, null);
  assert.equal(out.financials.benefitCostRatio, null);
  assert.equal(typeof out.financials.npv, "number"); // npv still computable from benefit flows
  assert.equal(businessCaseEvaluatorOutputSchema.safeParse(out).success, true);
});

test("missing currency is marked missing and surfaces an uncertainty (not defaulted)", () => {
  const out = buildBusinessCaseEvaluation({ financials: { ...financials(), currency: "" } });
  const currency = out.completeness.find(c => c.field === "currency");
  assert.equal(currency?.state, "missing");
  assert.ok(out.uncertainties.length > 0);
});

test("budget-progress gap is 'unknown' (not On Track) when no budget actuals are supplied", () => {
  const out = buildBusinessCaseEvaluation({ financials: financials() });
  assert.equal(out.budgetProgress.status, "unknown");
  assert.equal(out.budgetProgress.gapPct, null);
});
