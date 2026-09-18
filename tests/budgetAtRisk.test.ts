import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregateAtRiskEpicBudgets as computeAtRiskEpicBudget } from "../shared/projectBudget";

test("computeAtRiskEpicBudget sums estimatedCost of at-risk and red epics only", () => {
  const epics = [
    { status: "at-risk", estimatedCost: 1_000_000, budgetUnit: "USD units" },
    { status: "red", estimatedCost: 2.5, budgetUnit: "$m" },
    { status: "on-track", estimatedCost: 9_000_000 },
    { status: "green", estimatedCost: 4_000_000 },
  ];
  const { amount, count } = computeAtRiskEpicBudget(epics);
  assert.equal(amount, 3_500_000);
  assert.equal(count, 2);
});

test("computeAtRiskEpicBudget discloses missing metadata and amounts instead of zero", () => {
  const epics = [
    { status: "red", estimatedCost: null },
    { status: "at-risk", estimatedCost: "not-a-number" },
    { status: "red", estimatedCost: "1500000", budgetUnit: "USD units" },
  ];
  const { amount, count, budgetSummary } = computeAtRiskEpicBudget(epics);
  assert.equal(amount, null);
  assert.equal(budgetSummary.byCurrency.USD.total, 1_500_000);
  assert.equal(budgetSummary.excluded.length, 2);
  assert.equal(count, 3);
});

test("computeAtRiskEpicBudget returns a zero count and no invented currency when none are at risk", () => {
  const epics = [
    { status: "on-track", estimatedCost: 5_000_000 },
    { status: "green", estimatedCost: 1_000_000 },
  ];
  const { amount, count } = computeAtRiskEpicBudget(epics);
  assert.equal(amount, null);
  assert.equal(count, 0);
});

test("at-risk epic costs normalize status aliases and never perform FX or guess missing scales", () => {
  const result = computeAtRiskEpicBudget([
    { status: " AT_RISK ", estimatedCost: 2, budgetUnit: "$m" },
    { status: "critical", estimatedCost: 3, budgetUnit: "GBP m" },
    { status: "blocked", estimatedCost: 50, budgetUnit: "USD" },
    { status: "planning", estimatedCost: 999, budgetUnit: "$m" },
  ]);
  assert.equal(result.count, 3);
  assert.equal(result.amount, null);
  assert.equal(result.budgetSummary.byCurrency.USD.total, 2_000_000);
  assert.equal(result.budgetSummary.byCurrency.GBP.total, 3_000_000);
  assert.equal(result.budgetSummary.excluded.length, 1);
});
