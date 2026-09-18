import assert from "node:assert/strict";
import test from "node:test";
import {
  getFinancialOutcomeCards,
  type FinancialOutcomeProject,
} from "../server/businessOutcomeFinance";
import {
  getPacificLifeReturnModel,
  PACIFIC_RETURN_CONFIG_ID,
  pacificReturnCases,
} from "../shared/pacificLifeProjectReturns";

const project = (
  key: string,
  budgetTotal: number,
  name = key,
  configId = PACIFIC_RETURN_CONFIG_ID,
): FinancialOutcomeProject => ({
  id: `${PACIFIC_RETURN_CONFIG_ID}-${key}`,
  configId,
  name,
  budgetTotal,
});

test("maps distinct project benefit drivers and ramps into reconcilable finance cards", () => {
  const projects = [
    project("PROJ-RE-001", 18.5, "AI underwriting"),
    project("PROJ-CM-002", 14.2, "Service assistant"),
  ];
  const cards = getFinancialOutcomeCards(projects, PACIFIC_RETURN_CONFIG_ID)!;
  const benefits = cards[0];
  const returns = cards[1];

  assert.deepEqual(cards.map((card) => card.id), ["business-benefits", "business-return"]);
  assert.deepEqual(benefits.rows.map((row) => row.value), ["$3,037,500", "$2,460,000"]);
  assert.ok(benefits.rows.every((row) => row.status === undefined));
  assert.ok(returns.rows.every((row) => row.status === undefined));
  assert.notEqual(returns.rows[0].value, returns.rows[1].value);
  assert.equal(benefits.rows[0].children?.[0].title, "Paid manual underwriting work removed");
  assert.equal(benefits.rows[1].children?.[0].title, "Outsourced contacts deflected");
  assert.equal(benefits.rows[1].children?.[0].calculation?.substitution,
    "900,000 × $5.50 = $4,950,000");
  assert.equal(benefits.rows[0].href, `/project/${projects[0].id}`);
  assert.deepEqual(benefits.rows[0].source, {
    label: "Project return assumptions",
    href: `/project/${projects[0].id}`,
  });

  const firstReturn = returns.rows[0];
  assert.equal(firstReturn.children?.length, 6);
  assert.equal(firstReturn.children?.[0].value, "-$18,500,000");
  assert.equal(firstReturn.children?.[1].calculation?.inputs.find((input) =>
    input.label === "Year 1 ramp")?.value, "25%");
});

test("uses the exact weighted first-year capture equation instead of averaging ramps", () => {
  const projects = [
    project("PROJ-RE-001", 18.5),
    project("PROJ-CM-002", 14.2),
  ];
  const benefit = getFinancialOutcomeCards(projects, PACIFIC_RETURN_CONFIG_ID)![0];
  // RE-001: $12.15m × 25%; CM-002: $6.15m × 40%.
  assert.equal(benefit.value, "30.04%");
  assert.equal(benefit.valueLabel, "planned first-year benefit capture");
  assert.equal(benefit.calculation?.substitution,
    "$5,497,500 ÷ $18,300,000 × 100 = 30.04%");
  assert.deepEqual(benefit.calculation?.inputs, [
    { label: "Total first-year gross benefit", value: "$5,497,500" },
    { label: "Total annual full-run-rate benefit", value: "$18,300,000" },
  ]);
});

test("benefit comparisons distinguish a Year 1 plan from missing actuals", () => {
  const card = getFinancialOutcomeCards([project("PROJ-RE-001", 18.5)], PACIFIC_RETURN_CONFIG_ID)![0];
  for (const item of [card, ...card.rows]) {
    assert.equal(item.comparison?.target, "$3,037,500 Year 1 planned gross benefits");
    assert.equal(item.comparison?.baseline, "$12,150,000 annual full-run-rate reference");
    assert.equal(item.comparison?.current, "Actual benefits not recorded");
    assert.equal(item.comparison?.varianceTone, "neutral");
    assert.match(item.comparison!.variance, /Not calculable/);
  }
});

test("negative projected returns are exposed against break-even without inventing a hurdle", () => {
  const card = getFinancialOutcomeCards([project("re-ai-governance", 112.5)], PACIFIC_RETURN_CONFIG_ID)![1];
  assert.ok(card.value.startsWith("-"));
  assert.equal(card.rows[0].valueTone, "negative");
  assert.equal(card.breakdown.find((item) => item.label === "Projects below break-even")?.value, "1");
  for (const item of [card, ...card.rows]) {
    assert.equal(item.comparison?.varianceTone, "negative");
    assert.match(item.comparison!.baseline, /0% ROI/);
    assert.match(item.comparison!.target, /required return not recorded/);
    assert.match(item.comparison!.variance, /^-.* pp vs break-even/);
    assert.match(item.comparison!.period, /5-year cumulative projection/);
  }
});

test("calculates portfolio ROI from summed benefits and costs, not average project ROI", () => {
  const projects = [
    project("PROJ-RE-001", 18.5),
    project("re-ai-governance", 112.5),
  ];
  const card = getFinancialOutcomeCards(projects, PACIFIC_RETURN_CONFIG_ID)![1];
  const models = projects.map((item) => getPacificLifeReturnModel(item)!);
  const benefits = models.reduce((sum, model) => {
    const annual = model.benefitDrivers.reduce((n, driver) => n + driver.annualBenefitMillions, 0);
    return sum + annual * model.ramp.reduce((n, ramp) => n + ramp, 0);
  }, 0);
  const costs = models.reduce((sum, model) =>
    sum + model.initialInvestmentMillions + model.annualOperatingCostMillions * model.horizonYears, 0);
  const expected = (benefits - costs) / costs * 100;
  const average = models.reduce((sum, model) => sum + model.roiPercent, 0) / models.length;

  assert.equal(card.value, `${expected.toFixed(2).replace(/\.?0+$/, "")}%`);
  assert.notEqual(card.value, `${average.toFixed(2).replace(/\.?0+$/, "")}%`);
  assert.ok(card.rows.some((row) => row.value.startsWith("-")));
  assert.equal(card.calculation?.inputs.at(-1)?.value, "$168,500,000");
});

test("uses the same baseline project return model and ignores scenario-shaped project fields", () => {
  const input = {
    ...project("PROJ-RE-001", 18.5),
    expectedRoi: "28%",
    roiValue: "28",
    assumptions: { annualOperatingCostMillions: 0 },
  };
  const baseline = getPacificLifeReturnModel(input)!;
  const returnRow = getFinancialOutcomeCards([input], PACIFIC_RETURN_CONFIG_ID)![1].rows[0];

  assert.equal(baseline.roiPercent, 57.74);
  assert.equal(returnRow.value, "57.74%");
  assert.notEqual(returnRow.value, input.expectedRoi);
});

test("fails closed for other tenants and excludes foreign-owned rows from Pacific cards", () => {
  const owned = project("PROJ-RE-001", 18.5);
  const foreign = project("PROJ-CM-002", 14.2, "Foreign row", "foreign-tenant");

  assert.equal(getFinancialOutcomeCards([owned], "foreign-tenant"), null);
  const cards = getFinancialOutcomeCards([owned, foreign], PACIFIC_RETURN_CONFIG_ID)!;
  assert.deepEqual(cards[0].rows.map((row) => row.id), [owned.id]);
  assert.deepEqual(cards[1].rows.map((row) => row.id), [owned.id]);
});

test("returns null when no supplied tenant-owned project has an eligible baseline model", () => {
  assert.equal(getFinancialOutcomeCards([], PACIFIC_RETURN_CONFIG_ID), null);
  assert.equal(getFinancialOutcomeCards([{
    id: `${PACIFIC_RETURN_CONFIG_ID}-unknown`,
    configId: PACIFIC_RETURN_CONFIG_ID,
    budgetTotal: 10,
  }], PACIFIC_RETURN_CONFIG_ID), null);
  assert.equal(getFinancialOutcomeCards([{
    id: "some-other-tenant-PROJ-RE-001",
    configId: PACIFIC_RETURN_CONFIG_ID,
    budgetTotal: 18.5,
  }], PACIFIC_RETURN_CONFIG_ID), null);
});

test("renders an explicit result instead of dividing by a zero benefit denominator", () => {
  const definition = pacificReturnCases["PROJ-RE-001"];
  const original = definition.benefitDrivers;
  try {
    definition.benefitDrivers = original.map((driver) => ({
      ...driver,
      annualBenefitMillions: 0,
      volume: 0,
    }));
    const cards = getFinancialOutcomeCards(
      [project("PROJ-RE-001", 18.5)],
      PACIFIC_RETURN_CONFIG_ID,
    )!;
    assert.equal(cards[0].value, "Not calculable");
    assert.match(cards[0].calculation?.substitution || "", /= Not calculable$/);
    assert.equal(cards[1].value, "-100%");
  } finally {
    definition.benefitDrivers = original;
  }
});