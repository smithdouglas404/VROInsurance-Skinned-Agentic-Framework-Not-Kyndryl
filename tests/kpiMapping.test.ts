import { test } from "node:test";
import assert from "node:assert/strict";
import { categorizeKpi, mapDivisionKpiToDbKpi } from "../server/kpiMapping";
import type { DivisionKpi } from "../shared/schema";

test("categorizeKpi buckets by name keywords", () => {
  assert.equal(categorizeKpi("Total Revenue"), "Financial");
  assert.equal(categorizeKpi("Operating Margin"), "Financial");
  assert.equal(categorizeKpi("Adjusted ROIC"), "Financial");
  assert.equal(categorizeKpi("Client Retention Rate"), "Customer");
  assert.equal(categorizeKpi("Employee Engagement"), "Operational");
  assert.equal(categorizeKpi("Cycle Time"), "Operational");
});

test("mapDivisionKpiToDbKpi maps division KPI onto panel shape", () => {
  const d = {
    id: "k1",
    divisionId: "d1",
    name: "Operating Margin",
    value2023: "34.0%",
    value2024: "35.3%",
    target2025: "36.0%",
    unit: "%",
    trend: "up",
    status: "on-track",
    source: "Aon 2025 10-K",
    configId: "cfg",
    createdAt: new Date(),
  } as DivisionKpi;

  const m = mapDivisionKpiToDbKpi(d);
  assert.equal(m.id, "k1");
  assert.equal(m.entryOrigin, "source_fed");
  assert.equal(m.name, "Operating Margin");
  assert.equal(m.category, "Financial");
  assert.equal(m.baselineValue, "34.0%");
  assert.equal(m.currentValue, "35.3%");
  assert.equal(m.targetValue, "36.0%");
  assert.equal(m.unit, "%");
  assert.equal(m.trend, "up");
  assert.equal(m.status, "on-track");
  assert.equal(m.dataSource, "Aon 2025 10-K");
  assert.equal(m.sourcePeriod, null, "A report-title year is not a measurement period.");
});

test("mapDivisionKpiToDbKpi tolerates null optional fields", () => {
  const d = {
    id: "k2",
    divisionId: "d1",
    name: "Throughput",
    value2023: null,
    value2024: null,
    target2025: null,
    unit: null,
    trend: null,
    status: null,
    source: null,
    configId: "cfg",
    createdAt: new Date(),
  } as DivisionKpi;
  const m = mapDivisionKpiToDbKpi(d);
  assert.equal(m.currentValue, null);
  assert.equal(m.category, "Operational");
});

test("mapDivisionKpiToDbKpi preserves source period without inventing measurement dates", () => {
  const d = {
    id: "k3",
    divisionId: "d1",
    name: "Applications",
    value2023: null,
    value2024: "4.2M",
    target2025: "Not disclosed",
    unit: "applications",
    trend: "stable",
    status: null,
    source: "Annual report; reported current year 2025; target not disclosed.",
    configId: "cfg",
    createdAt: new Date(),
  } as DivisionKpi;
  const m = mapDivisionKpiToDbKpi(d);
  assert.equal(m.sourcePeriod, "2025");
  assert.equal(m.dataSourceDate, null);
  assert.equal(m.lastMeasuredDate, null);
  assert.equal(mapDivisionKpiToDbKpi({ ...d, reportingPeriod: "FY2024" }).sourcePeriod, "FY2024");
});
