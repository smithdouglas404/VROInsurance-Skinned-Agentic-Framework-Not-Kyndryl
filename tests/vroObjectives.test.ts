import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregateVroObjectives, buildVroObjectiveProjects, calculateVroObjectiveProject, type VroObjectiveProject } from "../shared/vroObjectives";
import { calculateAllianzScenario } from "../shared/allianzFinancialScenario";
import { registerBusinessOutcomesRoutes } from "../server/businessOutcomesRoutes";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";

const input: VroObjectiveProject = {
  projectId: "p1", name: "AI claims", divisionId: "d1", valueStreamId: "vs1",
  cases: [{ id: "bc1", name: "Claims investment" }],
  investmentEuros: 100000, annualTechRunEuros: 10000, annualAmortizationEuros: 20000,
  annualVolume: 100000, baselineAutomationRate: .2, automationRate: .6,
  minutesPerManualUnit: 18, hoursPerFte: 1500, costPerFte: 75000, cashConversionRate: .5,
  vendorBaselineEuros: 100000, vendorSpendEuros: 80000, contractedVendorEuros: 75000,
  slaHours: 20, slaTargetHours: 24, qualityPercent: 98, qualityTargetPercent: 97,
};
test("VDT reconciles FTE capacity, converted cash, vendor costs and profit without double counting", () => {
  const result = calculateVroObjectiveProject(input);
  assert.equal(result.capacityFte, 8);
  assert.equal(result.capacityValueEuros, 600000);
  assert.equal(result.cashSavingsEuros, 300000);
  assert.equal(result.vendorSavingsEuros, 20000);
  assert.equal(result.contractDeviationEuros, 5000);
  assert.equal(result.netContributionEuros, 290000);
  assert.equal(result.roiPercent, 210);
});
test("portfolio deduplicates projects/cases and computes weighted ROI, not mean project ROI", () => {
  const second = { ...input, projectId: "p2", investmentEuros: 200000, slaHours: 30 };
  const totals = aggregateVroObjectives([input, second, input]);
  assert.equal(totals.projectCount, 2);
  assert.equal(totals.caseCount, 1);
  assert.equal(totals.slaAchievementPercent, 50);
  assert.equal(totals.roiPercent, (620000 - 300000) / 300000 * 100);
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
  assert.equal(result[0].investmentEuros, scenario.investmentEuros);
  assert.equal(result[0].aiEnabled, true);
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
