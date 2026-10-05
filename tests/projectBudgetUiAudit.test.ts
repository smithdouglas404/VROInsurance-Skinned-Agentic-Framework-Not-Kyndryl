import { test } from "node:test";
import assert from "node:assert/strict";
import { formatValueInMillions, formatValueWithUnit } from "../client/src/lib/formatters";
import { aggregateAgentBudgets, getCostCategoriesFromDivisions, getSavingsOpportunitiesFromProjects, type AgentDashboardData } from "../client/src/lib/agentDataTransformers";
import { readFileSync } from "node:fs";
import { mapAPIProjectToEnriched, mapHealthStatus, type APIProject } from "../client/src/hooks/useProjects";
import { aggregateAtRiskEpicBudgets, formatBudgetAggregate } from "../shared/projectBudget";

test("nullable financial formatting remains visible and does not call toFixed on null", () => {
  assert.equal(formatValueInMillions(null), "Not recorded");
  assert.equal(formatValueInMillions(undefined), "Not recorded");
  assert.equal(formatValueInMillions(NaN), "Not recorded");
  assert.equal(formatValueWithUnit(null, "$m"), "Not recorded");
  assert.equal(formatValueWithUnit(3.2, "£m"), "£3.2M");
  assert.equal(formatValueWithUnit(3.2, ""), "3.2 (unit not recorded)");
  assert.equal(formatValueWithUnit(1000, "$M"), "$1.00B");
  assert.equal(formatValueWithUnit(5000, "£K"), "£5.0M");
  assert.equal(formatValueWithUnit(2.5, "€Bn"), "€2.50B");
});

test("legacy enriched project mapping preserves absent budgets and neutral status", () => {
  const project = mapAPIProjectToEnriched({
    id: "missing", name: "Missing", status: "planning",
    budgetTotal: null, budgetSpent: null, budgetUnit: null,
    expectedRoi: null, dependencies: [{ name: "Unknown", status: "planning" }],
  } as unknown as APIProject);
  assert.deepEqual(project.budget, { spent: null, total: null, unit: "" });
  assert.equal(project.roiValue, null);
  assert.equal(project.status, "planning");
  assert.equal(project.dependencies[0].health, "neutral");
  for (const status of ["planning", "unknown", null, "on hold"]) assert.equal(mapHealthStatus(status), "neutral");
  assert.equal(mapHealthStatus("active"), "green");
  assert.equal(mapHealthStatus("at_risk"), "yellow");
  assert.equal(mapHealthStatus("blocked"), "red");
});

test("enriched project mapping preserves dependency scopes, labels, and summary counts", () => {
  const project = mapAPIProjectToEnriched({
    id: "project-a",
    name: "Project A",
    status: "active",
    dependencyCount: 1,
    projectDependencyCount: 1,
    externalFactorCount: 1,
    unresolvedDependencyCount: 1,
    dependencyRecordCount: 3,
    dependencies: [
      {
        id: "link",
        targetProjectId: "project-b",
        targetProjectName: "Project B",
        dependencyType: "blocks",
        dependencyScope: "project",
        status: "blocked",
      },
      {
        id: "external",
        name: "Regulatory change",
        dependencyScope: "external",
        status: "active",
      },
      {
        id: "unresolved",
        targetProjectId: "missing-project",
        name: "Unmatched project",
        dependencyScope: "unresolved",
        status: "planning",
      },
    ],
  } as unknown as APIProject);

  assert.equal(project.dependencyCount, 1);
  assert.equal(project.projectDependencyCount, 1);
  assert.equal(project.externalFactorCount, 1);
  assert.equal(project.unresolvedDependencyCount, 1);
  assert.equal(project.dependencyRecordCount, 3);
  assert.deepEqual(project.dependencies.map((dependency) => dependency.dependencyScope), [
    "project",
    "external",
    "unresolved",
  ]);
  assert.equal(project.dependencies[0].projectName, "Project B");
  assert.equal(project.dependencies[0].targetProjectName, "Project B");
  assert.equal(project.dependencies[0].health, "red");
});

test("agent UI budget categories preserve exclusions and do not invent forecasts or savings", () => {
  const data = {
    divisions: [{ id: "division", name: "Division", kpis: [], profit2024: 999, ceo: "Owner" }],
    projects: [
      { id: "unknown", division: "Division", budget: { total: 197.5, spent: null, unit: "USD" } },
      { id: "known", division: "Division", budget: { total: 725.3, spent: 200, unit: "$m" } },
    ],
    financials: [],
  } as unknown as AgentDashboardData;
  const category = getCostCategoriesFromDivisions("VRO", data)[0];
  assert.equal(category.budget, null);
  assert.equal(category.spent, null);
  assert.equal(category.forecast, null);
  assert.equal(category.savings, null);
  assert.equal(category.budgetSummary.byCurrency.USD.total, 725_300_000);
  assert.equal(category.budgetSummary.excluded.length, 1);
  assert.deepEqual(getSavingsOpportunitiesFromProjects("VRO", data), []);
  assert.equal(aggregateAgentBudgets([]).totalBudget, null);
});

test("portfolio realized benefits do not derive from ROI percentages or progress", () => {
  const source = readFileSync(new URL("../server/portfolioData.ts", import.meta.url), "utf8");
  assert.match(source, /valueRealized: null/);
  assert.match(source, /totalRealized: null/);
  assert.doesNotMatch(source, /roiValue\s*\?\?[^;\n]*okrProgress/);
  assert.match(source, /totalExpectedROI: null/);
});

test("budget-at-risk display uses explicit base currency and exposes missing-unit coverage", () => {
  const known = aggregateAtRiskEpicBudgets([{ status: "red", estimatedCost: 1_000_000, budgetUnit: "USD units" }]);
  assert.equal(formatBudgetAggregate(known.budgetSummary), "USD 1,000,000 (1/1 records)");
  const missing = aggregateAtRiskEpicBudgets([{ status: "red", estimatedCost: 1_000_000 }]);
  assert.equal(missing.amount, null);
  assert.match(formatBudgetAggregate(missing.budgetSummary), /Not recorded; 1 records excluded/);
  for (const path of ["../client/src/pages/SettingsPage.tsx", "../client/src/components/AIExecutiveInsights.tsx"]) {
    const source = readFileSync(new URL(path, import.meta.url), "utf8");
    assert.match(source, /formatBudgetAggregate/);
    assert.match(source, /budgetAtRiskSummary/);
    assert.doesNotMatch(source, /budgetAtRisk[^\n]*toFixed/);
  }
  const routes = readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8");
  assert.doesNotMatch(routes, /Budget: \$\$\{projectData\.budget\}M/);
  assert.match(routes, /formatRecordedBudget\(storedProject\.budgetTotal, storedProject\.budgetUnit\)/);
});