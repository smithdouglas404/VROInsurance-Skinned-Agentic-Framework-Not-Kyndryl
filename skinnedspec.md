# Skinned Dashboard Wizard — Technical Specification

## Executive Summary

The Skinned Dashboard Wizard is a white-label onboarding system that takes any company name and automatically rebuilds the entire Enterprise Transformation Dashboard for that client. It combines SEC EDGAR verified financial data, Financial Modeling Prep ESG and executive intelligence, company website scraping, and AI-powered research (Anthropic Claude) to generate a complete corporate profile — including divisions, KPIs, OKRs, strategic projects, sustainability metrics, and enterprise risks — all in under 60 seconds.

The system supports multiple client configurations simultaneously with full data isolation, allowing instant switching between clients for demo purposes without any cross-contamination of data.

---

## Table of Contents

1. [Wizard Flow — End to End](#1-wizard-flow--end-to-end)
2. [Research Pipeline — How Data is Gathered](#2-research-pipeline--how-data-is-gathered)
3. [Data Source 1: SEC EDGAR — Financial Filings](#3-data-source-1-sec-edgar--financial-filings)
4. [Data Source 2: Financial Modeling Prep (FMP) — ESG & Executives](#4-data-source-2-financial-modeling-prep-fmp--esg--executives)
5. [Data Source 3: Company Website Scraper](#5-data-source-3-company-website-scraper)
6. [Data Source 4: Uploaded Documents (PDF)](#6-data-source-4-uploaded-documents-pdf)
7. [AI Research Engine — Claude Synthesis](#7-ai-research-engine--claude-synthesis)
8. [The Template — Full ResearchResult Data Model](#8-the-template--full-researchresult-data-model)
9. [Applying the Template — Database Transaction](#9-applying-the-template--database-transaction)
10. [Multi-Tenant Data Segmentation](#10-multi-tenant-data-segmentation)
11. [Database Tables Affected](#11-database-tables-affected)
12. [API Endpoints](#12-api-endpoints)
13. [Wizard UI — Step by Step](#13-wizard-ui--step-by-step)
14. [Complete Source Code Reference](#14-complete-source-code-reference)
15. [Environment Variables](#15-environment-variables)

---

## 1. Wizard Flow — End to End

The wizard takes a user through 6 steps to transform the dashboard from one company to another:

```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│   Step 0    │───▶│   Step 1    │───▶│   Step 2    │───▶│   Step 3    │───▶│   Step 4    │───▶│   Step 5    │
│   SELECT    │    │  COMPANY    │    │  DOCUMENTS  │    │ AI RESEARCH │    │   APPROVE   │    │   APPLY     │
│             │    │             │    │             │    │             │    │             │    │             │
│ Search or   │    │ Name, Logo  │    │ Upload PDFs │    │ Review AI   │    │ Confirm     │    │ Build new   │
│ create new  │    │ Ticker      │    │ (optional)  │    │ findings    │    │ everything  │    │ dashboard   │
└─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘
```

### What Happens at Each Step

| Step | User Does | System Does |
|------|-----------|-------------|
| **0 — Select** | Searches existing dashboards or clicks "New Client" | Queries `white_label_configs` table for existing configs; click activates instantly |
| **1 — Company** | Enters company name, optionally uploads logo | Stores basic info, prepares for research |
| **2 — Documents** | Uploads annual reports, 10-K filings, strategy decks (optional) | Parses PDFs using `pdf-parse`, extracts text for AI context |
| **3 — AI Research** | Reviews findings across 6 tabs: Strategy, Divisions, Leadership, Projects, Data Sources, Questions | Runs the full research pipeline: EDGAR → FMP → Website → Claude AI synthesis |
| **4 — Approve** | Reviews summary checklist, confirms creation counts | Final validation before database writes |
| **5 — Apply** | Watches animated progress bar | Atomic database transaction: scoped delete old data + insert all new data for this configId |

### After Apply

- The `white_label_configs` record is marked `status: "applied"` with an `appliedAt` timestamp
- `invalidateConfigCache()` forces all future API calls to return this config's data
- User clicks "Go to Dashboard" — the entire dashboard now shows the new company's data, logo, currency, and brand colors

---

## 2. Research Pipeline — How Data is Gathered

The research pipeline uses a **multi-source enrichment chain**. All sources are optional and additive — each one enhances the AI's context:

```
┌──────────────┐     Found?     ┌──────────────────┐               ┌──────────────┐
│  SEC EDGAR   │──── Yes ──────▶│ Merge EDGAR data │               │              │
│  XBRL + 10-K │               │ into AI prompt   │               │              │
│              │──── No ───────▶│                  │               │              │
└──────────────┘                └──────────────────┘               │              │
                                                                   │              │
┌──────────────┐     Found?     ┌──────────────────┐               │              │
│  FMP API     │──── Yes ──────▶│ Merge ESG scores │               │   Claude AI  │
│  ESG + Execs │               │ + executives     │──────────────▶│   Synthesis  │──▶ ResearchResult
│  + Profile   │──── No ───────▶│ into AI prompt   │               │              │
└──────────────┘                └──────────────────┘               │              │
                                                                   │              │
┌──────────────┐     Found?     ┌──────────────────┐               │              │
│   Website    │──── Yes ──────▶│ Merge website    │──────────────▶│              │
│   Scraper    │               │ text into prompt │               │              │
│              │──── No ───────▶│                  │               │              │
└──────────────┘                └──────────────────┘               │              │
                                                                   │              │
┌──────────────┐                                                   │              │
│  Uploaded    │───────────────────────────────────────────────────▶│              │
│  Documents   │                                                   └──────────────┘
└──────────────┘

After AI synthesis, if no external data was found:
  → confidence set to 0.70 or lower
  → UI shows "Low Confidence" warning
  → User is prompted to upload documents for better accuracy
```

### Research Method Tracking

Every result includes a `researchMethod` field so the UI knows exactly what data was gathered:

```typescript
researchMethod: {
  edgarAvailable: boolean;          // Did SEC EDGAR return filings?
  fmpAvailable: boolean;            // Did FMP return any data?
  fmpEsgAvailable: boolean;         // Did FMP return ESG scores?
  fmpExecutivesAvailable: boolean;  // Did FMP return executive data?
  websiteScraped: boolean;          // Did we successfully scrape the company website?
  documentsUploaded: boolean;       // Did the user upload PDFs?
  needsUpload: boolean;             // Should we prompt for uploads? (true when no external data)
}
```

### Pipeline Orchestration Code

This is the core function in `server/whiteLabelWizard.ts` that runs the full pipeline:

```typescript
export async function researchCompany(companyName: string): Promise<ResearchResult> {
  let edgarContext = "";
  let edgarData: EdgarCompanyData | null = null;
  let websiteContext = "";
  let websiteSources: string[] = [];
  let fmpData: FmpCompanyData | null = null;
  let fmpContext = "";

  // Step 1: SEC EDGAR — official US filings
  try {
    edgarData = await researchFromEdgar(companyName);
    if (edgarData) {
      edgarContext = buildEdgarContext(edgarData);
    }
  } catch (err) {
    console.error("[Research] EDGAR lookup failed (non-fatal):", err);
  }

  // Step 1a: FMP — ESG scores, company profile, executives
  try {
    const edgarTicker = edgarData?.ticker || undefined;
    fmpData = await researchFromFmp(companyName, edgarTicker);
    if (fmpData) {
      fmpContext = buildFmpContext(fmpData);
    }
  } catch (err) {
    console.error("[Research] FMP lookup failed (non-fatal):", err);
  }

  // Step 1b: Website scraping — only if EDGAR didn't give us filing text
  if (!edgarData || !edgarData.latestFilingText) {
    try {
      const scrapedData = await scrapeCompanyWebsite(companyName);
      if (scrapedData) {
        websiteContext = buildWebsiteContext(scrapedData);
        websiteSources = scrapedData.sources;
      }
    } catch (err) {
      console.error("[Research] Website scrape failed (non-fatal):", err);
    }
  }

  const hasExternalData = !!edgarContext || !!websiteContext || !!fmpContext;

  // Step 2: Build the AI prompt with all gathered context
  let prompt = RESEARCH_PROMPT_TEMPLATE.replace(/\{COMPANY\}/g, companyName);
  if (edgarContext) { /* append verified EDGAR financial data */ }
  if (fmpContext)   { /* append verified ESG scores and executives */ }
  if (websiteContext) { /* append scraped website text */ }
  if (!hasExternalData) { /* warn AI to set low confidence */ }

  // Step 3: Call Claude AI
  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 16000,
    messages: [{ role: "user", content: prompt }],
  });

  // Step 4: Parse JSON response, attach provenance data
  const result = JSON.parse(jsonMatch[0]) as ResearchResult;
  // ... attach edgarData, fmpData, dataSources, researchMethod ...

  return result;
}
```

---

## 3. Data Source 1: SEC EDGAR — Financial Filings

**File: `server/edgarClient.ts`** (395 lines)

### What It Is

SEC EDGAR is the official database of filings for all US-listed public companies. It's free, requires no API key, and provides legally verified financial data.

### APIs Used

| API | Endpoint | Purpose |
|-----|----------|---------|
| **Full-Text Search** | `efts.sec.gov/LATEST/search-index?q={company}` | Find 10-K and 20-F filings by company name |
| **XBRL Company Facts** | `data.sec.gov/api/xbrl/companyfacts/CIK{cik}.json` | Structured financial data (revenue, net income, assets, EPS, etc.) |
| **Filing Documents** | `sec.gov/Archives/edgar/data/{cik}/{accession}/...` | Full text of 10-K filings for leadership quotes and risk factors |

### Data Retrieved

| Financial Metric | XBRL Concept(s) | Example |
|-----------------|-----------------|---------|
| Revenue | `Revenues`, `RevenueFromContractWithCustomerExcludingAssessedTax`, `SalesRevenueNet`, `PremiumsEarnedNet` | $394.3B |
| Revenue (Prior Year) | Same concepts, second-latest 10-K period | $383.3B |
| Net Income | `NetIncomeLoss` | $97.0B |
| Net Income (Prior) | Same, prior period | $94.7B |
| Operating Income | `OperatingIncomeLoss` | $119.4B |
| Total Assets | `Assets` | $352.6B |
| Stockholders' Equity | `StockholdersEquity` | $62.1B |
| Cash & Equivalents | `CashAndCashEquivalentsAtCarryingValue` | $29.9B |
| Long-Term Debt | `LongTermDebt` | $98.1B |
| EPS (Basic) | `EarningsPerShareBasic` | $6.42 |
| Shares Outstanding | `CommonStockSharesOutstanding` | 15.33B |
| Employee Count | `dei:EntityNumberOfEmployees` | 164,000 |

### How the Code Works

**Step 1 — Search for filings:**

```typescript
export async function searchEdgarCompany(companyName: string): Promise<EdgarFiling[]> {
  const forms = ["10-K", "20-F", "10-K/A", "20-F/A"];
  const url = `https://efts.sec.gov/LATEST/search-index?q=${encoded}&forms=${formQuery}&dateRange=custom&startdt=2023-01-01`;

  const res = await fetchWithRetry(url);
  const data = await res.json();
  // Parse hits into EdgarFiling[] with CIK, accession URL, filing date, period
  return filings.sort((a, b) => b.filedDate.localeCompare(a.filedDate)).slice(0, 10);
}
```

**Step 2 — Fetch structured XBRL financials:**

```typescript
export async function fetchCompanyFacts(cik: string): Promise<EdgarFinancials> {
  const url = `https://data.sec.gov/api/xbrl/companyfacts/CIK${paddedCik}.json`;
  const data = await res.json();
  const usgaap = data.facts?.["us-gaap"] || {};
  const ifrs = data.facts?.["ifrs-full"] || {};

  // For each metric, find the latest 10-K filing value
  // Also extract prior-year values for YoY calculations
  // Returns: { revenue, revenuePrior, netIncome, totalAssets, eps, employees, ... }
}
```

**Step 3 — Fetch full filing text (for AI context):**

```typescript
export async function fetchFilingDocument(filing: EdgarFiling): Promise<string | null> {
  // Navigate to filing index page → find main .htm document
  // Download HTML, strip tags, clean whitespace
  // Return first 50,000 characters for AI prompt injection
}
```

**Step 4 — Build context string for Claude:**

```typescript
export function buildEdgarContext(edgarData: EdgarCompanyData): string {
  // Produces formatted text like:
  // === SEC EDGAR VERIFIED DATA FOR APPLE INC ===
  // CIK: 320193 | Ticker: AAPL
  // XBRL FINANCIAL DATA:
  //   Revenue: $394.3B (2024-09-28)
  //   Net Income: $97.0B (2024-09-28)
  //   ...
  // LATEST FILING TEXT EXTRACT (10-K, filed 2024-11-01):
  //   [first 15,000 chars of filing text]
}
```

### Security & Safety

```typescript
const ALLOWED_HOSTS = ["sec.gov", "www.sec.gov", "efts.sec.gov", "data.sec.gov"];
const EDGAR_TIMEOUT_MS = 10000;

function isAllowedUrl(url: string): boolean {
  const parsed = new URL(url);
  return ALLOWED_HOSTS.some(h => parsed.hostname === h || parsed.hostname.endsWith(`.${h}`));
}

// Retry with exponential backoff for rate limiting (429)
async function fetchWithRetry(url: string, retries = 2): Promise<Response> {
  if (!isAllowedUrl(url)) throw new Error(`URL host not in allowlist`);
  // ... retry logic with 1s, 2s backoff on 429 ...
}
```

### Key Interfaces

```typescript
interface EdgarCompanyData {
  companyName: string;
  cik: string;
  ticker?: string;
  filings: EdgarFiling[];
  financials: EdgarFinancials;
  latestFilingUrl?: string;
  latestFilingText?: string;  // Up to 50,000 chars of 10-K text
  sources: string[];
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
```

---

## 4. Data Source 2: Financial Modeling Prep (FMP) — ESG & Executives

**File: `server/fmpClient.ts`** (195 lines)

### What It Is

FMP is a financial data API that provides ESG (Environmental, Social, Governance) risk scores, company profiles, and executive intelligence. It complements EDGAR — EDGAR gives us financial statements, FMP gives us ESG scores and verified executive names.

**Requires `FMP_API_KEY` environment variable.** If not set, FMP is silently skipped and the pipeline continues without it. Free tier: 250 requests per day.

### APIs Used

| API | Endpoint | What It Returns |
|-----|----------|-----------------|
| **Ticker Search** | `/v3/search?query={NAME}&limit=5` | Resolves company name → stock ticker symbol |
| **Company Profile** | `/v3/profile/{SYMBOL}` | CEO name, industry, sector, market cap, employees, headquarters, website, description |
| **Key Executives** | `/v3/key-executives/{SYMBOL}` | Up to 15+ executives: name, title, compensation, gender, year born |
| **ESG Risk Rating** | `/v4/esg-environmental-social-governance-data-ratings?symbol={SYMBOL}` | Overall ESG score, Environmental/Social/Governance sub-scores, risk category |

### How the Code Works

**Core fetch helper with error categorization:**

```typescript
const FMP_BASE = "https://financialmodelingprep.com/api";
const FMP_TIMEOUT_MS = 10000;

async function fmpFetch(path: string): Promise<any | null> {
  const apiKey = process.env.FMP_API_KEY;
  if (!apiKey) return null;  // Gracefully skip if no key

  const url = `${FMP_BASE}${path}${path.includes("?") ? "&" : "?"}apikey=${apiKey}`;

  const res = await fetch(url, { signal: controller.signal });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      console.warn(`[FMP] Authentication error (${res.status}) — check FMP_API_KEY`);
    } else if (res.status === 429) {
      console.warn("[FMP] Rate limit exceeded (429) — daily quota may be exhausted");
    }
    return null;
  }
  return await res.json();
}
```

**Main orchestration — 3 parallel API calls:**

```typescript
export async function researchFromFmp(companyName: string, ticker?: string): Promise<FmpCompanyData | null> {
  if (!getApiKey()) {
    console.log("[FMP] No FMP_API_KEY configured — skipping FMP enrichment");
    return null;
  }

  // Step 1: Resolve ticker (use EDGAR's if available, otherwise search FMP)
  let resolvedTicker = ticker || await searchFmpTicker(companyName);
  if (!resolvedTicker) return null;

  // Step 2: Fetch all 3 endpoints in parallel
  const [profile, executives, esg] = await Promise.all([
    fetchFmpProfile(resolvedTicker),    // /v3/profile/AAPL
    fetchFmpExecutives(resolvedTicker), // /v3/key-executives/AAPL
    fetchFmpEsg(resolvedTicker),        // /v4/esg-...-ratings?symbol=AAPL
  ]);

  return { profile, executives, esg, sources };
}
```

**Build AI context from FMP data:**

```typescript
export function buildFmpContext(data: FmpCompanyData): string {
  // Produces formatted sections like:
  //
  // COMPANY PROFILE (Source: Financial Modeling Prep):
  // - Full Name: Apple Inc.
  // - CEO: Tim Cook
  // - Sector: Technology / Industry: Consumer Electronics
  // - Market Cap: $3,440.2B
  //
  // KEY EXECUTIVES (Source: Financial Modeling Prep, verified):
  //   - Tim Cook: Chief Executive Officer (Compensation: $16.43M) [M]
  //   - Luca Maestri: Chief Financial Officer (Compensation: $9.12M) [M]
  //   - ...
  //
  // ESG RISK RATING (Source: Financial Modeling Prep, verified):
  // - Overall ESG Score: 72.5
  // - Environmental Score: 68.2
  // - Social Score: 74.1
  // - Governance Score: 78.3
  // - ESG Risk Rating: Low Risk
  //
  // IMPORTANT: Use these VERIFIED ESG scores — do NOT override with estimates.
}
```

### Key Interfaces

```typescript
interface FmpProfile {
  symbol: string;           // "AAPL"
  companyName: string;      // "Apple Inc."
  currency: string;         // "USD"
  description: string;      // Company description (500 chars used)
  ceo: string;              // "Mr. Timothy D. Cook"
  sector: string;           // "Technology"
  industry: string;         // "Consumer Electronics"
  country: string;          // "US"
  city: string;             // "Cupertino"
  state: string;            // "CA"
  website: string;          // "https://www.apple.com"
  image: string;            // Logo URL
  fullTimeEmployees: string; // "164000"
  mktCap: number;           // 3440200000000
}

interface FmpExecutive {
  name: string;             // "Mr. Timothy D. Cook"
  title: string;            // "Chief Executive Officer, Director"
  pay: number | null;       // 16425933
  currencyPay: string;      // "USD"
  gender: string;           // "M"
  yearBorn: number | null;  // 1960
  titleSince: number | null;
}

interface FmpEsgScore {
  symbol: string;           // "AAPL"
  cik: string;              // "0000320193"
  date: string;             // "2024-12-31"
  environmentalScore: number; // 68.2
  socialScore: number;      // 74.1
  governanceScore: number;  // 78.3
  ESGScore: number;         // 72.5
  ESGRiskRating: string;    // "Low Risk"
}
```

### FMP vs EDGAR — Complementary

| What | SEC EDGAR | FMP |
|------|-----------|-----|
| **Revenue, Net Income, Assets** | Primary verified source (XBRL) | Not used for financials |
| **Executive names & titles** | Not provided | Primary verified source |
| **Executive compensation** | Not directly available | Full compensation data |
| **ESG / Sustainability scores** | Not available | Primary verified source |
| **Company profile & description** | Partial (from filing text) | Full (sector, industry, logo, description) |
| **Cost** | Free, no key needed | Free tier: 250 req/day with API key |
| **Coverage** | US-listed + foreign filers only | Global (best for US equities) |

---

## 5. Data Source 3: Company Website Scraper

**File: `server/webScraper.ts`** (171 lines)

### When It Runs

Website scraping is the **fallback** — it only runs if EDGAR didn't return filing text. This avoids redundant scraping when we already have rich 10-K data.

### How It Works

**Step 1 — Infer company URLs from name:**

```typescript
function inferCompanyUrl(companyName: string): string[] {
  // "Acme Corporation Ltd." → cleaned: "acme"
  // Tries multiple URL patterns:
  return [
    `https://www.${slug}.com`,           // Homepage
    `https://${slug}.com`,               // Without www
    `https://www.${slugDash}.com`,       // Hyphenated
    `https://${slug}.com/about`,         // About page
    `https://www.${slug}.com/about-us`,
    `https://www.${slug}.com/investor-relations`,
    `https://www.${slug}.com/investors`,
    `https://www.${slug}.com/annual-report`,
  ];
}
```

**Step 2 — Fetch and clean HTML:**

```typescript
function stripHtml(html: string): string {
  // Remove: <style>, <script>, <nav>, <footer>, <header>
  // Strip all remaining HTML tags
  // Clean HTML entities (&nbsp; &amp; etc.)
  // Collapse whitespace
  // Prepend page title if found
  return cleanedText;
}
```

**Step 3 — Sequential fetching with early exit:**

```typescript
export async function scrapeCompanyWebsite(companyName: string) {
  const urls = inferCompanyUrl(companyName);

  // Try first 4 URLs, stop after 2 successful pages
  for (const url of urls.slice(0, 4)) {
    const result = await fetchPage(url);  // 15s timeout, browser-like User-Agent
    if (result.success) successfulPages.push(result);
    if (successfulPages.length >= 2) break;
    await new Promise(r => setTimeout(r, 500));  // Polite delay
  }

  // If nothing worked, try fallback URLs (investor-relations, annual-report)
  if (successfulPages.length === 0) {
    for (const url of urls.slice(4)) { /* ... */ }
  }

  return {
    pages: successfulPages,
    combinedText: successfulPages.map(p => `--- Source: ${p.url} ---\n${p.text}`).join("\n\n"),
    sources: successfulPages.map(p => `Company Website: ${p.url}`),
  };
}
```

### Text limits

- Per page: 30,000 characters max
- Per page in AI prompt: 15,000 characters max
- Minimum content threshold: 200 characters (shorter = treated as failed)

---

## 6. Data Source 4: Uploaded Documents (PDF)

**File: `server/routes.ts`** (upload endpoint) + **`server/whiteLabelWizard.ts`** (analysis function)

### How It Works

Users can upload PDF documents (annual reports, 10-K filings, strategy decks) in Step 2 of the wizard. These are processed in a second AI pass that refines the initial research.

**Upload endpoint parses PDFs:**

```typescript
// In server/routes.ts — POST /api/white-label/upload-documents
const pdfParse = require("pdf-parse");
const documentTexts = [];
for (const file of files) {
  const data = await pdfParse(file.buffer);
  documentTexts.push({ filename: file.originalname, text: data.text });
}
// Then calls analyzeUploadedDocuments()
```

**AI analysis follows a 4-phase extraction methodology:**

```typescript
const DOCUMENT_ANALYSIS_SYSTEM = `You are an expert corporate analyst...

PHASE 1 — VOICE OF LEADERSHIP EXTRACTION
- Scan for CEO/CFO direct quotes and strategic language
- Map statements to specific divisions/segments

PHASE 2 — KPI EXTRACTION & INFERENCE
- Extract revenue, profit, margin per division
- Industry-specific KPIs (Combined Ratio, ARPU, NPS, etc.)

PHASE 3 — OKR SYNTHESIS
- Convert leadership statements + KPIs into structured OKRs
- Each Key Result must be measurable with a specific target

PHASE 4 — RISK IDENTIFICATION
- Per division risks from risk factors section
- Regulatory, competition, macro-economic risks`;
```

The output replaces the initial research with more accurate data, correcting any AI-estimated figures.

---

## 7. AI Research Engine — Claude Synthesis

**File: `server/whiteLabelWizard.ts`** — `RESEARCH_PROMPT_TEMPLATE` + `researchCompany()`

### The Prompt

Claude receives a dynamically assembled prompt with all available context:

```
Base Prompt: RESEARCH_PROMPT_TEMPLATE
  "You are an elite corporate research analyst..."
  "Research {COMPANY} comprehensively..."
  "Return JSON with this EXACT structure: { companyName, divisions, projects, ... }"

+ EDGAR Context (if available):
  "=== VERIFIED SEC EDGAR DATA ==="
  "Use these EXACT figures — do NOT estimate."
  [Revenue: $394.3B, Net Income: $97.0B, ...]
  [15,000 chars of 10-K filing text]

+ FMP Context (if available):
  "=== VERIFIED FINANCIAL MODELING PREP DATA ==="
  "Use these VERIFIED executive names and ESG scores."
  [CEO: Tim Cook, CFO: Luca Maestri, ...]
  [ESG Score: 72.5, Environmental: 68.2, ...]

+ Website Context (if available):
  "=== COMPANY WEBSITE DATA ==="
  [Scraped text from company pages]

+ No-Data Warning (if no external sources):
  "Set confidence to 0.70 or lower."
  "Ask user to upload documents."
```

### AI Generation Rules

The prompt instructs Claude to generate:

| Category | Minimum | Details |
|----------|---------|---------|
| Divisions | 4-8 | Realistic business units reflecting actual company structure |
| KPIs per division | 3-5 | With prior-year, current-year, and target values |
| OKRs per division | 1-2 | Inferred from leadership priorities |
| Risks per division | 1-2 | With severity level and mitigation strategy |
| Projects | 21+ | Transformation projects mapped to divisions |
| Features per project | 2-4 | With story point estimates |
| Stories per feature | 2-3 | User stories with descriptions |
| Dependencies | 40%+ | At least 40% of projects must depend on other projects |
| Strategic Pillars | 3-5 | Named strategic plan with period and targets |
| Leadership Insights | 3-5 | CEO/CFO quotes with inferred OKRs |
| Climate Metrics | 3-5 | ESG ratings, carbon targets, sustainability data |
| Status Mix | Required | 60% active, 20% at-risk, 10% delayed, 10% completed |

### Data Priority Rules

1. **EDGAR financials** → must be used exactly as-is (no AI estimation)
2. **FMP ESG scores** → must be used exactly as-is for `sustainabilityData.esgRating`
3. **FMP executives** → must be used for CEO, CFO, and leadership names
4. **Website text** → primary factual source when EDGAR is unavailable
5. **AI training data** → last resort, with low confidence warning

---

## 8. The Template — Full ResearchResult Data Model

This is the complete TypeScript data model that the AI generates:

### ResearchResult (Top Level)

```typescript
interface ResearchResult {
  companyName: string;         // "Apple Inc."
  industry: string;            // "Technology"
  ticker?: string;             // "AAPL"
  headquarters: string;        // "Cupertino, California"
  ceo: string;                 // "Tim Cook"
  cfo: string;                 // "Luca Maestri"
  cro?: string;                // Chief Risk Officer (if applicable)
  employees: number;           // 164000
  revenue: string;             // "$394.3B"
  currency: string;            // "USD" (ISO 4217)
  locale: string;              // "en-US"
  fiscalYear: string;          // "FY2024"
  brandColors: {
    primary: string;           // "#000000"
    secondary: string;         // "#555555"
    accent: string;            // "#0071E3"
  };
  divisions: DivisionData[];
  strategicPlan: StrategicPlan;
  sustainabilityData: SustainabilityData;
  leadershipInsights: LeadershipInsight[];
  projects: ProjectData[];
  questions: ClarifyingQuestion[];
  dataSources: string[];       // ["SEC EDGAR (CIK 320193)", "FMP ESG Rating", ...]
  confidence: number;          // 0.0 to 1.0

  // Verified data attachments
  edgarData?: {
    cik: string;
    ticker?: string;
    filings: Array<{ form: string; filedDate: string; periodEnding: string; url: string }>;
    financials: Record<string, any>;
  };
  fmpData?: {
    ticker: string;
    esgScore?: number;
    environmentalScore?: number;
    socialScore?: number;
    governanceScore?: number;
    esgRiskRating?: string;
    esgDate?: string;
    executives: Array<{ name: string; title: string; pay: number | null; gender: string }>;
  };
  researchMethod?: {
    edgarAvailable: boolean;
    fmpAvailable: boolean;
    fmpEsgAvailable: boolean;
    fmpExecutivesAvailable: boolean;
    websiteScraped: boolean;
    documentsUploaded: boolean;
    needsUpload: boolean;
  };
}
```

### DivisionData (Business Units)

```typescript
interface DivisionData {
  id: string;                  // "div-services" → stored as "${configId}-div-services"
  name: string;                // "Services"
  head: string;                // "Eddy Cue"
  revenue: string;             // "$85.2B"
  revenueLastYear?: string;    // "$78.1B"
  yoyChange?: string;          // "+9.1%"
  description: string;         // "Digital content and services..."
  color: string;               // "#FF6B35"

  kpis: Array<{
    name: string;              // "Services Revenue"
    value2023?: string;        // "$78.1B"
    value2024: string;         // "$85.2B"
    target2025?: string;       // "$95.0B"
    unit: string;              // "USD"
    trend: "up" | "down" | "stable";
    status: "on-track" | "at-risk" | "delayed";
    source?: string;           // "SEC Filing (10-K 2024-11-01)" or "AI Estimate"
  }>;

  okrs: Array<{
    objective: string;         // "Accelerate services ecosystem growth"
    keyResults: string[];      // ["Reach 1B paid subscribers", "Launch 3 new services"]
    owner: string;             // "Eddy Cue"
    dueDate?: string;          // "2025-12-31"
    sourceQuote?: string;      // "As Tim Cook stated in the Q4 earnings call..."
  }>;

  risks: Array<{
    type: string;              // "Regulatory"
    level: "high" | "medium" | "low";
    description: string;       // "EU Digital Markets Act compliance..."
    mitigation: string;        // "Dedicated compliance team..."
  }>;
}
```

### ProjectData (Transformation Projects)

```typescript
interface ProjectData {
  id: string;                  // "proj-ai-platform" → stored as "${configId}-proj-ai-platform"
  name: string;                // "Enterprise AI Platform"
  description: string;         // "Build unified AI/ML platform..."
  divisionId: string;          // "div-services" → scoped in DB
  status: string;              // "active" | "at-risk" | "delayed" | "completed"
  priority: string;            // "critical" | "high" | "medium" | "low"
  budgetTotal: string;         // "450"
  budgetUnit: string;          // "$m"
  startDate: string;           // "2025-01-15"
  endDate: string;             // "2026-06-30"
  dependsOn: string[];         // ["proj-data-lake", "proj-cloud-migration"]

  features: Array<{
    name: string;              // "Model Training Pipeline"
    description: string;
    storyPoints: string;       // "21"
    stories: Array<{
      name: string;            // "As a data scientist, I want to..."
      description: string;
      storyPoints: string;     // "8"
    }>;
  }>;
}
```

### Other Template Sections

```typescript
interface StrategicPlan {
  name: string;                // "Vision 2027"
  period: string;              // "2025-2027"
  pillars: Array<{
    name: string;              // "AI-First Transformation"
    description: string;
    targets: string[];         // ["$500B revenue by 2027"]
  }>;
  financialTargets: Record<string, string>;
}

interface SustainabilityData {
  esgRating?: string;          // "Low Risk (Score: 72.5/100, E:68.2 S:74.1 G:78.3)"
  carbonTargets?: string[];    // ["Carbon neutral operations by 2030"]
  climateMetrics?: Array<{
    name: string;              // "Scope 1 & 2 Emissions"
    value: string;             // "22.3"
    unit: string;              // "MtCO2e"
    target?: string;           // "0"
  }>;
}

interface LeadershipInsight {
  leader: string;              // "Tim Cook"
  role: string;                // "CEO"
  quote: string;               // "We believe AI will transform..."
  inferredOKR?: string;        // "Achieve $10B in AI revenue by 2027"
  source?: string;             // "Q4 2024 Earnings Call"
}
```

---

## 9. Applying the Template — Database Transaction

**File: `server/whiteLabelWizard.ts`** — `applyWhiteLabel()`

When the user clicks "Approve & Apply", the system runs a single atomic database transaction that:

1. **Deletes** all existing data for this configId (scoped — doesn't touch other configs)
2. **Inserts** all new data from the AI research result
3. **Updates** the `white_label_configs` record to `status: "applied"`
4. **Invalidates** the config cache so all future API calls use this data

### What Gets Created

```typescript
await db.transaction(async (tx) => {
  // Scoped delete — only removes THIS config's data
  await tx.delete(dependencies).where(eq(dependencies.configId, configId));
  await tx.delete(tasks).where(eq(tasks.configId, configId));
  await tx.delete(stories).where(eq(stories.configId, configId));
  await tx.delete(features).where(eq(features.configId, configId));
  // ... 18 more tables ...

  // Insert company overview
  await tx.insert(companyOverview).values({
    configId,
    companyName: research.companyName,
    employees: research.employees,
    ceo: research.ceo,
    cfo: research.cfo,
  });

  // Insert divisions with scoped IDs
  for (const div of research.divisions) {
    const scopedDivId = `${configId}-${div.id}`;  // "abc123-div-services"
    await tx.insert(divisions).values({ id: scopedDivId, configId, name: div.name, ... });

    // Insert KPIs per division
    for (const kpi of div.kpis) {
      await tx.insert(divisionKpis).values({ configId, divisionId: scopedDivId, ... });
    }

    // Insert OKRs per division
    for (const okr of div.okrs) {
      await tx.insert(divisionOkrs).values({ configId, divisionId: scopedDivId, ... });
    }

    // Insert risks per division
    for (const risk of div.risks) {
      await tx.insert(divisionRisks).values({ configId, divisionId: scopedDivId, ... });
    }
  }

  // Insert projects → features → stories (3-level hierarchy)
  for (const proj of research.projects) {
    const projectId = `${configId}-${proj.id}`;
    await tx.insert(projects).values({ id: projectId, configId, ... });

    for (const feat of proj.features) {
      const featureId = `${projectId}-feat-${i}`;
      await tx.insert(features).values({ id: featureId, configId, projectId, ... });

      for (const story of feat.stories) {
        const storyId = `${featureId}-story-${j}`;
        await tx.insert(stories).values({ id: storyId, configId, featureId, projectId, ... });
      }
    }
  }

  // Insert project dependencies
  for (const proj of research.projects) {
    for (const depId of proj.dependsOn) {
      await tx.insert(dependencies).values({ configId, projectId: proj.id, ... });
    }
  }

  // Insert climate metrics from sustainability data
  for (const metric of research.sustainabilityData.climateMetrics) {
    await tx.insert(climateMetrics).values({ configId, metricName: metric.name, ... });
  }

  // Insert 5 standard enterprise risk categories
  for (const cat of ["Market", "Operational", "Regulatory", "Technology", "Climate"]) {
    await tx.insert(enterpriseRiskCategories).values({ id: `${configId}-rc-${cat}`, configId, ... });
    await tx.insert(enterpriseRisks).values({ configId, categoryId: `${configId}-rc-${cat}`, ... });
  }

  // Mark config as applied
  await tx.update(whiteLabelConfigs).set({ status: "applied", appliedAt: new Date() });
});

invalidateConfigCache();  // Force all API calls to use new data
```

---

## 10. Multi-Tenant Data Segmentation

### The Problem

When demoing the platform to different clients, each client must see only their own data. The default Unipol seed data must remain intact and accessible.

### The Solution: configId Column

Every data table has a `configId` column that tags which client owns that row:

```
configId = "default"     → Unipol seed data (always preserved)
configId = "abc-123"     → Apple Inc. data
configId = "def-456"     → JPMorgan data
configId = "ghi-789"     → Toyota data
```

### Active Config Resolution

```typescript
// server/storage.ts
let cachedConfigId: string | null = null;
let cachedConfigIdTime = 0;
const CONFIG_CACHE_MS = 5000;  // 5-second cache

export async function getActiveConfigId(): Promise<string> {
  if (cachedConfigId && (Date.now() - cachedConfigIdTime) < CONFIG_CACHE_MS) {
    return cachedConfigId;  // Return cached value
  }

  const result = await db.select({ id: whiteLabelConfigs.id })
    .from(whiteLabelConfigs)
    .where(isNotNull(whiteLabelConfigs.appliedAt))
    .orderBy(desc(whiteLabelConfigs.appliedAt))
    .limit(1);

  cachedConfigId = result.length > 0 ? result[0].id : "default";
  cachedConfigIdTime = Date.now();
  return cachedConfigId;
}

export function invalidateConfigCache() {
  cachedConfigId = null;
  cachedConfigIdTime = 0;
}
```

### Every Query is Scoped

```typescript
// All storage methods filter by active configId:
async getProjects(): Promise<Project[]> {
  const cfgId = await getActiveConfigId();
  return await db.select().from(projects).where(eq(projects.configId, cfgId));
}
```

### Client Switching

```
POST /api/white-label/switch/abc-123
  → If already applied: just update appliedAt timestamp (instant switch)
  → If first time: run full applyWhiteLabel() pipeline

POST /api/white-label/switch/default
  → Clear all appliedAt timestamps
  → Dashboard reverts to Unipol seed data
```

### ID Namespacing

All entity IDs are prefixed with configId to prevent cross-tenant primary key collisions:

```
Unipol:   "default-div-1", "default-proj-1"
Apple:    "abc123-div-services", "abc123-proj-ai-platform"
JPMorgan: "def456-div-ib", "def456-proj-risk-engine"
```

---

## 11. Database Tables Affected

### 30 Tables with configId Column

| Category | Tables |
|----------|--------|
| **Company** | `company_overview` |
| **Organizational** | `divisions`, `division_kpis`, `division_okrs`, `division_risks` |
| **Projects** | `projects`, `features`, `stories`, `tasks`, `dependencies`, `milestones`, `resources`, `project_financials`, `project_metrics` |
| **SAFe Hierarchy** | `portfolios`, `value_streams`, `arts`, `teams`, `program_increments`, `epics`, `capabilities`, `sprints`, `strategic_themes` |
| **OKRs & KPIs** | `okrs`, `key_results`, `kpis` |
| **Risk & Compliance** | `risks`, `enterprise_risk_categories`, `enterprise_risks` |
| **Sustainability** | `climate_metrics` |
| **Intelligence** | `alerts`, `benchmarks` |

### Tables NOT Segmented (shared across all clients)

| Table | Reason |
|-------|--------|
| `users` | User accounts are global |
| `white_label_configs` | Meta-table for configs themselves |
| `app_config` | Global application settings |
| `dashboard_widgets` | Widget layout is global |
| `notifications` | User notifications are global |
| `chat_messages` | AI chat history is global |
| `agent_activity_log` | Agent simulation logs are global |
| `source_systems`, `mcp_adapters`, `field_mappings` | MCP integration config is global |

---

## 12. API Endpoints

### White-Label Wizard Endpoints

| Method | Endpoint | Purpose |
|--------|----------|---------|
| `POST` | `/api/white-label/research` | Start AI research — runs EDGAR → FMP → Website → Claude pipeline |
| `POST` | `/api/white-label/upload-documents` | Upload and analyze PDFs for research refinement |
| `PATCH` | `/api/white-label/config/:id` | Update config metadata (colors, currency, etc.) |
| `POST` | `/api/white-label/apply/:id` | Generate and insert all data for a config |
| `POST` | `/api/white-label/switch/:id` | Switch active config (instant if already applied) |
| `POST` | `/api/white-label/switch/default` | Revert to Unipol seed data |
| `GET` | `/api/white-label/active` | Get the currently active white-label config |
| `GET` | `/api/white-label/configs` | List all saved white-label configs |

### Example Flows

**Research a company:**
```
POST /api/white-label/research
Body: { "companyName": "Apple Inc." }

Response: {
  "configId": "abc-123-def",
  "research": { ...full ResearchResult... },
  "researchMethod": {
    "edgarAvailable": true,
    "fmpAvailable": true,
    "fmpEsgAvailable": true,
    "fmpExecutivesAvailable": true,
    "websiteScraped": false,
    "documentsUploaded": false,
    "needsUpload": false
  }
}
```

**Switch to a client:**
```
POST /api/white-label/switch/abc-123-def

Response (instant — already applied):
{ "success": true, "message": "Switched to Apple Inc." }

Response (first time):
{ "success": true, "message": "Created 6 divisions, 24 KPIs, 12 OKRs, 21 projects..." }
```

---

## 13. Wizard UI — Step by Step

**File: `client/src/pages/WhiteLabelWizardPage.tsx`**

### Visual Design

- Dark gradient background (`slate-950` → `slate-900`)
- Semi-transparent cards (`bg-slate-800/50`) with thin borders
- Framer Motion animations for step transitions
- Progress stepper showing completed/current/upcoming steps

### Step 0 — Select or Create

- Search bar to find existing dashboards by name
- "New Client" button to start from scratch
- Lists **Ready Dashboards** (applied) and **In Progress** (researched but not applied)
- Clicking an existing dashboard instantly activates it

### Step 1 — Company Identity

- Company name input field
- Logo upload with drag-and-drop and preview
- "Start AI Research" button triggers the pipeline

### Step 2 — Document Upload (Optional)

- Drag-and-drop zone for PDF files
- File list with size display and removal
- Parsed text is fed to Claude for refinement

### Step 3 — AI Research Review (6 Tabs)

| Tab | What It Shows |
|-----|---------------|
| **Strategy** | Strategic plan name, period, pillars with targets, financial targets |
| **Divisions** | Business units with revenue, head, KPIs (with source badges), OKRs, risks |
| **Leadership** | CEO/CFO quotes, inferred OKRs, source attribution |
| **Projects** | Full project list with budgets, timelines, dependencies, features, stories |
| **Data Sources** | EDGAR filings + XBRL financials (emerald), FMP ESG + executives (violet), website sources (blue), confidence indicator |
| **Questions** | AI-generated clarifying questions with text areas for user answers |

### Data Sources Tab — Detail

**When EDGAR data is available (emerald theme):**
- CIK number and ticker
- List of filings with dates and links to SEC.gov
- Grid of XBRL financial values marked "Verified"

**When FMP data is available (violet theme):**
- ESG Score dashboard — 4 cards: Overall, Environmental, Social, Governance
- ESG Risk Rating category
- Scrollable executive list with titles and compensation

**When no verified data (amber warning):**
- "Financial figures are AI-estimated from public sources"
- Prompt to upload documents

### Step 4 — Approve & Confirm

- Summary checklist: divisions, KPIs, OKRs, projects count
- Data provenance summary
- "Approve & Apply" button

### Step 5 — Building Dashboard

- Animated progress bar with status messages
- "Go to Dashboard" button when complete

---

## 14. Complete Source Code Reference

| File | Lines | Purpose |
|------|-------|---------|
| `server/whiteLabelWizard.ts` | 859 | Core research pipeline, AI prompts, `researchCompany()`, `analyzeUploadedDocuments()`, `applyWhiteLabel()` transaction |
| `server/edgarClient.ts` | 395 | SEC EDGAR: search filings, fetch XBRL financials, download filing text, build context for AI |
| `server/fmpClient.ts` | 195 | FMP: ticker search, company profile, key executives, ESG ratings, build context for AI |
| `server/webScraper.ts` | 171 | Website scraper: URL inference, HTML fetch/strip, build context for AI |
| `server/storage.ts` | 3154 | `getActiveConfigId()`, `invalidateConfigCache()`, all configId-scoped database queries |
| `server/portfolioData.ts` | — | Portfolio aggregation endpoint — also scoped by configId |
| `server/agentSimulation.ts` | — | Agent simulation — risk rotation scoped by configId |
| `server/routes.ts` | — | API endpoints: research, upload-documents, apply, switch, configs, active |
| `shared/schema.ts` | — | All 30+ table definitions with `configId` column |
| `client/src/pages/WhiteLabelWizardPage.tsx` | 1733 | Full wizard UI: 6 steps, search/select, research review with 6 tabs, data sources display |
| `client/src/lib/currency-context.tsx` | — | Dynamic currency/locale context from active config |
| `client/src/lib/formatters.ts` | — | Dynamic currency symbol formatting |
| `client/src/components/UnipolLogo.tsx` | — | Dynamic logo component (reads from active config) |

---

## 15. Environment Variables

| Variable | Required | Purpose | Default |
|----------|----------|---------|---------|
| `ANTHROPIC_API_KEY` | Yes | API key for Claude AI research | — |
| `DATABASE_URL` | Yes | PostgreSQL connection string | — |
| `EDGAR_USER_AGENT` | No | SEC EDGAR User-Agent header (must include contact email per SEC policy) | `"UnipolDashboard/1.0 (enterprise-dashboard@example.com)"` |
| `FMP_API_KEY` | No | Financial Modeling Prep API key — enables ESG scores, executive data, company profiles. Free tier: 250 req/day. If not set, FMP is silently skipped. | — |
