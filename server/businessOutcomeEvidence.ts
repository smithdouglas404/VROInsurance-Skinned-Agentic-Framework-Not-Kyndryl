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
  reportingPeriod?: string | null;
  targetPeriod?: string | null;
  dueDate?: string | Date | null;
}

export interface GoalEvidenceOkr {
  id: string;
  objective?: string | null;
  configId?: string | null;
  dataSource?: string | null;
  dataSourceUrl?: string | null;
  reportingPeriod?: string | null;
  targetPeriod?: string | null;
  dueDate?: string | Date | null;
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

function isModeledPlanningControl(kr: GoalEvidenceKeyResult, okr: GoalEvidenceOkr): boolean {
  return /modeled planning controls, not .*reported results or approved targets/i
    .test(`${kr.dataSource || ""} ${okr.dataSource || ""}`);
}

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
const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const signed = (value: number, unit = ""): string =>
  `${value > 0 ? "+" : ""}${compact(round(value))}${unit}`;

function periodValue(
  record: { reportingPeriod?: string | null; targetPeriod?: string | null; dueDate?: string | Date | null },
  parent?: GoalEvidenceOkr,
): string | null {
  const value = record.reportingPeriod || record.targetPeriod || record.dueDate
    || parent?.reportingPeriod || parent?.targetPeriod || parent?.dueDate;
  if (!value) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
}

const recordedPeriod = (
  record: { reportingPeriod?: string | null; targetPeriod?: string | null; dueDate?: string | Date | null },
  parent?: GoalEvidenceOkr,
): string => periodValue(record, parent) || "Target period not recorded";

function goalVariance(
  baseline: number,
  current: number,
  target: number,
  direction: "higher" | "lower",
  unit?: string | null,
): { text: string; tone: "positive" | "negative" | "neutral" } {
  const multiplier = direction === "lower" ? -1 : 1;
  const targetVariance = (current - target) * multiplier;
  const baselineMovement = (current - baseline) * multiplier;
  const suffix = unit === "%" || /percent/i.test(unit || "") ? " pp" : unit ? ` ${unit}` : "";
  const disposition = (value: number) => value > 0 ? "favorable" : value < 0 ? "adverse" : "neutral";
  return {
    text: `${signed(targetVariance, suffix)} ${disposition(targetVariance)} vs target; ${signed(baselineMovement, suffix)} ${disposition(baselineMovement)} vs baseline`,
    tone: targetVariance > 0 ? "positive" : targetVariance < 0 ? "negative" : "neutral",
  };
}

function progressComparison(value: number | null) {
  if (value === null) {
    return {
      period: "Target period not recorded",
      baseline: "Not recorded",
      target: "Not recorded",
      current: "Not recorded",
      variance: "Unavailable — eligible progress evidence is missing",
      varianceTone: "neutral" as const,
      note: "No business before/after comparison is implied.",
    };
  }
  const gap = round(value - 100);
  return {
    period: "Target period not recorded",
    baseline: "0% progress scale",
    target: "100% progress scale",
    current: `${percent(value)} progress scale`,
    variance: `${signed(gap, " pp")} ${gap > 0 ? "favorable" : gap < 0 ? "adverse" : "neutral"} vs progress-scale target; ${signed(value, " pp")} ${value > 0 ? "favorable" : value < 0 ? "adverse" : "neutral"} vs progress-scale baseline`,
    varianceTone: gap > 0 ? "positive" as const : gap < 0 ? "negative" as const : "neutral" as const,
    note: "This is normalized goal progress, not a measured business before/after result.",
  };
}

function keyResultComparison(kr: GoalEvidenceKeyResult, okr: GoalEvidenceOkr) {
  const baseline = numberFrom(kr.baselineValue);
  const current = numberFrom(kr.currentValue);
  const target = numberFrom(kr.targetValue);
  if (isModeledPlanningControl(kr, okr)) {
    return {
      period: recordedPeriod(kr, okr),
      baseline: baseline === null ? "Not recorded" : `${display(baseline, kr.unit)} (modeled planning control)`,
      target: target === null ? "Not recorded" : `${display(target, kr.unit)} (proposed; approval not recorded)`,
      current: "Not reported",
      variance: "Unavailable — modeled controls are not reported results or approved targets",
      varianceTone: "neutral" as const,
      note: "Stored values are planning controls; they do not establish current performance or target approval.",
    };
  }
  const complete = baseline !== null && current !== null && target !== null;
  const direction = kr.improvementDirection === "lower" ? "lower" : "higher";
  const variance = complete
    ? goalVariance(baseline, current, target, direction, kr.unit)
    : { text: "Unavailable — baseline, current, and target are not all recorded", tone: "neutral" as const };
  return {
    period: recordedPeriod(kr, okr),
    baseline: display(baseline, kr.unit),
    target: display(target, kr.unit),
    current: display(current, kr.unit),
    variance: variance.text,
    varianceTone: variance.tone,
    note: complete
      ? `${direction === "lower" ? "Lower" : "Higher"} values are favorable; normalized progress is signed and not clamped.`
      : "Missing raw inputs remain missing; recorded progress, when present, is only a progress-scale value.",
  };
}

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

  if (isModeledPlanningControl(kr, okr)) {
    return {
      percent: null,
      source,
      calculation: {
        formula: "Not scored: modeled planning controls are not reported progress or approved targets",
        inputs: [
          { label: "Modeled planning baseline", value: display(baseline, kr.unit) },
          { label: "Stored current value (planning placeholder, not an actual)", value: display(current, kr.unit) },
          { label: "Proposed target (approval not recorded)", value: display(target, kr.unit) },
        ],
      },
    };
  }

  if (baseline !== null && current !== null && target !== null) {
    const raw = baseline === target ? (current === target ? 100 : 0) : ((current - baseline) / (target - baseline)) * 100;
    const result = round(raw);
    return {
      percent: result,
      source,
      calculation: {
        formula: baseline === target
          ? "Baseline = target: 100% only when current = target; otherwise 0%"
          : "((current − baseline) ÷ (target − baseline)) × 100 (signed; not clamped)",
        substitution: baseline === target
          ? `${compact(baseline)} = ${compact(target)} and ${compact(current)} ${current === target ? "=" : "≠"} ${compact(target)} → ${percent(result)}`
          : `((${compact(current)} − ${compact(baseline)}) ÷ (${compact(target)} − ${compact(baseline)})) × 100 = ${percent(result)}`,
        inputs: [...normalizationInputs, { label: "Normalized result", value: percent(result) }],
      },
    };
  }

  const recordedProgress = numberFrom(kr.progress);
  if (recordedProgress !== null) {
    const result = round(recordedProgress);
    return {
      percent: result,
      source,
      calculation: {
        formula: "Recorded key-result progress (used because normalization inputs are incomplete)",
        substitution: `Recorded progress ${compact(recordedProgress)}% = ${percent(result)} (not clamped)`,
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
    const hasModeledControls = (okr.keyResults || []).some((kr) => isModeledPlanningControl(kr, okr));
    const children: BusinessOutcomeRow[] = (okr.keyResults || []).map((kr) => {
      const result = keyResultResult(kr, okr);
      return {
        id: kr.id,
        title: kr.metricName || kr.description || "Key result",
        value: result.percent === null
          ? isModeledPlanningControl(kr, okr) ? "Planning only — progress not reported" : "Excluded — missing evidence"
          : percent(result.percent),
        valueTone: result.percent === null ? "neutral" : result.percent >= 100 ? "positive" : "negative",
        target: result.percent === null ? undefined : "100%",
        comparison: keyResultComparison(kr, okr),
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
      formula: hasModeledControls
        ? "Not scored: objective contains modeled planning controls, not reported progress"
        : "Excluded: objective has no eligible key-result evidence",
      inputs: [
        { label: "Eligible key results", value: "0" },
        ...(hasModeledControls ? [{ label: "Modeled planning controls", value: "Excluded from progress score" }] : []),
      ],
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
        value: objectivePercent === null
          ? hasModeledControls ? "Planning only — progress not reported" : "Excluded — no eligible key results"
          : percent(objectivePercent),
        valueTone: objectivePercent === null ? "neutral" as const : objectivePercent >= 100 ? "positive" as const : "negative" as const,
        target: objectivePercent === null ? undefined : "100%",
        comparison: {
          ...progressComparison(objectivePercent),
          period: recordedPeriod(okr),
          ...(objectivePercent === null && hasModeledControls ? {
            variance: "Unavailable — this draft objective has modeled controls, not reported progress",
            note: "Modeled baselines and targets are planning controls; current performance and target approval are not recorded.",
          } : {}),
        },
        href: `/dashboard/okr?configId=${encodeURIComponent(configId)}&okr=${encodeURIComponent(okr.id)}`,
        calculation,
        children,
        source,
      },
      hasModeledControls,
    };
  });
  const eligibleObjectives = objectiveResults.flatMap(({ percent: value }) => value === null ? [] : [value]);
  const modeledObjectiveCount = objectiveResults.filter(({ hasModeledControls }) => hasModeledControls).length;
  const missingEvidenceObjectiveCount = objectiveResults.filter(({ percent: value, hasModeledControls }) =>
    value === null && !hasModeledControls).length;
  const aggregate = eligibleObjectives.length ? round(mean(eligibleObjectives)) : null;
  const aggregatePeriods = [...new Set(scopedOkrs.flatMap((okr) => {
    const value = periodValue(okr);
    return value ? [value] : [];
  }))];
  const calculation: BusinessOutcomeCalculation = aggregate === null ? {
    formula: "Equal mean of eligible objective percentages",
    substitution: modeledObjectiveCount
      ? "No reported objective progress; modeled planning controls are excluded"
      : "No eligible objectives",
    inputs: [
      { label: "Eligible objectives", value: "0" },
      ...(modeledObjectiveCount ? [{ label: "Draft planning objectives", value: String(modeledObjectiveCount) }] : []),
    ],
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
    valueLabel: aggregate === null ? "reported progress unavailable" : "evidence-based objective progress scale",
    breakdown: [
      { label: "Objectives included", value: String(eligibleObjectives.length), tone: "neutral" },
      { label: "Objectives excluded", value: String(objectiveResults.length - eligibleObjectives.length), tone: "neutral" },
      ...(modeledObjectiveCount ? [{
        label: "Draft planning objectives",
        value: String(modeledObjectiveCount),
        tone: "neutral" as const,
      }] : []),
      ...(missingEvidenceObjectiveCount ? [{
        label: "Objectives missing evidence",
        value: String(missingEvidenceObjectiveCount),
        tone: "neutral" as const,
      }] : []),
    ],
    detail: aggregate === null && modeledObjectiveCount
      ? `No reported progress is available. ${modeledObjectiveCount} draft planning objective${modeledObjectiveCount === 1 ? "" : "s"} contain modeled controls, not reported results or approved targets.`
      : `Each objective equally weights its eligible key results; the headline equally weights eligible objectives.${modeledObjectiveCount ? ` ${modeledObjectiveCount} objective${modeledObjectiveCount === 1 ? "" : "s"} also contain modeled controls excluded from the reported-progress score.` : ""}`,
    actionLabel: "View goal evidence",
    rows: objectiveResults.map(({ row }) => row),
    calculation,
    comparison: {
      ...progressComparison(aggregate),
      period: aggregatePeriods.length && scopedOkrs.every((okr) => periodValue(okr) !== null)
        ? aggregatePeriods.join(", ")
        : "Target period not recorded for all objectives",
      ...(aggregate === null && modeledObjectiveCount ? {
        variance: "Unavailable — draft planning controls do not establish reported progress",
        note: "Current performance and approval of proposed targets have not been recorded.",
      } : {}),
    },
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
        formula: "Modeled annual customer-service driver volume × Year 1 ramp",
        substitution: `${compact(driver.volume)} ${driver.volumeUnit} × ${compact(ramp * 100)}% = ${compact(yearOne)} projected Year 1 service interactions`,
        inputs: [
          { label: "Modeled full run-rate annual volume", value: `${compact(driver.volume)} ${driver.volumeUnit}` },
          { label: "Year 1 ramp", value: `${compact(ramp * 100)}%` },
          { label: "Projected Year 1 volume", value: `${compact(yearOne)} service interactions` },
        ],
      };
      return {
        annualVolume: driver.volume,
        yearOne,
        row: {
          id: `${project.id}-customer-driver-${index}`,
          title: driver.label,
           value: `${compact(yearOne)} projected Year 1 service interactions`,
           valueTone: "neutral",
           comparison: {
             period: "Year 1; calendar target period not recorded",
             baseline: `${compact(driver.volume)} modeled annual interactions (full-run-rate reference)`,
             target: `${compact(yearOne)} planned Year 1 interactions`,
             current: "Not recorded",
             variance: "Unavailable — no actual Year 1 interactions are recorded",
             varianceTone: "neutral",
             note: "The baseline is a modeled full-run-rate reference, not a measured before value.",
           },
          calculation,
          source: { label: "Pacific Life project return model" },
          href: `/project/${encodeURIComponent(project.id)}`,
        } satisfies BusinessOutcomeRow,
      };
    });
    const children = driverRows.map(({ row }) => row);
    const yearOneTotal = round(driverRows.reduce((sum, driver) => sum + driver.yearOne, 0));
     const fullRunRateTotal = round(driverRows.reduce((sum, driver) => sum + driver.annualVolume, 0));
    projectTotals.push(yearOneTotal);
    rows.push({
      id: project.id,
      title: project.name || project.id.slice(`${configId}-`.length),
       value: `${compact(yearOneTotal)} projected Year 1 service interactions`,
       valueTone: "neutral",
       comparison: {
         period: "Year 1; calendar target period not recorded",
         baseline: `${compact(fullRunRateTotal)} modeled annual interactions (full-run-rate reference)`,
         target: `${compact(yearOneTotal)} planned Year 1 interactions`,
         current: "Not recorded",
         variance: "Unavailable — no actual Year 1 interactions are recorded",
         varianceTone: "neutral",
         note: "The baseline is a modeled full-run-rate reference, not a measured before value.",
       },
      href: `/project/${encodeURIComponent(project.id)}`,
      source: { label: "Pacific Life project return model" },
      children,
      calculation: {
         formula: "Sum of compatible projected Year 1 customer-service driver volumes",
         substitution: `${driverRows.map((driver) => compact(driver.yearOne)).join(" + ")} = ${compact(yearOneTotal)} projected Year 1 service interactions`,
        inputs: [
          ...children.map((child) => ({ label: child.title, value: child.value })),
           { label: "Projected project Year 1 total", value: `${compact(yearOneTotal)} service interactions` },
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
     valueLabel: "projected Year 1 service interactions",
    breakdown: [
      { label: "Customer-service projects", value: String(rows.length), tone: "neutral" },
       { label: "Modeled full run-rate annual volume", value: compact(fullRunRate), tone: "neutral" },
    ],
     detail: "Projected Year 1 customer-reaching service contacts and requests from explicit project return-model volumes and ramps; actual interactions are not recorded.",
    actionLabel: "View customer drivers",
    rows,
    calculation: {
       formula: "Sum of compatible projected project Year 1 service-interaction volumes",
       substitution: `${projectTotals.map(compact).join(" + ")} = ${compact(headline)} projected Year 1 service interactions`,
      inputs: [
        ...rows.map((row) => ({ label: row.title, value: row.value })),
         { label: "Projected Year 1 total", value: `${compact(headline)} service interactions` },
      ],
    },
     comparison: {
       period: "Year 1; calendar target period not recorded",
       baseline: `${compact(fullRunRate)} modeled annual interactions (full-run-rate reference)`,
       target: `${compact(headline)} planned Year 1 interactions`,
       current: "Not recorded",
       variance: "Unavailable — no actual Year 1 interactions are recorded",
       varianceTone: "neutral",
       note: "The baseline is a modeled full-run-rate reference, not a measured before value; totals are preserved from the return model.",
     },
  };
}