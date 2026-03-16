export interface PerplexityResearchResult {
  content: string;
  citations: string[];
  sources: string[];
}

const PERPLEXITY_API_URL = "https://api.perplexity.ai/chat/completions";
const MODEL = "sonar";

async function callPerplexity(
  systemPrompt: string,
  userQuery: string,
  maxTokens = 4096,
  timeoutMs = 45000
): Promise<{ content: string; citations: string[] } | null> {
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
        return_related_questions: false,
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
      choices?: Array<{ message?: { content?: string } }>;
    };

    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;

    return { content, citations: data.citations || [] };
  } catch (err: any) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      console.error(`[Perplexity] Request timed out after ${timeoutMs / 1000}s`);
    } else {
      console.error("[Perplexity] Request failed:", err.message || err);
    }
    return null;
  }
}

function wrapResult(result: { content: string; citations: string[] }, label: string): PerplexityResearchResult {
  return {
    content: result.content,
    citations: result.citations,
    sources: result.citations.length > 0
      ? result.citations.map((url: string) => `${label}: ${url}`)
      : [label],
  };
}

function mergeResults(results: (PerplexityResearchResult | null)[], label: string): PerplexityResearchResult | null {
  const valid = results.filter((r): r is PerplexityResearchResult => r !== null);
  if (valid.length === 0) return null;
  return {
    content: valid.map(r => r.content).join("\n\n---\n\n"),
    citations: [...new Set(valid.flatMap(r => r.citations))],
    sources: [...new Set(valid.flatMap(r => r.sources))],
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

const SYS = `You are a research assistant. Answer questions with specific facts, numbers, names, and dates. If you don't know something, say "not found" rather than guessing.`;

// ============================================================
// ROUND 1: Company overview, leadership, basic financials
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

  const query = `I have questions about ${co}:

1. What is the full legal name of ${companyName}, when was it founded, and where is it headquartered (city and country)?
2. Is ${companyName} publicly traded? If so, what stock exchange and ticker symbol? What is the current market capitalization?
3. How many employees does ${companyName} have as of the latest available data?
4. Who is the CEO of ${companyName} and since when? Who is the CFO? Who is the CRO (Chief Risk Officer)? List all other C-suite executives with their full names and titles (CTO, COO, CDO, Chief Underwriting Officer, etc.).
5. Who is the board chairperson?
6. What was ${companyName}'s total revenue (or gross written premiums) for the most recent fiscal year? And the year before that? What was net income for both years?
7. What are ${companyName}'s REPORTABLE BUSINESS SEGMENTS as they appear in their annual report or financial statements? List each segment exactly as the company names them. For EACH segment, provide: (a) the segment's revenue or net earned premiums with currency and year, (b) the prior year revenue for comparison, (c) the operating profit or underwriting result, (d) who leads that segment. This is critical — search annual reports, investor presentations, and financial statements for segment breakdowns.
8. What is ${companyName}'s parent company or group, if any? What subsidiaries does it have?
9. What are ${companyName}'s brand colors (hex codes if available) and corporate tagline or slogan?
10. Who are ${companyName}'s top 5-8 direct competitors in its market?`;

  console.log(`[Perplexity] Round 1: Company overview for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 4096, 45000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Round 1 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity Web Research");
}

// ============================================================
// ROUND 2: Deep financial data, ratios, ratings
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
  const divsList = knownDivisions?.length ? knownDivisions.join(", ") : "each of its business segments";

  const query = `What are the key financial ratios and financial health metrics for ${co}?

1. What is ${companyName}'s operating margin, profit margin, and EBITDA margin for the latest year? And the prior year?
2. What is ${companyName}'s return on equity (ROE) trend over the last 3-5 years?
3. What is the debt-to-equity ratio and interest coverage ratio?
4. What is the P/E ratio, EPS (earnings per share), EPS growth rate, and dividend yield?
5. What is the free cash flow margin?
6. What is ${companyName}'s total assets, total liabilities, and shareholders' equity?
7. What is the solvency ratio (for insurers) or capital adequacy ratio (for banks)?
8. THIS IS THE MOST IMPORTANT QUESTION: What are the revenue or net earned premium figures for EACH reportable business segment of ${divsList}? I need SPECIFIC NUMBERS with currency for BOTH the current and prior fiscal year. Look in: annual reports, segment reporting notes, investor presentations, earnings releases. For insurance companies, check for segment breakdowns by: line of business (e.g., property, casualty, life, health), or by geography, or by subsidiary. Even if the parent group reports consolidated, check subsidiary annual reports for breakdowns.
9. What credit ratings does ${companyName} have from Fitch, AM Best, S&P, Moody's, or any other rating agency? Include the outlook (stable/positive/negative).
10. What is ${companyName}'s combined ratio (for insurance) or cost-to-income ratio (for banking)?
11. How many employees work in each business segment?`;

  console.log(`[Perplexity] Round 2: Financial ratios for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 4096, 45000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Round 2 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity Financial Research");
}

// ============================================================
// ROUND 3: Projects, transformation, technology initiatives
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

  const query = `What transformation projects and strategic initiatives is ${co} currently working on or has recently announced?${revHint}

1. What cloud migration, core system replacement, or IT modernization projects is ${companyName} doing? What technology vendors are involved (AWS, Azure, Salesforce, SAP, Guidewire, Duck Creek, etc.)?
2. What AI, machine learning, or data analytics initiatives has ${companyName} announced or implemented?
3. What major acquisitions, mergers, or strategic partnerships has ${companyName} completed or announced in the last 3 years?
4. What regulatory compliance projects is ${companyName} working on (DORA, Solvency II, IFRS 17, CSRD, GDPR, etc.)?
5. What customer experience or digital channel projects has ${companyName} launched — mobile apps, customer portals, chatbots, online claims, self-service tools?
6. What process automation or RPA projects is ${companyName} running?
7. What cost optimization, operational efficiency, or restructuring programs are underway?
8. For each project, what is the budget or investment amount, timeline, and current status?
9. What technology partnerships or vendor contracts has ${companyName} recently signed?`;

  console.log(`[Perplexity] Round 3: Projects/initiatives for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 4096, 45000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Round 3 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity Projects Research");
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

  const query = `I have questions about the governance and compliance of ${co}:

1. What is ${companyName}'s board structure? How many board members are there, what committees exist (audit, risk, compensation, nomination, etc.), and what percentage are independent?
2. What regulatory compliance certifications does ${companyName} hold — ISO 27001, ISO 9001, SOX, DORA compliance, Solvency II, GDPR, etc.?
3. Has ${companyName} received any regulatory fines, sanctions, or compliance incidents in the last 2 years?
4. Who is ${companyName}'s external auditor and what was the most recent audit opinion (unqualified/qualified)?
5. What risk management framework does ${companyName} use — ERM, three lines of defense, COSO, etc.?
6. What data privacy and cybersecurity governance programs does ${companyName} have in place?
7. What shareholder activism or proxy contests has ${companyName} faced recently?
8. What regulatory body or bodies supervise ${companyName}?`;

  console.log(`[Perplexity] Round 4: Governance/compliance for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 4096, 45000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Round 4 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity Governance Research");
}

// ============================================================
// ROUND 5: OKRs, KPIs, strategic targets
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
  const divsList = knownDivisions?.length ? `Its business divisions are: ${knownDivisions.join(", ")}.` : "";

  const query = `What are the OKRs (Objectives and Key Results) and KPIs for ${co}? ${divsList}

1. What are ${companyName}'s published strategic objectives or OKRs for the current period? What key results or targets are associated with each objective?
2. What revenue growth targets has ${companyName} announced for the next 1-3 years?
3. What profitability targets does ${companyName} have — ROE targets, combined ratio targets, operating margin goals?
4. What cost reduction or operational efficiency targets has ${companyName} set?
5. What customer-facing KPIs does ${companyName} track — NPS scores, customer satisfaction, policy retention rates, digital adoption rates?
6. What claims processing KPIs does ${companyName} report — average claims cycle time, claims ratio, loss ratio by segment?
7. What digital transformation KPIs does ${companyName} measure — percentage of digital policies, online claims, app adoption, automation rates?
8. What employee or workforce KPIs does ${companyName} track — employee engagement scores, training hours, turnover rate, diversity metrics?
9. What solvency or capital adequacy targets does ${companyName} maintain?
10. What market share targets or competitive positioning goals does ${companyName} have?`;

  console.log(`[Perplexity] Round 5: OKRs/KPIs for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 4096, 45000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Round 5 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity OKRs & KPIs Research");
}

// ============================================================
// ROUND 6: Climate, ESG, sustainability deep dive
// ============================================================
export async function researchClimateEsgWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);

  const query = `What is the climate, ESG, and sustainability profile of ${co}?

1. What ESG ratings does ${companyName} have from MSCI, Sustainalytics, CDP, ISS, or any other provider? What percentile or score?
2. What are ${companyName}'s greenhouse gas emissions — Scope 1, Scope 2, and Scope 3 (or financed emissions)? Give the most recent figures in tonnes CO2e.
3. Does ${companyName} have a net-zero target or carbon reduction commitment? By what year? What is the baseline year and progress so far?
4. Does ${companyName} follow TCFD (Task Force on Climate-related Financial Disclosures)? What climate risks has it identified?
5. What sustainability reporting standards does ${companyName} use — GRI, SASB, CSRD, integrated reporting?
6. What renewable energy or clean energy investments has ${companyName} made?
7. What social impact programs does ${companyName} run — financial inclusion, community programs, education initiatives?
8. What responsible investment or sustainable finance policies does ${companyName} have?
9. What water, biodiversity, or nature-related commitments has ${companyName} made?
10. What is ${companyName}'s sustainability governance structure — does it have a sustainability committee, chief sustainability officer, or ESG board oversight?
11. How many years of sustainability reporting history does ${companyName} have?`;

  console.log(`[Perplexity] Round 6: Climate/ESG for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 4096, 45000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Round 6 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity Climate & ESG Research");
}

// ============================================================
// ROUND 7: Risks — enterprise, operational, regulatory, market
// ============================================================
export async function researchRisksWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);

  const query = `What are the major risks facing ${co}?

1. What are the top enterprise risks ${companyName} has disclosed in its annual report or risk disclosures?
2. What market or competitive risks does ${companyName} face — new entrants, insurtechs, market disruption?
3. What regulatory risks affect ${companyName} — upcoming regulation changes, compliance deadlines, supervisory pressure?
4. What operational risks has ${companyName} identified — IT failures, cyber attacks, business continuity, concentration risk?
5. What financial risks does ${companyName} face — interest rate risk, credit risk, liquidity risk, investment portfolio risk?
6. What climate or catastrophe risks affect ${companyName} — natural disasters, extreme weather, climate change impact on claims?
7. What geopolitical or macroeconomic risks does ${companyName} face — inflation, currency volatility, political instability?
8. What talent or workforce risks has ${companyName} identified — skills gaps, talent retention, succession planning?
9. What reputation or conduct risks does ${companyName} face?
10. For each major risk, what mitigation strategies has ${companyName} put in place?`;

  console.log(`[Perplexity] Round 7: Enterprise risks for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 4096, 45000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Round 7 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity Risk Research");
}

// ============================================================
// ROUND 8: OCM — people, culture, change management, training
// ============================================================
export async function researchOcmPeopleWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const co = companyCtx(companyName, websiteUrl, industry, country);

  const query = `What organizational change management, people, and culture programs does ${co} have?

1. What major organizational restructuring or transformation programs has ${companyName} undertaken in the last 2-3 years?
2. Does ${companyName} use agile, SAFe, or OKR frameworks for execution? How widely adopted are they?
3. What employee training and upskilling programs does ${companyName} run? How many employees have been trained? What is the training budget?
4. What digital skills or reskilling programs exist — data literacy, AI skills, cloud certification?
5. What is ${companyName}'s employee engagement score or satisfaction index? How has it trended?
6. What leadership development or succession planning programs does ${companyName} have?
7. What diversity, equity, and inclusion (DEI) programs and metrics does ${companyName} report?
8. What change communication or stakeholder engagement campaigns has ${companyName} run for its transformation programs?
9. What is ${companyName}'s employee turnover rate? How does it compare to industry benchmarks?
10. What workplace culture initiatives does ${companyName} promote — remote/hybrid work, wellness programs, innovation labs?
11. What internal innovation or intrapreneurship programs does ${companyName} run?`;

  console.log(`[Perplexity] Round 8: OCM/People for ${companyName}...`);
  const result = await callPerplexity(SYS, query, 4096, 45000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Round 8 complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return wrapResult(result, "Perplexity OCM & People Research");
}

// ============================================================
// DEEP DIVE: Run all 8 rounds in parallel, then do follow-up
// rounds for any gaps found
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

  progressFn?.("Running 8 parallel Perplexity research rounds...");
  console.log(`[Perplexity] Starting deep research for ${companyName} — 8 parallel rounds...`);

  const [overview, financials, projects, governance, okrsKpis, climateEsg, risks, ocmPeople] = await Promise.all([
    researchWithPerplexity(companyName, websiteUrl, industry, country),
    researchFinancialsWithPerplexity(companyName, websiteUrl, industry, country, knownDivisions),
    researchProjectsWithPerplexity(companyName, websiteUrl, industry, country, knownDivisions, revenue),
    researchGovernanceOcmWithPerplexity(companyName, websiteUrl, industry, country),
    researchOkrsKpisWithPerplexity(companyName, websiteUrl, industry, country, knownDivisions),
    researchClimateEsgWithPerplexity(companyName, websiteUrl, industry, country),
    researchRisksWithPerplexity(companyName, websiteUrl, industry, country),
    researchOcmPeopleWithPerplexity(companyName, websiteUrl, industry, country),
  ]);

  const roundResults = { overview, financials, projects, governance, okrsKpis, climateEsg, risks, ocmPeople };
  const completedRounds = Object.values(roundResults).filter(r => r !== null).length;
  console.log(`[Perplexity] ${completedRounds}/8 rounds returned data`);

  // Determine divisions from overview if not provided
  let divNames = knownDivisions || [];
  if (divNames.length === 0 && overview?.content) {
    const divMatch = overview.content.match(/(?:divisions?|segments?|lines?\s+of\s+business)[:\s]*([^\n]+)/i);
    if (divMatch) {
      divNames = divMatch[1].split(/[,;]/).map(s => s.trim()).filter(s => s.length > 2 && s.length < 60);
    }
  }

  // FOLLOW-UP ROUND: Ask deeper questions based on what we got
  progressFn?.("Running follow-up deep dive questions...");
  let followUp: PerplexityResearchResult | null = null;

  const co = companyCtx(companyName, websiteUrl, industry, country);
  const followUpQuestions: string[] = [];

  // Division-specific deep dive
  if (divNames.length > 0) {
    divNames.forEach(div => {
      followUpQuestions.push(`What is the EXACT revenue (or net earned premiums) in local currency for ${companyName}'s "${div}" segment/division for the latest fiscal year AND the prior year? Also: operating profit, combined ratio, number of employees, and who leads this division? Search annual reports, investor presentations, segment reporting notes, and regulatory filings.`);
    });
  }

  // Specific follow-ups for gaps
  followUpQuestions.push(`What is ${companyName}'s annual IT or technology spend as a percentage of revenue?`);
  followUpQuestions.push(`What is ${companyName}'s total capital expenditure (capex) and R&D expenditure?`);
  followUpQuestions.push(`What sustainability goals has ${companyName} set for 2030? What measurable targets with specific numbers?`);
  followUpQuestions.push(`What is ${companyName}'s latest annual report URL or integrated report PDF download link?`);

  if (followUpQuestions.length > 0) {
    const fQuery = `I have follow-up questions about ${co}:\n\n${followUpQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n")}`;
    console.log(`[Perplexity] Follow-up round: ${followUpQuestions.length} questions...`);
    const fResult = await callPerplexity(SYS, fQuery, 4096, 45000);
    if (fResult?.content) {
      followUp = wrapResult(fResult, "Perplexity Follow-Up Research");
      console.log(`[Perplexity] Follow-up complete: ${fResult.content.length} chars, ${fResult.citations.length} citations`);
    }
  }

  // Combine all content
  const allResults = [overview, financials, projects, governance, okrsKpis, climateEsg, risks, ocmPeople, followUp];
  const allCitations = [...new Set(allResults.filter(Boolean).flatMap(r => r!.citations))];
  const allSources = [...new Set(allResults.filter(Boolean).flatMap(r => r!.sources))];

  let combined = "";
  const sections = [
    { label: "COMPANY OVERVIEW, LEADERSHIP & DIVISIONS", data: overview },
    { label: "FINANCIAL RATIOS, RATINGS & SEGMENT DATA", data: financials },
    { label: "TRANSFORMATION PROJECTS & TECHNOLOGY INITIATIVES", data: projects },
    { label: "GOVERNANCE, COMPLIANCE & AUDIT", data: governance },
    { label: "OKRs, KPIs & STRATEGIC TARGETS", data: okrsKpis },
    { label: "CLIMATE, ESG & SUSTAINABILITY", data: climateEsg },
    { label: "ENTERPRISE RISKS & MITIGATION", data: risks },
    { label: "ORGANIZATIONAL CHANGE, PEOPLE & CULTURE", data: ocmPeople },
    { label: "FOLLOW-UP DEEP DIVE (Division Details, Capex, IT Spend)", data: followUp },
  ];

  for (const section of sections) {
    if (section.data) {
      combined += `\n--- PERPLEXITY: ${section.label} ---\n${section.data.content}\n`;
    }
  }

  if (allCitations.length > 0) {
    combined += "\n--- WEB SOURCES CITED ---\n";
    allCitations.forEach((url, i) => {
      combined += `[${i + 1}] ${url}\n`;
    });
  }

  console.log(`[Perplexity] Deep research complete: ${combined.length} total chars, ${allCitations.length} unique citations across ${completedRounds + (followUp ? 1 : 0)} rounds`);

  return { overview, financials, projects, governance, okrsKpis, climateEsg, risks, ocmPeople, followUp, combined, allCitations, allSources };
}

// ============================================================
// TARGETED GAP FILL: Ask specific questions about missing data
// ============================================================
export async function enrichDivisionGaps(
  companyName: string,
  divisions: Array<{ name: string; revenue?: string; head?: string }>,
  cfo: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<{
  divisionRevenues: Record<string, string>;
  divisionHeads: Record<string, string>;
  cfo: string | null;
  sources: string[];
} | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const divsNeedingRevenue = divisions.filter(d => {
    const rev = (d.revenue || "").toLowerCase().trim();
    return !rev || rev === "tbd" || rev === "n/a" || rev === "0" || rev === "unknown" || rev === "data pending";
  });
  const divsNeedingHeads = divisions.filter(d => {
    const head = (d.head || "").toLowerCase().trim();
    return !head || head === "tbd" || head === "unknown" || head.includes("(group)");
  });
  const needsCfo = !cfo || cfo === "Unknown" || cfo.toLowerCase() === "tbd";

  if (divsNeedingRevenue.length === 0 && divsNeedingHeads.length === 0 && !needsCfo) {
    console.log("[Perplexity Enrichment] No gaps detected — skipping targeted enrichment");
    return null;
  }

  console.log(`[Perplexity Enrichment] Gaps: ${divsNeedingRevenue.length} divisions need revenue, ${divsNeedingHeads.length} need heads, CFO ${needsCfo ? "needed" : "known"}`);

  const co = companyCtx(companyName, websiteUrl, industry, country);
  let questions: string[] = [];

  if (divsNeedingRevenue.length > 0) {
    divsNeedingRevenue.forEach(d => {
      questions.push(`What is the EXACT annual revenue, net earned premiums, or gross written premiums for ${companyName}'s "${d.name}" segment for the most recent fiscal year? I need a specific number with currency (e.g., "S/. 2.1B" or "€9.6B"). Check the company's annual report segment notes, investor presentation, earnings release, or regulatory filings (e.g., SBS filings for Peru, IVASS for Italy, BaFin for Germany).`);
    });
  }

  if (divsNeedingHeads.length > 0) {
    divsNeedingHeads.forEach(d => {
      questions.push(`Who is the head, VP, or general manager of ${companyName}'s "${d.name}" division? Give their full name and title.`);
    });
  }

  if (needsCfo) {
    questions.push(`Who is the current CFO (Chief Financial Officer) of ${companyName}? Give their full name.`);
  }

  const query = `I have specific questions about ${co}:\n\n${questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}`;

  console.log(`[Perplexity Enrichment] Sending ${questions.length} targeted questions...`);
  const result = await callPerplexity(SYS, query, 4096, 45000);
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
  } as any;
}

// ============================================================
// UTILITY: Build context string from a single result
// ============================================================
export function buildPerplexityContext(result: PerplexityResearchResult): string {
  let context = result.content;

  if (result.citations.length > 0) {
    context += "\n\nWeb sources cited:\n";
    result.citations.forEach((url, i) => {
      context += `[${i + 1}] ${url}\n`;
    });
  }

  return context;
}
