import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculateVroAccountingImpact,
  type VroAccountingPolicy,
  type VroObjectiveProject,
} from "../shared/vroObjectives";
import { buildVroServiceCatalog } from "../shared/vroServiceCatalog";
import { buildVroOeStrategyBridge } from "../shared/vroOeStrategyBridge";

const policy: VroAccountingPolicy = {
  capitalizableImplementationPercent: 70,
  capitalizationYears: 5,
  effectiveTaxRatePercent: 30,
};

const claimsProject: VroObjectiveProject = {
  projectId: "claims-automation",
  name: "AI Claims Intake Automation",
  divisionId: "pc",
  divisionName: "Property-Casualty",
  valueStreamId: "claims-service",
  aiEnabled: true,
  technologyEnabled: true,
  cases: [{ id: "case-1", name: "Claims intake opportunity" }],
  investmentEuros: 100_000,
  annualTechRunEuros: 10_000,
  annualAmortizationEuros: 20_000,
  annualVolume: 100_000,
  workloadUnits: [{ unit: "claims", annualVolume: 100_000 }],
  baselineAutomationRate: 0.2,
  automationRate: 0.6,
  minutesPerManualUnit: 18,
  hoursPerFte: 1500,
  costPerFte: 75_000,
  cashConversionRate: 0.5,
  vendorBaselineEuros: 100_000,
  vendorSpendEuros: 80_000,
  contractedVendorEuros: 75_000,
  slaHours: 20,
  slaTargetHours: 24,
  qualityPercent: 98,
  qualityTargetPercent: 97,
};

test("accounting assumptions recalculate amortization and tax without changing source projects", () => {
  const before = structuredClone(claimsProject);
  const result = calculateVroAccountingImpact([claimsProject], policy);
  assert.equal(result.annualAmortizationEuros, 14_000);
  assert.equal(result.pretaxContributionEuros, 291_000);
  assert.equal(result.taxEffectEuros, 87_300);
  assert.equal(result.afterTaxContributionEuros, 203_700);
  assert.deepEqual(claimsProject, before);
  assert.throws(() => calculateVroAccountingImpact([claimsProject], {
    ...policy,
    effectiveTaxRatePercent: 61,
  }));
});

test("service catalog links costs to the operating entity, service hub and matching claim unit", () => {
  const [service] = buildVroServiceCatalog([claimsProject], policy);
  assert.equal(service.name, "Claims processing");
  assert.equal(service.operatingEntity, "Property-Casualty");
  assert.equal(service.serviceHub, "Property-Casualty Service Hub");
  assert.equal(service.projects[0].businessCases[0].id, "case-1");
  assert.equal(service.projects[0].annualTechnologyCostEuros, 24_000);
  assert.deepEqual(service.projects[0].workloadUnits, [{
    unit: "claims",
    annualVolume: 100_000,
    costPerUnitEuros: 0.24,
  }]);
  assert.ok(service.itilActivities.includes("Deliver & support"));
});

test("service catalog omits per-unit cost when one project's costs span incompatible workload units", () => {
  const mixed = {
    ...claimsProject,
    workloadUnits: [
      { unit: "claims", annualVolume: 60_000 },
      { unit: "documents", annualVolume: 40_000 },
    ],
  };
  const [service] = buildVroServiceCatalog([mixed], policy);
  assert.deepEqual(service.projects[0].workloadUnits, []);
  assert.equal(service.projects[0].annualTechnologyCostEuros, 24_000);
});

test("operating-entity targets use linked project investment and expense denominators", () => {
  const [entity] = buildVroOeStrategyBridge([claimsProject, claimsProject], policy);
  assert.equal(entity.operatingEntity, "Property-Casualty");
  assert.equal(entity.projectCount, 1);
  assert.equal(entity.investmentDenominator, 100_000);
  assert.equal(entity.growth.targetEuros, 20_000);
  assert.equal(entity.margin.targetEuros, entity.operatingExpenseDenominator * 0.05);
  assert.equal(entity.capital.targetEuros, 15_000);
  assert.equal(entity.capital.currentEuros, 203_700);
});
