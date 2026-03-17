const SCRAPE_TIMEOUT_MS = 8000;
const MAX_TEXT_LENGTH = 30000;

interface WebScrapResult {
  url: string;
  title: string;
  text: string;
  success: boolean;
  error?: string;
}

function inferCompanyUrl(companyName: string): string[] {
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

  const urls = [
    `https://www.${slug}.com`,
    `https://${slug}.com`,
    `https://www.${slugDash}.com`,
    `https://${slug}.com/about`,
    `https://www.${slug}.com/about-us`,
    `https://www.${slug}.com/investor-relations`,
    `https://www.${slug}.com/investors`,
    `https://www.${slug}.com/annual-report`,
  ];

  const globalTlds = [".it", ".de", ".fr", ".es", ".nl", ".co.uk", ".group", ".eu",
    ".com.pe", ".com.br", ".com.mx", ".com.co", ".cl", ".com.ar",
    ".co.jp", ".co.kr", ".com.au", ".ca", ".co.za", ".sg", ".in"];
  for (const tld of globalTlds) {
    urls.push(`https://www.${slug}${tld}`);
    urls.push(`https://www.${slug}${tld}/investor-relations`);
    urls.push(`https://www.${slug}${tld}/en/investor-relations`);
    urls.push(`https://www.${slug}${tld}/investors`);
  }

  return urls;
}

function stripHtml(html: string): string {
  let text = html;
  text = text.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "");
  text = text.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "");
  text = text.replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, "");
  text = text.replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, "");
  text = text.replace(/<header[^>]*>[\s\S]*?<\/header>/gi, "");

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, "").trim() : "";

  text = text.replace(/<[^>]+>/g, " ");
  text = text.replace(/&nbsp;/gi, " ");
  text = text.replace(/&amp;/gi, "&");
  text = text.replace(/&lt;/gi, "<");
  text = text.replace(/&gt;/gi, ">");
  text = text.replace(/&quot;/gi, '"');
  text = text.replace(/&#\d+;/g, "");
  text = text.replace(/\s+/g, " ").trim();

  return title ? `[Page Title: ${title}]\n\n${text}` : text;
}

async function fetchPage(url: string): Promise<WebScrapResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SCRAPE_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; EnterpriseDashboard/1.0; corporate-research)",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: controller.signal,
      redirect: "follow",
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      return { url, title: "", text: "", success: false, error: `HTTP ${res.status}` };
    }

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return { url, title: "", text: "", success: false, error: `Non-HTML content: ${contentType}` };
    }

    const html = await res.text();
    const stripped = stripHtml(html);

    if (stripped.length < 200) {
      return { url, title: "", text: stripped, success: false, error: "Page content too short" };
    }

    const titleMatch = stripped.match(/\[Page Title: (.*?)\]/);
    return {
      url,
      title: titleMatch ? titleMatch[1] : "",
      text: stripped.substring(0, MAX_TEXT_LENGTH),
      success: true,
    };
  } catch (err: any) {
    clearTimeout(timeoutId);
    const msg = err?.name === "AbortError" ? "Timeout" : (err?.message || "Unknown error");
    return { url, title: "", text: "", success: false, error: msg };
  }
}

export async function scrapeCompanyWebsite(companyName: string, knownWebsiteUrl?: string): Promise<{
  pages: WebScrapResult[];
  combinedText: string;
  sources: string[];
} | null> {
  const inferredUrls = inferCompanyUrl(companyName);

  const urls: string[] = [];
  if (knownWebsiteUrl) {
    const base = knownWebsiteUrl.replace(/\/$/, "");
    urls.push(base);
    urls.push(`${base}/about`);
    urls.push(`${base}/about-us`);
    urls.push(`${base}/en`);
    urls.push(`${base}/en/about`);
    urls.push(`${base}/investor-relations`);
    urls.push(`${base}/investors`);
    urls.push(`${base}/en/investor-relations`);
    urls.push(`${base}/en/investors`);
    urls.push(`${base}/annual-report`);
    urls.push(`${base}/en/annual-report`);
  }
  for (const u of inferredUrls) {
    if (!urls.includes(u)) urls.push(u);
  }

  console.log(`[WebScraper] Attempting to scrape ${urls.length} URLs for "${companyName}"${knownWebsiteUrl ? ` (known: ${knownWebsiteUrl})` : ''}...`);

  const results: WebScrapResult[] = [];
  const successfulPages: WebScrapResult[] = [];

  for (const url of urls.slice(0, 4)) {
    const result = await fetchPage(url);
    results.push(result);

    if (result.success) {
      successfulPages.push(result);
      console.log(`[WebScraper] Successfully scraped: ${url} (${result.text.length} chars)`);
    } else {
      console.log(`[WebScraper] Failed: ${url} — ${result.error}`);
    }

    if (successfulPages.length >= 2) break;

    await new Promise(r => setTimeout(r, 500));
  }

  if (successfulPages.length === 0) {
    const fallbackUrls = urls.slice(4, 20);
    for (const url of fallbackUrls) {
      const result = await fetchPage(url);
      results.push(result);

      if (result.success) {
        successfulPages.push(result);
        console.log(`[WebScraper] Successfully scraped fallback: ${url} (${result.text.length} chars)`);
        break;
      }
      await new Promise(r => setTimeout(r, 300));
    }
  }

  if (successfulPages.length === 0) {
    console.log(`[WebScraper] No pages could be scraped for "${companyName}"`);
    return null;
  }

  const combinedText = successfulPages
    .map(p => `--- Source: ${p.url} ---\n${p.text}`)
    .join("\n\n");

  const sources = successfulPages.map(p => `Company Website: ${p.url}`);

  return { pages: successfulPages, combinedText, sources };
}

export function buildWebsiteContext(scrapedData: { pages: WebScrapResult[]; combinedText: string }): string {
  const lines: string[] = [];
  lines.push("\n=== COMPANY WEBSITE DATA ===");
  lines.push("The following text was scraped from the company's official website.");
  lines.push("Use this to identify divisions, leadership team, strategic priorities, products/services, and recent news.");
  lines.push("");

  for (const page of scrapedData.pages) {
    lines.push(`--- ${page.url} ---`);
    lines.push(page.text.substring(0, 15000));
    lines.push("");
  }

  return lines.join("\n");
}
