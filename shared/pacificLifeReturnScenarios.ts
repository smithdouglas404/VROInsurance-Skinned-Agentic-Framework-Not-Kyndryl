import { formatCompactCurrency } from "./compactCurrency";

import {
  PACIFIC_RETURN_CONFIG_ID,
  calculatePacificReturnModel,
  pacificReturnCases,
  type PacificLifeReturnModel,
  type PacificReturnCase,
} from "./pacificLifeProjectReturns";

export interface PacificReturnAssumptions {
  initialInvestmentMillions: number;
  annualOperatingCostMillions: number;
  ramp: number[];
  benefitDrivers: Array<{ volume: number; unitValueDollars: number }>;
}

export const PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS = {
  horizonYears: 5,
  // USD millions: $1 minimum through $1tn maximum.
  initialInvestmentMillions: { min: 0.000001, minExclusive: 0.000001, max: 1_000_000 },
  annualOperatingCostMillions: { min: 0, max: 1_000_000 },
  ramp: { min: 0, max: 1 },
  volume: { min: 0, max: 1_000_000_000_000 },
  unitValueDollars: { min: 0, max: 1_000_000_000 },
  // USD millions ($1tn/year), summed across all benefit drivers.
  totalAnnualBenefitMillions: { min: 0, max: 1_000_000 },
} as const;

type Project = { id: string; budgetTotal?: unknown };

function definitionFor(project: Project): PacificReturnCase | null {
  if (typeof project?.id !== "string") return null;
  const prefix = `${PACIFIC_RETURN_CONFIG_ID}-`;
  if (!project.id.startsWith(prefix)) return null;
  return pacificReturnCases[project.id.slice(prefix.length)] ?? null;
}

export function getPacificReturnAssumptions(project: Project): PacificReturnAssumptions | null {
  const definition = definitionFor(project);
  const investment = Number(project?.budgetTotal);
  const range = PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS.initialInvestmentMillions;
  if (!definition || !Number.isFinite(investment) || investment < range.min || investment > range.max) return null;
  return {
    initialInvestmentMillions: investment,
    annualOperatingCostMillions: definition.annualOperatingCostMillions,
    ramp: [...definition.ramp],
    benefitDrivers: definition.benefitDrivers.map(({ volume, unitValueDollars }) => ({ volume, unitValueDollars })),
  };
}

function requireRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be an object`);
  return value as Record<string, unknown>;
}

function requireNumber(value: unknown, label: string, min: number, max: number, exclusiveMin = false): number {
  if (typeof value !== "number" || !Number.isFinite(value) || (exclusiveMin ? value <= min : value < min) || value > max) {
    throw new Error(`${label} must be a finite number ${exclusiveMin ? `greater than ${min}` : `at least ${min}`} and no more than ${max}`);
  }
  return value;
}

export function validatePacificReturnAssumptions(project: Project, input: unknown): PacificReturnAssumptions {
  const definition = definitionFor(project);
  if (!definition) throw new Error("Project does not have a Pacific Life return case");
  const record = requireRecord(input, "Assumptions");
  const constraints = PACIFIC_RETURN_ASSUMPTION_CONSTRAINTS;
  const initialInvestmentMillions = requireNumber(record.initialInvestmentMillions, "Initial investment", constraints.initialInvestmentMillions.min, constraints.initialInvestmentMillions.max);
  const annualOperatingCostMillions = requireNumber(record.annualOperatingCostMillions, "Annual operating cost", constraints.annualOperatingCostMillions.min, constraints.annualOperatingCostMillions.max);
  if (!Array.isArray(record.ramp) || record.ramp.length !== constraints.horizonYears) {
    throw new Error(`Ramp must contain exactly ${constraints.horizonYears} annual values`);
  }
  const ramp = record.ramp.map((value, index) => requireNumber(value, `Ramp year ${index + 1}`, constraints.ramp.min, constraints.ramp.max));
  if (ramp.some((value, index) => index > 0 && value < ramp[index - 1])) throw new Error("Ramp must be monotonic and nondecreasing");
  if (!Array.isArray(record.benefitDrivers) || record.benefitDrivers.length !== definition.benefitDrivers.length) {
    throw new Error(`Benefit drivers must contain exactly ${definition.benefitDrivers.length} values`);
  }
  const benefitDrivers = record.benefitDrivers.map((value, index) => {
    const item = requireRecord(value, `Benefit driver ${index + 1}`);
    return {
      volume: requireNumber(item.volume, `Benefit driver ${index + 1} volume`, constraints.volume.min, constraints.volume.max),
      unitValueDollars: requireNumber(item.unitValueDollars, `Benefit driver ${index + 1} unit value`, constraints.unitValueDollars.min, constraints.unitValueDollars.max),
    };
  });
  const totalAnnualBenefitMillions = benefitDrivers.reduce(
    (sum, driver) => sum + driver.volume * driver.unitValueDollars / 1e6,
    0,
  );
  if (
    !Number.isFinite(totalAnnualBenefitMillions) ||
    totalAnnualBenefitMillions > constraints.totalAnnualBenefitMillions.max
  ) {
    throw new Error(
      `Total annual benefits must be no more than ${constraints.totalAnnualBenefitMillions.max} USD millions`,
    );
  }
  return { initialInvestmentMillions, annualOperatingCostMillions, ramp, benefitDrivers };
}

const formatNumber = (value: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
const formatDollars = (value: number) =>
  formatCompactCurrency(value, "USD", "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function calculatePacificReturnScenario(project: Project, input: unknown): PacificLifeReturnModel {
  const definition = definitionFor(project);
  if (!definition) throw new Error("Project does not have a Pacific Life return case");
  const assumptions = validatePacificReturnAssumptions(project, input);
  const scenarioDefinition: PacificReturnCase = {
    ...definition,
    annualOperatingCostMillions: assumptions.annualOperatingCostMillions,
    ramp: [...assumptions.ramp],
    benefitDrivers: definition.benefitDrivers.map((baseline, index) => {
      const edited = assumptions.benefitDrivers[index];
      return {
        ...baseline,
        ...edited,
        annualBenefitMillions: edited.volume * edited.unitValueDollars / 1e6,
        assumption: `${formatNumber(edited.volume)} ${baseline.volumeUnit ?? "annual units"} × ${formatDollars(edited.unitValueDollars)} ${baseline.unitValueLabel ?? "per unit"}; edited illustrative scenario assumption.`,
      };
    }),
  };
  return calculatePacificReturnModel(scenarioDefinition, assumptions.initialInvestmentMillions);
}

export interface PacificLifeReturnScenario {
  id: string;
  name: string;
  version: number;
  createdAt: string;
  assumptions: PacificReturnAssumptions;
  baselineAssumptions: PacificReturnAssumptions;
  model: PacificLifeReturnModel;
  baselineModel: PacificLifeReturnModel;
}

export interface PacificLifeReturnScenarioList {
  canSave: boolean;
  scenarios: PacificLifeReturnScenario[];
}