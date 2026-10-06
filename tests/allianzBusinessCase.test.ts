import assert from "node:assert/strict";
import test from "node:test";
import { buildAllianzBusinessCaseDetails, parseBusinessCaseMoney, resolveBusinessCaseProject, scenarioIrr } from "../shared/allianzBusinessCase";
import { calculateAllianzScenario } from "../shared/allianzFinancialScenario";

const scenario = calculateAllianzScenario({
  projectId: "fixture-claims", title: "Claims document triage", currency: "EUR", basis: "Fixture",
  investmentEuros: 5500000, annualOperatingEuros: 1200000, discountRate: 0.08,
  drivers: [{ label: "Paid document handling removed", volume: 800000, euroPerUnit: 12,
    realization: 0.6, unit: "document packs", annualEuros: 0, validation: "Fixture" }],
  ramp: [0.2, 0.5, 0.75, 0.9, 1], risks: [], exclusions: [], sourceRationale: "Fixture",
});
const project = {
  name: scenario.title, status: "active", predictability: "81", flowEfficiency: "48",
  scopeTotal: 9, scopeDelivered: 6, startDate: "2026-01-01", endDate: "2026-12-31",
};

test("legacy business-case name references resolve uniquely without guessing ambiguous projects", () => {
  const projects = [{ id: "claims-a", name: "Claims triage" }, { id: "controls-a", name: "Controls review" }];
  assert.equal(resolveBusinessCaseProject(projects, "Claims triage")?.id, "claims-a");
  assert.equal(resolveBusinessCaseProject(projects, "claims-a")?.id, "claims-a");
  assert.equal(resolveBusinessCaseProject(projects, "Unknown"), undefined);
  assert.equal(resolveBusinessCaseProject([...projects, { id: "claims-b", name: "Claims triage" }], "Claims triage"), undefined);
});

test("Allianz business-case sections are populated and reconcile to the project outlook", () => {
  const details = buildAllianzBusinessCaseDetails(project, scenario, "Property-Casualty", "low");
  assert.equal(details.investment, String(scenario.investmentEuros));
  assert.equal(details.expectedRoi, `${scenario.roiPercent.toFixed(1)}%`);
  assert.equal(details.npv, String(Math.round(scenario.npvEuros)));
  assert.equal(details.benefitCategories.reduce((sum, category) => sum + category.value, 0), Math.round(scenario.totalBenefitsEuros));
  assert.equal(details.investmentBreakdown.reduce((sum, row) => sum + row.capex, 0), scenario.investmentEuros);
  assert.equal(details.investmentBreakdown.reduce((sum, row) => sum + row.opex, 0), scenario.annualOperatingEuros * 3);
  assert.equal(details.goNoGoCriteria.reduce((sum, criterion) => sum + criterion.weight, 0), 100);
  assert.equal(details.goNoGoScore, `${details.goNoGoCriteria.filter(criterion => criterion.status === "met").length}/5`);
  assert.equal(details.riskLevel, "low");
  assert.ok(details.aiRecommendations.length >= 3);
  assert.ok(details.goNoGoCriteria.every(criterion => criterion.criterion && criterion.evidence && Number.isFinite(criterion.score)));
  assert.ok(details.pipelineSchedule.every(phase => phase.plannedStart < phase.plannedEnd && phase.dependencies.length));
  assert.ok(details.stakeholderFeedback.every(feedback => feedback.vote === "pending"));
  assert.deepEqual(details, buildAllianzBusinessCaseDetails(project, scenario, "Property-Casualty", "low"));
});

test("delivery and financial scores vary with their underlying signals", () => {
  const healthy = buildAllianzBusinessCaseDetails(project, scenario, "P&C", "low");
  const weak = buildAllianzBusinessCaseDetails({ ...project, status: "delayed", predictability: "42", flowEfficiency: "20" }, scenario, "P&C", "high");
  assert.ok(weak.score < healthy.score);
  assert.equal(weak.riskLevel, "high");
  const loss = calculateAllianzScenario({ ...scenario, drivers: scenario.drivers.map(driver => ({ ...driver, volume: 1000 })) });
  const lossCase = buildAllianzBusinessCaseDetails(project, loss, "P&C", "low");
  assert.ok(lossCase.score < healthy.score);
  assert.ok(parseBusinessCaseMoney(lossCase.npv) < 0);
  assert.equal(lossCase.paybackPeriod, "Beyond 5-year horizon");
  assert.equal(lossCase.aiRecommendations[0].type, "risk");
});

test("IRR solves the same investment and annual net cashflows", () => {
  const irr = scenarioIrr(scenario);
  assert.ok(irr !== null);
  const npv = -scenario.investmentEuros + scenario.years.reduce((sum, year) => sum + year.netEuros / (1 + irr / 100) ** year.year, 0);
  assert.ok(Math.abs(npv) < 0.01);
});

test("money parsing preserves negative NPV rather than presenting a loss as a gain", () => {
  assert.equal(parseBusinessCaseMoney("€ -2.4M"), -2400000);
  assert.equal(parseBusinessCaseMoney("−320,000"), -320000);
  assert.equal(parseBusinessCaseMoney("(€ 1.25M)"), -1250000);
  assert.equal(parseBusinessCaseMoney("€ 1.5M"), 1500000);
  assert.equal(parseBusinessCaseMoney(42), 42);
  assert.equal(parseBusinessCaseMoney(null), 0);
});
