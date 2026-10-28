import { z } from "zod";

/**
 * Corrected, advisory-only Business Case evaluator (INN-404 / F06).
 *
 * Two parts:
 *  1. Pure, deterministic financial helpers — NPV, ROI and benefit/cost ratio
 *     kept as DISTINCT functions and fields (never conflated), plus budget-burn/
 *     progress-gap and a forecast-scenario value. Every helper returns `null`
 *     when inputs are insufficient — an unknown input is NEVER silently turned
 *     into 0 or "On Track".
 *  2. A strict, versioned output schema mirroring shared/businessCaseDiscovery.ts
 *     and shared/opportunityGatekeeper.ts. It is advisory only: there is NO field
 *     that could approve, reject, advance a stage, sign off, or write a
 *     Finance-validated/realized value, and `.strict()` rejects any such field.
 *     Formal decisions belong to authorized people in the VRO Action Inbox.
 *
 * The 10x ROI and 2-percentage-point combined-ratio figures are **configurable
 * review triggers**, not approved actuarial policy and not auto-rejection.
 */

export const BUSINESS_CASE_EVALUATOR_SKILL_ID = "business-case-evaluator" as const;

export const BUSINESS_CASE_EVALUATOR_OUTPUT_VERSION = 1 as const;

// ---------------------------------------------------------------------------
// Deterministic financial helpers (pure; null = not computable / unknown)
// ---------------------------------------------------------------------------

/**
 * Net present value of period cash flows. `cashFlows[t]` is the net cash flow at
 * the end of period t (t = 0 undiscounted), discounted by (1 + rate)^t — the same
 * convention as calculateAllianzScenario. Returns null for empty input, a rate of
 * -1 or below, or any non-finite value (never 0 as a stand-in for "unknown").
 */
export function npv(cashFlows: number[], discountRate: number): number | null {
  if (!Array.isArray(cashFlows) || cashFlows.length === 0) return null;
  if (!Number.isFinite(discountRate) || discountRate <= -1) return null;
  if (cashFlows.some(cf => !Number.isFinite(cf))) return null;
  return cashFlows.reduce((sum, cf, t) => sum + cf / (1 + discountRate) ** t, 0);
}

/** Return on investment as a fraction: (totalBenefit − totalCost) / totalCost. Distinct from NPV and BCR. Null when cost is not a positive finite number. */
export function roi(totalBenefit: number, totalCost: number): number | null {
  if (!Number.isFinite(totalBenefit) || !Number.isFinite(totalCost) || totalCost <= 0) return null;
  return (totalBenefit - totalCost) / totalCost;
}

/** Benefit/cost ratio: totalBenefit / totalCost. Distinct from ROI and NPV. Null when cost is not a positive finite number. */
export function benefitCostRatio(totalBenefit: number, totalCost: number): number | null {
  if (!Number.isFinite(totalBenefit) || !Number.isFinite(totalCost) || totalCost <= 0) return null;
  return totalBenefit / totalCost;
}

export interface BudgetProgressInput {
  approvedBudget?: number | null;
  actualSpend?: number | null;
  progressPct?: number | null;
}
export interface BudgetProgressResult {
  burnPct: number | null;
  progressPct: number | null;
  gapPct: number | null;
  thresholdPct: number;
  unit: "percentage_points";
  status: "unknown" | "on_track" | "review";
  interpretation: string;
}

/**
 * Budget-burn vs progress gap. Denominators are explicit: burn = actualSpend /
 * approvedBudget, progress = percent complete; gap = burn − progress in
 * percentage points. `thresholdPct` is a PROPOSED, configurable review trigger
 * (default 15pp), not approved policy. If either input is missing/invalid the
 * status is "unknown" — never "on_track".
 */
export function budgetProgressGap(input: BudgetProgressInput, thresholdPct = 15): BudgetProgressResult {
  const approved = input.approvedBudget;
  const spend = input.actualSpend;
  const progress = input.progressPct;
  const burnPct = Number.isFinite(approved as number) && (approved as number) > 0 &&
    Number.isFinite(spend as number) && (spend as number) >= 0
    ? (spend as number) / (approved as number) * 100
    : null;
  const progressPct = Number.isFinite(progress as number) && (progress as number) >= 0 && (progress as number) <= 100
    ? (progress as number)
    : null;
  const gapPct = burnPct !== null && progressPct !== null ? burnPct - progressPct : null;
  let status: BudgetProgressResult["status"];
  let interpretation: string;
  if (gapPct === null) {
    status = "unknown";
    interpretation = "Insufficient inputs to compute a budget-burn vs progress gap; not assumed On Track.";
  } else if (gapPct > thresholdPct) {
    status = "review";
    interpretation = `Spend is ${gapPct.toFixed(1)}pp ahead of delivery progress (> ${thresholdPct}pp proposed trigger); flag for human review.`;
  } else {
    status = "on_track";
    interpretation = `Spend-to-progress gap is ${gapPct.toFixed(1)}pp, within the ${thresholdPct}pp proposed trigger.`;
  }
  return { burnPct, progressPct, gapPct, thresholdPct, unit: "percentage_points", status, interpretation };
}

export interface ForecastScenarioInput {
  targetValue?: number | null;
  progressPct?: number | null;
  healthMultiplier?: number | null;
}
export interface ForecastScenarioResult {
  label: "forecast-scenario";
  realized: false;
  targetValue: number;
  progressPct: number;
  healthMultiplier: number;
  modeledValue: number;
}

/**
 * target × progress × health, returned explicitly as a forecast scenario that is
 * NOT realized value and must never be written to an actual/realized field.
 * Returns null if any input is missing/out of range (no silent zero).
 */
export function forecastScenarioValue(input: ForecastScenarioInput): ForecastScenarioResult | null {
  const { targetValue, progressPct, healthMultiplier } = input;
  if (!Number.isFinite(targetValue as number)) return null;
  if (!Number.isFinite(progressPct as number) || (progressPct as number) < 0 || (progressPct as number) > 100) return null;
  if (!Number.isFinite(healthMultiplier as number) || (healthMultiplier as number) < 0 || (healthMultiplier as number) > 1) return null;
  const modeledValue = (targetValue as number) * ((progressPct as number) / 100) * (healthMultiplier as number);
  return {
    label: "forecast-scenario",
    realized: false,
    targetValue: targetValue as number,
    progressPct: progressPct as number,
    healthMultiplier: healthMultiplier as number,
    modeledValue,
  };
}

// ---------------------------------------------------------------------------
// Output contract — completeness fields
// ---------------------------------------------------------------------------

export const businessCaseCompletenessField = z.enum([
  "currency",
  "period",
  "cashFlow",
  "baseline",
  "kpi",
  "evidence",
]);
/** present — a usable value; missing — not provided; invalid — provided but unusable (wrong type/range). */
export const businessCaseCompletenessState = z.enum(["present", "missing", "invalid"]);

const sourceReferenceOutput = z.string().trim().min(1).max(300);

// ---------------------------------------------------------------------------
// Transport (model) schema — loose, no array bounds.
// ---------------------------------------------------------------------------

const financialFindingsModel = z.object({
  // Three distinct measures; null means "not computable from supplied inputs".
  npv: z.number().nullable(),
  roi: z.number().nullable(),
  benefitCostRatio: z.number().nullable(),
  discountRate: z.number(),
  basis: z.string(),
}).strict();

const reviewTriggerModel = z.object({
  kind: z.enum(["roi_above_threshold", "combined_ratio_impact_above_threshold", "budget_progress_gap", "other"]),
  threshold: z.number(),
  observed: z.number().nullable(),
  action: z.literal("flag_for_review"),
  note: z.string(),
}).strict();

export const businessCaseEvaluatorModelSchema = z.object({
  schemaVersion: z.literal(BUSINESS_CASE_EVALUATOR_OUTPUT_VERSION),
  authority: z.literal("advisory-only"),
  summary: z.string(),
  completeness: z.array(z.object({
    field: businessCaseCompletenessField,
    state: businessCaseCompletenessState,
    evidence: z.array(z.string()),
  }).strict()),
  financials: financialFindingsModel,
  forecastScenario: z.object({
    label: z.literal("forecast-scenario"),
    realized: z.literal(false),
    targetValue: z.number(),
    progressPct: z.number(),
    healthMultiplier: z.number(),
    modeledValue: z.number(),
  }).strict().nullable(),
  budgetProgress: z.object({
    burnPct: z.number().nullable(),
    progressPct: z.number().nullable(),
    gapPct: z.number().nullable(),
    thresholdPct: z.number(),
    unit: z.literal("percentage_points"),
    status: z.enum(["unknown", "on_track", "review"]),
    interpretation: z.string(),
  }).strict(),
  reviewTriggers: z.array(reviewTriggerModel),
  riskNotes: z.array(z.string()),
  uncertainties: z.array(z.string()),
}).strict();

// ---------------------------------------------------------------------------
// Acceptance (output) schema — strict + bounded.
// ---------------------------------------------------------------------------

const financialFindingsOutput = z.object({
  npv: z.number().nullable(),
  roi: z.number().nullable(),
  benefitCostRatio: z.number().nullable(),
  discountRate: z.number().min(0).max(1),
  basis: z.string().trim().min(8).max(600),
}).strict();

const reviewTriggerOutput = z.object({
  kind: z.enum(["roi_above_threshold", "combined_ratio_impact_above_threshold", "budget_progress_gap", "other"]),
  threshold: z.number().finite(),
  observed: z.number().finite().nullable(),
  // Advisory only — a trigger can only flag for human review, never reject.
  action: z.literal("flag_for_review"),
  note: z.string().trim().min(8).max(600),
}).strict();

export const businessCaseEvaluatorOutputSchema = z.object({
  schemaVersion: z.literal(BUSINESS_CASE_EVALUATOR_OUTPUT_VERSION),
  authority: z.literal("advisory-only"),
  // Grounded two-sentence summary, not a sign-off.
  summary: z.string().trim().min(8).max(600),
  completeness: z.array(z.object({
    field: businessCaseCompletenessField,
    state: businessCaseCompletenessState,
    evidence: z.array(sourceReferenceOutput).max(8),
  }).strict()).max(6),
  financials: financialFindingsOutput,
  forecastScenario: z.object({
    label: z.literal("forecast-scenario"),
    realized: z.literal(false),
    targetValue: z.number().finite(),
    progressPct: z.number().min(0).max(100),
    healthMultiplier: z.number().min(0).max(1),
    modeledValue: z.number().finite(),
  }).strict().nullable(),
  budgetProgress: z.object({
    burnPct: z.number().finite().nullable(),
    progressPct: z.number().min(0).max(100).nullable(),
    gapPct: z.number().finite().nullable(),
    thresholdPct: z.number().finite(),
    unit: z.literal("percentage_points"),
    status: z.enum(["unknown", "on_track", "review"]),
    interpretation: z.string().trim().min(8).max(600),
  }).strict(),
  reviewTriggers: z.array(reviewTriggerOutput).max(12),
  riskNotes: z.array(z.string().trim().min(8).max(600)).max(12),
  uncertainties: z.array(z.string().trim().min(8).max(600)).max(12),
}).strict().superRefine((output, ctx) => {
  // Each completeness field may appear at most once.
  const seen = new Set<string>();
  for (const c of output.completeness) {
    if (seen.has(c.field)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["completeness"], message: `Duplicate completeness entry for "${c.field}".` });
    }
    seen.add(c.field);
  }
});

export type BusinessCaseEvaluatorOutput = z.infer<typeof businessCaseEvaluatorOutputSchema>;
