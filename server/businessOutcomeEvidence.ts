import type {
  BusinessOutcomeCalculation,
  BusinessOutcomeCard,
  BusinessOutcomeRow,
} from "../shared/businessOutcomes";
import {
  PACIFIC_RETURN_CONFIG_ID,
  getPacificLifeReturnModel,
} from "../shared/pacificLifeProjectReturns";

export interface GoalEvidenceKeyResult {
  id: string;
  description?: string | null;
  metricName?: string | null;
  currentValue?: string | number | null;
  baselineValue?: string | number | null;
  targetValue?: string | number | null;
  progress?: string | number | null;
  unit?: string | null;
  improvementDirection?: "higher" | "lower" | null;
  dataSource?: string | null;
  dataSourceUrl?: string | null;
}

export interface GoalEvidenceOkr {
  id: string;
  objective?: string | null;
  configId?: string | null;
  dataSource?: string | null;
  dataSourceUrl?: string | null;
  keyResults?: GoalEvidenceKeyResult[] | null;
}

export interface CustomerDriverProject {
  id: string;
  name?: string | null;
  budgetTotal?: unknown;
  configId?: string | null;
}

type EvidenceSource = { label: string; href?: string };
type Result = {
  percent: number | null;
  calculation: BusinessOutcomeCalculation;
  source: EvidenceSource;
};

const numberFrom = (value: unknown): number | null => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim().replace(/,/g, "").replace(/\s*(?:%|percent(?:age)?)\s*$/i, "");
  if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
};

const round = (value: number): number => Math.round(value * 10) / 10;
const compact = (value: number): string =>
  Number.isInteger(value) ? value.toLocaleString("en-US") : value.toLocaleString("en-US", { maximumFractionDigits: 1 });
const percent = (value: number): string => `${compact(round(value))}%`;
const display = (value: number | null, unit?: string | null): string => {
  if (value === null) return "Not recorded";
  if (!unit) return compact(value);
  return unit === "%" || /percent/i.test(unit) ? `${compact(value)}%` : `${compact(value)} ${unit}`;
};
const clamp = (value: number): number => Math.max(0, Math.min(100, value));
const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

function evidenceSource(
  record: { dataSource?: string | null; dataSourceUrl?: string | null },
  parent?: GoalEvidenceOkr,
): EvidenceSource {
  const label = record.dataSource || parent?.dataSource || (parent ? "Saved key result record" : "Saved objective record");
  const href = record.dataSourceUrl || parent?.dataSourceUrl;
  return href ? { label, href } : { label };
}

function keyResultResult(kr: GoalEvidenceKeyResult, okr: GoalEvidenceOkr): Result {
  const baseline = numberFrom(kr.baselineValue);
  const current = numberFrom(kr.currentValue);
  const target = numberFrom(kr.targetValue);
  const source = evidenceSource(kr, okr);
  const normalizationInputs = [
    { label: "Baseline", value: display(baseline, kr.unit) },
    { label: "Current", value: display(current, kr.unit) },
    { label: "Target", value: display(target, kr.unit) },
  ];

  if (baseline !== null && current !== null && target !== null) {
    const raw = baseline === target ? (current === target ? 100 : 0) : ((current - baseline) / (target - baseline)) * 100;
    const result = round(clamp(raw));
    return {
      percent: result,
      source,
      calculation: {
        formula: baseline === target
          ? "Baseline = target: 100% only when current = target; otherwise 0%"
          : "Clamp(((current − baseline) ÷ (target − baseline)) × 100, 0%, 100%)",
        substitution: baseline === target
          ? `${compact(baseline)} = ${compact(target)} and ${compact(current)} ${current === target ? "=" : "≠"} ${compact(target)} → ${percent(result)}`
          : `Clamp(((${compact(current)} − ${compact(baseline)}) ÷ (${compact(target)} − ${compact(baseline)})) × 100, 0%, 100%) = ${percent(result)}`,
        inputs: [...normalizationInputs, { label: "Normalized result", value: percent(result) }],
      },
    };
  }

  const recordedProgress = numberFrom(kr.progress);
  if (recordedProgress !== null) {
    const result = round(clamp(recordedProgress));
    return {
      percent: result,
      source,
      calculation: {
        formula: "Recorded key-result progress (used because normalization inputs are incomplete)",
        substitution: `Recorded progress ${compact(recordedProgress)}% → ${percent(result)}`,
        inputs: [
          ...normalizationInputs,
          { label: "Recorded progress", value: `${compact(recordedProgress)}%` },
          { label: "Result", value: percent(result) },
        ],
      },
    };
  }

  return {
    percent: null,
    source,
    calculation: {
      formula: "Excluded: neither complete baseline/current/target evidence nor recorded progress is available",
      inputs: normalizationInputs,
    },
  };
}

export function getGoalEvidenceCard(
  okrs: GoalEvidenceOkr[],
  configId: string,
): BusinessOutcomeCard {
  const scopedOkrs = okrs.filter((okr) => okr.configId == null || okr.configId === configId);
  const objectiveResults = scopedOkrs.map((okr) => {
    const children: BusinessOutcomeRow[] = (okr.keyResults || []).map((kr) => {
      const result = keyResultResult(kr, okr);
      return {
        id: kr.id,
        title: kr.metricName || kr.description || "Key result",
        value: result.percent === null ? "Excluded — missing evidence" : percent(result.percent),
        target: result.percent === null ? undefined : "100%",
        status: result.percent === null ? "not-set" : result.percent >= 70 ? "on-track" : "at-risk",
        calculation: result.calculation,
        source: result.source,
        href: `/dashboard/okr?configId=${encodeURIComponent(configId)}&okr=${encodeURIComponent(okr.id)}&keyResult=${encodeURIComponent(kr.id)}`,
      };
    });
    const eligible = children.flatMap((child) => {
      const value = numberFrom(child.value);
      return value === null ? [] : [value];
    });
    const objectivePercent = eligible.length ? round(mean(eligible)) : null;
    const calculation: BusinessOutcomeCalculation = objectivePercent === null ? {
      formula: "Excluded: objective has no eligible key-result evidence",
      inputs: [{ label: "Eligible key results", value: "0" }],
    } : {
      formula: "Equal mean of eligible key-result percentages",
      substitution: `(${eligible.map((value) => `${compact(value)}%`).join(" + ")}) ÷ ${eligible.length} = ${percent(objectivePercent)}`,
      inputs: [
        ...eligible.map((value, index) => ({ label: `Key result ${index + 1}`, value: `${compact(value)}%` })),
        { label: "Objective result", value: percent(objectivePercent) },
      ],
    };
    const source = evidenceSource(okr);
    return {
      percent: objectivePercent,
      row: {
        id: okr.id,
        title: okr.objective || "Strategic objective",
        value: objectivePercent === null ? "Excluded — no eligible key results" : percent(objectivePercent),
        target: objectivePercent === null ? undefined : "100%",
        status: objectivePercent === null ? "not-set" as const : objectivePercent >= 70 ? "on-track" as const : "at-risk" as const,
        href: `/dashboard/okr?configId=${encodeURIComponent(configId)}&okr=${encodeURIComponent(okr.id)}`,
        calculation,
        children,
        source,
      },
    };
  });
  const eligibleObjectives = objectiveResults.flatMap(({ percent: value }) => value === null ? [] : [value]);
  const aggregate = eligibleObjectives.length ? round(mean(eligibleObjectives)) : null;
  const calculation: BusinessOutcomeCalculation = aggregate === null ? {
    formula: "Equal mean of eligible objective percentages",
    substitution: "No eligible objectives",
    inputs: [{ label: "Eligible objectives", value: "0" }],
  } : {
    formula: "Equal mean of eligible objective percentages",
    substitution: `(${eligibleObjectives.map((value) => `${compact(value)}%`).join(" + ")}) ÷ ${eligibleObjectives.length} = ${percent(aggregate)}`,
    inputs: [
      ...eligibleObjectives.map((value, index) => ({ label: `Objective ${index + 1}`, value: `${compact(value)}%` })),
      { label: "Aggregate result", value: percent(aggregate) },
    ],
  };

  return {
    id: "business-goals",
    title: "Strategic Goal Progress",
    value: aggregate === null ? "Not recorded" : percent(aggregate),
    valueLabel: "evidence-based objective progress",
    breakdown: [
      { label: "Objectives included", value: String(eligibleObjectives.length), tone: "neutral" },
      { label: "Objectives excluded", value: String(objectiveResults.length - eligibleObjectives.length), tone: "neutral" },
    ],
    detail: "Each objective equally weights its eligible key results; the headline equally weights eligible objectives.",
    actionLabel: "View goal evidence",
    rows: objectiveResults.map(({ row }) => row),
    calculation,
  };
}

const CUSTOMER_DRIVER_LABELS = new Set([
  "Client servicing cost removed",
  "Outsourced contacts deflected",
]);

export function getCustomerDriverCard(
  projects: CustomerDriverProject[],
  configId: string,
): BusinessOutcomeCard | null {
  if (configId !== PACIFIC_RETURN_CONFIG_ID) return null;
  const scopedProjects = projects.filter((project) =>
    project.configId === configId && project.id.startsWith(`${configId}-`));
  const rows: BusinessOutcomeRow[] = [];
  const projectTotals: number[] = [];

  for (const project of scopedProjects) {
    const model = getPacificLifeReturnModel(project);
    if (!model) continue;
    const eligibleDrivers = model.benefitDrivers.filter((driver) =>
      CUSTOMER_DRIVER_LABELS.has(driver.label) &&
      !!driver.volumeUnit &&
      /(?:service requests?|resolved contacts?) (?:migrated|deflected|processed)/i.test(driver.volumeUnit));
    if (!eligibleDrivers.length) continue;
    const ramp = model.ramp[0];
    const driverRows = eligibleDrivers.map((driver, index) => {
      const yearOne = round(driver.volume * ramp);
      const calculation: BusinessOutcomeCalculation = {
        formula: "Annual customer-service driver volume × Year 1 ramp",
        substitution: `${compact(driver.volume)} ${driver.volumeUnit} × ${compact(ramp * 100)}% = ${compact(yearOne)} Year 1 service interactions`,
        inputs: [
          { label: "Full run-rate annual volume", value: `${compact(driver.volume)} ${driver.volumeUnit}` },
          { label: "Year 1 ramp", value: `${compact(ramp * 100)}%` },
          { label: "Year 1 volume", value: `${compact(yearOne)} service interactions` },
        ],
      };
      return {
        annualVolume: driver.volume,
        yearOne,
        row: {
          id: `${project.id}-customer-driver-${index}`,
          title: driver.label,
          value: `${compact(yearOne)} service interactions`,
          calculation,
          source: { label: "Pacific Life project return model" },
          href: `/project/${encodeURIComponent(project.id)}`,
        } satisfies BusinessOutcomeRow,
      };
    });
    const children = driverRows.map(({ row }) => row);
    const yearOneTotal = round(driverRows.reduce((sum, driver) => sum + driver.yearOne, 0));
    projectTotals.push(yearOneTotal);
    rows.push({
      id: project.id,
      title: project.name || project.id.slice(`${configId}-`.length),
      value: `${compact(yearOneTotal)} service interactions`,
      href: `/project/${encodeURIComponent(project.id)}`,
      source: { label: "Pacific Life project return model" },
      children,
      calculation: {
        formula: "Sum of compatible Year 1 customer-service driver volumes",
        substitution: `${children.map((child) => child.value.replace(" service interactions", "")).join(" + ")} = ${compact(yearOneTotal)} service interactions`,
        inputs: [
          ...children.map((child) => ({ label: child.title, value: child.value })),
          { label: "Project Year 1 total", value: `${compact(yearOneTotal)} service interactions` },
        ],
      },
    });
  }

  if (!rows.length) return null;
  const headline = round(projectTotals.reduce((sum, value) => sum + value, 0));
  const fullRunRate = scopedProjects.reduce((total, project) => {
    const model = getPacificLifeReturnModel(project);
    if (!model) return total;
    return total + model.benefitDrivers
      .filter((driver) =>
        CUSTOMER_DRIVER_LABELS.has(driver.label) &&
        !!driver.volumeUnit &&
        /(?:service requests?|resolved contacts?) (?:migrated|deflected|processed)/i.test(driver.volumeUnit))
      .reduce((sum, driver) => sum + driver.volume, 0);
  }, 0);
  return {
    id: "business-customer-impact",
    title: "Customer Impact",
    value: compact(headline),
    valueLabel: "annual Year 1 service interactions improved",
    breakdown: [
      { label: "Customer-service projects", value: String(rows.length), tone: "neutral" },
      { label: "Full run-rate annual volume", value: compact(fullRunRate), tone: "neutral" },
    ],
    detail: "Year 1 customer-reaching service contacts and requests from explicit project return-model volumes and ramps.",
    actionLabel: "View customer drivers",
    rows,
    calculation: {
      formula: "Sum of compatible project Year 1 service-interaction volumes",
      substitution: `${projectTotals.map(compact).join(" + ")} = ${compact(headline)} service interactions`,
      inputs: [
        ...rows.map((row) => ({ label: row.title, value: row.value })),
        { label: "Annual Year 1 total", value: `${compact(headline)} service interactions` },
      ],
    },
  };
}