import test from "node:test";
import assert from "node:assert/strict";
import { calculateMnaValuation, type MnaValuationAssumptions } from "../shared/mnaValuation";
import { mnaChecklistTemplates, mnaRiskTemplates } from "../shared/mnaImoTemplates";

function example(): MnaValuationAssumptions {
  return {
    taxRatePct: 25, riskFreeRatePct: 4, beta: 1, equityRiskPremiumPct: 6,
    costOfDebtPct: 6, debtWeightPct: 40, revenueSynergyPremiumPct: 2, terminalGrowthPct: 2,
    exitMultiple: 8, cash: 10, debt: 20, minorityInterest: 0, preferredStock: 0,
    purchasePrice: null, acquirerNetIncome: null, acquirerShares: null, targetNetIncome: null,
    newShares: null, annualFinancingCost: null,
    forecasts: [{ year: 1, revenue: 100, ebit: 20, da: 5, capex: 8, changeNwc: 2,
      costSynergy: 4, revenueSynergy: 10, grossMarginPct: 50, synergyCapex: 1, cta: 2, realizationPct: 50 }],
  };
}
test("DCF uses CAPM/WACC, after-tax FCF and explicit cash outflows", () => {
  const result = calculateMnaValuation(example());
  assert.equal(result.waccPct, 7.8);
  assert.equal(result.rows[0].standaloneFcf, 10);
  assert.equal(result.rows[0].costSynergyFcf, -1.5);
  assert.equal(result.rows[0].revenueSynergyFcf, 1.875);
  assert.equal(result.standaloneEps, null);
  assert.equal(result.valueCreation, null);
});
test("valuation rejects invalid terminal-growth relation and discontinuous years", () => {
  assert.throws(() => calculateMnaValuation({ ...example(), terminalGrowthPct: 8 }));
  assert.throws(() => calculateMnaValuation({ ...example(), forecasts: [{ ...example().forecasts[0], year: 2 }] }));
});
test("equity bridge and accretion keep debt, share issuance and financing explicit", () => {
  const result = calculateMnaValuation({ ...example(), acquirerNetIncome: 100, acquirerShares: 50,
    targetNetIncome: 20, newShares: 10, annualFinancingCost: 4, purchasePrice: 100 });
  assert.equal(result.equityValue, result.combinedEv - 10);
  assert.equal(result.standaloneEps, 2);
  assert.ok(result.proFormaEps !== null);
  assert.ok(result.accretionPct !== null);
});
test("calculation does not mutate assumptions and rejects overflow", () => {
  const a = example(); const before = JSON.stringify(a); calculateMnaValuation(a);
  assert.equal(JSON.stringify(a), before);
  assert.throws(() => calculateMnaValuation({ ...a, forecasts: [{ ...a.forecasts[0], ebit: Number.MAX_VALUE, da: Number.MAX_VALUE }] }));
});
test("IMO retains both source request lists and detailed risk ratings", () => {
  assert.equal(mnaChecklistTemplates.filter((row) => row.phase === "due_diligence").length, 28);
  assert.equal(mnaChecklistTemplates.filter((row) => row.phase === "post_merger").length, 29);
  assert.equal(new Set(mnaChecklistTemplates.map((row) => row.templateKey)).size, mnaChecklistTemplates.length);
  assert.equal(mnaRiskTemplates.length, 9);
  assert.equal(mnaRiskTemplates.find((row) => row.code === "FIN-01")?.probability, "high");
});
test("historical normalization and both sensitivity dimensions remain explicit", () => {
  const result = calculateMnaValuation({ ...example(), historicals: [
    { year: 2025, revenue: 100, ebit: 12, da: 3, capex: 5, nwc: 15, normalizationAdjustments: 2 },
  ] });
  assert.deepEqual(result.normalizedHistoricals, [{ year: 2025, normalizedEbit: 14, nwcPct: 15 }]);
  assert.equal(result.sensitivity.length, 9);
  assert.equal(result.synergySensitivity.length, 9);
  const low = result.synergySensitivity.find((row) => row.exitMultiple === 8 && row.realizationPct === 50)!;
  const high = result.synergySensitivity.find((row) => row.exitMultiple === 8 && row.realizationPct === 100)!;
  assert.ok(high.enterpriseValue > low.enterpriseValue);
});
