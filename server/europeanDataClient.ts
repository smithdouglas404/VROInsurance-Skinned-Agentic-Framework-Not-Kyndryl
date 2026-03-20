import { PDFParse } from "pdf-parse";
import { getServerCurrencySymbol } from './storage';

function cs() { return getServerCurrencySymbol(); }

const SCRAPE_TIMEOUT_MS = 6000;
const MAX_PDF_TEXT_LENGTH = 50000;
const USER_AGENT = "Mozilla/5.0 (compatible; CorporateDashboard/1.0; corporate-research)";

const EUROPEAN_COUNTRIES = new Set([
  "italy", "germany", "france", "spain", "netherlands", "belgium", "austria",
  "switzerland", "sweden", "norway", "denmark", "finland", "portugal", "ireland",
  "greece", "poland", "czech republic", "czechia", "hungary", "romania",
  "luxembourg", "united kingdom", "uk", "gb",
  "it", "de", "fr", "es", "nl", "be", "at", "ch", "se", "no", "dk", "fi",
  "pt", "ie", "gr", "pl", "cz", "hu", "ro", "lu", "gb", "uk",
]);

const EUROPEAN_TLDS = [".it", ".de", ".fr", ".es", ".nl", ".be", ".at", ".ch",
  ".se", ".no", ".dk", ".fi", ".pt", ".ie", ".gr", ".pl", ".cz", ".hu",
  ".ro", ".lu", ".co.uk", ".group", ".eu"];

export interface EuropeanCompanyData {
  companyName: string;
  country?: string;
  irPageUrl?: string;
  annualReportUrl?: string;
  annualReportText?: string;
  sfcrReportUrl?: string;
  sfcrReportText?: string;
  financialHighlights: string[];
  leadershipInfo: string[];
  sources: string[];
}

export function isEuropeanCompany(
  fmpCountry?: string,
  companyName?: string,
  websiteUrl?: string,
): boolean {
  if (fmpCountry) {
    const normalized = fmpCountry.toLowerCase().trim();
    if (EUROPEAN_COUNTRIES.has(normalized)) return true;
  }

  if (websiteUrl) {
    for (const tld of EUROPEAN_TLDS) {
      if (websiteUrl.includes(tld)) return true;
    }
  }

  if (companyName) {
    const lower = companyName.toLowerCase();
    const europeanSuffixes = [" s.p.a.", " spa", " s.p.a", " ag", " se", " n.v.", " nv",
      " s.a.", " sa", " gmbh", " plc", " oyj", " ab", " a/s", " as", " asa"];
    for (const suffix of europeanSuffixes) {
      if (lower.endsWith(suffix) || lower.includes(suffix + " ")) return true;
    }
  }

  return false;
}

const COUNTRY_TLD_MAP: Record<string, string> = {
  italy: ".it", germany: ".de", france: ".fr", spain: ".es",
  netherlands: ".nl", belgium: ".be", austria: ".at", switzerland: ".ch",
  sweden: ".se", norway: ".no", denmark: ".dk", finland: ".fi",
  portugal: ".pt", ireland: ".ie", greece: ".gr", poland: ".pl",
  "czech republic": ".cz", czechia: ".cz", hungary: ".hu",
  romania: ".ro", luxembourg: ".lu",
  "united kingdom": ".co.uk", uk: ".co.uk", gb: ".co.uk",
  it: ".it", de: ".de", fr: ".fr", es: ".es", nl: ".nl",
  be: ".be", at: ".at", ch: ".ch", se: ".se", no: ".no",
  dk: ".dk", fi: ".fi", pt: ".pt", ie: ".ie", gr: ".gr",
  pl: ".pl", cz: ".cz", hu: ".hu", ro: ".ro", lu: ".lu",
  peru: ".com.pe", pe: ".com.pe",
  brazil: ".com.br", br: ".com.br",
  mexico: ".com.mx", mx: ".com.mx",
  colombia: ".com.co", co: ".com.co",
  chile: ".cl", cl: ".cl",
  argentina: ".com.ar", ar: ".com.ar",
  "united states": ".com", us: ".com",
  canada: ".ca", ca: ".ca",
  japan: ".co.jp", jp: ".co.jp",
  "south korea": ".co.kr", kr: ".co.kr",
  china: ".cn", cn: ".cn",
  india: ".in", "in": ".in",
  australia: ".com.au", au: ".com.au",
  "new zealand": ".co.nz", nz: ".co.nz",
  singapore: ".sg", sg: ".sg",
  "hong kong": ".hk", hk: ".hk",
  "south africa": ".co.za", za: ".co.za",
  israel: ".co.il", il: ".co.il",
  "united arab emirates": ".ae", ae: ".ae",
  turkey: ".com.tr", tr: ".com.tr",
  indonesia: ".co.id", id: ".co.id",
  malaysia: ".com.my", my: ".com.my",
  thailand: ".co.th", th: ".co.th",
  philippines: ".com.ph", ph: ".com.ph",
  taiwan: ".com.tw", tw: ".com.tw",
  nigeria: ".com.ng", ng: ".com.ng",
  kenya: ".co.ke", ke: ".co.ke",
  egypt: ".com.eg", eg: ".com.eg",
};

function inferIrPageUrls(companyName: string, websiteUrl?: string, fmpCountry?: string): string[] {
  const urls: string[] = [];

  if (websiteUrl) {
    const base = websiteUrl.replace(/\/$/, "");
    urls.push(
      `${base}/investor-relations`,
      `${base}/investors`,
      `${base}/en/investor-relations`,
      `${base}/en/investors`,
      `${base}/investor-relations/annual-report`,
      `${base}/investors/annual-reports`,
      `${base}/investors/financial-reports`,
      `${base}/en/investor-relations/annual-reports`,
      `${base}/annual-report`,
      `${base}/en/annual-report`,
      `${base}/relaciones-con-inversionistas`,
      `${base}/inversionistas`,
      `${base}/memoria-integrada`,
      `${base}/memoria-anual`,
      `${base}/informe-anual`,
      `${base}/estados-financieros`,
      `${base}/relacoes-com-investidores`,
      `${base}/relatorio-anual`,
      `${base}/ri`,
    );
  }

  let cleaned = companyName
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s*[-–—,]?\s*compan[iy]a\s+de\s+seguros.*$/i, "")
    .replace(/\s*[-–—,]?\s*company\s+of\s+.*$/i, "")
    .replace(/\s+s\.?p\.?a\.?\s*$/i, "").replace(/\s+s\.?a\.?\s*$/i, "").replace(/\s+n\.?v\.?\s*$/i, "")
    .replace(/\s+(inc\.?|corp\.?|corporation|company|co\.?|ltd\.?|limited|plc|ag|se|gmbh|group|holdings?)$/i, "")
    .replace(/\s+(assicurazioni|insurance|seguros|versicherung|verzekeringen|forsakring|financial\s+services)$/i, "")
    .replace(/^(el|la|los|las|the|le|les|der|die|das)\s+/i, "")
    .trim();
  let slug = cleaned.replace(/[^a-z0-9]+/g, "");
  if (slug.length < 3) {
    slug = companyName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "");
  }
  const slugDash = cleaned.replace(/[^a-z0-9]+/g, "-");

  const prioritizedTlds: string[] = [];
  if (fmpCountry) {
    const countryTld = COUNTRY_TLD_MAP[fmpCountry.toLowerCase().trim()];
    if (countryTld) prioritizedTlds.push(countryTld);
  }
  const nameNorm = companyName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const isSpanish = /seguros|compania|aseguradora|s\.a\b/i.test(nameNorm);
  const isPortuguese = /seguros|seguradora|previdencia|s\.a\b/i.test(nameNorm) && /brasil|brazil/i.test(nameNorm);
  if (isSpanish && !prioritizedTlds.length) {
    for (const tld of [".com.pe", ".com.mx", ".com.co", ".cl", ".com.ar", ".com", ".es"]) {
      if (!prioritizedTlds.includes(tld)) prioritizedTlds.push(tld);
    }
  }
  if (isPortuguese && !prioritizedTlds.length) {
    for (const tld of [".com.br", ".com", ".pt"]) {
      if (!prioritizedTlds.includes(tld)) prioritizedTlds.push(tld);
    }
  }
  for (const tld of [".com", ".group", ".eu", ".it", ".de", ".fr", ".es", ".nl", ".co.uk", ".com.pe", ".com.br", ".com.mx", ".com.co", ".cl", ".com.ar", ".co.jp", ".co.kr", ".com.au", ".ca", ".co.za", ".sg", ".in"]) {
    if (!prioritizedTlds.includes(tld)) prioritizedTlds.push(tld);
  }

  const irPaths = isSpanish
    ? ["/memoria-integrada", "/memoria-anual", "/informe-anual", "/relaciones-con-inversionistas",
       "/inversionistas", "/investor-relations", "/investors", "/annual-report", "/ri"]
    : isPortuguese
    ? ["/relacoes-com-investidores", "/ri", "/relatorio-anual", "/investor-relations", "/investors", "/annual-report"]
    : ["/investor-relations", "/investors", "/en/investor-relations", "/annual-report",
       "/memoria-integrada", "/memoria-anual", "/informe-anual", "/relacoes-com-investidores", "/ri"];

  for (const tld of prioritizedTlds.slice(0, 8)) {
    for (const path of irPaths) {
      urls.push(`https://www.${slug}${tld}${path}`);
    }
    if (slug !== slugDash) {
      urls.push(`https://www.${slugDash}${tld}/investor-relations`);
    }
  }

  const seen = new Set<string>();
  const uniqueUrls: string[] = [];
  for (const u of urls) {
    if (!seen.has(u)) {
      seen.add(u);
      uniqueUrls.push(u);
    }
  }
  return uniqueUrls;
}

export async function fetchPageHtml(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SCRAPE_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9,it;q=0.8,de;q=0.7,fr;q=0.6",
      },
      signal: controller.signal,
      redirect: "follow",
    });
    clearTimeout(timeoutId);
    if (!res.ok) return null;

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return null;
    }

    return await res.text();
  } catch {
    clearTimeout(timeoutId);
    return null;
  }
}

export function extractPdfLinksFromHtml(html: string, baseUrl: string): { annualReports: string[]; sfcrReports: string[] } {
  const annualReports: string[] = [];
  const sfcrReports: string[] = [];

  const linkRegex = /<a[^>]+href=["']([^"']+\.pdf[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;

  while ((match = linkRegex.exec(html)) !== null) {
    const href = match[1];
    const linkText = match[2].replace(/<[^>]+>/g, "").trim().toLowerCase();

    let fullUrl = href;
    if (href.startsWith("/")) {
      try {
        const parsed = new URL(baseUrl);
        fullUrl = `${parsed.protocol}//${parsed.host}${href}`;
      } catch {
        continue;
      }
    } else if (!href.startsWith("http")) {
      fullUrl = `${baseUrl.replace(/\/$/, "")}/${href}`;
    }

    const hrefLower = href.toLowerCase();
    const combined = `${linkText} ${hrefLower}`;

    if (combined.includes("sfcr") || combined.includes("solvency") ||
        combined.includes("solvibilit") || combined.includes("condition financière")) {
      sfcrReports.push(fullUrl);
    } else if (combined.includes("annual report") || combined.includes("annual-report") ||
               combined.includes("annualreport") || combined.includes("relazione annuale") ||
               combined.includes("rapport annuel") || combined.includes("geschäftsbericht") ||
               combined.includes("jahresbericht") || combined.includes("integrated report") ||
               combined.includes("bilancio") || combined.includes("full year") ||
               combined.includes("yearly report") ||
               combined.includes("memoria integrada") || combined.includes("memoria anual") ||
               combined.includes("informe anual") || combined.includes("estados financieros") ||
               combined.includes("relatório anual") || combined.includes("relatório integrado") ||
               combined.includes("demonstrações financeiras") || combined.includes("annual review")) {
      annualReports.push(fullUrl);
    }
  }

  return { annualReports, sfcrReports };
}

function extractFinancialHighlightsFromHtml(html: string): string[] {
  const highlights: string[] = [];
  const stripped = html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ");

  const currChars = `€$£S/.${cs()}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const financialPatterns = [
    new RegExp(`(?:revenue|ricavi|chiffre d'affaires|umsatz|turnover|ingresos|receita|ventas netas|facturación)[:\\s]+[${currChars}]*\\s?[\\d,.]+\\s*(?:million|billion|mln|bln|mrd|m|b|bn|millones|mil millones)?`, 'gi'),
    new RegExp(`(?:net income|net profit|utile netto|résultat net|nettogewinn|reingewinn|utilidad neta|lucro líquido|ganancia neta)[:\\s]+[${currChars}]*\\s?[\\d,.]+\\s*(?:million|billion|mln|bln|mrd|m|b|bn|millones|mil millones)?`, 'gi'),
    new RegExp(`(?:total assets|attivo totale|total actif|bilanzsumme|activos totales|ativos totais)[:\\s]+[${currChars}]*\\s?[\\d,.]+\\s*(?:million|billion|mln|bln|mrd|m|b|bn|millones|mil millones)?`, 'gi'),
    /(?:combined ratio|solvency ratio|roe|roa|ratio combinado|índice combinado)[:\s]+[\d,.]+\s*%/gi,
    new RegExp(`(?:gross written premiums?|gwp|premi lordi|primes brutes|primas brutas|primas emitidas|prêmios emitidos)[:\\s]+[${currChars}]*\\s?[\\d,.]+\\s*(?:million|billion|mln|bln|mrd|m|b|bn|millones|mil millones)?`, 'gi'),
    /(?:employees|dipendenti|collaborateurs|mitarbeiter|empleados|colaboradores|funcionários)[:\s]+[\d,.]+/gi,
  ];

  for (const pattern of financialPatterns) {
    const matches = stripped.match(pattern);
    if (matches) {
      for (const m of matches.slice(0, 3)) {
        const cleaned = m.trim();
        if (cleaned.length > 5 && !highlights.includes(cleaned)) {
          highlights.push(cleaned);
        }
      }
    }
  }

  return highlights.slice(0, 15);
}

function extractLeadershipFromHtml(html: string): string[] {
  const leaders: string[] = [];
  const stripped = html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ");

  const leadershipPatterns = [
    /(?:CEO|Chief Executive Officer|Amministratore Delegato|Directeur Général|Vorstandsvorsitzender|Gerente General|Director General|Diretor Geral|Presidente Ejecutivo)[:\s,–-]+([A-Z][a-záàâäéèêëíìîïóòôöúùûüñç]+(?:\s+(?:de\s+|del\s+|la\s+|los\s+)?[A-Z][a-záàâäéèêëíìîïóòôöúùûüñç]+){1,4})/g,
    /(?:CFO|Chief Financial Officer|Direttore Finanziario|Director Financiero|Diretor Financeiro|Vicepresidente de Finanzas)[:\s,–-]+([A-Z][a-záàâäéèêëíìîïóòôöúùûüñç]+(?:\s+(?:de\s+|del\s+|la\s+|los\s+)?[A-Z][a-záàâäéèêëíìîïóòôöúùûüñç]+){1,4})/g,
    /(?:Chairman|Presidente|Président|Presidente del Directorio|Presidente del Consejo)[:\s,–-]+([A-Z][a-záàâäéèêëíìîïóòôöúùûüñç]+(?:\s+(?:de\s+|del\s+|la\s+|los\s+)?[A-Z][a-záàâäéèêëíìîïóòôöúùûüñç]+){1,4})/g,
  ];

  for (const pattern of leadershipPatterns) {
    let match;
    while ((match = pattern.exec(stripped)) !== null) {
      const name = match[1]?.trim();
      if (name && name.length > 3) {
        const titleMatch = match[0].match(/^([^:,–-]+)/);
        const title = titleMatch ? titleMatch[1].trim() : "";
        leaders.push(`${title}: ${name}`);
      }
    }
  }

  const uniqueLeaders: string[] = [];
  const seenLeaders = new Set<string>();
  for (const l of leaders) {
    if (!seenLeaders.has(l)) {
      seenLeaders.add(l);
      uniqueLeaders.push(l);
    }
  }
  return uniqueLeaders.slice(0, 10);
}

export async function extractTextFromPdfUrl(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: controller.signal,
      redirect: "follow",
    });
    clearTimeout(timeoutId);

    if (!res.ok) return null;

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("pdf") && !contentType.includes("octet-stream")) {
      return null;
    }

    const contentLength = parseInt(res.headers.get("content-length") || "0", 10);
    if (contentLength > 20 * 1024 * 1024) {
      console.log(`[IRData] PDF too large (${(contentLength / 1024 / 1024).toFixed(1)}MB), skipping: ${url}`);
      return null;
    }

    const buffer = Buffer.from(await res.arrayBuffer());

    const parser = new PDFParse({ data: buffer });
    const textResult = await parser.getText();
    const text = textResult.text.trim();
    await parser.destroy();

    if (text.length < 100) return null;

    return text.substring(0, MAX_PDF_TEXT_LENGTH);
  } catch (err: any) {
    clearTimeout(timeoutId);
    console.warn(`[IRData] PDF extraction failed for ${url}: ${err?.message || "unknown error"}`);
    return null;
  }
}

export async function researchFromEuropeanSources(
  companyName: string,
  fmpWebsite?: string,
  fmpCountry?: string,
  isInsurance?: boolean,
): Promise<EuropeanCompanyData | null> {
  console.log(`[IRData] Starting investor relations data collection for "${companyName}" (country: ${fmpCountry || 'unknown'}, website: ${fmpWebsite || 'unknown'})...`);

  const result: EuropeanCompanyData = {
    companyName,
    country: fmpCountry,
    financialHighlights: [],
    leadershipInfo: [],
    sources: [],
  };

  const irUrls = inferIrPageUrls(companyName, fmpWebsite, fmpCountry);
  console.log(`[IRData] Checking ${irUrls.length} potential IR page URLs...`);

  let irPageHtml: string | null = null;
  let irPageUrl: string | null = null;

  for (const url of irUrls.slice(0, 20)) {
    const html = await fetchPageHtml(url);
    if (html && html.length > 500) {
      const lowerHtml = html.toLowerCase();
      if (lowerHtml.includes("investor") || lowerHtml.includes("annual report") ||
          lowerHtml.includes("financial") || lowerHtml.includes("shareholders") ||
          lowerHtml.includes("relazione") || lowerHtml.includes("bilancio") ||
          lowerHtml.includes("rapport") || lowerHtml.includes("geschäftsbericht") ||
          lowerHtml.includes("memoria integrada") || lowerHtml.includes("memoria anual") ||
          lowerHtml.includes("informe anual") || lowerHtml.includes("estados financieros") ||
          lowerHtml.includes("relaciones con inversionistas") || lowerHtml.includes("inversionistas") ||
          lowerHtml.includes("relatório anual") || lowerHtml.includes("demonstrações financeiras") ||
          lowerHtml.includes("relações com investidores") || lowerHtml.includes("annual review") ||
          lowerHtml.includes("yearly results") || lowerHtml.includes("quarterly results") ||
          lowerHtml.includes("earnings") || lowerHtml.includes("10-k") || lowerHtml.includes("20-f")) {
        irPageHtml = html;
        irPageUrl = url;
        console.log(`[IRData] Found IR page: ${url}`);
        break;
      }
    }
    await new Promise(r => setTimeout(r, 300));
  }

  if (!irPageHtml || !irPageUrl) {
    console.log(`[IRData] No IR page found for "${companyName}"`);
    return result.sources.length > 0 ? result : null;
  }

  result.irPageUrl = irPageUrl;
  result.sources.push(`Investor Relations Page: ${irPageUrl}`);

  const highlights = extractFinancialHighlightsFromHtml(irPageHtml);
  if (highlights.length > 0) {
    result.financialHighlights = highlights;
    console.log(`[IRData] Found ${highlights.length} financial highlights`);
  }

  const leaders = extractLeadershipFromHtml(irPageHtml);
  if (leaders.length > 0) {
    result.leadershipInfo = leaders;
    console.log(`[IRData] Found ${leaders.length} leadership entries`);
  }

  const { annualReports, sfcrReports } = extractPdfLinksFromHtml(irPageHtml, irPageUrl);
  console.log(`[IRData] Found ${annualReports.length} annual report PDFs, ${sfcrReports.length} SFCR report PDFs`);

  if (annualReports.length > 0) {
    const reportUrl = annualReports[0];
    result.annualReportUrl = reportUrl;
    result.sources.push(`Company Annual Report: ${reportUrl}`);

    console.log(`[IRData] Extracting text from annual report PDF: ${reportUrl}`);
    const pdfText = await extractTextFromPdfUrl(reportUrl);
    if (pdfText) {
      result.annualReportText = pdfText;
      console.log(`[IRData] Extracted ${pdfText.length} chars from annual report PDF`);
    }
  }

  if (isInsurance && sfcrReports.length > 0) {
    const sfcrUrl = sfcrReports[0];
    result.sfcrReportUrl = sfcrUrl;
    result.sources.push(`Solvency II SFCR Report: ${sfcrUrl}`);

    console.log(`[IRData] Extracting text from SFCR report PDF: ${sfcrUrl}`);
    const pdfText = await extractTextFromPdfUrl(sfcrUrl);
    if (pdfText) {
      result.sfcrReportText = pdfText;
      console.log(`[IRData] Extracted ${pdfText.length} chars from SFCR report PDF`);
    }
  }

  const hasData = result.annualReportText || result.sfcrReportText ||
    result.financialHighlights.length > 0 || result.leadershipInfo.length > 0;

  if (!hasData) {
    console.log(`[IRData] No meaningful data extracted for "${companyName}"`);
    return null;
  }

  console.log(`[IRData] European data collection complete: ${result.sources.length} sources`);
  return result;
}

export function buildEuropeanContext(data: EuropeanCompanyData): string {
  const lines: string[] = [];

  lines.push(`\n=== INVESTOR RELATIONS DATA FOR ${data.companyName.toUpperCase()} ===`);
  if (data.country) lines.push(`Country: ${data.country}`);
  lines.push("");

  if (data.financialHighlights.length > 0) {
    lines.push("FINANCIAL HIGHLIGHTS (from Investor Relations page):");
    for (const h of data.financialHighlights) {
      lines.push(`  - ${h}`);
    }
    lines.push("");
  }

  if (data.leadershipInfo.length > 0) {
    lines.push("LEADERSHIP (from Investor Relations page):");
    for (const l of data.leadershipInfo) {
      lines.push(`  - ${l}`);
    }
    lines.push("");
  }

  if (data.annualReportText) {
    const preview = data.annualReportText.substring(0, 20000);
    lines.push(`ANNUAL REPORT TEXT EXTRACT (from ${data.annualReportUrl || "company annual report"}):`);
    lines.push(preview);
    lines.push("");
  }

  if (data.sfcrReportText) {
    const preview = data.sfcrReportText.substring(0, 10000);
    lines.push(`SOLVENCY II SFCR REPORT TEXT EXTRACT (from ${data.sfcrReportUrl || "SFCR report"}):`);
    lines.push(preview);
    lines.push("");
  }

  lines.push("SOURCES:");
  for (const s of data.sources) {
    lines.push(`  - ${s}`);
  }

  return lines.join("\n");
}
