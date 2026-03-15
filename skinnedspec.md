# Skinned Dashboard Wizard — Technical Specification

## Executive Summary

The Skinned Dashboard Wizard is a white-label onboarding system that can take any company name and automatically rebuild the entire Enterprise Transformation Dashboard for that client. It combines SEC EDGAR verified financial data, company website scraping, and AI-powered research to generate a complete corporate profile — including divisions, KPIs, OKRs, strategic projects, sustainability metrics, and enterprise risks — all in under 60 seconds.

The system supports multiple client configurations simultaneously with full data isolation, allowing instant switching between clients for demo purposes without any cross-contamination of data.

---

## Table of Contents

1. [The Skinning Process — End to End](#1-the-skinning-process--end-to-end)
2. [Research Pipeline — Data Gathering](#2-research-pipeline--data-gathering)
3. [SEC EDGAR Integration](#3-sec-edgar-integration)
4. [Website Scraping Fallback](#4-website-scraping-fallback)
5. [AI Research & Template Generation](#5-ai-research--template-generation)
6. [The Template — Full Data Model](#6-the-template--full-data-model)
7. [Data Segmentation — Multi-Tenant Architecture](#7-data-segmentation--multi-tenant-architecture)
8. [Database Schema & Tables Affected](#8-database-schema--tables-affected)
9. [API Endpoints](#9-api-endpoints)
10. [Wizard UI — Step by Step](#10-wizard-ui--step-by-step)
11. [Key Files Reference](#11-key-files-reference)

---

## 1. The Skinning Process — End to End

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

| Step | User Action | System Action |
|------|-------------|---------------|
| **0 — Select** | Search existing dashboards or click "New Client" | Queries `white_label_configs` table for existing configurations |
| **1 — Company** | Enter company name, optionally upload logo | Stores basic info, prepares for research |
| **2 — Documents** | Upload annual reports, 10-K filings, strategy decks (optional) | Parses PDFs using `pdf-parse`, extracts text for AI context |
| **3 — AI Research** | Review findings across 6 tabs (Strategy, Divisions, Leadership, Projects, Data Sources, Questions) | Runs the full research pipeline: EDGAR → Website → AI synthesis |
| **4 — Approve** | Review summary, confirm creation counts | Final validation before database writes |
| **5 — Apply** | Watch progress bar | Atomic database transaction: scoped delete + insert all data for this configId |

---

## 2. Research Pipeline — Data Gathering

The research pipeline uses a **fallback chain** to maximize data quality and verified provenance:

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
  → UI shows "Low Confidence" warning
  → User is prompted to upload documents for better accuracy
```

### Research Method Tracking

Every research result includes a `researchMethod` field that records exactly which sources contributed:

```typescript
researchMethod: {
  edgarAvailable: boolean;          // Did SEC EDGAR return filings?
  websiteScraped: boolean;          // Did we successfully scrape the company website?
  documentsUploaded: boolean;       // Did the user upload PDFs?
  needsUpload: boolean;             // Should we prompt for uploads? (true when no external data)
  fmpAvailable: boolean;            // Did FMP return any data?
  fmpEsgAvailable: boolean;         // Did FMP return ESG scores?
  fmpExecutivesAvailable: boolean;  // Did FMP return executive data?
}
```

---

## 3. SEC EDGAR Integration

### Overview

For US-listed companies (and foreign filers with SEC registrations), the system queries SEC EDGAR APIs to retrieve **verified financial data** with full provenance back to official SEC.gov filings.

### APIs Used

| API | Endpoint | Purpose |
|-----|----------|---------|
| **Full-Text Search** | `efts.sec.gov/LATEST/search-index?q={company}` | Find 10-K and 20-F filings by company name |
| **XBRL Company Facts** | `data.sec.gov/api/xbrl/companyfacts/CIK{cik}.json` | Structured financial data (revenue, net income, assets, EPS, etc.) |
| **Filing Documents** | `sec.gov/Archives/edgar/data/{cik}/{accession}/...` | Full text of 10-K filings for leadership quotes and risk factors |

### EDGAR Data Flow

```
Company Name
    │
    ▼
┌─────────────────────────────┐
│ 1. Full-Text Search API     │  Search for "Apple Inc" in EDGAR
│    efts.sec.gov             │  Returns: CIK, ticker, filing list
└─────────────┬───────────────┘
              │
              ▼
┌─────────────────────────────┐
│ 2. XBRL Company Facts API   │  Fetch structured financials
│    data.sec.gov/api/xbrl    │  Returns: Revenue, Net Income, Assets,
│                             │  Equity, Debt, EPS, Employee Count
└─────────────┬───────────────┘
              │
              ▼
┌─────────────────────────────┐
│ 3. Filing Document Fetch     │  Download latest 10-K text
│    sec.gov/Archives         │  Extract: First 50,000 chars of
│                             │  filing text for AI context
└─────────────┬───────────────┘
              │
              ▼
┌─────────────────────────────┐
│ 4. Inject into AI Prompt     │  "The following are VERIFIED
│                             │  financial figures from SEC EDGAR.
│                             │  Use these EXACT numbers..."
└─────────────────────────────┘
```

### What EDGAR Provides

| Financial Metric | XBRL Concept | Example |
|-----------------|-------------|---------|
| Revenue | `us-gaap:Revenues`, `us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax` | $394.3B |
| Net Income | `us-gaap:NetIncomeLoss` | $97.0B |
| Total Assets | `us-gaap:Assets` | $352.6B |
| Stockholders' Equity | `us-gaap:StockholdersEquity` | $62.1B |
| Long-Term Debt | `us-gaap:LongTermDebt` | $98.1B |
| EPS (Basic) | `us-gaap:EarningsPerShareBasic` | $6.42 |
| EPS (Diluted) | `us-gaap:EarningsPerShareDiluted` | $6.13 |
| Employee Count | `dei:EntityNumberOfEmployees` | 164,000 |

### Security Measures

- **URL Allowlist**: Only `sec.gov` and `data.sec.gov` domains are permitted
- **10-second Timeout**: All EDGAR requests time out after 10 seconds to prevent hanging
- **Rate Limiting**: SEC requires a `User-Agent` header with contact email (configurable via `EDGAR_USER_AGENT` env var)
- **Response Size Limit**: Filing text is capped at 50,000 characters

### UI Indicators

When EDGAR data is available, the UI shows:
- **"SEC EDGAR Verified" badge** on the research results page
- **Filing links** that open directly on SEC.gov
- **"SEC" tags** on individual KPIs that came from verified XBRL data
- **Data Sources tab** with a dedicated EDGAR section showing CIK, ticker, filings list, and financial values

---

## 3b. Financial Modeling Prep (FMP) Integration

### Overview

FMP provides three complementary data sources that enhance the research pipeline — ESG risk scores, company profiles, and detailed executive intelligence. FMP runs in parallel with EDGAR and is fully optional: if no `FMP_API_KEY` is configured, this step is silently skipped.

### APIs Used

| API | Endpoint | Purpose | Free Tier Limit |
|-----|----------|---------|-----------------|
| **Company Profile** | `/v3/profile/{SYMBOL}` | CEO, industry, market cap, description, logo, headquarters | 250 req/day |
| **Key Executives** | `/v3/key-executives/{SYMBOL}` | Full C-suite with titles, compensation, gender, year of birth | 250 req/day |
| **ESG Risk Rating** | `/v4/esg-environmental-social-governance-data-ratings?symbol={SYMBOL}` | Composite ESG score + E/S/G sub-scores + risk rating | 250 req/day |
| **Ticker Search** | `/v3/search?query={NAME}` | Resolve company name → stock ticker | 250 req/day |

### FMP Data Flow

```
Company Name (or EDGAR ticker if already known)
    │
    ▼
┌─────────────────────────────┐
│ 1. Ticker Resolution         │  If no ticker from EDGAR, search FMP
│    /v3/search               │  Returns: AAPL, MSFT, etc.
└─────────────┬───────────────┘
              │
              ▼ (3 parallel requests)
┌─────────────────────────────┐
│ 2a. Company Profile          │  Verified: CEO, sector, market cap,
│     /v3/profile/{SYMBOL}    │  headquarters, employees, description
├─────────────────────────────┤
│ 2b. Key Executives           │  Verified: 10-15 executives with
│     /v3/key-executives      │  titles, compensation, gender
├─────────────────────────────┤
│ 2c. ESG Risk Rating          │  Verified: Overall ESG score,
│     /v4/esg-...-ratings     │  Environmental, Social, Governance
│                             │  sub-scores + risk category
└─────────────┬───────────────┘
              │
              ▼
┌─────────────────────────────┐
│ 3. Inject into AI Prompt     │  "Use these VERIFIED executive names
│                             │  and ESG scores — do NOT estimate."
└─────────────────────────────┘
```

### What FMP Provides

| Data Point | Source | How It's Used |
|-----------|--------|---------------|
| CEO, CFO names | Company Profile | Populates `ceo`, `cfo` fields with verified names |
| Industry, Sector | Company Profile | Accurate `industry` classification |
| Market Cap | Company Profile | Revenue context for AI research |
| Full C-suite list | Key Executives | Up to 15 executives with titles and compensation |
| Executive compensation | Key Executives | Referenced in `leadershipInsights` |
| Overall ESG Score | ESG Rating | Direct → `sustainabilityData.esgRating` |
| Environmental Score | ESG Rating | Shown in Data Sources tab |
| Social Score | ESG Rating | Shown in Data Sources tab |
| Governance Score | ESG Rating | Shown in Data Sources tab |
| ESG Risk Rating | ESG Rating | "Low Risk", "Medium Risk", etc. |

### FMP vs EDGAR — Complementary, Not Competing

| Aspect | SEC EDGAR | FMP |
|--------|-----------|-----|
| **Financial Statements** | Primary source (XBRL verified) | Not used for financials |
| **Executive Names** | Not provided | Primary source (verified) |
| **ESG Scores** | Not available | Primary source (verified) |
| **Company Profile** | Partial (from filings) | Full (description, sector, logo) |
| **Availability** | US-listed only | Global (but best for US equities) |
| **Cost** | Free (no key needed) | Free tier: 250 req/day with API key |

### UI Indicators

When FMP data is available, the Data Sources tab shows:
- **"Financial Modeling Prep — Market Intelligence" section** in violet theme
- **ESG Score dashboard** with 4 cards: Overall, Environmental, Social, Governance
- **Executive list** with titles, compensation, and gender
- **"FMP VERIFIED" badges** on individual data source entries
- All FMP-sourced data points are color-coded violet (vs. emerald for EDGAR)

---

## 4. Website Scraping Fallback

When EDGAR has no data (private companies, non-US companies, startups), the system attempts to scrape the company's website for context.

### URL Inference Logic

The system cleans the company name and tries multiple URL patterns:

```
Input: "Acme Corporation Ltd."
Cleaned: "acme"

Attempted URLs (in order):
  1. https://www.acme.com
  2. https://acme.com
  3. https://www.acme.com/about
  4. https://www.acme.com/investor-relations
```

### Scraping Process

1. **Fetch HTML** with a browser-like User-Agent string
2. **Strip tags** — remove `<script>`, `<style>`, `<nav>`, `<footer>` elements
3. **Extract text** — clean whitespace, limit to ~30,000 characters
4. **Pass to AI** — the scraped text is injected into the Claude prompt as additional context

### When No External Data is Found

If both EDGAR and website scraping fail:
- The AI still generates a research result using its training data
- The `confidence` score is set lower
- The UI shows a **warning banner**: "Financial figures are AI-estimated from public sources"
- The user is prompted to **upload documents** (annual reports, financial filings) for better accuracy

---

## 5. AI Research & Template Generation

### The AI's Role

The system uses **Anthropic's Claude** (claude-3-5-sonnet) to synthesize all gathered data into a structured enterprise model. The AI is prompted to act as an "elite corporate research analyst" and generate a complete `ResearchResult` JSON object.

### Prompt Assembly

The prompt is built dynamically based on available data:

```
┌──────────────────────────────────────┐
│ RESEARCH_PROMPT_TEMPLATE             │
│                                      │
│ "You are researching {companyName}." │
│                                      │
│ + EDGAR Financial Context (if any)   │
│   "VERIFIED revenue: $394.3B..."     │
│                                      │
│ + Website Text (if any)              │
│   "From their website: ..."         │
│                                      │
│ + Uploaded Document Text (if any)    │
│   "From their annual report: ..."   │
│                                      │
│ "Generate a complete ResearchResult  │
│  JSON with divisions, projects,      │
│  KPIs, OKRs, risks, and more."      │
└──────────────────────────────────────┘
```

### AI Generation Requirements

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
| Leadership Insights | 2-4 | CEO/CFO quotes with inferred OKRs |
| Climate Metrics | 3-5 | ESG ratings, carbon targets, sustainability data |

### EDGAR Data Priority

When EDGAR data is available, the prompt explicitly instructs the AI:
> "The following are VERIFIED financial figures from SEC EDGAR XBRL filings. You MUST use these exact numbers rather than estimating. Tag any KPI sourced from EDGAR with source: 'SEC EDGAR'."

---

## 6. The Template — Full Data Model

The `ResearchResult` is the core template structure that the AI generates. Here is the complete data model:

### ResearchResult (Top Level)

```typescript
interface ResearchResult {
  // Company Identity
  companyName: string;         // "Apple Inc."
  industry: string;            // "Technology"
  ticker?: string;             // "AAPL"
  headquarters: string;        // "Cupertino, California"
  
  // Leadership
  ceo: string;                 // "Tim Cook"
  cfo: string;                 // "Luca Maestri"
  cro?: string;                // Chief Risk Officer (if applicable)
  
  // Financials
  employees: number;           // 164000
  revenue: string;             // "$394.3B"
  currency: string;            // "USD"
  locale: string;              // "en-US"
  fiscalYear: string;          // "FY2024"
  
  // Branding
  brandColors: {
    primary: string;           // "#000000"
    secondary: string;         // "#555555"
    accent: string;            // "#0071E3"
  };
  
  // Core Data (see below for sub-structures)
  divisions: DivisionData[];
  strategicPlan: StrategicPlan;
  sustainabilityData: SustainabilityData;
  leadershipInsights: LeadershipInsight[];
  projects: ProjectData[];
  questions: ClarifyingQuestion[];
  
  // Provenance
  dataSources: string[];       // ["SEC EDGAR 10-K", "company website", "uploaded: annual-report.pdf"]
  confidence: number;          // 0.0 to 1.0
  
  // EDGAR-specific (populated when available)
  edgarData?: {
    cik: string;               // "0000320193"
    ticker?: string;           // "AAPL"
    filings: EdgarFiling[];
    financials: Record<string, any>;
  };
  
  // FMP-specific (populated when FMP_API_KEY is set and ticker resolves)
  fmpData?: {
    ticker: string;            // "AAPL"
    esgScore?: number;         // 72.5
    environmentalScore?: number; // 68.2
    socialScore?: number;      // 74.1
    governanceScore?: number;  // 78.3
    esgRiskRating?: string;    // "Low Risk"
    esgDate?: string;          // "2024-12-31"
    executives: Array<{        // Up to 15 C-suite members
      name: string;            // "Tim Cook"
      title: string;           // "Chief Executive Officer"
      pay: number | null;      // 16425933
      gender: string;          // "M"
    }>;
  };
  
  // Research method tracking
  researchMethod?: {
    edgarAvailable: boolean;
    websiteScraped: boolean;
    documentsUploaded: boolean;
    needsUpload: boolean;
    fmpAvailable: boolean;            // Did FMP return any data?
    fmpEsgAvailable: boolean;         // Did FMP return ESG scores?
    fmpExecutivesAvailable: boolean;  // Did FMP return executive data?
  };
}
```

### DivisionData (Business Units)

```typescript
interface DivisionData {
  id: string;                  // "div-services" (scoped to configId-div-services in DB)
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
    source?: string;           // "SEC EDGAR" or "AI Estimate"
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
  id: string;                  // "proj-ai-platform" (scoped in DB)
  name: string;                // "Enterprise AI Platform"
  description: string;         // "Build unified AI/ML platform..."
  divisionId: string;          // "div-services" (scoped in DB)
  status: string;              // "active"
  priority: string;            // "high"
  budgetTotal: string;         // "450"
  budgetUnit: string;          // "$m"
  startDate: string;           // "2025-01-15"
  endDate: string;             // "2026-06-30"
  dependsOn: string[];         // ["proj-data-lake", "proj-cloud-migration"]
  
  features: Array<{
    name: string;              // "Model Training Pipeline"
    description: string;       // "Automated ML model training..."
    storyPoints: string;       // "21"
    stories: Array<{
      name: string;            // "As a data scientist, I want to..."
      description: string;
      storyPoints: string;     // "8"
    }>;
  }>;
}
```

### Additional Template Sections

```typescript
interface StrategicPlan {
  name: string;                // "Vision 2027"
  period: string;              // "2025-2027"
  pillars: Array<{
    name: string;              // "AI-First Transformation"
    description: string;
    targets: string[];         // ["$500B revenue by 2027", "50% AI-driven services"]
  }>;
  financialTargets: Record<string, string>;  // { "Revenue": "$500B", "Margin": "32%" }
}

interface SustainabilityData {
  esgRating?: string;          // "AA"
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
  inferredOKR?: string;        // "Achieve $10B in AI-related revenue by 2027"
  source?: string;             // "Q4 2024 Earnings Call"
}
```

---

## 7. Data Segmentation — Multi-Tenant Architecture

### The Problem

When demoing the platform to different clients, each client needs to see their own data without any trace of other clients' information. The default Unipol seed data must also be preserved and accessible.

### The Solution: configId-Based Segmentation

Every data table has a `configId` column that tags which client configuration owns that row:

```
┌─────────────────────────────────────────────────┐
│                   Database                       │
│                                                  │
│  configId = "default"     → Unipol seed data    │
│  configId = "abc-123"     → Apple Inc. data     │
│  configId = "def-456"     → JPMorgan data       │
│  configId = "ghi-789"     → Toyota data         │
│                                                  │
│  All queries filter: WHERE config_id = ?         │
└─────────────────────────────────────────────────┘
```

### How It Works

#### 1. Active Config Resolution

```typescript
// server/storage.ts
async function getActiveConfigId(): Promise<string> {
  // Check cache first (5-second TTL)
  if (cachedConfigId && (Date.now() - cachedConfigIdTime) < 5000) {
    return cachedConfigId;
  }
  
  // Look up the most recently applied white-label config
  const result = await db.select({ id: whiteLabelConfigs.id })
    .from(whiteLabelConfigs)
    .where(isNotNull(whiteLabelConfigs.appliedAt))
    .orderBy(desc(whiteLabelConfigs.appliedAt))
    .limit(1);
  
  // Return config ID or "default" if none active
  return result.length > 0 ? result[0].id : "default";
}
```

#### 2. Every Query Is Scoped

```typescript
// Before (old — returns ALL data, any client):
async getProjects(): Promise<Project[]> {
  return await db.select().from(projects);
}

// After (new — returns only active client's data):
async getProjects(): Promise<Project[]> {
  const cfgId = await getActiveConfigId();
  return await db.select().from(projects).where(eq(projects.configId, cfgId));
}
```

#### 3. Scoped Deletes & Inserts

When applying a white-label config, the system only deletes/inserts rows for that specific configId:

```typescript
// Old (DANGEROUS — deletes ALL data including seed):
await tx.delete(projects);

// New (SAFE — only deletes this client's data):
await tx.delete(projects).where(eq(projects.configId, configId));

// All inserts include configId:
await tx.insert(projects).values({
  id: `${configId}-${proj.id}`,  // Scoped ID prevents PK collisions
  configId,                       // Tag for filtering
  name: proj.name,
  ...
});
```

#### 4. Instant Client Switching

```
POST /api/white-label/switch/abc-123
  → If already applied: just update appliedAt timestamp (instant)
  → If new: run full applyWhiteLabel pipeline

POST /api/white-label/switch/default
  → Clear all appliedAt timestamps
  → Dashboard reverts to Unipol seed data
```

#### 5. Cache Invalidation

After every switch, `invalidateConfigCache()` is called to force the next query to re-resolve the active configId from the database.

---

## 8. Database Schema & Tables Affected

The following 30 tables have the `configId` column for multi-tenant segmentation:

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

## 9. API Endpoints

### White-Label Wizard Endpoints

| Method | Endpoint | Purpose |
|--------|----------|---------|
| `POST` | `/api/white-label/research` | Start AI research for a company name |
| `POST` | `/api/white-label/upload-documents` | Upload and analyze additional PDFs |
| `PATCH` | `/api/white-label/config/:id` | Update config metadata (colors, currency, etc.) |
| `POST` | `/api/white-label/apply/:id` | Generate and insert all data for a config |
| `POST` | `/api/white-label/switch/:id` | Switch active config (instant if already applied) |
| `GET` | `/api/white-label/active` | Get the currently active white-label config |
| `GET` | `/api/white-label/configs` | List all saved white-label configs |

### Request/Response Examples

**Start Research:**
```
POST /api/white-label/research
Body: { "companyName": "Apple Inc." }

Response: {
  "configId": "abc-123-def",
  "research": { ...ResearchResult },
  "researchMethod": {
    "edgarAvailable": true,
    "websiteScraped": true,
    "documentsUploaded": false,
    "needsUpload": false
  }
}
```

**Switch Client:**
```
POST /api/white-label/switch/abc-123-def

Response (instant — already applied):
{ "success": true, "message": "Switched to Apple Inc. (instant — data already exists)" }

Response (first time):
{ "success": true, "message": "Successfully applied white-label configuration for Apple Inc. Created 6 divisions, 24 KPIs, 12 OKRs, ..." }
```

**Switch Back to Default:**
```
POST /api/white-label/switch/default

Response:
{ "success": true, "message": "Switched to default (Unipol) configuration" }
```

---

## 10. Wizard UI — Step by Step

### Visual Design

- **Theme**: Dark gradient background (`slate-950` → `slate-900`)
- **Cards**: Semi-transparent slate with thin borders (`bg-slate-800/50`)
- **Animations**: Framer Motion for step transitions
- **Icons**: Lucide React icon set

### Step 0 — Select Existing or Create New

- Search bar to find existing skinned dashboards by name, industry, or ticker
- "New Client" button to start from scratch
- Lists of **Ready Dashboards** (previously applied) and **In Progress** (researched but not yet applied)
- Click any existing dashboard to instantly switch to it

### Step 1 — Company Identity

- Company name input field
- Logo upload with drag-and-drop and preview
- "Start AI Research" button triggers the research pipeline

### Step 2 — Document Upload (Optional)

- Drag-and-drop zone for PDF files (annual reports, 10-K filings, strategy decks)
- File list with size and removal options
- Uploaded documents are parsed and fed to the AI for additional context

### Step 3 — AI Research Review (6 Tabs)

| Tab | Content |
|-----|---------|
| **Strategy** | Strategic plan name, period, pillars with targets, financial targets |
| **Divisions** | Business units with revenue, head, KPIs, OKRs, risks |
| **Leadership** | CEO/CFO quotes, inferred OKRs, source attribution |
| **Projects** | Full project list with budgets, timelines, dependencies, features, stories |
| **Data Sources** | SEC EDGAR filings, XBRL financials, website sources, confidence indicators |
| **Questions** | AI-generated clarifying questions for the user to refine the output |

### Data Sources Tab — Special Detail

When SEC EDGAR data is available:
- **EDGAR Section**: Shows CIK number, ticker, filing list with dates and SEC.gov links
- **Verified Financials**: Grid of XBRL financial values marked as "Verified"
- **Source Tags**: Individual KPIs throughout the wizard show a green "SEC" badge

When no EDGAR data:
- **Warning Banner**: "Financial figures are AI-estimated from public sources"
- **Upload Prompt**: Encourages the user to upload documents for better accuracy

### Step 4 — Approve & Confirm

- Summary card showing what will be created (e.g., "6 Divisions, 24 KPIs, 21 Projects")
- EDGAR verification status
- "Approve & Apply" button

### Step 5 — Building Dashboard

- Animated progress bar with status messages:
  - "Preparing data..."
  - "Creating divisions..."
  - "Building projects..."
  - "Setting up risk framework..."
  - "Finalizing branding..."
- "Go to Dashboard" button appears when complete

---

## 11. Key Files Reference

| File | Purpose |
|------|---------|
| `server/whiteLabelWizard.ts` | Core research pipeline, AI prompt template, `applyWhiteLabel()` transaction |
| `server/edgarClient.ts` | SEC EDGAR full-text search, XBRL Company Facts, filing document retrieval |
| `server/fmpClient.ts` | FMP ESG scores, company profile, key executives (optional, needs `FMP_API_KEY`) |
| `server/webScraper.ts` | Company website inference and HTML scraping fallback |
| `server/storage.ts` | `getActiveConfigId()` helper, all configId-scoped database queries |
| `server/portfolioData.ts` | Portfolio aggregation endpoint — also scoped by configId |
| `server/agentSimulation.ts` | Agent simulation — risk rotation scoped by configId |
| `server/routes.ts` | API endpoints for research, apply, switch, configs |
| `shared/schema.ts` | All 30+ table definitions with `configId` column |
| `client/src/pages/WhiteLabelWizardPage.tsx` | Full wizard UI with 6 steps and Data Sources tab |
| `client/src/lib/currency-context.tsx` | Dynamic currency/locale context from active config |
| `client/src/lib/formatters.ts` | Dynamic currency symbol formatting |
| `client/src/components/UnipolLogo.tsx` | Dynamic logo component (reads from active config) |

---

## Appendix: Environment Variables

| Variable | Purpose | Default |
|----------|---------|---------|
| `EDGAR_USER_AGENT` | SEC EDGAR requires contact email in User-Agent header | `"CompanyResearch admin@example.com"` |
| `FMP_API_KEY` | Financial Modeling Prep API key for ESG scores, executives, and company profiles | (optional — FMP skipped if not set) |
| `ANTHROPIC_API_KEY` | API key for Claude AI | (required) |
| `DATABASE_URL` | PostgreSQL connection string | (required) |
