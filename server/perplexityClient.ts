export interface PerplexityResearchResult {
  content: string;
  citations: string[];
  sources: string[];
}

const PERPLEXITY_API_URL = "https://api.perplexity.ai/chat/completions";
const MODEL = "sonar";

export async function researchWithPerplexity(
  companyName: string,
  websiteUrl?: string,
  industry?: string,
  country?: string
): Promise<PerplexityResearchResult | null> {
  const apiKey = process.env.PERPLEXITY_API_KEY;
  if (!apiKey) {
    console.log("[Perplexity] No PERPLEXITY_API_KEY configured — skipping");
    return null;
  }

  const domainHint = websiteUrl ? ` (website: ${websiteUrl})` : "";
  const industryHint = industry ? `, industry: ${industry}` : "";
  const countryHint = country ? `, country: ${country}` : "";

  const query = `Research the company "${companyName}"${domainHint}${industryHint}${countryHint}. Provide:
1. Company overview: founding year, headquarters, CEO/leadership team names and titles, employee count
2. Financial data: latest annual revenue, net income, total assets, market cap if public, stock ticker
3. Business divisions/segments with approximate revenue breakdown
4. Key products and services
5. Recent strategic initiatives, acquisitions, or partnerships (last 2 years)
6. ESG initiatives and sustainability commitments
7. Regulatory environment and compliance frameworks they follow
8. Main competitors
9. Key risks and challenges

Be as specific and factual as possible. Include exact numbers, names, and dates where available.`;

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
          {
            role: "system",
            content: "You are a corporate research analyst. Provide precise, factual information about companies with specific numbers, names, and dates. Do not speculate — only report what you can verify."
          },
          {
            role: "user",
            content: query
          }
        ],
        max_tokens: 4096,
        temperature: 0.1,
        return_images: false,
        return_related_questions: false,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.error(`[Perplexity] API error ${response.status}: ${errorText}`);
      return null;
    }

    const data = await response.json() as {
      citations?: string[];
      choices?: Array<{
        message?: { content?: string };
      }>;
    };

    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      console.log("[Perplexity] Empty response");
      return null;
    }

    const citations = data.citations || [];

    return {
      content,
      citations,
      sources: citations.length > 0
        ? citations.map((url: string) => `Perplexity Web Research: ${url}`)
        : ["Perplexity AI Web Research"],
    };
  } catch (err: any) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      console.error("[Perplexity] Request timed out after 30s");
    } else {
      console.error("[Perplexity] Research failed:", err.message || err);
    }
    return null;
  }
}

export function buildPerplexityContext(result: PerplexityResearchResult): string {
  let context = result.content;

  if (result.citations.length > 0) {
    context += "\n\nSources cited:\n";
    result.citations.forEach((url, i) => {
      context += `[${i + 1}] ${url}\n`;
    });
  }

  return context;
}
