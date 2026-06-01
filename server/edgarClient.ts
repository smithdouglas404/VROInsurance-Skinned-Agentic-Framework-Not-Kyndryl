const USER_AGENT = process.env.EDGAR_USER_AGENT || "EnterpriseDashboard/1.0 (enterprise-dashboard@example.com)";
const EDGAR_TIMEOUT_MS = 10000;
const ALLOWED_HOSTS = ["sec.gov", "www.sec.gov", "efts.sec.gov", "data.sec.gov"];

interface SecTickerEntry {
  cik_str: number;
  ticker: string;
  title: string;
}

let secTickerCache: Map<string, SecTickerEntry> | null = null;
let secTickerCacheTime = 0;
const SEC_TICKER_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

async function loadSecTickers(): Promise<Map<string, SecTickerEntry>> {
  if (secTickerCache && Date.now() - secTickerCacheTime < SEC_TICKER_CACHE_TTL_MS) {
    return secTickerCache;
  }
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), EDGAR_TIMEOUT_MS);
    const res = await fetch("https://www.sec.gov/files/company_tickers.json", {
      headers: { "User-Agent": USER_AGENT, "Accept": "application/json" },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) {
      console.warn(`[EDGAR] SEC tickers fetch failed: ${res.status}`);
      return secTickerCache || new Map();
    }
    const data = await res.json();
    const map = new Map<string, SecTickerEntry>();
    for (const key of Object.keys(data)) {
      const entry = data[key] as SecTickerEntry;
      if (entry.ticker) {
        map.set(entry.ticker.toUpperCase(), entry);
      }
    }
    secTickerCache = map;
    secTickerCacheTime = Date.now();
    console.log(`[EDGAR] Loaded SEC company tickers: ${map.size} entries`);
    return map;
  } catch (err: any) {
    console.warn(`[EDGAR] Failed to load SEC tickers:`, err?.message || err);
    return secTickerCache || new Map();
  }
}

export interface SecTickerMatch {
  ticker: string;
  companyName: string;
  cik: string;
}

export async function lookupSecTicker(query: string): Promise<SecTickerMatch[]> {
  const tickers = await loadSecTickers();
  if (tickers.size === 0) return [];
  const upper = query.toUpperCase().trim();
  const results: SecTickerMatch[] = [];
  const exact = tickers.get(upper);
  if (exact) {
    results.push({
      ticker: exact.ticker,
      companyName: exact.title,
      cik: String(exact.cik_str),
    });
  }
  if (upper.length >= 2) {
    const lowerQuery = query.toLowerCase().trim();
    let count = 0;
    for (const [, entry] of tickers) {
      if (count >= 10) break;
      const title = entry.title.toLowerCase();
      if (title.includes(lowerQuery) && !(exact && entry.ticker === exact.ticker)) {
        results.push({
          ticker: entry.ticker,
          companyName: entry.title,
          cik: String(entry.cik_str),
        });
        count++;
      }
    }
  }
  return results;
}

interface EdgarSearchHit {
  display_names: string[];
  ciks: string[];
  form: string;
  file_date: string;
  period_ending: string;
  adsh: string;
  file_description?: string;
}

interface EdgarFiling {
  companyName: string;
  cik: string;
  form: string;
  filedDate: string;
  periodEnding: string;
  adsh: string;
  accessionUrl: string;
  primaryDocument?: string;
}

interface EdgarFinancials {
  revenue?: { value: number; period: string; unit: string };
  revenuePrior?: { value: number; period: string; unit: string };
  netIncome?: { value: number; period: string; unit: string };
  netIncomePrior?: { value: number; period: string; unit: string };
  operatingIncome?: { value: number; period: string; unit: string };
  totalAssets?: { value: number; period: string; unit: string };
  equity?: { value: number; period: string; unit: string };
  cash?: { value: number; period: string; unit: string };
  longTermDebt?: { value: number; period: string; unit: string };
  eps?: { value: number; period: string; unit: string };
  sharesOutstanding?: { value: number; period: string };
  employees?: number;
}

export interface EdgarCompanyData {
  companyName: string;
  cik: string;
  ticker?: string;
  filings: EdgarFiling[];
  financials: EdgarFinancials;
  latestFilingUrl?: string;
  latestFilingText?: string;
  sources: string[];
}

const FINANCIAL_FACTS = [
  "Revenues",
  "RevenueFromContractWithCustomerExcludingAssessedTax",
  "SalesRevenueNet",
  "RevenueFromContractWithCustomerIncludingAssessedTax",
  "NetIncomeLoss",
  "OperatingIncomeLoss",
  "Assets",
  "StockholdersEquity",
  "CashAndCashEquivalentsAtCarryingValue",
  "LongTermDebt",
  "EarningsPerShareBasic",
  "CommonStockSharesOutstanding",
  "GrossProfit",
  "CostOfRevenue",
  "OperatingExpenses",
  "PremiumsEarnedNet",
  "PremiumsWrittenNet",
  "BenefitsLossesAndExpenses",
  "InvestmentIncomeNet",
];

function isAllowedUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return ALLOWED_HOSTS.some(h => parsed.hostname === h || parsed.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

async function fetchWithRetry(url: string, retries = 2): Promise<Response> {
  if (!isAllowedUrl(url)) {
    throw new Error(`EDGAR fetch blocked: URL host not in allowlist: ${url}`);
  }
  for (let i = 0; i <= retries; i++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), EDGAR_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, "Accept": "application/json" },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (res.status === 429) {
        await new Promise(r => setTimeout(r, 1000 * (i + 1)));
        continue;
      }
      return res;
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (err?.name === "AbortError") {
        console.warn(`[EDGAR] Request timed out after ${EDGAR_TIMEOUT_MS}ms: ${url}`);
      }
      if (i === retries) throw err;
      await new Promise(r => setTimeout(r, 500));
    }
  }
  throw new Error("Max retries exceeded");
}

// Corporate-suffix / noise words stripped when comparing a free-form company
// name against SEC's official registrant titles. Lets "Chubb Limited" resolve to
// "CHUBB LTD", "Allianz SE" to "ALLIANZ", etc.
const CORP_SUFFIX_RE = /\b(the|inc|incorporated|corp|corporation|co|company|ltd|limited|plc|group|holding|holdings|sa|ag|nv|se|spa|ab|oyj|asa|llc|lp|trust|companies)\b/gi;

function coreCompanyName(s: string): string {
  return s
    .toUpperCase()
    .replace(/[.,&/]/g, " ")
    .replace(CORP_SUFFIX_RE, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Resolve a free-form company name (or ticker) to a SEC ticker-registry entry,
 * tolerating differing corporate suffixes (e.g. "Chubb Limited" → "Chubb Ltd").
 * Returns null when no confident match is found.
 */
async function resolveSecMatch(companyName: string): Promise<SecTickerMatch | null> {
  const core = coreCompanyName(companyName);
  if (!core) return null;
  const matches = await lookupSecTicker(core);
  if (matches.length === 0) return null;
  const exactCore = matches.find((m) => coreCompanyName(m.companyName) === core);
  if (exactCore) return exactCore;
  // No exact core-name match: only trust a fuzzy hit when it is unambiguous (a
  // single candidate). With multiple fuzzy hits, return null so the caller falls
  // back to authoritative full-text search instead of guessing the wrong filer.
  if (matches.length === 1) return matches[0];
  return null;
}

/**
 * Fetch a registrant's OWN annual filings (10-K / 20-F) from SEC's authoritative
 * submissions API by CIK. Unlike full-text search, this never returns another
 * company's filing that merely mentions the name, and it exposes the exact
 * primaryDocument so the filing text can be fetched directly.
 */
async function fetchFilingsByCik(cik: string, companyTitle: string): Promise<EdgarFiling[]> {
  const bareCik = String(cik).replace(/^0+/, "");
  const paddedCik = bareCik.padStart(10, "0");
  const url = `https://data.sec.gov/submissions/CIK${paddedCik}.json`;
  try {
    const res = await fetchWithRetry(url);
    if (!res.ok) return [];
    const data = await res.json();
    const recent = data?.filings?.recent;
    if (!recent || !Array.isArray(recent.form)) return [];

    const out: EdgarFiling[] = [];
    for (let i = 0; i < recent.form.length; i++) {
      const form = recent.form[i];
      if (form !== "10-K" && form !== "20-F") continue;
      const adsh = recent.accessionNumber?.[i];
      if (!adsh) continue;
      const accessionNoDash = adsh.replace(/-/g, "");
      out.push({
        companyName: (data.name || companyTitle || "").replace(/\s+\(.*?\)/g, "").trim(),
        cik: bareCik,
        form,
        filedDate: recent.filingDate?.[i] || "",
        periodEnding: recent.reportDate?.[i] || "",
        adsh,
        accessionUrl: `https://www.sec.gov/Archives/edgar/data/${bareCik}/${accessionNoDash}/${adsh}-index.htm`,
        primaryDocument: recent.primaryDocument?.[i] || undefined,
      });
    }
    out.sort((a, b) => b.filedDate.localeCompare(a.filedDate));
    return out.slice(0, 10);
  } catch (err) {
    console.error("[EDGAR] Submissions fetch failed:", err);
    return [];
  }
}

async function runEdgarFullTextSearch(searchTerm: string, formQuery: string, fallbackName: string): Promise<EdgarFiling[]> {
  const encoded = encodeURIComponent(searchTerm);
  const url = `https://efts.sec.gov/LATEST/search-index?q=${encoded}&forms=${formQuery}&dateRange=custom&startdt=2023-01-01&enddt=2026-12-31`;

  try {
    const res = await fetchWithRetry(url);
    if (!res.ok) return [];

    const data = await res.json();
    const hits: EdgarSearchHit[] = (data.hits?.hits || []).map((h: any) => h._source);

    const seen = new Set<string>();
    const filings: EdgarFiling[] = [];

    for (const hit of hits) {
      const adsh = hit.adsh;
      if (!adsh || seen.has(adsh)) continue;
      seen.add(adsh);

      const cik = hit.ciks?.[0]?.replace(/^0+/, "") || "";
      const accessionNoDash = adsh.replace(/-/g, "");

      filings.push({
        companyName: hit.display_names?.[0]?.replace(/\s+\(.*?\)/g, "").trim() || fallbackName,
        cik,
        form: hit.form,
        filedDate: hit.file_date,
        periodEnding: hit.period_ending,
        adsh,
        accessionUrl: `https://www.sec.gov/Archives/edgar/data/${cik}/${accessionNoDash}/${adsh}-index.htm`,
      });
    }

    filings.sort((a, b) => b.filedDate.localeCompare(a.filedDate));
    return filings.slice(0, 10);
  } catch (err) {
    console.error("[EDGAR] Search failed:", err);
    return [];
  }
}

export async function searchEdgarCompany(companyName: string): Promise<EdgarFiling[]> {
  // NOTE: SEC's full-text search (efts.sec.gov) silently returns ZERO results
  // when the `forms` filter contains amendment forms with a slash (e.g. "10-K/A").
  // Keep this to the primary annual-report forms only — adding "10-K/A"/"20-F/A"
  // breaks every query and was the reason no EDGAR filings (and therefore no
  // 10-K grounding) were ever found for researched companies.
  const forms = ["10-K", "20-F"];
  const formQuery = forms.join(",");

  // PRIMARY: resolve the registrant via SEC's ticker registry and pull its OWN
  // filings from the authoritative submissions API. Full-text search matches any
  // document that merely mentions the company name, which returns the wrong
  // registrant's 10-K/financials (e.g. a small filer that cites "Chubb Limited").
  const match = await resolveSecMatch(companyName);
  if (match) {
    const byCik = await fetchFilingsByCik(match.cik, match.companyName);
    if (byCik.length > 0) {
      console.log(`[EDGAR] Resolved "${companyName}" → ${match.companyName} (CIK ${match.cik}) via SEC ticker registry; ${byCik.length} annual filings`);
      return byCik;
    }
  }

  // FALLBACK: full-text search for companies absent from the ticker registry
  // (e.g. some foreign private issuers). Use an exact-phrase query so the hits are
  // at least anchored on the name.
  const isShortQuery = companyName.trim().length <= 5 && !/\s/.test(companyName.trim());
  let searchTerm: string;
  if (isShortQuery) {
    searchTerm = companyName.trim();
    console.log(`[EDGAR] Short query "${companyName}" → unquoted full-text search (no ticker-registry match)`);
  } else {
    searchTerm = `"${companyName}"`;
  }

  return runEdgarFullTextSearch(searchTerm, formQuery, companyName);
}

export async function fetchCompanyFacts(cik: string): Promise<EdgarFinancials> {
  const paddedCik = cik.padStart(10, "0");
  const url = `https://data.sec.gov/api/xbrl/companyfacts/CIK${paddedCik}.json`;

  try {
    const res = await fetchWithRetry(url);
    if (!res.ok) return {};

    const data = await res.json();
    const usgaap = data.facts?.["us-gaap"] || {};
    const ifrs = data.facts?.["ifrs-full"] || {};
    const dei = data.facts?.["dei"] || {};
    const facts = { ...ifrs, ...usgaap };

    const financials: EdgarFinancials = {};

    const getLatest10K = (factName: string, preferredUnit = "USD"): { value: number; period: string; unit: string } | undefined => {
      const fact = facts[factName];
      if (!fact) return undefined;

      const unitKeys = Object.keys(fact.units || {});
      const unitKey = unitKeys.find(u => u.includes(preferredUnit)) || unitKeys.find(u => u.includes("USD")) || unitKeys[0];
      if (!unitKey) return undefined;

      const vals = (fact.units[unitKey] || [])
        .filter((v: any) => v.form === "10-K" || v.form === "20-F")
        .sort((a: any, b: any) => b.end.localeCompare(a.end));

      if (vals.length === 0) return undefined;
      return { value: vals[0].val, period: vals[0].end, unit: unitKey };
    };

    const getPrior10K = (factName: string, preferredUnit = "USD"): { value: number; period: string; unit: string } | undefined => {
      const fact = facts[factName];
      if (!fact) return undefined;

      const unitKeys = Object.keys(fact.units || {});
      const unitKey = unitKeys.find(u => u.includes(preferredUnit)) || unitKeys.find(u => u.includes("USD")) || unitKeys[0];
      if (!unitKey) return undefined;

      const vals = (fact.units[unitKey] || [])
        .filter((v: any) => v.form === "10-K" || v.form === "20-F")
        .sort((a: any, b: any) => b.end.localeCompare(a.end));

      const periods = [...new Set(vals.map((v: any) => v.end))];
      if (periods.length < 2) return undefined;
      const priorPeriod = periods[1];
      const priorVal = vals.find((v: any) => v.end === priorPeriod);
      if (!priorVal) return undefined;
      return { value: priorVal.val, period: priorVal.end, unit: unitKey };
    };

    const revenueNames = [
      "Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax",
      "SalesRevenueNet", "RevenueFromContractWithCustomerIncludingAssessedTax",
      "PremiumsEarnedNet", "Revenue",
    ];
    for (const name of revenueNames) {
      const val = getLatest10K(name);
      if (val) { financials.revenue = val; break; }
    }
    for (const name of revenueNames) {
      const val = getPrior10K(name);
      if (val) { financials.revenuePrior = val; break; }
    }

    financials.netIncome = getLatest10K("NetIncomeLoss");
    financials.netIncomePrior = getPrior10K("NetIncomeLoss");
    financials.operatingIncome = getLatest10K("OperatingIncomeLoss");
    financials.totalAssets = getLatest10K("Assets");
    financials.equity = getLatest10K("StockholdersEquity");
    financials.cash = getLatest10K("CashAndCashEquivalentsAtCarryingValue");
    financials.longTermDebt = getLatest10K("LongTermDebt");
    financials.eps = getLatest10K("EarningsPerShareBasic");

    const shares = getLatest10K("CommonStockSharesOutstanding");
    if (shares) financials.sharesOutstanding = { value: shares.value, period: shares.period };

    const empFact = dei["EntityNumberOfEmployees"];
    if (empFact) {
      const unitKey = Object.keys(empFact.units || {})[0];
      if (unitKey) {
        const vals = empFact.units[unitKey].sort((a: any, b: any) => b.end.localeCompare(a.end));
        if (vals.length > 0) financials.employees = vals[0].val;
      }
    }

    return financials;
  } catch (err) {
    console.error("[EDGAR] Facts fetch failed:", err);
    return {};
  }
}

export async function fetchFilingDocument(filing: EdgarFiling): Promise<string | null> {
  try {
    const accessionNoDash = filing.adsh.replace(/-/g, "");
    let docUrl: string | null = null;

    // Prefer the exact primary document from the submissions API — avoids the
    // fragile index-page scrape (which can match the wrong .htm or an exhibit).
    if (filing.primaryDocument) {
      docUrl = `https://www.sec.gov/Archives/edgar/data/${filing.cik}/${accessionNoDash}/${filing.primaryDocument}`;
    } else {
      const indexUrl = `https://www.sec.gov/Archives/edgar/data/${filing.cik}/${accessionNoDash}/${filing.adsh}-index.htm`;
      const indexRes = await fetchWithRetry(indexUrl);
      if (!indexRes.ok) return null;
      const indexHtml = await indexRes.text();
      const htmMatch = indexHtml.match(/href="([^"]+\.htm)"/i);
      if (!htmMatch) return null;
      const docFilename = htmMatch[1];
      docUrl = docFilename.startsWith("http")
        ? docFilename
        : `https://www.sec.gov/Archives/edgar/data/${filing.cik}/${accessionNoDash}/${docFilename}`;
    }

    const docRes = await fetchWithRetry(docUrl);
    if (!docRes.ok) return null;

    let text = await docRes.text();

    text = text.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "");
    text = text.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "");
    text = text.replace(/<[^>]+>/g, " ");
    text = text.replace(/&nbsp;/gi, " ");
    text = text.replace(/&amp;/gi, "&");
    text = text.replace(/&lt;/gi, "<");
    text = text.replace(/&gt;/gi, ">");
    text = text.replace(/&#\d+;/g, "");
    text = text.replace(/\s+/g, " ").trim();

    // Keep the FULL filing (capped generously) so the grounding parser can scan
    // the ENTIRE annual report — executives, KPIs, segments, governance, and
    // risk sections all sit deep in a 10-K, well past the old 200K front slice.
    return text.substring(0, 400000);
  } catch (err) {
    console.error("[EDGAR] Document fetch failed:", err);
    return null;
  }
}

function formatLargeNumber(value: number, unit: string): string {
  const currencyUnit = unit.split("/")[0] || "USD";
  const symbols: Record<string, string> = { USD: "$", EUR: "\u20AC", GBP: "\u00A3", JPY: "\u00A5", CHF: "CHF", CAD: "CA$", AUD: "A$" };
  const sym = symbols[currencyUnit] || currencyUnit + " ";

  const abs = Math.abs(value);
  if (abs >= 1e12) return `${sym}${(value / 1e12).toFixed(1)}T`;
  if (abs >= 1e9) return `${sym}${(value / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${sym}${(value / 1e6).toFixed(0)}M`;
  if (abs >= 1e3) return `${sym}${(value / 1e3).toFixed(0)}K`;
  return `${sym}${value}`;
}

export async function researchFromEdgar(companyName: string): Promise<EdgarCompanyData | null> {
  console.log(`[EDGAR] Searching for "${companyName}"...`);

  const filings = await searchEdgarCompany(companyName);
  if (filings.length === 0) {
    console.log(`[EDGAR] No filings found for "${companyName}"`);
    return null;
  }

  const latestFiling = filings[0];
  console.log(`[EDGAR] Found ${filings.length} filings. Latest: ${latestFiling.form} filed ${latestFiling.filedDate} (CIK: ${latestFiling.cik})`);

  const financials = await fetchCompanyFacts(latestFiling.cik);
  console.log(`[EDGAR] Extracted financial facts: revenue=${financials.revenue ? formatLargeNumber(financials.revenue.value, financials.revenue.unit) : 'N/A'}, net income=${financials.netIncome ? formatLargeNumber(financials.netIncome.value, financials.netIncome.unit) : 'N/A'}`);

  let latestFilingText: string | null = null;
  try {
    latestFilingText = await fetchFilingDocument(latestFiling);
    if (latestFilingText) {
      console.log(`[EDGAR] Retrieved filing document: ${latestFilingText.length} characters`);
    }
  } catch (err) {
    console.log(`[EDGAR] Could not retrieve filing document text`);
  }

  const sources: string[] = [];
  sources.push(`SEC EDGAR XBRL Company Facts (CIK ${latestFiling.cik})`);
  for (const f of filings.slice(0, 3)) {
    sources.push(`SEC Filing: ${f.form} filed ${f.filedDate} (period ending ${f.periodEnding})`);
  }

  const tickerMatch = latestFiling.companyName.match(/\(([A-Z]+)\)/);

  return {
    companyName: latestFiling.companyName.replace(/\s+\(.*?\)/g, "").trim(),
    cik: latestFiling.cik,
    ticker: tickerMatch?.[1] || undefined,
    filings,
    financials,
    latestFilingUrl: latestFiling.accessionUrl,
    latestFilingText: latestFilingText || undefined,
    sources,
  };
}

export function buildEdgarContext(edgarData: EdgarCompanyData): string {
  const { financials, filings } = edgarData;
  const lines: string[] = [];

  lines.push(`\n=== SEC EDGAR VERIFIED DATA FOR ${edgarData.companyName.toUpperCase()} ===`);
  lines.push(`CIK: ${edgarData.cik}`);
  if (edgarData.ticker) lines.push(`Ticker: ${edgarData.ticker}`);
  lines.push("");

  lines.push("RECENT FILINGS:");
  for (const f of filings.slice(0, 5)) {
    lines.push(`  - ${f.form} filed ${f.filedDate} (period: ${f.periodEnding})`);
    lines.push(`    URL: ${f.accessionUrl}`);
  }
  lines.push("");

  lines.push("XBRL FINANCIAL DATA (from official SEC filings):");
  if (financials.revenue) {
    lines.push(`  Revenue: ${formatLargeNumber(financials.revenue.value, financials.revenue.unit)} (${financials.revenue.period})`);
    if (financials.revenuePrior) {
      const yoy = ((financials.revenue.value - financials.revenuePrior.value) / financials.revenuePrior.value * 100).toFixed(1);
      lines.push(`  Revenue (Prior): ${formatLargeNumber(financials.revenuePrior.value, financials.revenuePrior.unit)} (${financials.revenuePrior.period}) | YoY: ${yoy}%`);
    }
  }
  if (financials.netIncome) {
    lines.push(`  Net Income: ${formatLargeNumber(financials.netIncome.value, financials.netIncome.unit)} (${financials.netIncome.period})`);
    if (financials.netIncomePrior) {
      lines.push(`  Net Income (Prior): ${formatLargeNumber(financials.netIncomePrior.value, financials.netIncomePrior.unit)} (${financials.netIncomePrior.period})`);
    }
  }
  if (financials.operatingIncome) lines.push(`  Operating Income: ${formatLargeNumber(financials.operatingIncome.value, financials.operatingIncome.unit)} (${financials.operatingIncome.period})`);
  if (financials.totalAssets) lines.push(`  Total Assets: ${formatLargeNumber(financials.totalAssets.value, financials.totalAssets.unit)} (${financials.totalAssets.period})`);
  if (financials.equity) lines.push(`  Stockholders Equity: ${formatLargeNumber(financials.equity.value, financials.equity.unit)} (${financials.equity.period})`);
  if (financials.cash) lines.push(`  Cash & Equivalents: ${formatLargeNumber(financials.cash.value, financials.cash.unit)} (${financials.cash.period})`);
  if (financials.longTermDebt) lines.push(`  Long-Term Debt: ${formatLargeNumber(financials.longTermDebt.value, financials.longTermDebt.unit)} (${financials.longTermDebt.period})`);
  if (financials.eps) lines.push(`  EPS (Basic): ${financials.eps.value.toFixed(2)} (${financials.eps.period})`);
  if (financials.sharesOutstanding) lines.push(`  Shares Outstanding: ${(financials.sharesOutstanding.value / 1e9).toFixed(2)}B`);
  if (financials.employees) lines.push(`  Employees: ${financials.employees.toLocaleString()}`);

  if (edgarData.latestFilingText) {
    const preview = edgarData.latestFilingText.substring(0, 15000);
    lines.push("");
    lines.push(`LATEST FILING TEXT EXTRACT (${edgarData.filings[0].form}, filed ${edgarData.filings[0].filedDate}):`);
    lines.push(preview);
  }

  return lines.join("\n");
}
