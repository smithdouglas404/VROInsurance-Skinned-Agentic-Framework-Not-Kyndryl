import type {
  BusinessOutcomeCard,
  BusinessOutcomeRow,
  BusinessOutcomesResponse,
} from "../shared/businessOutcomes";

type MetricRecord = {
  id: string;
  metricKey?: string | null;
  label?: string | null;
  value?: string | null;
  unit?: string | null;
  color?: string | null;
  targetValue?: string | null;
};

type BusinessCaseRecord = {
  id: string;
  name?: string | null;
  expectedRoi?: string | null;
};

type KeyResultRecord = {
  id: string;
  description?: string | null;
  progress?: string | null;
  currentValue?: string | null;
  targetValue?: string | null;
  unit?: string | null;
};

type OkrRecord = {
  id: string;
  objective?: string | null;
  overallProgress?: string | null;
  status?: string | null;
  keyResults?: KeyResultRecord[];
};

type KpiRecord = {
  id: string;
  name?: string | null;
  description?: string | null;
  category?: string | null;
  currentValue?: string | null;
  targetValue?: string | null;
  unit?: string | null;
  improvementDirection?: "higher" | "lower" | null;
  reportingPeriod?: string | null;
  dataSourceDate?: string | null;
};

export interface BusinessOutcomeInputs {
  configId: string;
  metrics: MetricRecord[];
  businessCases: BusinessCaseRecord[];
  okrs: OkrRecord[];
  kpis: KpiRecord[];
  asOf?: string;
}

const numeric = (value: unknown): number | null => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const cleaned = String(value).trim().replace(/,/g, "");
  if (!cleaned || !/[-+]?(?:\d+(?:\.\d*)?|\.\d+)/.test(cleaned)) return null;
  const result = Number(cleaned.match(/[-+]?(?:\d+(?:\.\d*)?|\.\d+)/)?.[0]);
  return Number.isFinite(result) ? result : null;
};

const strictNumeric = (value: unknown): number | null => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const cleaned = String(value).trim().replace(/,/g, "").replace(/\s*(?:%|percent(?:age)?)\s*$/i, "");
  if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(cleaned)) return null;
  const result = Number(cleaned);
  return Number.isFinite(result) ? result : null;
};

const compact = (value: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, "");

const valueWithUnit = (value: number, unit?: string | null): string => {
  const normalized = (unit || "").trim();
  if (!normalized) return compact(value);
  if (normalized === "%" || /percent/i.test(normalized)) return `${compact(value)}%`;
  if (/^(score|points?|pts?)$/i.test(normalized)) return `${compact(value)} ${normalized}`;
  return `${compact(value)} ${normalized}`;
};

const statusAgainstTarget = (
  current: number,
  target: number | null,
  direction: "higher" | "lower" = "higher",
): "on-track" | "at-risk" | "not-set" => {
  if (target === null) return "not-set";
  return direction === "lower"
    ? current <= target ? "on-track" : "at-risk"
    : current >= target ? "on-track" : "at-risk";
};

function benefitsCard(metrics: MetricRecord[]): BusinessOutcomeCard {
  const candidates = metrics.filter((metric) =>
    /benefit[\s_-]*(?:realization|realisation)|(?:realization|realisation)[\s_-]*(?:of[\s_-]*)?benefit/i
      .test(`${metric.metricKey || ""} ${metric.label || ""}`),
  );
  const explicit = candidates
    .map((metric) => ({ metric, current: numeric(metric.value), target: strictNumeric(metric.targetValue) }))
    .filter((entry): entry is { metric: MetricRecord; current: number; target: number | null } =>
      entry.current !== null)
    .sort((a, b) => {
      const aExact = /^benefit[\s_-]*(realization|realisation)([\s_-]*(percent|percentage|rate))?$/i
        .test(a.metric.metricKey || "") ? 1 : 0;
      const bExact = /^benefit[\s_-]*(realization|realisation)([\s_-]*(percent|percentage|rate))?$/i
        .test(b.metric.metricKey || "") ? 1 : 0;
      return bExact - aExact;
    })[0];

  if (!explicit) {
    return {
      id: "business-benefits", title: "Benefits Realization", value: "Not recorded",
      valueLabel: "realized benefits", breakdown: [],
      detail: "No explicit benefit-realization percentage is saved.",
      actionLabel: "View benefit details", rows: [],
    };
  }

  const unit = explicit.metric.unit || "%";
  const status = statusAgainstTarget(explicit.current, explicit.target);
  const row: BusinessOutcomeRow = {
    id: explicit.metric.id,
    title: explicit.metric.label || "Benefits realization",
    value: valueWithUnit(explicit.current, unit),
    status,
    ...(explicit.target !== null ? { target: valueWithUnit(explicit.target, unit) } : {}),
  };
  return {
    id: "business-benefits", title: "Benefits Realization", value: row.value,
    valueLabel: "benefits realized",
    breakdown: explicit.target === null ? [] : [{
      label: "Target", value: valueWithUnit(explicit.target, unit),
      tone: status === "on-track" ? "positive" : "warning",
    }],
    detail: "Saved explicit benefit-realization performance.",
    actionLabel: "View benefit details", rows: [row],
  };
}

type ParsedRoi = { value: number; unit: "percent" | "multiple" };
function parseRoi(value: string | null | undefined): ParsedRoi | null {
  if (!value) return null;
  const parsed = numeric(value);
  if (parsed === null || /[$£€¥]/.test(value)) return null;
  if (/(?:^|\s)(?:x|times?|multiple)(?:\s|$)/i.test(value) || /x\s*$/i.test(value.trim())) {
    return { value: parsed, unit: "multiple" };
  }
  if (/%|percent|percentage/i.test(value) || /^\s*[-+]?\d+(?:\.\d+)?\s*$/.test(value)) {
    return { value: parsed, unit: "percent" };
  }
  return null;
}

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

function returnCard(cases: BusinessCaseRecord[]): BusinessOutcomeCard {
  const parsed = cases.flatMap((businessCase) => {
    const roi = parseRoi(businessCase.expectedRoi);
    return roi ? [{ businessCase, roi }] : [];
  });
  const units = new Set(parsed.map(({ roi }) => roi.unit));
  const compatible = parsed.length > 0 && units.size === 1;
  const unit = compatible ? parsed[0].roi.unit : null;
  const medianValue = compatible ? median(parsed.map(({ roi }) => roi.value)) : null;
  const formatRoi = (roi: ParsedRoi) =>
    roi.unit === "percent" ? `${compact(roi.value)}%` : `${compact(roi.value)}x`;
  const rows = parsed.map(({ businessCase, roi }) => ({
    id: businessCase.id,
    title: businessCase.name || "Business case",
    value: formatRoi(roi),
    status: "not-set" as const,
  }));

  return {
    id: "business-return", title: "Investment Return",
    value: medianValue === null
      ? parsed.length ? `${parsed.length} cases` : "Not recorded"
      : unit === "percent" ? `${compact(medianValue)}%` : `${compact(medianValue)}x`,
    valueLabel: medianValue === null ? "with expected ROI" : "median expected ROI",
    breakdown: [
      { label: "Cases with expected ROI", value: String(parsed.length), tone: "neutral" },
      ...(units.size > 1
        ? [{ label: "ROI units", value: "Mixed", tone: "warning" as const }]
        : []),
    ],
    detail: parsed.length
      ? compatible
        ? "Median of saved business-case expected ROI values."
        : "Saved expected ROI values use incompatible units and are shown individually."
      : "No parseable expected ROI is saved on business cases.",
    actionLabel: "View return details", rows,
  };
}

function goalsCard(okrs: OkrRecord[]): BusinessOutcomeCard {
  const objectiveProgress = okrs.flatMap((okr) => {
    const krProgress = (okr.keyResults || []).map((kr) => numeric(kr.progress)).filter((v): v is number => v !== null);
    const direct = numeric(okr.overallProgress);
    // KR progress is the more specific saved result. In particular, many
    // imported objectives retain the schema default "0" even after their KRs
    // have been measured.
    const progress = krProgress.length
      ? krProgress.reduce((a, b) => a + b, 0) / krProgress.length
      : direct;
    return progress === null ? [] : [{ okr, progress }];
  });
  const average = objectiveProgress.length
    ? objectiveProgress.reduce((sum, item) => sum + item.progress, 0) / objectiveProgress.length
    : null;
  const rows: BusinessOutcomeRow[] = objectiveProgress.map(({ okr, progress }) => ({
    id: okr.id,
    title: okr.objective || "Strategic objective",
    value: `${compact(progress)}%`,
    target: "100%",
    status: okr.status === "at-risk" || progress < 70 ? "at-risk" : "on-track",
  }));
  const keyResultCount = okrs.reduce((sum, okr) => sum + (okr.keyResults?.length || 0), 0);
  return {
    id: "business-goals", title: "Strategic Goal Progress",
    value: average === null ? "Not recorded" : `${compact(average)}%`,
    valueLabel: "average objective progress",
    breakdown: [
      { label: "Objectives measured", value: String(objectiveProgress.length), tone: "neutral" },
      { label: "Key results", value: String(keyResultCount), tone: "neutral" },
    ],
    detail: average === null
      ? "No objective or key-result progress is saved."
      : "Average saved objective progress; key-result progress is used when an objective has no progress.",
    actionLabel: "View goal details", rows,
  };
}

const customerPattern = /customer|client|retention|churn|nps|csat|satisfaction|loyalty|complaint|service level|service outcome/i;
const serviceTimingPattern = /(?:customer|client|service).*(?:response time|resolution time|cycle time|turnaround)|(?:response time|resolution time|cycle time|turnaround).*(?:customer|client|service)/i;
const nonOutcomePattern = /liabilit|assets?|revenue|premium|sales|market share|capital/i;
const lowerPattern = /churn|attrition|complaint|response time|resolution time|cycle time|turnaround|wait time/i;

type CustomerResult = {
  id: string;
  title: string;
  recordedValue: string;
  current: number;
  target: number | null;
  recordedTarget?: string;
  unit?: string | null;
  status: "on-track" | "at-risk" | "not-set";
  monetary: boolean;
  explicitMonetaryScale: boolean;
  priority: number;
  period?: string;
};

const customerPriority = (context: string): number => {
  if (/nps|csat|satisfaction|loyalty/.test(context)) return 0;
  if (/retention|churn|attrition/.test(context)) return 1;
  if (/service level|service outcome|response time|resolution time|cycle time|turnaround|complaint/.test(context)) return 2;
  return 3;
};

const isMonetary = (value: string, unit?: string | null): boolean =>
  /[$£€¥]|\b(?:usd|eur|gbp|jpy|dollars?|euros?|pounds?)\b/i.test(`${value} ${unit || ""}`);

const hasExplicitMonetaryScale = (value: string, unit?: string | null): boolean => {
  const currency = /[$£€¥]|\b(?:usd|eur|gbp|jpy)\b/i.test(`${value} ${unit || ""}`);
  return currency && /[-+]?\d+(?:\.\d+)?\s*[kmbt]\b/i.test(value);
};

const recordedValueWithUnit = (recorded: string, parsed: number, unit?: string | null): string => {
  const value = recorded.trim();
  // Preserve explicit scales and units such as "$25B", "94%", and "1.5x".
  // Reconstruct only plain numeric values from their separately stored unit.
  if (/[$£€¥%]|[-+]?\d(?:\.\d+)?\s*[kmbt]\b|[-+]?\d(?:\.\d+)?x\b/i.test(value)) return value;
  return valueWithUnit(parsed, unit);
};

function customerCard(kpis: KpiRecord[], metrics: MetricRecord[]): BusinessOutcomeCard {
  const fromKpis: CustomerResult[] = kpis.flatMap((kpi) => {
    const context = `${kpi.name || ""} ${kpi.description || ""} ${kpi.category || ""}`;
    if (!(customerPattern.test(context) || serviceTimingPattern.test(context)) || nonOutcomePattern.test(kpi.name || "")) return [];
    const current = numeric(kpi.currentValue);
    if (current === null) return [];
    const target = numeric(kpi.targetValue);
    const direction = kpi.improvementDirection || (lowerPattern.test(`${kpi.name || ""} ${kpi.description || ""}`) ? "lower" : "higher");
    return [{
      id: kpi.id,
      title: kpi.name || "Customer KPI",
      recordedValue: kpi.currentValue || String(current),
      current,
      target,
      recordedTarget: target === null ? undefined : kpi.targetValue || undefined,
      unit: kpi.unit,
      status: statusAgainstTarget(current, target, direction),
      monetary: isMonetary(kpi.currentValue || "", kpi.unit),
      explicitMonetaryScale: hasExplicitMonetaryScale(kpi.currentValue || "", kpi.unit),
      priority: customerPriority(context.toLowerCase()),
      period: kpi.reportingPeriod || kpi.dataSourceDate || undefined,
    }];
  });

  const fromMetrics: CustomerResult[] = metrics.flatMap((metric) => {
    const context = `${metric.metricKey || ""} ${metric.label || ""}`;
    if (!(customerPattern.test(context) || serviceTimingPattern.test(context)) || nonOutcomePattern.test(context)) return [];
    const current = numeric(metric.value);
    if (current === null) return [];
    const target = strictNumeric(metric.targetValue);
    const direction = lowerPattern.test(context) ? "lower" : "higher";
    return [{
      id: metric.id,
      title: metric.label || "Customer metric",
      recordedValue: metric.value || String(current),
      current,
      target,
      unit: metric.unit,
      status: statusAgainstTarget(current, target, direction),
      monetary: isMonetary(metric.value || "", metric.unit),
      explicitMonetaryScale: hasExplicitMonetaryScale(metric.value || "", metric.unit),
      priority: customerPriority(context.toLowerCase()),
    }];
  });

  const relevant = [...fromKpis, ...fromMetrics].sort((a, b) =>
    Number(b.target !== null) - Number(a.target !== null) ||
    Number(a.monetary) - Number(b.monetary) ||
    a.priority - b.priority ||
    a.title.localeCompare(b.title),
  );
  const targeted = relevant.filter((item) => item.target !== null);
  const onTrack = targeted.filter((item) => item.status === "on-track").length;
  const rows: BusinessOutcomeRow[] = relevant.map((item) => ({
    id: item.id,
    title: item.title,
    value: recordedValueWithUnit(item.recordedValue, item.current, item.unit),
    status: item.status,
    ...(item.target !== null ? {
      target: recordedValueWithUnit(item.recordedTarget || String(item.target), item.target, item.unit),
    } : {}),
  }));
  const primary = relevant.find((item) => !item.monetary);
  const scaledMonetary = relevant.find((item) => item.explicitMonetaryScale);
  const headlineResult = primary || scaledMonetary;
  const showPrimary = targeted.length === 0 && headlineResult !== undefined;
  const periods = [...new Set(relevant.flatMap((item) => item.period ? [item.period] : []))];
  return {
    id: "business-customer-impact", title: "Customer Impact",
    value: targeted.length
      ? `${onTrack}/${targeted.length}`
      : showPrimary
        ? recordedValueWithUnit(headlineResult.recordedValue, headlineResult.current, headlineResult.unit)
        : relevant.length ? String(relevant.length) : "Not recorded",
    valueLabel: targeted.length
      ? "customer KPIs at target"
      : showPrimary
        ? headlineResult.monetary ? headlineResult.title.toLowerCase() : headlineResult.title
        : relevant.length
          ? relevant.length === 1 ? "customer outcome tracked" : "customer outcomes tracked"
          : "customer outcomes",
    breakdown: [
      { label: "Measured customer KPIs", value: String(relevant.length), tone: "neutral" },
      ...(targeted.length ? [{
        label: "Below target", value: String(targeted.length - onTrack),
        tone: targeted.length === onTrack ? "positive" as const : "warning" as const,
      }] : []),
    ],
    detail: relevant.length
      ? `Direction-aware saved customer, retention, satisfaction, and service outcome KPIs${periods.length ? ` for ${periods.join(", ")}` : ""}.`
      : "No numeric customer outcome KPI is saved.",
    actionLabel: "View customer details", rows,
  };
}

export function aggregateBusinessOutcomes(input: BusinessOutcomeInputs): BusinessOutcomesResponse {
  return {
    configId: input.configId,
    cards: [
      benefitsCard(input.metrics),
      returnCard(input.businessCases),
      goalsCard(input.okrs),
      customerCard(input.kpis, input.metrics),
    ],
    asOf: input.asOf || new Date().toISOString(),
  };
}