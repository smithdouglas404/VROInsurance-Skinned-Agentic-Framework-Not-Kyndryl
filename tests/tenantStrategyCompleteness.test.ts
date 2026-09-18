import { test } from "node:test";
import assert from "node:assert/strict";

import {
  modeledOpsEstimate,
  pacificPlanningObjectives,
} from "../server/tenantStrategyCompleteness.ts";

test("Pacific planning objectives meet the corporate OKR completeness bar", () => {
  const objectives = pacificPlanningObjectives();
  assert.ok(objectives.length >= 5);
  for (const objective of objectives) {
    assert.match(objective.objective, /^Planning objective:/);
    assert.ok(objective.owner);
    assert.ok(objective.keyResults.length >= 3);
    for (const result of objective.keyResults) {
      assert.ok(result.metricName);
      assert.ok(Number.isFinite(Number(result.baselineValue)));
      assert.ok(Number.isFinite(Number(result.currentValue)));
      assert.ok(Number.isFinite(Number(result.targetValue)));
      assert.ok(Number(result.currentValue) >= Number(result.baselineValue));
      assert.ok(Number(result.currentValue) <= Number(result.targetValue));
      assert.match(result.source, /modeled planning estimate/i);
    }
  }
});

test("deterministic operational estimate is bounded and responds to project health", () => {
  const healthy = modeledOpsEstimate("active", "medium", 3);
  const unhealthy = modeledOpsEstimate("delayed", "critical", 3);
  assert.equal(modeledOpsEstimate("active", "medium", 3).operationalRiskScore, healthy.operationalRiskScore);
  assert.ok(healthy.operationalRiskScore >= 0 && healthy.operationalRiskScore <= 100);
  assert.ok(unhealthy.operationalRiskScore > healthy.operationalRiskScore);
  assert.equal(unhealthy.feasibility, "tight");
  assert.match(unhealthy.rationale, /no live service telemetry/i);
});