import { generateObject } from "ai";
import { getAnthropic } from "./aiModels";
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

export const anthropic = getAnthropic("whitelabel");

export interface GroundedFacts {
  source: string;
  extractedAt: string;
  documents: string[];
  documentSnapshotHash?: string;
  executives: Array<{
    title: string;
    name: string;
    since?: string;
    sourceQuote?: string;
  }>;
  companyFacts: {
    employees?: number;
    revenue?: string;
    currency?: string;
    ticker?: string;
    headquarters?: string;
    founded?: string;
    fiscalYear?: string;
    regulatoryBody?: string;
    tagline?: string;
    competitors?: string[];
  };
  financialKpis: Array<{
    name: string;
    value2024?: string;
    value2023?: string;
    target2025?: string;
    unit?: string;
    category?: string;
    sourceQuote?: string;
  }>;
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
  businessSegments?: Array<{
    name: string;
    description?: string;
    revenue?: string;
    leader?: string;
  }>;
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
 * Carry deck-derived facts (qbrDeck + markers) from a previous grounded_facts
 * blob onto a freshly re-extracted one. Document re-grounding rebuilds the
 * GroundedFacts object from scratch, which would otherwise silently DROP the
 * cached qbrDeck (and with it the deck-derived OKRs on the next re-apply).
 * Refreshing the deck content itself is qbrDeckRefresh.ts's job — this only
 * prevents accidental loss. Mutates and returns `next`.
 */
export function carryOverDeckFacts(
  prev: GroundedFacts | null | undefined,
  next: GroundedFacts,
): GroundedFacts {
  if (!prev) return next;
  const p = prev as any;
  const n = next as any;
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

If a field cannot be confidently extracted from the documents, OMIT it entirely. Empty arrays are acceptable. Never fabricate.`;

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
  value2024: z.string().optional(),
  value2023: z.string().optional(),
  target2025: z.string().optional(),
  unit: z.string().optional(),
  category: z.string().optional(),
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
  financialKpis: z.array(FinKpiSchema),
  climateMetrics: z.array(ClimateSchema),
  policies: z.array(PolicySchema),
  capabilities: z.array(CapabilitySchema),
  challenges: z.array(ChallengeSchema),
  externalInfluences: z.array(ExtInfSchema),
  enterpriseRisks: z.array(EntRiskSchema),
  executiveQuotes: z.array(QuoteSchema),
});

// Extraction is split into small grouped schemas run SEQUENTIALLY (one section
// at a time — see extractGroundedFacts). The full schema above is too
// large/complex for the provider's structured-output (json tool) mode and fails
// wholesale ("response did not match schema"); smaller schemas succeed reliably
// and let one group fail without losing the others.
const GroupProfileSchema = z.object({
  executives: z.array(ExecutiveSchema),
  companyFacts: CompanyFactsSchema,
  executiveQuotes: z.array(QuoteSchema),
});
const GroupFinancialSchema = z.object({
  financialKpis: z.array(FinKpiSchema),
  climateMetrics: z.array(ClimateSchema),
});
export const GroupStrategySchema = z.object({
  policies: z.array(PolicySchema),
  capabilities: z.array(CapabilitySchema),
  challenges: z.array(ChallengeSchema),
});
const GroupRiskSchema = z.object({
  externalInfluences: z.array(ExtInfSchema),
  enterpriseRisks: z.array(EntRiskSchema),
});
const GroupSegmentSchema = z.object({
  businessSegments: z.array(SegmentSchema),
  strategicObjectives: z.array(ObjectiveSchema),
  initiatives: z.array(InitiativeSchema),
});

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
): Promise<GroundedFacts> {
  if (!documentTexts.length) {
    throw new Error("No documents provided for grounding extraction");
  }

  // Split the FULL report into overlapping windows and scan EVERY window for
  // EVERY group — executives, KPIs, segments, governance and risk sections sit
  // deep in a 10-K, so a single front slice (the old behaviour) silently missed
  // most of them. Overlap keeps facts that straddle a window boundary intact.
  // Capped so a pathologically long filing can't fan out into unbounded AI cost.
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
  const chunks: Array<{ filename: string; text: string; idx: number; total: number }> = [];
  for (const d of documentTexts) {
    const parts = chunkText(d.text);
    for (let i = 0; i < parts.length; i++) {
      chunks.push({ filename: d.filename, text: parts[i], idx: i + 1, total: parts.length });
    }
  }
  const scanChunks = chunks.slice(0, MAX_TOTAL_CHUNKS);
  const { checkpointGroundingWindow, settleGroundingGroups } = await import("./groundingCheckpoints");
  let completedWindows = 0;
  console.log(`[grounding] scanning ${scanChunks.length} window(s) across ${documentTexts.length} document(s) for ${companyName}`);

  // Dedupe key for a row: lower-cased value of its first identifying string
  // field (name/title/speaker/objective/category) so the same fact found in two
  // overlapping windows is merged, not duplicated.
  function rowKey(row: any): string {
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
        const seen = new Set(arr.map(rowKey));
        for (const row of nv) {
          const k = rowKey(row);
          if (!seen.has(k)) { arr.push(row); seen.add(k); }
        }
      } else if (nv && typeof nv === "object") {
        const cur = ((acc as any)[key] ||= {}) as Record<string, any>;
        for (const f of Object.keys(nv)) {
          const fv = nv[f];
          const empty = cur[f] === undefined || cur[f] === null || cur[f] === "" ||
            (Array.isArray(cur[f]) && cur[f].length === 0);
          if (empty && fv !== undefined && fv !== null && fv !== "") cur[f] = fv;
        }
      }
    }
    return acc;
  }

  // Run one small group against ONE window, with its own retry. Small schemas
  // validate reliably under the provider's structured-output mode where the full
  // schema does not; a failed window returns its empty shape so the scan continues.
  async function runGroupOnChunk<T extends z.ZodTypeAny>(
    label: string,
    schema: T,
    guidance: string,
    empty: z.infer<T>,
    chunk: { filename: string; text: string; idx: number; total: number },
  ): Promise<z.infer<T>> {
    const prompt = `COMPANY: ${companyName}

DOCUMENT: ${chunk.filename} (window ${chunk.idx} of ${chunk.total})
${chunk.text}

Extract authoritative facts using the structured schema. Field guidance:
${guidance}

Only extract facts EXPLICITLY stated in THIS window of the document. If this window has no extractable facts for a field, return an empty array.`;
    let lastErr: any = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), 120000);
      try {
        const res = await generateObject({
          model: anthropic("claude-sonnet-4-5"),
          schema,
          system: EXTRACTION_SYSTEM_PROMPT,
          prompt,
          maxOutputTokens: 16000,
          abortSignal: abort.signal,
          providerOptions: { anthropic: { structuredOutputMode: 'jsonTool' } },
        });
        clearTimeout(timer);
        console.log(`[grounding] group "${label}" window ${chunk.idx}/${chunk.total} ok`);
        return res.object;
      } catch (err: any) {
        clearTimeout(timer);
        abort.abort();
        lastErr = err;
        console.warn(`[grounding] group "${label}" window ${chunk.idx}/${chunk.total} attempt ${attempt}/2 failed: ${err.message}`);
      }
    }
    console.error(`[grounding] group "${label}" window ${chunk.idx}/${chunk.total} gave up: ${lastErr?.message || "unknown error"}`);
    if (checkpoints) {
      throw new Error(`Report grounding failed for ${label}, ${chunk.filename} window ${chunk.idx}: ${lastErr?.message || "unknown error"}. Completed scans are saved; retry to continue.`);
    }
    return empty;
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
    for (const [chunkIndex, chunk] of scanChunks.entries()) {
      const res = await checkpointGroundingWindow(
        checkpoints,
        `${label}:${chunkIndex}`,
        () => runGroupOnChunk(label, schema, guidance, empty, chunk),
        value => schema.parse(value),
      );
      completedWindows += 1;
      await checkpoints?.onProgress?.(completedWindows, scanChunks.length * 5);
      acc = mergeGroup(acc, res);
    }
    return acc;
  }

  // The 5 groups are scanned CONCURRENTLY (each still walks its windows
  // sequentially internally), so peak in-flight calls = 5 (one per group) — a
  // tiny memory footprint but ~5x less wall-clock than scanning groups one after
  // another. A 10-K's 30 windows-worth of calls otherwise runs ~1h sequentially.
  const [profile, financial, strategy, risk, segments] = await settleGroundingGroups([
    scanGroup("profile", GroupProfileSchema,
      `- executives: title (e.g. "CEO"), name, since (year), sourceQuote. Include the FULL leadership team — group officers AND business/segment leaders (e.g. "President, North America").\n- companyFacts: employees (integer), revenue, currency (ISO), ticker (exchange.symbol), headquarters, founded (year), fiscalYear (e.g. FY2024), regulatoryBody, tagline, competitors\n- executiveQuotes: speaker, role, quote, topic`,
      { executives: [], companyFacts: {}, executiveQuotes: [] }),
    scanGroup("financial", GroupFinancialSchema,
      `- financialKpis: name, value2024, value2023, target2025, unit, category, sourceQuote. Capture revenue, net income, combined ratio, ROE, EPS, book value, AUM, margins, growth rates and any other reported performance metrics.\n- climateMetrics: category (e.g. "operational"), name (e.g. "Scope 1+2 Emissions"), value (number), unit, description, targetValue (number), targetYear (integer), baseYear (integer)`,
      { financialKpis: [], climateMetrics: [] }),
    scanGroup("strategy", GroupStrategySchema,
      `- policies: regulatory frameworks the company is subject to (name, provider, description)\n- capabilities: name, description, type (e.g. "business" or "enabler"), owner\n- challenges: title, problem, solution, mechanism, metrics`,
      { policies: [], capabilities: [], challenges: [] }),
    scanGroup("risk", GroupRiskSchema,
      `- externalInfluences: type ("regulatory"|"market"|"technology"), name, description, impact\n- enterpriseRisks: category, name, description, severity ("low"|"medium"|"high"), trend ("improving"|"stable"|"worsening")`,
      { externalInfluences: [], enterpriseRisks: [] }),
    scanGroup("segments", GroupSegmentSchema,
      `- businessSegments: the company's reportable operating segments / business divisions (name, description, revenue with units, leader if named). Use the segment names EXACTLY as reported.\n- strategicObjectives: stated strategic goals / OKRs (objective, keyResult, owner, metric).\n- initiatives: named strategic programs, transformation projects or investments (name, description, status, owner).`,
      { businessSegments: [], strategicObjectives: [], initiatives: [] }),
  ]);

  const facts: GroundedFacts = {
    source: documentTexts.map((d) => d.filename).join(", "),
    extractedAt: new Date().toISOString(),
    documents: documentTexts.map((d) => d.filename),
    documentSnapshotHash: documentSnapshotHash(documentTexts),
    executives: profile.executives,
    companyFacts: profile.companyFacts,
    financialKpis: financial.financialKpis,
    climateMetrics: financial.climateMetrics,
    policies: strategy.policies,
    capabilities: strategy.capabilities,
    challenges: strategy.challenges,
    externalInfluences: risk.externalInfluences,
    enterpriseRisks: risk.enterpriseRisks,
    executiveQuotes: profile.executiveQuotes,
    businessSegments: segments.businessSegments,
    strategicObjectives: segments.strategicObjectives,
    initiatives: segments.initiatives,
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
    return JSON.parse(rows[0].groundedFacts);
  } catch {
    return null;
  }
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
  // source of truth). Attached to the company/root division, deduped by name
  // against what already exists so we never duplicate seeded KPIs, sourced as
  // 'grounded-10k', and re-runs first wipe their own prior grounded rows so the
  // mapping is idempotent. No fabrication: only KPIs explicitly stated are added.
  const finKpis = facts.financialKpis || [];
  if (finKpis.length > 0) {
    const divRows = await db
      .select({ id: divisions.id, name: divisions.name, parentId: divisions.parentId })
      .from(divisions)
      .where(eq(divisions.configId, configId));
    if (divRows.length > 0) {
      // Consolidated company-level KPIs belong on a corporate-style root when one
      // exists; otherwise the first parentless division. KPIs whose name mentions a
      // specific division are attached to that division instead of the root, so a
      // multi-root hierarchy doesn't pile every scanned KPI on one arbitrary segment.
      const roots = divRows.filter((d) => !d.parentId);
      const rootDiv =
        roots.find((d) => /corporate|group|holdings|consolidated/i.test(d.name || "")) ||
        roots[0] || divRows[0];
      const divisionForKpi = (kpiName: string): string => {
        const n = (kpiName || "").toLowerCase();
        let best: { id: string; len: number } | null = null;
        for (const d of divRows) {
          const dn = (d.name || "").trim().toLowerCase();
          if (dn.length >= 3 && n.includes(dn) && (!best || dn.length > best.len)) {
            best = { id: d.id, len: dn.length };
          }
        }
        return best?.id || rootDiv.id;
      };
      await db.delete(divisionKpis).where(and(
        eq(divisionKpis.configId, configId),
        eq(divisionKpis.source, "grounded-10k"),
      ));
      const existing = await db
        .select({ name: divisionKpis.name })
        .from(divisionKpis)
        .where(eq(divisionKpis.configId, configId));
      const seen = new Set(existing.map((r) => (r.name || "").trim().toLowerCase()));
      for (let i = 0; i < finKpis.length; i++) {
        const k = finKpis[i];
        const key = (k.name || "").trim().toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        await db.insert(divisionKpis).values({
          id: `${configId}-grounded-kpi-${i + 1}`,
          divisionId: divisionForKpi(k.name || ""),
          name: k.name,
          value2023: k.value2023 || null,
          value2024: k.value2024 || null,
          target2025: k.target2025 || null,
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
