import { db } from "./db";
import { 
  whiteLabelConfigs, companyOverview, divisions, divisionKpis, divisionOkrs, divisionRisks,
  projects as projectsTable, features, stories, tasks, dependencies, milestones, resources,
  climateMetrics, enterpriseRiskCategories, enterpriseRisks, benchmarks,
  strategicThemes, valueStreams, arts, teams, epics, alerts,
  projectFinancials, projectMetrics as projectMetricsTable, okrs as okrsTable, keyResults as keyResultsTable,
  portfolios, interventions
} from "@shared/schema";
import { eq } from "drizzle-orm";
import { invalidateConfigCache } from "./storage";
import Anthropic from "@anthropic-ai/sdk";
import { researchFromEdgar, buildEdgarContext, type EdgarCompanyData } from "./edgarClient";
import { scrapeCompanyWebsite, buildWebsiteContext } from "./webScraper";
import { researchFromFmp, buildFmpContext, type FmpCompanyData } from "./fmpClient";
import { researchFromDnb, buildDnbContext, type DnbCompanyData } from "./dnbClient";
import { isEuropeanCompany, researchFromEuropeanSources, buildEuropeanContext, type EuropeanCompanyData } from "./europeanDataClient";
import { researchWithPerplexity, buildPerplexityContext, type PerplexityResearchResult } from "./perplexityClient";

const anthropic = new Anthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
  timeout: 10 * 60 * 1000,
});

export interface DivisionData {
  id: string;
  name: string;
  head: string;
  revenue: string;
  revenueLastYear?: string;
  yoyChange?: string;
  description: string;
  color: string;
  kpis: Array<{
    name: string;
    value2023?: string;
    value2024: string;
    target2025?: string;
    unit: string;
    trend: "up" | "down" | "stable";
    status: "on-track" | "at-risk" | "delayed";
    source?: string;
  }>;
  okrs: Array<{
    objective: string;
    keyResults: string[];
    owner: string;
    dueDate?: string;
    sourceQuote?: string;
  }>;
  risks: Array<{
    type: string;
    level: "high" | "medium" | "low";
    description: string;
    mitigation: string;
  }>;
}

export interface ResearchResult {
  companyName: string;
  industry: string;
  ticker?: string;
  headquarters: string;
  ceo: string;
  cfo: string;
  cro?: string;
  employees: number;
  revenue: string;
  currency: string;
  locale: string;
  fiscalYear: string;
  brandColors: {
    primary: string;
    secondary: string;
    accent: string;
  };
  divisions: DivisionData[];
  strategicPlan: {
    name: string;
    period: string;
    pillars: Array<{ name: string; description: string; targets: string[] }>;
    financialTargets: Record<string, string>;
  };
  sustainabilityData: {
    esgRating?: string;
    carbonTargets?: string[];
    climateMetrics?: Array<{ name: string; value: string; unit: string; target?: string }>;
  };
  leadershipInsights?: Array<{
    leader: string;
    role: string;
    quote: string;
    inferredOKR?: string;
    source?: string;
  }>;
  projects: Array<{
    id: string;
    name: string;
    description: string;
    divisionId: string;
    status: string;
    priority: string;
    budgetTotal: string;
    budgetUnit: string;
    startDate: string;
    endDate: string;
    dependsOn: string[];
    features: Array<{
      name: string;
      description: string;
      storyPoints: string;
      stories: Array<{ name: string; description: string; storyPoints: string }>;
    }>;
  }>;
  questions: Array<{
    id: string;
    question: string;
    context: string;
    category: string;
  }>;
  dataSources: string[];
  confidence: number;
  edgarData?: {
    cik: string;
    ticker?: string;
    filings: Array<{ form: string; filedDate: string; periodEnding: string; url: string }>;
    financials: Record<string, any>;
  };
  portfolios?: Array<{
    id: string;
    name: string;
    description: string;
    vision: string;
    owner: string;
    divisionIds: string[];
    budgetAllocation?: string;
    budgetUnit?: string;
  }>;
  safeHierarchy?: {
    valueStreams: Array<{
      id: string;
      portfolioId: string;
      name: string;
      description: string;
      type: "operational" | "development";
      owner: string;
    }>;
    arts: Array<{
      id: string;
      valueStreamId: string;
      portfolioId: string;
      name: string;
      description: string;
      releaseTrainEngineer: string;
      productManager: string;
      systemArchitect: string;
      teamCount: string;
      velocity: string;
      predictability: string;
    }>;
    teams: Array<{
      id: string;
      artId: string;
      name: string;
      description: string;
      type: "feature" | "platform" | "enabler" | "shared-services";
      scrumMaster: string;
      productOwner: string;
      techLead: string;
      memberCount: string;
      capacity: string;
      velocity: string;
    }>;
  };
  projectFinancials?: Array<{
    projectId: string;
    capex: string;
    opex: string;
    contingency?: string;
    npv: string;
    irr: string;
    paybackMonths: string;
  }>;
  projectResources?: Array<{
    projectId: string;
    name: string;
    role: string;
    allocation: string;
    team: string;
    costRate: string;
    skills?: string;
  }>;
  projectMilestones?: Array<{
    projectId: string;
    name: string;
    targetDate: string;
    deliverables: string;
    piNumber?: string;
    status?: string;
  }>;
  interventions?: Array<{
    type: string;
    severity: "critical" | "high" | "medium";
    title: string;
    description: string;
    projectId?: string;
    projectName?: string;
    agentSource: string;
    suggestedAction: string;
    impact: string;
    confidence: string;
  }>;
  researchMethod?: {
    edgarAvailable: boolean;
    websiteScraped: boolean;
    documentsUploaded: boolean;
    needsUpload: boolean;
    fmpAvailable: boolean;
    fmpEsgAvailable: boolean;
    fmpExecutivesAvailable: boolean;
    dnbAvailable: boolean;
    europeanDataAvailable: boolean;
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
  dnbData?: {
    duns: string;
    employees?: number;
    revenue?: number;
    paydexScore?: number;
    failureScore?: number;
    overallRisk?: string;
    viabilityRating?: string;
  };
}

const RESEARCH_PROMPT_TEMPLATE = `You are an elite corporate research analyst and strategic advisor. Research the company "{COMPANY}" comprehensively.

Your task is to build the COMPLETE data model for an enterprise transformation dashboard. This requires deep analysis — not just surface facts but inferred strategic objectives (OKRs), performance indicators (KPIs), risk assessments per business division, SAFe hierarchy, project financials, resources, milestones, and agent interventions.

DATA SOURCING PRIORITY (use the best available source):
1. **Annual report / uploaded documents** — extract real data (most authoritative)
2. **D&B (Dun & Bradstreet)** — verified company profile, financials, and risk scores
3. **SEC EDGAR + FMP** — official US Securities filings and financial data
4. **Company website** — strategic priorities, leadership, divisions
5. **Industry-based inference** — generate realistic data based on industry norms and company size

CRITICAL INSTRUCTIONS:
- For each division/segment, you MUST generate 3-5 KPIs with actual or realistic values
- For each division/segment, you MUST infer 1-2 OKRs from what the CEO, CFO, or division leaders would prioritize
- For each division/segment, you MUST identify 1-2 key risks with mitigations
- You MUST generate portfolios, SAFe hierarchy (value streams, ARTs, teams), project financials, resources, milestones, and interventions
- Think like a CEO reading their own annual report — what would they measure, what would they target, what keeps them up at night?

=== INDUSTRY-SPECIFIC KPI RULES ===
Generate KPIs that are standard for the company's industry. Use these as guidance:
- Insurance: Combined Ratio, Loss Ratio, Expense Ratio, Solvency Ratio, Retention Rate, Claims Frequency, Investment Yield
- Banking/Financial Services: Net Interest Margin (NIM), NPL Ratio, CET1 Capital Ratio, Cost-to-Income Ratio, ROE, Loan Growth Rate
- Telecom: ARPU, Churn Rate, CAPEX/Revenue Ratio, Subscriber Growth, Network Uptime, Data Revenue %
- Retail: Same-Store Sales Growth, Inventory Turnover, Gross Margin, Revenue per Sq Ft, Customer Acquisition Cost, Basket Size
- Technology/SaaS: ARR, Net Dollar Retention (NDR), CAC/LTV Ratio, Gross Margin, Rule of 40, DAU/MAU
- Healthcare: Patient Satisfaction (HCAHPS), Readmission Rate, Operating Margin, Revenue per Bed, Average Length of Stay
- Manufacturing: OEE (Overall Equipment Effectiveness), Scrap Rate, On-Time Delivery, Inventory Days, Capacity Utilization
- Energy/Utilities: Capacity Factor, SAIDI/SAIFI (reliability), Carbon Intensity, EBITDA/MW, Renewable Mix %
- Pharma: R&D Pipeline Value, Time-to-Market, Patent Cliff Exposure, Gross Margin, Market Share by Therapeutic Area
- Automotive: Units Sold, EV Mix %, Warranty Cost/Unit, Platform Sharing %, Dealer Satisfaction Index

Return a JSON object with this EXACT structure (no markdown, just raw JSON):
{
  "companyName": "Full legal name",
  "industry": "Primary industry",
  "ticker": "Stock ticker if public, or null",
  "headquarters": "City, Country",
  "ceo": "CEO name",
  "cfo": "CFO name",
  "cro": "CRO or Chief Risk Officer name, or null",
  "employees": 50000,
  "revenue": "Revenue figure with currency symbol",
  "currency": "USD/EUR/GBP etc (ISO 4217)",
  "locale": "en-US or appropriate locale",
  "fiscalYear": "2024-2025",
  "brandColors": {
    "primary": "#hex - main brand color",
    "secondary": "#hex - secondary brand color",
    "accent": "#hex - accent/highlight color"
  },
  "divisions": [
    {
      "id": "div-slug",
      "name": "Division Name",
      "head": "Division Head Name",
      "revenue": "$Xbn (current year)",
      "revenueLastYear": "$Xbn (prior year)",
      "yoyChange": "+X.X%",
      "description": "What this division does, key metrics, market position",
      "color": "#hex",
      "kpis": [
        {
          "name": "KPI Name — USE INDUSTRY-SPECIFIC KPIs from the rules above",
          "value2023": "prior year value",
          "value2024": "current year value",
          "target2025": "target value",
          "unit": "% or $m or count etc",
          "trend": "up|down|stable",
          "status": "on-track|at-risk|delayed",
          "source": "Annual Report 2024 or inferred from public data"
        }
      ],
      "okrs": [
        {
          "objective": "A clear strategic objective inferred from leadership priorities",
          "keyResults": [
            "Measurable key result 1",
            "Measurable key result 2",
            "Measurable key result 3"
          ],
          "owner": "Division head name",
          "dueDate": "2025-12-31",
          "sourceQuote": "Optional: actual or paraphrased leadership quote that inspired this OKR"
        }
      ],
      "risks": [
        {
          "type": "Regulatory|Technology|Competitive|Climate|Integration|Operational|Market|Cyber",
          "level": "high|medium|low",
          "description": "Specific risk description relevant to this division",
          "mitigation": "What the company is doing or should do to mitigate"
        }
      ]
    }
  ],
  "strategicPlan": {
    "name": "Strategic plan name if known, or generate one",
    "period": "2025-2028",
    "pillars": [
      {
        "name": "Strategic Pillar Name",
        "description": "What this pillar focuses on",
        "targets": ["Target 1", "Target 2"]
      }
    ],
    "financialTargets": {
      "revenue": "$Xbn by 2028",
      "profit": "$Xbn",
      "margin": "X%"
    }
  },
  "sustainabilityData": {
    "esgRating": "Rating if known",
    "carbonTargets": ["Net zero by 2050", "50% reduction by 2030"],
    "climateMetrics": [
      { "name": "Scope 1 Emissions", "value": "X", "unit": "tCO2e", "target": "Y" }
    ]
  },
  "leadershipInsights": [
    {
      "leader": "CEO Name",
      "role": "CEO",
      "quote": "An actual or realistic quote about strategic direction",
      "inferredOKR": "The OKR this quote implies",
      "source": "Annual Report 2024 CEO Letter"
    }
  ],
  "portfolios": [
    {
      "id": "portfolio-slug",
      "name": "Portfolio Name (e.g. Digital Transformation, Core Business Modernization)",
      "description": "What this portfolio covers",
      "vision": "Strategic vision for this portfolio",
      "owner": "Portfolio owner name (typically a C-suite or SVP)",
      "divisionIds": ["div-slug-1", "div-slug-2"],
      "budgetAllocation": "25.0",
      "budgetUnit": "$M or €M"
    }
  ],
  "safeHierarchy": {
    "valueStreams": [
      {
        "id": "vs-slug",
        "portfolioId": "portfolio-slug",
        "name": "Value Stream Name",
        "description": "Flow of value description",
        "type": "operational|development",
        "owner": "Value Stream owner"
      }
    ],
    "arts": [
      {
        "id": "art-slug",
        "valueStreamId": "vs-slug",
        "portfolioId": "portfolio-slug",
        "name": "ART Name (e.g. Digital Channels ART)",
        "description": "What this ART delivers",
        "releaseTrainEngineer": "RTE Name",
        "productManager": "PM Name",
        "systemArchitect": "Architect Name",
        "teamCount": "6",
        "velocity": "280",
        "predictability": "85%"
      }
    ],
    "teams": [
      {
        "id": "team-slug",
        "artId": "art-slug",
        "name": "Team Name",
        "description": "What this team works on",
        "type": "feature|platform|enabler|shared-services",
        "scrumMaster": "SM Name",
        "productOwner": "PO Name",
        "techLead": "TL Name",
        "memberCount": "8",
        "capacity": "40",
        "velocity": "36"
      }
    ]
  },
  "projects": [
    {
      "id": "proj-slug",
      "name": "Project Name",
      "description": "2-3 sentence description",
      "divisionId": "div-slug (must match a division id)",
      "status": "active|at-risk|delayed|completed",
      "priority": "critical|high|medium|low",
      "budgetTotal": "12.5",
      "budgetUnit": "currency unit (e.g. $m, €m)",
      "startDate": "2025-01-15",
      "endDate": "2027-06-30",
      "dependsOn": ["other-proj-id"],
      "features": [
        {
          "name": "Feature name",
          "description": "Feature description",
          "storyPoints": "13",
          "stories": [
            { "name": "Story name", "description": "Story description", "storyPoints": "5" }
          ]
        }
      ]
    }
  ],
  "projectFinancials": [
    {
      "projectId": "proj-slug (must match a project id)",
      "capex": "8.0",
      "opex": "2.5",
      "contingency": "1.5",
      "npv": "15.2",
      "irr": "22%",
      "paybackMonths": "18"
    }
  ],
  "projectResources": [
    {
      "projectId": "proj-slug",
      "name": "Resource Name",
      "role": "Solution Architect|Scrum Master|Developer|QA Lead|Business Analyst|DevOps Engineer|Data Engineer|UX Designer|Project Manager",
      "allocation": "100%|75%|50%|25%",
      "team": "Team Name or ART Name",
      "costRate": "1200/day or 150/hr",
      "skills": "Key skills"
    }
  ],
  "projectMilestones": [
    {
      "projectId": "proj-slug",
      "name": "Milestone Name (e.g. PI 3 MVP Release, UAT Complete, Go-Live)",
      "targetDate": "2025-06-30",
      "deliverables": "Key deliverables for this milestone",
      "piNumber": "PI-3",
      "status": "pending|on-track|at-risk|completed"
    }
  ],
  "interventions": [
    {
      "type": "dependency|budget|timeline|resource|quality|governance|risk",
      "severity": "critical|high|medium",
      "title": "Intervention Title",
      "description": "Detailed description of the issue detected",
      "projectId": "proj-slug or null",
      "projectName": "Project Name or null",
      "agentSource": "governance|tmo|finops|ocm|okr-tracking|value-realization|risk",
      "suggestedAction": "What should be done",
      "impact": "Expected impact if not addressed",
      "confidence": "0.85"
    }
  ],
  "questions": [
    {
      "id": "q1",
      "question": "Smart clarifying question?",
      "context": "Why you need this answered",
      "category": "strategic|financial|operational|technical"
    }
  ],
  "dataSources": ["List of data sources used"],
  "confidence": 0.85
}

RULES:
1. Generate 4-8 realistic divisions reflecting {COMPANY}'s actual business structure
2. Each division MUST have 3-5 KPIs with realistic values — USE INDUSTRY-SPECIFIC KPIS (see rules above)
3. Each division MUST have 1-2 OKRs inferred from what leadership would prioritize
4. Each division MUST have 1-2 risks with specific mitigations
5. Generate at least 21 transformation projects across divisions with dependencies (40%+ should have dependsOn)
6. Each project needs 2-4 features, each with 2-3 stories
7. Use realistic budget figures in the company's actual currency
8. Mix project statuses: 60% active, 20% at-risk, 10% delayed, 10% completed
9. Generate 3-5 leadership insights with inferred OKRs
10. Generate 3-5 clarifying questions about transformation priorities
11. If this is a well-known company, use REAL division names, leaders, and financial data
12. For OKRs, think "voice of the CEO" — what would the CEO say in an earnings call about each division's priorities?
13. Generate 3-5 portfolios that group related projects by strategic theme
14. Generate a SAFe hierarchy: 2-4 value streams per portfolio, 1-3 ARTs per value stream, 2-5 teams per ART with realistic capacity/velocity
15. Generate projectFinancials for EVERY project with realistic capex/opex split, NPV, IRR, and payback using industry-standard ratios
16. Generate 2-4 resources per project with realistic roles, allocations, and day rates for the company's region/currency
17. Generate 2-4 milestones per project with PI-aligned dates and clear deliverables
18. Generate 15-25 interventions across these 7 agent types: governance (board/compliance), tmo (delivery/coordination), finops (budget/ROI), ocm (change management/adoption), okr-tracking (objectives tracking), value-realization (benefits delivery), risk (enterprise risk). Mix severities: 20% critical, 40% high, 40% medium
19. IMPORTANT: All IDs (division, project, portfolio, value stream, ART, team) must use slug format and be consistent — projectFinancials.projectId, projectResources.projectId, projectMilestones.projectId must match a project id`;

export async function researchCompany(companyName: string): Promise<ResearchResult> {
  let edgarContext = "";
  let edgarData: EdgarCompanyData | null = null;
  let websiteContext = "";
  let websiteSources: string[] = [];
  let fmpData: FmpCompanyData | null = null;
  let fmpContext = "";
  let dnbData: DnbCompanyData | null = null;
  let dnbContext = "";
  let europeanData: EuropeanCompanyData | null = null;
  let europeanContext = "";
  let perplexityData: PerplexityResearchResult | null = null;
  let perplexityContext = "";

  try {
    console.log(`[Research] Step 1: Checking SEC EDGAR for "${companyName}"...`);
    edgarData = await researchFromEdgar(companyName);
    if (edgarData) {
      edgarContext = buildEdgarContext(edgarData);
      console.log(`[Research] EDGAR data found: ${edgarData.filings.length} filings, CIK ${edgarData.cik}`);
    } else {
      console.log(`[Research] No EDGAR data found for "${companyName}"`);
    }
  } catch (err) {
    console.error("[Research] EDGAR lookup failed (non-fatal):", err);
  }

  try {
    console.log(`[Research] Step 1a: Checking D&B for company profile, financials & risk...`);
    dnbData = await researchFromDnb(companyName);
    if (dnbData) {
      dnbContext = buildDnbContext(dnbData);
      console.log(`[Research] D&B data found: ${dnbData.sources.join(", ")}`);
    } else {
      console.log(`[Research] No D&B data available for "${companyName}"`);
    }
  } catch (err) {
    console.error("[Research] D&B lookup failed (non-fatal):", err);
  }

  try {
    console.log(`[Research] Step 1b: Checking FMP for ESG scores, profile & executives...`);
    const edgarTicker = edgarData?.ticker || undefined;
    fmpData = await researchFromFmp(companyName, edgarTicker);
    if (fmpData) {
      fmpContext = buildFmpContext(fmpData);
      console.log(`[Research] FMP data found: ${fmpData.sources.join(", ")}`);
    } else {
      console.log(`[Research] No FMP data available for "${companyName}"`);
    }
  } catch (err) {
    console.error("[Research] FMP lookup failed (non-fatal):", err);
  }

  const fmpCountry = fmpData?.profile?.country;
  const fmpWebsite = fmpData?.profile?.website;
  const fmpIndustry = fmpData?.profile?.industry?.toLowerCase() || "";
  const isInsurance = fmpIndustry.includes("insurance") ||
    companyName.toLowerCase().includes("insurance") ||
    companyName.toLowerCase().includes("assicura");
  const isEuropean = !edgarData && isEuropeanCompany(fmpCountry, companyName, fmpWebsite);

  if (isEuropean) {
    try {
      console.log(`[Research] Step 1b2: European company detected — checking European data sources for "${companyName}"...`);
      europeanData = await researchFromEuropeanSources(companyName, fmpWebsite, fmpCountry, isInsurance);
      if (europeanData) {
        europeanContext = buildEuropeanContext(europeanData);
        console.log(`[Research] European data found: ${europeanData.sources.length} sources`);
      } else {
        console.log(`[Research] No European data found for "${companyName}"`);
      }
    } catch (err) {
      console.error("[Research] European data lookup failed (non-fatal):", err);
    }
  }

  try {
    console.log(`[Research] Step 1c: Scraping company website for "${companyName}"...`);
    const scrapedData = await scrapeCompanyWebsite(companyName);
    if (scrapedData) {
      websiteContext = buildWebsiteContext(scrapedData);
      websiteSources = scrapedData.sources;
      console.log(`[Research] Website data found: ${scrapedData.pages.length} pages, ${scrapedData.combinedText.length} chars`);
    } else {
      console.log(`[Research] No website data could be scraped for "${companyName}"`);
    }
  } catch (err) {
    console.error("[Research] Website scrape failed (non-fatal):", err);
  }

  try {
    console.log(`[Research] Step 1d: Running Perplexity web research for "${companyName}"...`);
    const fmpWebsite = fmpData?.profile?.website;
    const fmpIndustryStr = fmpData?.profile?.industry;
    const fmpCountryStr = fmpData?.profile?.country;
    perplexityData = await researchWithPerplexity(companyName, fmpWebsite, fmpIndustryStr, fmpCountryStr);
    if (perplexityData) {
      perplexityContext = buildPerplexityContext(perplexityData);
      console.log(`[Research] Perplexity data found: ${perplexityData.citations.length} citations, ${perplexityData.content.length} chars`);
    } else {
      console.log(`[Research] No Perplexity data available for "${companyName}"`);
    }
  } catch (err) {
    console.error("[Research] Perplexity lookup failed (non-fatal):", err);
  }

  const hasExternalData = !!edgarContext || !!websiteContext || !!fmpContext || !!dnbContext || !!europeanContext || !!perplexityContext;
  if (!hasExternalData) {
    console.log(`[Research] No external data found — AI will rely on training data. Consider uploading documents for better results.`);
  }

  console.log(`[Research] Step 2: Running AI research for "${companyName}"...`);

  let prompt = RESEARCH_PROMPT_TEMPLATE.replace(/\{COMPANY\}/g, companyName);

  if (edgarContext) {
    prompt += `\n\n=== VERIFIED SEC EDGAR DATA ===
The following financial data has been sourced directly from SEC EDGAR (official US Securities filings). 
Use these EXACT figures for revenue, net income, assets, and other financials — do NOT estimate or hallucinate values when EDGAR data is available.
Where EDGAR provides YoY data, calculate accurate growth rates.
If the filing text is included, extract leadership quotes, risk factors, and segment breakdowns from it.

IMPORTANT: In your response, add "SEC EDGAR (CIK ${edgarData!.cik})" to the dataSources array and set confidence to at least 0.90 when EDGAR data is available.
Also, for any KPI that uses EDGAR-sourced values, set the "source" field to "SEC Filing (10-K ${edgarData!.filings[0]?.filedDate || ''})" or similar.

${edgarContext}`;
  }

  if (dnbContext) {
    prompt += `\n\n=== VERIFIED DUN & BRADSTREET DATA ===
The following data comes from Dun & Bradstreet Direct+, a verified business data provider.

${dnbContext}

IMPORTANT:
- If D&B company profile is provided, use the VERIFIED company name, headquarters, employee count, and revenue figures. Do NOT guess when D&B data is available.
- If D&B risk assessment is provided, incorporate PAYDEX scores, failure scores, and viability ratings into your enterprise risk categories and division risk assessments.
- D&B data is especially valuable for non-US companies where EDGAR data may not be available.
- Add "D&B Direct+" to the dataSources array.`;
  }

  if (fmpContext) {
    prompt += `\n\n=== VERIFIED FINANCIAL MODELING PREP DATA ===
The following data comes from Financial Modeling Prep (FMP), a verified financial data provider.

${fmpContext}

IMPORTANT: 
- If FMP ESG scores are provided, use them EXACTLY in your sustainabilityData.esgRating field — do NOT estimate.
- If FMP executives are listed, use these VERIFIED names and titles for CEO, CFO, and leadership. Do NOT guess.
- If FMP compensation data is available, reference it in leadershipInsights.
- Add "FMP" to the dataSources array for each data type retrieved.`;
  }

  if (europeanContext) {
    prompt += `\n\n=== EUROPEAN COMPANY DATA (Investor Relations & Annual Reports) ===
The following data has been sourced from the company's European investor relations page and annual report documents.
Use these for revenue, financial figures, leadership, and strategic priorities — these are PRIMARY sources for European companies.
If annual report text is included, extract leadership quotes, risk factors, division breakdowns, and financial data from it.

IMPORTANT: Add the European data sources to the dataSources array. If this data includes annual report text, set confidence to at least 0.85.

${europeanContext}`;
  }

  if (websiteContext) {
    prompt += `\n\n${websiteContext}

Use the website data to identify the company's divisions, leadership team, products/services, and strategic priorities.
Add the website URLs to the dataSources array. If EDGAR data was NOT available, the website is your primary factual source — use it carefully.`;
  }

  if (perplexityContext) {
    prompt += `\n\n=== PERPLEXITY WEB RESEARCH (Real-Time Internet Search) ===
The following data comes from a real-time internet search performed by Perplexity AI. This is current, web-sourced data with citations.
Use this data to fill gaps not covered by EDGAR, FMP, D&B, or the company website. 
When Perplexity provides specific numbers (revenue, employees, etc.) that conflict with EDGAR or FMP, prefer EDGAR/FMP verified data.
When Perplexity provides information NOT available from other sources (leadership names, divisions, strategic initiatives, competitors), use it with confidence.

IMPORTANT: Add "Perplexity Web Research" to the dataSources array. Include the cited URLs as additional sources.

${perplexityContext}`;
  }

  if (!hasExternalData) {
    prompt += `\n\nNOTE: No external data sources (SEC EDGAR, D&B, FMP, or company website) could be retrieved for this company. 
Your research is based entirely on your training data. Set confidence to 0.70 or lower.
In your response, add a question asking the user to upload annual reports or financial filings for better accuracy.
Add "AI Training Data Only (no external sources verified)" to dataSources.
IMPORTANT: Still generate the COMPLETE data model including portfolios, SAFe hierarchy, project financials, resources, milestones, and interventions — use industry-standard ratios and realistic values based on company size and sector.`;
  }

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 32000,
    messages: [{ role: "user", content: prompt }],
  });

  const responseText = message.content[0].type === "text" ? message.content[0].text : "";
  
  const jsonMatch = responseText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Failed to parse AI research response");
  }
  
  const result = JSON.parse(jsonMatch[0]) as ResearchResult;

  if (!Array.isArray(result.dataSources)) {
    result.dataSources = [];
  }

  if (edgarData) {
    result.edgarData = {
      cik: edgarData.cik,
      ticker: edgarData.ticker,
      filings: edgarData.filings.slice(0, 5).map(f => ({
        form: f.form,
        filedDate: f.filedDate,
        periodEnding: f.periodEnding,
        url: f.accessionUrl,
      })),
      financials: edgarData.financials,
    };

    if (!result.dataSources.includes(`SEC EDGAR (CIK ${edgarData.cik})`)) {
      result.dataSources.unshift(`SEC EDGAR (CIK ${edgarData.cik})`);
    }
    for (const src of edgarData.sources) {
      if (!result.dataSources.includes(src)) {
        result.dataSources.push(src);
      }
    }
  }

  for (const src of websiteSources) {
    if (!result.dataSources.includes(src)) {
      result.dataSources.push(src);
    }
  }

  if (fmpData) {
    for (const src of fmpData.sources) {
      if (!result.dataSources.includes(src)) {
        result.dataSources.push(src);
      }
    }

    const fmpTicker = fmpData.profile?.symbol || edgarData?.ticker || "";
    result.fmpData = {
      ticker: fmpTicker,
      executives: fmpData.executives.slice(0, 15).map(e => ({
        name: e.name,
        title: e.title,
        pay: e.pay,
        gender: e.gender,
      })),
    };
    if (fmpData.esg) {
      result.fmpData.esgScore = fmpData.esg.ESGScore;
      result.fmpData.environmentalScore = fmpData.esg.environmentalScore;
      result.fmpData.socialScore = fmpData.esg.socialScore;
      result.fmpData.governanceScore = fmpData.esg.governanceScore;
      result.fmpData.esgRiskRating = fmpData.esg.ESGRiskRating;
      result.fmpData.esgDate = fmpData.esg.date;
    }
  }

  if (dnbData) {
    for (const src of dnbData.sources) {
      if (!result.dataSources.includes(src)) {
        result.dataSources.push(src);
      }
    }

    result.dnbData = {
      duns: dnbData.profile?.duns || "",
      employees: dnbData.profile?.employees,
      revenue: dnbData.profile?.revenue,
      paydexScore: dnbData.risk?.paydexScore,
      failureScore: dnbData.risk?.failureScore,
      overallRisk: dnbData.risk?.overallRisk,
      viabilityRating: dnbData.risk?.viabilityRating,
    };
  }

  if (europeanData) {
    for (const src of europeanData.sources) {
      if (!result.dataSources.includes(src)) {
        result.dataSources.push(src);
      }
    }
  }

  if (perplexityData) {
    for (const src of perplexityData.sources) {
      if (!result.dataSources.includes(src)) {
        result.dataSources.push(src);
      }
    }
  }

  result.researchMethod = {
    edgarAvailable: !!edgarData,
    websiteScraped: websiteSources.length > 0,
    documentsUploaded: false,
    needsUpload: !hasExternalData,
    fmpAvailable: !!fmpData,
    fmpEsgAvailable: !!fmpData?.esg,
    fmpExecutivesAvailable: (fmpData?.executives?.length || 0) > 0,
    dnbAvailable: !!dnbData,
    europeanDataAvailable: !!europeanData,
    perplexityAvailable: !!perplexityData,
  };

  return result;
}

const DOCUMENT_ANALYSIS_SYSTEM = `You are an expert corporate analyst specializing in extracting strategic intelligence from annual reports, earnings presentations, and corporate filings.

Your approach follows a structured extraction methodology:

PHASE 1 — VOICE OF LEADERSHIP EXTRACTION
Scan for direct quotes, paraphrased statements, and strategic language from:
- CEO letter to shareholders / CEO message
- CFO financial review / commentary
- Division/segment heads' operational reviews
- Chairman's statement
- Strategy section / outlook

For each leadership voice found:
- Extract or paraphrase key strategic statements
- Identify implied objectives and measurable targets
- Map statements to specific divisions/segments
- Note the confidence level (direct quote vs. inferred)

PHASE 2 — KPI EXTRACTION & INFERENCE
For each business division/segment, extract:
- Revenue, profit, margin figures (current + prior year)
- Operational KPIs (conversion rates, retention, NPS, efficiency metrics)
- Industry-specific KPIs (Combined Ratio for insurance, Same-Store Sales for retail, ARPU for telecom, etc.)
- Growth metrics (YoY changes, CAGR)
- Quality/risk metrics (loss ratios, default rates, etc.)

If exact KPIs aren't stated, INFER them from:
- Financial tables and segment breakdowns
- Management discussion sections
- Competitor benchmarking data
- Industry standard metrics

PHASE 3 — OKR SYNTHESIS
Convert leadership statements + KPI data into structured OKRs:
- Each Objective should map to a leadership statement or strategic priority
- Each Key Result should be measurable, with a specific target
- Key Results should reference actual or inferred KPI improvements
- Attribute OKRs to the most relevant division leader

PHASE 4 — RISK IDENTIFICATION
Per division, identify risks from:
- Risk factors section
- Management discussion of challenges
- Regulatory compliance sections
- Competition analysis
- Macro-economic outlook statements

PHASE 5 — PROJECT FINANCIALS & RESOURCES EXTRACTION
From capex/opex discussions, investment plans, and transformation budgets:
- Extract or infer project-level financial breakdowns (capex, opex, contingency, NPV, IRR, payback)
- Identify resource allocations, team structures, and key personnel
- Map milestones to PI cadences and delivery timelines

PHASE 6 — SAFe HIERARCHY INFERENCE
From organizational charts, team structures, and delivery descriptions:
- Infer portfolios that group related transformation initiatives
- Map value streams to customer segments or business capabilities
- Identify ARTs (Agile Release Trains) with leadership roles (RTE, PM, Architect)
- Map teams to ARTs with capacity and velocity estimates

PHASE 7 — INTERVENTION GENERATION
Based on risks, dependencies, and strategic gaps identified in the documents:
- Generate interventions across 7 agent types: governance, tmo, finops, ocm, okr-tracking, value-realization, risk
- Each intervention should reference specific findings from the documents
- Mix severities: 20% critical, 40% high, 40% medium`;

export async function analyzeUploadedDocuments(
  companyName: string,
  existingResearch: ResearchResult,
  documentTexts: Array<{ filename: string; text: string }>
): Promise<{ updatedResearch: ResearchResult; newQuestions: Array<{ id: string; question: string; context: string; category: string }> }> {
  const docSummaries = documentTexts.map(d => 
    `--- Document: ${d.filename} ---\n${d.text.substring(0, 12000)}\n`
  ).join("\n");

  const existingDivisions = existingResearch.divisions?.map(d => 
    `${d.name} (id: ${d.id}, head: ${d.head})`
  ).join(", ") || "none yet";

  const prompt = `${DOCUMENT_ANALYSIS_SYSTEM}

---

You previously researched "${companyName}" and generated initial data with these divisions: ${existingDivisions}

EXISTING RESEARCH (abbreviated):
- Company: ${existingResearch.companyName}
- Industry: ${existingResearch.industry}
- CEO: ${existingResearch.ceo}, CFO: ${existingResearch.cfo}
- Revenue: ${existingResearch.revenue}
- Currency: ${existingResearch.currency}, Locale: ${existingResearch.locale}
- Divisions: ${existingResearch.divisions?.length || 0}
- Projects: ${existingResearch.projects?.length || 0}

UPLOADED DOCUMENTS:
${docSummaries}

Now apply the 4-phase extraction methodology to these documents. Your output must be the COMPLETE updated research JSON — not a diff, but the full object with improvements.

SPECIFIC INSTRUCTIONS:
1. CORRECT any inaccurate figures from initial research using document data
2. For EACH division, generate 3-5 KPIs extracted or inferred from the documents, with actual values where available
3. For EACH division, synthesize 1-2 OKRs from leadership statements in the documents
   - Include the "sourceQuote" field with the actual or paraphrased leadership statement that inspired the OKR
4. For EACH division, identify 1-2 risks from the risk factors or management discussion sections
5. Add "leadershipInsights" with quotes/paraphrases from CEO, CFO, and division leaders
6. Update project descriptions to reflect specific terminology and priorities from the documents
7. Improve sustainability/ESG data with any figures from the documents
8. Generate or update "portfolios" — group projects into strategic portfolios with vision and ownership
9. Generate or update "safeHierarchy" — value streams, ARTs (with RTE, PM, architect), and teams (with capacity/velocity) mapped to portfolios
10. Generate or update "projectFinancials" for every project — capex, opex, contingency, NPV, IRR, payback months using data from the documents or industry-standard ratios
11. Generate or update "projectResources" — 2-4 resources per project with realistic roles, allocations, team assignments, and cost rates
12. Generate or update "projectMilestones" — 2-4 milestones per project with PI-aligned dates and deliverables
13. Generate or update "interventions" across 7 agent types: governance, tmo, finops, ocm, okr-tracking, value-realization, risk — referencing specific findings from the documents

Return a JSON object with:
{
  "updatedResearch": {
    ... COMPLETE research object with same structure as before, but enhanced with document data ...
    (Must include full divisions array with kpis, okrs, risks per division)
    (Must include leadershipInsights array)
    (Must include portfolios, safeHierarchy, projectFinancials, projectResources, projectMilestones, interventions)
  },
  "newQuestions": [
    {
      "id": "q-doc-1",
      "question": "Based on the documents, we'd like clarification on...",
      "context": "We found X in the annual report but need more detail on...",
      "category": "strategic|financial|operational|technical"
    }
  ]
}

Return ONLY valid JSON, no markdown. Ensure every division has kpis, okrs, and risks arrays populated.`;

  const docMessage = await anthropic.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 32000,
    messages: [{ role: "user", content: prompt }],
  });

  const docResponseText = docMessage.content[0].type === "text" ? docMessage.content[0].text : "";
  const docJsonMatch = docResponseText.match(/\{[\s\S]*\}/);
  if (!docJsonMatch) {
    throw new Error("Failed to parse document analysis response");
  }
  
  return JSON.parse(docJsonMatch[0]);
}

export async function applyWhiteLabel(configId: string): Promise<{ success: boolean; summary: string }> {
  const configs = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (configs.length === 0) throw new Error("Config not found");
  
  const config = configs[0];
  const research: ResearchResult = JSON.parse(config.aiResearchData || "{}");

  if (!research.companyName || !research.divisions || research.divisions.length === 0 || !research.projects || research.projects.length === 0) {
    throw new Error("Research data is incomplete. Required: companyName, divisions, and projects.");
  }

  let kpiCount = 0;
  let okrCount = 0;
  let riskCount = 0;

  await db.transaction(async (tx) => {
    const cfgFilter = (table: any) => eq(table.configId, configId);
    await tx.delete(interventions).where(cfgFilter(interventions));
    await tx.delete(dependencies).where(cfgFilter(dependencies));
    await tx.delete(tasks).where(cfgFilter(tasks));
    await tx.delete(stories).where(cfgFilter(stories));
    await tx.delete(features).where(cfgFilter(features));
    await tx.delete(milestones).where(cfgFilter(milestones));
    await tx.delete(resources).where(cfgFilter(resources));
    await tx.delete(projectFinancials).where(cfgFilter(projectFinancials));
    await tx.delete(projectMetricsTable).where(cfgFilter(projectMetricsTable));
    await tx.delete(projectsTable).where(cfgFilter(projectsTable));
    await tx.delete(epics).where(cfgFilter(epics));
    await tx.delete(teams).where(cfgFilter(teams));
    await tx.delete(arts).where(cfgFilter(arts));
    await tx.delete(valueStreams).where(cfgFilter(valueStreams));
    await tx.delete(strategicThemes).where(cfgFilter(strategicThemes));
    await tx.delete(portfolios).where(cfgFilter(portfolios));
    await tx.delete(divisionKpis).where(cfgFilter(divisionKpis));
    await tx.delete(divisionOkrs).where(cfgFilter(divisionOkrs));
    await tx.delete(divisionRisks).where(cfgFilter(divisionRisks));
    await tx.delete(divisions).where(cfgFilter(divisions));
    await tx.delete(companyOverview).where(cfgFilter(companyOverview));
    await tx.delete(climateMetrics).where(cfgFilter(climateMetrics));
    await tx.delete(enterpriseRisks).where(cfgFilter(enterpriseRisks));
    await tx.delete(enterpriseRiskCategories).where(cfgFilter(enterpriseRiskCategories));
    await tx.delete(alerts).where(cfgFilter(alerts));
    await tx.delete(benchmarks).where(cfgFilter(benchmarks));

    await tx.insert(companyOverview).values({
      configId,
      companyName: research.companyName,
      employees: research.employees,
      ceo: research.ceo,
      cfo: research.cfo,
      cro: research.cro || null,
      source: `${research.edgarData ? 'SEC EDGAR + ' : ''}AI Research - ${research.dataSources?.join(", ") || "Public data"}`,
      sustainalyticsRating: research.sustainabilityData?.esgRating || null,
    });

    for (const div of research.divisions) {
      const scopedDivId = `${configId}-${div.id}`;
      await tx.insert(divisions).values({
        id: scopedDivId,
        configId,
        name: div.name,
        ceo: div.head,
        description: div.description,
        color: div.color,
      }).onConflictDoNothing();

      if (div.kpis && div.kpis.length > 0) {
        for (const kpi of div.kpis) {
          await tx.insert(divisionKpis).values({
            configId,
            divisionId: scopedDivId,
            name: kpi.name,
            value2023: kpi.value2023 || null,
            value2024: kpi.value2024,
            target2025: kpi.target2025 || null,
            unit: kpi.unit,
            trend: kpi.trend || "stable",
            status: kpi.status || "on-track",
            source: kpi.source || `AI Research for ${research.companyName}`,
          });
          kpiCount++;
        }
      } else {
        await tx.insert(divisionKpis).values({
          configId,
          divisionId: scopedDivId,
          name: `${div.name} Revenue`,
          value2024: div.revenue,
          target2025: div.revenue,
          unit: config.currency || "USD",
          trend: "up",
          status: "on-track",
          source: `AI Research for ${research.companyName}`,
        });
        kpiCount++;
      }

      if (div.okrs && div.okrs.length > 0) {
        for (const okr of div.okrs) {
          await tx.insert(divisionOkrs).values({
            configId,
            divisionId: scopedDivId,
            objective: okr.objective,
            keyResults: JSON.stringify(okr.keyResults),
            owner: okr.owner || div.head,
            dueDate: okr.dueDate || null,
          });
          okrCount++;
        }
      }

      if (div.risks && div.risks.length > 0) {
        for (const risk of div.risks) {
          await tx.insert(divisionRisks).values({
            configId,
            divisionId: scopedDivId,
            type: risk.type,
            level: risk.level || "medium",
            description: risk.description,
            mitigation: risk.mitigation,
          });
          riskCount++;
        }
      }
    }

    const projectIdMap: Record<string, string> = {};
    
    for (const proj of research.projects) {
      const projectId = `${configId}-${proj.id}`;
      projectIdMap[proj.id] = projectId;
      const scopedDivisionId = proj.divisionId ? `${configId}-${proj.divisionId}` : null;
      
      await tx.insert(projectsTable).values({
        id: projectId,
        configId,
        name: proj.name,
        description: proj.description,
        status: proj.status || "active",
        divisionId: scopedDivisionId,
        priority: proj.priority || "medium",
        budgetTotal: proj.budgetTotal,
        budgetUnit: proj.budgetUnit || config.currency || "$m",
        startDate: proj.startDate ? new Date(proj.startDate) : new Date(),
        endDate: proj.endDate ? new Date(proj.endDate) : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        aiInsight: `AI-generated project for ${research.companyName} transformation`,
      }).onConflictDoNothing();

      if (proj.features) {
        for (let fi = 0; fi < proj.features.length; fi++) {
          const feat = proj.features[fi];
          const featureId = `${projectId}-feat-${fi + 1}`;
          
          await tx.insert(features).values({
            id: featureId,
            configId,
            projectId: projectId,
            name: feat.name,
            description: feat.description,
            status: "in-progress",
            storyPoints: feat.storyPoints || "13",
            priority: "high",
          }).onConflictDoNothing();

          if (feat.stories) {
            for (let si = 0; si < feat.stories.length; si++) {
              const story = feat.stories[si];
              const storyId = `${featureId}-story-${si + 1}`;
              
              await tx.insert(stories).values({
                id: storyId,
                configId,
                featureId: featureId,
                projectId: projectId,
                name: story.name,
                description: story.description,
                status: "in-progress",
                storyPoints: story.storyPoints || "5",
              }).onConflictDoNothing();
            }
          }
        }
      }
    }

    for (const proj of research.projects) {
      if (proj.dependsOn && proj.dependsOn.length > 0) {
        for (const depId of proj.dependsOn) {
          if (projectIdMap[depId]) {
            await tx.insert(dependencies).values({
              configId,
              projectId: proj.id,
              name: `Depends on ${depId}`,
              dependencyType: "blocks",
              status: "green",
              targetProjectId: projectIdMap[depId],
              description: `${proj.name} depends on completion of ${depId}`,
            }).onConflictDoNothing();
          }
        }
      }
    }

    if (research.sustainabilityData?.climateMetrics) {
      for (const metric of research.sustainabilityData.climateMetrics) {
        await tx.insert(climateMetrics).values({
          configId,
          category: "operational",
          metricName: metric.name,
          value: parseFloat(metric.value) || 0,
          unit: metric.unit,
          targetValue: metric.target ? parseFloat(metric.target) : null,
          source: `${research.companyName} Sustainability Report`,
        }).onConflictDoNothing();
      }
    }

    const riskCategories = [
      { id: "rc-market", name: "Market Risk", subtitle: "Market volatility and competition", icon: "trending-up", color: "#C8102E" },
      { id: "rc-operational", name: "Operational Risk", subtitle: "Process and systems", icon: "settings", color: "#E65100" },
      { id: "rc-regulatory", name: "Regulatory Risk", subtitle: "Compliance and regulation", icon: "shield", color: "#183A56" },
      { id: "rc-technology", name: "Technology Risk", subtitle: "IT and cyber", icon: "cpu", color: "#7C3AED" },
      { id: "rc-climate", name: "Climate Risk", subtitle: "Environmental and transition", icon: "cloud", color: "#2E7D32" },
    ];

    for (const cat of riskCategories) {
      const scopedCatId = `${configId}-${cat.id}`;
      await tx.insert(enterpriseRiskCategories).values({ ...cat, id: scopedCatId, configId }).onConflictDoNothing();
      await tx.insert(enterpriseRisks).values({
        configId,
        categoryId: scopedCatId,
        name: `${cat.name} - ${research.companyName}`,
        description: `Enterprise ${cat.name.toLowerCase()} assessment for ${research.companyName}`,
        severity: "medium",
        trend: "stable",
      }).onConflictDoNothing();
    }

    let portfolioCount = 0;
    let valueStreamCount = 0;
    let artCount = 0;
    let teamCount = 0;
    let financialsCount = 0;
    let resourceCount = 0;
    let milestoneCount = 0;
    let interventionCount = 0;

    const portfolioIdMap: Record<string, string> = {};
    const divisionToPortfolioMap: Record<string, string> = {};
    if (research.portfolios && research.portfolios.length > 0) {
      for (const p of research.portfolios) {
        const scopedPortfolioId = `${configId}-${p.id}`;
        portfolioIdMap[p.id] = scopedPortfolioId;
        await tx.insert(portfolios).values({
          id: scopedPortfolioId,
          name: p.name,
          description: p.description,
          vision: p.vision,
          owner: p.owner,
          budgetAllocation: p.budgetAllocation,
          budgetUnit: p.budgetUnit || config.currency || "$M",
          status: "active",
          configId,
        }).onConflictDoNothing();
        portfolioCount++;

        if (p.divisionIds && p.divisionIds.length > 0) {
          for (const divId of p.divisionIds) {
            divisionToPortfolioMap[divId] = scopedPortfolioId;
          }
        }
      }

      for (const [rawDivId, scopedPortId] of Object.entries(divisionToPortfolioMap)) {
        const scopedDivId = `${configId}-${rawDivId}`;
        await tx.update(divisions)
          .set({ portfolioId: scopedPortId })
          .where(eq(divisions.id, scopedDivId));
      }
    }

    const valueStreamIdMap: Record<string, string> = {};
    const artIdMap: Record<string, string> = {};
    if (research.safeHierarchy) {
      if (research.safeHierarchy.valueStreams) {
        for (const vs of research.safeHierarchy.valueStreams) {
          const scopedVsId = `${configId}-${vs.id}`;
          valueStreamIdMap[vs.id] = scopedVsId;
          const scopedPortId = vs.portfolioId ? portfolioIdMap[vs.portfolioId] || null : null;
          if (vs.portfolioId && !scopedPortId) {
            console.warn(`[WhiteLabel] Skipping value stream "${vs.name}" — portfolio "${vs.portfolioId}" not found`);
          }
          await tx.insert(valueStreams).values({
            id: scopedVsId,
            portfolioId: scopedPortId,
            name: vs.name,
            description: vs.description,
            type: vs.type || "operational",
            owner: vs.owner,
            status: "active",
            configId,
          }).onConflictDoNothing();
          valueStreamCount++;
        }
      }

      if (research.safeHierarchy.arts) {
        for (const art of research.safeHierarchy.arts) {
          const scopedArtId = `${configId}-${art.id}`;
          artIdMap[art.id] = scopedArtId;
          const scopedVsId = art.valueStreamId ? valueStreamIdMap[art.valueStreamId] || null : null;
          const scopedPortId = art.portfolioId ? portfolioIdMap[art.portfolioId] || null : null;
          await tx.insert(arts).values({
            id: scopedArtId,
            valueStreamId: scopedVsId,
            portfolioId: scopedPortId,
            name: art.name,
            description: art.description,
            releaseTrainEngineer: art.releaseTrainEngineer,
            productManager: art.productManager,
            systemArchitect: art.systemArchitect,
            teamCount: art.teamCount,
            velocity: art.velocity,
            predictability: art.predictability,
            status: "active",
            configId,
          }).onConflictDoNothing();
          artCount++;
        }
      }

      if (research.safeHierarchy.teams) {
        for (const team of research.safeHierarchy.teams) {
          const scopedTeamId = `${configId}-${team.id}`;
          const scopedArtId = team.artId ? artIdMap[team.artId] || null : null;
          await tx.insert(teams).values({
            id: scopedTeamId,
            artId: scopedArtId,
            name: team.name,
            description: team.description,
            type: team.type || "feature",
            scrumMaster: team.scrumMaster,
            productOwner: team.productOwner,
            techLead: team.techLead,
            memberCount: team.memberCount,
            capacity: team.capacity,
            velocity: team.velocity,
            status: "active",
            configId,
          }).onConflictDoNothing();
          teamCount++;
        }
      }
    }

    if (research.projectFinancials && research.projectFinancials.length > 0) {
      for (const pf of research.projectFinancials) {
        const scopedProjectId = pf.projectId ? projectIdMap[pf.projectId] || null : null;
        if (!scopedProjectId) {
          console.warn(`[WhiteLabel] Skipping project financials — project "${pf.projectId}" not found`);
          continue;
        }
        await tx.insert(projectFinancials).values({
          projectId: scopedProjectId,
          capitalex: pf.capex,
          opex: pf.opex,
          contingency: pf.contingency,
          npv: pf.npv,
          irr: pf.irr,
          paybackMonths: pf.paybackMonths,
          configId,
        }).onConflictDoNothing();
        financialsCount++;
      }
    }

    if (research.projectResources && research.projectResources.length > 0) {
      for (let ri = 0; ri < research.projectResources.length; ri++) {
        const res = research.projectResources[ri];
        const scopedProjectId = res.projectId ? projectIdMap[res.projectId] || null : null;
        if (!scopedProjectId) {
          console.warn(`[WhiteLabel] Skipping resource "${res.name}" — project "${res.projectId}" not found`);
          continue;
        }
        await tx.insert(resources).values({
          id: `${configId}-res-${ri + 1}`,
          projectId: scopedProjectId,
          name: res.name,
          role: res.role,
          allocation: res.allocation,
          team: res.team,
          costRate: res.costRate,
          skills: res.skills,
          configId,
        }).onConflictDoNothing();
        resourceCount++;
      }
    }

    if (research.projectMilestones && research.projectMilestones.length > 0) {
      for (let mi = 0; mi < research.projectMilestones.length; mi++) {
        const ms = research.projectMilestones[mi];
        const scopedProjectId = ms.projectId ? projectIdMap[ms.projectId] || null : null;
        if (!scopedProjectId) {
          console.warn(`[WhiteLabel] Skipping milestone "${ms.name}" — project "${ms.projectId}" not found`);
          continue;
        }
        await tx.insert(milestones).values({
          id: `${configId}-ms-${mi + 1}`,
          projectId: scopedProjectId,
          name: ms.name,
          targetDate: ms.targetDate ? new Date(ms.targetDate) : null,
          deliverables: ms.deliverables,
          piNumber: ms.piNumber,
          status: ms.status || "pending",
          configId,
        }).onConflictDoNothing();
        milestoneCount++;
      }
    }

    if (research.interventions && research.interventions.length > 0) {
      for (let ii = 0; ii < research.interventions.length; ii++) {
        const intv = research.interventions[ii];
        const scopedProjectId = intv.projectId ? projectIdMap[intv.projectId] || null : null;
        await tx.insert(interventions).values({
          type: intv.type,
          severity: intv.severity,
          title: intv.title,
          description: intv.description,
          projectId: scopedProjectId,
          projectName: intv.projectName,
          confidence: intv.confidence || "0.85",
          suggestedAction: intv.suggestedAction,
          impact: intv.impact,
          status: "pending",
          agentSource: intv.agentSource,
          isAutonomous: "false",
          selfApproved: "false",
          triggerSource: "agent_detection",
          configId,
        }).onConflictDoNothing();
        interventionCount++;
      }
    }

    await tx.update(whiteLabelConfigs)
      .set({ 
        status: "applied", 
        appliedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(whiteLabelConfigs.id, configId));
  });

  invalidateConfigCache();

  const portfolioCount = research.portfolios?.length || 0;
  const vsCount = research.safeHierarchy?.valueStreams?.length || 0;
  const artTotal = research.safeHierarchy?.arts?.length || 0;
  const teamTotal = research.safeHierarchy?.teams?.length || 0;
  const finCount = research.projectFinancials?.length || 0;
  const resCount = research.projectResources?.length || 0;
  const msCount = research.projectMilestones?.length || 0;
  const intvCount = research.interventions?.length || 0;

  return {
    success: true,
    summary: `Successfully applied white-label configuration for ${research.companyName}. Created ${research.divisions.length} divisions, ${kpiCount} KPIs, ${okrCount} OKRs, ${riskCount} division risks, ${research.projects.length} projects with features/stories, ${portfolioCount} portfolios, ${vsCount} value streams, ${artTotal} ARTs, ${teamTotal} teams, ${finCount} project financials, ${resCount} resources, ${msCount} milestones, ${intvCount} interventions, enterprise risk categories, and sustainability metrics.`,
  };
}
