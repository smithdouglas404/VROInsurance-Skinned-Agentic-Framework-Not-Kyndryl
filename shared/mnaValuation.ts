import { z } from "zod";

const amount = z.number().finite();
const positive = amount.min(0);
const pct = amount.min(0).max(100);
export const mnaValuationAssumptionsSchema = z.object({
  taxRatePct: pct,
  riskFreeRatePct: positive.max(100),
  beta: positive.max(10),
  equityRiskPremiumPct: positive.max(100),
  costOfDebtPct: positive.max(100),
  debtWeightPct: pct,
  revenueSynergyPremiumPct: positive.max(100),
  terminalGrowthPct: amount.min(-20).max(20),
  exitMultiple: positive.max(100),
  cash: positive, debt: positive, minorityInterest: positive, preferredStock: positive,
  purchasePrice: positive.nullable(),
  acquirerNetIncome: amount.nullable(),
  acquirerShares: positive.nullable(),
  targetNetIncome: amount.nullable(),
  newShares: positive.nullable(),
  annualFinancingCost: positive.nullable(),
  historicals: z.array(z.object({
    year: z.number().int().min(1900).max(2200), revenue: positive, ebit: amount,
    da: positive, capex: positive, nwc: amount, normalizationAdjustments: amount,
  })).max(5).optional(),
  operatingDrivers: z.object({
    dso: positive.nullable(), dio: positive.nullable(), dpo: positive.nullable(),
    nwcPct: amount.nullable(), maintenanceCapexPct: pct.nullable(), notes: z.string().max(8000),
  }).optional(),
  assumptionChecklist: z.array(z.object({
    key: z.string().max(200), status: z.enum(["draft", "reviewed", "approved"]), notes: z.string().max(4000),
  })).max(50).optional(),
  forecasts: z.array(z.object({
    year: z.number().int().min(1).max(10),
    revenue: positive, ebit: amount, da: positive, capex: positive,
    changeNwc: amount, costSynergy: positive, revenueSynergy: positive,
    grossMarginPct: pct, synergyCapex: positive, cta: positive, realizationPct: pct,
  })).min(1).max(10),
}).superRefine((value, ctx) => {
  const years = value.forecasts.map((row) => row.year);
  if (years.some((year, i) => year !== i + 1)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["forecasts"], message: "Forecast years must be consecutive, beginning with year 1." });
  }
  const wacc = (1 - value.debtWeightPct / 100) * (value.riskFreeRatePct + value.beta * value.equityRiskPremiumPct)
    + value.debtWeightPct / 100 * value.costOfDebtPct * (1 - value.taxRatePct / 100);
  if (wacc <= 0 || wacc <= value.terminalGrowthPct) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["terminalGrowthPct"], message: "WACC must be positive and greater than terminal growth." });
  }
});

export type MnaValuationAssumptions = z.infer<typeof mnaValuationAssumptionsSchema>;

/** Explicit-year cash-flow model; no hidden market data or inferred actuals. */
export function calculateMnaValuation(input: MnaValuationAssumptions) {
  const a = mnaValuationAssumptionsSchema.parse(input);
  const tax = a.taxRatePct / 100;
  const costOfEquityPct = a.riskFreeRatePct + a.beta * a.equityRiskPremiumPct;
  const waccPct = costOfEquityPct * (1 - a.debtWeightPct / 100)
    + a.costOfDebtPct * (1 - tax) * a.debtWeightPct / 100;
  const wacc = waccPct / 100;
  const revenueSynergyDiscountPct = waccPct + a.revenueSynergyPremiumPct;
  const rows = a.forecasts.map((f) => {
    const realization = f.realizationPct / 100;
    const standaloneFcf = f.ebit * (1 - tax) + f.da - f.capex - f.changeNwc;
    // CTA and incremental capex are explicit cash outflows, with no assumed tax shield.
    const costSynergyFcf = f.costSynergy * realization * (1 - tax) - f.synergyCapex - f.cta;
    const revenueSynergyFcf = f.revenueSynergy * realization * f.grossMarginPct / 100 * (1 - tax);
    return {
      year: f.year, standaloneFcf, costSynergyFcf, revenueSynergyFcf,
      synergyFcf: costSynergyFcf + revenueSynergyFcf,
      pvStandalone: standaloneFcf / (1 + wacc) ** f.year,
      pvSynergy: costSynergyFcf / (1 + wacc) ** f.year
        + revenueSynergyFcf / (1 + revenueSynergyDiscountPct / 100) ** f.year,
    };
  });
  const last = rows[rows.length - 1];
  const terminalValue = last.standaloneFcf * (1 + a.terminalGrowthPct / 100) / (wacc - a.terminalGrowthPct / 100);
  const standaloneEv = rows.reduce((sum, row) => sum + row.pvStandalone, 0) + terminalValue / (1 + wacc) ** last.year;
  // Synergies are valued over explicit forecast years only: no perpetuity is invented.
  const synergyPv = rows.reduce((sum, row) => sum + row.pvSynergy, 0);
  const combinedEv = standaloneEv + synergyPv;
  const equityValue = combinedEv + a.cash - a.debt - a.minorityInterest - a.preferredStock;
  const finalForecast = a.forecasts[a.forecasts.length - 1];
  const exitMultipleEv = rows.reduce((sum, row) => sum + row.pvStandalone, 0)
    + (finalForecast.ebit + finalForecast.da) * a.exitMultiple / (1 + wacc) ** last.year;
  const hasEps = a.acquirerNetIncome != null && a.acquirerShares != null && a.acquirerShares > 0
    && a.targetNetIncome != null && a.newShares != null && a.annualFinancingCost != null;
  const standaloneEps = hasEps ? a.acquirerNetIncome! / a.acquirerShares! : null;
  const proFormaEps = hasEps ? (a.acquirerNetIncome! + a.targetNetIncome!
    + a.forecasts[0].costSynergy * a.forecasts[0].realizationPct / 100 * (1 - tax)
    + a.forecasts[0].revenueSynergy * a.forecasts[0].realizationPct / 100 * a.forecasts[0].grossMarginPct / 100 * (1 - tax)
    - a.annualFinancingCost! * (1 - tax) - a.forecasts[0].cta)
    / (a.acquirerShares! + a.newShares!) : null;
  const sensitivity = [-1, 0, 1].flatMap((discountOffset) => [-0.5, 0, 0.5].map((growthOffset) => {
    const discount = (waccPct + discountOffset) / 100;
    const growth = (a.terminalGrowthPct + growthOffset) / 100;
    const enterpriseValue = discount > growth && discount > 0
      ? rows.reduce((sum, row) => sum + row.standaloneFcf / (1 + discount) ** row.year, 0)
        + last.standaloneFcf * (1 + growth) / (discount - growth) / (1 + discount) ** last.year
      : null;
    return { waccPct: waccPct + discountOffset, growthPct: a.terminalGrowthPct + growthOffset, enterpriseValue };
  }));
  const synergySensitivity = [-1, 0, 1].filter((offset) => a.exitMultiple + offset >= 0).flatMap((offset) =>
    [50, 75, 100].map((realizationPct) => {
      const scenarioSynergyPv = a.forecasts.reduce((sum, f) => sum
        + (f.costSynergy * realizationPct / 100 * (1 - tax) - f.synergyCapex - f.cta) / (1 + wacc) ** f.year
        + f.revenueSynergy * realizationPct / 100 * f.grossMarginPct / 100 * (1 - tax) / (1 + revenueSynergyDiscountPct / 100) ** f.year, 0);
      const scenarioEv = rows.reduce((sum, row) => sum + row.pvStandalone, 0)
        + (finalForecast.ebit + finalForecast.da) * (a.exitMultiple + offset) / (1 + wacc) ** last.year;
      return { exitMultiple: a.exitMultiple + offset, realizationPct, enterpriseValue: scenarioEv + scenarioSynergyPv };
    }));
  const result = {
    waccPct, costOfEquityPct, revenueSynergyDiscountPct, rows, standaloneEv, synergyPv, combinedEv,
    equityValue, terminalValue, exitMultipleEv,
    valueCreation: a.purchasePrice == null ? null : equityValue - a.purchasePrice,
    standaloneEps, proFormaEps,
    accretionPct: standaloneEps && proFormaEps != null ? (proFormaEps / standaloneEps - 1) * 100 : null,
    sensitivity, synergySensitivity,
    normalizedHistoricals: (a.historicals || []).map((row) => ({
      year: row.year, normalizedEbit: row.ebit + row.normalizationAdjustments,
      nwcPct: row.revenue === 0 ? null : row.nwc / row.revenue * 100,
    })),
    methodNotes: "Currency amounts use the deal currency. Standalone terminal value uses perpetual growth; synergy PV covers explicit years only. EPS is a simplified year-one scenario before purchase-accounting adjustments, not a fairness opinion.",
  };
  const invalid = (value: unknown): boolean => typeof value === "number" ? !Number.isFinite(value)
    : Array.isArray(value) ? value.some(invalid)
    : value !== null && typeof value === "object" ? Object.values(value).some(invalid) : false;
  if (invalid(result)) throw new Error("Model produced a non-finite value; reduce input magnitudes.");
  return result;
}
