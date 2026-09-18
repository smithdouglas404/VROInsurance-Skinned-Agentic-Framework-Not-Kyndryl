import assert from "node:assert/strict";
import test from "node:test";
import { getDeliveryQuickMetrics, type DeliveryProject } from "../shared/deliveryQuickMetrics";

const project = (id: string, status: string | null, spent: string | null = "25", budget: string | null = "100"): DeliveryProject =>
  ({ id, configId: "tenant", name: id, status, budgetSpent: spent, budgetTotal: budget });

test("delivery risk uses recorded statuses, separates unassessed work and excludes closed/foreign projects", () => {
  const result = getDeliveryQuickMetrics([
    project("active", "active"), project("risk", "at-risk"), project("late", "delayed"),
    project("critical", "critical"), project("blocked", "blocked"), project("plan", "planning"),
    project("unknown", null), project("done", "completed"), project("cancelled", "canceled"),
    { ...project("foreign", "critical"), configId: "other" },
  ], "tenant");
  assert.equal(result.open.length, 7);
  assert.equal(result.onTrack.length, 1);
  assert.equal(result.atRisk.length, 2);
  assert.equal(result.critical.length, 2);
  assert.equal(result.other.length, 2);
});

test("budget averages per-project ratios without adding unlike currency or scale amounts", () => {
  const result = getDeliveryQuickMetrics([
    project("small", "active", "2", "4"), project("large", "active", "250000", "1000000"),
  ], "tenant");
  assert.equal(result.averageBudgetUsed, 37.5);
  assert.equal(result.overBudget, 0);
});

test("missing, invalid and zero budgets are excluded; recorded zero spending and overspend remain valid", () => {
  const result = getDeliveryQuickMetrics([
    project("empty", "active", ""), project("missing", "active", null),
    project("bad", "active", "invalid"), project("infinite", "active", "Infinity"),
    project("negative", "active", "-1"), project("zero-budget", "active", "1", "0"),
    project("unspent", "active", "0"), project("over", "active", "150"),
    project("closed", "completed", "500"),
  ], "tenant");
  assert.equal(result.budgets.length, 2);
  assert.equal(result.averageBudgetUsed, 75);
  assert.equal(result.overBudget, 1);
  assert.equal(result.budgets[0].project.id, "over");
});

test("empty scope shows unavailable budget rather than fabricated zero", () => {
  const result = getDeliveryQuickMetrics([], "tenant");
  assert.equal(result.averageBudgetUsed, null);
  assert.equal(result.open.length, 0);
});