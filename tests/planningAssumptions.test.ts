import test from "node:test";
import assert from "node:assert/strict";
import {
  calculatePlanningScenario,
  DEFAULT_PLANNING_ASSUMPTIONS,
  planningAssumptionsSchema,
} from "../shared/planningAssumptions";
import { aggregateBusinessOutcomes } from "../server/businessOutcomes";
import { applyRecordedOutcomeEvidence } from "../shared/businessOutcomeRecordedEvidence";
import { formatCompactCurrency } from "../shared/compactCurrency";

test("planning scenario recalculates year ramp, costs, ROI, NPV and payback from one assumption set", () => {
  const assumptions = {
    initialInvestment: 100,
    annualGrossBenefit: 100,
    annualOperatingCost: 10,
    benefitRamp: [0.5, 0.75, 1, 1, 1] as [number, number, number, number, number],
    progressPercent: 58,
    discountRatePercent: 8,
  };
  const scenario = calculatePlanningScenario(assumptions, "USD");

  assert.equal(scenario.firstYearGrossBenefit, 50);
  assert.equal(scenario.totalBenefits, 425);
  assert.equal(scenario.totalOperatingCost, 50);
  assert.equal(scenario.totalCost, 150);
  assert.equal(scenario.netBenefit, 275);
  assert.equal(scenario.roiPercent, 275 / 150 * 100);
  assert.equal(scenario.progressPercent, 58);
  assert.ok(scenario.npv < scenario.netBenefit);
  assert.equal(scenario.years.length, 5);
  assert.ok(scenario.paybackMonths !== null && scenario.paybackMonths > 12 && scenario.paybackMonths < 24);
});

test("planning assumption validation bounds values and requires a nondecreasing ramp", () => {
  assert.equal(planningAssumptionsSchema.safeParse(DEFAULT_PLANNING_ASSUMPTIONS).success, true);
  assert.equal(planningAssumptionsSchema.safeParse({
    ...DEFAULT_PLANNING_ASSUMPTIONS,
    benefitRamp: [0.8, 0.6, 0.7, 0.9, 1],
  }).success, false);
  assert.equal(planningAssumptionsSchema.safeParse({
    ...DEFAULT_PLANNING_ASSUMPTIONS,
    progressPercent: 101,
  }).success, false);
  assert.equal(planningAssumptionsSchema.safeParse({
    ...DEFAULT_PLANNING_ASSUMPTIONS,
    initialInvestment: 0,
  }).success, false);
});

test("planning assumptions add a scenario card without populating recorded benefit or ROI actuals", () => {
  const scenario = calculatePlanningScenario(DEFAULT_PLANNING_ASSUMPTIONS, "USD");
  const response = aggregateBusinessOutcomes({
    configId: "tenant-one",
    metrics: [],
    businessCases: [],
    okrs: [],
    kpis: [],
    planningScenario: scenario,
  });
  const benefit = response.cards.find((card) => card.id === "business-benefits");
  const returns = response.cards.find((card) => card.id === "business-return");
  const planning = response.cards.find((card) => card.id === "business-planning-scenario");
  assert.equal(benefit?.value, "Awaiting entry");
  assert.equal(returns?.value, "Awaiting entry");
  assert.equal(planning?.value, formatCompactCurrency(scenario.netBenefit, "USD"));

  const periodOverlay = applyRecordedOutcomeEvidence(response, [], {
    periodStart: "2026-01-01",
    periodEnd: "2026-12-31",
  });
  assert.equal(
    periodOverlay.cards.find((card) => card.id === "business-planning-scenario")?.value,
    planning?.value,
  );
});
