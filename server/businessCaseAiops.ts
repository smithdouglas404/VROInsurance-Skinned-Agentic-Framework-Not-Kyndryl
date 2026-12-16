// Task #26 — AIOps Intelligence on Business Cases.
//
// Pure, deterministic computation of an "operational risk" view for a single
// business case. Reads (within one tenant) the AIOps tables seeded by Task #20
// (services, incidents, deploy_gates) and the project portfolio. No writes.
//
// Linkage strategy (in order of preference):
//   1. business_cases.linked_projects[] holds project NAMES (legacy).
//   2. Resolve those names to project IDs within the same configId
//      (case-insensitive, trimmed).
//   3. Pull services whose `service.projectId` matches a linked project, OR
//      whose `service.name` matches a linked project name (heuristic — some
//      services were registered against the project name, not the project id).
//   4. Pull incidents/deploy_gates that reference those services.
//
// Fallback (when no service rows match — a real condition for several demo
// tenants whose observability data was misfiled under blast-dlg-* configIds):
// derive a "portfolio-modeled" risk view from project status/predictability/
// flow_efficiency so the panel still renders something honest. The response
// is tagged `source: 'portfolio-modeled'` so the UI can label it accurately.

import type {
  Project,
  Service,
  Incident,
  DeployGate,
  BusinessCase,
  BusinessCaseAiops,
  BusinessCaseAiopsCitation,
} from '@shared/schema';
import { generateObject } from 'ai';
import { getAnthropic } from './aiModels';
import { z } from 'zod';
import {
  BUSINESS_CASE_EVALUATOR_OUTPUT_VERSION,
  businessCaseEvaluatorOutputSchema,
  npv,
  roi,
  benefitCostRatio,
  budgetProgressGap,
  forecastScenarioValue,
  type BusinessCaseEvaluatorOutput,
} from '@shared/businessCaseEvaluator';
import { calculateCaseFinancials, type BusinessCaseFinancials } from '@shared/businessCaseLifecycle';

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const SPARKLINE_WEEKS = 12;

interface ComputeInput {
  businessCaseId: string;
  linkedProjectNames: string[];
  projects: Project[];
  services: Service[];
  incidents: Incident[];
  deployGates: DeployGate[];
  // Optional cached LLM estimate (used when no telemetry/portfolio data matches).
  llmEstimate?: LlmOpsRiskEstimate | null;
}

// ────────────────────────────────────────────────────────────────────────────
// LLM-grounded operational-risk estimator.
//
// Used only as a LAST-RESORT fallback when a business case has neither matching
// services (Path A) nor matching projects in the portfolio (Path B/C). Instead
// of returning a meaningless score of 0, we ask Claude to reason about what
// operational risk a project of this kind would typically carry, based on the
// business case's category, theme, regulatory context, and named (but
// unmatched) linked-project intentions. The result is persisted to
// business_cases.aiops_llm_estimate so subsequent reads are instant.
// ────────────────────────────────────────────────────────────────────────────

// Schema is intentionally lenient (no min/max on numbers, optional fields with
// defaults) — Claude reliably returns sensible numbers but occasionally drifts
// outside narrow ranges. We clamp post-hoc in `estimateOpsRiskWithLlm`.
const LlmEstimateSchema = z.object({
  operationalRiskScore: z.number(),
  verdict: z.enum(['proceed', 're-evaluate', 'redesign']).catch('re-evaluate'),
  sev1Count: z.number().optional().default(0),
  sev2Count: z.number().optional().default(0),
  sev3Count: z.number().optional().default(0),
  blockedDeployRate: z.number().optional().default(0),
  sloBreaches: z.number().optional().default(0),
  sloHeadroom: z.number().optional().default(0.3),
  feasibility: z.enum(['feasible', 'tight', 'infeasible']).catch('tight'),
  drivers: z.array(z.string()).optional().default([]),
  rationale: z.string().optional().default(''),
  capacityMultiplier: z.number().optional().default(1.2),
});

// Batch (comparative) schema — Claude scores ALL eligible cases in one call so
// it can differentiate them relative to each other instead of anchoring every
// case at the bucket midpoint (the failure mode that produced 58/58/58/72/72).
const LlmBatchItemSchema = z.object({
  businessCaseId: z.string(),
  operationalRiskScore: z.number(),
  verdict: z.enum(['proceed', 're-evaluate', 'redesign']).catch('re-evaluate'),
  sev1Count: z.number().optional().default(0),
  sev2Count: z.number().optional().default(0),
  sev3Count: z.number().optional().default(0),
  blockedDeployRate: z.number().optional().default(0),
  sloBreaches: z.number().optional().default(0),
  sloHeadroom: z.number().optional().default(0.3),
  feasibility: z.enum(['feasible', 'tight', 'infeasible']).catch('tight'),
  drivers: z.array(z.string()).optional().default([]),
  rationale: z.string().optional().default(''),
  capacityMultiplier: z.number().optional().default(1.2),
});
const LlmBatchSchema = z.object({
  estimates: z.array(LlmBatchItemSchema),
});

export type LlmOpsRiskEstimate = z.infer<typeof LlmEstimateSchema> & {
  modelUsed: string;
  estimatedAt: string;
};

function getAnthropicClient() {
  return getAnthropic();
}

const ESTIMATE_MODEL = 'claude-haiku-4-5';

export async function estimateOpsRiskWithLlm(
  bc: Pick<BusinessCase, 'id' | 'name' | 'description' | 'category' | 'divisionName' | 'investment' | 'riskLevel' | 'regulatoryImpact' | 'linkedProjects' | 'healthFlags' | 'governanceStage'>,
  companyName?: string,
): Promise<LlmOpsRiskEstimate> {
  const linkedNames = Array.isArray(bc.linkedProjects)
    ? (bc.linkedProjects as unknown[]).filter((x): x is string => typeof x === 'string')
    : [];
  const flags = Array.isArray(bc.healthFlags)
    ? (bc.healthFlags as unknown[]).filter((x): x is string => typeof x === 'string')
    : [];

  const prompt = [
    `You are an operational-risk analyst for an enterprise PPM platform.`,
    companyName ? `Company: ${companyName}` : null,
    `Estimate the operational risk a project of this profile would typically carry over a 90-day window, drawing on industry experience with comparable initiatives.`,
    ``,
    `BUSINESS CASE:`,
    `- Name: ${bc.name}`,
    bc.description ? `- Description: ${bc.description}` : null,
    bc.category ? `- Category: ${bc.category}` : null,
    bc.divisionName ? `- Business unit: ${bc.divisionName}` : null,
    bc.investment ? `- Investment size: ${bc.investment}` : null,
    bc.riskLevel ? `- Self-reported risk level: ${bc.riskLevel}` : null,
    bc.regulatoryImpact ? `- Regulatory impact: ${bc.regulatoryImpact}` : null,
    bc.governanceStage ? `- Governance stage: ${bc.governanceStage}` : null,
    flags.length ? `- Health flags: ${flags.join(', ')}` : null,
    linkedNames.length ? `- Linked initiatives (named, but not yet wired into telemetry): ${linkedNames.join('; ')}` : null,
    ``,
    `Score the operational risk on a 0–100 scale where:`,
    `  - 0–29  → 'proceed' (low op risk, healthy delivery profile expected)`,
    `  - 30–64 → 're-evaluate' (material op risk; tighten deploy gates, add SRE coverage, watch SLOs)`,
    `  - 65–100 → 'redesign' (severe op risk; the operating model itself needs rework before proceeding)`,
    ``,
    `Calibrate against typical 90-day signals for similar projects:`,
    `  - sev1Count: number of customer-impacting Sev-1 incidents you'd expect`,
    `  - sev2Count, sev3Count: lower-severity incidents`,
    `  - blockedDeployRate: 0..1, share of deploys held/blocked at the gate`,
    `  - sloBreaches: number of services likely to breach SLO at any point in the window`,
    `  - sloHeadroom: 0..1 estimate of remaining error/latency budget on the tightest service`,
    `  - feasibility: 'feasible' if SRE/platform headroom comfortably covers the work, 'tight' if it just fits, 'infeasible' if delivery would saturate capacity`,
    `  - capacityMultiplier: 1.0..2.0 — how much extra platform/SRE capacity this project will consume vs steady-state`,
    `  - drivers: 2–5 short bullet phrases naming the specific operational concerns (regulatory windows, integration fan-out, GenAI hallucination blast radius, multi-tenant data isolation, third-party SLA risk, etc.)`,
    `  - rationale: one paragraph explaining the score grounded in industry experience with this kind of initiative`,
    ``,
    `Return ONLY structured JSON matching the schema. Be specific to THIS business case — do not return generic averages.`,
  ].filter(Boolean).join('\n');

  const result = await generateObject({
    model: getAnthropicClient()(ESTIMATE_MODEL),
    schema: LlmEstimateSchema,
    prompt,
    maxOutputTokens: 1500,
    providerOptions: {
      anthropic: { structuredOutputMode: 'jsonTool' },
    },
  });

  // Post-hoc clamp + sane defaults so downstream consumers always see a
  // well-formed estimate even if Claude drifted slightly out of range.
  const o = result.object;
  const score = clamp(Math.round(o.operationalRiskScore), 0, 100);
  const verdict: BusinessCaseAiops['selection']['verdict'] =
    o.verdict ?? (score >= 65 ? 'redesign' : score >= 30 ? 're-evaluate' : 'proceed');
  const drivers = (o.drivers && o.drivers.length > 0) ? o.drivers.slice(0, 6) : [
    'LLM-estimated operational risk for a project of this profile (no portfolio telemetry available)',
  ];
  return {
    operationalRiskScore: score,
    verdict,
    sev1Count: Math.max(0, Math.round(o.sev1Count ?? 0)),
    sev2Count: Math.max(0, Math.round(o.sev2Count ?? 0)),
    sev3Count: Math.max(0, Math.round(o.sev3Count ?? 0)),
    blockedDeployRate: clamp01(o.blockedDeployRate ?? 0),
    sloBreaches: Math.max(0, Math.round(o.sloBreaches ?? 0)),
    sloHeadroom: clamp01(o.sloHeadroom ?? 0.3),
    feasibility: o.feasibility,
    drivers,
    rationale: o.rationale || `LLM-estimated risk: ${score}/100 (${verdict})`,
    capacityMultiplier: Math.max(1, Math.min(2, o.capacityMultiplier ?? 1.2)),
    modelUsed: ESTIMATE_MODEL,
    estimatedAt: new Date().toISOString(),
  };
}

// ────────────────────────────────────────────────────────────────────────────
// COMPARATIVE batch estimator — preferred path. Scores every eligible case in
// a single LLM call so the model can spread scores across the 0-100 range
// instead of anchoring each isolated call at the bucket midpoint. The prompt
// explicitly forbids clustering and round multiples.
// ────────────────────────────────────────────────────────────────────────────
type BatchInput = Pick<BusinessCase, 'id' | 'name' | 'description' | 'category' | 'divisionName' | 'investment' | 'riskLevel' | 'regulatoryImpact' | 'linkedProjects' | 'healthFlags' | 'governanceStage'>;

export async function estimateOpsRiskBatch(
  cases: BatchInput[],
  companyName?: string,
): Promise<Map<string, LlmOpsRiskEstimate>> {
  if (cases.length === 0) return new Map();

  const caseBlocks = cases.map((bc, i) => {
    const linkedNames = Array.isArray(bc.linkedProjects)
      ? (bc.linkedProjects as unknown[]).filter((x): x is string => typeof x === 'string')
      : [];
    const flags = Array.isArray(bc.healthFlags)
      ? (bc.healthFlags as unknown[]).filter((x): x is string => typeof x === 'string')
      : [];
    return [
      `--- CASE ${i + 1} ---`,
      `id: ${bc.id}`,
      `name: ${bc.name}`,
      bc.description ? `description: ${bc.description}` : null,
      bc.category ? `category: ${bc.category}` : null,
      bc.divisionName ? `business_unit: ${bc.divisionName}` : null,
      bc.investment ? `investment: ${bc.investment}` : null,
      bc.riskLevel ? `self_reported_risk: ${bc.riskLevel}` : null,
      bc.regulatoryImpact ? `regulatory_impact: ${bc.regulatoryImpact}` : null,
      bc.governanceStage ? `governance_stage: ${bc.governanceStage}` : null,
      flags.length ? `health_flags: ${flags.join(', ')}` : null,
      linkedNames.length ? `linked_initiatives: ${linkedNames.join('; ')}` : null,
    ].filter(Boolean).join('\n');
  }).join('\n\n');

  const prompt = [
    `You are a senior operational-risk analyst scoring a portfolio of business cases for ${companyName ?? 'an enterprise'}.`,
    `You will score ALL ${cases.length} cases below in a single comparative pass — they are competing for the same operational capacity, so your scores must spread across the 0–100 range to reflect REAL relative differences.`,
    ``,
    `SCORING SCALE (use the FULL range — do NOT cluster):`,
    `  0–25  proceed       — boring, well-understood work; SRE/platform headroom is comfortable.`,
    `  26–45 proceed/early — material but routine ops complexity (single-region, mature tech).`,
    `  46–60 re-evaluate   — moderate ops complexity (multi-system integration, single regulator).`,
    `  61–75 redesign      — high ops risk (multi-jurisdiction, GenAI hallucination blast, capital-treatment gates, novel data flows).`,
    `  76–95 redesign      — severe ops risk (multi-regulator + novel + cross-border + acquisition integration).`,
    `  96–100 redesign     — extreme (national-scale customer impact + multiple Sev-1 patterns expected).`,
    ``,
    `HARD RULES — failure to follow these means your output is invalid:`,
    `  1. NO TWO CASES may receive the same operationalRiskScore. Spread them out.`,
    `  2. The spread between the lowest and highest score MUST be at least 30 points.`,
    `  3. AVOID round multiples of 5 (50, 55, 60, 65, 70, 75) unless rigorously justified — prefer numbers like 47, 52, 58, 63, 71, 79, 84.`,
    `  4. Each case's score must be specifically defensible from its own attributes — not a generic average for its category.`,
    `  5. The drivers[] array MUST cite at least one specific attribute of THIS case (regulator, jurisdiction count, technology, fan-out count, capital treatment, etc.) — not generic platitudes.`,
    ``,
    `DIFFERENTIATING SIGNALS to consider per case:`,
    `  - Number of distinct regulators / jurisdictions (1 = lower, 4+ = much higher)`,
    `  - Investment size relative to division capacity (small = lower delivery risk, mega = higher coordination risk)`,
    `  - Technology novelty (vendor SaaS = lower, custom GenAI = much higher)`,
    `  - Customer-facing vs back-office (back-office failures contained, customer-facing failures escalate)`,
    `  - Acquisition / consolidation dependency (M&A integration windows compress timelines and add data-migration risk)`,
    `  - Capital / treasury / actuarial validation gates (these add hard regulatory pre-approval cycles)`,
    `  - Distribution complexity (national vs regional vs single-channel)`,
    `  - Data sensitivity (PII / health / financial / cross-border transfer)`,
    ``,
    `For EACH case also estimate over a typical 90-day window:`,
    `  - sev1Count, sev2Count, sev3Count: realistic incident counts (vary widely by case profile)`,
    `  - blockedDeployRate: 0..1`,
    `  - sloBreaches: number of services likely to breach SLO`,
    `  - sloHeadroom: 0..1 (remaining error/latency budget on tightest service)`,
    `  - feasibility: 'feasible' | 'tight' | 'infeasible'`,
    `  - capacityMultiplier: 1.0..2.0`,
    `  - drivers: 2–5 specific bullet phrases citing THIS case's attributes`,
    `  - rationale: one paragraph grounded in industry experience with this exact kind of initiative at this scale`,
    ``,
    `BUSINESS CASES TO SCORE:`,
    ``,
    caseBlocks,
    ``,
    `Return ONE estimate per case, keyed by businessCaseId. Verify your output: every score must be unique, span at least 30 points, and avoid round multiples of 5 where possible.`,
  ].join('\n');

  const result = await generateObject({
    model: getAnthropicClient()(ESTIMATE_MODEL),
    schema: LlmBatchSchema,
    prompt,
    maxOutputTokens: 8000,
    providerOptions: {
      anthropic: { structuredOutputMode: 'jsonTool' },
    },
  });

  const now = new Date().toISOString();
  const out = new Map<string, LlmOpsRiskEstimate>();
  for (const item of result.object.estimates) {
    const score = clamp(Math.round(item.operationalRiskScore), 0, 100);
    const verdict: BusinessCaseAiops['selection']['verdict'] =
      item.verdict ?? (score >= 65 ? 'redesign' : score >= 30 ? 're-evaluate' : 'proceed');
    const drivers = (item.drivers && item.drivers.length > 0) ? item.drivers.slice(0, 6) : [
      'LLM-estimated operational risk for a project of this profile',
    ];
    out.set(item.businessCaseId, {
      operationalRiskScore: score,
      verdict,
      sev1Count: Math.max(0, Math.round(item.sev1Count ?? 0)),
      sev2Count: Math.max(0, Math.round(item.sev2Count ?? 0)),
      sev3Count: Math.max(0, Math.round(item.sev3Count ?? 0)),
      blockedDeployRate: clamp01(item.blockedDeployRate ?? 0),
      sloBreaches: Math.max(0, Math.round(item.sloBreaches ?? 0)),
      sloHeadroom: clamp01(item.sloHeadroom ?? 0.3),
      feasibility: item.feasibility,
      drivers,
      rationale: item.rationale || `LLM-estimated risk: ${score}/100 (${verdict})`,
      capacityMultiplier: Math.max(1, Math.min(2, item.capacityMultiplier ?? 1.2)),
      modelUsed: ESTIMATE_MODEL,
      estimatedAt: now,
    });
  }
  return out;
}

function fromLlmEstimate(businessCaseId: string, est: LlmOpsRiskEstimate, projectCitations: BusinessCaseAiopsCitation[]): BusinessCaseAiops {
  const sparkline = new Array<number>(SPARKLINE_WEEKS).fill(0).map((_, i) => {
    // Ramp roughly proportional to sev counts; deterministic-ish per estimate.
    const base = (est.sev1Count * 0.18 + est.sev2Count * 0.08 + est.sev3Count * 0.03) / 5;
    const ramp = 0.4 + 0.6 * (i / (SPARKLINE_WEEKS - 1));
    return Math.max(0, Math.min(1, base * ramp));
  });
  return {
    businessCaseId,
    hasLinkedServices: false,
    source: 'llm-estimated',
    selection: {
      operationalRiskScore: Math.round(est.operationalRiskScore),
      verdict: est.verdict,
      sev1Count: est.sev1Count,
      sev2Count: est.sev2Count,
      sev3Count: est.sev3Count,
      blockedDeployRate: Number(est.blockedDeployRate.toFixed(3)),
      sloBreaches: est.sloBreaches,
      drivers: est.drivers,
      citations: projectCitations,
    },
    resource: {
      sloHeadroom: Number(est.sloHeadroom.toFixed(3)),
      feasibility: est.feasibility,
      headroomRationale: est.rationale,
      utilizationSparkline: sparkline,
      predictedCapacityRequired: Number(est.capacityMultiplier.toFixed(2)),
      affectedServices: [],
      citations: projectCitations,
    },
  };
}

function clamp(n: number, lo = 0, hi = 100): number {
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function pctToNumber(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = String(s).match(/(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return Number.isFinite(n) ? n : null;
}

function verdictForScore(score: number): BusinessCaseAiops['selection']['verdict'] {
  if (score >= 65) return 'redesign';
  if (score >= 30) return 're-evaluate';
  return 'proceed';
}

function feasibilityForHeadroom(h: number): BusinessCaseAiops['resource']['feasibility'] {
  if (h >= 0.4) return 'feasible';
  if (h >= 0.15) return 'tight';
  return 'infeasible';
}

function serviceHeadroom(svc: Service): number {
  // SLO blob shape: { availability: 0.999, latencyMs: 350, errorRate: 0.005 }
  const slo = (svc.slo as Record<string, unknown> | null) ?? {};
  const avail = typeof slo.availability === 'number' ? slo.availability : 0.99;
  const errRate = typeof slo.errorRate === 'number' ? slo.errorRate : 0.01;
  // Headroom proxy: how far is current SLO from saturation, downgraded by
  // current status. Healthy tier-0 with strong avail → ~0.5 headroom; degraded
  // → ~0.15; down → ~0.05.
  const base = clamp01((avail - 0.99) * 50 + (0.02 - errRate) * 25);
  const statusFactor = svc.status === 'down' ? 0.1 : svc.status === 'degraded' ? 0.5 : 1;
  return clamp01(base * statusFactor);
}

// Single source of truth for the Observability drill-down route. Must match a
// registered route in client/src/App.tsx (asserted in tests/businessCaseAiops.test.ts).
// OperationalHealthPage owns the service/incident/deploy-gate detail surface.
export const OBSERVABILITY_DRILL_ROUTE = '/operational-health';

export function serviceHref(serviceId: string): string {
  return `${OBSERVABILITY_DRILL_ROUTE}?service=${encodeURIComponent(serviceId)}`;
}
export function incidentHref(incidentId: string): string {
  return `${OBSERVABILITY_DRILL_ROUTE}?incident=${encodeURIComponent(incidentId)}`;
}
export function deployGateHref(gateId: string): string {
  return `${OBSERVABILITY_DRILL_ROUTE}?gate=${encodeURIComponent(gateId)}`;
}
export function projectHref(projectId: string): string {
  return `/project/${encodeURIComponent(projectId)}`;
}

// Bucket recent incidents into a 12-week-back utilization sparkline; each
// bucket is normalized to [0..1] using a soft cap of 5 incidents/week.
function buildUtilizationSparkline(timestamps: number[], now: number = Date.now()): number[] {
  const buckets = new Array<number>(SPARKLINE_WEEKS).fill(0);
  for (const t of timestamps) {
    const ageMs = now - t;
    if (ageMs < 0 || ageMs >= SPARKLINE_WEEKS * WEEK_MS) continue;
    const idx = SPARKLINE_WEEKS - 1 - Math.floor(ageMs / WEEK_MS);
    if (idx >= 0 && idx < SPARKLINE_WEEKS) buckets[idx] += 1;
  }
  return buckets.map(v => clamp01(v / 5));
}

export interface BusinessCaseEvaluationInput {
  financials: BusinessCaseFinancials;
  discountRate?: number;
  horizonYears?: number;
  budgetProgressThresholdPct?: number;
  actuals?: {
    approvedBudget?: number | null;
    actualSpend?: number | null;
    progressPct?: number | null;
    healthMultiplier?: number | null;
    targetValue?: number | null;
    combinedRatioImpactPct?: number | null;
  };
  evidence?: Partial<Record<"currency" | "period" | "cashFlow" | "baseline" | "kpi" | "evidence", string[]>>;
}

/**
 * Deterministic, advisory-only Business Case evaluation (INN-404 / F06), built
 * from a case's saved financial inputs via calculateCaseFinancials. Produces a
 * validated BusinessCaseEvaluatorOutput with DISTINCT NPV / ROI / benefit-cost
 * measures (each null when not computable — never 0), a forecast-only modeled
 * value, a budget-burn vs progress gap, and configurable review triggers. It
 * never approves/rejects/advances or writes realized/Finance-validated values,
 * and performs no persistence or source writes.
 */
export function buildBusinessCaseEvaluation(input: BusinessCaseEvaluationInput): BusinessCaseEvaluatorOutput {
  const f = input.financials;
  const rate = Number.isFinite(input.discountRate as number) ? (input.discountRate as number) : 0.08;
  const horizon = Number.isInteger(input.horizonYears) && (input.horizonYears as number) > 0 ? (input.horizonYears as number) : 5;
  const calc = calculateCaseFinancials(f);
  const a = input.actuals ?? {};
  const ev = input.evidence ?? {};

  // Implementation outflow at t=0, annual cash benefit thereafter.
  const cashFlows = [-f.implementationCost, ...Array.from({ length: horizon }, () => calc.annualCashBenefit)];
  const totalBenefit = calc.annualCashBenefit * horizon;
  const totalCost = f.implementationCost + f.operatingCost * horizon;

  const forecast = a.targetValue != null
    ? forecastScenarioValue({ targetValue: a.targetValue, progressPct: a.progressPct ?? null, healthMultiplier: a.healthMultiplier ?? null })
    : null;
  const budgetProgress = budgetProgressGap(
    { approvedBudget: a.approvedBudget ?? null, actualSpend: a.actualSpend ?? null, progressPct: a.progressPct ?? null },
    input.budgetProgressThresholdPct,
  );

  const presence = (ok: boolean): "present" | "missing" => (ok ? "present" : "missing");
  const completeness = [
    { field: "currency" as const, state: presence(/^[A-Za-z]{3}$/.test(f.currency ?? "")), evidence: (ev.currency ?? []).slice(0, 8) },
    { field: "period" as const, state: presence(Boolean(f.period?.trim())), evidence: (ev.period ?? []).slice(0, 8) },
    { field: "cashFlow" as const, state: presence(Number.isFinite(calc.annualCashBenefit)), evidence: (ev.cashFlow ?? []).slice(0, 8) },
    { field: "baseline" as const, state: presence(f.volume > 0 && f.unitCost > 0), evidence: (ev.baseline ?? []).slice(0, 8) },
    { field: "kpi" as const, state: presence(a.combinedRatioImpactPct != null), evidence: (ev.kpi ?? []).slice(0, 8) },
    { field: "evidence" as const, state: presence((ev.evidence ?? []).length > 0), evidence: (ev.evidence ?? []).slice(0, 8) },
  ];

  const reviewTriggers: BusinessCaseEvaluatorOutput["reviewTriggers"] = [];
  const bcr = benefitCostRatio(totalBenefit, totalCost);
  if (bcr != null && bcr > 10) {
    reviewTriggers.push({ kind: "roi_above_threshold", threshold: 10, observed: bcr, action: "flag_for_review",
      note: "Benefit/cost ratio exceeds the proposed 10x configurable trigger; route to Finance/Actuarial review. Not an approved benchmark or auto-rejection." });
  }
  if (a.combinedRatioImpactPct != null && Math.abs(a.combinedRatioImpactPct) > 2) {
    reviewTriggers.push({ kind: "combined_ratio_impact_above_threshold", threshold: 2, observed: a.combinedRatioImpactPct, action: "flag_for_review",
      note: "Claimed combined-ratio impact exceeds the proposed 2-percentage-point configurable trigger; requires actuarial review. Not approved policy." });
  }
  if (budgetProgress.status === "review") {
    reviewTriggers.push({ kind: "budget_progress_gap", threshold: budgetProgress.thresholdPct, observed: budgetProgress.gapPct, action: "flag_for_review",
      note: budgetProgress.interpretation });
  }

  const missing = completeness.filter(c => c.state !== "present").map(c => c.field);
  const uncertainties = missing.length
    ? [`Incomplete inputs (${missing.join(", ")}); affected measures are left null rather than defaulted to zero.`]
    : [];

  return businessCaseEvaluatorOutputSchema.parse({
    schemaVersion: BUSINESS_CASE_EVALUATOR_OUTPUT_VERSION,
    authority: "advisory-only",
    summary: `Deterministic review over a ${horizon}-year horizon at a ${(rate * 100).toFixed(0)}% discount rate. ${reviewTriggers.length ? `${reviewTriggers.length} review trigger(s) flagged for human review.` : "No configured review triggers fired."}`,
    completeness,
    financials: {
      npv: npv(cashFlows, rate),
      roi: roi(totalBenefit, totalCost),
      benefitCostRatio: bcr,
      discountRate: rate,
      basis: `NPV discounts the implementation outflow and ${horizon} years of annual cash benefit at ${(rate * 100).toFixed(0)}%; ROI and benefit/cost ratio use total cash benefit vs implementation plus operating cost over the horizon.`,
    },
    forecastScenario: forecast,
    budgetProgress,
    reviewTriggers,
    riskNotes: [],
    uncertainties,
  });
}

export function computeBusinessCaseAiops(input: ComputeInput): BusinessCaseAiops {
  const { businessCaseId, linkedProjectNames, projects, services, incidents, deployGates } = input;

  // linked_projects exists in both legacy name-based and newer ID-based data.
  // Resolve either representation so valid project links do not disappear.
  const nameSet = new Set(linkedProjectNames.map(n => n.trim().toLowerCase()).filter(Boolean));
  const matchedProjects = projects.filter(p =>
    nameSet.has((p.name || '').trim().toLowerCase()) ||
    nameSet.has((p.id || '').trim().toLowerCase()),
  );
  const projectIds = new Set(matchedProjects.map(p => p.id));

  // Heuristic linkage (per task spec): a service is "linked" if EITHER
  //   - service.projectId is in our matched-project set, OR
  //   - service.name (case-insensitive) appears in linked_projects[].
  const linkedServices = services.filter(s => {
    if (s.projectId && projectIds.has(s.projectId)) return true;
    if (s.name && nameSet.has(s.name.trim().toLowerCase())) return true;
    return false;
  });
  const linkedServiceIds = new Set(linkedServices.map(s => s.id));

  // ── Path A: real telemetry available ─────────────────────────────────────
  if (linkedServices.length > 0) {
    const cutoff = Date.now() - NINETY_DAYS_MS;
    const recentIncidents = incidents.filter(i => {
      const t = i.startedAt ? new Date(i.startedAt).getTime() : 0;
      return t >= cutoff && (i.serviceId ? linkedServiceIds.has(i.serviceId) : false);
    });
    const sev1Incidents = recentIncidents.filter(i => i.severity === 'sev1');
    const sev2Incidents = recentIncidents.filter(i => i.severity === 'sev2');
    const sev3Incidents = recentIncidents.filter(i => i.severity === 'sev3');
    const sev1 = sev1Incidents.length;
    const sev2 = sev2Incidents.length;
    const sev3 = sev3Incidents.length;

    const linkedGates = deployGates.filter(g =>
      g.serviceId ? linkedServiceIds.has(g.serviceId) : projectIds.has(g.projectId),
    );
    const blockedGateRows = linkedGates.filter(g => g.decision === 'block' || g.decision === 'hold');
    const blockedGates = blockedGateRows.length;
    const blockedRate = linkedGates.length === 0 ? 0 : blockedGates / linkedGates.length;

    // SLO breaches: services currently degraded/down count as breach signals.
    const breachServices = linkedServices.filter(s => s.status === 'degraded' || s.status === 'down');
    const sloBreaches = breachServices.length;

    const score = clamp(sev1 * 30 + sev2 * 15 + sev3 * 5 + blockedRate * 40 + sloBreaches * 10);
    const drivers: string[] = [];
    if (sev1 > 0) drivers.push(`${sev1} Sev-1 incident${sev1 === 1 ? '' : 's'} on linked services in last 90d`);
    if (sev2 > 0) drivers.push(`${sev2} Sev-2 incident${sev2 === 1 ? '' : 's'} on linked services`);
    if (blockedRate > 0.2) drivers.push(`${Math.round(blockedRate * 100)}% deploy-gate block rate`);
    if (sloBreaches > 0) drivers.push(`${sloBreaches} service${sloBreaches === 1 ? '' : 's'} currently breaching SLO`);
    if (drivers.length === 0) drivers.push('No material incidents or deploy-gate failures in the last 90 days');

    // Selection citations: top incidents (by severity) + sample blocked gates.
    // Guarantee at least one citation per panel: when there are no incidents
    // or blocked gates (healthy case), fall back to citing linked services /
    // a recent deploy gate / a linked project so the Evidence section always
    // has at least one verifiable record to click into.
    const selectionCitations: BusinessCaseAiopsCitation[] = [
      ...sev1Incidents.slice(0, 5).map(i => ({
        kind: 'incident' as const, id: i.id, label: i.title || `Incident ${i.id.slice(0, 8)}`,
        href: incidentHref(i.id), severity: i.severity ?? null,
      })),
      ...sev2Incidents.slice(0, 5).map(i => ({
        kind: 'incident' as const, id: i.id, label: i.title || `Incident ${i.id.slice(0, 8)}`,
        href: incidentHref(i.id), severity: i.severity ?? null,
      })),
      ...blockedGateRows.slice(0, 3).map(g => ({
        kind: 'deploy-gate' as const, id: g.id,
        label: `Deploy gate (${g.decision})`, href: deployGateHref(g.id), severity: null,
      })),
    ];
    if (selectionCitations.length === 0) {
      // Healthy case fallback — always link back to verifiable records.
      selectionCitations.push(
        ...linkedServices.slice(0, 3).map(s => ({
          kind: 'service' as const, id: s.id, label: s.name,
          href: serviceHref(s.id), severity: s.status ?? null,
        })),
      );
      const recentGate = linkedGates[0];
      if (recentGate) {
        selectionCitations.push({
          kind: 'deploy-gate' as const, id: recentGate.id,
          label: `Latest deploy gate (${recentGate.decision})`,
          href: deployGateHref(recentGate.id), severity: null,
        });
      }
      for (const proj of matchedProjects.slice(0, 2)) {
        selectionCitations.push({
          kind: 'project' as const, id: proj.id, label: proj.name,
          href: projectHref(proj.id), severity: proj.status ?? null,
        });
      }
    }

    const headrooms = linkedServices.map(serviceHeadroom);
    const minHeadroom = headrooms.length ? Math.min(...headrooms) : 0;
    const tightest = linkedServices[headrooms.indexOf(minHeadroom)];
    const headroomRationale = tightest
      ? `Tightest constraint: ${tightest.name} (${tightest.tier}) at ${(minHeadroom * 100).toFixed(0)}% headroom against SLO`
      : 'No service-level SLO data available';

    // Utilization sparkline from incident timestamps; predicted capacity =
    // 1 + 10% per Sev-1, 5% per Sev-2, plus 20% per breaching service.
    const incidentTimestamps = recentIncidents
      .map(i => (i.startedAt ? new Date(i.startedAt).getTime() : 0))
      .filter(t => t > 0);
    const utilizationSparkline = buildUtilizationSparkline(incidentTimestamps);
    const predictedCapacityRequired = Number((1 + sev1 * 0.10 + sev2 * 0.05 + sloBreaches * 0.20).toFixed(2));

    // Resource citations: the breaching services themselves. Fallback when
    // nothing is breaching: cite the tightest-headroom service (always present
    // because we're on the telemetry path) so the Evidence section is never
    // empty.
    const resourceCitations: BusinessCaseAiopsCitation[] = breachServices.slice(0, 8).map(s => ({
      kind: 'service' as const, id: s.id, label: `${s.name} (${s.status})`,
      href: serviceHref(s.id), severity: s.status ?? null,
    }));
    if (resourceCitations.length === 0 && tightest) {
      resourceCitations.push({
        kind: 'service' as const, id: tightest.id,
        label: `${tightest.name} — tightest SLO headroom`,
        href: serviceHref(tightest.id), severity: tightest.status ?? null,
      });
    }

    return {
      businessCaseId,
      hasLinkedServices: true,
      source: 'telemetry',
      selection: {
        operationalRiskScore: Math.round(score),
        verdict: verdictForScore(score),
        sev1Count: sev1,
        sev2Count: sev2,
        sev3Count: sev3,
        blockedDeployRate: Number(blockedRate.toFixed(3)),
        sloBreaches,
        drivers,
        citations: selectionCitations,
      },
      resource: {
        sloHeadroom: Number(minHeadroom.toFixed(3)),
        feasibility: feasibilityForHeadroom(minHeadroom),
        headroomRationale,
        utilizationSparkline,
        predictedCapacityRequired,
        affectedServices: linkedServices
          .map(s => ({
            id: s.id,
            name: s.name,
            tier: s.tier,
            status: s.status ?? null,
            headroom: Number(serviceHeadroom(s).toFixed(3)),
            href: serviceHref(s.id),
          }))
          .sort((a, b) => a.headroom - b.headroom)
          .slice(0, 8),
        citations: resourceCitations,
      },
    };
  }

  // ── Path B: no matched projects ──────────────────────────────────────────
  // Prefer the cached LLM estimate (asked once via the backfill endpoint and
  // persisted on business_cases.aiops_llm_estimate). Only fall back to the
  // empty 'none' shape when no estimate has been generated yet.
  if (matchedProjects.length === 0) {
    if (input.llmEstimate) {
      return fromLlmEstimate(businessCaseId, input.llmEstimate, []);
    }
    return {
      businessCaseId,
      hasLinkedServices: false,
      source: 'none',
      selection: {
        operationalRiskScore: 0,
        verdict: 'proceed',
        sev1Count: 0,
        sev2Count: 0,
        sev3Count: 0,
        blockedDeployRate: 0,
        sloBreaches: 0,
        drivers: ['No linked projects or services — connect this business case to projects in the portfolio to compute operational risk. Run the LLM estimator (POST /api/business-cases/aiops/llm-backfill) for a grounded fallback score.'],
        citations: [],
      },
      resource: {
        sloHeadroom: 0,
        feasibility: 'feasible',
        headroomRationale: 'No linked services or LLM estimate available',
        utilizationSparkline: new Array<number>(SPARKLINE_WEEKS).fill(0),
        predictedCapacityRequired: 1,
        affectedServices: [],
        citations: [],
      },
    };
  }

  // A prospective planning record has no delivery health to score yet. Do not
  // treat missing predictability/flow as healthy defaults and show "Proceed 0".
  const planningOnlyWithoutSignals = matchedProjects.length > 0 && matchedProjects.every((project) =>
    (project.status || "").toLowerCase() === "planning" &&
    project.predictability == null &&
    project.flowEfficiency == null &&
    project.budgetSpent == null &&
    (project.scopeDelivered == null || project.scopeDelivered === 0) &&
    ((project as any).deliverablesDone == null || (project as any).deliverablesDone === 0),
  );
  if (planningOnlyWithoutSignals) {
    const projectCitations: BusinessCaseAiopsCitation[] = matchedProjects.slice(0, 8).map((project) => ({
      kind: "project",
      id: project.id,
      label: project.name,
      href: projectHref(project.id),
      severity: project.status ?? null,
    }));
    return {
      businessCaseId,
      hasLinkedServices: false,
      source: "none",
      selection: {
        operationalRiskScore: 0,
        verdict: "proceed",
        sev1Count: 0,
        sev2Count: 0,
        sev3Count: 0,
        blockedDeployRate: 0,
        sloBreaches: 0,
        drivers: ["Prospective project is in planning; delivery risk is not assessed because there is no delivery history or service telemetry."],
        citations: projectCitations,
      },
      resource: {
        sloHeadroom: 0,
        feasibility: "tight",
        headroomRationale: "Not assessed; the proposed project has no delivery history or linked service-level telemetry.",
        utilizationSparkline: new Array<number>(SPARKLINE_WEEKS).fill(0),
        predictedCapacityRequired: 1,
        affectedServices: [],
        citations: projectCitations,
      },
    };
  }

  // ── Path C: matched projects but no services — portfolio-modeled fallback ─
  // Project citations let the UI link from "modeled drivers" back to the
  // actual project rows so reviewers can verify the underlying data.
  let sev1 = 0, sev2 = 0, sev3 = 0, sloBreaches = 0, blockedNumer = 0, blockedDenom = 0;
  const drivers: string[] = [];
  for (const p of matchedProjects) {
    const status = (p.status || '').toLowerCase();
    const pred = pctToNumber(p.predictability) ?? 70;
    const flow = pctToNumber(p.flowEfficiency) ?? 70;
    blockedDenom += 1;
    if (status === 'critical' || status === 'red') {
      sev1 += 1; sloBreaches += 1; blockedNumer += 1;
    } else if (status === 'at-risk' || status === 'amber') {
      sev2 += 1; sloBreaches += 1; blockedNumer += 0.5;
    } else if (status === 'delayed') {
      sev3 += 1; blockedNumer += 0.3;
    }
    if (pred < 40) sev2 += 1;
    if (flow < 40) sev3 += 1;
  }
  const blockedRate = blockedDenom === 0 ? 0 : blockedNumer / blockedDenom;
  const score = clamp(sev1 * 30 + sev2 * 15 + sev3 * 5 + blockedRate * 40 + sloBreaches * 10);

  const critical = matchedProjects.filter(p => (p.status || '').toLowerCase() === 'critical');
  const atRisk = matchedProjects.filter(p => ['at-risk', 'amber'].includes((p.status || '').toLowerCase()));
  if (critical.length) drivers.push(`${critical.length} linked project${critical.length === 1 ? ' is' : 's are'} in critical status (modeled as Sev-1 risk)`);
  if (atRisk.length) drivers.push(`${atRisk.length} linked project${atRisk.length === 1 ? ' is' : 's are'} at-risk (modeled as Sev-2 risk)`);
  const lowPred = matchedProjects.filter(p => (pctToNumber(p.predictability) ?? 70) < 40);
  if (lowPred.length) drivers.push(`${lowPred.length} linked project${lowPred.length === 1 ? '' : 's'} below 40% predictability`);
  if (drivers.length === 0) drivers.push('Linked projects are healthy with stable predictability — no telemetry-grade signals available');

  const projectCitations: BusinessCaseAiopsCitation[] = matchedProjects.slice(0, 8).map(p => ({
    kind: 'project' as const, id: p.id, label: p.name, href: projectHref(p.id), severity: p.status ?? null,
  }));

  // Headroom proxy: predictability × flow per project.
  const headroomVals = matchedProjects.map(p => {
    const pred = pctToNumber(p.predictability) ?? 70;
    const flow = pctToNumber(p.flowEfficiency) ?? 70;
    return clamp01((pred / 100) * (flow / 100));
  });
  const minHeadroom = headroomVals.length ? Math.min(...headroomVals) : 0;
  const tightest = matchedProjects[headroomVals.indexOf(minHeadroom)];

  // Modeled sparkline — synthesize from project status: each at-risk/critical
  // project nudges later weeks higher to reflect deteriorating utilization.
  const modeledBuckets = new Array<number>(SPARKLINE_WEEKS).fill(0);
  for (const p of matchedProjects) {
    const status = (p.status || '').toLowerCase();
    const weight = status === 'critical' || status === 'red' ? 0.6
      : status === 'at-risk' || status === 'amber' ? 0.35
      : status === 'delayed' ? 0.2 : 0.1;
    for (let i = 0; i < SPARKLINE_WEEKS; i++) {
      // ramp recent weeks higher
      modeledBuckets[i] += weight * (0.5 + 0.5 * (i / (SPARKLINE_WEEKS - 1)));
    }
  }
  const utilizationSparkline = modeledBuckets.map(v => clamp01(v / Math.max(1, matchedProjects.length)));
  const predictedCapacityRequired = Number((1 + sev1 * 0.12 + sev2 * 0.06 + sev3 * 0.03).toFixed(2));

  return {
    businessCaseId,
    hasLinkedServices: false,
    source: 'portfolio-modeled',
    selection: {
      operationalRiskScore: Math.round(score),
      verdict: verdictForScore(score),
      sev1Count: sev1,
      sev2Count: sev2,
      sev3Count: sev3,
      blockedDeployRate: Number(blockedRate.toFixed(3)),
      sloBreaches,
      drivers,
      citations: projectCitations,
    },
    resource: {
      sloHeadroom: Number(minHeadroom.toFixed(3)),
      feasibility: feasibilityForHeadroom(minHeadroom),
      headroomRationale: tightest
        ? `Modeled from portfolio: tightest constraint is ${tightest.name} (predictability × flow = ${(minHeadroom * 100).toFixed(0)}%)`
        : 'Modeled from portfolio status; no service-level telemetry available',
      utilizationSparkline,
      predictedCapacityRequired,
      affectedServices: [], // empty by definition in fallback mode
      citations: projectCitations,
    },
  };
}
