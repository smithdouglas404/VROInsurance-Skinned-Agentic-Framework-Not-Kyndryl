import type {
  BusinessOutcomeCalculation,
  BusinessOutcomeCard,
  BusinessOutcomeRow,
} from "../shared/businessOutcomes";
import {
  getPacificLifeReturnModel,
  PACIFIC_RETURN_CONFIG_ID,
  type PacificLifeReturnModel,
} from "../shared/pacificLifeProjectReturns";

export interface FinancialOutcomeProject {
  id: string;
  configId: string | null;
  name?: string | null;
  budgetTotal?: unknown;
}

type EligibleProject = {
  project: FinancialOutcomeProject;
  model: PacificLifeReturnModel;
  href: string;
  annualBenefitUsd: number;
  yearBenefitsUsd: number[];
  totalBenefitsUsd: number;
  initialInvestmentUsd: number;
  annualOperatingCostUsd: number;
  totalCostUsd: number;
};

const usd = (value: number): string => {
  const absolute = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return value < 0 ? `-$${absolute}` : `$${absolute}`;
};

const number = (value: number): string => value.toLocaleString("en-US", {
  maximumFractionDigits: 6,
});

const percent = (value: number): string => {
  if (!Number.isFinite(value)) return "Not calculable";
  const formatted = value.toFixed(2).replace(/\.?0+$/, "");
  return `${formatted}%`;
};

const calculation = (
  formula: string,
  substitution: string,
  inputs: BusinessOutcomeCalculation["inputs"],
): BusinessOutcomeCalculation => ({ formula, substitution, inputs });

const projectTitle = (project: FinancialOutcomeProject): string =>
  project.name?.trim() || project.id.slice(`${PACIFIC_RETURN_CONFIG_ID}-`.length);

function eligibleProjects(
  projects: FinancialOutcomeProject[],
  configId: string,
): EligibleProject[] {
  if (configId !== PACIFIC_RETURN_CONFIG_ID) return [];

  return projects.flatMap((project) => {
    // Both ownership fields must agree. The model's ID-prefix check then verifies
    // that this is one of the explicitly modelled Pacific Life project IDs.
    if (project.configId !== configId) return [];
    const model = getPacificLifeReturnModel(project);
    if (!model) return [];

    const annualBenefitUsd = model.benefitDrivers
      .reduce((sum, driver) => sum + driver.annualBenefitMillions * 1_000_000, 0);
    const yearBenefitsUsd = model.ramp.map((ramp) => annualBenefitUsd * ramp);
    const initialInvestmentUsd = model.initialInvestmentMillions * 1_000_000;
    const annualOperatingCostUsd = model.annualOperatingCostMillions * 1_000_000;

    return [{
      project,
      model,
      href: `/project/${encodeURIComponent(project.id)}`,
      annualBenefitUsd,
      yearBenefitsUsd,
      totalBenefitsUsd: yearBenefitsUsd.reduce((sum, benefit) => sum + benefit, 0),
      initialInvestmentUsd,
      annualOperatingCostUsd,
      totalCostUsd: initialInvestmentUsd + annualOperatingCostUsd * model.horizonYears,
    }];
  });
}

function benefitDriverRows(item: EligibleProject): BusinessOutcomeRow[] {
  return item.model.benefitDrivers.map((driver, index) => {
    const annualBenefitUsd = driver.annualBenefitMillions * 1_000_000;
    const volume = `${number(driver.volume)}${driver.volumeUnit ? ` ${driver.volumeUnit}` : ""}`;
    const unitValue = `${usd(driver.unitValueDollars)}${driver.unitValueLabel ? ` ${driver.unitValueLabel}` : ""}`;
    return {
      id: `${item.project.id}-benefit-driver-${index + 1}`,
      title: driver.label,
      value: usd(annualBenefitUsd),
      calculation: calculation(
        "Volume × unit value = annual full-run-rate benefit",
        `${number(driver.volume)} × ${usd(driver.unitValueDollars)} = ${usd(annualBenefitUsd)}`,
        [
          { label: "Annual volume", value: volume },
          { label: "Unit value", value: unitValue },
          { label: "Annual benefit", value: usd(annualBenefitUsd) },
        ],
      ),
      source: { label: "Project return assumptions", href: item.href },
    };
  });
}

function benefitsCard(items: EligibleProject[]): BusinessOutcomeCard {
  const annualBenefitUsd = items.reduce((sum, item) => sum + item.annualBenefitUsd, 0);
  const firstYearBenefitUsd = items.reduce((sum, item) => sum + item.yearBenefitsUsd[0], 0);
  const capturePercent = annualBenefitUsd === 0
    ? Number.NaN
    : firstYearBenefitUsd / annualBenefitUsd * 100;
  const rows: BusinessOutcomeRow[] = items.map((item) => {
    const firstYearBenefit = item.yearBenefitsUsd[0];
    const firstYearRamp = item.model.ramp[0];
    return {
      id: item.project.id,
      title: projectTitle(item.project),
      value: usd(firstYearBenefit),
      href: item.href,
      calculation: calculation(
        "Annual full-run-rate benefit × first-year ramp = first-year gross benefit",
        `${usd(item.annualBenefitUsd)} × ${percent(firstYearRamp * 100)} = ${usd(firstYearBenefit)}`,
        [
          { label: "Annual full-run-rate benefit", value: usd(item.annualBenefitUsd) },
          { label: "First-year ramp", value: percent(firstYearRamp * 100) },
          { label: "First-year gross benefit", value: usd(firstYearBenefit) },
        ],
      ),
      children: benefitDriverRows(item),
      source: { label: "Project return assumptions", href: item.href },
    };
  });

  return {
    id: "business-benefits",
    title: "Benefits Realization",
    value: percent(capturePercent),
    valueLabel: "first-year benefit capture",
    breakdown: [
      { label: "First-year gross benefit", value: usd(firstYearBenefitUsd), tone: "neutral" },
      { label: "Annual full-run-rate benefit", value: usd(annualBenefitUsd), tone: "neutral" },
    ],
    detail: "First-year benefit capture based on each project's benefit drivers and ramp assumptions.",
    actionLabel: "View benefit details",
    rows,
    calculation: calculation(
      "Total first-year gross benefit ÷ total annual full-run-rate benefit × 100",
      annualBenefitUsd === 0
        ? `${usd(firstYearBenefitUsd)} ÷ ${usd(annualBenefitUsd)} × 100 = Not calculable`
        : `${usd(firstYearBenefitUsd)} ÷ ${usd(annualBenefitUsd)} × 100 = ${percent(capturePercent)}`,
      [
        { label: "Total first-year gross benefit", value: usd(firstYearBenefitUsd) },
        { label: "Total annual full-run-rate benefit", value: usd(annualBenefitUsd) },
      ],
    ),
  };
}

function cashFlowRows(item: EligibleProject): BusinessOutcomeRow[] {
  const initial: BusinessOutcomeRow = {
    id: `${item.project.id}-initial-investment`,
    title: "Initial investment",
    value: usd(-item.initialInvestmentUsd),
    calculation: calculation(
      "0 − initial investment = initial cash flow",
      `${usd(0)} − ${usd(item.initialInvestmentUsd)} = ${usd(-item.initialInvestmentUsd)}`,
      [
        { label: "Initial investment", value: usd(item.initialInvestmentUsd) },
        { label: "Initial cash flow", value: usd(-item.initialInvestmentUsd) },
      ],
    ),
    source: { label: "Project return assumptions", href: item.href },
  };
  const years = item.yearBenefitsUsd.map((benefit, index): BusinessOutcomeRow => {
    const netCashFlow = benefit - item.annualOperatingCostUsd;
    const ramp = item.model.ramp[index];
    return {
      id: `${item.project.id}-year-${index + 1}`,
      title: `Year ${index + 1} cash flow`,
      value: usd(netCashFlow),
      calculation: calculation(
        "Annual full-run-rate benefit × year ramp − annual operating cost = net cash flow",
        `${usd(item.annualBenefitUsd)} × ${percent(ramp * 100)} − ${usd(item.annualOperatingCostUsd)} = ${usd(netCashFlow)}`,
        [
          { label: "Annual full-run-rate benefit", value: usd(item.annualBenefitUsd) },
          { label: `Year ${index + 1} ramp`, value: percent(ramp * 100) },
          { label: `Year ${index + 1} gross benefit`, value: usd(benefit) },
          { label: "Annual operating cost", value: usd(item.annualOperatingCostUsd) },
          { label: "Net cash flow", value: usd(netCashFlow) },
        ],
      ),
      source: { label: "Project return assumptions", href: item.href },
    };
  });
  return [initial, ...years];
}

function investmentReturnCard(items: EligibleProject[]): BusinessOutcomeCard {
  const totalBenefitsUsd = items.reduce((sum, item) => sum + item.totalBenefitsUsd, 0);
  const totalCostUsd = items.reduce((sum, item) => sum + item.totalCostUsd, 0);
  const totalInitialInvestmentUsd = items.reduce((sum, item) => sum + item.initialInvestmentUsd, 0);
  const totalAnnualOperatingCostUsd = items.reduce((sum, item) => sum + item.annualOperatingCostUsd, 0);
  const roiPercent = totalCostUsd === 0
    ? Number.NaN
    : (totalBenefitsUsd - totalCostUsd) / totalCostUsd * 100;
  const horizonYears = items[0].model.horizonYears;

  const rows: BusinessOutcomeRow[] = items.map((item) => ({
    id: item.project.id,
    title: projectTitle(item.project),
    value: percent(item.model.roiPercent),
    href: item.href,
    calculation: calculation(
      "(Total gross benefits − total cost) ÷ total cost × 100",
      `${usd(item.totalBenefitsUsd)} − ${usd(item.totalCostUsd)} = ${usd(item.totalBenefitsUsd - item.totalCostUsd)}; ${usd(item.totalBenefitsUsd - item.totalCostUsd)} ÷ ${usd(item.totalCostUsd)} × 100 = ${percent(item.model.roiPercent)}`,
      [
        { label: `${horizonYears}-year gross benefits`, value: usd(item.totalBenefitsUsd) },
        { label: "Initial investment", value: usd(item.initialInvestmentUsd) },
        { label: `${horizonYears}-year operating cost`, value: usd(item.annualOperatingCostUsd * horizonYears) },
        { label: `${horizonYears}-year total cost`, value: usd(item.totalCostUsd) },
      ],
    ),
    children: cashFlowRows(item),
    source: { label: "Project return assumptions", href: item.href },
  }));

  return {
    id: "business-return",
    title: "Investment Return",
    value: percent(roiPercent),
    valueLabel: `${horizonYears}-year portfolio ROI`,
    breakdown: [
      { label: `${horizonYears}-year gross benefits`, value: usd(totalBenefitsUsd), tone: "neutral" },
      { label: `${horizonYears}-year total cost`, value: usd(totalCostUsd), tone: "neutral" },
    ],
    detail: "Portfolio return from project benefits, initial budgets, annual operating costs, and five-year ramps.",
    actionLabel: "View return details",
    rows,
    calculation: calculation(
      `(Total gross benefits − (total initial investment + ${horizonYears} × total annual operating cost)) ÷ (total initial investment + ${horizonYears} × total annual operating cost) × 100`,
      totalCostUsd === 0
        ? `(${usd(totalBenefitsUsd)} − (${usd(totalInitialInvestmentUsd)} + ${horizonYears} × ${usd(totalAnnualOperatingCostUsd)})) ÷ (${usd(totalInitialInvestmentUsd)} + ${horizonYears} × ${usd(totalAnnualOperatingCostUsd)}) × 100 = Not calculable`
        : `(${usd(totalBenefitsUsd)} − (${usd(totalInitialInvestmentUsd)} + ${horizonYears} × ${usd(totalAnnualOperatingCostUsd)})) ÷ (${usd(totalInitialInvestmentUsd)} + ${horizonYears} × ${usd(totalAnnualOperatingCostUsd)}) × 100 = ${percent(roiPercent)}`,
      [
        { label: `Total gross benefits over ${horizonYears} years`, value: usd(totalBenefitsUsd) },
        { label: "Total initial investment", value: usd(totalInitialInvestmentUsd) },
        { label: "Total annual operating cost", value: usd(totalAnnualOperatingCostUsd) },
        { label: `Total operating cost over ${horizonYears} years`, value: usd(totalAnnualOperatingCostUsd * horizonYears) },
        { label: "Total cost", value: usd(totalCostUsd) },
      ],
    ),
  };
}

/**
 * Builds baseline finance cards from tenant-owned projects only. It performs no
 * reads or writes and intentionally does not apply users' saved return scenarios.
 */
export function getFinancialOutcomeCards(
  projects: FinancialOutcomeProject[],
  configId: string,
): BusinessOutcomeCard[] | null {
  const eligible = eligibleProjects(projects, configId);
  if (!eligible.length) return null;
  return [benefitsCard(eligible), investmentReturnCard(eligible)];
}