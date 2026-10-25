import { test } from "node:test";
import assert from "node:assert/strict";
import { buildKpiCoverage, eligibleAllianzValueKpiProjects } from "../server/kpiCoverage";
import {
  PACIFIC_LIFE_REPORT_COMPANY,
  PACIFIC_LIFE_REPORT_CONFIG_ID,
  PACIFIC_LIFE_2025_CANONICAL_METRICS,
} from "../server/pacificLifeReportReconciliation";
import { PACIFIC_LIFE_KPI_RELATIONSHIPS } from "../server/pacificLifeKpiRelationships";
import type { Division, Project } from "../shared/schema";

const cfg = PACIFIC_LIFE_REPORT_CONFIG_ID;
test("Allianz KPI Project Mapping includes assigned real projects and excludes use cases, unapproved drafts, and unassigned work", () => {
  const assigned = (id: string, projectType: "traditional" | "use-case" | null, status: string, divisionId: string | null) =>
    ({ id, projectType, status, divisionId, businessUnitId: null, configId: "allianz", name: id } as Project);
  const eligible = eligibleAllianzValueKpiProjects([
    assigned("active-legacy", null, "active", "segment"),
    assigned("accepted-traditional", "traditional", "planning", "segment"),
    assigned("ai-use-case", "use-case", "planning", "segment"),
    assigned("draft", "traditional", "draft", null),
    assigned("pending", "traditional", "pending approval", null),
    assigned("without-segment", "traditional", "planning", null),
  ]);
  assert.deepEqual(eligible.map((project) => project.id), ["active-legacy", "accepted-traditional"]);
});

const division = (suffix: string, name: string) => ({
  id: `${cfg}-DIV-${suffix}`, name, configId: cfg,
}) as Division;
const project = (suffix: string, name: string, divisionSuffix: string, configId = cfg) => ({
  id: `${configId}-${suffix}`, name, divisionId: `${cfg}-DIV-${divisionSuffix}`,
  businessUnitId: null, status: "active", configId,
}) as Project;
const divisions = [
  division("RE", "Reinsurance"),
  division("CM", "Consumer Markets"),
  division("INST", "Institutional"),
  division("WB", "Workforce Benefits"),
  division("INV", "Investments"),
];
const projects = [
  project("PROJ-RE-001", "UnderwriteMe AI Engine", "RE"),
  project("re-japan-alm", "Japan Funded Reinsurance & ALM Assurance", "RE"),
  project("PROJ-CM-001", "RILA Product", "CM"),
  project("PROJ-INST-001", "Jumbo PRT", "INST"),
  project("PROJ-WB-002", "Automated Quote and Enrollment", "WB"),
  project("DIV-INV-segproj-1", "Investment Portfolio Monitoring & Risk Controls", "INV"),
  project("PROJ-RE-099", "No metrics", "RE"),
];

const metric = (key: string, divisionSuffix?: string, extra: Record<string, unknown> = {}) => ({
  id: `${cfg}-report-2025-${key}`,
  name: key,
  currentValue: "10",
  targetValue: "Not disclosed",
  baselineValue: "Not disclosed",
  businessUnitId: divisionSuffix ? `${cfg}-DIV-${divisionSuffix}` : null,
  ...extra,
});

test("explicit improvement direction handles decreasing, zero, and negative approved targets", () => {
  const cases = [
    ["lower", "9", "10", "on-track"],
    ["lower", "12", "10", "at-risk"],
    ["lower", "13", "10", "off-track"],
    ["higher", "10", "10", "on-track"],
    ["higher", "8", "10", "at-risk"],
    ["higher", "7", "10", "off-track"],
    ["lower", "0", "0", "on-track"],
    ["lower", "-1", "0", "on-track"],
    ["lower", "1", "0", "off-track"],
    ["higher", "1", "0", "on-track"],
    ["higher", "-1", "0", "off-track"],
    ["higher", "-9", "-10", "on-track"],
    ["higher", "-12", "-10", "at-risk"],
    ["higher", "-13", "-10", "off-track"],
    ["lower", "-11", "-10", "on-track"],
    ["lower", "-8", "-10", "at-risk"],
    ["lower", "-7", "-10", "off-track"],
    ["higher", "+1", "1.", "on-track"],
    ["lower", ".5", "1.", "on-track"],
    ["lower", "-.5", "-1.", "off-track"],
  ];
  for (const [improvementDirection, currentValue, targetValue, expected] of cases) {
    const result = buildKpiCoverage({
      configId: cfg, projects, divisions,
      kpis: [metric("owned", "RE", {
        projectId: projects[0].id, improvementDirection, currentValue, targetValue,
        baselineValue: "100", // Must not override the explicitly approved direction.
      })],
    });
    assert.equal(result.metrics[0].status, expected, `${improvementDirection}: ${currentValue} vs ${targetValue}`);
    assert.deepEqual(result.projects[0].measurableMetricIds, [`${cfg}-report-2025-owned`]);
  }
});

test("unavailable observations never turn into measured project results", () => {
  for (const currentValue of [null, "", "Unavailable", "Not disclosed", "N/A", "—", "9".repeat(400)]) {
    const result = buildKpiCoverage({
      configId: cfg, projects, divisions,
      kpis: [metric("owned", "RE", {
        projectId: projects[0].id, improvementDirection: "lower", currentValue, targetValue: "0",
      })],
    });
    assert.equal(result.metrics[0].status, "not-measured");
    assert.equal(result.summary.directProjectMetrics, 1);
    assert.equal(result.summary.measurable, 0);
    assert.deepEqual(result.projects[0].measurableMetricIds, []);
  }
});

test("builder preserves one coverage row per input metric and an explicit row for every project", () => {
  const kpis = Array.from({ length: 55 }, (_, index) => metric(`fact-${index}`));
  const result = buildKpiCoverage({
    configId: cfg, companyName: PACIFIC_LIFE_REPORT_COMPANY, kpis, projects, divisions,
  });
  assert.equal(result.summary.totalMetrics, 55);
  assert.equal(result.metrics.length, 55);
  assert.equal(result.projects.length, projects.length);
  assert.equal(result.summary.notMeasured, 55);
  assert.deepEqual(result.projects.at(-1)?.gaps, [
    "No validated direct KPI is assigned to this project.",
    "No defensible reported metric relationship is available.",
  ]);
});

test("Pacific Life relationships are explicit, division-safe context rather than fabricated outcomes", () => {
  const kpis = [
    metric("underwriteme", "RE"),
    metric("largest-reinsurance", "RE"),
    metric("rila-sales", "CM"),
    metric("jumbo-prt", "INST"),
    metric("enrollment", "WB"),
    metric("invested-assets", "INV"),
    metric("employees"),
  ];
  const result = buildKpiCoverage({
    configId: cfg, companyName: PACIFIC_LIFE_REPORT_COMPANY, kpis, projects, divisions,
  });
  assert.deepEqual(result.metrics.slice(0, 6).map((row) => row.projectLinks[0]?.projectId), projects.slice(0, 6).map((row) => row.id));
  assert.ok(result.metrics.slice(0, 6).every((row) => row.projectLinks[0]?.basis === "related"));
  assert.equal(result.metrics[6].scope.type, "company");
  assert.equal(result.metrics[6].projectLinks.length, 0);
  assert.equal(result.summary.relatedProjects, 6);
  assert.match(result.metrics[0].projectLinks[0].reason, /platform application throughput.*not attributed as AI Engine volume/i);
  assert.match(result.metrics[1].projectLinks[0].reason, /historical Japan.*not project budget/i);
});

test("every relationship metric key exists in the audited canonical registry", () => {
  const canonicalKeys = new Set(PACIFIC_LIFE_2025_CANONICAL_METRICS.map((metric) => metric.key));
  const realProjectSuffixes = new Set(projects.map((project) => project.id.slice(`${cfg}-`.length)));
  assert.deepEqual(
    Object.keys(PACIFIC_LIFE_KPI_RELATIONSHIPS).filter((key) => !canonicalKeys.has(key)),
    [],
  );
  assert.ok(Object.values(PACIFIC_LIFE_KPI_RELATIONSHIPS).flat().every((relationship) =>
    realProjectSuffixes.has(relationship.projectSuffix) && relationship.reason));
});

test("direct references require an existing same-division project and never leak foreign names", () => {
  const foreignId = "foreign-project";
  const result = buildKpiCoverage({
    configId: cfg,
    companyName: PACIFIC_LIFE_REPORT_COMPANY,
    divisions,
    projects: [...projects, { ...projects[0], id: foreignId, name: "SECRET FOREIGN", configId: "other" }],
    kpis: [
      metric("valid", "RE", { projectId: projects[0].id }),
      metric("wrong-division", "CM", { projectId: projects[0].id }),
      metric("foreign", "RE", { projectId: foreignId }),
      metric("missing", "RE", { projectId: "missing-project" }),
    ],
  });
  assert.equal(result.summary.directProjectMetrics, 1);
  assert.equal(result.metrics[0].scope.type, "project");
  assert.equal(result.metrics[1].scope.type, "division");
  assert.ok(result.metrics.slice(1).every((row) => row.projectLinks.length === 0));
  assert.ok(!JSON.stringify(result).includes("SECRET FOREIGN"));
  assert.ok(result.metrics.slice(1).every((row) => row.warnings.length === 1));
});

test("related registry is disabled unless both Pacific Life tenant guards match", () => {
  for (const changed of [
    { configId: "other", companyName: PACIFIC_LIFE_REPORT_COMPANY },
    { configId: cfg, companyName: "Not Pacific Life" },
  ]) {
    const result = buildKpiCoverage({
      ...changed,
      kpis: [metric("underwriteme", "RE")],
      projects,
      divisions,
    });
    assert.equal(result.metrics[0].projectLinks.length, 0);
  }
});

test("related context requires a valid KPI division and direct links reject unresolved divisions", () => {
  const result = buildKpiCoverage({
    configId: cfg,
    companyName: PACIFIC_LIFE_REPORT_COMPANY,
    projects,
    divisions,
    kpis: [
      metric("underwriteme"),
      metric("underwriteme", undefined, { businessUnitId: `${cfg}-DIV-MISSING` }),
      metric("direct-missing-division", undefined, {
        businessUnitId: `${cfg}-DIV-MISSING`,
        projectId: projects[0].id,
      }),
    ],
  });
  assert.ok(result.metrics.every((row) => row.projectLinks.length === 0));
  assert.equal(result.summary.relatedProjects, 0);
  assert.match(result.metrics[2].warnings.join(" "), /same valid division/);
});

test("same-tenant direct project references remain valid when optional KPI division is null", () => {
  const result = buildKpiCoverage({
    configId: cfg,
    companyName: PACIFIC_LIFE_REPORT_COMPANY,
    projects,
    divisions,
    kpis: [metric("direct-null-division", undefined, {
      projectId: projects[0].id,
      businessUnitId: null,
      divisionId: null,
    })],
  });
  assert.equal(result.summary.directProjectMetrics, 1);
  assert.equal(result.metrics[0].scope.type, "project");
  assert.equal(result.metrics[0].scope.id, projects[0].id);
  assert.equal(result.metrics[0].warnings.length, 0);
});

test("related metrics never imply project-owned measurement and missing direct targets remain gaps", () => {
  const relatedOnly = buildKpiCoverage({
    configId: cfg,
    companyName: PACIFIC_LIFE_REPORT_COMPANY,
    projects,
    divisions,
    kpis: [metric("underwriteme", "RE", { targetValue: "12" })],
  });
  const relatedProject = relatedOnly.projects.find((row) => row.projectId === projects[0].id)!;
  assert.deepEqual(relatedProject.measurableMetricIds, []);

  const direct = buildKpiCoverage({
    configId: cfg,
    companyName: PACIFIC_LIFE_REPORT_COMPANY,
    projects,
    divisions,
    kpis: [metric("direct-no-target", "RE", { projectId: projects[0].id })],
  });
  const directProject = direct.projects.find((row) => row.projectId === projects[0].id)!;
  assert.equal(directProject.directMetricIds.length, 1);
  assert.deepEqual(directProject.measurableMetricIds, []);
  assert.deepEqual(directProject.gaps, ["Direct KPIs have no numerically comparable current value and target."]);
});

test("numerical scoring preserves zero targets and decreasing direction", () => {
  const result = buildKpiCoverage({
    configId: "other",
    companyName: "Other",
    projects: [],
    divisions: [],
    kpis: [
      { id: "zero-met", name: "Defects", baselineValue: "10", currentValue: "0", targetValue: "0" },
      { id: "zero-missed", name: "Defects", baselineValue: null, currentValue: "1", targetValue: "0" },
      { id: "decreasing", name: "Cycle time", baselineValue: "100", currentValue: "40", targetValue: "50" },
      { id: "negative", name: "Loss", baselineValue: "-20", currentValue: "-10", targetValue: "-5" },
      { id: "unavailable", name: "Rank", currentValue: "#1", targetValue: "Not disclosed" },
    ],
  });
  assert.deepEqual(result.metrics.map((row) => row.status), [
    "on-track", "off-track", "on-track", "off-track", "not-measured",
  ]);
  assert.equal(result.summary.measurable, 4);
  assert.equal(result.summary.notMeasured, 1);
});

test("builder is deterministic and does not mutate its inputs", () => {
  const kpis = [metric("underwriteme", "RE")];
  const snapshot = JSON.stringify({ kpis, projects, divisions });
  const input = { configId: cfg, companyName: PACIFIC_LIFE_REPORT_COMPANY, kpis, projects, divisions };
  assert.deepEqual(buildKpiCoverage(input), buildKpiCoverage(input));
  assert.equal(JSON.stringify({ kpis, projects, divisions }), snapshot);
});