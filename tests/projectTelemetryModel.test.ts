import { test } from "node:test";
import assert from "node:assert/strict";
import { buildProjectTelemetry, modeledCompletionValues, isModeledProjectTelemetry, PROJECT_TELEMETRY_KEYS } from "../server/projectTelemetryModel";

test("all projects share the existing four-metric wizard contract deterministically", () => {
  const rows = buildProjectTelemetry("tenant-a", "project-a", "Project A");
  assert.deepEqual(rows.map(row => row.metricKey), [...PROJECT_TELEMETRY_KEYS]);
  assert.deepEqual(rows, buildProjectTelemetry("tenant-a", "project-a", "Project A"));
  assert.notDeepEqual(rows.map(row => row.currentValue), buildProjectTelemetry("tenant-a", "project-b", "Project B").map(row => row.currentValue));
  for (const row of rows) {
    assert.equal(row.configId, "tenant-a");
    assert.equal(row.projectId, "project-a");
    assert.match(row.metricName, /modeled planning/);
    assert.ok(Number.isFinite(Number(row.currentValue)));
  }
  const ranges = [[0.88, 1.08], [0.85, 1.05], [55, 85], [25, 45]];
  rows.forEach((row, index) => assert.ok(Number(row.currentValue) >= ranges[index][0] && Number(row.currentValue) <= ranges[index][1]));
  assert.throws(() => buildProjectTelemetry("", "p", "P"), /tenant/);
});

test("modeled completion uses existing delivery counts, not invented comparisons", () => {
  assert.deepEqual(modeledCompletionValues(1, 4), {
    currentValue: "25", baselineValue: "0", targetValue: "100", unit: "%", improvementDirection: "higher",
  });
  assert.equal(modeledCompletionValues(0, 4).currentValue, "0");
  assert.equal(modeledCompletionValues(4, 4).currentValue, "100");
  assert.throws(() => modeledCompletionValues(5, 4), /consistent/);
  assert.throws(() => modeledCompletionValues(1, 0), /consistent/);
});

test("modeled planning telemetry is excluded from observed-breach automation", () => {
  for (const metric of buildProjectTelemetry("tenant-a", "project-a", "Project A")) {
    assert.equal(isModeledProjectTelemetry(metric), true);
  }
  assert.equal(isModeledProjectTelemetry({ metricName: "Schedule Performance Index" }), false);
});