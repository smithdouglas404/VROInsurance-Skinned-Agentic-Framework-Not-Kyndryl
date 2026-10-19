import assert from "node:assert/strict";
import test from "node:test";
import { ALLIANZ_REPORT_CONFIG_ID, allianzReportObjectives, buildAllianzReportOkrRows, metricAttainment } from "../server/allianzReportOkrs";

test("Allianz report mapping covers all five requested areas plus the separate FY2026 outlook", () => {
  const rows = buildAllianzReportOkrRows();
  assert.equal(rows.length, 6);
  assert.equal(rows.flatMap(row => row.results).length, 14);
  assert.equal(new Set(rows.map(row => row.objective.id)).size, 6);
  for (const row of rows) {
    assert.equal(row.objective.configId, ALLIANZ_REPORT_CONFIG_ID);
    assert.ok(!row.objective.businessUnitId || row.objective.businessUnitId.startsWith(ALLIANZ_REPORT_CONFIG_ID));
    for (const result of row.results) {
      assert.equal(result.configId, ALLIANZ_REPORT_CONFIG_ID);
      assert.equal(result.okrId, row.objective.id);
      assert.match(result.dataSourceUrl, /^https:\/\/www\.allianz\.com\//);
    }
  }
});

test("FY2026 guidance is target-only and never reuses FY2025 as a FY2026 actual", () => {
  const row = buildAllianzReportOkrRows().find(row => row.objective.fiscalYear === "2026")!;
  assert.equal(row.results[0].currentValue, null);
  assert.equal(row.results[0].targetValue, "17.4");
  assert.equal(row.results[0].lastMeasuredDate, null);
  assert.equal(row.objective.status, "active");
  assert.match(row.results[0].description, /± €1B/);
});

test("ratio direction and supporting observations cannot create false progress", () => {
  assert.equal(metricAttainment({ current: 90, target: 93, direction: "lower" }), 100);
  assert.equal(metricAttainment({ current: 100, target: 90, direction: "lower" }), 90);
  assert.equal(metricAttainment({ current: null, target: 17.4 }), null);
  assert.equal(metricAttainment({ current: 79, target: null }), null);
  const underwriting = allianzReportObjectives.find(row => row.key === "underwriting")!;
  assert.ok(underwriting.metrics.every(row => row.direction === "lower" && row.description.includes("FY2024 benchmark")));
});
