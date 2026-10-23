import { formatCompactCurrency } from "../shared/compactCurrency";
import type {
  BusinessOutcomeCalculation,
  BusinessOutcomeCard,
  BusinessOutcomeRow,
} from "../shared/businessOutcomes";
import {
  PACIFIC_RETURN_CONFIG_ID,
  getPacificLifeReturnModel,
} from "../shared/pacificLifeProjectReturns";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";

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
  progressBasis?: "target-attainment" | "progress-scale" | null;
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
  href?: string | null;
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
  basis: "progress-scale" | "target-attainment" | null;
  calculation: BusinessOutcomeCalculation;
  source: EvidenceSource;
};

function isModeledPlanningControl(kr: GoalEvidenceKeyResult, okr: GoalEvidenceOkr): boolean {
  return /modeled planning controls, not .*reported results or approved targets/i
    .test(`${kr.dataSource || ""} ${okr.dataSource || ""}`);
}

function showSavedAllianzPlanningValues(kr: GoalEvidenceKeyResult, okr: GoalEvidenceOkr): boolean {
  return okr.configId === ALLIANZ_VRO_CONFIG_ID && isModeledPlanningControl(kr, okr);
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
  if (value === null) return "Awaiting entry";
  if (unit === "USD") return formatCompactCurrency(value, "USD", "en-US");
  if (!unit) return compact(value);
  return unit === "%" || /percent/i.test(unit) ? `${compact(value)}%` : `${compact(value)} ${unit}`;
};
const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const signed = (value: number, unit = ""): string =>
  unit === "USD"
    ? `${value > 0 ? "+" : ""}${formatCompactCurrency(value, "USD", "en-US")}`
    : `${value > 0 ? "+" : ""}${compact(round(value))}${unit}`;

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
): string => periodValue(record, parent) || "Target period pending";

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
      period: "Target period pending",
      baseline: "Awaiting entry",
      target: "Awaiting entry",
      current: "Awaiting entry",
      variance: "Unavailable — eligible progress evidence is missing",
      varianceTone: "neutral" as const,
      note: "No business before/after comparison is implied.",
    };
  }
  const gap = round(value - 100);
  return {
    period: "Target period pending",
    baseline: "0% progress scale",
    target: "100% progress scale",
    current: `${percent(value)} progress scale`,
    variance: `${signed(gap, " pp")} ${gap > 0 ? "favorable" : gap < 0 ? "adverse" : "neutral"} vs progress-scale target; ${signed(value, " pp")} ${value > 0 ? "favorable" : value < 0 ? "adverse" : "neutral"} vs progress-scale baseline`,
    varianceTone: gap > 0 ? "positive" as const : gap < 0 ? "negative" as const : "neutral" as const,
    note: "This is normalized goal progress, not a measured business before/after result.",
  };
}

function targetAttainmentComparison(value: number | null) {
  if (value === null) {
    return {
      period: "Target period pending",
      baseline: "Not reported (not used for target attainment)",
      target: "100% target attainment",
      current: "Awaiting entry",
      variance: "Unavailable — eligible target-attainment evidence is missing",
      varianceTone: "neutral" as const,
      note: "Target attainment is reported actual ÷ source-stated target; it does not imply baseline-to-target progress.",
    };
  }
  const gap = round(value - 100);
  return {
    period: "Target period pending",
    baseline: "Not reported (not used for target attainment)",
    target: "100% target attainment",
    current: `${percent(value)} target attainment`,
    variance: `${signed(gap, " pp")} ${gap > 0 ? "above" : gap < 0 ? "below" : "at"} the 100% target-attainment threshold`,
    varianceTone: gap > 0 ? "positive" as const : gap < 0 ? "negative" as const : "neutral" as const,
    note: "Target attainment is the reported actual divided by its source-stated target; it does not imply baseline-to-target progress.",
  };
}

function keyResultComparison(kr: GoalEvidenceKeyResult, okr: GoalEvidenceOkr) {
  const baseline = numberFrom(kr.baselineValue);
  const current = numberFrom(kr.currentValue);
  const target = numberFrom(kr.targetValue);
  if (isModeledPlanningControl(kr, okr) && !showSavedAllianzPlanningValues(kr, okr)) {
    return {
      period: recordedPeriod(kr, okr),
      baseline: baseline === null ? "Awaiting entry" : `${display(baseline, kr.unit)} (modeled planning control)`,
      target: target === null ? "Awaiting entry" : `${display(target, kr.unit)} (proposed; approval pending)`,
      current: "Not reported",
      variance: "Unavailable — modeled controls are not reported results or approved targets",
      varianceTone: "neutral" as const,
      note: "Stored values are planning controls; they do not establish current performance or target approval.",
    };
  }
  const complete = baseline !== null && current !== null && target !== null;
  const direction = kr.improvementDirection === "lower" ? "lower" : "higher";
  const actualWithoutTarget = current !== null && target === null;
  const variance = complete
    ? goalVariance(baseline, current, target, direction, kr.unit)
    : {
      text: actualWithoutTarget
        ? "Not scored — the cited source does not state a target"
        : kr.progressBasis === "target-attainment" && current !== null && target !== null
          ? "Baseline comparison unavailable — target attainment is shown separately"
          : "Unavailable — baseline, current, and target are not all recorded",
      tone: "neutral" as const,
    };
  return {
    period: recordedPeriod(kr, okr),
    baseline: display(baseline, kr.unit),
    target: display(target, kr.unit),
    current: display(current, kr.unit),
    variance: variance.text,
    varianceTone: variance.tone,
    note: complete
      ? `${direction === "lower" ? "Lower" : "Higher"} values are favorable; normalized progress is signed and not clamped.`
      : actualWithoutTarget
        ? "The source-backed actual is shown, but it is excluded from the progress score because no target was stated."
        : kr.progressBasis === "target-attainment" && current !== null && target !== null
          ? "Target attainment is reported; no baseline-to-target change is implied."
          : "Missing raw inputs remain missing; recorded progress, when present, is only a progress-scale value.",
  };
}

function evidenceSource(
  record: { dataSource?: string | null; dataSourceUrl?: string | null; configId?: string | null },
  parent?: GoalEvidenceOkr,
): EvidenceSource {
  const isAllianzPlanningControl =
    (record.configId === ALLIANZ_VRO_CONFIG_ID || parent?.configId === ALLIANZ_VRO_CONFIG_ID)
    && /modeled planning controls, not .*reported results or approved targets/i
      .test(`${record.dataSource || ""} ${parent?.dataSource || ""}`);
  if (isAllianzPlanningControl) {
    const href = record.dataSourceUrl || parent?.dataSourceUrl;
    return href ? { label: "Strategic objective", href } : { label: "Strategic objective" };
  }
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

  if (isModeledPlanningControl(kr, okr) && !showSavedAllianzPlanningValues(kr, okr)) {
    return {
      percent: null,
      basis: null,
      source,
      calculation: {
        formula: "Not scored: modeled planning controls are not reported progress or approved targets",
        inputs: [
          { label: "Modeled planning baseline", value: display(baseline, kr.unit) },
          { label: "Stored current value (planning placeholder, not an actual)", value: display(current, kr.unit) },
          { label: "Proposed target (approval pending)", value: display(target, kr.unit) },
        ],
      },
    };
  }

  if (baseline !== null && current !== null && target !== null) {
    const raw = baseline === target ? (current === target ? 100 : 0) : ((current - baseline) / (target - baseline)) * 100;
    const result = round(raw);
    return {
      percent: result,
      basis: "progress-scale",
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

  if (kr.progressBasis === "target-attainment" && current !== null && target !== null && target > 0) {
    const result = round((current / target) * 100);
    return {
      percent: result,
      basis: "target-attainment",
      source,
      calculation: {
        formula: "Reported actual ÷ reported target × 100 (target attainment; no baseline comparison implied)",
        substitution: `${compact(current)} ÷ ${compact(target)} × 100 = ${percent(result)}`,
        inputs: [
          { label: "Reported actual", value: display(current, kr.unit) },
          { label: "Reported target", value: display(target, kr.unit) },
          { label: "Target attainment", value: percent(result) },
        ],
      },
    };
  }

  const recordedProgress = numberFrom(kr.progress);
  if (recordedProgress !== null) {
    const result = round(recordedProgress);
    return {
      percent: result,
      basis: "progress-scale",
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
    basis: null,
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
    const hasModeledControls = (okr.keyResults || []).some((kr) =>
      isModeledPlanningControl(kr, okr) && !showSavedAllianzPlanningValues(kr, okr));
    const evaluatedKeyResults = (okr.keyResults || []).map((kr) => ({
      kr,
      result: keyResultResult(kr, okr),
    }));
    const children: BusinessOutcomeRow[] = evaluatedKeyResults.map(({ kr, result }) => {
      const actual = numberFrom(kr.currentValue);
      const actualWithoutTarget = result.percent === null
        && actual !== null
        && numberFrom(kr.targetValue) === null
        && !isModeledPlanningControl(kr, okr);
      return {
        id: kr.id,
        title: kr.metricName || kr.description || "Key result",
        value: result.percent === null
          ? isModeledPlanningControl(kr, okr)
            ? "Planning only — progress not reported"
            : actualWithoutTarget ? display(actual, kr.unit) : "Excluded — missing evidence"
          : percent(result.percent),
        valueTone: result.percent === null
          ? "neutral"
          : result.percent >= 100 ? "positive" : "negative",
        target: result.percent === null ? undefined : "100%",
        comparison: keyResultComparison(kr, okr),
        calculation: result.calculation,
        source: result.source,
        href: okr.href || `/dashboard/okr?configId=${encodeURIComponent(configId)}&okr=${encodeURIComponent(okr.id)}&keyResult=${encodeURIComponent(kr.id)}`,
      };
    });
    const eligibleResults = evaluatedKeyResults.flatMap(({ result }) =>
      result.percent === null ? [] : [result]);
    const eligible = eligibleResults.map((result) => result.percent!);
    const keyResultBases = new Set(eligibleResults.flatMap((result) =>
      result.basis ? [result.basis] : []));
    const objectiveBasis: "progress-scale" | "target-attainment" | "mixed" | null =
      eligible.length === 0
        ? null
        : keyResultBases.size > 1
          ? "mixed"
          : keyResultBases.has("target-attainment") ? "target-attainment" : "progress-scale";
    const objectivePercent = eligible.length && objectiveBasis !== "mixed" ? round(mean(eligible)) : null;
    const calculation: BusinessOutcomeCalculation = objectivePercent === null ? {
      formula: objectiveBasis === "mixed"
        ? "Not aggregated: objective combines target-attainment and progress-scale percentages"
        : hasModeledControls
          ? "Not scored: objective contains modeled planning controls, not reported progress"
          : "Excluded: objective has no eligible key-result evidence",
      inputs: [
        { label: "Eligible key results", value: String(eligible.length) },
        ...(objectiveBasis === "mixed" ? [{
          label: "Scoring status",
          value: "Not combined because the percentage bases differ",
        }] : []),
        ...(hasModeledControls ? [{ label: "Modeled planning controls", value: "Excluded from progress score" }] : []),
      ],
    } : {
      formula: objectiveBasis === "target-attainment"
        ? "Equal mean of eligible key-result target-attainment percentages"
        : "Equal mean of eligible key-result progress-scale percentages",
      substitution: `(${eligible.map((value) => `${compact(value)}%`).join(" + ")}) ÷ ${eligible.length} = ${percent(objectivePercent)}`,
      inputs: [
        ...eligible.map((value, index) => ({ label: `Key result ${index + 1}`, value: `${compact(value)}%` })),
        { label: "Objective result", value: percent(objectivePercent) },
      ],
    };
    const source = evidenceSource(okr);
    return {
      percent: objectivePercent,
      basis: objectiveBasis,
      period: periodValue(okr),
      row: {
        id: okr.id,
        title: okr.objective || "Strategic objective",
        value: objectivePercent === null
          ? objectiveBasis === "mixed"
            ? "Not aggregated — mixed percentage bases"
            : hasModeledControls ? "Planning only — progress not reported" : "Excluded — no eligible key results"
          : percent(objectivePercent),
        valueTone: objectivePercent === null ? "neutral" as const : objectivePercent >= 100 ? "positive" as const : "negative" as const,
        target: objectivePercent === null ? undefined : "100%",
        comparison: {
          ...(objectiveBasis === "target-attainment"
            ? targetAttainmentComparison(objectivePercent)
            : progressComparison(objectivePercent)),
          period: recordedPeriod(okr),
          ...(objectiveBasis === "mixed" ? {
            baseline: "Not comparable",
            target: "Mixed percentage bases",
            current: "See individual key results",
            variance: "Not aggregated — measurement bases differ",
            note: "Target attainment and progress-scale percentages are shown separately and are not averaged.",
          } : {}),
          ...(objectivePercent === null && hasModeledControls ? {
            variance: "Unavailable — this draft objective has modeled controls, not reported progress",
            note: "Modeled baselines and targets are planning controls; current performance and target approval are awaiting entry.",
          } : {}),
        },
        href: okr.href || `/dashboard/okr?configId=${encodeURIComponent(configId)}&okr=${encodeURIComponent(okr.id)}`,
        calculation,
        children,
        source,
      },
      hasModeledControls,
    };
  });
  const eligibleObjectiveResults = objectiveResults.filter(({ percent: value }) => value !== null);
  const eligibleObjectives = eligibleObjectiveResults.map(({ percent: value }) => value!);
  const objectiveBases = new Set(eligibleObjectiveResults.flatMap(({ basis }) =>
    basis && basis !== "mixed" ? [basis] : []));
  const aggregateBasis: "progress-scale" | "target-attainment" | "mixed" | null =
    eligibleObjectiveResults.length === 0
      ? null
      : objectiveBases.size > 1
        ? "mixed"
        : objectiveBases.has("target-attainment") ? "target-attainment" : "progress-scale";
  const modeledObjectiveCount = objectiveResults.filter(({ hasModeledControls }) => hasModeledControls).length;
  const missingEvidenceObjectiveCount = objectiveResults.filter(({ basis, hasModeledControls }) =>
    basis === null && !hasModeledControls).length;
  const incomparableObjectiveCount = objectiveResults.filter(({ basis }) => basis === "mixed").length;
  const aggregate = eligibleObjectives.length && aggregateBasis !== "mixed"
    ? round(mean(eligibleObjectives))
    : null;
  const aggregatePeriods = [...new Set(eligibleObjectiveResults.flatMap(({ period }) =>
    period ? [period] : []))];
  const allIncludedObjectivesHavePeriods = eligibleObjectiveResults.length > 0
    && eligibleObjectiveResults.every(({ period }) => period !== null);
  const aggregatePeriod = allIncludedObjectivesHavePeriods
    ? aggregatePeriods.join(", ")
    : eligibleObjectiveResults.length
      ? "Target period pending for some included objectives"
      : "Target period pending";
  const aggregateFormula = aggregateBasis === "target-attainment"
    ? "Equal mean of eligible objective target-attainment percentages"
    : aggregateBasis === "mixed"
      ? "Not aggregated: eligible objectives use different percentage bases"
      : "Equal mean of eligible objective progress-scale percentages";
  const calculation: BusinessOutcomeCalculation = aggregate === null ? {
    formula: aggregateFormula,
    substitution: aggregateBasis === "mixed"
      ? "Open individual objectives to compare each measurement basis separately"
      : modeledObjectiveCount
        ? "No reported objective progress; modeled planning controls are excluded"
        : "No eligible objectives",
    inputs: [
      { label: "Eligible objectives", value: String(eligibleObjectiveResults.length) },
      ...(modeledObjectiveCount ? [{ label: "Draft planning objectives", value: String(modeledObjectiveCount) }] : []),
    ],
  } : {
    formula: aggregateFormula,
    substitution: `(${eligibleObjectives.map((value) => `${compact(value)}%`).join(" + ")}) ÷ ${eligibleObjectives.length} = ${percent(aggregate)}`,
    inputs: [
      ...eligibleObjectives.map((value, index) => ({ label: `Objective ${index + 1}`, value: `${compact(value)}%` })),
      { label: "Aggregate result", value: percent(aggregate) },
    ],
  };
  const aggregateComparison = aggregateBasis === "target-attainment"
    ? targetAttainmentComparison(aggregate)
    : progressComparison(aggregate);
  const modeledObjectiveNote = modeledObjectiveCount
    ? ` ${modeledObjectiveCount} objective${modeledObjectiveCount === 1 ? "" : "s"} also contain modeled controls excluded from the reported-progress score.`
    : "";
  const detail = aggregateBasis === "mixed"
    ? `No headline mean is calculated because eligible objectives use different percentage bases; review each objective separately.${modeledObjectiveNote}`
    : aggregateBasis === "target-attainment"
      ? `The headline is the equal-weighted mean of source-backed target attainment (reported actual ÷ stated target); it does not imply baseline-to-target progress.${modeledObjectiveNote}`
      : aggregate === null && modeledObjectiveCount
        ? `No reported progress is available. ${modeledObjectiveCount} draft planning objective${modeledObjectiveCount === 1 ? "" : "s"} contain modeled controls, not reported results or approved targets.`
        : `Each objective equally weights its eligible key results; the headline equally weights eligible objectives.${modeledObjectiveNote}`;

  return {
    id: "business-goals",
    title: "Strategic Goal Progress",
    value: aggregate === null
      ? aggregateBasis === "mixed" ? "Not aggregated" : "Awaiting entry"
      : percent(aggregate),
    valueLabel: aggregate === null
      ? aggregateBasis === "mixed" ? "incompatible percentage bases" : "reported progress unavailable"
      : aggregateBasis === "target-attainment"
        ? "average report-backed target attainment"
        : "evidence-based objective progress scale",
    breakdown: [
      { label: "Objectives included", value: String(eligibleObjectives.length), tone: "neutral" },
      { label: "Objectives excluded", value: String(objectiveResults.length - eligibleObjectives.length), tone: "neutral" },
      ...(incomparableObjectiveCount ? [{
        label: "Objectives with mixed percentage bases",
        value: String(incomparableObjectiveCount),
        tone: "neutral" as const,
      }] : []),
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
    detail,
    actionLabel: "View goal evidence",
    rows: objectiveResults.map(({ row }) => row),
    calculation,
    comparison: {
      ...aggregateComparison,
      period: aggregatePeriod,
      ...(aggregateBasis === "mixed" ? {
        baseline: "Not comparable",
        target: "Mixed percentage bases",
        current: "See individual objectives",
        variance: "Not aggregated — measurement bases differ",
        note: "Target-attainment and progress-scale percentages are shown separately and are not averaged.",
      } : {}),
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
             period: "Year 1; calendar target period pending",
             baseline: `${compact(driver.volume)} modeled annual interactions (full-run-rate reference)`,
             target: `${compact(yearOne)} planned Year 1 interactions`,
             current: "Awaiting entry",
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
             period: "Year 1; calendar target period pending",
         baseline: `${compact(fullRunRateTotal)} modeled annual interactions (full-run-rate reference)`,
         target: `${compact(yearOneTotal)} planned Year 1 interactions`,
             current: "Awaiting entry",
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
     detail: "Projected Year 1 customer-reaching service contacts and requests from explicit project return-model volumes and ramps; actual interactions are awaiting entry.",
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
       period: "Year 1; calendar target period pending",
       baseline: `${compact(fullRunRate)} modeled annual interactions (full-run-rate reference)`,
       target: `${compact(headline)} planned Year 1 interactions`,
       current: "Awaiting entry",
       variance: "Unavailable — no actual Year 1 interactions are recorded",
       varianceTone: "neutral",
       note: "The baseline is a modeled full-run-rate reference, not a measured before value; totals are preserved from the return model.",
     },
  };
}