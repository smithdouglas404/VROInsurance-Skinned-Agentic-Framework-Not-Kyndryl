export interface PerplexityResearchResult {
  content: string;
  citations: string[];
  sources: string[];
}

const PERPLEXITY_API_URL = "https://api.perplexity.ai/chat/completions";
const MODEL = "sonar-pro";

async function callPerplexity(
  systemPrompt: string,
  userQuery: string,
  maxTokens = 4096,
  timeoutMs = 60000
): Promise<{ content: string; citations: string[]; relatedQuestions: string[] } | null> {
  const apiKey = process.env.PERPLEXITY_API_KEY;
  if (!apiKey) return null;

  try {
    const response = await fetch(PERPLEXITY_API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userQuery },
        ],
        max_tokens: maxTokens,
        temperature: 0.1,
        return_images: false,
        return_related_questions: true,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.error(`[Perplexity] API error ${response.status}: ${errorText}`);
      return null;
    }

    const data = await response.json() as {
      citations?: string[];
      related_questions?: string[];
      choices?: Array<{ message?: { content?: string } }>;
    };

    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;

    return {
      content,
      citations: data.citations || [],
      relatedQuestions: data.related_questions || [],
    };
  } catch (err: any) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      console.error(`[Perplexity] Request timed out after ${timeoutMs / 1000}s`);
    } else {
      console.error("[Perplexity] Request failed:", err.message || err);
    }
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

  const query = `I am building a detailed enterprise profile of ${co}. I need EXACT data, not summaries. Answer each question with specific numbers, names, and dates.

1. CORPORATE IDENTITY: What is the full legal name? When founded? Where is the registered headquarters (exact city, country)? What is the parent company or holding group? What subsidiaries does it own? Is it publicly traded — if so, which exchange and ticker symbol? What is the current market cap?

2. EXECUTIVE LEADERSHIP — I need the FULL C-suite with exact names and titles:
   - CEO: full name, title, year appointed
   - CFO: full name, title  
   - CRO (Chief Risk Officer): full name, title
   - COO, CTO, CDO, Chief Underwriting Officer, Chief Investment Officer, Chief Actuary, Chief Digital Officer, Chief People Officer — every C-level executive you can find
   - Board Chairman: full name
   - How many board members? How many are independent? What board committees exist?

3. FINANCIAL OVERVIEW — I need EXACT figures with currency and fiscal year:
   - Total revenue (or gross written premiums) for the LATEST fiscal year — exact number with currency
   - Total revenue for the PRIOR fiscal year — exact number with currency
   - Net income for both years
   - Total assets
   - Total employees as of latest count
   
4. REPORTABLE SEGMENTS — This is the most critical question. I need the EXACT business segments as the company reports them in their annual report or financial statements. Do NOT invent generic segments. Look at:
   - The company's annual report table of contents or segment reporting notes (IFRS 8 or local GAAP)
   - Investor presentations that show segment breakdown
   - Regulatory filings (e.g., SBS filings for Peru, IVASS for Italy, BaFin for Germany, SEC for US)
   - Earnings releases or quarterly reports that show segment results
   
   For EACH reportable segment, I need:
   (a) The exact name the company uses for that segment
   (b) Revenue or net earned premiums for the latest year WITH CURRENCY (e.g., "PEN 2,150M" or "€9.6B")
   (c) Revenue for the prior year for comparison
   (d) Operating profit or underwriting result for the segment
   (e) Combined ratio (for insurance segments) or operating margin
   (f) Number of employees in that segment if available
   (g) Who leads that segment (VP, GM, or division head name)
   
   If the company reports by GEOGRAPHY instead of by product line, give me the geographic segments with the same detail.
   If the company is a subsidiary and segment data appears in the PARENT company's report, search the parent's filings too.

5. BRAND & IDENTITY: What are the company's brand colors (hex codes)? What is their corporate tagline or slogan? Who are their top 5-8 direct competitors?`;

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
    : `First identify the company's reportable business segments from their annual report, then provide the data below for EACH segment.`;

  const query = `I am doing deep financial analysis of ${co}. I need SPECIFIC numbers with currency and year for everything. ${divsList}

1. SEGMENT FINANCIALS — For EACH business segment:
   - Gross written premiums or revenue for latest year AND prior year (with currency)
   - Net earned premiums for latest year AND prior year
   - Claims incurred or loss ratio
   - Combined ratio (for insurance) or operating margin
   - Operating profit or underwriting result
   - Segment assets
   Give me a clear table or breakdown. If the company reports segments differently than I listed, use THEIR segment names.

2. INCOME STATEMENT DETAILS:
   - Total investment income and its breakdown (fixed income, equities, real estate)
   - Operating expenses breakdown — acquisition costs, administrative expenses, claims management costs
   - Reinsurance costs (premiums ceded to reinsurers)
   - Tax rate and tax expense

3. BALANCE SHEET & SOLVENCY:
   - Total assets, total liabilities, shareholders' equity — latest year
   - Investment portfolio size and allocation (bonds %, equities %, real estate %, cash %)
   - Technical reserves or policy liabilities
   - Solvency ratio (SCR ratio for Solvency II, or RBC ratio, or local regulatory ratio) — latest available
   - Solvency ratio from prior year for comparison

4. PROFITABILITY RATIOS:
   - Return on Equity (ROE) — latest 3 years
   - Return on Assets (ROA)
   - Operating margin, profit margin
   - Expense ratio and loss ratio separately
   - Combined ratio trend over 3 years

5. CREDIT RATINGS:
   - Ratings from ALL agencies: S&P, Moody's, Fitch, AM Best — rating AND outlook (stable/positive/negative/watch)
   - Insurer Financial Strength Rating (IFSR) vs. Issuer Credit Rating (ICR) — give both if available
   - Any recent rating actions or changes

6. CAPITAL & DIVIDENDS:
   - Dividend per share for latest 2 years
   - Dividend payout ratio
   - Share buyback programs
   - Earnings per share (EPS) — latest 2 years
   - Price-to-book ratio, P/E ratio`;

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

  const query = `I need to understand the strategic plan and transformation initiatives of ${co}.${revHint} Give me SPECIFIC project names, budgets, timelines, and vendor names — not vague descriptions.

1. STRATEGIC PLAN:
   - What is the company's current multi-year strategic plan? What is it called? What period does it cover?
   - What are the strategic pillars or themes? List each one with its name and key targets
   - What are the specific FINANCIAL targets of the plan — revenue target, profit target, ROE target, combined ratio target, cost savings target? Give exact numbers with currency
   - What capital allocation or investment commitments has the plan announced?
   - Where was this plan announced — investor day, annual report, press release? What date?

2. TECHNOLOGY & IT PROJECTS — For each, I need: project name, technology vendor, budget if known, timeline, current status:
   - Core system replacement or modernization (policy admin, claims, billing, underwriting platforms)
   - What specific vendors are they using — Guidewire, Duck Creek, Sapiens, Majesco, SAP, Salesforce, Oracle, etc.?
   - Cloud migration — which cloud provider (AWS, Azure, GCP)? What workloads are being migrated?
   - Data & analytics platforms — data lake, business intelligence, customer analytics
   - AI and machine learning — what specific use cases? Fraud detection, automated underwriting, claims triage, pricing optimization, chatbots?
   - Robotic process automation (RPA) — what vendor (UiPath, Automation Anywhere, Blue Prism)? How many bots deployed?

3. DIGITAL TRANSFORMATION:
   - Customer-facing digital channels — mobile app name, customer portal, digital onboarding, e-claims
   - What percentage of policies are sold digitally? What is the digital adoption rate?
   - Telematics or IoT programs for motor insurance
   - Open insurance / API strategy

4. RECENT DEALS & PARTNERSHIPS (last 3 years):
   - Acquisitions — what did they buy, price paid, when
   - Mergers or integrations in progress
   - Strategic partnerships or joint ventures — with whom, for what
   - Major vendor contracts signed — technology, consulting, outsourcing

5. REGULATORY PROJECTS:
   - IFRS 17 implementation status
   - Solvency II / DORA / CSRD compliance projects
   - Any local regulatory initiatives (e.g., mandatory insurance laws, open finance, data protection)
   - What consulting firms are they working with (Deloitte, McKinsey, BCG, Accenture, etc.)?

6. INVESTMENT IN TECHNOLOGY:
   - What is the total IT budget or technology spend? As a percentage of revenue?
   - How many technology employees or contractors does the company have?
   - What was the capex for the latest year?`;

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

  const query = `I need detailed governance and compliance data for ${co}. Give specific names, dates, and facts.

1. BOARD OF DIRECTORS:
   - List EVERY board member by full name, their role (chairman, independent director, executive director), and any committee memberships
   - What board committees exist — audit, risk, remuneration, nomination, investment, sustainability? Who chairs each?
   - What percentage of the board is independent? What is the board gender diversity ratio?
   - How often does the board meet? What was attendance in the latest year?

2. REGULATORY SUPERVISION:
   - Which regulatory body supervises this company? (e.g., IVASS, BaFin, SBS, PRA, NAIC, APRA)
   - What regulatory license or authorization does the company hold?
   - Any recent regulatory inspections, findings, or enforcement actions?
   - Any regulatory fines or sanctions in the last 3 years — amount and reason?

3. COMPLIANCE CERTIFICATIONS:
   - ISO 27001 (information security), ISO 9001 (quality), ISO 14001 (environmental)?
   - SOX compliance? DORA compliance status?
   - Data protection / GDPR compliance framework
   - Anti-money laundering (AML) and sanctions compliance

4. RISK MANAGEMENT FRAMEWORK:
   - Does the company use ERM, Three Lines of Defense, COSO, or another framework?
   - What is the Own Risk and Solvency Assessment (ORSA) status?
   - Who is the Chief Risk Officer and what is the risk function's reporting line?
   - Key risk appetite metrics — what risk tolerances are published?

5. EXTERNAL AUDITOR:
   - Who is the external auditor (Deloitte, PwC, EY, KPMG, other)?
   - What was the latest audit opinion — unqualified, qualified, or adverse?
   - When was the auditor last rotated?
   - Audit fees for the latest year?

6. INTERNAL AUDIT:
   - Does the company have an internal audit function? How many staff?
   - What is the internal audit plan focus for the current year?`;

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

  const query = `I need the SPECIFIC, MEASURABLE strategic targets and KPIs for ${co}. ${divsList} I need exact numbers, not vague goals. Search annual reports, investor presentations, strategic plan documents, and earnings call transcripts.

1. FINANCIAL TARGETS from the strategic plan — with EXACT numbers:
   - Revenue or premium target for the plan period (e.g., "reach €18B by 2027")
   - Profit target (e.g., "€3.8B cumulative net profit over 3 years")
   - ROE target (e.g., "achieve 14% ROE by 2026")
   - Combined ratio target by segment (e.g., "Non-Life CoR below 93%")
   - Cost efficiency or expense ratio target
   - Dividend targets (e.g., "€2.2B cumulative dividends, +10% DPS CAGR")

2. OPERATIONAL KPIs — latest actual values AND targets:
   - Customer NPS or satisfaction score — actual vs target
   - Policy retention rate or renewal rate
   - Claims cycle time — average days to settle
   - Loss ratio and combined ratio by line of business
   - Digital policy sales as percentage of total
   - Number of active policies or customers
   
3. GROWTH TARGETS per segment:
   - For EACH business segment, what is the revenue or premium growth target?
   - What are the profitability targets per segment?
   - Any market share targets?
   
4. TECHNOLOGY & INNOVATION KPIs:
   - IT spend as percentage of revenue — actual and target
   - Number of technology employees — actual and hiring target
   - Automation rate or straight-through processing rate
   - Number of AI/ML models in production
   - Digital channel adoption rate
   
5. PEOPLE & CULTURE KPIs:
   - Employee engagement score — latest value
   - Employee turnover rate
   - Training hours per employee
   - DEI metrics — percentage of women in management, in senior leadership
   - Employee headcount targets

6. ESG/SUSTAINABILITY KPIs with specific targets:
   - Carbon emission reduction target (e.g., "-46% by 2030 vs 2019 baseline")  
   - Renewable energy target
   - Sustainable investment portfolio target
   - Green product revenue target`;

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

  const query = `What is the DETAILED sustainability and ESG profile of ${co}? I need specific numbers, ratings, and targets — not general statements about commitment to sustainability.

1. ESG RATINGS — from every major provider:
   - MSCI ESG rating (AAA to CCC scale) and when last updated
   - Sustainalytics ESG Risk Rating (score and risk category)
   - CDP Climate score (A to D-) 
   - ISS ESG Quality Score
   - S&P Global ESG Score (out of 100)
   - Any industry-specific ratings (e.g., ClimateWise for insurers)
   - DJSI inclusion? FTSE4Good inclusion?

2. CARBON EMISSIONS — exact numbers in tonnes CO2e:
   - Scope 1 emissions — latest year and prior year
   - Scope 2 emissions — latest year and prior year (market-based and location-based)
   - Scope 3 emissions or financed/insured emissions — if reported
   - Total carbon footprint
   - Carbon intensity metric (e.g., tCO2e per employee, per revenue)
   - What baseline year for targets?

3. CLIMATE TARGETS:
   - Net zero commitment — by what year?
   - Science-based targets (SBTi approved?) — what is the specific reduction target and timeline?
   - Interim targets (e.g., "-50% by 2030")
   - Progress against targets — where are they now vs the goal?

4. SUSTAINABILITY REPORTING:
   - What frameworks used — GRI, SASB, TCFD, TNFD, CSRD?
   - Integrated report or standalone sustainability report? URL?
   - External assurance on sustainability data? By whom?

5. SUSTAINABLE FINANCE:
   - ESG-integrated assets under management — how much?
   - Green bonds or sustainability-linked bonds issued?
   - Exclusion policies (coal, oil & gas, tobacco, weapons)?
   - Sustainable insurance products offered — what percentage of total premiums?

6. SOCIAL METRICS:
   - Financial inclusion programs — number of people reached
   - Community investment amount
   - Workplace safety metrics (LTIFR, fatality rate)
   - Supply chain sustainability assessment`;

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

  const query = `What are the SPECIFIC enterprise risks facing ${co}? I need the actual risks they have DISCLOSED in their annual report, plus real market threats. Not generic risk categories — real risks with context.

1. TOP RISKS FROM ANNUAL REPORT:
   - List the top 5-10 risks exactly as the company discloses them in their risk section
   - For each: risk description, likelihood assessment, potential impact, and mitigation measures
   - Has any of these risks materialized in the last 2 years?

2. INSURANCE-SPECIFIC RISKS (if applicable):
   - Natural catastrophe exposure — what regions, what probable maximum loss (PML)?
   - Reserve adequacy — any prior year reserve development (favorable or adverse)?
   - Concentration risk — largest single risk, largest client, reinsurance counterparty risk
   - Underwriting cycle position — is the market hardening or softening?
   - Climate change impact on claims experience — any quantified data?

3. REGULATORY & LEGAL RISKS:
   - Pending or recent litigation — any material lawsuits or class actions?
   - Regulatory changes upcoming — what new regulations will affect them and by when?
   - Tax risks — any disputes, transfer pricing challenges, or windfall tax exposure?
   - Consumer protection actions or complaints data

4. TECHNOLOGY & CYBER RISKS:
   - Has the company experienced any cyber incidents or data breaches?
   - What is their cyber maturity level?
   - Legacy system risks — what percentage of systems are legacy?
   - Third-party/vendor concentration risk

5. MARKET & COMPETITIVE RISKS:
   - InsurTech disruption — which insurtechs are targeting their market?
   - Market share trends — are they gaining or losing?
   - Interest rate sensitivity of investment portfolio
   - Currency exposure

6. GEOPOLITICAL & MACRO RISKS:
   - Country-specific risks (political stability, sovereign risk)
   - Inflation impact on claims costs
   - Any sanctions exposure?`;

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

  const query = `What is the organizational structure, people strategy, and change management approach of ${co}? Give me specific numbers, program names, and results.

1. ORGANIZATIONAL STRUCTURE:
   - How is the company organized — by geography, by product line, by function, or matrix?
   - How many business units or divisions? What is the management structure below C-suite?
   - Any recent reorganizations — what changed, when, why?
   - What operating model do they use — centralized, decentralized, shared services?

2. WORKFORCE DATA:
   - Total employees — latest count and 2-year trend
   - Employee breakdown by: geography, business segment, function (if available)
   - Full-time vs contract/temporary
   - Average age of workforce, average tenure
   - Hiring plans — how many new hires planned? In what areas (tech, actuarial, sales)?

3. TALENT & DEVELOPMENT:
   - Total training hours delivered — latest year
   - Training investment per employee
   - Specific upskilling programs — names, participation numbers
   - Digital skills academy or data literacy programs?
   - Leadership development pipeline
   - Graduate or apprentice intake programs

4. AGILE & TRANSFORMATION DELIVERY:
   - Does the company use SAFe, Scrum, Kanban, or other agile frameworks?
   - How many agile teams or squads?
   - What is the delivery cadence — program increments, sprints?
   - Any published agile maturity assessments?

5. EMPLOYEE ENGAGEMENT & CULTURE:
   - Employee engagement survey score — latest value and trend
   - Glassdoor/Indeed rating
   - Great Place to Work certification?
   - Employee value proposition or employer brand
   - Major awards for workplace culture

6. DEI & WELLBEING:
   - Women in management — percentage
   - Women on the board — percentage
   - Gender pay gap data if reported
   - Disability inclusion metrics
   - Mental health and wellbeing programs
   - Employee turnover rate — latest year`;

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
export async function deepResearchWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
  knownDivisions?: string[],
  revenue?: string,
  progressFn?: (msg: string) => void,
): Promise<{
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
}> {
  if (!process.env.PERPLEXITY_API_KEY) {
    console.log("[Perplexity] No API key — skipping all research");
    return { overview: null, financials: null, projects: null, governance: null, okrsKpis: null, climateEsg: null, risks: null, ocmPeople: null, followUp: null, combined: "", allCitations: [], allSources: [] };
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
      `I could not find specific revenue figures for ${companyName}'s business segments. Please search harder. ` +
      `Look at: (1) the segment reporting note in ${companyName}'s latest annual report (IFRS 8 segment disclosure), ` +
      `(2) investor presentations or capital markets day slides, ` +
      `(3) the parent company's (${companyName}'s group) annual report if this is a subsidiary, ` +
      `(4) regulatory filings with ${country === 'Peru' ? 'SBS (Superintendencia de Banca y Seguros)' : country === 'Italy' ? 'IVASS' : country === 'Germany' ? 'BaFin' : 'the local regulator'}, ` +
      `(5) earnings call transcripts or quarterly results presentations. ` +
      `The segments I need revenue for are: ${divNames.join(", ")}. ` +
      `For EACH segment give me: revenue/premiums in local currency for latest year AND prior year, and operating profit.`
    );
  }

  // Ask about any division heads we're missing
  if (divNames.length > 0) {
    followUpQuestions.push(
      `Who leads each business segment of ${companyName}? For each of these segments: ${divNames.join(", ")} — ` +
      `give me the name and title of the person who runs it (General Manager, VP, Managing Director, etc.). ` +
      `Look in annual reports, LinkedIn, press releases, and organizational charts.`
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

  return {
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
}

// Build Round 1 query inline (for parallel execution without creating PerplexityResearchResult wrapper)
function buildRound1Query(companyName: string, websiteUrl?: string, industry?: string, country?: string): string {
  const co = companyCtx(companyName, websiteUrl, industry, country);
  return `I am building a detailed enterprise profile of ${co}. I need EXACT data, not summaries. Answer each question with specific numbers, names, and dates.

1. CORPORATE IDENTITY: What is the full legal name? When founded? Where is the registered headquarters (exact city, country)? What is the parent company or holding group? What subsidiaries does it own? Is it publicly traded — if so, which exchange and ticker symbol? What is the current market cap?

2. EXECUTIVE LEADERSHIP — I need the FULL C-suite with exact names and titles:
   - CEO: full name, title, year appointed
   - CFO: full name, title  
   - CRO (Chief Risk Officer): full name, title
   - COO, CTO, CDO, Chief Underwriting Officer, Chief Investment Officer, Chief Actuary, Chief Digital Officer, Chief People Officer — every C-level executive you can find
   - Board Chairman: full name
   - How many board members? How many are independent? What board committees exist?

3. FINANCIAL OVERVIEW — I need EXACT figures with currency and fiscal year:
   - Total revenue (or gross written premiums) for the LATEST fiscal year — exact number with currency
   - Total revenue for the PRIOR fiscal year — exact number with currency
   - Net income for both years
   - Total assets
   - Total employees as of latest count
   
4. REPORTABLE SEGMENTS — This is the most critical question. I need the EXACT business segments as the company reports them in their annual report or financial statements. Do NOT invent generic segments. Look at:
   - The company's annual report table of contents or segment reporting notes (IFRS 8 or local GAAP)
   - Investor presentations that show segment breakdown
   - Regulatory filings (e.g., SBS filings for Peru, IVASS for Italy, BaFin for Germany, SEC for US)
   - Earnings releases or quarterly reports that show segment results
   
   For EACH reportable segment, I need:
   (a) The exact name the company uses for that segment
   (b) Revenue or net earned premiums for the latest year WITH CURRENCY (e.g., "PEN 2,150M" or "€9.6B")
   (c) Revenue for the prior year for comparison
   (d) Operating profit or underwriting result for the segment
   (e) Combined ratio (for insurance segments) or operating margin
   (f) Number of employees in that segment if available
   (g) Who leads that segment (VP, GM, or division head name)
   
   If the company reports by GEOGRAPHY instead of by product line, give me the geographic segments with the same detail.
   If the company is a subsidiary and segment data appears in the PARENT company's report, search the parent's filings too.

5. BRAND & IDENTITY: What are the company's brand colors (hex codes)? What is their corporate tagline or slogan? Who are their top 5-8 direct competitors?`;
}

function buildRound2Query(companyName: string, websiteUrl?: string, industry?: string, country?: string, knownDivisions?: string[]): string {
  const co = companyCtx(companyName, websiteUrl, industry, country);
  const divsList = knownDivisions?.length
    ? `The company's known business segments are: ${knownDivisions.join(", ")}. For EACH of these segments, I need the data below.`
    : `First identify the company's reportable business segments from their annual report, then provide the data below for EACH segment.`;

  return `I am doing deep financial analysis of ${co}. I need SPECIFIC numbers with currency and year for everything. ${divsList}

1. SEGMENT FINANCIALS — For EACH business segment:
   - Gross written premiums or revenue for latest year AND prior year (with currency)
   - Net earned premiums for latest year AND prior year
   - Claims incurred or loss ratio
   - Combined ratio (for insurance) or operating margin
   - Operating profit or underwriting result
   - Segment assets
   Give me a clear table or breakdown. If the company reports segments differently than I listed, use THEIR segment names.

2. INCOME STATEMENT DETAILS:
   - Total investment income and its breakdown (fixed income, equities, real estate)
   - Operating expenses breakdown — acquisition costs, administrative expenses, claims management costs
   - Reinsurance costs (premiums ceded to reinsurers)
   - Tax rate and tax expense

3. BALANCE SHEET & SOLVENCY:
   - Total assets, total liabilities, shareholders' equity — latest year
   - Investment portfolio size and allocation (bonds %, equities %, real estate %, cash %)
   - Technical reserves or policy liabilities
   - Solvency ratio (SCR ratio for Solvency II, or RBC ratio, or local regulatory ratio) — latest available
   - Solvency ratio from prior year for comparison

4. PROFITABILITY RATIOS:
   - Return on Equity (ROE) — latest 3 years
   - Return on Assets (ROA)
   - Operating margin, profit margin
   - Expense ratio and loss ratio separately
   - Combined ratio trend over 3 years

5. CREDIT RATINGS:
   - Ratings from ALL agencies: S&P, Moody's, Fitch, AM Best — rating AND outlook
   - Insurer Financial Strength Rating (IFSR) vs. Issuer Credit Rating (ICR) — give both if available
   - Any recent rating actions or changes

6. CAPITAL & DIVIDENDS:
   - Dividend per share for latest 2 years
   - Dividend payout ratio
   - Earnings per share (EPS) — latest 2 years
   - Price-to-book ratio, P/E ratio`;
}

// ============================================================
// ENRICHMENT: Targeted gap-fill for divisions missing revenue
// ============================================================
export async function askPerplexityDirect(
  question: string,
  context?: string
): Promise<{ content: string; citations: string[] } | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;
  const sys = context || "You are a financial research analyst. Answer with specific numbers, names, and facts. Never say 'I don't know' — search harder. If exact data isn't available, provide the closest available figure and state the source.";
  const result = await callPerplexity(sys, question, 4096, 30000);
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
    : country === "Italy" ? "IVASS" : country === "Germany" ? "BaFin" : "the local insurance regulator";

  const query = `I want the numbers for ${co}'s business segments.

Give me a TABLE with these columns for EACH segment and sub-segment:
- Segment name (use the company's own segment names from their annual report)
- GWP or Revenue (in local currency, millions)
- % of Total
- Loss Ratio
- Number of Policies (thousands)  
- Growth YoY %

Include BOTH the top-level segments (like "Life" and "P&C Total") AND the sub-segments under each.
For example if the company has Life and P&C, show P&C broken into Vehicle, Health, Home, Accident etc.
Also show the TOTAL row at the bottom.

Search: annual reports, ${regulator} filings, investor presentations, earnings releases, parent company (if subsidiary) SEC filings.
For the latest fiscal year available (2024 or 2023).
Give SPECIFIC numbers — not ranges, not "approximately". Real figures from filings.`;

  console.log(`[Perplexity] Direct segment numbers query for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 8192, 60000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Segment numbers received: ${result.content.length} chars, ${result.citations.length} citations`);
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
      `I need the EXACT annual revenue, net earned premiums, or gross written premiums for these segments of ${companyName}: ${segmentList}. ` +
      `For EACH segment give me a specific number with currency (e.g., "S/. 2,150M" or "€9.6B" or "PEN 1,500M") for the latest fiscal year AND the prior year. ` +
      `Search in: (1) ${companyName}'s annual report segment notes (IFRS 8), (2) investor presentations, (3) earnings releases, ` +
      `(4) regulatory filings with ${country === 'Peru' ? 'SBS' : country === 'Italy' ? 'IVASS' : country === 'Germany' ? 'BaFin' : 'the local insurance regulator'}, ` +
      `(5) parent company (Credicorp, if applicable) segment reporting. ` +
      `If the company uses DIFFERENT segment names than I listed, tell me what their actual segment names are and give revenue for those.`
    );
  }

  if (divsNeedingHeads.length > 0) {
    divsNeedingHeads.forEach(d => {
      questions.push(`Who is the head, VP, General Manager, or Managing Director of ${companyName}'s "${d.name}" division? Give their full name and exact title. Search annual reports, LinkedIn, press releases, and corporate website.`);
    });
  }

  if (needsCfo) {
    questions.push(`Who is the current CFO (Chief Financial Officer) of ${companyName}? Give their full name and title.`);
  }

  const query = `I have specific gap-fill questions about ${co}. These are critical gaps — please search thoroughly:\n\n${questions.map((q, i) => `${i + 1}. ${q}`).join("\n\n")}`;

  console.log(`[Perplexity Enrichment] Sending ${questions.length} targeted gap-fill questions...`);
  const result = await callPerplexity(SYS, query, 8192, 60000);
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
