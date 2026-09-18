import assert from "node:assert/strict";
import test from "node:test";
import {
  getPacificLifeReturnModel, calculatePacificReturnModel, pacificReturnCases, PACIFIC_RETURN_CONFIG_ID,
} from "../shared/pacificLifeProjectReturns";

const budgets: Record<string, number> = {
  "PROJ-INV-001": 8, "DIV-RE-segproj-2": 40.5, "DIV-INST-segproj-2": 71,
  "PROJ-RE-002": 12.2, "re-ai-governance": 112.5, "re-japan-alm": 133.1,
  "re-operational-resilience": 49.8, "PROJ-CM-001": 18.5, "PROJ-CM-002": 14.2,
  "PROJ-INST-001": 21.8, "PROJ-WB-001": 11.8, "PROJ-RE-001": 18.5,
  "re-capital-controls": 120.1, "re-netherlands-longevity": 66.2,
  "DIV-INV-segproj-1": 100, "DIV-INV-segproj-2": 32.1, "PROJ-CORP-001": 25,
  "PROJ-CORP-002": 21, "PROJ-INST-002": 12.4, "PROJ-WB-002": 15.6, "PROJ-WB-003": 18.5,
};
const modelFor = (key: string) => getPacificLifeReturnModel({ id: `${PACIFIC_RETURN_CONFIG_ID}-${key}`, budgetTotal: budgets[key] })!;

test("every Pacific Life project has a distinct return calculated from its own operating case", () => {
  assert.deepEqual(Object.keys(pacificReturnCases).sort(), Object.keys(budgets).sort());
  const values = new Set<number>();
  for (const key of Object.keys(budgets)) {
    const model = modelFor(key);
    assert.ok(model);
    values.add(model.roiPercent);
    assert.equal(model.horizonYears, 5);
    assert.equal(model.annualCashFlowsMillions.length, 5);
    assert.ok(model.validationNeeded.length > 20);
    assert.ok(model.benefitDrivers.every(d => d.assumption.length > 20));
    const gross = model.benefitDrivers.reduce((n, d) => n + d.annualBenefitMillions, 0);
    const benefits = gross * model.ramp.reduce((a, b) => a + b, 0);
    const costs = budgets[key] + model.annualOperatingCostMillions * 5;
    assert.ok(Math.abs(model.roiPercent - (benefits - costs) / costs * 100) < .006);
    assert.ok(model.downsideRoiPercent < model.roiPercent);
    assert.ok(model.upsideRoiPercent > model.roiPercent);
  }
  assert.equal(values.size, 21);
});

test("ROI changes when costs or benefits change, rather than being a fixed label", () => {
  const definition = pacificReturnCases["PROJ-RE-001"];
  const base = calculatePacificReturnModel(definition, 18.5);
  const expensive = calculatePacificReturnModel(definition, 25);
  assert.ok(expensive.roiPercent < base.roiPercent);
  const weaker = calculatePacificReturnModel({
    ...definition,
    benefitDrivers: definition.benefitDrivers.map(d => ({ ...d, annualBenefitMillions: d.annualBenefitMillions * .8 })),
  }, 18.5);
  assert.ok(weaker.roiPercent < base.roiPercent);
  assert.equal(base.roiPercent, 57.74);
  assert.equal(base.irrPercent, 19.68);
  assert.equal(base.paybackMonths, 40.55);
});

test("IRR, payback, and NPV derive from the same cash flows", () => {
  for (const key of Object.keys(budgets)) {
    const model = modelFor(key);
    const annual = model.benefitDrivers.reduce((n, d) => n + d.annualBenefitMillions, 0);
    const cashflows = model.ramp.map(r => r * annual - model.annualOperatingCostMillions);
    const npv = (r: number) => -budgets[key] + cashflows.reduce((n, cf, i) => n + cf / (1 + r) ** (i + 1), 0);
    assert.ok(Math.abs(npv(.1) - model.npvMillions) < .006);
    assert.ok(model.irrPercent !== null);
    assert.ok(Math.abs(npv(model.irrPercent! / 100)) < .06);
    if (model.paybackMonths !== null) {
      const year = Math.floor(model.paybackMonths / 12);
      const cumulative = -budgets[key] + cashflows.slice(0, year).reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(cumulative + cashflows[year] * (model.paybackMonths / 12 - year)) < .03);
    } else {
      assert.ok(cashflows.reduce((a, b) => a + b, 0) < budgets[key]);
    }
  }
});

test("mandatory/control initiatives may have negative financial ROI without invented avoided-loss cash", () => {
  const model = modelFor("re-ai-governance");
  assert.ok(model.roiPercent < 0);
  assert.equal(model.paybackMonths, null);
  assert.ok(model.strategicRationale.includes("non-monetized"));
});

test("unknown projects, other tenants, and invalid budgets never receive a Pacific model", () => {
  assert.equal(getPacificLifeReturnModel({ id: "another-tenant-PROJ-RE-001", budgetTotal: 18.5 }), null);
  assert.equal(getPacificLifeReturnModel({ id: `${PACIFIC_RETURN_CONFIG_ID}-unknown`, budgetTotal: 18.5 }), null);
  for (const budgetTotal of [undefined, null, "", 0, -1, "unknown", Infinity]) {
    assert.equal(getPacificLifeReturnModel({ id: `${PACIFIC_RETURN_CONFIG_ID}-PROJ-RE-001`, budgetTotal }), null);
  }
});