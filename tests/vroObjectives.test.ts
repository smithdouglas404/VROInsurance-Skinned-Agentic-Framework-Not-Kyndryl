import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregateVroObjectives, buildVroObjectiveProjects, calculateVroObjectiveProject, valueForecastIndex, type VroObjectiveProject } from "../shared/vroObjectives";
import { calculateAllianzScenario } from "../shared/allianzFinancialScenario";
import { registerBusinessOutcomesRoutes } from "../server/businessOutcomesRoutes";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";
import { calculateCaseFinancials, type BusinessCaseLifecycle } from "../shared/businessCaseLifecycle";

const input: VroObjectiveProject = {
  projectId: "p1", name: "AI claims", divisionId: "d1", valueStreamId: "vs1",
  cases: [{ id: "bc1", name: "Claims investment" }],
  investmentEuros: 100000, annualTechRunEuros: 10000, annualAmortizationEuros: 20000,
  annualVolume: 100000, baselineAutomationRate: .2, automationRate: .6,
  minutesPerManualUnit: 18, hoursPerFte: 1500, costPerFte: 75000, cashConversionRate: .5,
  vendorBaselineEuros: 100000, vendorSpendEuros: 80000, contractedVendorEuros: 75000,
  slaHours: 20, slaTargetHours: 24, qualityPercent: 98, qualityTargetPercent: 97,
};
test("scenario value index is bounded and unavailable when there is no positive baseline", () => {
  assert.equal(valueForecastIndex(100, 108), 108);
  assert.equal(valueForecastIndex(100, 250), 150);
  assert.equal(valueForecastIndex(100, -20), 0);
  assert.equal(valueForecastIndex(0, 10), null);
});
test("VDT reconciles FTE capacity, converted cash, vendor costs and profit without double counting", () => {
  const result = calculateVroObjectiveProject(input);
  assert.equal(result.capacityFte, 8);
  assert.equal(result.capacityValueEuros, 600000);
  assert.equal(result.cashSavingsEuros, 300000);
  assert.equal(result.vendorSavingsEuros, 20000);
  assert.equal(result.contractDeviationEuros, 5000);
  assert.equal(result.netContributionEuros, 285000);
  assert.equal(Math.round(result.roiPercent!), 205);
});

test("approved net-capacity cash conversion and launch timing affect cash ROI without reducing book expenses", () => {
  const result = calculateVroObjectiveProject({ ...input, cashConversionBasis: "net-capacity", monthsToLaunch: 4 });
  assert.equal(result.cashOperatingCostEuros, 5000);
  assert.equal(Math.round(result.firstYearCashEuros), 206667);
  assert.equal(Math.round(result.roiPercent!), 107);
  assert.equal(result.netContributionEuros, 285000);
  const totals = aggregateVroObjectives([{ ...input, cashConversionBasis: "net-capacity", monthsToLaunch: 4 }]);
  assert.equal(totals.roiPercent, result.roiPercent);
});

test("a newly funded project reaches VRO objectives from its approved case without a separate return scenario", () => {
  const configId = ALLIANZ_VRO_CONFIG_ID;
  const project = { id: "funded-project", configId, name: "Life Policy Service Intake Automation",
    divisionId: "life-health", valueStreamId: "policy-services" };
  const approved = {
    configId, caseId: "funded-case", projectId: project.id, stage: "converted",
    decisions: [{ gate: "investment", decision: "approve" }],
    intake: { investment: 1200000, existingProjectId: null,
      financials: { period: "FY2027", implementationCost: 1200000, volume: 480000, unitCost: 18,
        expectedBenefitPct: 18, adoptionPct: 100, containmentPct: 100, handlingReductionPct: 18,
        aiRunCostPerUnit: 0, operatingCost: 400000, cashConversionPct: 70, monthsToLaunch: 4 },
      measures: [{ unit: "%", current: 68, target: 80 }],
    },
  } as unknown as BusinessCaseLifecycle;
  const snapshot = structuredClone(approved);
  const cases = [{ id: approved.caseId, configId, name: project.name, linkedProjects: [project.id] }];
  const modeled = buildVroObjectiveProjects(configId, [project], cases, [], [approved]);
  assert.equal(modeled.length, 1);
  const p = modeled[0], result = calculateVroObjectiveProject(p), expected = calculateCaseFinancials(approved.intake.financials);
  assert.equal(p.investmentEuros, 1200000);
  assert.equal(p.annualVolume, 480000);
  assert.equal(p.cashConversionRate, .7);
  assert.equal(p.qualityPercent, 68);
  assert.equal(p.qualityTargetPercent, 80);
  assert.equal(p.cases[0].id, approved.caseId);
  assert.ok(Math.abs(result.capacityValueEuros - expected.grossAnnualBenefit) < .000001);
  assert.ok(Math.abs(result.firstYearCashEuros - expected.firstYearCashBenefit) < .000001);
  assert.ok(Math.abs(result.baselineUnitCostEuros - 18) < .000001);
  assert.deepEqual(approved, snapshot);
  for (const rejected of [
    { ...approved, configId: "other-company" },
    { ...approved, stage: "assessment-approved" },
    { ...approved, decisions: [] },
    { ...approved, intake: { ...approved.intake, financials: null } },
    { ...approved, intake: { ...approved.intake, existingProjectId: project.id } },
  ]) {
    assert.equal(buildVroObjectiveProjects(configId, [project], cases, [], [rejected as BusinessCaseLifecycle]).length, 0);
  }
});
test("portfolio deduplicates projects/cases and computes weighted ROI, not mean project ROI", () => {
  const second = { ...input, projectId: "p2", investmentEuros: 200000, slaHours: 30 };
  const totals = aggregateVroObjectives([input, second, input]);
  assert.equal(totals.projectCount, 2);
  assert.equal(totals.caseCount, 1);
  assert.equal(totals.slaAchievementPercent, 50);
  assert.equal(Math.round(totals.qualityAchievementPercent!), Math.round(98 / 97 * 100));
  assert.equal(totals.roiPercent, (610000 - 300000) / 300000 * 100);
});
test("isolated automation changes propagate to financial root and leave source untouched", () => {
  const before = structuredClone(input);
  const base = calculateVroObjectiveProject(input);
  const changed = calculateVroObjectiveProject({ ...input, automationRate: .8 });
  assert.ok(changed.capacityFte > base.capacityFte);
  assert.ok(changed.netContributionEuros > base.netContributionEuros);
  assert.deepEqual(input, before);
  assert.equal(calculateVroObjectiveProject({ ...input, cashConversionRate: 0 }).cashSavingsEuros, 0);
});
test("negative movement and overspend remain visible", () => {
  const bad = calculateVroObjectiveProject({ ...input, automationRate: .1, vendorSpendEuros: 200000 });
  assert.ok(bad.capacityFte < 0);
  assert.ok(bad.vendorSavingsEuros < 0);
  assert.ok(bad.netContributionEuros < 0);
});
test("invalid numeric inputs fail explicitly and empty ROI is not fabricated", () => {
  assert.throws(() => calculateVroObjectiveProject({ ...input, automationRate: 1.1 }));
  assert.throws(() => calculateVroObjectiveProject({ ...input, hoursPerFte: 0 }));
  assert.throws(() => calculateVroObjectiveProject({ ...input, vendorSpendEuros: NaN }));
  assert.equal(aggregateVroObjectives([]).roiPercent, null);
});
test("operating model uses scoped project return scenarios and exact case links", () => {
  const scenario = calculateAllianzScenario({
    projectId: "p1", title: "AI claims", currency: "EUR", basis: "Operating inputs",
    investmentEuros: 100000, annualOperatingEuros: 10000, discountRate: .08,
    drivers: [{ label: "Claims", volume: 100000, unit: "claims", euroPerUnit: 10, realization: .8, annualEuros: 0, validation: "" }],
    ramp: [.5, 1, 1], risks: [], exclusions: [], sourceRationale: "",
  });
  const projects = [
    { id: "p1", name: "AI claims", configId: "a", divisionId: "d1", valueStreamId: "v1" },
    { id: "p2", name: "Other tenant", configId: "b", divisionId: "d2", valueStreamId: "v2" },
  ];
  const cases = [
    { id: "bc1", name: "Claims", configId: "a", linkedProjects: ["p1", "AI claims"] },
    { id: "bc2", name: "Other", configId: "b", linkedProjects: ["p1"] },
  ];
  const result = buildVroObjectiveProjects("a", projects, cases, [scenario]);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].cases, [{ id: "bc1", name: "Claims" }]);
  const value = calculateVroObjectiveProject(result[0]);
  assert.ok(Math.abs(value.capacityValueEuros + value.vendorSavingsEuros - scenario.annualGrossEuros) < .0001);
  assert.equal(result[0].annualVolume, 100000);
  assert.equal(result[0].capacityVolume, 100000);
  assert.equal(result[0].investmentEuros, scenario.investmentEuros);
  assert.equal(result[0].aiEnabled, true);
  assert.equal(result[0].technologyEnabled, true);

  const cloudScenario = calculateAllianzScenario({
    projectId: "cloud", title: "Cloud Modernization", currency: "EUR", basis: "Operating inputs",
    investmentEuros: 100000, annualOperatingEuros: 10000, discountRate: .08,
    drivers: [{ label: "Retirable hosting contract spend", volume: 50000, unit: "contract-equivalent workloads", euroPerUnit: 10, realization: .6, annualEuros: 0, validation: "" }],
    ramp: [.5, 1, 1], risks: [], exclusions: [], sourceRationale: "",
  });
  const cloud = buildVroObjectiveProjects("a", [
    { id: "cloud", name: "Cloud Modernization", configId: "a", divisionId: null, valueStreamId: null },
  ], [], [cloudScenario])[0];
  const cloudValue = calculateVroObjectiveProject(cloud);
  assert.equal(cloud.annualVolume, 50000);
  assert.equal(cloud.aiEnabled, false);
  assert.equal(cloud.technologyEnabled, true);
  assert.equal(cloudValue.capacityFte, 0);
  assert.equal(cloudValue.vendorSavingsEuros, cloudScenario.annualGrossEuros);
  assert.ok(cloudValue.contractDeviationEuros > 0);

  const partnerScenario = calculateAllianzScenario({
    projectId: "partner", title: "Partner contribution", currency: "EUR", basis: "Operating inputs",
    investmentEuros: 50000, annualOperatingEuros: 5000, discountRate: .08,
    drivers: [{ label: "Partner contribution pool", volume: 100, unit: "partner contribution pools", euroPerUnit: 1000, realization: .5, annualEuros: 0, validation: "" }],
    ramp: [.5, 1, 1], risks: [], exclusions: [], sourceRationale: "",
  });
  const partner = buildVroObjectiveProjects("a", [
    { id: "partner", name: "Partner contribution", configId: "a", divisionId: null, valueStreamId: null },
  ], [], [partnerScenario])[0];
  const partnerValue = calculateVroObjectiveProject(partner);
  assert.equal(partnerValue.capacityFte, 0);
  assert.equal(partnerValue.vendorSavingsEuros, 0);
  assert.equal(partnerValue.directCashSavingsEuros, partnerScenario.annualGrossEuros);
});

test("objectives endpoint rejects another tenant before loading Allianz records", async () => {
  const routes = new Map<string, Function>();
  let reads = 0;
  registerBusinessOutcomesRoutes({ get: (path: string, handler: Function) => routes.set(path, handler) } as any, {
    storage: new Proxy({}, { get: () => async () => { reads++; return []; } }) as any,
    getExplicitRequestConfigId: async () => "other-company",
  });
  let status = 200;
  let body: any;
  await routes.get("/api/vro-objectives")!({}, {
    status: (value: number) => { status = value; return { json: (value: any) => { body = value; } }; },
    json: (value: any) => { body = value; },
  });
  assert.equal(status, 404);
  assert.equal(reads, 0);
  assert.match(body.error, /Allianz/);
});

test("objectives endpoint requires tenant scope and returns a scoped empty portfolio without fake totals", async () => {
  const routes = new Map<string, Function>();
  const storage = new Proxy({}, { get: () => async () => [] }) as any;
  registerBusinessOutcomesRoutes({ get: (path: string, handler: Function) => routes.set(path, handler) } as any, {
    storage,
    getExplicitRequestConfigId: async () => ALLIANZ_VRO_CONFIG_ID,
  });
  let body: any;
  await routes.get("/api/vro-objectives")!({}, { json: (value: any) => { body = value; } });
  assert.equal(body.configId, ALLIANZ_VRO_CONFIG_ID);
  assert.deepEqual(body.projects, []);
  assert.deepEqual(body.coverage, { totalProjects: 0, modeledProjects: 0 });
  assert.equal(body.underwritingBridge.fiscalYear, "2025");
  assert.equal(body.underwritingBridge.netUnderwritingResultEuros, 6_133_000_000);
  assert.equal(Math.round(body.underwritingBridge.combinedRatioPercent * 10) / 10, 92.2);
  assert.equal(body.coreRoeBridge.fiscalYear, "2025");
  assert.equal(body.coreRoeBridge.averageAdjustedEquityEuros, 60_618_500_000);
  assert.equal(Math.round(body.coreRoeBridge.coreRoePercent * 10) / 10, 18.1);

  registerBusinessOutcomesRoutes({ get: (path: string, handler: Function) => routes.set(path, handler) } as any, {
    storage,
    getExplicitRequestConfigId: async () => { throw new Error("A valid x-config-id tenant header is required"); },
  });
  let status = 200;
  await routes.get("/api/vro-objectives")!({}, {
    status: (value: number) => { status = value; return { json: () => {} }; },
  });
  assert.equal(status, 400);
});
