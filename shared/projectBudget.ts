import { formatCompactCurrency } from "./compactCurrency";

import { getProjectStatus } from "./projectStatus";

/** Monetary aggregation requires both an explicit currency and scale. No FX. */
export interface ProjectBudgetInput {
  id?: string;
  budgetTotal?: unknown;
  budgetSpent?: unknown;
  budgetUnit?: unknown;
}

export function parseBudgetNumber(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

export function normalizeProjectBudget(project: ProjectBudgetInput) {
  const rawTotal = parseBudgetNumber(project.budgetTotal);
  const rawSpent = parseBudgetNumber(project.budgetSpent);
  const unit = typeof project.budgetUnit === "string" ? project.budgetUnit.trim() : "";
  // Currency alone does not establish whether legacy records are base units or millions.
  const canonicalUnit = unit.replace(/\bbase\s+units?\b/i, "units").replace(/^(units?|k|thousands?|m|mn|millions?|b|bn|billions?)\s+([A-Z]{3})$/i, "$2 $1");
  const match = /^(USD|EUR|GBP|JPY|INR|CAD|AUD|CHF|CNY|SGD|HKD|NZD|ZAR|BRL|AED|SAR|\$|€|£|¥|₹)\s*(units?|k|thousands?|m|mn|millions?|b|bn|billions?)$/i.exec(canonicalUnit);
  const symbols: Record<string, string> = { "$": "USD", "€": "EUR", "£": "GBP", "₹": "INR" };
  const token = match?.[1].toUpperCase();
  const currency = token ? symbols[token] ?? (/^[A-Z]{3}$/.test(token) ? token : null) : null;
  const scale = match?.[2].toLowerCase();
  const multiplier = scale && /^(m|mn|million)/.test(scale) ? 1e6
    : scale && /^(b|bn|billion)/.test(scale) ? 1e9
    : scale && /^(k|thousand)/.test(scale) ? 1e3 : 1;
  const reason = !match ? "Currency or scale not explicit" : !currency ? "Ambiguous currency" : null;
  const scaled = (value: number | null) => value !== null && !reason && Number.isFinite(value * multiplier) ? value * multiplier : null;
  return {
    total: scaled(rawTotal), spent: scaled(rawSpent), currency, unit, reason,
    utilizationPct: rawTotal !== null && rawTotal > 0 && rawSpent !== null
      && Number.isFinite(rawSpent / rawTotal * 100) ? rawSpent / rawTotal * 100 : null,
  };
}

export function aggregateProjectBudgets(projects: ProjectBudgetInput[], requiredFields: "both" | "total" = "both") {
  const byCurrency: Record<string, { total: number | null; spent: number | null; totalCount: number; spentCount: number; pairedCount: number; utilizationPct: number | null }> = {};
  const excluded: { id: string; reason: string }[] = [];
  const pairs: Record<string, { total: number; spent: number }> = {};
  projects.forEach((project, index) => {
    const budget = normalizeProjectBudget(project);
    if (budget.reason || !budget.currency || (budget.total === null && budget.spent === null)) {
      excluded.push({ id: project.id ?? String(index), reason: budget.reason ?? "Missing or invalid amounts" });
      return;
    }
    const group = byCurrency[budget.currency] ??= { total: null, spent: null, totalCount: 0, spentCount: 0, pairedCount: 0, utilizationPct: null };
    if (!Number.isFinite((group.total ?? 0) + (budget.total ?? 0)) || !Number.isFinite((group.spent ?? 0) + (budget.spent ?? 0))) {
      excluded.push({ id: project.id ?? String(index), reason: "Amount exceeds finite numeric range" });
      return;
    }
    if (budget.total !== null) { group.total = (group.total ?? 0) + budget.total; group.totalCount++; }
    if (budget.spent !== null) { group.spent = (group.spent ?? 0) + budget.spent; group.spentCount++; }
    if (budget.total === null || (requiredFields === "both" && budget.spent === null)) excluded.push({ id: project.id ?? String(index), reason: requiredFields === "total" ? "Missing budget amount" : "Incomplete budget/spending pair" });
    if (budget.total !== null && budget.total > 0 && budget.spent !== null) {
      const pair = pairs[budget.currency] ??= { total: 0, spent: 0 };
      pair.total += budget.total; pair.spent += budget.spent; group.pairedCount++;
      const utilization = pair.spent / pair.total * 100;
      group.utilizationPct = Number.isFinite(utilization) ? utilization : null;
    }
  });
  // Preserve small fractional amounts without exposing binary summation noise.
  const clean = (value: number) => {
    const rounded = Number(value.toPrecision(15));
    return Number.isFinite(rounded) ? rounded : value;
  };
  for (const group of Object.values(byCurrency)) {
    if (group.total !== null) group.total = clean(group.total);
    if (group.spent !== null) group.spent = clean(group.spent);
  }
  const currencies = Object.keys(byCurrency);
  const currency = currencies.length === 1 ? currencies[0] : null;
  const complete = currency !== null && excluded.length === 0;
  const utilizations = projects.map(project => normalizeProjectBudget(project).utilizationPct)
    .filter((value): value is number => value !== null);
  // Divide before summing to avoid overflow; this is unweighted, not monetary.
  const averageProjectUtilizationPct = utilizations.length
    ? utilizations.reduce((sum, value) => sum + value / utilizations.length, 0) : null;
  return {
    byCurrency, excluded, totalRecords: projects.length, currency,
    averageProjectUtilizationPct, utilizationProjectCount: utilizations.length,
    totalBudget: complete ? byCurrency[currency].total : null,
    totalSpent: complete && byCurrency[currency].spentCount === projects.length ? byCurrency[currency].spent : null,
    utilizationPct: complete && byCurrency[currency].spentCount === projects.length ? byCurrency[currency].utilizationPct : null,
  };
}

export function formatProjectUtilization(aggregate: ReturnType<typeof aggregateProjectBudgets>): string {
  return `Average project utilization (unweighted, not portfolio consumption): ${
    aggregate.averageProjectUtilizationPct === null ? "Awaiting entry" : `${aggregate.averageProjectUtilizationPct.toFixed(1)}%`
  } (${aggregate.utilizationProjectCount}/${aggregate.totalRecords} projects with a positive budget and recorded spending)`;
}

/** Estimated epic cost is a budget-at-risk measure, not realized loss/spending. */
export function aggregateAtRiskEpicBudgets(epics: { id?: string; status?: unknown; estimatedCost?: unknown; budgetUnit?: unknown }[]) {
  const atRisk = epics.filter(epic => ["amber", "red"].includes(getProjectStatus(epic.status).tone));
  const budgetSummary = aggregateProjectBudgets(atRisk.map(epic => ({
    id: epic.id, budgetTotal: epic.estimatedCost, budgetUnit: epic.budgetUnit,
  })), "total");
  return { amount: budgetSummary.totalBudget, count: atRisk.length, budgetSummary };
}

export function formatBudgetAggregate(
  aggregate: ReturnType<typeof aggregateProjectBudgets>,
  field: "total" | "spent" = "total",
  options: { compactCurrency?: boolean } = {},
): string {
  const groups = Object.entries(aggregate.byCurrency).map(([currency, values]) =>
    `${values[field] === null
      ? `${currency} amount pending`
      : formatCompactCurrency(values[field]!, currency, "en-US")} (${values[field === "total" ? "totalCount" : "spentCount"]}/${aggregate.totalRecords} records)`);
  return `${groups.join("; ") || "Awaiting entry"}${aggregate.excluded.length ? `; ${aggregate.excluded.length} records excluded or incomplete (unknown units or amounts)` : ""}`;
}

/** Display-only cleanup; stored units and aggregation eligibility remain unchanged. */
export function budgetUnitDisplayLabel(unit: unknown): string {
  return typeof unit === "string"
    ? unit.replace(/\s*\((?:illustrative;\s*not company-reported|currency or scale not established)\)/gi, "").trim()
    : "";
}

export function formatRecordedBudget(value: unknown, unit: unknown): string {
  const number = parseBudgetNumber(value);
  if (number === null) return "Awaiting entry";
  const recordedUnit = budgetUnitDisplayLabel(unit);
  const normalized = normalizeProjectBudget({ budgetTotal: number, budgetUnit: recordedUnit });
  const display = !normalized.reason && normalized.currency && normalized.total !== null
    ? formatCompactCurrency(normalized.total, normalized.currency, "en-US")
    : `${number.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${recordedUnit || "(unit unspecified)"}`;
  return display;
}