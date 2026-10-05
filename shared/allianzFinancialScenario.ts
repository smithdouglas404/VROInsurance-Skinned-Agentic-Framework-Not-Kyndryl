export interface ScenarioDriver {
  label: string; volume: number; unit: string; euroPerUnit: number;
  realization: number; annualEuros: number; validation: string;
}
export interface AllianzFinancialScenario {
  projectId: string; title: string; currency: "EUR"; basis: string;
  investmentEuros: number; annualOperatingEuros: number; discountRate: number;
  drivers: ScenarioDriver[]; ramp: number[];
  annualGrossEuros: number; totalBenefitsEuros: number; totalCostsEuros: number;
  netBenefitEuros: number; roiPercent: number; npvEuros: number;
  paybackMonths: number | null;
  years: { year: number; ramp: number; benefitsEuros: number; operatingEuros: number; netEuros: number; cumulativeEuros: number }[];
  downsideRoiPercent: number; upsideRoiPercent: number;
  risks: string[]; exclusions: string[]; sourceRationale: string;
}
export const scenarioMoney = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

export function calculateAllianzScenario(input: Omit<AllianzFinancialScenario,
  "annualGrossEuros" | "totalBenefitsEuros" | "totalCostsEuros" | "netBenefitEuros" |
  "roiPercent" | "npvEuros" | "paybackMonths" | "years" | "downsideRoiPercent" | "upsideRoiPercent">): AllianzFinancialScenario {
  const { investmentEuros, annualOperatingEuros, ramp, drivers, discountRate } = input;
  if (!(investmentEuros > 0) || annualOperatingEuros < 0 || discountRate < 0 ||
      !ramp.length || ramp.some(r => !Number.isFinite(r) || r < 0 || r > 1) ||
      drivers.some(d => ![d.volume, d.euroPerUnit, d.realization].every(Number.isFinite) ||
        d.volume < 0 || d.euroPerUnit < 0 || d.realization < 0 || d.realization > 1))
    throw new Error("Invalid planning economic assumptions");
  const calculatedDrivers = drivers.map(d => ({ ...d, annualEuros: d.volume * d.euroPerUnit * d.realization }));
  const annualGrossEuros = calculatedDrivers.reduce((sum, d) => sum + d.annualEuros, 0);
  let cumulative = -investmentEuros;
  let paybackMonths: number | null = null;
  const years = ramp.map((r, index) => {
    const benefitsEuros = annualGrossEuros * r;
    const netEuros = benefitsEuros - annualOperatingEuros;
    if (paybackMonths === null && cumulative < 0 && cumulative + netEuros >= 0 && netEuros > 0)
      paybackMonths = index * 12 + (-cumulative / netEuros) * 12;
    cumulative += netEuros;
    return { year: index + 1, ramp: r, benefitsEuros, operatingEuros: annualOperatingEuros, netEuros, cumulativeEuros: cumulative };
  });
  const totalBenefitsEuros = years.reduce((s, y) => s + y.benefitsEuros, 0);
  const totalCostsEuros = investmentEuros + annualOperatingEuros * ramp.length;
  const roi = (benefits: number, cost: number) => (benefits - cost) / cost * 100;
  return {
    ...input, drivers: calculatedDrivers, annualGrossEuros, years, totalBenefitsEuros, totalCostsEuros,
    netBenefitEuros: totalBenefitsEuros - totalCostsEuros,
    roiPercent: roi(totalBenefitsEuros, totalCostsEuros),
    npvEuros: -investmentEuros + years.reduce((s, y) => s + y.netEuros / (1 + discountRate) ** y.year, 0),
    paybackMonths,
    downsideRoiPercent: roi(totalBenefitsEuros * .75, totalCostsEuros * 1.15),
    upsideRoiPercent: roi(totalBenefitsEuros * 1.15, totalCostsEuros),
  };
}