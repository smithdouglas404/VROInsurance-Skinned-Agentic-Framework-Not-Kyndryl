import { getServerCurrencySymbol } from './storage';

function cs() { return getServerCurrencySymbol(); }
const DNB_BASE = "https://plus.dnb.com/v1";
const DNB_AUTH_URL = "https://plus.dnb.com/v2/token";
const DNB_TIMEOUT_MS = 15000;

let cachedToken: { token: string; expiresAt: number } | null = null;

function getCredentials(): { key: string; secret: string } | null {
  const key = process.env.DNB_API_KEY || null;
  const secret = process.env.DNB_API_SECRET || null;
  if (!key || !secret) return null;
  return { key, secret };
}

async function getAuthToken(): Promise<string | null> {
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60000) {
    return cachedToken.token;
  }

  const creds = getCredentials();
  if (!creds) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DNB_TIMEOUT_MS);

  try {
    const res = await fetch(DNB_AUTH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-dnb-user": creds.key,
        "x-dnb-pwd": creds.secret,
      },
      body: JSON.stringify({ grant_type: "client_credentials" }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      console.warn(`[DNB] Auth failed with status ${res.status}`);
      return null;
    }

    const data = await res.json();
    const token = data.access_token;
    const expiresIn = data.expiresIn || 86400;
    cachedToken = { token, expiresAt: Date.now() + expiresIn * 1000 };
    return token;
  } catch (err: any) {
    clearTimeout(timeout);
    if (err?.name === "AbortError") {
      console.warn("[DNB] Auth request timed out");
    }
    return null;
  }
}

async function dnbFetch(path: string): Promise<any | null> {
  const token = await getAuthToken();
  if (!token) return null;

  const url = `${DNB_BASE}${path}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DNB_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      headers: {
        "Authorization": `Bearer ${token}`,
        "Accept": "application/json",
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        console.warn(`[DNB] Authentication error (${res.status}) — token may have expired`);
        cachedToken = null;
      } else if (res.status === 404) {
        return null;
      } else {
        console.warn(`[DNB] Request failed with status ${res.status}`);
      }
      return null;
    }
    return await res.json();
  } catch (err: any) {
    clearTimeout(timeout);
    if (err?.name === "AbortError") {
      console.warn("[DNB] Request timed out");
    }
    return null;
  }
}

export interface DnbCompanyProfile {
  duns: string;
  companyName: string;
  tradeName?: string;
  country: string;
  city: string;
  state?: string;
  address?: string;
  industry: string;
  sic?: string;
  naics?: string;
  employees?: number;
  revenue?: number;
  revenueCurrency?: string;
  yearFounded?: number;
  publiclyTraded?: boolean;
  ticker?: string;
  stockExchange?: string;
}

export interface DnbFinancials {
  revenue?: number;
  revenueCurrency?: string;
  netIncome?: number;
  totalAssets?: number;
  netWorth?: number;
  annualSalesGrowth?: string;
  employeesTotal?: number;
  fiscalYear?: string;
}

export interface DnbRiskData {
  overallRisk?: string;
  financialStress?: string;
  commercialCredit?: string;
  supplierEvaluation?: string;
  delinquencyScore?: number;
  failureScore?: number;
  paydexScore?: number;
  viabilityRating?: string;
}

export interface DnbCompanyData {
  profile: DnbCompanyProfile | null;
  financials: DnbFinancials | null;
  risk: DnbRiskData | null;
  sources: string[];
}

async function searchDnbCompany(companyName: string): Promise<string | null> {
  const encoded = encodeURIComponent(companyName);
  const data = await dnbFetch(`/search/companyList?searchTerm=${encoded}&pageSize=5`);
  if (!data) return null;

  const results = data.searchCandidates || data.matchCandidates || [];
  if (results.length === 0) return null;

  const best = results[0];
  const duns = best.organization?.duns || best.duns || null;
  if (duns) {
    console.log(`[DNB] Found DUNS ${duns} for "${companyName}" — ${best.organization?.primaryName || best.companyName || "unknown"}`);
  }
  return duns;
}

function extractProfile(data: any): DnbCompanyProfile | null {
  const org = data.organization || data;
  if (!org) return null;

  const primaryAddress = org.primaryAddress || org.registeredAddress || {};
  const industryCodes = org.industryCodes || [];
  const sic = industryCodes.find((c: any) => c.typeDescription?.includes("SIC"));
  const naics = industryCodes.find((c: any) => c.typeDescription?.includes("NAICS"));

  const financials = org.latestFinancials || org.financials || {};
  const revenue = financials.yearlyRevenue?.[0]?.value || financials.annualRevenue?.value || null;

  const stockExchanges = org.stockExchanges || [];
  const listed = stockExchanges.length > 0;

  return {
    duns: org.duns || "",
    companyName: org.primaryName || org.companyName || "",
    tradeName: org.tradeStyleNames?.[0]?.name,
    country: primaryAddress.addressCountry?.name || primaryAddress.country || "",
    city: primaryAddress.addressLocality?.name || primaryAddress.city || "",
    state: primaryAddress.addressRegion?.name || primaryAddress.state,
    address: primaryAddress.streetAddress?.line1,
    industry: sic?.industryDescription || naics?.industryDescription || org.primaryIndustryCategory || "",
    sic: sic?.code,
    naics: naics?.code,
    employees: org.numberOfEmployees?.[0]?.value || org.employeesTotal,
    revenue: revenue,
    revenueCurrency: financials.yearlyRevenue?.[0]?.currency || financials.annualRevenue?.currency || "USD",
    yearFounded: org.startedDate ? parseInt(org.startedDate.substring(0, 4)) : undefined,
    publiclyTraded: listed,
    ticker: listed ? stockExchanges[0].tickerName : undefined,
    stockExchange: listed ? stockExchanges[0].exchangeName : undefined,
  };
}

function extractFinancials(data: any): DnbFinancials | null {
  const org = data.organization || data;
  const fin = org.latestFinancials || org.financials || {};

  if (!fin.yearlyRevenue && !fin.annualRevenue && !org.numberOfEmployees) return null;

  return {
    revenue: fin.yearlyRevenue?.[0]?.value || fin.annualRevenue?.value,
    revenueCurrency: fin.yearlyRevenue?.[0]?.currency || fin.annualRevenue?.currency || "USD",
    netIncome: fin.netIncome?.value,
    totalAssets: fin.totalAssets?.value,
    netWorth: fin.netWorth?.value,
    annualSalesGrowth: fin.annualSalesGrowth?.value?.toString(),
    employeesTotal: org.numberOfEmployees?.[0]?.value,
    fiscalYear: fin.financialStatementToDate || fin.yearlyRevenue?.[0]?.financialStatementToDate,
  };
}

function extractRisk(data: any): DnbRiskData | null {
  const assessment = data.organization?.dnbAssessment || data.dnbAssessment || {};
  if (!assessment.overallRisk && !assessment.financialStrengthInsight && !assessment.failureScore) return null;

  return {
    overallRisk: assessment.overallRisk?.description,
    financialStress: assessment.financialStrengthInsight?.classDescription,
    commercialCredit: assessment.commercialCreditInsight?.classDescription,
    supplierEvaluation: assessment.supplierEvaluationInsight?.classDescription,
    delinquencyScore: assessment.delinquencyScore?.classScore,
    failureScore: assessment.failureScore?.classScore,
    paydexScore: assessment.paydexScore?.value,
    viabilityRating: assessment.viabilityRating?.description,
  };
}

export async function researchFromDnb(companyName: string): Promise<DnbCompanyData | null> {
  if (!getCredentials()) {
    console.log("[DNB] No DNB_API_KEY / DNB_API_SECRET configured — skipping D&B enrichment");
    return null;
  }

  console.log(`[DNB] Searching for "${companyName}"...`);

  const duns = await searchDnbCompany(companyName);
  if (!duns) {
    console.log(`[DNB] Could not find DUNS number for "${companyName}"`);
    return null;
  }

  console.log(`[DNB] Fetching company profile for DUNS ${duns}...`);
  const profileData = await dnbFetch(`/data/duns/${duns}?productId=cmpelk&versionId=v1`);

  const sources: string[] = [];
  let profile: DnbCompanyProfile | null = null;
  let financials: DnbFinancials | null = null;
  let risk: DnbRiskData | null = null;

  if (profileData) {
    profile = extractProfile(profileData);
    financials = extractFinancials(profileData);
    risk = extractRisk(profileData);

    if (profile) sources.push(`D&B Direct+ Company Profile (DUNS: ${duns})`);
    if (financials) sources.push(`D&B Financial Data (DUNS: ${duns})`);
    if (risk) sources.push(`D&B Risk Assessment (DUNS: ${duns})`);
  }

  if (sources.length === 0) {
    console.log(`[DNB] No usable data returned for DUNS ${duns}`);
    return null;
  }

  console.log(`[DNB] Retrieved: ${sources.join(", ")}`);
  return { profile, financials, risk, sources };
}

export function buildDnbContext(data: DnbCompanyData): string {
  const sections: string[] = [];

  if (data.profile) {
    const p = data.profile;
    const lines = [
      `COMPANY PROFILE (Source: Dun & Bradstreet Direct+):`,
      `- Company Name: ${p.companyName}`,
      `- DUNS Number: ${p.duns}`,
    ];
    if (p.tradeName) lines.push(`- Trade Name: ${p.tradeName}`);
    lines.push(`- Headquarters: ${p.city}${p.state ? `, ${p.state}` : ""}, ${p.country}`);
    if (p.address) lines.push(`- Address: ${p.address}`);
    lines.push(`- Industry: ${p.industry}`);
    if (p.sic) lines.push(`- SIC Code: ${p.sic}`);
    if (p.naics) lines.push(`- NAICS Code: ${p.naics}`);
    if (p.employees) lines.push(`- Employees: ${p.employees.toLocaleString()}`);
    if (p.revenue) {
      const formatted = p.revenue >= 1e9 ? `${(p.revenue / 1e9).toFixed(1)}B` : p.revenue >= 1e6 ? `${(p.revenue / 1e6).toFixed(0)}M` : p.revenue.toLocaleString();
      lines.push(`- Revenue: ${p.revenueCurrency || "$"}${formatted}`);
    }
    if (p.yearFounded) lines.push(`- Founded: ${p.yearFounded}`);
    if (p.publiclyTraded) lines.push(`- Publicly Traded: ${p.ticker || "Yes"} (${p.stockExchange || "unknown exchange"})`);
    sections.push(lines.join("\n"));
  }

  if (data.financials) {
    const f = data.financials;
    const lines = [`FINANCIAL DATA (Source: D&B):`, ];
    if (f.revenue) {
      const sym = f.revenueCurrency === "EUR" ? `${cs()}` : f.revenueCurrency === "GBP" ? "£" : "$";
      const rev = f.revenue >= 1e9 ? `${(f.revenue / 1e9).toFixed(1)}B` : `${(f.revenue / 1e6).toFixed(0)}M`;
      lines.push(`- Revenue: ${sym}${rev}`);
    }
    if (f.netIncome != null) lines.push(`- Net Income: ${f.netIncome >= 1e6 ? `$${(f.netIncome / 1e6).toFixed(0)}M` : `$${f.netIncome.toLocaleString()}`}`);
    if (f.totalAssets != null) lines.push(`- Total Assets: ${f.totalAssets >= 1e9 ? `$${(f.totalAssets / 1e9).toFixed(1)}B` : `$${(f.totalAssets / 1e6).toFixed(0)}M`}`);
    if (f.netWorth != null) lines.push(`- Net Worth: ${f.netWorth >= 1e9 ? `$${(f.netWorth / 1e9).toFixed(1)}B` : `$${(f.netWorth / 1e6).toFixed(0)}M`}`);
    if (f.annualSalesGrowth) lines.push(`- Annual Sales Growth: ${f.annualSalesGrowth}%`);
    if (f.employeesTotal) lines.push(`- Total Employees: ${f.employeesTotal.toLocaleString()}`);
    if (f.fiscalYear) lines.push(`- Fiscal Year: ${f.fiscalYear}`);
    sections.push(lines.join("\n"));
  }

  if (data.risk) {
    const r = data.risk;
    const lines = [`RISK ASSESSMENT (Source: D&B):`, ];
    if (r.overallRisk) lines.push(`- Overall Risk: ${r.overallRisk}`);
    if (r.financialStress) lines.push(`- Financial Stress: ${r.financialStress}`);
    if (r.commercialCredit) lines.push(`- Commercial Credit: ${r.commercialCredit}`);
    if (r.supplierEvaluation) lines.push(`- Supplier Evaluation: ${r.supplierEvaluation}`);
    if (r.paydexScore != null) lines.push(`- PAYDEX Score: ${r.paydexScore}/100`);
    if (r.delinquencyScore != null) lines.push(`- Delinquency Score: ${r.delinquencyScore}`);
    if (r.failureScore != null) lines.push(`- Failure Score: ${r.failureScore}`);
    if (r.viabilityRating) lines.push(`- Viability Rating: ${r.viabilityRating}`);
    lines.push(`\nIMPORTANT: Use these VERIFIED D&B risk scores to inform division-level and enterprise risk assessments.`);
    sections.push(lines.join("\n"));
  }

  return sections.join("\n\n");
}
