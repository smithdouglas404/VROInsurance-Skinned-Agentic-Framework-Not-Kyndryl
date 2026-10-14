import type { BusinessOutcomeCard, BusinessOutcomeComparison, BusinessOutcomeRow, BusinessOutcomesResponse } from "./businessOutcomes";
import { outcomePeriodKey, type OutcomePeriod, type OutcomeRecord } from "./businessOutcomeRecords";
import type { BusinessOutcomeId } from "./businessOutcomes";
import type { OutcomeKind } from "./businessOutcomeRecords";
import { formatCompactCurrency } from "./compactCurrency";

const number = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });
const format = (value: number | null, unit: string): string => value === null ? "Awaiting entry"
  : unit === "USD" ? formatCompactCurrency(value, "USD", "en-US")
  : unit === "%" ? `${number(value)}%` : `${number(value)} ${unit}`;
const signed = (value: number, unit: string) => `${value > 0 ? "+" : ""}${format(value, unit === "%" ? "pp" : unit)}`;
const tone = (value: number): "positive" | "negative" | "neutral" => value > 0 ? "positive" : value < 0 ? "negative" : "neutral";
const periodLabel = (period: OutcomePeriod) => `${period.periodStart} to ${period.periodEnd}`;

export function recordedOutcomePeriods(records: OutcomeRecord[]): OutcomePeriod[] {
  const unique = new Map(records.map((record) => [outcomePeriodKey(record), { periodStart: record.periodStart, periodEnd: record.periodEnd }]));
  return [...unique.values()].sort((a, b) => b.periodEnd.localeCompare(a.periodEnd) || b.periodStart.localeCompare(a.periodStart));
}

function comparison(record: OutcomeRecord): BusinessOutcomeComparison {
  const direction = record.direction === "lower" ? -1 : 1;
  const targetIsComparable = record.kind !== "roi" || record.targetApproved === true;
  const target = targetIsComparable ? record.target : null;
  const variance = record.actual === null || target === null ? null : (record.actual - target) * direction;
  const movement = record.actual === null || record.baseline === null ? null : (record.actual - record.baseline) * direction;
  return {
    period: periodLabel(record),
    baseline: format(record.baseline, record.unit),
    target: record.kind === "roi" && !record.targetApproved
      ? record.target === null ? "No approved hurdle entered" : `${format(record.target, record.unit)} entered; not approved`
      : `${format(target, record.unit)}${record.kind === "roi" && target !== null ? " approved required return" : ""}`,
    current: `${format(record.actual, record.unit)}${record.actual !== null ? " recorded actual" : ""}`,
    variance: variance === null ? record.kind === "roi" && !record.targetApproved
      ? "Not calculable — required return hurdle not approved"
      : "Not calculable — actual and target entries are required"
      : `${signed(variance, record.unit)} ${variance < 0 ? "unfavorable" : variance > 0 ? "favorable" : "on target"} vs target`,
    varianceTone: variance === null ? "neutral" : tone(variance),
    note: [
      record.direction === "lower" ? "Lower is better; a positive variance is favorable." : "Higher is better; a positive variance is favorable.",
      movement === null ? "Baseline movement unavailable." : `${signed(movement, record.unit)} ${movement < 0 ? "unfavorable" : movement > 0 ? "favorable" : "unchanged"} vs baseline.`,
    ].join(" "),
  };
}

function recordRow(record: OutcomeRecord, original?: BusinessOutcomeRow): BusinessOutcomeRow {
  const compared = comparison(record);
  const target = record.kind === "roi" && !record.targetApproved ? null : record.target;
  const variance = record.actual === null || target === null ? null : (record.actual - target) * (record.direction === "lower" ? -1 : 1);
  return {
    id: record.subjectId,
    title: record.subjectName || original?.title || (record.subjectId === "portfolio" ? "Portfolio return" : record.subjectId),
    value: format(record.actual, record.unit),
    valueTone: variance === null ? "neutral" : tone(variance),
    target: target === null ? undefined : format(target, record.unit),
    href: original?.href || (record.kind === "goal" ? "/dashboard/okr" : record.subjectId === "portfolio" ? undefined : `/project/${encodeURIComponent(record.subjectId)}`),
    comparison: compared,
    source: { label: record.evidence, ...(record.evidenceUrl ? { href: record.evidenceUrl } : {}) },
    calculation: {
      formula: record.direction === "lower" ? "Target − recorded actual = favorable-direction variance" : "Recorded actual − target = favorable-direction variance",
      substitution: variance === null ? record.kind === "roi" && !record.targetApproved
        ? "No approved required-return hurdle; no target variance is calculated"
        : "Actual and target entries are required"
        : `${format(record.direction === "lower" ? target : record.actual, record.unit)} − ${format(record.direction === "lower" ? record.actual : target, record.unit)} = ${signed(variance, record.unit)}`,
      inputs: [
        { label: "Baseline", value: format(record.baseline, record.unit) },
        { label: record.kind === "roi" && !record.targetApproved ? "Unapproved return target" : "Period target", value: format(record.target, record.unit) },
        ...(record.kind === "roi" && record.targetApproved && record.targetApprovalReference
          ? [{ label: "Approval reference", value: record.targetApprovalReference }] : []),
        { label: "Recorded actual", value: format(record.actual, record.unit) },
      ],
    },
    children: original ? [{ ...original, id: `${original.id}-reference`, title: `${original.title} — original reference (not period actuals)` }] : undefined,
  };
}

function totalCard(card: BusinessOutcomeCard, records: OutcomeRecord[], period: OutcomePeriod): BusinessOutcomeCard {
  const unit = records[0].unit;
  const actualRecords = records.filter((r) => r.actual !== null && r.unit === unit);
  const matched = actualRecords.filter((r) => r.target !== null);
  const baselineMatched = matched.filter((r) => r.baseline !== null);
  const actual = actualRecords.reduce((sum, r) => sum + r.actual!, 0);
  const matchedActual = matched.reduce((sum, r) => sum + r.actual!, 0);
  const target = matched.reduce((sum, r) => sum + r.target!, 0);
  const baseline = baselineMatched.reduce((sum, r) => sum + r.baseline!, 0);
  const difference = matchedActual - target;
  const below = matched.filter((r) => r.actual! < r.target!).length;
  const completeBaseline = matched.length > 0 && baselineMatched.length === matched.length;
  return {
    ...card,
    value: actualRecords.length ? format(actual, unit) : "Awaiting entry",
    valueLabel: unit === "USD" ? "recorded benefits · matched records" : "recorded service interactions · matched records",
    detail: `Recorded outcomes for ${periodLabel(period)}. Totals use only records with both actual and target in the same period and unit. Original assumptions remain in each project's reference details.`,
    comparison: {
      period: periodLabel(period),
      baseline: completeBaseline ? format(baseline, unit) : "Incomplete for matched records",
      target: matched.length ? format(target, unit) : "No matched actual / target records",
      current: actualRecords.length ? format(actual, unit) : "Awaiting entry",
      variance: matched.length ? `${signed(difference, unit)} vs period target` : "Not calculable — comparable actual and target entries are required",
      varianceTone: matched.length ? tone(difference) : "neutral",
      note: `${actualRecords.length} of ${records.length} records have an actual; ${matched.length} have a same-period plan for variance comparison. Unreported projects are not estimated.`,
    },
    breakdown: [
      { label: "Matched records", value: `${matched.length}/${records.length}`, tone: "neutral" },
      { label: "Actuals recorded", value: `${actualRecords.length}/${records.length}`, tone: "neutral" },
      { label: "Below target", value: String(below), tone: below ? "warning" : "neutral" },
      { label: "Incomplete records", value: String(records.length - matched.length), tone: "neutral" },
    ],
    calculation: {
      formula: "Current total sums recorded actuals; variance compares only actuals with same-period targets",
      substitution: matched.length ? `${format(matchedActual, unit)} matched actual − ${format(target, unit)} target = ${signed(difference, unit)}` : "No comparable actual / target pairs",
      inputs: matched.map((r) => ({ label: r.subjectName || card.rows.find((row) => row.id === r.subjectId)?.title || r.subjectId, value: `${format(r.actual, unit)} actual / ${format(r.target, unit)} target` })),
    },
    rows: records.map((r) => recordRow(r, card.rows.find((row) => row.id === r.subjectId))),
  };
}

function roiCard(card: BusinessOutcomeCard, records: OutcomeRecord[], period: OutcomePeriod): BusinessOutcomeCard {
  const portfolio = records.find((r) => r.subjectId === "portfolio");
  const projectRecords = records.filter((r) => r.subjectId !== "portfolio");
  const comparable = projectRecords.filter((r) => r.targetApproved && r.actual !== null && r.target !== null);
  const below = comparable.filter((r) => r.actual! < r.target!).length;
  return {
    ...card,
    value: portfolio ? format(portfolio.actual, "%") : String(projectRecords.length),
    valueLabel: portfolio ? "recorded portfolio ROI" : "project return records",
    detail: `Recorded returns for ${periodLabel(period)}. Required returns are explicitly entered targets, not the break-even threshold. Project ROI percentages are not averaged into a portfolio return.`,
    comparison: portfolio ? comparison(portfolio) : {
      period: periodLabel(period),
      baseline: "Project-specific recorded baselines",
      target: "Project-specific required returns",
      current: "Portfolio actual is awaiting entry",
      variance: comparable.length
        ? `${below} of ${comparable.length} project returns below their approved required return`
        : "Not calculable — no actual / approved required-return pairs are available",
      varianceTone: below ? "negative" : "neutral",
      note: "No portfolio ROI is inferred from project percentages or from a different forecast period.",
    },
    breakdown: [
      { label: "Project return records", value: String(projectRecords.length), tone: "neutral" },
      { label: "Actuals with approved return", value: `${comparable.length}/${projectRecords.length}`, tone: "neutral" },
      { label: "Below required return", value: String(below), tone: below ? "warning" : "neutral" },
    ],
    calculation: portfolio ? recordRow(portfolio).calculation : {
      formula: "Compare each recorded ROI with its own required return; do not average percentages",
      inputs: [{ label: "Project records", value: String(projectRecords.length) }],
    },
    rows: records.map((r) => recordRow(r, card.rows.find((row) => row.id === r.subjectId))),
  };
}

function goalCard(card: BusinessOutcomeCard, records: OutcomeRecord[], period: OutcomePeriod): BusinessOutcomeCard {
  const originalById = new Map<string, BusinessOutcomeRow>();
  const parents = new Map<string, string>();
  for (const objective of card.rows) {
    originalById.set(objective.id, objective);
    for (const kr of objective.children || []) { originalById.set(kr.id, kr); parents.set(kr.id, objective.id); }
  }
  const eligible = records.filter((r) => r.baseline !== null && r.actual !== null && r.target !== null && r.baseline !== r.target
    && (r.direction === "lower" ? r.target < r.baseline : r.target > r.baseline));
  const objectiveProgress = new Map<string, number[]>();
  for (const record of eligible) {
    const progress = (record.actual! - record.baseline!) / (record.target! - record.baseline!) * 100;
    const parent = parents.get(record.subjectId) || record.subjectId;
    objectiveProgress.set(parent, [...(objectiveProgress.get(parent) || []), progress]);
  }
  const objectives = [...objectiveProgress.values()].map((values) => values.reduce((sum, v) => sum + v, 0) / values.length);
  const progress = objectives.length ? objectives.reduce((sum, v) => sum + v, 0) / objectives.length : null;
  const gap = progress === null ? null : progress - 100;
  return {
    ...card,
    value: format(progress, "%"),
    valueLabel: "recorded goal progress · matched records",
    detail: `Recorded key results for ${periodLabel(period)}. Eligible key results are averaged within each objective, then objectives equally weighted. Missing or zero-span baselines and inconsistent target directions are excluded; declines and overachievement are preserved.`,
    comparison: {
      period: periodLabel(period),
      baseline: "0% normalized progress — each key result has its own baseline",
      target: "100% of the recorded period targets",
      current: format(progress, "%"),
      variance: gap === null ? "Not calculable — complete baseline / actual / target evidence is required" : `${signed(gap, "%")} vs period target`,
      varianceTone: gap === null ? "neutral" : tone(gap),
      note: `${eligible.length} of ${records.length} recorded key results included across ${objectives.length} objectives.`,
    },
    breakdown: [
      { label: "Key results included", value: `${eligible.length}/${records.length}`, tone: "neutral" },
      { label: "Objectives included", value: String(objectives.length), tone: "neutral" },
    ],
    calculation: {
      formula: "Key result: (actual − baseline) ÷ (target − baseline) × 100; equal mean within objectives, then equal mean of objectives",
      substitution: progress === null ? "No eligible baseline / target / actual triples" : `(${objectives.map((v) => format(v, "%")).join(" + ")}) ÷ ${objectives.length} = ${format(progress, "%")}`,
      inputs: eligible.map((r) => ({ label: r.subjectName || originalById.get(r.subjectId)?.title || r.subjectId, value: `${format(r.baseline, r.unit)} baseline / ${format(r.actual, r.unit)} actual / ${format(r.target, r.unit)} target` })),
    },
    rows: records.map((r) => recordRow(r, originalById.get(r.subjectId))),
  };
}

/** Pure, read-only overlay. Never combines periods, tenants, units or ROI percentages. */
export function applyRecordedOutcomeEvidence(
  base: BusinessOutcomesResponse,
  records: OutcomeRecord[],
  period?: OutcomePeriod | null,
): BusinessOutcomesResponse {
  if (period === null) return base;
  const scoped = records.filter((r) => r.configId === base.configId);
  const selected = period || recordedOutcomePeriods(scoped)[0];
  if (!selected) return base;
  const matching = scoped.filter((r) => outcomePeriodKey(r) === outcomePeriodKey(selected));
  const kinds: Partial<Record<BusinessOutcomeId, OutcomeKind>> = {
    "business-benefits": "benefits", "business-customer-impact": "customer",
    "business-return": "roi", "business-goals": "goal",
  } as const;
  return {
    ...base,
    cards: base.cards.map((card) => {
      if (!kinds[card.id]) return card;
      const data = matching.filter((r) => r.kind === kinds[card.id]);
      if (!data.length) return {
        ...card, value: "Awaiting entry", valueLabel: "selected reporting period",
        detail: `No dated outcomes recorded for ${periodLabel(selected)}. Choose the original reference view to see model assumptions and undated source records.`,
        breakdown: [], rows: [],
        calculation: { formula: "No records for this period", inputs: [] },
        comparison: { period: periodLabel(selected), baseline: "Awaiting entry", target: "Awaiting entry", current: "Awaiting entry", variance: "Not calculable", varianceTone: "neutral" },
      };
      return card.id === "business-goals" ? goalCard(card, data, selected)
        : card.id === "business-return" ? roiCard(card, data, selected)
        : totalCard(card, data, selected);
    }),
  };
}