import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAtRiskEpicBudget } from "../server/executiveInsights";

test("computeAtRiskEpicBudget sums estimatedCost of at-risk and red epics only", () => {
  const epics = [
    { status: "at-risk", estimatedCost: 1_000_000 },
    { status: "red", estimatedCost: 2_500_000 },
    { status: "on-track", estimatedCost: 9_000_000 },
    { status: "green", estimatedCost: 4_000_000 },
  ];
  const { amount, count } = computeAtRiskEpicBudget(epics);
  assert.equal(amount, 3_500_000);
  assert.equal(count, 2);
});

test("computeAtRiskEpicBudget ignores non-numeric / missing estimatedCost", () => {
  const epics = [
    { status: "red", estimatedCost: null },
    { status: "at-risk", estimatedCost: "not-a-number" },
    { status: "red", estimatedCost: "1500000" },
  ];
  const { amount, count } = computeAtRiskEpicBudget(epics);
  assert.equal(amount, 1_500_000);
  assert.equal(count, 3);
});

test("computeAtRiskEpicBudget returns zeros when no epics are at risk", () => {
  const epics = [
    { status: "on-track", estimatedCost: 5_000_000 },
    { status: "green", estimatedCost: 1_000_000 },
  ];
  const { amount, count } = computeAtRiskEpicBudget(epics);
  assert.equal(amount, 0);
  assert.equal(count, 0);
});
