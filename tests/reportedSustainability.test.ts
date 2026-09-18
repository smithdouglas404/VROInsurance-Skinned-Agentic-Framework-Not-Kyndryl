import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { buildReportedSustainability, reportedClimateResponse } from "../server/reportedSustainability";
import { PACIFIC_LIFE_SUPPLEMENTAL_FACTS } from "../server/pacificLifeSupplementalSources";
const configId = "915234c6-c6d5-475c-99b1-59d117a28e42";
const report = () => buildReportedSustainability(configId, "Pacific Life")!;

test("verified sustainability figures are restricted to the exact company and tenant", () => {
  assert.equal(buildReportedSustainability("other", "Pacific Life"), null);
  assert.equal(buildReportedSustainability(configId, "Other company"), null);
});
test("current source snapshot exposes reported values and periods, not generic climate estimates", () => {
  const data = report();
  assert.equal(data.metrics.length, 10);
  assert.equal(new Set(data.metrics.map(m => m.id)).size, data.metrics.length);
  const giving = data.metrics.find(m => m.id === "giving")!;
  assert.equal(giving.displayValue, "$9.7M");
  assert.equal(giving.period, "2025");
  assert.equal(data.metrics.find(m => m.id === "volunteer-hours")?.displayValue, "21,000");
  assert.equal(data.metrics.find(m => m.id === "responsible-assets")?.displayValue, "$18.1B");
  assert.ok(data.metrics.every(m => m.sourceUrl.startsWith("https://www.pacificlife.com/") && m.period && m.sourceQuote));
  assert.match(data.scopeNotice, /not allocated to individual segments/i);
});
test("cumulative investment, annual contributions and future commitments remain distinct", () => {
  const data = report();
  assert.match(data.metrics.find(m => m.id === "ocean")!.period, /Cumulative.*800,000 in 2025/);
  assert.match(data.metrics.find(m => m.id === "college")!.period, /Four-year total/);
  assert.equal(data.metrics.find(m => m.id === "seniors")!.period, "Commitment through 2030");
  assert.match(data.metrics.find(m => m.id === "responsible-assets")!.period, /stated on the CSR page/);
});
test("updated reviewed cache takes precedence over the baseline registry", () => {
  const fact = PACIFIC_LIFE_SUPPLEMENTAL_FACTS.find(f => f.id === "giving")!;
  const data = buildReportedSustainability(configId, "Pacific Life", {
    companyName: "Pacific Life", facts: [{ ...fact, period: "Updated source reporting period" }],
  })!;
  assert.equal(data.metrics.length, 1);
  assert.equal(data.metrics[0].period, "Updated source reporting period");
});
test("invalid source URLs and unrelated company facts cannot become sustainability metrics", () => {
  const fact = PACIFIC_LIFE_SUPPLEMENTAL_FACTS.find(f => f.id === "giving")!;
  const data = buildReportedSustainability(configId, "Pacific Life", {
    companyName: "Pacific Life", facts: [
      { ...fact, sourceUrl: "javascript:alert(1)" },
      { ...fact, sourceUrl: "https://other-company.example/" },
      { ...fact, scope: "Other company" },
      PACIFIC_LIFE_SUPPLEMENTAL_FACTS[0],
    ],
  })!;
  assert.deepEqual(data.metrics, []);
});
test("Pacific Life response cannot leak legacy net zero or estimated emissions claims", () => {
  const data = reportedClimateResponse(report());
  for (const name of ["headline", "operational", "targets", "workforce", "context"] as const) assert.deepEqual(data[name], {});
  assert.deepEqual(data.insights, []);
  assert.ok(data.reportedSustainability.unavailable.some(v => /SBTi/.test(v)));
  assert.doesNotMatch(JSON.stringify(data), /20700|46\.2|2050|TCFD/);
});
test("climate endpoint and lookup use the request tenant instead of the global active tenant", () => {
  const route = readFileSync("server/routes.ts", "utf8").split('app.get("/api/climate-data"')[1].split("// INDUSTRY BENCHMARKS")[0];
  assert.match(route, /getRequestConfigId\(req\)/);
  assert.match(route, /storage\.getCompanyOverview\(cfgId\)/);
  assert.match(route, /storage\.getClimateMetrics\(undefined, cfgId\)/);
});