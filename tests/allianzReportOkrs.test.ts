import assert from "node:assert/strict";
import test from "node:test";
import { ALLIANZ_REPORT_CONFIG_ID, ALLIANZ_REPORT_CONTRIBUTORS, ALLIANZ_REPORT_METRIC_CONTRIBUTORS, allianzReportObjectives, buildAllianzCoreRoeBridge, buildAllianzPcUnderwritingBridge, buildAllianzReportContributions, buildAllianzReportOkrRows, metricAttainment } from "../server/allianzReportOkrs";
import { ALLIANZ_WORK_PACKAGES } from "../server/allianzPortfolioCatalog";

test("Allianz report mapping covers all five requested areas plus the separate FY2026 outlook", () => {
  const rows = buildAllianzReportOkrRows();
  assert.equal(rows.length, 6);
  assert.equal(rows.flatMap(row => row.results).length, 20);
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

function contributionInputs() {
  const configId = ALLIANZ_REPORT_CONFIG_ID;
  return {
    projects: ALLIANZ_WORK_PACKAGES.map(p => ({ id: `${configId}-modeled-work-${p.slug}`, configId,
      name: p.name, status: "active", divisionId: `${configId}-${p.division}`, valueStreamId: `${configId}-stream-${p.stream}` })),
    streams: [...new Set(ALLIANZ_WORK_PACKAGES.map(p => p.stream))].map(stream => ({ id: `${configId}-stream-${stream}`, configId, name: stream })),
    objectives: buildAllianzReportOkrRows().map(row => ({ ...row.objective, keyResults: row.results })),
  };
}
test("report contribution links use existing project identities and actual stream relationships without changing report measurements", () => {
  const inputs = contributionInputs(), before = structuredClone(inputs);
  const links = buildAllianzReportContributions(ALLIANZ_REPORT_CONFIG_ID, inputs.projects, inputs.streams, inputs.objectives);
  assert.deepEqual(inputs, before);
  assert.equal(new Set(links.map(l => l.objectiveId)).size, 6);
  assert.equal(new Set(links.map(l => l.keyResultId)).size, 20);
  assert.equal(new Set(links.map(l => `${l.keyResultId}:${l.projectId}`)).size, links.length);
  for (const link of links) {
    assert.ok(inputs.projects.some(p => p.id === link.projectId));
    assert.equal(link.valueStream?.id, inputs.projects.find(p => p.id === link.projectId)!.valueStreamId);
    assert.ok(link.contribution.length);
    assert.equal("realizedBenefit" in link, false);
    if (link.fiscalYear === "2026") {
      assert.equal(link.currentValue, null);
      assert.equal(link.lastMeasuredDate, null);
    }
  }
  assert.ok(Object.values(ALLIANZ_REPORT_CONTRIBUTORS).flat().every(slug => ALLIANZ_WORK_PACKAGES.some(p => p.slug === slug)));
});
test("missing, renamed and foreign records cannot create invented or cross-tenant contribution links", () => {
  const inputs = contributionInputs(), id = ALLIANZ_REPORT_CONFIG_ID;
  const project = inputs.projects[0];
  const link = () => buildAllianzReportContributions(id, inputs.projects, inputs.streams, inputs.objectives);
  project.name = "Owner-renamed initiative";
  assert.ok(link().some(l => l.projectId === project.id && l.projectName === project.name));
  project.configId = "foreign";
  assert.ok(!link().some(l => l.projectId === project.id));
  assert.deepEqual(buildAllianzReportContributions("foreign", inputs.projects, inputs.streams, inputs.objectives), []);
  inputs.streams.forEach(s => { s.configId = "foreign"; });
  assert.ok(link().every(l => l.valueStream === null));
  inputs.objectives.forEach(o => { o.keyResults.forEach(k => { k.configId = "foreign"; }); });
  assert.equal(link().length, 0);
});
test("planning objectives, missing report KRs and later source measurements are preserved", () => {
  const inputs = contributionInputs(), id = ALLIANZ_REPORT_CONFIG_ID;
  inputs.objectives[0].keyResults[0].currentValue = "19.2";
  const planning = { ...inputs.objectives[0], id: "planning-objective", objective: "Existing owner plan" };
  inputs.objectives.push(planning);
  const links = buildAllianzReportContributions(id, inputs.projects, inputs.streams, inputs.objectives);
  assert.ok(!links.some(l => l.objectiveId === planning.id));
  assert.ok(links.filter(l => l.keyResultId === inputs.objectives[0].keyResults[0].id).every(l => l.currentValue === "19.2"));
  assert.equal(buildAllianzReportContributions(id, [], inputs.streams, inputs.objectives).length, 0);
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
  const ratioMetrics = underwriting.metrics.filter(metric => metric.key.endsWith("-ratio"));
  assert.ok(ratioMetrics.every(row => row.direction === "lower" && row.description.includes("FY2024 benchmark")));
  const pAndCOperatingProfit = underwriting.metrics.find(metric => metric.key === "pc-operating-profit")!;
  assert.equal(pAndCOperatingProfit.current, 8.992);
  assert.equal(pAndCOperatingProfit.target, 8);
  assert.equal(pAndCOperatingProfit.unit, "EUR bn");
  assert.match(pAndCOperatingProfit.sourceUrl ?? "", /260226-4q-2025-earnings-release/);
});

test("P/C business-volume result is linked to Growth without being treated as earned premiums or a formal target", () => {
  const metric = allianzReportObjectives.find(objective => objective.key === "profitable-growth")!
    .metrics.find(item => item.key === "pc-business-volume")!;
  assert.equal(metric.current, 86.7);
  assert.equal(metric.baseline, 82.9);
  assert.equal(metric.target, null);
  assert.equal(metricAttainment(metric), null);
  assert.match(metric.description, /not net earned premiums/);
  assert.match(metric.basis, /not net earned premiums/);
  assert.match(metric.sourceUrl ?? "", /260226-4q-2025-earnings-release/);
});

test("P/C business volume links only to existing P/C projects, not unrelated Group Growth work", () => {
  const inputs = contributionInputs(), configId = ALLIANZ_REPORT_CONFIG_ID;
  const links = buildAllianzReportContributions(configId, inputs.projects, inputs.streams, inputs.objectives);
  const resultId = `${configId}-annual-report-okr-profitable-growth-pc-business-volume`;
  const resultLinks = links.filter(link => link.keyResultId === resultId);
  const expectedSlugs = ALLIANZ_REPORT_METRIC_CONTRIBUTORS["profitable-growth:pc-business-volume"];
  assert.deepEqual(new Set(resultLinks.map(link => link.projectId.replace(`${configId}-modeled-work-`, ""))), new Set(expectedSlugs));
  assert.ok(resultLinks.every(link => link.divisionId?.startsWith(`${configId}-DIV-PC`)));
  assert.ok(!resultLinks.some(link => /life|annuity/i.test(link.projectName)));
});

test("FY2025 Allianz P/C underwriting bridge reconciles to the published combined ratio", () => {
  const bridge = buildAllianzPcUnderwritingBridge();
  assert.equal(bridge.operatingInsuranceRevenueEuros, 78_164_000_000);
  assert.equal(bridge.claimsAndBenefitsEuros, 53_386_000_000);
  assert.equal(bridge.operatingAcquisitionAndAdminEuros, 18_645_000_000);
  assert.equal(bridge.netUnderwritingResultEuros, 6_133_000_000);
  assert.equal(Math.round(bridge.combinedRatioPercent * 10) / 10, 92.2);
  assert.equal(bridge.fiscalYear, "2025");
  assert.match(bridge.sourceUrl, /allianz-group-annual-report-2025\.pdf/);
});

test("FY2025 Allianz Group Core RoE reconciles from adjusted income and average adjusted equity", () => {
  const bridge = buildAllianzCoreRoeBridge();
  assert.equal(bridge.adjustedCoreNetIncomeEuros, 10_953_000_000);
  assert.equal(bridge.adjustedEquityBeginningEuros, 60_604_000_000);
  assert.equal(bridge.adjustedEquityEndingEuros, 60_633_000_000);
  assert.equal(bridge.averageAdjustedEquityEuros, 60_618_500_000);
  assert.equal(Math.round(bridge.coreRoePercent * 10) / 10, 18.1);
  assert.equal(bridge.fiscalYear, "2025");
  assert.match(bridge.sourceUrl, /alternative-performance-measures-2025\.pdf/);
});

test("Life/Health growth drivers use segment-level premium and operating-profit benchmarks", () => {
  const objective = allianzReportObjectives.find(row => row.key === "profitable-growth");
  assert.ok(objective);
  const metrics = new Map(objective.metrics.map(row => [row.key, row]));
  assert.equal(metrics.get("life-health-pvnbp")?.current, 84.682);
  assert.equal(metrics.get("life-health-pvnbp")?.baseline, 81.8);
  assert.equal(metrics.get("life-health-new-business-margin")?.current, 5.7);
  assert.equal(metrics.get("life-health-new-business-margin")?.target, 5);
  assert.equal(metrics.get("life-health-operating-profit")?.current, 5.601);
  assert.equal(metrics.get("life-health-operating-profit")?.baseline, 5.505);
  assert.equal(metrics.get("life-health-value-of-new-business")?.current, 4.829);
  for (const key of ["life-health-pvnbp", "life-health-new-business-margin", "life-health-operating-profit", "life-health-value-of-new-business"]) {
    assert.match(metrics.get(key)?.basis || "", /Allianz 12M 2025 earnings release/);
    assert.match(metrics.get(key)?.sourceUrl || "", /260226-4q-2025-earnings-release\.html/);
    assert.ok(ALLIANZ_REPORT_METRIC_CONTRIBUTORS[`profitable-growth:${key}`]?.length);
  }
});
