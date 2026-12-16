import assert from "node:assert/strict";
import test from "node:test";
import {
  calculatePacificoCaseFinancials,
  PACIFICO_GO_NO_GO_PROFILES,
  PACIFICO_PROSPECTIVE_CASES,
  PACIFICO_REPORTS,
} from "../shared/pacificoProspectiveCaseCatalog";

test("Pacífico prospect catalog has nine cases evenly distributed across three segments", () => {
  assert.equal(PACIFICO_PROSPECTIVE_CASES.length, 9);
  const counts = PACIFICO_PROSPECTIVE_CASES.reduce<Record<string, number>>((result, item) => {
    result[item.division] = (result[item.division] ?? 0) + 1;
    return result;
  }, {});
  assert.deepEqual(counts, { general: 3, life: 3, health: 3 });
  assert.equal(new Set(PACIFICO_PROSPECTIVE_CASES.map((item) => item.slug)).size, 9);
});

test("every prospect has annual-report grounding and a complete proposed delivery scope", () => {
  for (const item of PACIFICO_PROSPECTIVE_CASES) {
    assert.ok(item.reportBasis.length > 30);
    assert.ok([PACIFICO_REPORTS.integrated2024, PACIFICO_REPORTS.integrated2025, PACIFICO_REPORTS.responsibleInvestment2025]
      .includes(item.reportUrl as typeof PACIFICO_REPORTS[keyof typeof PACIFICO_REPORTS]));
    assert.equal(item.features.length, 3);
    assert.equal(item.dependencies.length, 2);
    assert.ok(PACIFICO_PROSPECTIVE_CASES.some((other) => other.slug === item.dependencies[0]));
    assert.ok(PACIFICO_PROSPECTIVE_CASES.some((other) => other.slug === item.dependencies[1]));
    const gates = PACIFICO_GO_NO_GO_PROFILES[item.slug];
    assert.equal(gates?.length, 5);
    assert.equal(gates?.reduce((sum, gate) => sum + gate.weight, 0), 100);
    assert.equal(new Set(gates?.map((gate) => gate.criterion)).size, 5);
  }
  assert.equal(
    new Set(Object.values(PACIFICO_GO_NO_GO_PROFILES).flat().map((gate) => gate.criterion)).size,
    45,
    "each prospect should have its own case-specific decision gates",
  );
});

test("five-year scenario metrics reconcile with the modeled annual cashflows", () => {
  for (const item of PACIFICO_PROSPECTIVE_CASES) {
    const scenario = calculatePacificoCaseFinancials(item);
    assert.equal(scenario.years.length, 5);
    assert.ok(scenario.years.every((year) =>
      Math.abs(year.netBenefitM - (year.grossBenefitM - year.operatingCostM)) < 1e-9));
    const expectedRoi = (
      (scenario.years.reduce((sum, year) => sum + year.netBenefitM, 0) - item.investmentM) /
      item.investmentM
    ) * 100;
    assert.ok(Math.abs(scenario.roiPct - expectedRoi) < 1e-9);
    assert.ok(Number.isFinite(scenario.npvM));
    assert.ok(scenario.irrPct == null || Number.isFinite(scenario.irrPct));
    assert.ok(scenario.paybackMonths == null || scenario.paybackMonths > 0);
  }
});
