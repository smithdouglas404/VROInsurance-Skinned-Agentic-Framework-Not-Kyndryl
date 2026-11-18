import type {
  BusinessOutcomeCard,
  BusinessOutcomeRow,
  BusinessOutcomesResponse,
} from "../shared/businessOutcomes";
import type { Project } from "../shared/schema";
import { getFinancialOutcomeCards } from "./businessOutcomeFinance";
import { getGoalEvidenceCard, getCustomerDriverCard } from "./businessOutcomeEvidence";
import { allianzFinancialCards } from "./allianzFinancialOutcomes";
import type { AllianzFinancialScenario } from "../shared/allianzFinancialScenario";
import { formatCompactCurrency } from "../shared/compactCurrency";
import type { PlanningScenario } from "../shared/planningAssumptions";
import { BUPA_DEMO_ID } from "../shared/bupaDemoScenario";

type MetricRecord = {
  id: string;
  metricKey?: string | null;
  label?: string | null;
  value?: string | null;
  unit?: string | null;
  color?: string | null;
  source?: string | null;
  targetValue?: string | null;
};

type BusinessCaseRecord = {
  id: string;
  name?: string | null;
  expectedRoi?: string | null;
};

type KeyResultRecord = {
  id: string;
  configId?: string | null;
  metricName?: string | null;
  description?: string | null;
  progress?: string | null;
  currentValue?: string | null;
  targetValue?: string | null;
  baselineValue?: string | null;
  unit?: string | null;
  improvementDirection?: "higher" | "lower" | null;
  progressBasis?: "target-attainment" | "progress-scale" | null;
  dataSource?: string | null;
  dataSourceUrl?: string | null;
  reportingPeriod?: string | null;
};

type OkrRecord = {
  id: string;
  configId?: string | null;
  objective?: string | null;
  overallProgress?: string | null;
  status?: string | null;
  dataSource?: string | null;
  dataSourceUrl?: string | null;
  reportingPeriod?: string | null;
  href?: string | null;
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
  dataSource?: string | null;
  dataSourceUrl?: string | null;
};

export interface BusinessOutcomeInputs {
  configId: string;
  metrics: MetricRecord[];
  businessCases: BusinessCaseRecord[];
  okrs: OkrRecord[];
  kpis: KpiRecord[];
  projects?: Pick<Project, "id" | "name" | "configId" | "budgetTotal">[];
  financialScenarios?: AllianzFinancialScenario[];
  planningScenario?: PlanningScenario;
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
      entry.current !== null &&
      // A bootstrap source that names another company is foreign tenant data,
      // not a value that belongs in the selected company's outcome card.
      !/white-label onboarding/i.test(entry.metric.source || ""))
    .sort((a, b) => {
      const aExact = /^benefit[\s_-]*(realization|realisation)([\s_-]*(percent|percentage|rate))?$/i
        .test(a.metric.metricKey || "") ? 1 : 0;
      const bExact = /^benefit[\s_-]*(realization|realisation)([\s_-]*(percent|percentage|rate))?$/i
        .test(b.metric.metricKey || "") ? 1 : 0;
      return bExact - aExact;
    })[0];

  const storedPlan = metrics.find((metric) => /planned-benefit-capture$/i.test(metric.metricKey || ""));
  const plannedValue = storedPlan ? strictNumeric(storedPlan.value) : null;
  if (!explicit && storedPlan && plannedValue !== null) {
    const row: BusinessOutcomeRow = {
      id: storedPlan.id,
      title: storedPlan.label || "Year 1 benefit capture plan",
      value: valueWithUnit(plannedValue, storedPlan.unit || "%"),
      status: "not-set",
    };
    return {
      id: "business-benefits",
      title: "Benefits Realization",
      value: row.value,
      valueLabel: "Year 1 benefit capture",
      breakdown: [{ label: "Benefit capture", value: row.value, tone: "neutral" }],
      detail: "Year 1 benefit capture across the portfolio.",
      actionLabel: "View benefit details",
      rows: [row],
    };
  }

  if (!explicit) {
    return {
      id: "business-benefits", title: "Benefits Realization", value: "Awaiting entry",
      valueLabel: "", breakdown: [],
      detail: "No benefit data yet.",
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
    detail: "Saved numeric benefit-realization value; its target or reporting period may be missing.",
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
      ? parsed.length ? `${parsed.length} cases` : "Awaiting entry"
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
        ? "Median expected ROI across saved business cases."
        : "Saved expected ROI values use incompatible units and are shown individually."
      : "No parseable expected ROI is saved on business cases.",
    actionLabel: "View return details", rows,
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
  source?: { label: string; href?: string };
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
      source: kpi.dataSource
        ? { label: kpi.dataSource, ...(kpi.dataSourceUrl ? { href: kpi.dataSourceUrl } : {}) }
        : undefined,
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
      source: metric.source ? { label: metric.source } : undefined,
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
    ...(item.source ? { source: item.source } : {}),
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
        : relevant.length ? String(relevant.length) : "Awaiting entry",
    valueLabel: targeted.length
      ? "customer KPIs at target"
      : showPrimary
        ? headlineResult.monetary ? headlineResult.title.toLowerCase() : headlineResult.title
        : relevant.length
          ? relevant.length === 1 ? "customer outcome tracked" : "customer outcomes tracked"
          : "customer outcomes",
    breakdown: [
      { label: "Customer KPIs", value: String(relevant.length), tone: "neutral" },
      ...(targeted.length ? [{
        label: "Below target", value: String(targeted.length - onTrack),
        tone: targeted.length === onTrack ? "positive" as const : "warning" as const,
      }] : []),
    ],
    detail: relevant.length
      ? `Customer, retention, satisfaction, and service outcome KPIs${periods.length ? ` for ${periods.join(", ")}` : ""}.`
      : "No customer outcome KPIs yet.",
    actionLabel: "View customer details", rows,
  };
}

function planningScenarioCard(scenario: PlanningScenario): BusinessOutcomeCard {
  const money = (value: number) => formatCompactCurrency(value, scenario.currency);
  const percentage = (value: number) => `${compact(value)}%`;
  const rows: BusinessOutcomeRow[] = scenario.years.map((year) => ({
    id: `planning-scenario-year-${year.year}`,
    title: `Year ${year.year}`,
    value: money(year.netBenefit),
    calculation: {
      formula: "Gross benefit − operating cost = net benefit",
      substitution: `${money(year.grossBenefit)} − ${money(year.operatingCost)} = ${money(year.netBenefit)}`,
      inputs: [
        { label: "Benefit ramp", value: percentage(year.ramp * 100) },
        { label: "Gross benefit", value: money(year.grossBenefit) },
        { label: "Operating cost", value: money(year.operatingCost) },
      ],
    },
    valueTone: year.netBenefit < 0 ? "negative" : year.netBenefit > 0 ? "positive" : "neutral",
  }));
  return {
    id: "business-planning-scenario",
    title: "Planning Scenario",
    value: money(scenario.netBenefit),
    valueLabel: `${scenario.horizonYears}-year projected net benefit`,
    breakdown: [
      { label: "Projected ROI", value: percentage(scenario.roiPercent), tone: scenario.roiPercent >= 0 ? "positive" : "warning" },
      { label: "NPV", value: money(scenario.npv), tone: scenario.npv >= 0 ? "positive" : "warning" },
      { label: "Year 1 benefit", value: money(scenario.firstYearGrossBenefit), tone: "neutral" },
      { label: "Payback", value: scenario.paybackMonths === null ? "Beyond horizon" : `${compact(scenario.paybackMonths / 12)} years`, tone: "neutral" },
    ],
    detail: "Calculated from the saved investment, annual benefit, operating cost, benefit ramp, and discount-rate assumptions.",
    actionLabel: "View planning assumptions",
    rows,
    calculation: {
      formula: "Total ramped benefits − initial investment − operating costs = projected net benefit",
      substitution: `${money(scenario.totalBenefits)} − ${money(scenario.totalCost)} = ${money(scenario.netBenefit)}`,
      inputs: [
        { label: "Initial investment and operating costs", value: money(scenario.totalCost) },
        { label: "Discount rate", value: percentage(scenario.discountRatePercent) },
        { label: "Planning progress", value: percentage(scenario.progressPercent) },
      ],
    },
  };
}

export function aggregateBusinessOutcomes(input: BusinessOutcomeInputs): BusinessOutcomesResponse {
  const financialCards = allianzFinancialCards(input.financialScenarios ?? []) ?? getFinancialOutcomeCards(input.projects ?? [], input.configId);
  const cards = [
    financialCards?.find(card => card.id === "business-benefits") ?? benefitsCard(input.metrics),
    financialCards?.find(card => card.id === "business-return") ?? returnCard(input.businessCases),
    ...(input.planningScenario ? [planningScenarioCard(input.planningScenario)] : []),
    getGoalEvidenceCard(input.okrs, input.configId),
    getCustomerDriverCard(input.projects ?? [], input.configId) ?? customerCard(input.kpis, input.metrics),
  ];
  if (input.configId === BUPA_DEMO_ID) {
    const benefit = cards.find(card => card.id === "business-benefits");
    if (benefit && benefit.rows.length > 0) benefit.detail = "Benefit capture across the linked project portfolio.";
  }
  return {
    configId: input.configId,
    cards,
    asOf: input.asOf || new Date().toISOString(),
  };
}