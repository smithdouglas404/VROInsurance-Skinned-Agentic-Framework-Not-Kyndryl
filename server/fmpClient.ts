const FMP_BASE = "https://financialmodelingprep.com/api";
const FMP_TIMEOUT_MS = 10000;

function getApiKey(): string | null {
  return process.env.FMP_API_KEY || null;
}

async function fmpFetch(path: string): Promise<any | null> {
  const apiKey = getApiKey();
  if (!apiKey) return null;

  const url = `${FMP_BASE}${path}${path.includes("?") ? "&" : "?"}apikey=${apiKey}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FMP_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "Accept": "application/json" },
    });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        console.warn(`[FMP] Authentication error (${res.status}) — check FMP_API_KEY`);
      } else if (res.status === 429) {
        console.warn("[FMP] Rate limit exceeded (429) — daily quota may be exhausted");
      } else {
        console.warn(`[FMP] Request failed with status ${res.status}`);
      }
      return null;
    }
    return await res.json();
  } catch (err: any) {
    if (err?.name === "AbortError") {
      console.warn("[FMP] Request timed out");
    }
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export interface FmpProfile {
  symbol: string;
  companyName: string;
  currency: string;
  description: string;
  ceo: string;
  sector: string;
  industry: string;
  country: string;
  city: string;
  state: string;
  website: string;
  image: string;
  fullTimeEmployees: string;
  mktCap: number;
}

export interface FmpExecutive {
  name: string;
  title: string;
  pay: number | null;
  currencyPay: string;
  gender: string;
  yearBorn: number | null;
  titleSince: number | null;
}

export interface FmpEsgScore {
  symbol: string;
  cik: string;
  date: string;
  environmentalScore: number;
  socialScore: number;
  governanceScore: number;
  ESGScore: number;
  ESGRiskRating: string;
}

export interface FmpCompanyData {
  profile: FmpProfile | null;
  executives: FmpExecutive[];
  esg: FmpEsgScore | null;
  sources: string[];
}

export async function fetchFmpProfile(ticker: string): Promise<FmpProfile | null> {
  const data = await fmpFetch(`/v3/profile/${encodeURIComponent(ticker)}`);
  if (!Array.isArray(data) || data.length === 0) return null;
  return data[0] as FmpProfile;
}

export async function fetchFmpExecutives(ticker: string): Promise<FmpExecutive[]> {
  const data = await fmpFetch(`/v3/key-executives/${encodeURIComponent(ticker)}`);
  if (!Array.isArray(data)) return [];
  return data as FmpExecutive[];
}

export async function fetchFmpEsg(ticker: string): Promise<FmpEsgScore | null> {
  const data = await fmpFetch(`/v4/esg-environmental-social-governance-data-ratings?symbol=${encodeURIComponent(ticker)}`);
  if (!Array.isArray(data) || data.length === 0) return null;
  return data[0] as FmpEsgScore;
}

export async function searchFmpTicker(companyName: string): Promise<string | null> {
  const data = await fmpFetch(`/v3/search?query=${encodeURIComponent(companyName)}&limit=5`);
  if (!Array.isArray(data) || data.length === 0) return null;
  const match = data.find((d: any) =>
    d.name?.toLowerCase().includes(companyName.toLowerCase().split(" ")[0])
  );
  return match?.symbol || data[0]?.symbol || null;
}

export async function researchFromFmp(companyName: string, ticker?: string): Promise<FmpCompanyData | null> {
  if (!getApiKey()) {
    console.log("[FMP] No FMP_API_KEY configured — skipping FMP enrichment");
    return null;
  }

  let resolvedTicker = ticker || null;
  if (!resolvedTicker) {
    resolvedTicker = await searchFmpTicker(companyName);
  }
  if (!resolvedTicker) {
    console.log(`[FMP] Could not resolve ticker for "${companyName}"`);
    return null;
  }

  console.log(`[FMP] Fetching data for ticker: ${resolvedTicker}`);

  const [profile, executives, esg] = await Promise.all([
    fetchFmpProfile(resolvedTicker),
    fetchFmpExecutives(resolvedTicker),
    fetchFmpEsg(resolvedTicker),
  ]);

  const sources: string[] = [];
  if (profile) sources.push(`FMP Company Profile (${resolvedTicker})`);
  if (executives.length > 0) sources.push(`FMP Key Executives (${resolvedTicker}, ${executives.length} executives)`);
  if (esg) sources.push(`FMP ESG Risk Rating (${resolvedTicker}, Score: ${esg.ESGScore})`);

  if (sources.length === 0) {
    console.log(`[FMP] No data returned for ${resolvedTicker}`);
    return null;
  }

  console.log(`[FMP] Retrieved: ${sources.join(", ")}`);
  return { profile, executives, esg, sources };
}

export function buildFmpContext(data: FmpCompanyData): string {
  const sections: string[] = [];

  if (data.profile) {
    const p = data.profile;
    sections.push(`COMPANY PROFILE (Source: Financial Modeling Prep):
- Full Name: ${p.companyName}
- Ticker: ${p.symbol}
- CEO: ${p.ceo}
- Sector: ${p.sector} / Industry: ${p.industry}
- Headquarters: ${p.city}${p.state ? `, ${p.state}` : ""}, ${p.country}
- Employees: ${p.fullTimeEmployees}
- Market Cap: $${(p.mktCap / 1e9).toFixed(1)}B
- Currency: ${p.currency}
- Website: ${p.website}
- Description: ${p.description?.substring(0, 500) || "N/A"}`);
  }

  if (data.executives.length > 0) {
    const execLines = data.executives.slice(0, 15).map(e => {
      let line = `  - ${e.name}: ${e.title}`;
      if (e.pay) line += ` (Compensation: $${(e.pay / 1e6).toFixed(2)}M)`;
      if (e.gender) line += ` [${e.gender}]`;
      return line;
    });
    sections.push(`KEY EXECUTIVES (Source: Financial Modeling Prep, verified):\n${execLines.join("\n")}`);
  }

  if (data.esg) {
    const e = data.esg;
    sections.push(`ESG RISK RATING (Source: Financial Modeling Prep, verified):
- Overall ESG Score: ${e.ESGScore}
- Environmental Score: ${e.environmentalScore}
- Social Score: ${e.socialScore}
- Governance Score: ${e.governanceScore}
- ESG Risk Rating: ${e.ESGRiskRating}
- Rating Date: ${e.date}

IMPORTANT: Use these VERIFIED ESG scores in your sustainabilityData.esgRating field. 
Format as: "${e.ESGRiskRating} (Score: ${e.ESGScore}/100, E:${e.environmentalScore} S:${e.socialScore} G:${e.governanceScore})"
These are real third-party ESG assessments — do NOT override them with estimated values.`);
  }

  return sections.join("\n\n");
}
