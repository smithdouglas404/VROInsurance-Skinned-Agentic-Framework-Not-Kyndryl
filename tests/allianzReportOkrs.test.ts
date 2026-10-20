import assert from "node:assert/strict";
import test from "node:test";
import { ALLIANZ_REPORT_CONFIG_ID, ALLIANZ_REPORT_CONTRIBUTORS, allianzReportObjectives, buildAllianzReportContributions, buildAllianzReportOkrRows, metricAttainment } from "../server/allianzReportOkrs";
import { ALLIANZ_WORK_PACKAGES } from "../server/allianzPortfolioCatalog";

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
  assert.equal(new Set(links.map(l => l.keyResultId)).size, 14);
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
  assert.ok(underwriting.metrics.every(row => row.direction === "lower" && row.description.includes("FY2024 benchmark")));
});
