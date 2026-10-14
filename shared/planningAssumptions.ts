import { z } from "zod";

export const PLANNING_HORIZON_YEARS = 5;

const amount = z.number().finite().min(0).max(1_000_000_000_000);
const rate = z.number().finite().min(0).max(1);

export const planningAssumptionsSchema = z.object({
  initialInvestment: amount.refine((value) => value > 0, "Investment must be greater than zero"),
  annualGrossBenefit: amount,
  annualOperatingCost: amount,
  benefitRamp: z.tuple([rate, rate, rate, rate, rate]).refine(
    (values) => values.every((value, index) => index === 0 || value >= values[index - 1]),
    "Benefit ramp must stay level or increase each year",
  ),
  progressPercent: z.number().finite().min(0).max(100),
  discountRatePercent: z.number().finite().min(0).max(30),
}).strict();

export type PlanningAssumptions = z.infer<typeof planningAssumptionsSchema>;

export const DEFAULT_PLANNING_ASSUMPTIONS: PlanningAssumptions = {
  initialInvestment: 18_000_000,
  annualGrossBenefit: 20_000_000,
  annualOperatingCost: 2_000_000,
  benefitRamp: [0.35, 0.6, 0.8, 0.95, 1],
  progressPercent: 58,
  discountRatePercent: 8,
};

export interface PlanningScenario {
  currency: string;
  horizonYears: number;
  discountRatePercent: number;
  annualGrossBenefit: number;
  firstYearGrossBenefit: number;
  annualRunRateNetBenefit: number;
  totalBenefits: number;
  totalOperatingCost: number;
  totalCost: number;
  netBenefit: number;
  roiPercent: number;
  npv: number;
  paybackMonths: number | null;
  progressPercent: number;
  years: Array<{
    year: number;
    ramp: number;
    grossBenefit: number;
    operatingCost: number;
    netBenefit: number;
    cumulativeNetBenefit: number;
  }>;
}

export function calculatePlanningScenario(
  assumptions: PlanningAssumptions,
  currency = "USD",
): PlanningScenario {
  const years: PlanningScenario["years"] = [];
  let cumulativeNetBenefit = -assumptions.initialInvestment;
  let paybackMonths: number | null = null;
  const discountRate = assumptions.discountRatePercent / 100;

  assumptions.benefitRamp.forEach((ramp, index) => {
    const grossBenefit = assumptions.annualGrossBenefit * ramp;
    const netBenefit = grossBenefit - assumptions.annualOperatingCost;
    const previousCumulative = cumulativeNetBenefit;
    cumulativeNetBenefit += netBenefit;
    if (paybackMonths === null && previousCumulative < 0 && cumulativeNetBenefit >= 0 && netBenefit > 0) {
      paybackMonths = index * 12 + (-previousCumulative / netBenefit) * 12;
    }
    years.push({
      year: index + 1,
      ramp,
      grossBenefit,
      operatingCost: assumptions.annualOperatingCost,
      netBenefit,
      cumulativeNetBenefit,
    });
  });

  const totalBenefits = years.reduce((sum, year) => sum + year.grossBenefit, 0);
  const totalOperatingCost = assumptions.annualOperatingCost * PLANNING_HORIZON_YEARS;
  const totalCost = assumptions.initialInvestment + totalOperatingCost;
  const netBenefit = totalBenefits - totalCost;
  const npv = -assumptions.initialInvestment + years.reduce(
    (sum, year) => sum + year.netBenefit / (1 + discountRate) ** year.year,
    0,
  );

  return {
    currency,
    horizonYears: PLANNING_HORIZON_YEARS,
    discountRatePercent: assumptions.discountRatePercent,
    annualGrossBenefit: assumptions.annualGrossBenefit,
    firstYearGrossBenefit: years[0].grossBenefit,
    annualRunRateNetBenefit: assumptions.annualGrossBenefit - assumptions.annualOperatingCost,
    totalBenefits,
    totalOperatingCost,
    totalCost,
    netBenefit,
    roiPercent: netBenefit / totalCost * 100,
    npv,
    paybackMonths,
    progressPercent: assumptions.progressPercent,
    years,
  };
}
