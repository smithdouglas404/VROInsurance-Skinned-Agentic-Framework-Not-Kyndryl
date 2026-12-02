import { generateObject } from "ai";
import { getAnthropic, resolveWhiteLabelProvider } from "./aiModels";
import { z } from "zod";
import { db } from "./db";
import { createHash } from "node:crypto";
import {
  whiteLabelConfigs,
  policies,
  podcasts,
  capabilities,
  challenges,
  climateMetrics,
  enterpriseRisks,
  enterpriseRiskCategories,
  dependencies,
  companyOverview,
  divisionKpis,
  divisions,
  projects as projectsTable,
} from "@shared/schema";
import { eq, and, sql } from "drizzle-orm";
import { NoObjectGeneratedError } from "ai";
import { createGroundingProviderQueue, describePermanentProviderError, groundingRetryDelayMs, isGroundingRateLimit, isOversizedWindowFailure, isPermanentProviderError, shouldSplitGroundingWindow } from "./groundingProviderRecovery";
import { recoverGroundingResponse } from "./groundingResponseRecovery";

export const anthropic = getAnthropic("whitelabel");

/** Per provider call. Observed full-window calls on the managed gateway take 5–7 minutes. */
const GROUNDING_CALL_TIMEOUT_MS = 480000;
/** Each split level doubles calls; three levels already means 8 pieces per window. */
const MAX_SPLIT_DEPTH = 3;

/** Retrying or splitting cannot fix this failure; fail the job immediately. */
export class PermanentGroundingError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = "PermanentGroundingError";
  }
}

export interface GroundedFinancialKpi {
  name: string;
  currentValue?: string;
  currentPeriod?: string;
  priorValue?: string;
  priorPeriod?: string;
  targetValue?: string;
  targetPeriod?: string;
  value2025?: string;
  value2024?: string;
  value2023?: string;
  target2025?: string;
  unit?: string;
  category?: string;
  divisionName?: string;
  sourceQuote?: string;
}

export interface GroundedBusinessSegment {
  name: string;
  description?: string;
  revenue?: string;
  leader?: string;
}

export interface GroundingCoverageGap {
  group: string;
  document: string;
  window: string;
  reason: string;
}
export interface GroundingCoverage {
  scannedWindows: number;
  totalWindows: number;
  /** Documents (or trailing parts) not scanned because of the window limit. */
  unscannedWindows: Array<{ document: string; window: string }>;
  /** Windows that still failed after bounded recovery; retry re-attempts only these. */
  gaps: GroundingCoverageGap[];
}

export interface GroundedFacts {
  source: string;
  extractedAt: string;
  documents: string[];
  documentSnapshotHash?: string;
  /** Which report windows were analyzed. Omitted or failed windows are listed, never hidden. */
  coverage?: GroundingCoverage;
  executives: Array<{
    title: string;
    name: string;
    since?: string;
    sourceQuote?: string;
  }>;
  companyFacts: {
    employees?: number;
    revenue?: string;
    revenueLastYear?: string;
    totalBusinessVolume?: string;
    totalBusinessVolumeLastYear?: string;
    operatingProfit?: string;
    operatingProfitLastYear?: string;
    revenueBasis?: string;
    currency?: string;
    ticker?: string;
    headquarters?: string;
    founded?: string;
    fiscalYear?: string;
    regulatoryBody?: string;
    tagline?: string;
    competitors?: string[];
  };
  sustainabilityReporting?: {
    period?: string;
    frameworks?: string[];
    basis?: string;
    materiality?: string;
    targetPresentation?: string;
    thirdPartyAssetTreatment?: string;
    assurance?: string;
    integrationFramework?: string;
    integrationFocusAreas?: string[];
    sensitiveBusinessControls?: string;
    sources?: string[];
  };
  financialKpis: GroundedFinancialKpi[];
  // These lists contain the reviewed subset chosen for onboarding/application.
  // Keep the original extraction above intact for provenance and later review.
  reviewedFinancialKpis?: GroundedFinancialKpi[];
  climateMetrics: Array<{
    category: string;
    name: string;
    value?: number;
    unit?: string;
    description?: string;
    targetValue?: number;
    targetYear?: number;
    baseYear?: number;
  }>;
  policies: Array<{
    name: string;
    provider?: string;
    description?: string;
    sourceText?: string;
  }>;
  capabilities: Array<{
    name: string;
    description?: string;
    owner?: string;
    type?: string;
    status?: string;
  }>;
  challenges: Array<{
    title: string;
    problem: string;
    solution: string;
    mechanism?: string;
    metrics?: string;
    themes?: string;
  }>;
  externalInfluences: Array<{
    type: "regulatory" | "market" | "technology";
    name: string;
    description: string;
    impact?: string;
  }>;
  enterpriseRisks: Array<{
    category: string;
    name: string;
    description: string;
    severity?: "low" | "medium" | "high";
    trend?: "improving" | "stable" | "worsening";
  }>;
  executiveQuotes: Array<{
    speaker: string;
    role: string;
    quote: string;
    topic?: string;
  }>;
  // Reportable operating segments / business divisions scanned from the full
  // annual report (name as reported, optional revenue + leader). Optional so
  // grounded_facts written before this field existed still parse.
  businessSegments?: GroundedBusinessSegment[];
  reviewedBusinessSegments?: GroundedBusinessSegment[];
  // Stated strategic goals / OKRs scanned from the report.
  strategicObjectives?: Array<{
    objective: string;
    keyResult?: string;
    owner?: string;
    metric?: string;
  }>;
  // Named strategic programs / transformation initiatives scanned from the report.
  initiatives?: Array<{
    name: string;
    description?: string;
    status?: string;
    owner?: string;
  }>;
  // Keep the original extraction for audit, but apply only facts explicitly
  // approved in this review layer. An application-ready empty list is an
  // intentional exclusion, not permission to fall back to the raw extraction.
  reviewedExtraction?: {
    status?: string;
    applicationReady?: boolean;
    reviewedAt?: string;
    sourceScope?: string;
    notes?: string[];
    reviewedFacts?: Partial<Omit<GroundedFacts, "reviewedExtraction">>;
  };
  // ISO timestamp set once a Perplexity→Anthropic strategy-fact research pass has
  // been ATTEMPTED (even if it returned nothing). Prevents re-spending research
  // credits on every re-apply. Cleared naturally when a document upload rebuilds
  // grounded_facts, which re-enables the fallback as an intentional retry.
  strategyResearchedAt?: string;
  // ISO timestamp set once the AI project-realism pass has run for this tenant.
  // Like strategyResearchedAt, it makes the pass credit-safe: once set, re-applies
  // REPLAY the cached `projectRealism` overlay below instead of calling Anthropic
  // again. Cleared when a document upload rebuilds grounded_facts (intentional retry).
  projectsEnrichedAt?: string;
  // Cached AI realism overlay keyed by NORMALIZED project name (stable across
  // re-apply, unlike project ids which are regenerated). Replayed onto the freshly
  // seeded projects on every re-apply so the realistic numbers survive the purge
  // without re-spending Anthropic credits.
  projectRealism?: Record<string, ProjectRealismOverlay>;
  // ISO timestamp set once the AI observability-catalog generation has been
  // ATTEMPTED for this tenant (even if it returned nothing). Makes the pass
  // credit-safe: once set, a tenant that has lost its `services` rows replays
  // the cached `observability` catalog below instead of calling Anthropic again.
  // Cleared when a document upload rebuilds grounded_facts (intentional retry).
  observabilityGeneratedAt?: string;
  // Cached AI-generated observability catalog (services + dependencies + SOPs),
  // replayed onto an empty `services` table without re-spending Anthropic credits.
  observability?: ObservabilityCatalog;
  // ISO timestamp set once the AI value-stream naming pass has been ATTEMPTED for
  // this tenant. The wizard seeds value_streams 1:1 from divisions, so they
  // inherit ORG/segment names (e.g. "North America Commercial P&C") which are NOT
  // value streams. This pass rewrites them to genuine flows of value. Credit-safe:
  // once set, re-applies REPLAY the cached `valueStreamNames` map instead of
  // calling Anthropic again. Cleared when a document upload rebuilds grounded_facts.
  valueStreamsNamedAt?: string;
  // Cached value-stream rename map. Keyed primarily by the stable value-stream
  // ID (deterministic across re-apply: `${configId}-vs-${div.id}`), with the
  // normalized original (seed) name kept as a defensive fallback key. Replayed
  // onto the freshly seeded value_streams without any Anthropic spend.
  valueStreamNames?: Array<{ id: string; match: string; name: string; type: "operational" | "development"; description: string }>;
  // ISO timestamp set once the deterministic THEMATIC project→value-stream
  // mapping has been computed for this tenant. Credit-free (pure keyword
  // matching), but persisted so the dashboard serves a stable stored mapping
  // and tenants WITHOUT a mapping fall back to the division grouping.
  valueStreamThemesAt?: string;
  // Stored thematic best-fit mapping: projectId → valueStreamId. Only re-groups
  // the tenant's real project rows; never fabricates projects or streams.
  valueStreamThemeMap?: Record<string, string>;
  // ISO timestamp set once observability HEALTH SIGNALS (degraded/down statuses +
  // incidents + deploy gates) have been fully seeded for this tenant. These are
  // deterministic (credit-free) and derived from the tenant's own services, so
  // there is no cached payload — the marker just records "fully applied". Until
  // it is set, every run RECONCILES (adds only the deterministically-missing
  // statuses/incidents/gates, deduped by stable key) so an interrupted run is
  // completed on the next pass instead of being skipped forever. Cleared when a
  // document upload rebuilds grounded_facts (intentional retry).
  healthSignalsSeededAt?: string;
  // Structured OKR/OCM content extracted deterministically from an uploaded
  // strategy deck (e.g. the GuideWell IT Strategy QBR pptx). Cached here so a
  // wizard purge+reseed REPLAYS the deck-derived OKRs + OCM journey without
  // re-extraction (run-once-then-replay). See server/qbrDeckSeeder.ts.
  // A refreshed deck (server/qbrDeckRefresh.ts) also carries a `fingerprint`
  // content hash so re-uploading the SAME deck replays with zero AI spend.
  qbrDeck?: import("./qbrDeckSeeder").QbrDeckFacts & { fingerprint?: string };
  // ISO timestamp of the last qbrDeck replay onto the OKR tables
  // (observability only — the replay is deterministic and idempotent).
  qbrAppliedAt?: string;
  // Set when a NEWER QBR-style deck was uploaded but re-extraction failed —
  // the cached qbrDeck keeps replaying but is honestly flagged out-of-date.
  // Cleared by the next successful refresh.
  qbrDeckStale?: boolean;
  qbrDeckStaleReason?: string;
}

/**
 * The dashboard's legacy value2023/value2024 properties are position slots:
 * the UI labels them as the prior/current years from the tenant fiscal year.
 * Exact report years therefore come from currentPeriod/priorPeriod, not from
 * the property suffix. Keep targets isolated from reported actuals.
 */
export function resolveGroundedFinancialKpiSlots(kpi: GroundedFinancialKpi): {
  value2023: string | null;
  value2024: string | null;
  target2025: string | null;
} {
  const clean = (value?: string): string | null =>
    typeof value === "string" && value.trim() ? value.trim() : null;
  const yearFrom = (period?: string): number | null => {
    const match = period?.match(/\b(?:19|20)\d{2}\b/);
    return match ? Number(match[0]) : null;
  };
  const valueForYear = (year: number | null): string | null => {
    if (year === 2023) return clean(kpi.value2023);
    if (year === 2024) return clean(kpi.value2024);
    if (year === 2025) return clean(kpi.value2025);
    return null;
  };

  const currentYear = yearFrom(kpi.currentPeriod);
  const priorYear = yearFrom(kpi.priorPeriod);
  const hasPeriodEvidence = Boolean(
    clean(kpi.currentValue) || clean(kpi.currentPeriod)
    || clean(kpi.priorValue) || clean(kpi.priorPeriod)
    || clean(kpi.value2025),
  );

  const currentFallback = currentYear !== null
    ? valueForYear(currentYear)
    : clean(kpi.currentPeriod)
      ? null
      : clean(kpi.value2025) || clean(kpi.value2024) || clean(kpi.value2023);
  const priorFallback = priorYear !== null
    ? valueForYear(priorYear)
    : currentYear !== null
      ? valueForYear(currentYear - 1)
      : clean(kpi.priorPeriod) || clean(kpi.currentPeriod)
        ? null
        : clean(kpi.value2024) || clean(kpi.value2023);
  const current = hasPeriodEvidence
    ? clean(kpi.currentValue) || currentFallback
    : clean(kpi.value2024);
  const prior = hasPeriodEvidence
    ? clean(kpi.priorValue) || priorFallback
    : clean(kpi.value2023);

  return {
    value2023: prior,
    value2024: current,
    target2025: clean(kpi.targetValue) || clean(kpi.target2025),
  };
}

export function resolveGroundedKpiDivisionId(
  kpi: Pick<GroundedFinancialKpi, "name" | "divisionName">,
  divisionRows: Array<{ id: string; name: string; parentId?: string | null }>,
): string | null {
  if (!divisionRows.length) return null;
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

  if (kpi.divisionName) {
    const requested = normalize(kpi.divisionName);
    const exact = divisionRows.find(row => normalize(row.name) === requested);
    if (exact) return exact.id;
  }

  const name = normalize(kpi.name || "");
  let best: { id: string; length: number } | null = null;
  for (const row of divisionRows) {
    const divisionName = normalize(row.name || "");
    if (divisionName.length >= 3 && name.includes(divisionName)
      && (!best || divisionName.length > best.length)) {
      best = { id: row.id, length: divisionName.length };
    }
  }
  if (best) return best.id;

  const roots = divisionRows.filter(row => !row.parentId);
  const root = roots.find(row => /corporate|group|holdings|consolidated/i.test(row.name || ""))
    || roots[0]
    || divisionRows[0];
  return root.id;
}

export function groundedKpiDivisionKey(divisionId: string, name: string): string {
  const normalizedName = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return `${divisionId}\0${normalizedName}`;
}

/**
 * Carry deck-derived facts (qbrDeck + markers) from a previous grounded_facts
 * blob onto a freshly re-extracted one. Document re-grounding rebuilds the
 * GroundedFacts object from scratch, which would otherwise silently DROP the
 * cached qbrDeck (and with it the deck-derived OKRs on the next re-apply).
 * Refreshing the deck content itself is qbrDeckRefresh.ts's job — this only
 * prevents accidental loss. Mutates and returns `next`.
 */
/** Fields produced by a document extraction; a new extraction replaces them wholesale. */
const REPORT_EXTRACTION_KEYS = new Set([
  "source", "extractedAt", "documents", "documentSnapshotHash", "coverage",
  "executives", "companyFacts", "sustainabilityReporting", "financialKpis",
  "climateMetrics", "policies", "capabilities", "challenges", "externalInfluences",
  "enterpriseRisks", "executiveQuotes", "businessSegments", "strategicObjectives", "initiatives",
]);

export function carryOverDeckFacts(
  prev: GroundedFacts | null | undefined,
  next: GroundedFacts,
): GroundedFacts {
  if (!prev) return next;
  const p = prev as any;
  const n = next as any;
  // Everything that is not a product of this report extraction (paid
  // run-once AI caches such as realism, observability and value-stream names,
  // and curated company context such as M&A) belongs to the tenant, not to
  // the document set. Dropping it would silently force paid regeneration or
  // erase reviewed content on the next apply. Review decisions bound to the
  // previous extraction are intentionally not carried.
  for (const [key, value] of Object.entries(p)) {
    if (REPORT_EXTRACTION_KEYS.has(key) || key.startsWith("reviewed")) continue;
    if (n[key] === undefined && value !== undefined) n[key] = value;
  }
  if (p.qbrDeck && !n.qbrDeck) n.qbrDeck = p.qbrDeck;
  if (p.qbrAppliedAt && !n.qbrAppliedAt) n.qbrAppliedAt = p.qbrAppliedAt;
  if (p.qbrDeckStale && !n.qbrDeckStale) {
    n.qbrDeckStale = p.qbrDeckStale;
    if (p.qbrDeckStaleReason) n.qbrDeckStaleReason = p.qbrDeckStaleReason;
  }
  return next;
}

/** AI-generated service catalog for a tenant's Operational Health / AIOps page. */
export interface ObservabilityCatalog {
  services: Array<{
    name: string;
    slug: string;
    tier: string;
    domain?: string;
    owner?: string;
    region?: string;
    description?: string;
    slo?: { latencyMs: number; errorRate: number; availability: number };
    linkedProjectName?: string;
  }>;
  dependencies: Array<{
    upstreamSlug: string;
    downstreamSlug: string;
    criticality: string;
  }>;
  sops: Array<{
    code: string;
    title: string;
    category: string;
    regulator: string;
    summary: string;
    steps: Array<{ order: number; action: string; owner: string }>;
    triggers: string[];
  }>;
}

// AI-projected, internally-consistent numbers for a single project. Every field is
// optional: the realism pass only adjusts values that are missing or implausible and
// echoes good existing values, so a partial overlay is normal and non-destructive.
export interface ProjectRealismOverlay {
  budgetTotalM?: number;
  budgetSpentPct?: number;
  expectedRoiPct?: number;
  realizedRoiPct?: number;
  npvM?: number;
  irrPct?: number;
  paybackMonths?: number;
  scopeTotal?: number;
  scopeDeliveredPct?: number;
  velocity?: number;
  predictabilityPct?: number;
  flowEfficiencyPct?: number;
  strategicAlignment?: number;
  priority?: string;
  okrObjective?: string;
  okrKeyResult?: string;
  okrProgressPct?: number;
}

const EXTRACTION_SYSTEM_PROMPT = `You are a senior financial analyst extracting AUTHORITATIVE structured facts from official corporate documents (annual reports, 10-Ks, sustainability reports).

YOUR ROLE: Be the source of truth that overrides any prior AI guesses. Only extract facts EXPLICITLY stated in the documents. Never speculate or infer beyond what is written.

CRITICAL RULES:
1. For executives: Extract the CURRENT CEO, CFO, CRO/Chief Risk Officer, COO, and Chairman exactly as written. Look in "Leadership", "Management", "Board of Directors", "Letter from the CEO" sections. Include the verbatim source quote.
2. For each financial KPI: Use the EXACT figures and units from the document (e.g., "USD 1.65B", "EUR 14.6 billion"). Include current and prior year.
3. For climate metrics: Extract scope 1/2/3 emissions, renewable energy %, water consumption, etc. with units and base/target years.
4. For policies: Extract regulatory frameworks the company is subject to (e.g., SBS, IFRS 17, Solvency II, GDPR, TCFD).
5. For capabilities: Extract strategic capabilities, platforms, or programs explicitly named in the strategy section.
6. For challenges: Extract specific business problems discussed in management discussion or risk sections, with the solution approach.
7. For external influences: Categorize as REGULATORY (laws, supervisors), MARKET (competitors, demand shifts), or TECHNOLOGY (AI, cloud, digital trends).
8. For enterprise risks: Extract from the risk factors section with the company's own categorization (strategic, operational, financial, compliance, etc.).
9. For executive quotes: Capture verbatim statements from the CEO/CFO letter or leadership messages.

Every string field in the output schema is required. If the document does not state a value, return an empty string for that field; return an empty array when a category has no supported rows. Omit a row if its identifying value is absent. Never fabricate, estimate, or use a placeholder as a fact.`;

// Schema enforced by the AI SDK so Claude returns directly-usable structured
// data. Item-level fields use `.optional()` (rather than `.min(1)`) so that
// occasional under-specified rows don't fail the whole extraction; the caller
// already tolerates partial data per-table.
const ExecutiveSchema = z.object({
  title: z.string(),
  name: z.string(),
  since: z.string().optional(),
  sourceQuote: z.string().optional(),
});
const CompanyFactsSchema = z.object({
  employees: z.number().int().positive().optional(),
  revenue: z.string().optional(),
  revenueLastYear: z.string().optional(),
  totalBusinessVolume: z.string().optional(),
  totalBusinessVolumeLastYear: z.string().optional(),
  operatingProfit: z.string().optional(),
  operatingProfitLastYear: z.string().optional(),
  revenueBasis: z.string().optional(),
  currency: z.string().optional(),
  ticker: z.string().optional(),
  headquarters: z.string().optional(),
  founded: z.string().optional(),
  fiscalYear: z.string().optional(),
  regulatoryBody: z.string().optional(),
  tagline: z.string().optional(),
  competitors: z.array(z.string()).optional(),
});
const FinKpiSchema = z.object({
  name: z.string(),
  currentValue: z.string().optional(),
  currentPeriod: z.string().optional(),
  priorValue: z.string().optional(),
  priorPeriod: z.string().optional(),
  targetValue: z.string().optional(),
  targetPeriod: z.string().optional(),
  value2025: z.string().optional(),
  value2024: z.string().optional(),
  value2023: z.string().optional(),
  target2025: z.string().optional(),
  unit: z.string().optional(),
  category: z.string().optional(),
  divisionName: z.string().optional(),
  sourceQuote: z.string().optional(),
});
const ClimateSchema = z.object({
  category: z.string(),
  name: z.string(),
  value: z.number().optional(),
  unit: z.string().optional(),
  description: z.string().optional(),
  targetValue: z.number().optional(),
  targetYear: z.number().int().optional(),
  baseYear: z.number().int().optional(),
});
const PolicySchema = z.object({
  name: z.string(),
  provider: z.string().optional(),
  description: z.string().optional(),
  sourceText: z.string().optional(),
});
const CapabilitySchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  owner: z.string().optional(),
  type: z.string().optional(),
  status: z.string().optional(),
});
const ChallengeSchema = z.object({
  title: z.string(),
  problem: z.string(),
  solution: z.string(),
  mechanism: z.string().optional(),
  metrics: z.string().optional(),
  themes: z.string().optional(),
});
const ExtInfSchema = z.object({
  type: z.enum(["regulatory", "market", "technology"]).catch("market"),
  name: z.string(),
  description: z.string(),
  impact: z.string().optional(),
});
const EntRiskSchema = z.object({
  category: z.string(),
  name: z.string(),
  description: z.string(),
  severity: z.enum(["low", "medium", "high"]).optional().catch(undefined),
  trend: z.enum(["improving", "stable", "worsening"]).optional().catch(undefined),
});
const QuoteSchema = z.object({
  speaker: z.string(),
  role: z.string(),
  quote: z.string(),
  topic: z.string().optional(),
});
const SegmentSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  revenue: z.string().optional(),
  leader: z.string().optional(),
});
const ObjectiveSchema = z.object({
  objective: z.string(),
  keyResult: z.string().optional(),
  owner: z.string().optional(),
  metric: z.string().optional(),
});
const InitiativeSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  status: z.string().optional(),
  owner: z.string().optional(),
});

const GroundedFactsSchema = z.object({
  executives: z.array(ExecutiveSchema),
  companyFacts: CompanyFactsSchema,
  sustainabilityReporting: z.object({
    period: z.string().optional(),
    frameworks: z.array(z.string()).optional(),
    basis: z.string().optional(),
    materiality: z.string().optional(),
    targetPresentation: z.string().optional(),
    thirdPartyAssetTreatment: z.string().optional(),
    assurance: z.string().optional(),
    integrationFramework: z.string().optional(),
    integrationFocusAreas: z.array(z.string()).optional(),
    sensitiveBusinessControls: z.string().optional(),
    sources: z.array(z.string()).optional(),
  }).optional(),
  financialKpis: z.array(FinKpiSchema),
  reviewedFinancialKpis: z.array(FinKpiSchema).optional(),
  businessSegments: z.array(z.object({
    name: z.string(),
    description: z.string().optional(),
    revenue: z.string().optional(),
    leader: z.string().optional(),
  })).optional(),
  reviewedBusinessSegments: z.array(z.object({
    name: z.string(),
    description: z.string().optional(),
    revenue: z.string().optional(),
    leader: z.string().optional(),
  })).optional(),
  climateMetrics: z.array(ClimateSchema),
  policies: z.array(PolicySchema),
  capabilities: z.array(CapabilitySchema),
  challenges: z.array(ChallengeSchema),
  externalInfluences: z.array(ExtInfSchema),
  enterpriseRisks: z.array(EntRiskSchema),
  executiveQuotes: z.array(QuoteSchema),
});

// Anthropic's JSON-tool schema rejects dense optional/nullable object schemas.
// Keep provider-facing fields required and flat where possible; the normalizer
// below converts blank strings back to omitted domain fields after validation.
const ExtractedExecutiveSchema = z.object({
  title: z.string(),
  name: z.string(),
  since: z.string(),
  sourceQuote: z.string(),
});
const ExtractedQuoteSchema = z.object({
  speaker: z.string(),
  role: z.string(),
  quote: z.string(),
  topic: z.string(),
});
const ExtractedKpiSchema = z.object({
  name: z.string(),
  currentValue: z.string(),
  currentPeriod: z.string(),
  priorValue: z.string(),
  priorPeriod: z.string(),
  targetValue: z.string(),
  targetPeriod: z.string(),
  unit: z.string(),
  category: z.string(),
  divisionName: z.string(),
  sourceQuote: z.string(),
});
const ExtractedClimateSchema = z.object({
  category: z.string(),
  name: z.string(),
  value: z.string(),
  unit: z.string(),
  description: z.string(),
  targetValue: z.string(),
  targetYear: z.string(),
  baseYear: z.string(),
});
const ExtractedPolicySchema = z.object({
  name: z.string(),
  provider: z.string(),
  description: z.string(),
  sourceText: z.string(),
});
const ExtractedCapabilitySchema = z.object({
  name: z.string(),
  description: z.string(),
  owner: z.string(),
  type: z.string(),
  status: z.string(),
});
const ExtractedChallengeSchema = z.object({
  title: z.string(),
  problem: z.string(),
  solution: z.string(),
  mechanism: z.string(),
  metrics: z.string(),
  themes: z.string(),
});
const ExtractedExternalInfluenceSchema = z.object({
  type: z.string(),
  name: z.string(),
  description: z.string(),
  impact: z.string(),
});
const ExtractedEnterpriseRiskSchema = z.object({
  category: z.string(),
  name: z.string(),
  description: z.string(),
  severity: z.string(),
  trend: z.string(),
});
const ExtractedSegmentSchema = z.object({
  name: z.string(),
  description: z.string(),
  revenue: z.string(),
  leader: z.string(),
});
const ExtractedObjectiveSchema = z.object({
  objective: z.string(),
  keyResult: z.string(),
  owner: z.string(),
  metric: z.string(),
});
const ExtractedInitiativeSchema = z.object({
  name: z.string(),
  description: z.string(),
  status: z.string(),
  owner: z.string(),
});

const GroupProfileSchema = z.object({
  executives: z.array(ExtractedExecutiveSchema),
  employees: z.string(),
  revenue: z.string(),
  currency: z.string(),
  ticker: z.string(),
  headquarters: z.string(),
  founded: z.string(),
  fiscalYear: z.string(),
  regulatoryBody: z.string(),
  tagline: z.string(),
  competitors: z.array(z.string()),
  executiveQuotes: z.array(ExtractedQuoteSchema),
});
const GroupFinancialSchema = z.object({
  financialKpis: z.array(ExtractedKpiSchema),
  climateMetrics: z.array(ExtractedClimateSchema),
});
export const GroupStrategySchema = z.object({
  policies: z.array(ExtractedPolicySchema),
  capabilities: z.array(ExtractedCapabilitySchema),
  challenges: z.array(ExtractedChallengeSchema),
});
const GroupRiskSchema = z.object({
  externalInfluences: z.array(ExtractedExternalInfluenceSchema),
  enterpriseRisks: z.array(ExtractedEnterpriseRiskSchema),
});
const GroupSegmentSchema = z.object({
  businessSegments: z.array(ExtractedSegmentSchema),
  strategicObjectives: z.array(ExtractedObjectiveSchema),
  initiatives: z.array(ExtractedInitiativeSchema),
});

export function splitGroundingText(text: string, overlap = 2000): [string, string] | null {
  if (text.length < 2) return null;
  const midpoint = Math.floor(text.length / 2);
  const minBoundary = Math.floor(text.length * 0.35);
  const maxBoundary = Math.ceil(text.length * 0.65);
  const candidates = [
    text.lastIndexOf("\n", midpoint),
    text.indexOf("\n", midpoint),
    text.lastIndexOf(" ", midpoint),
    text.indexOf(" ", midpoint),
  ].filter(index => index >= minBoundary && index <= maxBoundary);
  const splitAt = candidates.sort((a, b) =>
    Math.abs(a - midpoint) - Math.abs(b - midpoint),
  )[0] ?? midpoint;
  const safeOverlap = Math.max(0, Math.min(overlap, Math.floor(text.length / 8)));
  const left = text.slice(0, Math.min(text.length, splitAt + safeOverlap));
  const right = text.slice(Math.max(0, splitAt - safeOverlap));
  return left && right ? [left, right] : null;
}

type GroundingChunk = {
  filename: string;
  text: string;
  idx: number;
  total: number;
  partLabel?: string;
};

function cleanGroundedString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  if (!text || /^(unknown|n\/?a|na|none|null|—|-|not\s+(specified|disclosed|available|stated|provided|listed|reported|identified|named))$/i.test(text)) {
    return undefined;
  }
  return text;
}

function parseGroundedNumber(value: unknown): number | undefined {
  const text = cleanGroundedString(value)?.replace(/,/g, "");
  if (!text) return undefined;
  const match = text.match(/-?(?:\d+(?:\.\d+)?|\.\d+)/);
  if (!match) return undefined;
  const number = Number(match[0]);
  return Number.isFinite(number) ? number : undefined;
}

function parseGroundedYear(value: unknown): number | undefined {
  const match = cleanGroundedString(value)?.match(/\b(?:19|20)\d{2}\b/);
  return match ? Number(match[0]) : undefined;
}

function cleanFields<T extends Record<string, unknown>>(row: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(row).flatMap(([key, value]) => {
      const cleaned = cleanGroundedString(value);
      return cleaned === undefined ? [] : [[key, cleaned]];
    }),
  ) as Partial<T>;
}

export function documentSnapshotHash(documents: Array<{ filename: string; text: string }>): string {
  const signatures = documents
    .map(document => `${document.filename}\0${createHash("sha256").update(document.text).digest("hex")}`)
    .sort();
  return createHash("sha256").update(signatures.join("\n")).digest("hex");
}

export async function extractGroundedFacts(
  companyName: string,
  documentTexts: Array<{ filename: string; text: string }>,
  checkpoints?: import("./groundingCheckpoints").GroundingCheckpoints,
  options: {
    maxWindows?: number;
    /** Test seam: inject a model instead of the configured onboarding provider. */
    model?: import("@ai-sdk/provider").LanguageModelV3;
  } = {},
): Promise<GroundedFacts> {
  if (!documentTexts.length) {
    throw new Error("No documents provided for grounding extraction");
  }

  // Split the report into overlapping windows. The normal wizard budget is
  // deliberately bounded; an explicitly requested per-job limit can cover a
  // known complete report without increasing work for unrelated tenants.
  const CHUNK_SIZE = 80000;
  const CHUNK_OVERLAP = 8000;
  const MAX_TOTAL_CHUNKS = 6;
  function chunkText(text: string): string[] {
    if (text.length <= CHUNK_SIZE) return [text];
    const out: string[] = [];
    let start = 0;
    while (start < text.length) {
      out.push(text.substring(start, start + CHUNK_SIZE));
      start += CHUNK_SIZE - CHUNK_OVERLAP;
    }
    return out;
  }
  const chunks: GroundingChunk[] = [];
  for (const d of documentTexts) {
    const parts = chunkText(d.text);
    for (let i = 0; i < parts.length; i++) {
      chunks.push({ filename: d.filename, text: parts[i], idx: i + 1, total: parts.length });
    }
  }
  if (options.maxWindows !== undefined
    && (!Number.isInteger(options.maxWindows) || options.maxWindows < 1 || options.maxWindows > 100)) {
    throw new Error("Grounding window limit must be an integer from 1 to 100.");
  }
  const maxWindows = options.maxWindows ?? MAX_TOTAL_CHUNKS;
  const scanChunks = chunks.slice(0, maxWindows);
  const { checkpointGroundingWindow, settleGroundingGroups } = await import("./groundingCheckpoints");
  let completedWindows = 0;
  console.log(`[grounding] scanning ${scanChunks.length}/${chunks.length} window(s) across ${documentTexts.length} document(s) for ${companyName}`);

  // Dedupe key for a row: lower-cased value of its first identifying string
  // field (name/title/speaker/objective/category) so the same fact found in two
  // overlapping windows is merged, not duplicated.
  function rowKey(row: any): string {
    if (typeof row === "string") return `value:${row.trim().toLowerCase()}`;
    for (const f of ["name", "title", "speaker", "objective", "category"]) {
      if (typeof row?.[f] === "string" && row[f].trim()) return `${f}:${row[f].trim().toLowerCase()}`;
    }
    return JSON.stringify(row);
  }
  // Merge a freshly-scanned group result into the accumulator: arrays are
  // concatenated + deduped; the lone object field (companyFacts) only fills
  // blanks so the earliest confident value wins.
  function mergeGroup<T extends Record<string, any>>(acc: T, next: T): T {
    for (const key of Object.keys(next)) {
      const nv = (next as any)[key];
      if (Array.isArray(nv)) {
        const arr = ((acc as any)[key] ||= []) as any[];
        const seen = new Map(arr.map(row => [rowKey(row), row]));
        for (const row of nv) {
          const k = rowKey(row);
          if (!seen.has(k)) {
            arr.push(row);
            seen.set(k, row);
            continue;
          }
          const prior = seen.get(k);
          if (!prior || typeof prior !== "object" || !row || typeof row !== "object") continue;
          for (const [field, value] of Object.entries(row || {})) {
            if (cleanGroundedString(prior[field]) === undefined && cleanGroundedString(value) !== undefined) {
              prior[field] = value;
            }
          }
        }
      } else if (nv && typeof nv === "object") {
        const cur = ((acc as any)[key] ||= {}) as Record<string, any>;
        for (const f of Object.keys(nv)) {
          const fv = nv[f];
          const empty = cur[f] === undefined || cur[f] === null || cur[f] === "" ||
            (Array.isArray(cur[f]) && cur[f].length === 0);
          if (empty && fv !== undefined && fv !== null && fv !== "") cur[f] = fv;
        }
      } else if (typeof nv === "string"
        && cleanGroundedString((acc as any)[key]) === undefined
        && cleanGroundedString(nv) !== undefined) {
        (acc as any)[key] = nv;
      }
    }
    return acc;
  }

  // Run one group against one window. SDK retries are disabled because the
  // explicit retry below has a different prompt/schema-recovery strategy and a
  // bounded deadline.
  // Full-window calls take minutes, so a strictly sequential managed-gateway
  // queue turned a single report into a multi-hour job. Keep parallelism small
  // and bounded; 429s still pause every category through the shared queue.
  // The local CLI stays sequential. GROUNDING_MAX_CONCURRENCY overrides (1–6).
  const provider = resolveWhiteLabelProvider();
  const configuredConcurrency = Number(process.env.GROUNDING_MAX_CONCURRENCY);
  const maxConcurrentCalls = Number.isInteger(configuredConcurrency) && configuredConcurrency >= 1 && configuredConcurrency <= 6
    ? configuredConcurrency
    : provider === "cli" ? 1 : provider === "anthropic" ? 2 : 3;
  const presplitLargeWindows = provider === "anthropic";
  const coverageGaps: GroundingCoverageGap[] = [];
  // Results that contain a recorded gap must never be checkpointed, or an
  // explicit retry would replay the gap instead of re-attempting that section.
  const resultsWithGaps = new WeakSet<object>();
  const withSerializedProviderCall = createGroundingProviderQueue({ maxConcurrentRequests: maxConcurrentCalls });
  async function runGroupOnChunk<T extends z.ZodTypeAny>(
    label: string,
    schema: T,
    guidance: string,
    chunk: GroundingChunk,
  ): Promise<z.infer<T>> {
    const windowLabel = `window ${chunk.idx} of ${chunk.total}${chunk.partLabel ? `, subwindow ${chunk.partLabel}` : ""}`;
    const prompt = `COMPANY: ${companyName}

DOCUMENT: ${chunk.filename} (${windowLabel})
${chunk.text}

Extract authoritative facts using the structured schema. Field guidance:
${guidance}

Only extract facts EXPLICITLY stated in THIS text. For any required string field with no disclosed value, return an empty string. Omit a row if its identifying fact is absent. If a category has no supported facts, return an empty array. Never guess or estimate.`;
    let lastErr: any = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      let requestStartedAt = Date.now();
      try {
        const res = await withSerializedProviderCall(async () => {
          // Time the provider call itself, not the wait for a queue slot.
          requestStartedAt = Date.now();
          console.log(`[grounding] group "${label}" ${windowLabel} attempt ${attempt} started`);
          const abort = new AbortController();
          const timer = setTimeout(() => abort.abort(), GROUNDING_CALL_TIMEOUT_MS);
          try {
            return await generateObject({
              model: options.model ?? anthropic("claude-sonnet-4-5"),
              schema,
              system: EXTRACTION_SYSTEM_PROMPT,
              prompt,
              maxOutputTokens: 16000,
              maxRetries: 0,
              abortSignal: abort.signal,
              providerOptions: { anthropic: { structuredOutputMode: 'jsonTool' } },
            });
          } finally {
            clearTimeout(timer);
          }
        });
        console.log(`[grounding] group "${label}" ${windowLabel} ok in ${Date.now() - requestStartedAt}ms`);
        return res.object;
      } catch (err: any) {
        lastErr = err;
        if (NoObjectGeneratedError.isInstance(err)) {
          // A complete response with minor shape deviations is recovered
          // locally without another paid call. Truncated output is not.
          const finishReason = (err as any).finishReason;
          if (finishReason !== "length") {
            const recovered = recoverGroundingResponse(schema, (err as any).text);
            if (recovered !== undefined) {
              console.warn(`[grounding] group "${label}" ${windowLabel} recovered a complete response that did not strictly match the schema`);
              return recovered;
            }
          }
          console.warn(`[grounding] group "${label}" ${windowLabel} unrecoverable response (finish: ${finishReason ?? "unknown"})`);
        }
        console.warn(`[grounding] group "${label}" ${windowLabel} attempt ${attempt} failed after ${Date.now() - requestStartedAt}ms: ${err.message}`);
        if (isPermanentProviderError(err)) {
          throw new PermanentGroundingError(describePermanentProviderError(err), err);
        }
        const rateLimited = isGroundingRateLimit(err);
        if (rateLimited && attempt < 3) {
          const waitMs = groundingRetryDelayMs(err, attempt);
          console.warn(`[grounding] rate limited; shared provider cooldown before retrying ${label} ${windowLabel} (at least ${waitMs}ms)`);
          continue;
        } else if (shouldSplitGroundingWindow(err)) {
          // Repeating the same structured prompt wastes another paid call.
          // Delegate to smaller, checkpointed subwindows (or record a gap).
          break;
        } else if (!rateLimited && attempt < 2) {
          continue;
        } else {
          break;
        }
      }
    }
    console.error(`[grounding] group "${label}" ${windowLabel} gave up: ${lastErr?.message || "unknown error"}`);
    const failure = new Error(`Report grounding failed for ${label}, ${chunk.filename} ${windowLabel}: ${lastErr?.message || "unknown error"}`);
    (failure as any).cause = lastErr;
    (failure as any).finishReason = lastErr?.finishReason;
    throw failure;
  }

  // Scan a group across ALL windows SEQUENTIALLY (one window at a time so we never
  // hold multiple large prompts in flight) and merge every window's findings.
  async function scanGroup<T extends z.ZodTypeAny>(
    label: string,
    schema: T,
    guidance: string,
    empty: z.infer<T>,
  ): Promise<z.infer<T>> {
    let acc: any = structuredClone(empty);
    async function scanChunk(
      chunk: GroundingChunk,
      checkpointKey: string,
      depth = 0,
    ): Promise<z.infer<T>> {
      // A window that still fails after bounded recovery becomes a visible
      // coverage gap instead of discarding every other completed window.
      // It is not checkpointed, so an explicit retry re-attempts only it.
      function recordGap(cause: any): z.infer<T> {
        if (cause instanceof PermanentGroundingError) throw cause;
        const window = `window ${chunk.idx} of ${chunk.total}${chunk.partLabel ? `, subwindow ${chunk.partLabel}` : ""}`;
        const reason = isOversizedWindowFailure(cause) || isOversizedWindowFailure(cause?.cause)
          ? "response too large or timed out"
          : "response did not match the extraction format";
        console.warn(`[grounding] recording coverage gap for ${label} ${chunk.filename} ${window}: ${reason}`);
        coverageGaps.push({ group: label, document: chunk.filename, window, reason });
        const placeholder = structuredClone(empty);
        resultsWithGaps.add(placeholder);
        return placeholder;
      }
      async function splitChunk(cause?: unknown): Promise<z.infer<T>> {
        if (depth >= MAX_SPLIT_DEPTH || chunk.text.length < 6000) {
          if (cause) return recordGap(cause);
          throw new Error(`Cannot split ${label} ${chunk.filename} below the configured grounding limits.`);
        }
        const parts = splitGroundingText(chunk.text);
        if (!parts) {
          if (cause) return recordGap(cause);
          throw new Error(`Cannot split ${label} ${chunk.filename} at this text boundary.`);
        }
        if (cause) {
          console.warn(`[grounding] splitting ${label} ${chunk.filename} ${chunk.partLabel ? `subwindow ${chunk.partLabel}` : `window ${chunk.idx}`} after schema failure or timeout`);
        } else {
          console.log(`[grounding] pre-splitting large ${label} ${chunk.filename} ${chunk.partLabel ? `subwindow ${chunk.partLabel}` : `window ${chunk.idx}`} (${chunk.text.length} chars)`);
        }
        const [leftText, rightText] = parts;
        const leftLabel = `${chunk.partLabel || ""}a`;
        const rightLabel = `${chunk.partLabel || ""}b`;
        const [leftOutcome, rightOutcome] = await Promise.allSettled([
          scanChunk(
            { ...chunk, text: leftText, partLabel: leftLabel },
            `${checkpointKey}:split${depth + 1}:0`,
            depth + 1,
          ),
          scanChunk(
            { ...chunk, text: rightText, partLabel: rightLabel },
            `${checkpointKey}:split${depth + 1}:1`,
            depth + 1,
          ),
        ]);
        if (leftOutcome.status === "rejected") throw leftOutcome.reason;
        if (rightOutcome.status === "rejected") throw rightOutcome.reason;
        const combined = mergeGroup(structuredClone(empty), leftOutcome.value);
        mergeGroup(combined, rightOutcome.value);
        if (resultsWithGaps.has(leftOutcome.value) || resultsWithGaps.has(rightOutcome.value)) {
          resultsWithGaps.add(combined);
        } else {
          await checkpoints?.saveCheckpoint(checkpointKey, combined);
        }
        return combined;
      }

      if (presplitLargeWindows && chunk.text.length > 25000) {
        // Reuse a completed root before splitting. If it is missing, divide
        // oversized direct-provider inputs up front instead of spending two
        // minutes on a request that the server will abort.
        const existing = await checkpoints?.loadCheckpoint?.(checkpointKey);
        if (existing !== undefined) {
          try {
            return schema.parse(existing);
          } catch (error) {
            if (!(error instanceof z.ZodError)) throw error;
          }
        }
        return splitChunk();
      }
      // On retry, a window that was already split resumes from its saved
      // pieces instead of paying again for the request that failed before.
      if (depth < MAX_SPLIT_DEPTH && await checkpoints?.loadCheckpoint(checkpointKey) === undefined) {
        const [leftSaved, rightSaved] = await Promise.all([
          checkpoints?.loadCheckpoint(`${checkpointKey}:split${depth + 1}:0`),
          checkpoints?.loadCheckpoint(`${checkpointKey}:split${depth + 1}:1`),
        ]);
        if (leftSaved !== undefined || rightSaved !== undefined) return splitChunk();
      }
      try {
        return await checkpointGroundingWindow(
          checkpoints,
          checkpointKey,
          () => runGroupOnChunk(label, schema, guidance, chunk),
          value => schema.parse(value),
        );
      } catch (error: any) {
        if (error instanceof PermanentGroundingError) throw error;
        const recoverableWindowFailure = error instanceof z.ZodError || shouldSplitGroundingWindow(error);
        if (!recoverableWindowFailure) throw error;
        // Only oversized/timed-out windows benefit from smaller pieces. A
        // complete-but-unrecoverable response is recorded without paying for
        // up to dozens of smaller calls.
        if (!(isOversizedWindowFailure(error) || isOversizedWindowFailure(error?.cause))) return recordGap(error);
        return splitChunk(error);
      }
    }
    for (let batchStart = 0; batchStart < scanChunks.length; batchStart += maxConcurrentCalls) {
      const batch = scanChunks.slice(batchStart, batchStart + maxConcurrentCalls);
      const outcomes = await Promise.allSettled(batch.map((chunk, offset) =>
        scanChunk(chunk, `${label}:v2:${batchStart + offset}`)));
      // Settle every launched window before surfacing any error. Successfully
      // completed siblings already wrote their own checkpoints and can be reused.
      for (const outcome of outcomes) {
        if (outcome.status === "rejected") throw outcome.reason;
      }
      for (const outcome of outcomes) {
        if (outcome.status !== "fulfilled") continue;
        completedWindows += 1;
        await checkpoints?.onProgress?.(completedWindows, scanChunks.length * 5);
        acc = mergeGroup(acc, outcome.value);
      }
    }
    return acc;
  }

  // Category loops run together under the same bounded provider queue. A
  // rate-limit response pauses new requests across every category.
  const [profile, financial, strategy, risk, segments] = await settleGroundingGroups([
    scanGroup("profile", GroupProfileSchema,
      `- executives: title (e.g. "CEO"), name, since (year), sourceQuote. Include the FULL leadership team — group officers AND business/segment leaders (e.g. "President, North America").\n- employees, revenue, currency (ISO), ticker (exchange.symbol), headquarters, founded (year), fiscalYear, regulatoryBody, tagline, competitors\n- executiveQuotes: speaker, role, quote, topic. Quotes must be verbatim.\n- For companyFacts that are not explicitly stated in this window, use an empty string; competitors must be an empty array if none are named.`,
      { executives: [], employees: "", revenue: "", currency: "", ticker: "", headquarters: "", founded: "", fiscalYear: "", regulatoryBody: "", tagline: "", competitors: [], executiveQuotes: [] }),
    scanGroup("financial", GroupFinancialSchema,
       `- financialKpis: name, currentValue, currentPeriod, priorValue, priorPeriod, targetValue, targetPeriod, unit, category, divisionName, sourceQuote. Capture reported metrics including revenue, net income, combined ratio, ROE, EPS, book value, AUM, margins and growth rates. If a metric belongs to a specifically named segment, put its exact reported segment name in divisionName; otherwise use an empty string. Keep the exact reported periods and never relabel an actual as a target.\n- climateMetrics: category, name, value, unit, description, targetValue, targetYear, baseYear. Numeric values go in the string fields without changing their units; use empty strings when absent.`,
      { financialKpis: [], climateMetrics: [] }),
    scanGroup("strategy", GroupStrategySchema,
      `- policies: regulatory frameworks the company is subject to (name, provider, description)\n- capabilities: name, description, type (e.g. "business" or "enabler"), owner, status\n- challenges: title, problem, solution, mechanism, metrics, themes. Use empty strings for unreported attributes.`,
      { policies: [], capabilities: [], challenges: [] }),
    scanGroup("risk", GroupRiskSchema,
      `- externalInfluences: type ("regulatory"|"market"|"technology"), name, description, impact\n- enterpriseRisks: category, name, description, severity ("low"|"medium"|"high"), trend ("improving"|"stable"|"worsening"). Use empty strings when severity or trend is not disclosed.`,
      { externalInfluences: [], enterpriseRisks: [] }),
    scanGroup("segments", GroupSegmentSchema,
      `- businessSegments: the company's reportable operating segments / business divisions (name, description, revenue with units, leader if named). Use the segment names EXACTLY as reported.\n- strategicObjectives: stated strategic goals / OKRs (objective, keyResult, owner, metric).\n- initiatives: named strategic programs, transformation projects or investments (name, description, status, owner). Use empty strings for unreported attributes.`,
      { businessSegments: [], strategicObjectives: [], initiatives: [] }),
  ]);

  // Isolated gaps are reported; widespread failure means the analysis is not
  // usable and must not be saved as if it were complete.
  const maxGaps = Math.max(2, Math.floor(scanChunks.length * 5 * 0.2));
  if (coverageGaps.length > maxGaps) {
    throw new Error(`Report analysis could not read ${coverageGaps.length} report sections (limit ${maxGaps}). Completed sections were saved; retry to re-attempt only the failed sections.`);
  }

  const profileExecutives = profile.executives.flatMap(row => {
    const title = cleanGroundedString(row.title);
    const name = cleanGroundedString(row.name);
    if (!title || !name) return [];
    return [{ title, name, ...cleanFields({ since: row.since, sourceQuote: row.sourceQuote }) }];
  });
  const companyFacts: GroundedFacts["companyFacts"] = {};
  const employeeCount = parseGroundedNumber(profile.employees);
  if (employeeCount !== undefined && Number.isInteger(employeeCount) && employeeCount > 0) companyFacts.employees = employeeCount;
  for (const key of ["revenue", "currency", "ticker", "headquarters", "founded", "fiscalYear", "regulatoryBody", "tagline"] as const) {
    const value = cleanGroundedString(profile[key]);
    if (value) companyFacts[key] = value;
  }
  const competitors = profile.competitors.map(cleanGroundedString).filter((value): value is string => Boolean(value));
  if (competitors.length) companyFacts.competitors = competitors;

  const financialKpis = financial.financialKpis.flatMap(row => {
    const name = cleanGroundedString(row.name);
    if (!name) return [];
    const currentValue = cleanGroundedString(row.currentValue);
    const currentPeriod = cleanGroundedString(row.currentPeriod);
    const priorValue = cleanGroundedString(row.priorValue);
    const priorPeriod = cleanGroundedString(row.priorPeriod);
    const targetValue = cleanGroundedString(row.targetValue);
    const targetPeriod = cleanGroundedString(row.targetPeriod);
    const sourceQuote = cleanGroundedString(row.sourceQuote);
    if (!currentValue && !priorValue && !targetValue) return [];
    const currentYear = parseGroundedYear(currentPeriod);
    const priorYear = parseGroundedYear(priorPeriod);
    const targetYear = parseGroundedYear(targetPeriod);
    const actualForYear = (year: number) =>
      (currentYear === year ? currentValue : undefined) ||
      (priorYear === year ? priorValue : undefined);
    return [{
      name,
      currentValue, currentPeriod, priorValue, priorPeriod, targetValue, targetPeriod,
      value2025: actualForYear(2025),
      value2024: actualForYear(2024),
      value2023: actualForYear(2023),
      target2025: targetYear === 2025 ? targetValue : undefined,
       ...cleanFields({ unit: row.unit, category: row.category, divisionName: row.divisionName, sourceQuote }),
    }];
  });
  const climateMetrics = financial.climateMetrics.flatMap(row => {
    const category = cleanGroundedString(row.category);
    const name = cleanGroundedString(row.name);
    if (!category || !name) return [];
    return [{
      category,
      name,
      value: parseGroundedNumber(row.value),
      targetValue: parseGroundedNumber(row.targetValue),
      targetYear: parseGroundedYear(row.targetYear),
      baseYear: parseGroundedYear(row.baseYear),
      ...cleanFields({ unit: row.unit, description: row.description }),
    }];
  });
  const policies = strategy.policies.flatMap(row => {
    const name = cleanGroundedString(row.name);
    return name ? [{ name, ...cleanFields({ provider: row.provider, description: row.description, sourceText: row.sourceText }) }] : [];
  });
  const capabilities = strategy.capabilities.flatMap(row => {
    const name = cleanGroundedString(row.name);
    return name ? [{ name, ...cleanFields({ description: row.description, owner: row.owner, type: row.type, status: row.status }) }] : [];
  });
  const challenges = strategy.challenges.flatMap(row => {
    const title = cleanGroundedString(row.title);
    const problem = cleanGroundedString(row.problem);
    if (!title || !problem) return [];
    return [{ title, problem, solution: cleanGroundedString(row.solution) || "", ...cleanFields({ mechanism: row.mechanism, metrics: row.metrics, themes: row.themes }) }];
  });
  const externalInfluences = risk.externalInfluences.flatMap(row => {
    const type = cleanGroundedString(row.type)?.toLowerCase();
    const name = cleanGroundedString(row.name);
    const description = cleanGroundedString(row.description);
    if (!name || !description || !["regulatory", "market", "technology"].includes(type || "")) return [];
    return [{ type: type as "regulatory" | "market" | "technology", name, description, ...cleanFields({ impact: row.impact }) }];
  });
  const enterpriseRisks = risk.enterpriseRisks.flatMap(row => {
    const category = cleanGroundedString(row.category);
    const name = cleanGroundedString(row.name);
    const description = cleanGroundedString(row.description);
    if (!category || !name || !description) return [];
    const severity = cleanGroundedString(row.severity)?.toLowerCase();
    const trend = cleanGroundedString(row.trend)?.toLowerCase();
    return [{
      category, name, description,
      severity: ["low", "medium", "high"].includes(severity || "") ? severity as "low" | "medium" | "high" : undefined,
      trend: ["improving", "stable", "worsening"].includes(trend || "") ? trend as "improving" | "stable" | "worsening" : undefined,
    }];
  });
  const executiveQuotes = profile.executiveQuotes.flatMap(row => {
    const quote = cleanGroundedString(row.quote);
    if (!quote) return [];
    return [{ quote, speaker: cleanGroundedString(row.speaker) || "", role: cleanGroundedString(row.role) || "", ...cleanFields({ topic: row.topic }) }];
  });
  const businessSegments = segments.businessSegments.flatMap(row => {
    const name = cleanGroundedString(row.name);
    return name ? [{ name, ...cleanFields({ description: row.description, revenue: row.revenue, leader: row.leader }) }] : [];
  });
  const strategicObjectives = segments.strategicObjectives.flatMap(row => {
    const objective = cleanGroundedString(row.objective);
    return objective ? [{ objective, ...cleanFields({ keyResult: row.keyResult, owner: row.owner, metric: row.metric }) }] : [];
  });
  const initiatives = segments.initiatives.flatMap(row => {
    const name = cleanGroundedString(row.name);
    return name ? [{ name, ...cleanFields({ description: row.description, status: row.status, owner: row.owner }) }] : [];
  });

  const facts: GroundedFacts = {
    source: documentTexts.map((d) => d.filename).join(", "),
    extractedAt: new Date().toISOString(),
    documents: documentTexts.map((d) => d.filename),
    documentSnapshotHash: documentSnapshotHash(documentTexts),
    coverage: {
      scannedWindows: scanChunks.length,
      totalWindows: chunks.length,
      unscannedWindows: chunks.slice(scanChunks.length).map(chunk => ({
        document: chunk.filename,
        window: `window ${chunk.idx} of ${chunk.total}`,
      })),
      gaps: coverageGaps,
    },
    executives: profileExecutives,
    companyFacts,
    financialKpis,
    climateMetrics,
    policies,
    capabilities,
    challenges,
    externalInfluences,
    enterpriseRisks,
    executiveQuotes,
    businessSegments,
    strategicObjectives,
    initiatives,
  };

  const totalExtracted =
    facts.executives.length +
    facts.financialKpis.length +
    facts.climateMetrics.length +
    facts.policies.length +
    facts.capabilities.length +
    facts.challenges.length +
    facts.externalInfluences.length +
    facts.enterpriseRisks.length +
    facts.executiveQuotes.length +
    (facts.businessSegments?.length || 0) +
    (facts.strategicObjectives?.length || 0) +
    (facts.initiatives?.length || 0);
  if (totalExtracted === 0) {
    throw new Error("Grounding extraction returned zero valid facts after schema validation");
  }
  console.log(`[grounding] full-report scan complete for ${companyName}: ${facts.executives.length} execs, ${facts.financialKpis.length} KPIs, ${facts.businessSegments?.length || 0} segments, ${facts.strategicObjectives?.length || 0} objectives, ${facts.initiatives?.length || 0} initiatives, ${facts.enterpriseRisks.length} risks, ${facts.policies.length} policies`);

  return facts;
}

/**
 * Match an executive entry by canonical role (CEO/CFO/CRO) using the same
 * regex rules `overrideConfigWithGroundedFacts` and `applyGroundedFactsToDashboard`
 * use, so override behaviour stays consistent. Exposed for regression tests.
 */
const PLACEHOLDER_NAME_RE = /not\s+(specified|disclosed|available|stated|provided|listed|named|identified|in\s+document)|^(n\/?a|na|none|tbd|unknown|to\s+be\s+determined|null|—|-)$/i;

/**
 * True when a name string is a non-name placeholder ("Not specified in
 * document", "Unknown", "N/A", blank). Used so 10-K grounding never overwrites
 * a real, researched leader name with a placeholder, and placeholders never
 * reach the UI. (A 10-K names officers by reference to the proxy, so the parser
 * legitimately returns "not specified" — that must not clobber good research.)
 */
export function isPlaceholderName(name?: string | null): boolean {
  if (!name) return true;
  const t = name.trim();
  if (!t) return true;
  return PLACEHOLDER_NAME_RE.test(t);
}

export function findExecutiveByRole<T extends { title: string }>(
  executives: T[] | undefined | null,
  role: 'ceo' | 'cfo' | 'cro',
): T | undefined {
  if (!executives) return undefined;
  const patterns: Record<typeof role, RegExp> = {
    ceo: /chief\s+executive|^ceo$/i,
    cfo: /chief\s+financial|^cfo$/i,
    cro: /chief\s+risk|^cro$/i,
  };
  const pat = patterns[role];
  return executives.find((e) => pat.test(e.title));
}

export async function getGroundedFacts(configId: string): Promise<GroundedFacts | null> {
  const rows = await db
    .select({ groundedFacts: whiteLabelConfigs.groundedFacts })
    .from(whiteLabelConfigs)
    .where(eq(whiteLabelConfigs.id, configId));
  if (!rows.length || !rows[0].groundedFacts) return null;
  try {
    return resolveGroundedFactsForApplication(JSON.parse(rows[0].groundedFacts));
  } catch {
    return null;
  }
}

/**
 * Turn a saved raw extraction into the allowlisted facts that may reach the
 * dashboard. Until a reviewer explicitly marks the review ready, preserve the
 * historical raw-facts behavior. Once ready, omitted fields and empty arrays
 * are treated as excluded so unrelated group facts cannot leak into a
 * subsidiary or business-unit dashboard.
 */
export function resolveGroundedFactsForApplication(facts: GroundedFacts): GroundedFacts {
  const review = facts.reviewedExtraction;
  if (!review?.applicationReady) return facts;
  const approved = review.reviewedFacts || {};
  return {
    ...facts,
    ...approved,
    source: facts.source,
    extractedAt: facts.extractedAt,
    documents: facts.documents,
    documentSnapshotHash: facts.documentSnapshotHash,
    reviewedExtraction: review,
    executives: approved.executives ?? [],
    companyFacts: approved.companyFacts ?? {},
    sustainabilityReporting: approved.sustainabilityReporting,
    financialKpis: approved.financialKpis ?? [],
    reviewedFinancialKpis: approved.reviewedFinancialKpis ?? approved.financialKpis ?? [],
    climateMetrics: approved.climateMetrics ?? [],
    policies: approved.policies ?? [],
    capabilities: approved.capabilities ?? [],
    challenges: approved.challenges ?? [],
    externalInfluences: approved.externalInfluences ?? [],
    enterpriseRisks: approved.enterpriseRisks ?? [],
    executiveQuotes: approved.executiveQuotes ?? [],
    businessSegments: approved.businessSegments ?? [],
    reviewedBusinessSegments: approved.reviewedBusinessSegments ?? approved.businessSegments ?? [],
    strategicObjectives: approved.strategicObjectives ?? [],
    initiatives: approved.initiatives ?? [],
  };
}

export async function saveGroundedFacts(configId: string, facts: GroundedFacts): Promise<void> {
  await db
    .update(whiteLabelConfigs)
    .set({ groundedFacts: JSON.stringify(facts), updatedAt: new Date() })
    .where(eq(whiteLabelConfigs.id, configId));
}

/**
 * Override executive/company config fields with grounded facts.
 * Called BEFORE applyWhiteLabel to make Perplexity research match the PDF.
 */
export async function overrideConfigWithGroundedFacts(configId: string): Promise<{
  overridden: string[];
  facts: GroundedFacts | null;
}> {
  const facts = await getGroundedFacts(configId);
  if (!facts) return { overridden: [], facts: null };

  const updates: any = {};
  const overridden: string[] = [];

  const ceo = findExecutiveByRole(facts.executives, 'ceo');
  const cfo = findExecutiveByRole(facts.executives, 'cfo');
  const cro = findExecutiveByRole(facts.executives, 'cro');

  if (ceo?.name && !isPlaceholderName(ceo.name)) {
    updates.ceo = ceo.name;
    overridden.push(`ceo→${ceo.name}`);
  }
  if (cfo?.name && !isPlaceholderName(cfo.name)) {
    updates.cfo = cfo.name;
    overridden.push(`cfo→${cfo.name}`);
  }
  if (cro?.name && !isPlaceholderName(cro.name)) {
    updates.cro = cro.name;
    overridden.push(`cro→${cro.name}`);
  }

  const cf = facts.companyFacts;
  if (cf.employees) {
    updates.employees = cf.employees;
    overridden.push(`employees→${cf.employees}`);
  }
  if (cf.revenue) {
    updates.revenue = cf.revenue;
    overridden.push(`revenue→${cf.revenue}`);
  }
  if (cf.currency) updates.currency = cf.currency;
  if (cf.ticker) updates.ticker = cf.ticker;
  if (cf.headquarters) updates.headquarters = cf.headquarters;
  if (cf.fiscalYear) updates.fiscalYear = cf.fiscalYear;
  if (cf.regulatoryBody) updates.regulatoryBody = cf.regulatoryBody;
  if (cf.tagline) updates.tagline = cf.tagline;
  if (cf.competitors?.length) updates.competitors = JSON.stringify(cf.competitors);

  // Also patch the aiResearchData blob so applyWhiteLabel uses correct values downstream
  const cfgRows = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (cfgRows.length && cfgRows[0].aiResearchData) {
    try {
      const research = JSON.parse(cfgRows[0].aiResearchData);
      if (ceo?.name && !isPlaceholderName(ceo.name)) research.ceo = ceo.name;
      if (cfo?.name && !isPlaceholderName(cfo.name)) research.cfo = cfo.name;
      if (cro?.name && !isPlaceholderName(cro.name)) research.cro = cro.name;
      if (cf.employees) research.employees = cf.employees;
      if (cf.revenue) research.revenue = cf.revenue;
      if (cf.revenueLastYear) research.revenueLastYear = cf.revenueLastYear;
      if (cf.totalBusinessVolume) research.totalBusinessVolume = cf.totalBusinessVolume;
      if (cf.totalBusinessVolumeLastYear) research.totalBusinessVolumeLastYear = cf.totalBusinessVolumeLastYear;
      if (cf.operatingProfit) research.operatingProfit = cf.operatingProfit;
      if (cf.operatingProfitLastYear) research.operatingProfitLastYear = cf.operatingProfitLastYear;
      if (cf.revenueBasis) research.revenueBasis = cf.revenueBasis;
      if (cf.currency) research.currency = cf.currency;
      if (cf.ticker) research.ticker = cf.ticker;
      if (cf.headquarters) research.headquarters = cf.headquarters;
      if (cf.fiscalYear) research.fiscalYear = cf.fiscalYear;
      if (cf.founded) research.founded = cf.founded;
      updates.aiResearchData = JSON.stringify(research);
    } catch {
      // ignore parse errors
    }
  }

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = new Date();
    await db.update(whiteLabelConfigs).set(updates).where(eq(whiteLabelConfigs.id, configId));
  }

  return { overridden, facts };
}

export function emptyGroundedFacts(): GroundedFacts {
  return {
    source: "researched",
    extractedAt: new Date().toISOString(),
    documents: [],
    executives: [],
    companyFacts: {},
    financialKpis: [],
    climateMetrics: [],
    policies: [],
    capabilities: [],
    challenges: [],
    externalInfluences: [],
    enterpriseRisks: [],
    executiveQuotes: [],
  };
}

/**
 * After applyWhiteLabel completes, populate the 8 tables that the wizard skips:
 * policies, capabilities, challenges, climateMetrics, enterpriseRisks,
 * external influence dependencies, podcasts (from quotes), and overrides
 * companyOverview executives.
 *
 * Pure consumer of grounded_facts — the strategy-fact research fallback that
 * fills empty policies/capabilities/challenges lives in the White-Label Data
 * Enrichment Service (`enrichWhiteLabelData`), which runs it before calling this.
 */
export async function applyGroundedFactsToDashboard(configId: string): Promise<{
  inserted: Record<string, number>;
}> {
  const facts = await getGroundedFacts(configId);

  if (!facts) return { inserted: {} };

  const inserted: Record<string, number> = {
    policies: 0,
    capabilities: 0,
    challenges: 0,
    climateMetrics: 0,
    enterpriseRisks: 0,
    externalInfluences: 0,
    podcasts: 0,
    divisionKpis: 0,
  };

  const ceo = findExecutiveByRole(facts.executives, 'ceo');
  const cfo = findExecutiveByRole(facts.executives, 'cfo');
  const cro = findExecutiveByRole(facts.executives, 'cro');
  if (ceo || cfo || cro) {
    const ovUpdate: any = {};
    if (ceo?.name && !isPlaceholderName(ceo.name)) ovUpdate.ceo = ceo.name;
    if (cfo?.name && !isPlaceholderName(cfo.name)) ovUpdate.cfo = cfo.name;
    if (cro?.name && !isPlaceholderName(cro.name)) ovUpdate.cro = cro.name;
    if (Object.keys(ovUpdate).length > 0) {
      await db.update(companyOverview).set(ovUpdate).where(eq(companyOverview.configId, configId));
    }
  }

  // FINANCIAL KPIs scanned from the report → division_kpis (the documented KPI
  // source of truth). Route segment facts to their named division when possible,
  // dedupe within that division, and keep identical metric names valid across
  // different segments. Re-runs first wipe their own prior grounded rows.
  const finKpis = (facts.reviewedFinancialKpis ?? facts.financialKpis) || [];
  if (finKpis.length > 0) {
    const divRows = await db
      .select({ id: divisions.id, name: divisions.name, parentId: divisions.parentId })
      .from(divisions)
      .where(eq(divisions.configId, configId));
    if (divRows.length > 0) {
      await db.delete(divisionKpis).where(and(
        eq(divisionKpis.configId, configId),
        eq(divisionKpis.source, "grounded-10k"),
      ));
      const existing = await db
        .select({ name: divisionKpis.name, divisionId: divisionKpis.divisionId })
        .from(divisionKpis)
        .where(eq(divisionKpis.configId, configId));
      const seen = new Set(existing.map((r) =>
        groundedKpiDivisionKey(r.divisionId, r.name || ""),
      ));
      for (let i = 0; i < finKpis.length; i++) {
        const k = finKpis[i];
        const divisionId = resolveGroundedKpiDivisionId(k, divRows);
        const key = groundedKpiDivisionKey(divisionId || "", k.name || "");
        const periodSlots = resolveGroundedFinancialKpiSlots(k);
        if (!k.name?.trim() || !divisionId || seen.has(key)
          || (!periodSlots.value2023 && !periodSlots.value2024 && !periodSlots.target2025)) continue;
        seen.add(key);
        await db.insert(divisionKpis).values({
          id: `${configId}-grounded-kpi-${i + 1}`,
          divisionId,
          name: k.name,
          value2023: periodSlots.value2023,
          value2024: periodSlots.value2024,
          target2025: periodSlots.target2025,
          unit: k.unit || null,
          trend: "stable",
          status: "on-track",
          source: "grounded-10k",
          configId,
        }).onConflictDoNothing();
        inserted.divisionKpis++;
      }
    }
  }

  // Wipe previously grounded rows for this config so re-runs are idempotent
  await db.delete(policies).where(and(eq(policies.configId, configId), sql`${policies.documentId} LIKE 'grounded-%'`));
  await db.delete(podcasts).where(and(eq(podcasts.configId, configId), sql`${podcasts.title} LIKE 'Grounded:%'`));
  await db.delete(capabilities).where(and(eq(capabilities.configId, configId), sql`${capabilities.externalSystem} = 'grounded'`));
  await db.delete(challenges).where(and(eq(challenges.configId, configId), sql`${challenges.id} LIKE ${configId + '-grounded-ch-%'}`));
  await db.delete(climateMetrics).where(and(eq(climateMetrics.configId, configId), sql`${climateMetrics.source} = 'grounded'`));
  await db.delete(enterpriseRisks).where(and(eq(enterpriseRisks.configId, configId), sql`${enterpriseRisks.id} LIKE ${configId + '-grounded-er-%'}`));
  await db.delete(dependencies).where(and(
    eq(dependencies.configId, configId),
    sql`${dependencies.dependencyType} IN ('regulatory','market','technology')`,
    sql`${dependencies.name} LIKE 'Grounded:%'`
  ));

  // POLICIES
  for (let i = 0; i < facts.policies.length; i++) {
    const p = facts.policies[i];
    await db.insert(policies).values({
      name: p.name,
      provider: p.provider || "Regulatory Authority",
      documentId: `grounded-${i + 1}`,
      sourceText: p.sourceText || p.description || null,
      generatedCode: `# ${p.name}\n\n${p.description || ""}\n\nProvider: ${p.provider || "N/A"}\n`,
      codeFormat: "yaml",
      configId,
    });
    inserted.policies++;
  }

  // CAPABILITIES
  for (const c of facts.capabilities) {
    await db.insert(capabilities).values({
      name: c.name,
      description: c.description || null,
      type: c.type === "enabler" ? "enabler" : "business",
      status: c.status || "in-progress",
      owner: c.owner || null,
      externalSystem: "grounded",
      configId,
    });
    inserted.capabilities++;
  }

  // CHALLENGES
  for (let i = 0; i < facts.challenges.length; i++) {
    const ch = facts.challenges[i];
    await db.insert(challenges).values({
      id: `${configId}-grounded-ch-${i + 1}`,
      number: i + 1,
      title: ch.title,
      problem: ch.problem,
      solution: ch.solution,
      mechanism: ch.mechanism || ch.solution,
      metrics: ch.metrics || "TBD",
      vroMetrics: ch.metrics || "TBD",
      coreTrackingFields: "status,owner,target_date",
      iconName: "Target",
      themes: ch.themes || "transformation",
      relatedIds: "[]",
      strategicAlignment: "Grounded from official documents",
      configId,
    });
    inserted.challenges++;
  }

  // CLIMATE METRICS
  const toNum = (v: any): number | null => {
    if (v === null || v === undefined || v === "") return null;
    const n = typeof v === "number" ? v : parseFloat(String(v).replace(/[^0-9.\-]/g, ""));
    return isNaN(n) ? null : n;
  };
  const toInt = (v: any): number | null => {
    const n = toNum(v);
    return n === null ? null : Math.round(n);
  };
  for (const cm of facts.climateMetrics) {
    await db.insert(climateMetrics).values({
      category: cm.category || "operational",
      metricName: cm.name,
      value: toNum(cm.value),
      unit: cm.unit || null,
      description: cm.description || null,
      targetValue: toNum(cm.targetValue),
      targetYear: toInt(cm.targetYear),
      baseYear: toInt(cm.baseYear),
      progress: null,
      source: "grounded",
      configId,
    });
    inserted.climateMetrics++;
  }

  // ENTERPRISE RISKS
  if (facts.enterpriseRisks.length > 0) {
    const categoryMap: Record<string, string> = {};
    const uniqueCategories = Array.from(new Set(facts.enterpriseRisks.map((r) => r.category || "strategic")));
    for (const catName of uniqueCategories) {
      const catId = `${configId}-grounded-cat-${catName.toLowerCase().replace(/[^a-z0-9]/g, "-")}`;
      categoryMap[catName] = catId;
      await db
        .insert(enterpriseRiskCategories)
        .values({
          id: catId,
          name: catName.charAt(0).toUpperCase() + catName.slice(1),
          subtitle: `${catName} risks`,
          icon: "AlertTriangle",
          color: "#C8102E",
          configId,
        })
        .onConflictDoNothing();
    }
    for (let i = 0; i < facts.enterpriseRisks.length; i++) {
      const r = facts.enterpriseRisks[i];
      await db.insert(enterpriseRisks).values({
        id: `${configId}-grounded-er-${i + 1}`,
        categoryId: categoryMap[r.category || "strategic"],
        name: r.name,
        description: r.description,
        severity: r.severity || "medium",
        trend: r.trend || "stable",
        configId,
      });
      inserted.enterpriseRisks++;
    }
  }

  // EXTERNAL INFLUENCES — need a project to attach to
  if (facts.externalInfluences.length > 0) {
    const projRows = await db
      .select({ id: projectsTable.id })
      .from(projectsTable)
      .where(eq(projectsTable.configId, configId))
      .limit(1);
    if (projRows.length > 0) {
      const projectId = projRows[0].id;
      for (const inf of facts.externalInfluences) {
        await db.insert(dependencies).values({
          projectId,
          name: `Grounded: ${inf.name}`,
          dependencyType: inf.type,
          status: "amber",
          description: inf.description,
          impactIfDelayed: inf.impact || "Strategic impact",
          configId,
        });
        inserted.externalInfluences++;
      }
    }
  }

  // PODCASTS from executive quotes
  for (let i = 0; i < Math.min(facts.executiveQuotes.length, 8); i++) {
    const q = facts.executiveQuotes[i];
    const transcript = `${q.speaker} (${q.role}): "${q.quote}"\n\nTopic: ${q.topic || "Strategic Vision"}`;
    await db.insert(podcasts).values({
      title: `Grounded: ${q.speaker} on ${q.topic || "Strategy"}`,
      transcript,
      audioUrl: null,
      audioBase64: null,
      durationSeconds: Math.max(60, Math.round(q.quote.length * 0.5)),
      status: "ready",
      configId,
    });
    inserted.podcasts++;
  }

  return { inserted };
}
