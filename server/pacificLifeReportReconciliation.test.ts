import assert from "node:assert/strict";
import test from "node:test";
import {
  isPacificLifeReportTarget,
  PACIFIC_LIFE_2025_CANONICAL_METRICS,
  PACIFIC_LIFE_REPORT_CONFIG_ID,
  patchPacificLifeReportCaches,
} from "./pacificLifeReportReconciliation";

test("registry contains the 47 audited canonical metrics without duplicate keys", () => {
  assert.equal(PACIFIC_LIFE_2025_CANONICAL_METRICS.length, 47);
  assert.equal(new Set(PACIFIC_LIFE_2025_CANONICAL_METRICS.map((m) => m.key)).size, 47);
});

test("exact tenant guard requires both id and company", () => {
  assert.equal(isPacificLifeReportTarget(PACIFIC_LIFE_REPORT_CONFIG_ID, "Pacific Life"), true);
  assert.equal(isPacificLifeReportTarget(PACIFIC_LIFE_REPORT_CONFIG_ID, "Pacific Life Re"), false);
  assert.equal(isPacificLifeReportTarget("default", "Pacific Life"), false);
});

test("reinsurance in-force scale is exactly $967B and has no invented prior", () => {
  const metric = PACIFIC_LIFE_2025_CANONICAL_METRICS.find((m) => m.key === "re-life-in-force");
  assert.equal(metric?.rawValue, "$967B");
  assert.equal(metric?.unit, "USD");
  assert.equal(metric?.year, 2025);
  assert.equal(metric?.prior, undefined);
});

test("cache reconciliation removes generated 92/110 values and records explicit years", () => {
  const divisions = [{
    name: "Reinsurance",
    kpis: [{
      name: "Life Insurance In Force",
      value2023: "889640",
      value2024: "967000",
      target2025: "1063700",
      unit: "M USD",
    }],
  }];
  const patched = patchPacificLifeReportCaches(
    JSON.stringify({ employees: 0, divisions }),
    JSON.stringify({ companyFacts: { employees: 0 }, climateMetrics: [{ targetValue: 800000 }] }),
    JSON.stringify(divisions),
  );
  const research = JSON.parse(patched.aiResearchData);
  const kpi = research.divisions[0].kpis[0];
  assert.equal(research.employees, 4750);
  assert.equal(kpi.value2025, "$967B");
  assert.equal(kpi.value2024, "Not disclosed");
  assert.equal(kpi.target2025, "Not disclosed");
  assert.equal(kpi.value2023, undefined);
  const grounded = JSON.parse(patched.groundedFacts);
  assert.equal(grounded.companyFacts.employees, 4750);
  assert.equal(grounded.climateMetrics[0].contribution2025, 800000);
  assert.equal(grounded.climateMetrics[0].targetValue, null);
});

test("only five audited statement metrics carry a reported 2024 prior", () => {
  const withPrior = PACIFIC_LIFE_2025_CANONICAL_METRICS.filter((m) => m.prior);
  assert.deepEqual(
    withPrior.map((m) => m.key),
    ["company-assets", "adjusted-operating-income", "operating-revenues", "equity", "liabilities"],
  );
  assert.ok(withPrior.every((m) => m.prior?.year === 2024));
});