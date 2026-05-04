const FMP_BASE = "https://financialmodelingprep.com";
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
      const text = await res.text().catch(() => "");
      if (res.status === 401 || res.status === 403) {
        console.warn(`[FMP] Authentication error (${res.status}) — check FMP_API_KEY`);
      } else if (res.status === 429) {
        console.warn("[FMP] Rate limit exceeded (429) — daily quota may be exhausted");
      } else {
        console.warn(`[FMP] Request failed with status ${res.status}`);
      }
      if (text.includes("Restricted Endpoint") || text.includes("Premium") || text.includes("Legacy")) {
        console.warn(`[FMP] Endpoint not available on current plan: ${path.split("?")[0]}`);
      }
      return null;
    }
    const data = await res.json();
    if (typeof data === "string" && (data.includes("Restricted") || data.includes("Premium") || data.includes("Legacy"))) {
      console.warn(`[FMP] Endpoint restricted: ${data.substring(0, 100)}`);
      return null;
    }
    return data;
  } catch (err: any) {
    if (err?.name === "AbortError") {
      console.warn("[FMP] Request timed out");
    } else {
      console.warn(`[FMP] Network error: ${err?.message || err}`);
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
  marketCap?: number;
  price?: number;
  beta?: number;
  lastDividend?: number;
  exchange?: string;
  exchangeFullName?: string;
  isin?: string;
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

const KNOWN_TICKERS: Record<string, string> = {
  "default-group": "UNI.MI",
  "default-gruppo": "UNI.MI",
  "default-insurance": "UNI.MI",
  "default-subsidiary": "US.MI",
  "generali": "G.MI",
  "allianz": "ALV.DE",
  "axa": "CS.PA",
  "zurich": "ZURN.SW",
  "munich re": "MUV2.DE",
  "bnp paribas": "BNP.PA",
  "intesa sanpaolo": "ISP.MI",
  "unicredit": "UCG.MI",
  "enel": "ENEL.MI",
  "eni": "ENI.MI",
  "leonardo": "LDO.MI",
  "stellantis": "STLAM.MI",
  "ferrari": "RACE.MI",
  "siemens": "SIE.DE",
  "sap": "SAP.DE",
  "nestle": "NESN.SW",
  "roche": "ROG.SW",
  "novartis": "NOVN.SW",
  "lvmh": "MC.PA",
  "total": "TTE.PA",
  "totalenergies": "TTE.PA",
  "volkswagen": "VOW3.DE",
  "bmw": "BMW.DE",
  "daimler": "MBG.DE",
  "mercedes": "MBG.DE",
  "basf": "BAS.DE",
  "bayer": "BAYN.DE",
  "hsbc": "HSBA.L",
  "barclays": "BARC.L",
  "bp": "BP.L",
  "shell": "SHEL.L",
  "unilever": "ULVR.L",
  "astrazeneca": "AZN.L",
  "glaxosmithkline": "GSK.L",
  "gsk": "GSK.L",
  "willis towers watson": "WTW",
  "wtw": "WTW",
  "apple": "AAPL",
  "microsoft": "MSFT",
  "amazon": "AMZN",
  "alphabet": "GOOGL",
  "google": "GOOGL",
  "goog": "GOOGL",
  "googl": "GOOGL",
  "meta": "META",
  "meta platforms": "META",
  "facebook": "META",
  "tesla": "TSLA",
  "nvidia": "NVDA",
  "jpmorgan": "JPM",
  "jpmorgan chase": "JPM",
  "jp morgan": "JPM",
  "johnson & johnson": "JNJ",
  "visa": "V",
  "mastercard": "MA",
  "walmart": "WMT",
  "procter & gamble": "PG",
  "unitedhealth": "UNH",
  "home depot": "HD",
  "bank of america": "BAC",
  "pfizer": "PFE",
  "coca-cola": "KO",
  "coca cola": "KO",
  "pepsico": "PEP",
  "disney": "DIS",
  "walt disney": "DIS",
  "netflix": "NFLX",
  "intel": "INTC",
  "cisco": "CSCO",
  "adobe": "ADBE",
  "salesforce": "CRM",
  "oracle": "ORCL",
  "ibm": "IBM",
  "goldman sachs": "GS",
  "morgan stanley": "MS",
  "citigroup": "C",
  "wells fargo": "WFC",
  "american express": "AXP",
  "berkshire hathaway": "BRK-B",
  "aon": "AON",
  "marsh mclennan": "MMC",
  "marsh & mclennan": "MMC",
  "cigna": "CI",
  "aetna": "CVS",
  "metlife": "MET",
  "prudential financial": "PRU",
  "travelers": "TRV",
  "chubb": "CB",
  "aflac": "AFL",
  "progressive": "PGR",
  "allstate": "ALL",
  "hartford": "HIG",
  "swiss re": "SREN.SW",
  "hannover re": "HNR1.DE",
  "scor": "SCR.PA",
  "mapfre": "MAP.MC",
  "aegon": "AGN.AS",
  "aviva": "AV.L",
  "prudential plc": "PRU.L",
  "legal & general": "LGEN.L",
  "zurich insurance": "ZURN.SW",
  "tokio marine": "8766.T",
  "manulife": "MFC",
  "sun life": "SLF",
  "intact financial": "IFC.TO",
  "ping an": "2318.HK",
  "aia group": "1299.HK",
};

function lookupKnownTicker(companyName: string): string | null {
  const normalized = companyName.toLowerCase()
    .replace(/\s+(inc\.?|corp\.?|corporation|company|co\.?|ltd\.?|limited|plc|s\.?p\.?a\.?|ag|se|n\.?v\.?|s\.?a\.?|group|holdings?|gruppo)$/i, "")
    .trim();
  return KNOWN_TICKERS[normalized] || KNOWN_TICKERS[companyName.toLowerCase().trim()] || null;
}

export async function fetchFmpProfile(ticker: string): Promise<FmpProfile | null> {
  let data = await fmpFetch(`/stable/profile?symbol=${encodeURIComponent(ticker)}`);
  if (!data) {
    data = await fmpFetch(`/api/v3/profile/${encodeURIComponent(ticker)}`);
  }
  if (!Array.isArray(data) || data.length === 0) return null;
  const p = data[0];
  if (!p.mktCap && p.marketCap) p.mktCap = p.marketCap;
  return p as FmpProfile;
}

export async function fetchFmpExecutives(ticker: string): Promise<FmpExecutive[]> {
  let data = await fmpFetch(`/stable/key-executives?symbol=${encodeURIComponent(ticker)}`);
  if (!data) {
    data = await fmpFetch(`/api/v3/key-executives/${encodeURIComponent(ticker)}`);
  }
  if (!Array.isArray(data)) return [];
  return data as FmpExecutive[];
}

export async function fetchFmpEsg(ticker: string): Promise<FmpEsgScore | null> {
  let data = await fmpFetch(`/stable/esg-ratings?symbol=${encodeURIComponent(ticker)}`);
  if (!data) {
    data = await fmpFetch(`/api/v4/esg-environmental-social-governance-data-ratings?symbol=${encodeURIComponent(ticker)}`);
  }
  if (!Array.isArray(data) || data.length === 0) return null;
  return data[0] as FmpEsgScore;
}

export interface FmpSearchResult {
  symbol: string;
  name: string;
  currency?: string;
  stockExchange?: string;
  exchangeShortName?: string;
}

export async function searchFmpCompanies(query: string): Promise<FmpSearchResult[]> {
  if (!getApiKey()) {
    console.log("[FMP] No FMP_API_KEY configured — skipping FMP search");
    return [];
  }
  console.log(`[FMP] Searching for "${query}"...`);
  let data = await fmpFetch(`/stable/search?query=${encodeURIComponent(query)}&limit=10`);
  if (!data || !Array.isArray(data) || data.length === 0) {
    data = await fmpFetch(`/api/v3/search?query=${encodeURIComponent(query)}&limit=10`);
  }
  if (!Array.isArray(data)) {
    console.log(`[FMP] Search returned no results for "${query}"`);
    return [];
  }
  const results = data.map((d: any) => ({
    symbol: d.symbol || "",
    name: d.name || "",
    currency: d.currency || undefined,
    stockExchange: d.stockExchange || undefined,
    exchangeShortName: d.exchangeShortName || undefined,
  })).filter((d: FmpSearchResult) => d.symbol && d.name);
  console.log(`[FMP] Found ${results.length} results for "${query}"`);
  return results;
}

export async function searchFmpTicker(companyName: string): Promise<string | null> {
  const known = lookupKnownTicker(companyName);
  if (known) {
    console.log(`[FMP] Resolved ticker from known list: ${companyName} → ${known}`);
    return known;
  }

  let data = await fmpFetch(`/stable/search?query=${encodeURIComponent(companyName)}&limit=5`);
  if (!data || !Array.isArray(data) || data.length === 0) {
    data = await fmpFetch(`/api/v3/search?query=${encodeURIComponent(companyName)}&limit=5`);
  }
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
    const cap = p.mktCap || p.marketCap || 0;
    const capStr = cap >= 1e9 ? `${(cap / 1e9).toFixed(1)}B` : cap >= 1e6 ? `${(cap / 1e6).toFixed(0)}M` : `${cap}`;
    sections.push(`COMPANY PROFILE (Source: Financial Modeling Prep):
- Full Name: ${p.companyName}
- Ticker: ${p.symbol}
- CEO: ${p.ceo}
- Sector: ${p.sector} / Industry: ${p.industry}
- Headquarters: ${p.city}${p.state ? `, ${p.state}` : ""}, ${p.country}
- Employees: ${p.fullTimeEmployees}
- Market Cap: ${p.currency || ""}${capStr}
- Currency: ${p.currency}
- Website: ${p.website}
- Exchange: ${p.exchangeFullName || p.exchange || "N/A"}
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
