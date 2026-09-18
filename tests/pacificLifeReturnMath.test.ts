import assert from "node:assert/strict";
import test from "node:test";
import {
  PACIFIC_RETURN_CONFIG_ID,
  getPacificLifeReturnModel,
  pacificReturnCases,
} from "../shared/pacificLifeProjectReturns";
import {
  PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS,
  calculatePacificReturnScenario,
  getPacificReturnAssumptions,
  validatePacificReturnAssumptions,
} from "../shared/pacificLifeReturnScenarios";

const project = (key = "PROJ-RE-001", budgetTotal: unknown = 18.5) => ({
  id: `${PACIFIC_RETURN_CONFIG_ID}-${key}`,
  budgetTotal,
});

test("structured economics preserve all baseline driver values", () => {
  for (const definition of Object.values(pacificReturnCases)) {
    for (const driver of definition.benefitDrivers) {
      assert.equal(driver.annualBenefitMillions, driver.volume * driver.unitValueDollars / 1e6);
      assert.ok(driver.volumeUnit);
      assert.ok(driver.unitValueLabel);
    }
  }
});

test("baseline assumptions preserve return metrics for every case", () => {
  for (const key of Object.keys(pacificReturnCases)) {
    const selected = project(key, 25);
    const assumptions = getPacificReturnAssumptions(selected)!;
    const baseline = getPacificLifeReturnModel(selected)!;
    const scenario = calculatePacificReturnScenario(selected, assumptions);
    for (const metric of ["roiPercent", "irrPercent", "paybackMonths", "npvMillions"] as const) {
      assert.equal(scenario[metric], baseline[metric]);
    }
    assert.deepEqual(scenario.annualCashFlowsMillions, baseline.annualCashFlowsMillions);
  }
});

test("validation rejects invalid numbers, shapes, and ramps", () => {
  const baseline = getPacificReturnAssumptions(project())!;
  const invalid = [
    null,
    { ...baseline, initialInvestmentMillions: 0 },
    { ...baseline, initialInvestmentMillions: PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS.initialInvestmentMillions.min / 2 },
    { ...baseline, initialInvestmentMillions: Infinity },
    { ...baseline, initialInvestmentMillions: "18.5" },
    { ...baseline, annualOperatingCostMillions: -1 },
    { ...baseline, ramp: [0, .5, 1] },
    { ...baseline, ramp: [0, .5, .4, .8, 1] },
    { ...baseline, ramp: [0, .5, .7, .8, 1.01] },
    { ...baseline, benefitDrivers: baseline.benefitDrivers.slice(1) },
    { ...baseline, benefitDrivers: baseline.benefitDrivers.map((d, i) => i ? d : { ...d, volume: -1 }) },
    { ...baseline, benefitDrivers: baseline.benefitDrivers.map((d, i) => i ? d : { ...d, unitValueDollars: NaN }) },
  ];
  invalid.forEach((input) => assert.throws(() => validatePacificReturnAssumptions(project(), input)));
  assert.throws(() => validatePacificReturnAssumptions({ id: "another-tenant-PROJ-RE-001" }, baseline));
});

test("published limits keep every metric finite at extreme allowed values", () => {
  const constraints = PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS;
  const selected = project("PROJ-INV-001", 10);
  const baseline = getPacificReturnAssumptions(selected)!;
  const extreme = {
    ...baseline,
    initialInvestmentMillions: constraints.initialInvestmentMillions.min,
    annualOperatingCostMillions: constraints.annualOperatingCostMillions.min,
    ramp: [1, 1, 1, 1, 1],
    benefitDrivers: [
      {
        volume: constraints.totalAnnualBenefitMillions.max * 1e6 / constraints.unitValueDollars.max,
        unitValueDollars: constraints.unitValueDollars.max,
      },
      { volume: 0, unitValueDollars: 0 },
    ],
  };
  const validated = validatePacificReturnAssumptions(selected, extreme);
  assert.deepEqual(validated, extreme);
  const model = calculatePacificReturnScenario(selected, extreme);
  for (const metric of [
    model.roiPercent,
    model.irrPercent,
    model.paybackMonths,
    model.npvMillions,
    model.totalBenefitsMillions,
    model.totalCostsMillions,
    model.downsideRoiPercent,
    model.upsideRoiPercent,
    ...model.annualCashFlowsMillions,
  ]) {
    assert.equal(typeof metric, "number");
    assert.ok(Number.isFinite(metric));
  }

  const excessiveBenefits = {
    ...extreme,
    benefitDrivers: extreme.benefitDrivers.map((driver, index) => (
      index === 0 ? { ...driver, volume: driver.volume + 1 } : driver
    )),
  };
  assert.throws(
    () => validatePacificReturnAssumptions(selected, excessiveBenefits),
    /Total annual benefits must be no more than 1000000 USD millions/,
  );

  const maximumCostLoss = calculatePacificReturnScenario(selected, {
    ...baseline,
    initialInvestmentMillions: constraints.initialInvestmentMillions.max,
    annualOperatingCostMillions: constraints.annualOperatingCostMillions.max,
    benefitDrivers: baseline.benefitDrivers.map(() => ({ volume: 0, unitValueDollars: 0 })),
  });
  assert.equal(maximumCostLoss.irrPercent, null);
  assert.ok([
    maximumCostLoss.roiPercent,
    maximumCostLoss.npvMillions,
    maximumCostLoss.totalCostsMillions,
    ...maximumCostLoss.annualCashFlowsMillions,
  ].every(Number.isFinite));
});

test("edited assumptions use one consistent cash-flow calculation and fresh narrative", () => {
  const baseline = getPacificReturnAssumptions(project())!;
  const edited = {
    initialInvestmentMillions: 9,
    annualOperatingCostMillions: 1.25,
    ramp: [.1, .3, .6, .8, 1],
    benefitDrivers: baseline.benefitDrivers.map((d, i) => ({
      volume: d.volume * (i + 1),
      unitValueDollars: d.unitValueDollars * 1.1,
    })),
  };
  const model = calculatePacificReturnScenario(project(), edited);
  const annualBenefit = edited.benefitDrivers.reduce((sum, d) => sum + d.volume * d.unitValueDollars / 1e6, 0);
  const cashFlows = edited.ramp.map((ramp) => ramp * annualBenefit - edited.annualOperatingCostMillions);
  assert.deepEqual(model.annualCashFlowsMillions, cashFlows.map((value) => Math.round(value * 100) / 100));
  const npv = -edited.initialInvestmentMillions + cashFlows.reduce((sum, value, i) => sum + value / 1.1 ** (i + 1), 0);
  assert.ok(Math.abs(model.npvMillions - npv) < .006);
  assert.ok(model.benefitDrivers[0].assumption.includes(String(edited.benefitDrivers[0].unitValueDollars)));
});

test("IRR covers zero benefits, negative returns, and returns above 1000 percent", () => {
  const baseline = getPacificReturnAssumptions(project("PROJ-INV-001", 10))!;
  const zero = calculatePacificReturnScenario(project("PROJ-INV-001", 10), {
    ...baseline,
    benefitDrivers: baseline.benefitDrivers.map(() => ({ volume: 0, unitValueDollars: 0 })),
  });
  assert.equal(zero.irrPercent, null);
  assert.equal(zero.paybackMonths, null);

  const negative = calculatePacificReturnScenario(project("PROJ-INV-001", 10), {
    ...baseline,
    initialInvestmentMillions: 10,
    annualOperatingCostMillions: 0,
    benefitDrivers: [{ volume: 1, unitValueDollars: 2_000_000 }, { volume: 0, unitValueDollars: 0 }],
  });
  assert.ok(negative.irrPercent !== null && negative.irrPercent < 0);

  const exceptional = calculatePacificReturnScenario(project("PROJ-INV-001", 10), {
    ...baseline,
    initialInvestmentMillions: .01,
    annualOperatingCostMillions: 0,
    ramp: [1, 1, 1, 1, 1],
    benefitDrivers: [{ volume: 1, unitValueDollars: 1_000_000 }, { volume: 0, unitValueDollars: 0 }],
  });
  assert.ok(exceptional.irrPercent !== null && exceptional.irrPercent > 1_000);
});

test("scenario inputs and baseline cases remain immutable", () => {
  const selected = project();
  const definitionBefore = JSON.stringify(pacificReturnCases["PROJ-RE-001"]);
  const assumptions = getPacificReturnAssumptions(selected)!;
  const assumptionsBefore = JSON.stringify(assumptions);
  const validated = validatePacificReturnAssumptions(selected, assumptions);
  validated.ramp[0] = 0;
  validated.benefitDrivers[0].volume = 0;
  calculatePacificReturnScenario(selected, assumptions);
  assert.equal(JSON.stringify(assumptions), assumptionsBefore);
  assert.equal(JSON.stringify(pacificReturnCases["PROJ-RE-001"]), definitionBefore);
});