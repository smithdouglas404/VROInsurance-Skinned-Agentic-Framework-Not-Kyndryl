/** Reproducible demo planning inputs, not approvals or realized finance entries. */
export function buildNexteraPlanningCase(name: string, investment: number) {
  if (!Number.isFinite(investment) || investment <= 0) throw new Error("A positive investment is required");
  const annualBenefitRatio = /environment|sustainability|EHS/i.test(name) ? 0.29
    : /AI|GenAI|copilot/i.test(name) ? 0.52
    : /storm|grid|interconnection/i.test(name) ? 0.41
    : /planning|operating.model/i.test(name) ? 0.39 : 0.44;
  const ramp = [0.35, 0.65, 0.85, 1, 1];
  const annualBenefit = investment * annualBenefitRatio;
  const annualOperatingCost = investment * 0.035;
  const cashFlows = [-investment, ...ramp.map(r => annualBenefit * r - annualOperatingCost)];
  const npvAt = (rate: number) => cashFlows.reduce((sum, value, year) => sum + value / (1 + rate) ** year, 0);
  let low = -0.99, high = 10;
  for (let i = 0; i < 120; i++) {
    const middle = (low + high) / 2;
    if (npvAt(middle) > 0) low = middle; else high = middle;
  }
  let outstanding = investment;
  let paybackMonths: number | null = null;
  for (let year = 1; year < cashFlows.length; year++) {
    if (cashFlows[year] >= outstanding) {
      paybackMonths = ((year - 1) + outstanding / cashFlows[year]) * 12;
      break;
    }
    outstanding -= cashFlows[year];
  }
  const totalCost = investment + annualOperatingCost * ramp.length;
  const totalBenefit = annualBenefit * ramp.reduce((sum, r) => sum + r, 0);
  const round = (n: number) => Math.round(n * 10000) / 10000;
  return {
    basis: "Five-year planning case",
    currency: "USD",
    scale: "millions",
    investment: round(investment),
    annualBenefit: round(annualBenefit),
    annualBenefitRatio,
    annualOperatingCost: round(annualOperatingCost),
    ramp,
    discountRate: 0.08,
    cashFlows: cashFlows.map(round),
    capex: round(investment * 0.65),
    deliveryOpex: round(investment * 0.25),
    contingency: round(investment * 0.1),
    roi: round((totalBenefit - totalCost) / totalCost * 100),
    npv: round(npvAt(0.08)),
    irr: round((low + high) / 2 * 100),
    paybackMonths: paybackMonths === null ? ">60" : round(paybackMonths).toString(),
  };
}

export function planningKpiCurrent(baseline: number, target: number, progress: number): string {
  if (![baseline, target, progress].every(Number.isFinite)) throw new Error("KPI inputs must be numeric");
  return String(Math.round((baseline + (target - baseline) * Math.min(1, Math.max(0, progress))) * 100) / 100);
}
