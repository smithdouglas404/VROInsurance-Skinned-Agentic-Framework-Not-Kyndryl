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

  const domainHint = websiteUrl ? ` (website: ${websiteUrl})` : "";
  const industryHint = industry ? `, industry: ${industry}` : "";
  const countryHint = country ? `, country: ${country}` : "";
  const companyDesc = `"${companyName}"${domainHint}${industryHint}${countryHint}`;

  const systemPrompt = `You are a corporate research analyst specializing in deep company analysis. Provide precise, factual information with specific numbers, names, dates, and figures. Do not speculate — only report what you can verify from public sources. Structure your findings clearly with headers.`;

  const query = `Research the company ${companyDesc} in depth. I need comprehensive data for building an enterprise transformation dashboard. Cover ALL of these areas with as much detail and specific data as possible:

**1. COMPANY OVERVIEW**
- Full legal name, founding year, headquarters city & country
- Stock ticker and exchange (if public), current market cap
- Total employees (latest figure)
- Brief company description and market position

**2. LEADERSHIP TEAM**
- CEO: full name and since when
- CFO: full name
- CRO/Chief Risk Officer: full name (if applicable)
- Other C-suite executives (CTO, COO, CDO, etc.) with full names and titles
- Board chairperson

**3. FINANCIAL DATA (latest fiscal year)**
- Total revenue with currency and year
- Prior year revenue (for growth calculation)
- Net income / profit
- Total assets
- Key financial ratios relevant to their industry

**4. BUSINESS DIVISIONS / SEGMENTS**
- List each major business division/segment
- Division head/leader name if known
- Revenue per division (or % of total)
- Year-over-year revenue change per division
- Brief description of what each division does

**5. STRATEGIC PLAN & INITIATIVES**
- Current strategic plan name and period (if any)
- Key strategic pillars or priorities
- Major ongoing transformation projects or digital initiatives
- Recent acquisitions, partnerships, or joint ventures (last 2-3 years)
- Financial targets (revenue goals, margin targets, etc.)

**6. ESG & SUSTAINABILITY**
- ESG rating (from MSCI, Sustainalytics, or other providers)
- Carbon/emissions targets and progress
- Key sustainability initiatives
- Climate-related commitments

**7. REGULATORY & RISK**
- Key regulatory frameworks they operate under
- Major risks facing the company
- Compliance requirements specific to their industry and region

**8. COMPETITORS**
- Top 5-8 direct competitors with brief comparison

**9. BRAND**
- Primary brand colors (hex codes if findable, or describe)
- Brand positioning / tagline

Be thorough and specific. Include exact numbers wherever possible.`;

  console.log(`[Perplexity] Researching ${companyDesc}...`);

  const result = await callPerplexity(systemPrompt, query, 4096, 45000);
  if (!result || !result.content) {
    return null;
  }

  console.log(`[Perplexity] Research complete: ${result.content.length} chars, ${result.citations.length} citations`);

  return {
    content: result.content,
    citations: result.citations,
    sources: result.citations.length > 0
      ? result.citations.map((url: string) => `Perplexity Web Research: ${url}`)
      : ["Perplexity AI Web Research"],
  };
}

export async function researchFinancialsWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
  knownDivisions?: string[],
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const domainHint = websiteUrl ? ` (website: ${websiteUrl})` : "";
  const countryHint = country ? `, headquartered in ${country}` : "";
  const industryHint = industry ? `, ${industry} sector` : "";
  const divsHint = knownDivisions?.length ? `\nKnown business divisions: ${knownDivisions.join(", ")}` : "";

  const systemPrompt = `You are a financial analyst specializing in annual report analysis. Extract precise financial figures, investment plans, and transformation budgets from the most recent annual report and investor presentations. Only report verified data with specific numbers. If you cannot find a figure, say "not disclosed" — never guess.`;

  const query = `I need DETAILED FINANCIAL AND OPERATIONAL DATA from the latest annual report of ${companyName}${domainHint}${industryHint}${countryHint}.${divsHint}

**1. SEGMENT/DIVISION FINANCIALS (for each business segment)**
- Revenue with currency (current year AND prior year)
- Operating profit/loss per segment
- Combined ratio or operating margin per segment (if applicable)
- Number of employees per segment (if disclosed)
- Key operational KPIs per segment (e.g. policies in force, claims ratio, AUM, occupancy rate)

**2. GROUP P&L HIGHLIGHTS**
- Total revenue, gross written premiums, or equivalent top-line metric
- Operating profit / EBIT
- Net income / profit after tax
- Total assets
- Shareholders' equity / net asset value
- Return on equity (ROE)
- Solvency ratio (for insurers) or capital adequacy ratio (for banks)

**3. INVESTMENT & CAPEX**
- Total capital expenditure (capex) for the year
- IT spend or technology investment budget (if disclosed)
- Major investment projects mentioned (with amounts if available)
- Digital transformation budget or technology roadmap spending
- R&D expenditure

**4. TRANSFORMATION INITIATIVES FROM THE REPORT**
- Specific transformation or modernization projects mentioned by name
- Budget allocated to each (if stated)
- Timeline or milestones mentioned
- Technology platforms being adopted (cloud, AI, automation, etc.)
- Organizational changes or restructuring programs

**5. WORKFORCE & OPERATIONS**
- Total employees (group level)
- Employee breakdown by division/geography
- Training investment
- Outsourcing or consulting spend (if mentioned)
- Key operational efficiency metrics

**6. OUTLOOK & TARGETS**
- Forward-looking financial targets for next 1-3 years
- Growth targets per segment
- Cost reduction or efficiency targets
- Strategic plan period and name

Provide EXACT FIGURES with currency and year. Reference the annual report sections where you found each data point.`;

  console.log(`[Perplexity] Researching financials for ${companyName}...`);
  const result = await callPerplexity(systemPrompt, query, 4096, 45000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Financial research complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return {
    content: result.content,
    citations: result.citations,
    sources: result.citations.length > 0
      ? result.citations.map((url: string) => `Perplexity Financial Research: ${url}`)
      : ["Perplexity Financial Research"],
  };
}

export async function researchProjectsWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
  knownDivisions?: string[],
  revenue?: string,
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const domainHint = websiteUrl ? ` (website: ${websiteUrl})` : "";
  const countryHint = country ? `, headquartered in ${country}` : "";
  const industryHint = industry ? `, ${industry} sector` : "";
  const divsHint = knownDivisions?.length ? `\nBusiness divisions: ${knownDivisions.join(", ")}` : "";
  const revHint = revenue ? `\nAnnual revenue: ${revenue}` : "";

  const systemPrompt = `You are a corporate strategy researcher. Find REAL, publicly announced projects, programs, and initiatives that this company is currently undertaking or has recently announced. Search press releases, investor presentations, annual reports, news articles, and corporate blogs. Only report projects you can verify from public sources.`;

  const query = `Find ALL current and recently announced TRANSFORMATION PROJECTS, TECHNOLOGY INITIATIVES, and STRATEGIC PROGRAMS for ${companyName}${domainHint}${industryHint}${countryHint}.${divsHint}${revHint}

Search for:

**1. DIGITAL TRANSFORMATION & IT PROJECTS**
- Cloud migration or modernization programs
- Core system replacements (ERP, CRM, policy admin, claims systems)
- Data analytics / AI / machine learning initiatives
- Cybersecurity enhancement programs
- Mobile app or customer portal projects

**2. STRATEGIC BUSINESS PROGRAMS**
- M&A integration projects (recent mergers or acquisitions)
- New market entry or expansion programs
- Product line launches or redesigns
- Partnership or distribution channel programs
- Cost optimization or restructuring initiatives

**3. REGULATORY & COMPLIANCE PROJECTS**
- Regulatory compliance programs (Solvency II, DORA, ESG reporting, CSRD, Basel III, etc.)
- Risk management system upgrades
- Reporting automation initiatives

**4. CUSTOMER & OPERATIONAL INITIATIVES**
- Customer experience transformation programs
- Process automation (RPA, workflow) projects
- Supply chain or distribution modernization
- Employee experience / HR transformation

**5. SUSTAINABILITY & ESG PROGRAMS**
- Carbon reduction or net-zero programs
- Sustainable investment initiatives
- ESG reporting and measurement projects

For EACH project found, provide:
- The exact project name (as announced publicly)
- Brief description (what it does)
- Budget or investment amount (if disclosed)
- Timeline (start/end dates or period)
- Which business division it relates to
- Source (press release, annual report, news article)
- Current status (announced, in progress, completed)

Also include any technology vendor partnerships mentioned (e.g., "partnered with Salesforce for CRM", "selected AWS for cloud migration").

List as many real projects as you can find. Be specific — use actual project names, not generic descriptions.`;

  console.log(`[Perplexity] Researching projects/initiatives for ${companyName}...`);
  const result = await callPerplexity(systemPrompt, query, 4096, 45000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Projects research complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return {
    content: result.content,
    citations: result.citations,
    sources: result.citations.length > 0
      ? result.citations.map((url: string) => `Perplexity Projects Research: ${url}`)
      : ["Perplexity Projects Research"],
  };
}

export async function researchGovernanceOcmWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string,
): Promise<PerplexityResearchResult | null> {
  if (!process.env.PERPLEXITY_API_KEY) return null;

  const domainHint = websiteUrl ? ` (website: ${websiteUrl})` : "";
  const industryHint = industry ? `, ${industry} sector` : "";
  const countryHint = country ? `, headquartered in ${country}` : "";
  const cutoffDate = new Date();
  cutoffDate.setMonth(cutoffDate.getMonth() - 18);
  const dateLimit = cutoffDate.toISOString().split("T")[0];

  const systemPrompt = `You are a corporate governance and organizational change analyst. Find REAL governance frameworks, compliance programs, strategic OKRs, and change management initiatives. Only report information from the last 18 months (after ${dateLimit}). Only report verifiable data from public sources.`;

  const query = `Find GOVERNANCE, COMPLIANCE, OKR/STRATEGY EXECUTION, and ORGANIZATIONAL CHANGE MANAGEMENT data for ${companyName}${domainHint}${industryHint}${countryHint}.

Only include information published or relevant after ${dateLimit}.

**1. GOVERNANCE & COMPLIANCE**
- Board structure and governance framework (board size, committees, independence ratio)
- Regulatory compliance programs and certifications (ISO, SOX, DORA, Solvency II, GDPR, etc.)
- Internal audit findings or governance ratings from external agencies
- Compliance incidents, fines, or regulatory actions (last 18 months)
- Risk management framework (ERM, three lines of defense, etc.)
- Data privacy and cybersecurity governance programs

**2. STRATEGIC OBJECTIVES & OKRs**
- Published strategic objectives or goals for current/recent fiscal year
- Key performance targets announced to investors (revenue growth, cost reduction, market share)
- Strategic plan milestones and progress updates
- Any published OKR or balanced scorecard frameworks
- Innovation or R&D goals and investment commitments
- Customer satisfaction or NPS targets

**3. ORGANIZATIONAL CHANGE MANAGEMENT**
- Major organizational restructuring programs (mergers, integrations, reorganizations)
- Digital transformation adoption metrics or progress reports
- Employee engagement scores, surveys, or culture initiatives
- Training and upskilling programs (with scale: number of employees, budget)
- Change communication campaigns or stakeholder engagement programs
- Leadership development or succession planning initiatives
- Workforce transformation (remote work, automation impact, reskilling)

**4. AUDIT & ACCOUNTABILITY**
- External auditor and audit opinion (unqualified/qualified)
- Material weaknesses or significant deficiencies reported
- Shareholder activism or proxy contest activity
- ESG audit or third-party assurance providers
- Whistleblower or ethics hotline statistics (if disclosed)

For each item found, include the source (annual report page, press release, regulatory filing) and date.`;

  console.log(`[Perplexity] Researching governance/OCM for ${companyName}...`);
  const result = await callPerplexity(systemPrompt, query, 4096, 45000);
  if (!result?.content) return null;

  console.log(`[Perplexity] Governance/OCM research complete: ${result.content.length} chars, ${result.citations.length} citations`);
  return {
    content: result.content,
    citations: result.citations,
    sources: result.citations.length > 0
      ? result.citations.map((url: string) => `Perplexity Governance Research: ${url}`)
      : ["Perplexity Governance Research"],
  };
}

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

  const domainHint = websiteUrl ? ` (website: ${websiteUrl})` : "";
  const countryHint = country ? `, headquartered in ${country}` : "";
  const industryHint = industry ? `, ${industry} sector` : "";

  const systemPrompt = `You are a corporate research analyst. Find SPECIFIC, VERIFIED data for the questions asked. Only report what you can confirm from public sources — annual reports, investor presentations, press releases, corporate websites. If you cannot find a specific data point, say "not found" — never guess.`;

  let queryParts: string[] = [];

  if (divsNeedingRevenue.length > 0) {
    queryParts.push(`**DIVISION REVENUE DATA NEEDED:**
Find the revenue/premium figures for each of these specific business divisions/segments of ${companyName}${domainHint}${industryHint}${countryHint}:
${divsNeedingRevenue.map((d, i) => `${i + 1}. "${d.name}" — what is the annual revenue/premium income for this division?`).join("\n")}

Look in the latest annual report, investor presentations, earnings releases, and analyst reports. Each division may be called by a different name in the reports (e.g. "Life Insurance" may be reported as "Vida" or "Life & Savings"). Map them accordingly.
For each division, provide: Division Name → Revenue figure (with currency), Year, Source document.`);
  }

  if (divsNeedingHeads.length > 0) {
    queryParts.push(`**DIVISION LEADERSHIP NEEDED:**
Who leads each of these divisions at ${companyName}?
${divsNeedingHeads.map((d, i) => `${i + 1}. "${d.name}" — who is the head/VP/director/general manager of this division?`).join("\n")}

Search for: Chief Underwriting Officer, VP of [division], General Manager of [division], Division Director, Head of [division]. Check LinkedIn, press releases, and corporate governance pages.
For each: Division Name → Leader full name, Title, Source.`);
  }

  if (needsCfo) {
    queryParts.push(`**CFO IDENTIFICATION NEEDED:**
Who is the current Chief Financial Officer (CFO) of ${companyName}? Provide the full name, appointment date if known, and source.`);
  }

  const query = queryParts.join("\n\n");

  console.log(`[Perplexity Enrichment] Sending targeted enrichment query (${query.length} chars)...`);
  const result = await callPerplexity(systemPrompt, query, 4096, 45000);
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
