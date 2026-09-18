import { generateText, APICallError } from "ai";
import { createPerplexity } from "@ai-sdk/perplexity";

export interface PerplexityResearchResult {
  content: string;
  citations: string[];
  sources: string[];
}

export class QuotaExhaustedError extends Error {
  constructor(message = "Perplexity API quota exhausted") {
    super(message);
    this.name = "QuotaExhaustedError";
  }
}

export class PerplexityAuthenticationError extends Error {
  constructor(public statusCode: number) {
    super(`Live research authentication failed (HTTP ${statusCode}). The provider connection needs a valid credential.`);
    this.name = "PerplexityAuthenticationError";
  }
}

let quotaExhausted = false;
let quotaExhaustedAt: number | null = null;

export function isQuotaExhausted(): boolean {
  return quotaExhausted;
}

export function getQuotaExhaustedAt(): number | null {
  return quotaExhaustedAt;
}

export function resetQuotaFlag(): void {
  quotaExhausted = false;
  quotaExhaustedAt = null;
}

const MODEL = "sonar-pro";

function isQuotaError(err: unknown): boolean {
  if (!APICallError.isInstance(err)) return false;
  const body = err.responseBody || err.message || "";
  return err.statusCode === 401 && (body.includes("insufficient_quota") || body.includes("exceeded"));
}

// Run the request through a per-call custom fetch so we can capture
// `related_questions` — Perplexity returns it on the raw response but
// the AI SDK's schema doesn't expose it via providerMetadata.
function buildCaptureFetch(target: { relatedQuestions: string[] }): typeof fetch {
  return async (input, init) => {
    const res = await fetch(input, init);
    if (!res.ok) return res;
    try {
      const cloned = res.clone();
      const body = (await cloned.json()) as { related_questions?: unknown };
      const rq = body?.related_questions;
      if (Array.isArray(rq)) {
        target.relatedQuestions = rq.filter((q): q is string => typeof q === "string");
      }
    } catch {
      // Streaming / non-JSON / parse failure — related questions are best-effort.
    }
    return res;
  };
}

export async function checkQuotaAvailability(): Promise<boolean> {
  const apiKey = process.env.PERPLEXITY_API_KEY;
  if (!apiKey) return false;

  try {
    const provider = createPerplexity({ apiKey });
    const result = await generateText({
      model: provider("sonar"),
      prompt: "ping",
      maxOutputTokens: 5,
      temperature: 0,
      abortSignal: AbortSignal.timeout(10000),
    });
    if (result.text != null) {
      console.log("[Perplexity] Quota check: API available again");
      resetQuotaFlag();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function callPerplexity(
  systemPrompt: string,
  userQuery: string,
  maxTokens = 4096,
  timeoutMs = 60000,
  maxRetries = 2,
  reportAuthErrors = false,
): Promise<{ content: string; citations: string[]; relatedQuestions: string[] } | null> {
  const apiKey = process.env.PERPLEXITY_API_KEY;
  if (!apiKey) return null;

  const captured = { relatedQuestions: [] as string[] };
  const provider = createPerplexity({ apiKey, fetch: buildCaptureFetch(captured) });

  try {
    const result = await generateText({
      model: provider(MODEL),
      system: systemPrompt,
      prompt: userQuery,
      temperature: 0.1,
      maxOutputTokens: maxTokens,
      maxRetries,
      abortSignal: AbortSignal.timeout(timeoutMs),
      providerOptions: {
        perplexity: {
          return_images: false,
          return_related_questions: true,
        },
      },
    });

    const content = result.text;
    if (!content) return null;

    const citations = (result.sources ?? [])
      .map((s) => (s.sourceType === "url" ? s.url : null))
      .filter((u): u is string => typeof u === "string");

    return {
      content,
      citations,
      relatedQuestions: captured.relatedQuestions,
    };
  } catch (err: unknown) {
    if (APICallError.isInstance(err)) {
      const detail = err.responseBody ?? err.message;
      if (isQuotaError(err)) {
        quotaExhausted = true;
        quotaExhaustedAt = Date.now();
        console.error(`[Perplexity] API quota exhausted: ${detail}`);
        throw new QuotaExhaustedError();
      }
      if (reportAuthErrors && (err.statusCode === 401 || err.statusCode === 403)) {
        throw new PerplexityAuthenticationError(err.statusCode);
      }
      console.error(`[Perplexity] API error ${err.statusCode ?? ""}: ${detail}`.trim());
      return null;
    }
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      console.error(`[Perplexity] Request timed out after ${timeoutMs / 1000}s`);
      return null;
    }
    const message = err instanceof Error ? err.message : String(err);
    console.error("[Perplexity] Request failed:", message);
    return null;
  }
}

function wrapResult(result: { content: string; citations: string[]; relatedQuestions?: string[] }, label: string): PerplexityResearchResult {
  return {
    content: result.content,
    citations: result.citations,
    sources: result.citations.length > 0
      ? result.citations.map((url: string) => `${label}: ${url}`)
      : [label],
  };
}

function companyCtx(companyName: string, websiteUrl?: string, industry?: string, country?: string): string {
  const parts = [
    websiteUrl ? `website: ${websiteUrl}` : "",
    industry ? `industry: ${industry}` : "",
    country ? `country: ${country}` : "",
  ].filter(Boolean).join(", ");
  return parts ? `${companyName} (${parts})` : companyName;
}

const SYS = `You are a senior financial research analyst. You answer questions with SPECIFIC facts, numbers, names, dates, and currency amounts. Never give vague answers. If you find a number, always include the currency and year. If you cannot find something after thorough searching, say "not found" — never guess or make up numbers. Always cite your sources.`;

// ============================================================
// ROUND 1: Company identity, leadership, and segment structure
// This establishes WHO the company is and HOW they report
// ============================================================
export async function researchWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) {
    console.log("[Perplexity] No PERPLEXITY_API_KEY configured — skipping");
    return null;
  }

  const co = companyCtx(companyName, websiteUrl, industry, country);

  const query = `Tell me about ${co}. I need specific facts with numbers.

1. CORPORATE IDENTITY: Full legal name, founding year, headquarters city and country, parent/holding group, publicly traded (exchange, ticker, market cap)?

2. EXECUTIVE LEADERSHIP: Who is the CEO, CFO, CRO, COO, CTO, CDO, Chief Underwriting Officer, Chief Investment Officer, Chief Actuary, Chief Digital Officer, Chief People Officer? Full names and titles. Board chairman? How many board members, how many independent?

3. FINANCIALS: Total revenue or gross written premiums for the latest and prior fiscal year (with currency). Net income both years. Total assets. Total employees.

4. BUSINESS UNITS: What are all the business segments, divisions, subsidiaries, and distribution channels? For each: name, revenue/premiums (latest and prior year with currency), operating profit, combined ratio or margin, who runs it.

5. BRAND: Brand colors (hex codes), corporate tagline, top 5-8 competitors.`;

  console.log(`[Perplexity] Round 1: Company identity & segments for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 8192, 60000);
  if (!result?.content) return null;

  if (result.relatedQuestions.length > 0) {
    console.log(`[Perplexity] Round 1 related questions: ${result.relatedQuestions.join(" | ")}`);
  }
  console.log(`[Perplexity] Round 1 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity Company Profile");
}

// ============================================================
// ROUND 2: Deep financials — ratios, ratings, and segment detail
// ============================================================
export async function researchFinancialsWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
  knownDivisions?: string[],
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);
  const divsList = knownDivisions?.length
    ? `The company's known business segments are: ${knownDivisions.join(", ")}. For EACH of these segments, I need the data below.`
    : `Identify the company's business segments and divisions, then provide the data below for each.`;

  const query = `Give me the detailed financials for ${co}. ${divsList}

1. SEGMENT FINANCIALS: For each business segment/division — revenue or premiums (latest and prior year with currency), loss ratio, combined ratio or margin, operating profit.

2. INCOME STATEMENT: Investment income breakdown, operating expenses breakdown (acquisition, admin, claims costs), reinsurance costs, tax rate.

3. BALANCE SHEET & SOLVENCY: Total assets, liabilities, equity. Investment portfolio allocation (bonds, equities, real estate, cash %). Solvency ratio (latest and prior year).

4. PROFITABILITY: ROE (last 3 years), ROA, expense ratio, loss ratio, combined ratio trend.

5. CREDIT RATINGS: S&P, Moody's, Fitch, AM Best — rating and outlook for each. Any recent changes.

6. CAPITAL & DIVIDENDS: Dividend per share (2 years), payout ratio, EPS (2 years), P/E ratio, price-to-book.`;

  console.log(`[Perplexity] Round 2: Deep financials for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 8192, 60000);
  if (!result?.content) return null;

  if (result.relatedQuestions.length > 0) {
    console.log(`[Perplexity] Round 2 related questions: ${result.relatedQuestions.join(" | ")}`);
  }
  console.log(`[Perplexity] Round 2 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity Financial Analysis");
}

// ============================================================
// ROUND 3: Strategic plan, projects, technology, transformation
// ============================================================
export async function researchProjectsWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
  knownDivisions?: string[],
  revenue?: string,
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);
  const revHint = revenue ? ` The company has annual revenue of approximately ${revenue}.` : "";

  const query = `What is the strategic plan and what transformation projects is ${co} working on?${revHint}

1. STRATEGIC PLAN: What is the current multi-year plan called, what period, what are the pillars, what are the financial targets (revenue, profit, ROE, combined ratio, cost savings — exact numbers with currency)?

2. TECHNOLOGY PROJECTS: What core systems are they modernizing (policy admin, claims, billing)? What vendors (Guidewire, Duck Creek, SAP, Salesforce, etc.)? Cloud migration — which provider? AI/ML use cases? RPA?

3. DIGITAL: Mobile app, customer portal, digital sales %, telematics, API strategy?

4. RECENT DEALS (last 3 years): Acquisitions (what, price, when), mergers, partnerships, major vendor contracts.

5. REGULATORY PROJECTS: IFRS 17 status, Solvency II/DORA/CSRD, consulting firms involved.

6. IT SPEND: Total IT budget (amount and % of revenue), technology headcount, capex.`;

  console.log(`[Perplexity] Round 3: Strategy & projects for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 8192, 60000);
  if (!result?.content) return null;

  if (result.relatedQuestions.length > 0) {
    console.log(`[Perplexity] Round 3 related questions: ${result.relatedQuestions.join(" | ")}`);
  }
  console.log(`[Perplexity] Round 3 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity Strategy & Projects");
}

// ============================================================
// ROUND 4: Governance, compliance, audit
// ============================================================
export async function researchGovernanceOcmWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);

  const query = `Tell me about the governance and compliance setup of ${co}.

1. BOARD: List every board member (full name, role, committee memberships). What committees exist and who chairs each? % independent? Gender diversity?

2. REGULATOR: Which body supervises them? Any fines or sanctions in the last 3 years?

3. CERTIFICATIONS: ISO 27001, ISO 9001, ISO 14001, SOX, DORA, GDPR, AML compliance?

4. RISK FRAMEWORK: ERM, Three Lines of Defense, COSO? Who is the CRO? Key risk appetite metrics?

5. EXTERNAL AUDITOR: Who (Deloitte, PwC, EY, KPMG)? Latest opinion? Audit fees?

6. INTERNAL AUDIT: How many staff? Current year focus?`;

  console.log(`[Perplexity] Round 4: Governance for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 8192, 60000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Round 4 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity Governance");
}

// ============================================================
// ROUND 5: OKRs, KPIs, strategic targets with SPECIFIC numbers
// ============================================================
export async function researchOkrsKpisWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
  knownDivisions?: string[],
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);
  const divsList = knownDivisions?.length ? `Its business segments are: ${knownDivisions.join(", ")}.` : "";

  const query = `What are the strategic targets and KPIs for ${co}? ${divsList} I need exact numbers.

1. FINANCIAL TARGETS: Revenue/premium target, profit target, ROE target, combined ratio target, cost savings, dividend targets — with exact numbers and timeframes.

2. OPERATIONAL KPIs: NPS, retention rate, claims cycle time, loss ratio and combined ratio by line, digital sales %, total policies/customers.

3. GROWTH TARGETS per segment: Revenue/premium growth target, profitability target, market share targets.

4. TECHNOLOGY KPIs: IT spend % of revenue, tech headcount, automation rate, AI/ML models in production, digital adoption rate.

5. PEOPLE KPIs: Engagement score, turnover rate, training hours per employee, women in management %, headcount targets.

6. ESG KPIs: Carbon reduction target, renewable energy target, sustainable investment target, green product revenue.`;

  console.log(`[Perplexity] Round 5: KPIs & targets for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 8192, 60000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Round 5 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity KPIs & Targets");
}

// ============================================================
// ROUND 6: Climate, ESG, sustainability with real data
// ============================================================
export async function researchClimateEsgWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);

  const query = `What is the sustainability and ESG profile of ${co}? Give me specific numbers and ratings.

1. ESG RATINGS: MSCI rating, Sustainalytics score, CDP Climate score, S&P Global ESG score, ISS ESG score. DJSI or FTSE4Good inclusion?

2. CARBON EMISSIONS (tonnes CO2e): Scope 1, 2, 3 — latest and prior year. Carbon intensity metric. Baseline year.

3. CLIMATE TARGETS: Net zero by when? SBTi approved? Interim targets? Progress so far?

4. REPORTING: What frameworks (GRI, SASB, TCFD, CSRD)? External assurance by whom?

5. SUSTAINABLE FINANCE: ESG assets under management, green bonds issued, exclusion policies, sustainable product % of premiums.

6. SOCIAL: Financial inclusion programs, community investment amount, workplace safety metrics.`;

  console.log(`[Perplexity] Round 6: ESG deep dive for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 8192, 60000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Round 6 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity ESG & Climate");
}

// ============================================================
// ROUND 7: Enterprise risks with specifics
// ============================================================
export async function researchRisksWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);

  const query = `What are the top enterprise risks disclosed by ${co} in their latest annual report or risk disclosures? For each risk: name, likelihood, severity, and what mitigation is in place. Include specific numbers (loss amounts, solvency ratios, exposure figures, reserve adequacy, fine amounts).`;

  console.log(`[Perplexity] Round 7: Risk analysis for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 8192, 60000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Round 7 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity Risk Analysis");
}

// ============================================================
// ROUND 8: People, culture, organizational change
// ============================================================
export async function researchOcmPeopleWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);

  const query = `Tell me about the organizational structure and people strategy of ${co}.

1. ORG STRUCTURE: How organized (geography, product, function, matrix)? How many business units? Recent reorganizations? Operating model?

2. WORKFORCE: Total employees (latest and 2-year trend), breakdown by geography/segment/function, full-time vs contract, average age/tenure, hiring plans.

3. TALENT: Training hours and investment per employee, upskilling programs, digital skills academy, graduate programs.

4. AGILE: Do they use SAFe, Scrum, Kanban? How many agile teams? Delivery cadence?

5. CULTURE: Engagement score, Glassdoor rating, Great Place to Work certified? Awards?

6. DEI: Women in management %, women on board %, gender pay gap, turnover rate, wellbeing programs.`;

  console.log(`[Perplexity] Round 8: People & organization for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 8192, 60000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Round 8 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity People & Organization");
}

// ============================================================
// DEEP DIVE: Run all 8 rounds in parallel, then follow up on
// gaps AND on Perplexity's own suggested questions
// ============================================================
type DeepResearchOutput = {
  overview: PerplexityResearchResult | null;
  financials: PerplexityResearchResult | null;
  projects: PerplexityResearchResult | null;
  governance: PerplexityResearchResult | null;
  okrsKpis: PerplexityResearchResult | null;
  climateEsg: PerplexityResearchResult | null;
  risks: PerplexityResearchResult | null;
  ocmPeople: PerplexityResearchResult | null;
  followUp: PerplexityResearchResult | null;
  combined: string;
  allCitations: string[];
  allSources: string[];
};

export async function deepResearchWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
  knownDivisions?: string[],
  revenue?: string,
  progressFn?: (msg: string) => void,
): Promise<DeepResearchOutput> {
  if (!process.env.PERPLEXITY_API_KEY) {
    console.log("[Perplexity] No API key — skipping all research");
    return { overview: null, financials: null, projects: null, governance: null, okrsKpis: null, climateEsg: null, risks: null, ocmPeople: null, followUp: null, combined: "", allCitations: [], allSources: [] };
  }

  // Cost-guard: try cache first (key = lowercased company name)
  try {
    const { getCached, setCached } = await import("./aiResponseCache");
    const { getAiCostSettings } = await import("./aiCostSettings");
    const settings = await getAiCostSettings();
    const cacheKey = `deep_research:${companyName.toLowerCase().trim()}`;
    const cached = await getCached<DeepResearchOutput>(cacheKey);
    if (cached) {
      progressFn?.(`Using cached deep research for ${companyName} (saved ~10 Perplexity calls)`);
      console.log(`[Perplexity] CACHE HIT for "${companyName}" — skipping all 10 calls`);
      return cached;
    }
    // Stash for use below
    (deepResearchWithPerplexity as any)._activeSettings = settings;
    (deepResearchWithPerplexity as any)._activeCacheKey = cacheKey;
    (deepResearchWithPerplexity as any)._activeSetCached = setCached;
  } catch (err: any) {
    console.error("[Perplexity] cache lookup failed (proceeding without cache):", err?.message);
  }

  progressFn?.("Running 8 deep research rounds in parallel (sonar-pro)...");
  console.log(`[Perplexity] Starting deep research for ${companyName} — 8 parallel rounds with sonar-pro...`);

  // Phase 1: Run all 8 rounds in parallel — these are fully independent
  const round1 = callPerplexity(SYS, buildRound1Query(companyName, websiteUrl, industry, country), 8192, 60000);
  const round2 = callPerplexity(SYS, buildRound2Query(companyName, websiteUrl, industry, country, knownDivisions), 8192, 60000);

  const [r1, r2, projects, governance, okrsKpis, climateEsg, risks, ocmPeople] = await Promise.all([
    round1.then(r => r ? wrapResult(r, "Perplexity Company Profile") : null),
    round2.then(r => r ? wrapResult(r, "Perplexity Financial Analysis") : null),
    researchProjectsWithPerplexity(companyName, websiteUrl, industry, country, knownDivisions, revenue),
    researchGovernanceOcmWithPerplexity(companyName, websiteUrl, industry, country),
    researchOkrsKpisWithPerplexity(companyName, websiteUrl, industry, country, knownDivisions),
    researchClimateEsgWithPerplexity(companyName, websiteUrl, industry, country),
    researchRisksWithPerplexity(companyName, websiteUrl, industry, country),
    researchOcmPeopleWithPerplexity(companyName, websiteUrl, industry, country),
  ]);

  const overview = r1;
  const financials = r2;

  const roundResults = { overview, financials, projects, governance, okrsKpis, climateEsg, risks, ocmPeople };
  const completedRounds = Object.values(roundResults).filter(r => r !== null).length;
  console.log(`[Perplexity] ${completedRounds}/8 rounds returned data`);

  // Phase 2: Analyze what we got and build targeted follow-ups
  progressFn?.("Analyzing gaps and building follow-up questions...");
  let followUp: PerplexityResearchResult | null = null;

  const co = companyCtx(companyName, websiteUrl, industry, country);
  const followUpQuestions: string[] = [];

  // Extract division names from overview if not provided
  let divNames = knownDivisions || [];
  if (divNames.length === 0 && overview?.content) {
    const divMatch = overview.content.match(/(?:divisions?|segments?|lines?\s+of\s+business)[:\s]*([^\n]+)/i);
    if (divMatch) {
      divNames = divMatch[1].split(/[,;]/).map(s => s.trim()).filter(s => s.length > 2 && s.length < 60);
    }
  }

  // Check if we got segment revenue data — if not, ask specifically
  const allContent = [overview, financials].filter(Boolean).map(r => r!.content).join(" ");
  const hasSegmentRevenue = /segment.*(?:revenue|premium|income).*[\d,]+/i.test(allContent) || 
                           /(?:revenue|premium|income).*segment.*[\d,]+/i.test(allContent);
  
  if (!hasSegmentRevenue && divNames.length > 0) {
    followUpQuestions.push(
      `What is the revenue or premiums for each of ${companyName}'s business segments: ${divNames.join(", ")}? ` +
      `For each one give me: revenue/premiums in local currency for latest year and prior year, and operating profit.`
    );
  }

  // Ask about any division heads we're missing
  if (divNames.length > 0) {
    followUpQuestions.push(
      `Who leads each business segment of ${companyName}? For each of these: ${divNames.join(", ")} — ` +
      `give me the full name and title of the person who runs it.`
    );
  }

  // IT spend and capex
  followUpQuestions.push(
    `What is ${companyName}'s technology investment? Specifically: (1) total IT spend or technology budget in currency and as % of revenue, ` +
    `(2) capital expenditure (capex) for latest year, (3) how many technology staff, (4) any announced technology investment figures from strategic plan.`
  );

  // Annual report link
  followUpQuestions.push(
    `What is the URL to ${companyName}'s latest annual report, integrated report, or investor relations page? Give me the direct download link if possible.`
  );

  if (followUpQuestions.length > 0) {
    const fQuery = `I have follow-up questions about ${co}. These are GAPS in my research — please search thoroughly to fill them:\n\n${followUpQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n\n")}`;
    console.log(`[Perplexity] Follow-up round: ${followUpQuestions.length} targeted gap-fill questions...`);
    const fResult = await callPerplexity(SYS, fQuery, 8192, 60000);
    if (fResult?.content) {
      followUp = wrapResult(fResult, "Perplexity Follow-Up Research");
      console.log(`[Perplexity] Follow-up complete: ${fResult.content.length} chars, ${fResult.citations.length} citations`);
      
      // Phase 3: If Perplexity suggested related questions that are useful, ask those too
      const usefulRelated = fResult.relatedQuestions.filter(q => 
        /revenue|segment|financial|premium|profit|division|business unit/i.test(q)
      );
      if (usefulRelated.length > 0) {
        console.log(`[Perplexity] Asking ${usefulRelated.length} Perplexity-suggested follow-up questions...`);
        const rQuery = `More questions about ${co}:\n\n${usefulRelated.map((q, i) => `${i + 1}. ${q}`).join("\n")}`;
        const rResult = await callPerplexity(SYS, rQuery, 4096, 60000);
        if (rResult?.content) {
          followUp = {
            content: followUp.content + "\n\n--- PERPLEXITY SUGGESTED FOLLOW-UP ---\n" + rResult.content,
            citations: [...new Set([...followUp.citations, ...rResult.citations])],
            sources: [...new Set([...followUp.sources, ...rResult.citations.map(u => `Perplexity Auto Follow-Up: ${u}`)])],
          };
          console.log(`[Perplexity] Auto follow-up added: ${rResult.content.length} chars, ${rResult.citations.length} citations`);
        }
      }
    }
  }

  // Combine all content
  const allResults = [overview, financials, projects, governance, okrsKpis, climateEsg, risks, ocmPeople, followUp];
  const allCitations = [...new Set(allResults.filter(Boolean).flatMap(r => r!.citations))];
  const allSources = [...new Set(allResults.filter(Boolean).flatMap(r => r!.sources))];

  let combined = "";
  const sections = [
    { label: "COMPANY PROFILE, LEADERSHIP & SEGMENT STRUCTURE", data: overview },
    { label: "DEEP FINANCIALS, SEGMENT REVENUE & RATINGS", data: financials },
    { label: "STRATEGIC PLAN, PROJECTS & TECHNOLOGY", data: projects },
    { label: "GOVERNANCE, COMPLIANCE & AUDIT", data: governance },
    { label: "KPIs, STRATEGIC TARGETS & OKRs", data: okrsKpis },
    { label: "ESG, CLIMATE & SUSTAINABILITY", data: climateEsg },
    { label: "ENTERPRISE RISKS & MITIGATION", data: risks },
    { label: "PEOPLE, ORGANIZATION & CHANGE", data: ocmPeople },
    { label: "GAP-FILL FOLLOW-UP (Segment Revenue, Division Heads, IT Spend)", data: followUp },
  ];

  for (const section of sections) {
    if (section.data) {
      combined += `\n--- PERPLEXITY: ${section.label} ---\n${section.data.content}\n`;
    }
  }

  const totalChars = combined.length;
  const totalCitations = allCitations.length;
  console.log(`[Perplexity] Deep research complete: ${totalChars} chars total, ${totalCitations} unique citations, ${completedRounds}/8 rounds + follow-up`);

  const result: DeepResearchOutput = {
    overview,
    financials,
    projects,
    governance,
    okrsKpis,
    climateEsg,
    risks,
    ocmPeople,
    followUp,
    combined,
    allCitations,
    allSources,
  };

  // Cost-guard: write to cache so repeat applies don't re-spend
  try {
    const settings = (deepResearchWithPerplexity as any)._activeSettings;
    const cacheKey = (deepResearchWithPerplexity as any)._activeCacheKey;
    const setCached = (deepResearchWithPerplexity as any)._activeSetCached;
    if (settings && cacheKey && setCached && completedRounds >= 4) {
      await setCached(cacheKey, result, settings.deepResearchCacheTtlHours);
      console.log(`[Perplexity] Cached deep research for "${companyName}" (TTL ${settings.deepResearchCacheTtlHours}h)`);
    }
  } catch (err: any) {
    console.error("[Perplexity] cache write failed:", err?.message);
  }

  return result;
}

function buildRound1Query(companyName: string, websiteUrl?: string, industry?: string, country?: string): string {
  const co = companyCtx(companyName, websiteUrl, industry, country);
  return `Tell me about ${co}. I need specific facts with numbers.

1. CORPORATE IDENTITY: Full legal name, founding year, headquarters city and country, parent/holding group, publicly traded (exchange, ticker, market cap)?

2. EXECUTIVE LEADERSHIP: Who is the CEO, CFO, CRO, COO, CTO, CDO, Chief Underwriting Officer, Chief Investment Officer, Chief Actuary, Chief Digital Officer, Chief People Officer? Full names and titles. Board chairman? How many board members, how many independent?

3. FINANCIALS: Total revenue or gross written premiums for the latest and prior fiscal year (with currency). Net income both years. Total assets. Total employees.

4. BUSINESS UNITS: What are all the business segments, divisions, subsidiaries, and distribution channels? For each: name, revenue/premiums (latest and prior year with currency), operating profit, combined ratio or margin, who runs it.

5. BRAND: Brand colors (hex codes), corporate tagline, top 5-8 competitors.`;
}

function buildRound2Query(companyName: string, websiteUrl?: string, industry?: string, country?: string, knownDivisions?: string[]): string {
  const co = companyCtx(companyName, websiteUrl, industry, country);
  const divsList = knownDivisions?.length
    ? `The company's known business segments are: ${knownDivisions.join(", ")}. For EACH of these segments, I need the data below.`
    : `Identify the company's business segments and divisions, then provide the data below for each.`;

  return `Give me the detailed financials for ${co}. ${divsList}

1. SEGMENT FINANCIALS: For each business segment/division — revenue or premiums (latest and prior year with currency), loss ratio, combined ratio or margin, operating profit.

2. INCOME STATEMENT: Investment income breakdown, operating expenses breakdown (acquisition, admin, claims costs), reinsurance costs, tax rate.

3. BALANCE SHEET & SOLVENCY: Total assets, liabilities, equity. Investment portfolio allocation (bonds, equities, real estate, cash %). Solvency ratio (latest and prior year).

4. PROFITABILITY: ROE (last 3 years), ROA, expense ratio, loss ratio, combined ratio trend.

5. CREDIT RATINGS: S&P, Moody's, Fitch, AM Best — rating and outlook for each. Any recent changes.

6. CAPITAL & DIVIDENDS: Dividend per share (2 years), payout ratio, EPS (2 years), P/E ratio, price-to-book.`;
}

// ============================================================
// ENRICHMENT: Targeted gap-fill for divisions missing revenue
// ============================================================
export async function askPerplexityDirect(
  question: string,
  context?: string,
  options?: { timeoutMs?: number; maxRetries?: number; reportAuthErrors?: boolean },
): Promise<{ content: string; citations: string[] } | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;
  const sys = context || "You are a financial research analyst. Answer with specific numbers, names, and facts. If exact data isn't available, provide the closest available figure and state the source.";
  const result = await callPerplexity(sys, question, 4096, options?.timeoutMs ?? 30000, options?.maxRetries ?? 2, options?.reportAuthErrors ?? false);
  if (!result?.content) return null;
  return { content: result.content, citations: result.citations };
}

export async function getSegmentNumbersDirect(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<{ content: string; citations: string[] } | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);
  const regulator = country === "Peru" ? "SBS (Superintendencia de Banca y Seguros)"
    : country === "Italy" ? "Regulatory" : country === "Germany" ? "BaFin" : "the local insurance regulator";

  const query = `What are the business divisions and segments of ${co}?

For each one give me: name, whether it is a division or a segment, which division a segment belongs to, revenue or premiums (current year and previous year, in local currency millions), YoY growth %, who runs it (full name and title), and what it does.`;

  console.log(`[Perplexity] Direct segment numbers query for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 8192, 60000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Segment numbers received: ${result.content.length} chars, ${result.citations.length} citations`);
  return { content: result.content, citations: result.citations };
}

// ============================================================
// DIRECT: Who are the key executives over each segment/division?
// Separate focused question — not buried in a multi-topic query
// ============================================================
export async function getExecutivesByDivision(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<{ content: string; citations: string[] } | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);

  const query = `Who are the key executives of ${co} and which segments or divisions do they each oversee?`;

  console.log(`[Perplexity] Executive leadership query for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 4096, 30000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Executive data received: ${result.content.length} chars, ${result.citations.length} citations`);
  return { content: result.content, citations: result.citations };
}

// ============================================================
// DIRECT: What business and technology projects is the company running?
// 70% business projects per segment, 30% technology/IT projects
// ============================================================
export async function getTransformationProjects(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<{ content: string; citations: string[] } | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);

  const query = `What are the major business and technology projects that ${co} is working on across all its business segments and divisions?

I need both kinds:
- Business projects: new product launches, market expansion, distribution growth, customer experience programs, regulatory compliance, operational efficiency, M&A integrations, sustainability initiatives, workforce transformation — for each business segment or division.
- Technology projects: IT modernization, system replacements, AI/ML, cloud migration, digital platforms — with vendor names.

For each project give me: project name, which business segment it belongs to, what it does, budget if known, timeline, and current status.`;

  console.log(`[Perplexity] Business & tech projects query for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 8192, 60000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Projects data received: ${result.content.length} chars, ${result.citations.length} citations`);
  return { content: result.content, citations: result.citations };
}

// ============================================================
// DIRECT: What are the OKRs and KPIs for each business segment?
// ============================================================
export async function getSegmentOkrsKpis(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<{ content: string; citations: string[] } | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);

  const query = `What are the OKRs and KPIs for each business segment or division of ${co}? For each segment give me the specific targets, metrics, and how they are performing against them.`;

  console.log(`[Perplexity] Segment OKRs/KPIs query for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 8192, 60000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Segment OKRs data received: ${result.content.length} chars, ${result.citations.length} citations`);
  return { content: result.content, citations: result.citations };
}

// ============================================================
// DIRECT: What recent acquisitions, partnerships, and deals?
// ============================================================
export async function getRecentDeals(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<{ content: string; citations: string[] } | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);

  const query = `What acquisitions, mergers, partnerships, and major deals has ${co} done in the last 3 years?`;

  console.log(`[Perplexity] Recent deals query for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 4096, 30000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Deals data received: ${result.content.length} chars, ${result.citations.length} citations`);
  return { content: result.content, citations: result.citations };
}

export async function enrichDivisionGaps(
  companyName: string,
  divisions: Array<{ name: string; revenue?: string; head?: string }>,
  cfo?: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<{
  divisionRevenues: Record<string, string>;
  divisionHeads: Record<string, string>;
  cfo: string | null;
  sources: string[];
  rawContent?: string;
} | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const divsNeedingRevenue = divisions.filter(d => {
    const rev = (d.revenue || "").toLowerCase().trim();
    return !rev || rev === "tbd" || rev === "n/a" || rev === "unknown" || rev === "0" || rev === "null";
  });
  const divsNeedingHeads = divisions.filter(d => {
    const head = (d.head || "").toLowerCase().trim();
    return !head || head === "tbd" || head === "unknown" || head.includes("(group)");
  });
  const needsCfo = !cfo || cfo.toLowerCase() === "unknown" || cfo.toLowerCase() === "n/a";

  if (divsNeedingRevenue.length === 0 && divsNeedingHeads.length === 0 && !needsCfo) {
    console.log("[Perplexity Enrichment] No gaps to fill — all divisions have revenue and heads, CFO is known");
    return null;
  }

  console.log(`[Perplexity Enrichment] Gaps: ${divsNeedingRevenue.length} divisions need revenue, ${divsNeedingHeads.length} need heads, CFO ${needsCfo ? "needed" : "known"}`);

  const co = companyCtx(companyName, websiteUrl, industry, country);
  let questions: string[] = [];

  if (divsNeedingRevenue.length > 0) {
    const segmentList = divsNeedingRevenue.map(d => `"${d.name}"`).join(", ");
    questions.push(
      `What is the revenue or premiums for these business segments of ${companyName}: ${segmentList}? ` +
      `For each give me the number with currency for the latest year and prior year.`
    );
  }

  if (divsNeedingHeads.length > 0) {
    divsNeedingHeads.forEach(d => {
      questions.push(`Who runs ${companyName}'s "${d.name}" division? Full name and title.`);
    });
  }

  if (needsCfo) {
    questions.push(`Who is the current CFO (Chief Financial Officer) of ${companyName}? Give their full name and title.`);
  }

  const query = `I have specific gap-fill questions about ${co}. These are critical gaps — please search thoroughly:\n\n${questions.map((q, i) => `${i + 1}. ${q}`).join("\n\n")}`;

  console.log(`[Perplexity Enrichment] Sending ${questions.length} targeted gap-fill questions...`);
  const result = await callPerplexity(SYS, query, 8192, 35000);
  if (!result?.content) {
    console.log("[Perplexity Enrichment] No response from targeted enrichment");
    return null;
  }

  console.log(`[Perplexity Enrichment] Received ${result.content.length} chars, ${result.citations.length} citations`);

  return {
    divisionRevenues: {},
    divisionHeads: {},
    cfo: null,
    sources: result.citations.length > 0
      ? result.citations.map((url: string) => `Perplexity Enrichment: ${url}`)
      : ["Perplexity Targeted Enrichment"],
    ...{ rawContent: result.content },
  };
}
