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
