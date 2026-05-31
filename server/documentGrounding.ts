import { generateObject } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { z } from "zod";
import { db } from "./db";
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

const anthropic = createAnthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

export interface GroundedFacts {
  source: string;
  extractedAt: string;
  documents: string[];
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
  // ISO timestamp set once a Perplexity→Anthropic strategy-fact research pass has
  // been ATTEMPTED (even if it returned nothing). Prevents re-spending research
  // credits on every re-apply. Cleared naturally when a document upload rebuilds
  // grounded_facts, which re-enables the fallback as an intentional retry.
  strategyResearchedAt?: string;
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

// Extraction is split into small grouped schemas run in PARALLEL. The full
// schema above is too large/complex for the provider's structured-output (json
// tool) mode and fails wholesale ("response did not match schema"); smaller
// schemas succeed reliably and let one group fail without losing the others.
const GroupProfileSchema = z.object({
  executives: z.array(ExecutiveSchema),
  companyFacts: CompanyFactsSchema,
  executiveQuotes: z.array(QuoteSchema),
});
const GroupFinancialSchema = z.object({
  financialKpis: z.array(FinKpiSchema),
  climateMetrics: z.array(ClimateSchema),
});
const GroupStrategySchema = z.object({
  policies: z.array(PolicySchema),
  capabilities: z.array(CapabilitySchema),
  challenges: z.array(ChallengeSchema),
});
const GroupRiskSchema = z.object({
  externalInfluences: z.array(ExtInfSchema),
  enterpriseRisks: z.array(EntRiskSchema),
});

export async function extractGroundedFacts(
  companyName: string,
  documentTexts: Array<{ filename: string; text: string }>
): Promise<GroundedFacts> {
  if (!documentTexts.length) {
    throw new Error("No documents provided for grounding extraction");
  }

  // Build a COMPANY/DOCUMENTS block sliced to `windowChars`. Strategy + risk
  // sections (Item 1 Business, Item 1A Risk Factors) appear deeper in a long
  // 10-K, so those groups get a larger window than profile/financial.
  function buildDocBlock(windowChars: number): string {
    const docSummaries = documentTexts
      .map((d) => `--- Document: ${d.filename} ---\n${d.text.substring(0, windowChars)}\n`)
      .join("\n");
    return `COMPANY: ${companyName}

DOCUMENTS:
${docSummaries}`;
  }

  // Run one small extraction group with its own retry. Small schemas validate
  // reliably under the provider's structured-output mode where the full schema
  // does not. A failed group returns its empty shape so the others still apply.
  async function runGroup<T extends z.ZodTypeAny>(
    label: string,
    schema: T,
    guidance: string,
    empty: z.infer<T>,
    windowChars = 60000,
  ): Promise<z.infer<T>> {
    const prompt = `${buildDocBlock(windowChars)}

Extract authoritative facts using the structured schema. Field guidance:
${guidance}

Only extract facts EXPLICITLY stated in the documents. If a section has no extractable facts, return an empty array.`;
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
        return res.object;
      } catch (err: any) {
        clearTimeout(timer);
        abort.abort();
        lastErr = err;
        console.warn(`[grounding] group "${label}" attempt ${attempt}/2 failed: ${err.message}`);
      }
    }
    console.error(`[grounding] group "${label}" gave up: ${lastErr?.message || "unknown error"}`);
    return empty;
  }

  const [profile, financial, strategy, risk] = await Promise.all([
    runGroup("profile", GroupProfileSchema,
      `- executives: title (e.g. "CEO"), name, since (year), sourceQuote\n- companyFacts: employees (integer), revenue, currency (ISO), ticker (exchange.symbol), headquarters, founded (year), fiscalYear (e.g. FY2024), regulatoryBody, tagline, competitors\n- executiveQuotes: speaker, role, quote, topic`,
      { executives: [], companyFacts: {}, executiveQuotes: [] }),
    runGroup("financial", GroupFinancialSchema,
      `- financialKpis: name, value2024, value2023, target2025, unit, category, sourceQuote\n- climateMetrics: category (e.g. "operational"), name (e.g. "Scope 1+2 Emissions"), value (number), unit, description, targetValue (number), targetYear (integer), baseYear (integer)`,
      { financialKpis: [], climateMetrics: [] }),
    runGroup("strategy", GroupStrategySchema,
      `- policies: regulatory frameworks the company is subject to (name, provider, description)\n- capabilities: name, description, type (e.g. "business" or "enabler"), owner\n- challenges: title, problem, solution, mechanism, metrics`,
      { policies: [], capabilities: [], challenges: [] }, 120000),
    runGroup("risk", GroupRiskSchema,
      `- externalInfluences: type ("regulatory"|"market"|"technology"), name, description, impact\n- enterpriseRisks: category, name, description, severity ("low"|"medium"|"high"), trend ("improving"|"stable"|"worsening")`,
      { externalInfluences: [], enterpriseRisks: [] }, 150000),
  ]);

  const facts: GroundedFacts = {
    source: documentTexts.map((d) => d.filename).join(", "),
    extractedAt: new Date().toISOString(),
    documents: documentTexts.map((d) => d.filename),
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
    facts.executiveQuotes.length;
  if (totalExtracted === 0) {
    throw new Error("Grounding extraction returned zero valid facts after schema validation");
  }

  return facts;
}

/**
 * Match an executive entry by canonical role (CEO/CFO/CRO) using the same
 * regex rules `overrideConfigWithGroundedFacts` and `applyGroundedFactsToDashboard`
 * use, so override behaviour stays consistent. Exposed for regression tests.
 */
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

  if (ceo?.name) {
    updates.ceo = ceo.name;
    overridden.push(`ceo→${ceo.name}`);
  }
  if (cfo?.name) {
    updates.cfo = cfo.name;
    overridden.push(`cfo→${cfo.name}`);
  }
  if (cro?.name) {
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
      if (ceo?.name) research.ceo = ceo.name;
      if (cfo?.name) research.cfo = cfo.name;
      if (cro?.name) research.cro = cro.name;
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

function emptyGroundedFacts(): GroundedFacts {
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
 * Fallback research for the strategy tables (policies / capabilities / challenges)
 * when document grounding produced none. Honors the source chain the user asked
 * for: documents → Perplexity → Anthropic. Perplexity supplies fresh, sourced
 * web context; Anthropic structures it (and, when Perplexity is unavailable,
 * supplies the facts from its own knowledge of the named company).
 *
 * Never fabricates — the prompt instructs the model to return empty arrays for
 * any category it cannot tie to THIS specific company with confidence.
 */
export async function researchStrategyFacts(
  companyName: string,
  industry?: string,
): Promise<{
  policies: GroundedFacts["policies"];
  capabilities: GroundedFacts["capabilities"];
  challenges: GroundedFacts["challenges"];
  source: string;
}> {
  const empty = { policies: [], capabilities: [], challenges: [], source: "none" };

  // Hard off-switch for automated tests / CI: the integration tests run a full
  // applyWhiteLabel for synthetic tenants, which would otherwise fire live
  // Perplexity + Anthropic calls (30s+ timeouts, real credit spend) for junk
  // company names. The caller still records the attempt marker, so behavior is
  // identical to a real empty research result.
  if (process.env.SKIP_STRATEGY_RESEARCH === "1") {
    return empty;
  }

  const ctxLabel = industry ? `${companyName} (${industry})` : companyName;

  // 1) Try Perplexity for fresh, sourced web context.
  let webContext = "";
  let source = "anthropic-knowledge";
  try {
    const { askPerplexityDirect } = await import("./perplexityClient");
    const ppx = await askPerplexityDirect(
      `For ${ctxLabel}, provide three things with specific, sourced facts:
1) REGULATORY FRAMEWORKS & POLICIES the company is subject to (e.g. IFRS 17, Solvency II, GDPR, SOX, NAIC model laws). For each: the framework name, the regulator/provider, and what it governs.
2) STRATEGIC CAPABILITIES, PLATFORMS or PROGRAMS the company has built or is building (digital platforms, data/AI capabilities, transformation programs). For each: name, a short description, and the owner/team if known.
3) KEY BUSINESS CHALLENGES the company faces. For each: the problem, the solution/approach the company is taking, and any target metric.`
    );
    if (ppx?.content) {
      webContext = ppx.content;
      source = "perplexity";
      console.log(`[StrategyResearch] Perplexity returned ${webContext.length} chars for ${companyName}`);
    } else {
      console.log(`[StrategyResearch] Perplexity unavailable for ${companyName} — falling back to Anthropic knowledge`);
    }
  } catch (e: any) {
    console.warn(`[StrategyResearch] Perplexity call failed for ${companyName}: ${e.message} — falling back to Anthropic knowledge`);
  }

  // 2) Structure with Anthropic (Haiku → Sonnet). With no web context the model
  //    uses its own knowledge of the named company.
  const system = `You are a corporate strategy analyst. Produce ONLY real, well-established facts about the named company. ${
    webContext
      ? "Use the supplied research as your primary source."
      : "Use your own knowledge of this specific company."
  } Never invent regulatory frameworks, capabilities, or challenges you are not confident apply to THIS company. If you genuinely cannot identify real items for a category, return an empty array for it.`;
  const prompt = `Company: ${ctxLabel}
${webContext ? `\nRESEARCH CONTEXT:\n${webContext}\n` : ""}
Extract the company's regulatory policies, strategic capabilities, and key business challenges as structured data.`;

  for (const model of ["claude-haiku-4-5", "claude-sonnet-4-5"]) {
    try {
      const { object } = await generateObject({
        model: anthropic(model),
        schema: GroupStrategySchema,
        system,
        prompt,
        maxOutputTokens: 4000,
      });
      const policies = object.policies ?? [];
      const capabilities = object.capabilities ?? [];
      const challenges = object.challenges ?? [];
      console.log(
        `[StrategyResearch] ${companyName}: ${policies.length} policies, ${capabilities.length} capabilities, ${challenges.length} challenges (source=${source}, model=${model})`,
      );
      return { policies, capabilities, challenges, source };
    } catch (e: any) {
      console.warn(`[StrategyResearch] ${model} extraction failed for ${companyName}: ${e.message}`);
    }
  }
  return empty;
}

/**
 * Decide whether to run the Perplexity→Anthropic strategy-fact fallback.
 * Pure so it can be unit-tested without network/DB. We research only when there
 * are no strategy facts AND no prior attempt marker — the marker (set even on an
 * empty result) is what prevents re-spending research credits on every re-apply.
 */
export function shouldResearchStrategy(facts: GroundedFacts | null): boolean {
  if (facts?.strategyResearchedAt) return false;
  if (!facts) return true;
  const has =
    (facts.policies?.length ?? 0) > 0 ||
    (facts.capabilities?.length ?? 0) > 0 ||
    (facts.challenges?.length ?? 0) > 0;
  return !has;
}

/**
 * After applyWhiteLabel completes, populate the 8 tables that the wizard skips:
 * policies, capabilities, challenges, climateMetrics, enterpriseRisks,
 * external influence dependencies, podcasts (from quotes), and overrides
 * companyOverview executives.
 */
export async function applyGroundedFactsToDashboard(configId: string): Promise<{
  inserted: Record<string, number>;
}> {
  let facts = await getGroundedFacts(configId);

  // Fallback chain (documents → Perplexity → Anthropic): if document grounding
  // produced no strategy facts, research them so policies/capabilities/challenges
  // are never left empty just because the company had no uploaded 10-K. The
  // attempt is persisted back into grounded_facts (with a `strategyResearchedAt`
  // marker, even when the research came back empty) so we never re-spend research
  // credits on a later re-apply. A future document upload rebuilds grounded_facts
  // and clears the marker, re-enabling the fallback as an intentional retry.
  if (shouldResearchStrategy(facts)) {
    const cfgRows = await db
      .select({ companyName: whiteLabelConfigs.companyName, industry: whiteLabelConfigs.industry })
      .from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.id, configId));
    const companyName = cfgRows[0]?.companyName;
    if (companyName) {
      const researched = await researchStrategyFacts(companyName, cfgRows[0]?.industry ?? undefined);
      const base = facts ?? emptyGroundedFacts();
      const found =
        researched.policies.length || researched.capabilities.length || researched.challenges.length;
      facts = {
        ...base,
        policies: researched.policies.length ? researched.policies : base.policies,
        capabilities: researched.capabilities.length ? researched.capabilities : base.capabilities,
        challenges: researched.challenges.length ? researched.challenges : base.challenges,
        source: found && base.source ? `${base.source}+${researched.source}` : found ? researched.source : base.source,
        strategyResearchedAt: new Date().toISOString(),
      };
      // Always persist — even an empty result records the attempt so re-applies
      // don't re-query the research APIs.
      await saveGroundedFacts(configId, facts);
      console.log(
        found
          ? `[ApplyGrounded] Filled strategy facts via ${researched.source} research for "${companyName}" (no document grounding)`
          : `[ApplyGrounded] Strategy research returned nothing for "${companyName}" — marked attempted to avoid re-spending credits`,
      );
    }
  }

  if (!facts) return { inserted: {} };

  const inserted: Record<string, number> = {
    policies: 0,
    capabilities: 0,
    challenges: 0,
    climateMetrics: 0,
    enterpriseRisks: 0,
    externalInfluences: 0,
    podcasts: 0,
  };

  const ceo = findExecutiveByRole(facts.executives, 'ceo');
  const cfo = findExecutiveByRole(facts.executives, 'cfo');
  const cro = findExecutiveByRole(facts.executives, 'cro');
  if (ceo || cfo || cro) {
    const ovUpdate: any = {};
    if (ceo?.name) ovUpdate.ceo = ceo.name;
    if (cfo?.name) ovUpdate.cfo = cfo.name;
    if (cro?.name) ovUpdate.cro = cro.name;
    if (Object.keys(ovUpdate).length > 0) {
      await db.update(companyOverview).set(ovUpdate).where(eq(companyOverview.configId, configId));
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
