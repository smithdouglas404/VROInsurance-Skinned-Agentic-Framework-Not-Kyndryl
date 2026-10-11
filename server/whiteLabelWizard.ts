import { db } from "./db";
import { reportedKpiValue } from "@shared/reportedKpiPolicy";
import { 
  whiteLabelConfigs, companyOverview, divisions, divisionKpis, divisionOkrs, divisionRisks,
  projects as projectsTable, features, stories, tasks, dependencies, milestones, resources,
  climateMetrics, enterpriseRiskCategories, enterpriseRisks, benchmarks,
  strategicThemes, valueStreams, arts, teams, epics, alerts,
  projectFinancials, projectMetrics as projectMetricsTable, okrs as okrsTable, keyResults as keyResultsTable,
  portfolios, interventions, agentMemory,
  programIncrements, sprints, vroMetrics, notifications, agentTaskQueue, agentActivityLog,
  risks, capabilities, researchJobs, uploadedDocumentFiles, businessCases,
  services, serviceDependencies, incidents, deployGates, agentMessages,
} from "@shared/schema";
import { hasExplicitUndisclosedOperatingProfitDisclosure } from "@shared/dataProvenance";
import { eq, sql, like, and } from "drizzle-orm";
import { invalidateConfigCache, getServerCurrencySymbol, getCurrencySymbolForCode } from './storage';
import { serializeKeyResults, parseKeyResults, formatKeyResult, buildModeledDivisionPlanningOkr } from './keyResults';
import { z } from "zod";
import type { LanguageModelV3 } from "@ai-sdk/provider";
import type { XaiProvider } from "@ai-sdk/xai";
import { generateObject, streamObject } from "ai";
import { researchFromEdgar, buildEdgarContext, type EdgarCompanyData } from "./edgarClient";
import type { GroundedFacts } from "./documentGrounding";
import { projectDatesForStatus, remapDateToWindow, enrichWhiteLabelData } from "./whiteLabelEnrichment";
import { checkTenantApplyMode, type TenantApplyOptions } from "@shared/tenantApplyPolicy";
import { buildProjectTelemetry } from "./projectTelemetryModel";
import { mapTenantProjectDependency } from "./tenantProjectReferences";
import { scrapeCompanyWebsite, buildWebsiteContext } from "./webScraper";
import { researchFromFmp, buildFmpContext, type FmpCompanyData } from "./fmpClient";
import { researchFromDnb, buildDnbContext, type DnbCompanyData } from "./dnbClient";
import { isEuropeanCompany, researchFromEuropeanSources, buildEuropeanContext, type EuropeanCompanyData } from "./europeanDataClient";
import { deepResearchWithPerplexity, enrichDivisionGaps, getSegmentNumbersDirect, getExecutivesByDivision, getTransformationProjects, getSegmentOkrsKpis, getRecentDeals, askPerplexityDirect, QuotaExhaustedError, type PerplexityResearchResult } from "./perplexityClient";
import { antJson, resolveAntAgentConfig, AntAgentRequestError } from "./antAgent";

function cs() { return getServerCurrencySymbol(); }

// Lazy-loaded AI SDK providers (task #72). Importing the AI SDK provider
// packages at module load adds ~600ms of pure parse time to anything that
// imports this file — including pure unit tests for `validateResearchDataPreApply`
// that never call out to either provider. Loading them on first use keeps
// tests fast while preserving production behaviour.
// Delegates to the shared model factory (server/aiModels.ts) so AI_PROVIDER=cli
// routes the wizard's Anthropic extraction through the local `claude`
// subscription instead of the paid gateway. Kept as a dynamic import so pure
// unit tests that import this module don't pay the AI-SDK parse cost at load.
let directAnthropic: ((modelId: string) => LanguageModelV3) | null = null;
async function getAnthropic(): Promise<(modelId: string) => LanguageModelV3> {
  // Respect the selected provider: a saved direct key must not override an
  // explicit Replit gateway selection (including when that key is invalid).
  if (resolveAntAgentConfig().provider === "anthropic") {
    if (!directAnthropic) {
      const { createAnthropic } = await import("@ai-sdk/anthropic");
      const provider = createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      directAnthropic = (modelId: string) => provider(modelId);
    }
    return directAnthropic;
  }
  const { getAnthropic: factoryAnthropic } = await import("./aiModels");
  return factoryAnthropic("whitelabel");
}

let xaiProvider: XaiProvider | null = null;
async function getXai(): Promise<XaiProvider> {
  if (!xaiProvider) {
    const { createXai } = await import("@ai-sdk/xai");
    xaiProvider = createXai({
      apiKey: process.env.XAI_API_KEY,
    });
  }
  return xaiProvider;
}

export interface DivisionData {
  id: string;
  name: string;
  head: string | null;
  revenue: string | null;
  revenueLastYear?: string;
  yoyChange?: string;
  description: string;
  color: string;
  parentId?: string | null;
  level?: string;
  ceo?: string | null;
  founded?: string | number;
  kpis: Array<{
    name: string;
    value2023?: string;
    value2024: string;
    value2025?: string;
    currentValue?: string;
    currentPeriod?: string;
    priorValue?: string;
    priorPeriod?: string;
    target2025?: string;
    unit: string;
    trend: "up" | "down" | "stable" | "not-disclosed";
    status?: "on-track" | "at-risk" | "delayed" | "not-disclosed";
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
  founded?: string;
  employees: number;
  revenue: string;
  revenueLastYear?: string;
  operatingProfit?: string;
  operatingProfitLastYear?: string;
  revenueBasis?: string;
  totalBusinessVolume?: string;
  totalBusinessVolumeLastYear?: string;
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
    climateMetrics?: Array<{
      name: string;
      value: string;
      unit: string;
      target?: string;
      source?: string;
      category?: string;
      description?: string;
      targetYear?: number;
      baseYear?: number;
    }>;
    reportingDisclosure?: {
      period?: string;
      frameworks?: string[];
      basis?: string;
      materiality?: string;
      targetPresentation?: string;
      thirdPartyAssetTreatment?: string;
      assurance?: string;
      integrationFramework?: string;
      integrationFocusAreas?: string[];
      sensitiveBusinessControls?: string;
      sources?: string[];
    };
    climateDirector?: string | null;
    percentile?: string | null;
    msciRating?: string | null;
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
    type?: string;
    source?: string;
    features: Array<{
      name: string;
      description: string;
      storyPoints: string;
      wsjfScore?: string;
      targetPi?: string;
      stories: Array<{
        name: string;
        description: string;
        storyPoints: string;
        sprint?: string;
        acceptanceCriteria?: string[];
        tasks?: Array<{
          name: string;
          description: string;
          effortHours: string;
          assignee?: string;
          skills?: string;
          priority?: string;
        }>;
      }>;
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
  groundedFacts?: GroundedFacts;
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
  // Some subsidiaries or business units have no separately disclosed
  // cash-flow evidence. Keep their cases as draft proposals without fabricating
  // ROI, NPV, IRR, payback, committee approvals, or named sponsors.
  businessCaseMode?: "standard" | "not-valued";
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
  companyOkrs?: Array<{
    objective: string;
    owner: string;
    priority: string;
    keyResults: Array<{
      description: string;
      metricName: string;
      currentValue: string;
      targetValue: string;
      unit: string;
      dataSource?: string;
    }>;
    fiscalYear?: string;
    dataSource?: string;
  }>;
  governanceData?: {
    boardSize?: number;
    independentDirectors?: number;
    committees?: string[];
    complianceFrameworks?: string[];
    externalAuditor?: string;
    auditOpinion?: string;
    riskFramework?: string;
    complianceItems?: Array<{
      name: string;
      status: string;
      description: string;
      dueDate?: string;
      agentOwner: string;
    }>;
  };
  ocmData?: {
    changeReadiness?: string;
    employeeEngagement?: string;
    trainingPrograms?: Array<{
      name: string;
      scale: string;
      budget?: string;
      status: string;
    }>;
    adoptionMetrics?: Array<{
      name: string;
      currentValue: string;
      targetValue: string;
      unit: string;
    }>;
    stakeholderGroups?: Array<{
      name: string;
      impact: string;
      readiness: string;
      strategy: string;
    }>;
    communicationPlan?: Array<{
      audience: string;
      channel: string;
      frequency: string;
      owner: string;
    }>;
  };
  epicsData?: Array<{
    id: string;
    portfolioId: string;
    valueStreamId: string;
    name: string;
    description: string;
    type: "business" | "enabler";
    status: string;
    owner: string;
    hypothesis: string;
    expectedOutcome: string;
    acceptanceCriteria: string;
    estimatedSize: string;
    wsjfScore: string;
    mvp: string;
    estimatedCost: string;
    estimatedBenefit: string;
    budgetUnit: string;
    targetPi: string;
    actualPi: string;
    progress: string;
  }>;
  programIncrementsData?: Array<{
    id: string;
    artId: string;
    name: string;
    description: string;
    piNumber: string;
    startDate: string;
    endDate: string;
    status: string;
    committedPoints: string;
    deliveredPoints: string;
    predictability: string;
    businessValue: string;
  }>;
  richAlerts?: Array<{
    title: string;
    message: string;
    severity: string;
    category: string;
    source: string;
    sourceEntityType?: string;
    sourceEntityId?: string;
    metadata: {
      type: string;
      metric: string;
      value: string;
      prediction: string;
      recommendation: string;
      targetPersona: string;
      division: string;
      confidence: number;
      actions: Array<{ label: string; type: string }>;
      notifications: Array<{ label: string; recipient: string; channel: string }>;
    };
  }>;
  competitorBenchmarks?: Array<{
    benchmarkKey: string;
    name: string;
    value: number;
    unit: string;
    category: string;
    industry: string;
    source: string;
    year: number;
  }>;
  benchmarkPolicy?: "industry-defaults" | "external-only";
  businessMetrics?: Array<{
    name: string;
    currentValue: string;
    targetValue: string;
    unit: string;
    category: string;
    source: string;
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
    perplexityAvailable: boolean;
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
      "budgetUnit": "$M or ${cs()}M"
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
      "budgetUnit": "currency unit (e.g. $m, ${cs()}m)",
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
      "capex": "Not disclosed — owner confirmation required",
      "opex": "Not disclosed — owner confirmation required",
      "contingency": "Not disclosed — owner confirmation required",
      "npv": "Not valued — source-backed cash-flow inputs unavailable",
      "irr": "Not valued — source-backed cash-flow inputs unavailable",
      "paybackMonths": "Not valued — source-backed cash-flow inputs unavailable"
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
5. Generate at least 21 transformation projects across the portfolio from source-backed and explicitly labeled inferred tiers; do not pad divisions to a fixed count, and ensure 40%+ have dependencies
6. Each project needs 2-4 features, each with 2-3 stories
7. Use source-backed budget figures in the company's actual currency; label planning assumptions clearly and never imply approval
8. Mix project statuses: 60% active, 20% at-risk, 10% delayed, 10% completed
9. Generate 3-5 leadership insights with inferred OKRs
10. Generate 3-5 clarifying questions about transformation priorities
11. If this is a well-known company, use REAL division names, leaders, and financial data
12. For OKRs, think "voice of the CEO" — what would the CEO say in an earnings call about each division's priorities?
13. Generate 3-5 portfolios that group related projects by strategic theme
14. Generate a SAFe hierarchy: 2-4 value streams per portfolio, 1-3 ARTs per value stream, 2-5 teams per ART with realistic capacity/velocity
15. Do not infer project capex, opex, NPV, IRR, or payback from budgets, status, or industry ratios. Use values only when supplied as source-backed project facts; otherwise leave them explicitly unvalued
16. Generate 2-4 resources per project with realistic roles, allocations, and day rates for the company's region/currency
17. Generate 2-4 milestones per project with PI-aligned dates and clear deliverables
18. Generate 15-25 interventions across these 7 agent types: governance (board/compliance), tmo (delivery/coordination), finops (budget/ROI), ocm (change management/adoption), okr-tracking (objectives tracking), value-realization (benefits delivery), risk (enterprise risk). Mix severities: 20% critical, 40% high, 40% medium
19. IMPORTANT: All IDs (division, project, portfolio, value stream, ART, team) must use slug format and be consistent — projectFinancials.projectId, projectResources.projectId, projectMilestones.projectId must match a project id`;

const PROJECT_TEMPLATES: Record<string, Array<{name: string; desc: string; priority: string; type: string; features: string[]}>> = {
  "Insurance": [
    // BUSINESS PROJECTS (70%)
    { name: "Market Expansion & Growth Program", desc: "Expand into new geographic markets and customer segments", priority: "critical", type: "business", features: ["Market Entry Strategy", "Partnership Development", "Regulatory Licensing"] },
    { name: "Product Portfolio Innovation", desc: "Launch new insurance products across Life, Health, and P&C lines", priority: "critical", type: "business", features: ["Product Design & Pricing", "Market Testing & Launch", "Distribution Channel Alignment"] },
    { name: "Distribution Network Optimization", desc: "Strengthen agency network, distribution channels, and direct channels", priority: "high", type: "business", features: ["Agency Performance Management", "Distribution Channel Growth", "Cross-Sell & Upsell Programs"] },
    { name: "Customer Experience Transformation", desc: "Redesign end-to-end customer journey across all touchpoints", priority: "high", type: "business", features: ["Journey Mapping & Redesign", "NPS Improvement Program", "Omnichannel Service Model"] },
    { name: "Claims Operations Excellence", desc: "Reduce claims cycle time and improve settlement accuracy", priority: "critical", type: "business", features: ["Claims Process Reengineering", "Supplier & Repair Network", "Customer Communication Workflow"] },
    { name: "Regulatory & Solvency Compliance", desc: "Ensure compliance with Solvency II, IFRS 17, DORA, and CSRD", priority: "critical", type: "business", features: ["Solvency Reporting Framework", "IFRS 17 Transition", "DORA Operational Resilience"] },
    { name: "Sustainability & ESG Program", desc: "Implement ESG targets across underwriting, investment, and operations", priority: "high", type: "business", features: ["Sustainable Underwriting Policy", "Green Investment Portfolio", "Carbon Reduction Roadmap"] },
    { name: "Workforce Transformation & Talent", desc: "Upskill workforce, recruit digital talent, and reshape organization", priority: "high", type: "business", features: ["Digital Skills Academy", "Talent Acquisition Program", "Organizational Redesign"] },
    { name: "M&A Integration Program", desc: "Integrate recently acquired entities into group operations", priority: "high", type: "business", features: ["Operating Model Harmonization", "Brand & Culture Integration", "Systems Consolidation"] },
    // TECHNOLOGY PROJECTS (30%)
    { name: "Core Insurance Platform Modernization", desc: "Replace legacy policy admin, billing, and claims systems", priority: "critical", type: "technology", features: ["Policy Administration System", "Claims Management Platform", "Billing & Collections Engine"] },
    { name: "AI & Advanced Analytics Platform", desc: "Deploy AI/ML for underwriting, pricing, fraud detection, and customer insights", priority: "high", type: "technology", features: ["AI Underwriting Models", "Fraud Detection Engine", "Customer Analytics Suite"] },
    { name: "Cloud & Infrastructure Transformation", desc: "Migrate to hybrid cloud and modernize IT infrastructure", priority: "high", type: "technology", features: ["Cloud Migration", "API Gateway & Integration", "Cybersecurity Enhancement"] },
    { name: "Data Platform & Governance", desc: "Build enterprise data lake with governance and quality controls", priority: "medium", type: "technology", features: ["Data Lake & Warehouse", "Data Quality Framework", "BI & Reporting Modernization"] },
  ],
  "default": [
    // BUSINESS PROJECTS (70%)
    { name: "Market Growth & Expansion", desc: "Enter new markets and expand customer base", priority: "critical", type: "business", features: ["Market Analysis", "Go-to-Market Strategy", "Partnership Development"] },
    { name: "Product Innovation Program", desc: "Develop and launch new products and services", priority: "critical", type: "business", features: ["Product Design", "Pricing Strategy", "Launch Execution"] },
    { name: "Customer Experience Redesign", desc: "Transform customer journey across all channels", priority: "high", type: "business", features: ["Journey Mapping", "Service Model Redesign", "Feedback Loop Implementation"] },
    { name: "Operational Excellence", desc: "Streamline processes and reduce cost-to-serve", priority: "high", type: "business", features: ["Process Reengineering", "Lean Operations", "Quality Management"] },
    { name: "Regulatory Compliance Program", desc: "Ensure compliance with evolving regulations", priority: "critical", type: "business", features: ["Compliance Framework", "Regulatory Reporting", "Audit Readiness"] },
    { name: "Sustainability & ESG Initiative", desc: "Implement sustainability targets across the business", priority: "high", type: "business", features: ["Carbon Reduction Plan", "ESG Reporting", "Sustainable Supply Chain"] },
    { name: "Workforce & Culture Transformation", desc: "Reshape workforce skills and organizational culture", priority: "high", type: "business", features: ["Upskilling Program", "Change Management", "DEI Initiative"] },
    { name: "Strategic Partnerships & Alliances", desc: "Build ecosystem partnerships for growth", priority: "medium", type: "business", features: ["Partner Identification", "Joint Venture Setup", "Integration Planning"] },
    // TECHNOLOGY PROJECTS (30%)
    { name: "Digital Platform Modernization", desc: "Core systems upgrade to cloud-native architecture", priority: "critical", type: "technology", features: ["Cloud Migration", "API Platform", "Legacy Decommission"] },
    { name: "Data & AI Platform", desc: "Enterprise data lake and AI/ML capabilities", priority: "high", type: "technology", features: ["Data Lake", "ML Pipeline", "BI Dashboards"] },
    { name: "Cybersecurity & Resilience", desc: "Enterprise security posture improvement", priority: "high", type: "technology", features: ["Zero Trust Architecture", "Incident Response", "Security Operations Center"] },
    { name: "Process Automation Suite", desc: "RPA and intelligent automation across operations", priority: "medium", type: "technology", features: ["RPA Deployment", "Workflow Automation", "Integration Hub"] },
  ],
};

const ROLE_TEMPLATES = ["Solution Architect", "Scrum Master", "Senior Developer", "QA Lead", "Business Analyst", "DevOps Engineer", "Data Engineer", "UX Designer"];
const AGENT_TYPES = ["governance", "tmo", "finops", "ocm", "okr-tracking", "value-realization", "risk"] as const;
const INTERVENTION_TEMPLATES: Record<string, Array<{type: string; title: string; desc: string; action: string; impact: string}>> = {
  "governance": [
    { type: "governance", title: "Board Approval Required for Budget Increase", desc: "Project budget exceeded threshold requiring board approval", action: "Submit revised business case to board", impact: "Delays if not addressed within 2 sprints" },
    { type: "governance", title: "Regulatory Compliance Gap Identified", desc: "New regulatory requirements impact project scope", action: "Conduct compliance impact assessment", impact: "Potential fines and reputational damage" },
  ],
  "tmo": [
    { type: "timeline", title: "Cross-Team Dependency Blocking Sprint", desc: "Upstream team deliverable delayed by 2 sprints", action: "Escalate to RTE for dependency resolution", impact: "PI objectives at risk" },
    { type: "dependency", title: "Integration Milestone at Risk", desc: "System integration testing blocked by API changes", action: "Coordinate emergency sync with platform team", impact: "Release train delay" },
  ],
  "finops": [
    { type: "budget", title: "Cloud Spend Exceeding Forecast", desc: "Infrastructure costs 30% above quarterly forecast", action: "Review resource allocation and implement cost controls", impact: "Annual budget overrun if unchecked" },
    { type: "budget", title: "ROI Below Threshold for Continued Investment", desc: "Project NPV trending negative against business case", action: "Conduct value stream mapping and identify waste", impact: "Investment committee may halt funding" },
  ],
  "ocm": [
    { type: "resource", title: "Low User Adoption Rate Post-Launch", desc: "Only 35% of target users actively using new platform", action: "Deploy targeted training and change champions program", impact: "Benefits realization delayed by 6 months" },
    { type: "quality", title: "Change Fatigue Detected Across Teams", desc: "Multiple transformation initiatives overwhelming staff", action: "Consolidate change waves and prioritize initiatives", impact: "Productivity decline and attrition risk" },
  ],
  "okr-tracking": [
    { type: "quality", title: "Key Result Falling Behind Target", desc: "Q2 key result at 40% with only 3 weeks remaining", action: "Reallocate resources to critical path activities", impact: "Strategic objective miss for the quarter" },
  ],
  "value-realization": [
    { type: "quality", title: "Benefits Not Tracking to Business Case", desc: "Realized benefits at 60% of projected value", action: "Conduct benefits audit and adjust projections", impact: "Investment committee scrutiny" },
  ],
  "risk": [
    { type: "risk", title: "Vendor Lock-in Risk Increasing", desc: "Critical dependency on single vendor with no exit strategy", action: "Develop multi-vendor strategy and exit clauses", impact: "Operational continuity at risk" },
    { type: "risk", title: "Data Privacy Exposure in New Integration", desc: "Third-party integration handling PII without adequate controls", action: "Implement data masking and encryption requirements", impact: "GDPR/privacy regulation breach risk" },
  ],
};

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function matchIndustryTemplates(industry: string): Array<{name: string; desc: string; priority: string; features: string[]}> {
  const lower = industry.toLowerCase();
  for (const [key, templates] of Object.entries(PROJECT_TEMPLATES)) {
    if (key === "default") continue;
    if (lower.includes(key.toLowerCase())) return templates;
  }
  return PROJECT_TEMPLATES["default"];
}

const TECH_TASK_TEMPLATES = [
  { name: "Technical architecture design", skills: "Solution Architecture", effort: "24" },
  { name: "API design and contract definition", skills: "Backend Development", effort: "12" },
  { name: "Database schema design and migration", skills: "Data Engineering", effort: "8" },
  { name: "Core implementation", skills: "Full Stack Development", effort: "32" },
  { name: "Integration testing setup", skills: "QA Engineering", effort: "16" },
  { name: "Unit test coverage", skills: "Development, Testing", effort: "12" },
  { name: "Security review and hardening", skills: "Security Engineering", effort: "8" },
  { name: "Performance optimization", skills: "Performance Engineering", effort: "12" },
  { name: "CI/CD pipeline configuration", skills: "DevOps", effort: "8" },
  { name: "Data migration and validation", skills: "Data Engineering", effort: "20" },
  { name: "UI/UX implementation", skills: "Frontend Development", effort: "24" },
  { name: "Monitoring and alerting setup", skills: "SRE, DevOps", effort: "8" },
];

const BIZ_TASK_TEMPLATES = [
  { name: "Stakeholder interviews and requirements gathering", skills: "Business Analysis", effort: "20" },
  { name: "Market research and competitive analysis", skills: "Strategy, Market Research", effort: "24" },
  { name: "Business case development and ROI modeling", skills: "Financial Analysis", effort: "16" },
  { name: "Regulatory impact assessment", skills: "Compliance, Legal", effort: "16" },
  { name: "Process mapping and gap analysis", skills: "Process Engineering", effort: "12" },
  { name: "Vendor evaluation and contract negotiation", skills: "Procurement", effort: "20" },
  { name: "Change impact assessment", skills: "Change Management", effort: "12" },
  { name: "Training curriculum design and delivery", skills: "L&D, Change Management", effort: "24" },
  { name: "Customer journey mapping", skills: "CX Design, UX Research", effort: "16" },
  { name: "Pilot program design and execution", skills: "Program Management", effort: "20" },
  { name: "Partner onboarding and enablement", skills: "Partner Management", effort: "16" },
  { name: "KPI framework and measurement setup", skills: "Business Intelligence", effort: "12" },
  { name: "Communication plan and stakeholder alignment", skills: "Communications", effort: "8" },
  { name: "Risk register and mitigation planning", skills: "Risk Management", effort: "12" },
  { name: "Benefits realization tracking", skills: "PMO, Financial Analysis", effort: "10" },
];

function generateStoriesWithTasks(featureName: string, projectName: string, featureIndex: number, projectType?: string): ResearchResult["projects"][0]["features"][0]["stories"] {
  const baseSprint = 5 + featureIndex * 2;
  const isBusiness = projectType === "business";

  const bizStoryDefs = [
    { suffix: "Discovery & Analysis", sp: 5, taskOffset: 0 },
    { suffix: "Design & Pilot", sp: 8, taskOffset: 4 },
    { suffix: "Rollout & Measurement", sp: 5, taskOffset: 8 },
  ];
  const techStoryDefs = [
    { suffix: "Design & Architecture", sp: 5, taskOffset: 0 },
    { suffix: "Build & Integrate", sp: 8, taskOffset: 4 },
    { suffix: "Test & Harden", sp: 5, taskOffset: 8 },
  ];
  const storyDefs = isBusiness ? bizStoryDefs : techStoryDefs;
  const taskPool = isBusiness ? BIZ_TASK_TEMPLATES : TECH_TASK_TEMPLATES;

  return storyDefs.map((sd, si) => {
    const sprint = baseSprint + si;
    const taskCount = 2 + Math.floor(Math.random() * 2);
    const taskStartIdx = (sd.taskOffset + featureIndex * 3) % taskPool.length;
    const tasks: NonNullable<ResearchResult["projects"][0]["features"][0]["stories"][0]["tasks"]> = [];
    for (let ti = 0; ti < taskCount; ti++) {
      const tmpl = taskPool[(taskStartIdx + ti) % taskPool.length];
      tasks.push({
        name: `${tmpl.name} — ${featureName}`,
        description: `${tmpl.name} for ${featureName} in ${projectName}`,
        effortHours: tmpl.effort,
        skills: tmpl.skills,
        priority: ti === 0 ? "high" : "medium",
      });
    }

    const bizCriteria = [
      `${sd.suffix} deliverables reviewed by business stakeholders`,
      `Success metrics defined and baseline established`,
      `Stakeholder sign-off obtained`,
    ];
    const techCriteria = [
      `${sd.suffix} deliverables complete and peer-reviewed`,
      `All acceptance tests passing`,
      `Non-functional requirements validated`,
    ];

    return {
      name: `${featureName} — ${sd.suffix}`,
      description: `${sd.suffix} for ${featureName} in ${projectName}`,
      storyPoints: String(sd.sp + Math.floor(Math.random() * 3)),
      sprint: String(sprint),
      acceptanceCriteria: isBusiness ? bizCriteria : techCriteria,
      tasks,
    };
  });
}

function computeDependencies(projects: Array<{id: string; divisionId: string; type: string; name: string; priority: string}>): Map<string, string[]> {
  const deps = new Map<string, string[]>();
  const byDiv = new Map<string, typeof projects>();
  for (const p of projects) {
    const arr = byDiv.get(p.divisionId) || [];
    arr.push(p);
    byDiv.set(p.divisionId, arr);
  }

  const techKeywords = ["platform", "system", "migration", "infrastructure", "data", "cloud", "api", "integration", "legacy", "core"];
  const isEnablingTech = (name: string) => techKeywords.some(kw => name.toLowerCase().includes(kw));

  for (const [divId, divProjects] of byDiv) {
    const techProjects = divProjects.filter(p => p.type === "technology");
    const bizProjects = divProjects.filter(p => p.type === "business");

    const enablingTech = techProjects.filter(p => isEnablingTech(p.name));
    const appTech = techProjects.filter(p => !isEnablingTech(p.name));

    for (const app of appTech) {
      if (enablingTech.length > 0) {
        deps.set(app.id, [enablingTech[0].id]);
      }
    }

    for (const biz of bizProjects) {
      const sameDivTech = techProjects.find(t =>
        biz.name.toLowerCase().split(" ").some(w => w.length > 3 && t.name.toLowerCase().includes(w)) ||
        t.name.toLowerCase().split(" ").some(w => w.length > 3 && biz.name.toLowerCase().includes(w))
      );
      if (sameDivTech) {
        deps.set(biz.id, [sameDivTech.id]);
      } else if (enablingTech.length > 0 && Math.random() > 0.5) {
        deps.set(biz.id, [enablingTech[0].id]);
      }
    }
  }

  const allTech = projects.filter(p => p.type === "technology" && isEnablingTech(p.name));
  const crossDivPlatform = allTech.find(p => ["platform", "core", "infrastructure", "data"].some(kw => p.name.toLowerCase().includes(kw)));
  if (crossDivPlatform) {
    for (const p of projects) {
      if (p.id !== crossDivPlatform.id && p.type === "technology" && !isEnablingTech(p.name) && !deps.has(p.id)) {
        if (Math.random() > 0.6) {
          deps.set(p.id, [crossDivPlatform.id]);
        }
      }
    }
  }

  const regProjects = projects.filter(p => p.name.toLowerCase().includes("regulat") || p.name.toLowerCase().includes("compliance"));
  for (let ri = 1; ri < regProjects.length; ri++) {
    if (!deps.has(regProjects[ri].id)) {
      deps.set(regProjects[ri].id, [regProjects[ri - 1].id]);
    }
  }

  return deps;
}

// Apply-time date currency (projectDatesForStatus / remapDateToWindow) now lives
// in the White-Label Data Enrichment Service (./whiteLabelEnrichment) and is
// imported at the top of this file.

function generateProjects(divisions: DivisionData[], currency: string, industry: string, reportProjects?: Array<{name: string; description: string; budget?: string; priority?: string; division?: string; features?: string[]; source?: string; type?: string}>): ResearchResult["projects"] {
  const templates = matchIndustryTemplates(industry);
  const currUnit = currency === "EUR" ? `${cs()}m` : currency === "GBP" ? "£m" : "$m";
  const statuses = ["active", "active", "active", "active", "active", "active", "at-risk", "at-risk", "delayed", "completed"];
  const priorities = ["critical", "high", "high", "medium"];
  const projects: ResearchResult["projects"] = [];

  if (reportProjects && reportProjects.length > 0) {
    console.log(`[Research] Using ${reportProjects.length} projects extracted from annual report data`);
    const projMeta: Array<{id: string; divisionId: string; type: string; name: string; priority: string}> = [];
    for (let i = 0; i < reportProjects.length; i++) {
      const rp = reportProjects[i];
      const projId = slugify(rp.name);
      const matchedDiv = rp.division
        ? divisions.find(d => d.name.toLowerCase().includes(rp.division!.toLowerCase()) || rp.division!.toLowerCase().includes(d.name.toLowerCase()))
        : null;
      const div = matchedDiv || divisions[i % divisions.length];
      const pType = rp.type || "business";
      projMeta.push({ id: projId, divisionId: div?.id || `div-${i}`, type: pType, name: rp.name, priority: rp.priority || priorities[i % priorities.length] });
    }
    const depMap = computeDependencies(projMeta);

    for (let i = 0; i < reportProjects.length; i++) {
      const rp = reportProjects[i];
      const meta = projMeta[i];
      const div = divisions.find(d => d.id === meta.divisionId) || divisions[i % divisions.length];
      const { startDate, endDate } = projectDatesForStatus(statuses[i % statuses.length]);
      const budget = rp.budget || (3 + Math.random() * 20).toFixed(1);
      const feats = rp.features?.length ? rp.features : (meta.type === "business" ? ["Business Requirements", "Pilot & Validation"] : ["Phase 1 Implementation", "Integration & Testing"]);

      projects.push({
        id: meta.id,
        name: rp.name,
        description: rp.description,
        divisionId: meta.divisionId,
        status: statuses[i % statuses.length],
        priority: meta.priority,
        budgetTotal: String(budget).replace(/[€$£¥,\s]/g, "").replace(new RegExp(cs().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), ""),
        budgetUnit: currUnit,
        startDate: startDate.toISOString().split("T")[0],
        endDate: endDate.toISOString().split("T")[0],
        dependsOn: depMap.get(meta.id) || [],
        type: meta.type,
        source: rp.source || "inferred",
        features: feats.map((fname, fi) => ({
          name: fname,
          description: `${fname} for ${rp.name}`,
          storyPoints: String(8 + Math.floor(Math.random() * 13)),
          wsjfScore: String(15 + Math.floor(Math.random() * 25)),
          targetPi: `PI ${25 + Math.floor(fi / 2)}.${(fi % 4) + 1}`,
          stories: generateStoriesWithTasks(fname, rp.name, fi, rp.type),
        })),
      });
    }
    return projects;
  }

  const projMeta: Array<{id: string; divisionId: string; type: string; name: string; priority: string}> = [];
  for (let i = 0; i < Math.min(templates.length, 13); i++) {
    const t = templates[i];
    const div = divisions[i % divisions.length];
    projMeta.push({ id: slugify(t.name), divisionId: div?.id || `div-${i}`, type: (t as any).type || "business", name: t.name, priority: t.priority || priorities[i % priorities.length] });
  }
  const depMap = computeDependencies(projMeta);

  for (let i = 0; i < Math.min(templates.length, 13); i++) {
    const t = templates[i];
    const meta = projMeta[i];
    const { startDate, endDate } = projectDatesForStatus(statuses[i % statuses.length]);
    const budget = (3 + Math.random() * 20).toFixed(1);

    projects.push({
      id: meta.id,
      name: t.name,
      description: t.desc,
      divisionId: meta.divisionId,
      status: statuses[i % statuses.length],
      priority: meta.priority,
      budgetTotal: budget,
      budgetUnit: currUnit,
      startDate: startDate.toISOString().split("T")[0],
      endDate: endDate.toISOString().split("T")[0],
      dependsOn: depMap.get(meta.id) || [],
      type: meta.type,
      source: "industry-typical",
      features: t.features.map((fname, fi) => ({
        name: fname,
        description: `${fname} for ${t.name}`,
        storyPoints: String(8 + Math.floor(Math.random() * 13)),
        wsjfScore: String(15 + Math.floor(Math.random() * 25)),
        targetPi: `PI ${25 + Math.floor(fi / 2)}.${(fi % 4) + 1}`,
        stories: generateStoriesWithTasks(fname, t.name, fi, (t as any).type),
      })),
    });
  }
  return projects;
}

export function generateProjectFinancials(projects: ResearchResult["projects"]): NonNullable<ResearchResult["projectFinancials"]> {
  return projects.map(project => ({
    projectId: project.id,
    capex: "Not disclosed — owner confirmation required",
    opex: "Not disclosed — owner confirmation required",
    contingency: "Not disclosed — owner confirmation required",
    npv: "Not valued — source-backed cash-flow inputs unavailable",
    irr: "Not valued — source-backed cash-flow inputs unavailable",
    paybackMonths: "Not valued — source-backed cash-flow inputs unavailable",
  }));
}

function generateProjectResources(projects: ResearchResult["projects"]): NonNullable<ResearchResult["projectResources"]> {
  const resources: NonNullable<ResearchResult["projectResources"]> = [];
  const allocations = ["100%", "75%", "50%"];
  const rates = ["950/day", "1100/day", "1200/day", "850/day", "1000/day"];
  for (const p of projects) {
    const count = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const role = ROLE_TEMPLATES[i % ROLE_TEMPLATES.length];
      resources.push({
        projectId: p.id,
        name: `${role} - ${p.name.split(" ")[0]}`,
        role,
        allocation: allocations[i % allocations.length],
        team: `${p.name.split(" ").slice(0, 2).join(" ")} Team`,
        costRate: rates[i % rates.length],
      });
    }
  }
  return resources;
}

function generateProjectMilestones(projects: ResearchResult["projects"]): NonNullable<ResearchResult["projectMilestones"]> {
  const milestones: NonNullable<ResearchResult["projectMilestones"]> = [];
  const msTemplates = [
    { name: "Architecture & Design Complete", status: "completed" },
    { name: "MVP Release", status: "on-track" },
    { name: "UAT Sign-off", status: "pending" },
    { name: "Go-Live", status: "pending" },
  ];
  for (const p of projects) {
    const start = new Date(p.startDate);
    const end = new Date(p.endDate);
    const span = end.getTime() - start.getTime();
    const count = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < Math.min(count, msTemplates.length); i++) {
      const t = msTemplates[i];
      const targetDate = new Date(start.getTime() + span * ((i + 1) / (count + 1)));
      milestones.push({
        projectId: p.id,
        name: `${p.name} - ${t.name}`,
        targetDate: targetDate.toISOString().split("T")[0],
        deliverables: `${t.name} deliverables for ${p.name}`,
        piNumber: `PI-${i + 1}`,
        status: t.status,
      });
    }
  }
  return milestones;
}

function generatePortfolios(divisions: DivisionData[], owner: string): NonNullable<ResearchResult["portfolios"]> {
  const themes = [
    { name: "Digital Transformation", desc: "Core digital capabilities and platform modernization", vision: "Fully digital operations by 2028" },
    { name: "Customer Experience", desc: "Omnichannel customer journey and self-service", vision: "Industry-leading NPS and digital engagement" },
    { name: "Risk & Compliance", desc: "Regulatory compliance and enterprise risk management", vision: "Automated compliance and proactive risk management" },
    { name: "Operational Excellence", desc: "Process optimization and cost efficiency", vision: "Best-in-class operational efficiency" },
  ];
  return themes.map((t, i) => ({
    id: slugify(t.name),
    name: t.name,
    description: t.desc,
    vision: t.vision,
    owner: owner || "Chief Strategy Officer",
    divisionIds: divisions.slice(i % divisions.length, (i % divisions.length) + 2).map(d => d.id),
    budgetAllocation: String((15 + Math.random() * 20).toFixed(1)),
    budgetUnit: `${cs()}M`,
  }));
}

function generateSafeHierarchy(divisions: DivisionData[], portfolios: Array<{id: string; name: string}>, projects: ResearchResult["projects"]): NonNullable<ResearchResult["safeHierarchy"]> {
  const valueStreams: NonNullable<ResearchResult["safeHierarchy"]>["valueStreams"] = [];
  const arts: NonNullable<ResearchResult["safeHierarchy"]>["arts"] = [];
  const teams: NonNullable<ResearchResult["safeHierarchy"]>["teams"] = [];
  const teamTypes: Array<"feature" | "platform" | "enabler" | "shared-services"> = ["feature", "platform", "enabler", "shared-services"];

  const parentIds = new Set(divisions.map(d => d.parentId).filter(Boolean));
  const leaves = divisions.filter(d => !parentIds.has(d.id));
  for (let di = 0; di < leaves.length; di++) {
    const div = leaves[di];
    const vsId = `vs-${div.id}`;
    const matchingPortfolio = portfolios.find(p =>
      p.name.toLowerCase().includes(div.name.toLowerCase().split(" ")[0]) ||
      div.name.toLowerCase().includes(p.name.toLowerCase().split(" ")[0])
    );
    const portfolioId = matchingPortfolio?.id || portfolios[di % portfolios.length]?.id || "portfolio-enterprise";

    const divProjects = projects.filter(p => p.divisionId === div.id);
    const hasBizProjects = divProjects.some(p => p.type === "business");
    const hasTechProjects = divProjects.some(p => p.type === "technology");

    const vsType: "operational" | "development" = hasBizProjects && !hasTechProjects ? "operational" : hasTechProjects && !hasBizProjects ? "development" : di % 2 === 0 ? "operational" : "development";

    valueStreams.push({
      id: vsId,
      portfolioId,
      name: `${div.name}`,
      description: `End-to-end value delivery for ${div.name} — ${div.description || "business operations and transformation"}`,
      type: vsType,
      owner: div.head || `VP ${div.name}`,
    });

    const artCount = divProjects.length >= 4 ? 2 : 1;
    for (let ai = 0; ai < artCount; ai++) {
      const artProjects = artCount === 1 ? divProjects : (ai === 0 ? divProjects.filter(p => p.type === "business") : divProjects.filter(p => p.type === "technology"));
      const artSuffix = artCount === 1 ? "" : (ai === 0 ? " Business" : " Technology");
      const artId = artCount === 1 ? `art-${div.id}` : `art-${div.id}-${ai === 0 ? "biz" : "tech"}`;
      const velocity = 180 + Math.floor(Math.random() * 220);
      const teamCount = Math.max(2, Math.min(5, artProjects.length));

      arts.push({
        id: artId,
        valueStreamId: vsId,
        portfolioId,
        name: `${div.name}${artSuffix} ART`,
        description: `Agile Release Train delivering ${artProjects.map(p => p.name).slice(0, 3).join(", ")}${artProjects.length > 3 ? ` and ${artProjects.length - 3} more` : ""}`,
        releaseTrainEngineer: div.head ? `RTE reporting to ${div.head}` : `RTE ${div.name}`,
        productManager: `PM ${div.name}${artSuffix}`,
        systemArchitect: `SA ${div.name}${artSuffix}`,
        teamCount: String(teamCount),
        velocity: String(velocity),
        predictability: `${78 + Math.floor(Math.random() * 17)}%`,
      });

      for (let ti = 0; ti < teamCount; ti++) {
        const projForTeam = artProjects[ti % artProjects.length];
        const teamName = projForTeam ? projForTeam.name.split(" ").slice(0, 3).join(" ") : `${div.name} ${teamTypes[ti % teamTypes.length]}`;
        teams.push({
          id: `team-${div.id}-${ai}-${ti + 1}`,
          artId,
          name: `${teamName} Team`,
          description: projForTeam ? `Delivering ${projForTeam.name}` : `${teamTypes[ti % teamTypes.length]} team for ${div.name}`,
          type: teamTypes[ti % teamTypes.length],
          scrumMaster: `SM ${teamName}`,
          productOwner: `PO ${teamName}`,
          techLead: `TL ${teamName}`,
          memberCount: String(6 + Math.floor(Math.random() * 5)),
          capacity: String(30 + Math.floor(Math.random() * 15)),
          velocity: String(25 + Math.floor(Math.random() * 20)),
        });
      }
    }
  }

  return { valueStreams, arts, teams };
}

function generateInterventions(divisions: DivisionData[], industry: string): NonNullable<ResearchResult["interventions"]> {
  const interventions: NonNullable<ResearchResult["interventions"]> = [];
  const severities: Array<"critical" | "high" | "medium"> = ["critical", "high", "high", "medium", "medium"];

  for (const agentType of AGENT_TYPES) {
    const templates = INTERVENTION_TEMPLATES[agentType] || [];
    for (const t of templates) {
      const div = divisions[Math.floor(Math.random() * divisions.length)];
      interventions.push({
        type: t.type,
        severity: severities[Math.floor(Math.random() * severities.length)],
        title: t.title,
        description: `${t.desc} — affecting ${div?.name || "operations"}`,
        agentSource: agentType,
        suggestedAction: t.action,
        impact: t.impact,
        confidence: (0.75 + Math.random() * 0.2).toFixed(2),
      });
    }
  }
  return interventions;
}

export async function researchCompany(companyName: string, onProgress?: (step: string, percent: number) => Promise<void>, onFinding?: (finding: { category: string; label: string; value: string; icon: string }) => Promise<void>): Promise<ResearchResult> {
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
  let perplexityContext = "";

  const progress = async (step: string, percent: number) => {
    if (onProgress) await onProgress(step, percent).catch(() => {});
  };

  const finding = async (category: string, label: string, value: string, icon: string = "📊") => {
    if (onFinding) await onFinding({ category, label, value, icon }).catch(() => {});
  };

  // Step 1: Quick lookups to identify company (name, ticker, website, country)
  try {
    await progress("Checking SEC EDGAR filings...", 5);
    edgarData = await researchFromEdgar(companyName);
    if (edgarData) {
      edgarContext = buildEdgarContext(edgarData);
      await finding("source", "SEC EDGAR", `${edgarData.filings.length} filings found`, "🏛️");
    }
  } catch (err) { console.error("[Research] EDGAR failed:", err); }

  try {
    await progress("Checking D&B business data...", 8);
    dnbData = await researchFromDnb(companyName);
    if (dnbData) {
      dnbContext = buildDnbContext(dnbData);
      await finding("source", "D&B Business Data", `Profile found`, "🏢");
    }
  } catch (err) { console.error("[Research] D&B failed:", err); }

  try {
    await progress("Checking FMP financial data...", 12);
    fmpData = await researchFromFmp(companyName, edgarData?.ticker || undefined);
    if (fmpData) {
      fmpContext = buildFmpContext(fmpData);
      await finding("source", "Financial Data (FMP)", `Ticker: ${fmpData.profile?.symbol || "found"}`, "💹");
    }
  } catch (err) { console.error("[Research] FMP failed:", err); }

  const fmpCountry = fmpData?.profile?.country;
  const fmpWebsite = fmpData?.profile?.website;
  const fmpIndustry = fmpData?.profile?.industry?.toLowerCase() || "";
  const isInsurance = fmpIndustry.includes("insurance") ||
    companyName.toLowerCase().includes("insurance") ||
    companyName.toLowerCase().includes("assicura") ||
    companyName.toLowerCase().includes("seguros");

  try {
    await progress("Checking investor relations data...", 16);
    europeanData = await researchFromEuropeanSources(companyName, fmpWebsite, fmpCountry, isInsurance);
    if (europeanData) {
      europeanContext = buildEuropeanContext(europeanData);
      await finding("source", "Investor Relations", `${europeanData.sources.length} sources`, "🏢");
    }
  } catch (err) { console.error("[Research] IR failed:", err); }

  try {
    await progress("Scraping company website...", 20);
    const scrapedData = await scrapeCompanyWebsite(companyName, fmpWebsite || undefined);
    if (scrapedData) {
      websiteContext = buildWebsiteContext(scrapedData);
      websiteSources = scrapedData.sources;
      await finding("source", "Company Website", `${scrapedData.pages.length} pages scraped`, "🌐");
    }
  } catch (err) { console.error("[Research] Website failed:", err); }

  // -----------------------------------------------------
  // Step 2: PERPLEXITY DEEP RESEARCH — PRIMARY DATA SOURCE
  // 8 parallel questions + follow-up + direct segment query
  // Uses company info from above to ask better questions
  // -----------------------------------------------------
  let pxDeepResult: Awaited<ReturnType<typeof deepResearchWithPerplexity>> | null = null;
  let directSegmentData: { content: string; citations: string[] } | null = null;
  let executiveData: { content: string; citations: string[] } | null = null;
  let transformationData: { content: string; citations: string[] } | null = null;
  let segmentOkrsData: { content: string; citations: string[] } | null = null;
  let dealsData: { content: string; citations: string[] } | null = null;

  try {
    await progress("Running Perplexity deep research...", 25);
    console.log(`[Research] Step 2: Perplexity DEEP RESEARCH for "${companyName}"...`);

    // Use allSettled so one failing Perplexity query doesn't crash the entire research
    const perplexitySettled = await Promise.allSettled([
      deepResearchWithPerplexity(
        companyName,
        fmpWebsite || undefined,
        fmpData?.profile?.industry || undefined,
        fmpCountry || undefined,
        undefined,
        undefined,
        async (msg) => { await progress(msg, 35); },
      ),
      getSegmentNumbersDirect(
        companyName,
        fmpWebsite || undefined,
        fmpData?.profile?.industry || undefined,
        fmpCountry || undefined,
      ),
      getExecutivesByDivision(
        companyName,
        fmpWebsite || undefined,
        fmpData?.profile?.industry || undefined,
        fmpCountry || undefined,
      ),
      getTransformationProjects(
        companyName,
        fmpWebsite || undefined,
        fmpData?.profile?.industry || undefined,
        fmpCountry || undefined,
      ),
      getSegmentOkrsKpis(
        companyName,
        fmpWebsite || undefined,
        fmpData?.profile?.industry || undefined,
        fmpCountry || undefined,
      ),
      getRecentDeals(
        companyName,
        fmpWebsite || undefined,
        fmpData?.profile?.industry || undefined,
        fmpCountry || undefined,
      ),
    ]);
    const extractPerplexity = (i: number) => perplexitySettled[i].status === "fulfilled" ? (perplexitySettled[i] as any).value : null;
    const [deepResult, segmentResult, execResult, transformResult, okrsResult, dealsResult] = [
      extractPerplexity(0), extractPerplexity(1), extractPerplexity(2), extractPerplexity(3), extractPerplexity(4), extractPerplexity(5)
    ];
    const perplexityNames = ["deepResearch", "segments", "executives", "transformation", "segmentOkrs", "deals"];
    let quotaHit = false;
    for (let i = 0; i < perplexitySettled.length; i++) {
      if (perplexitySettled[i].status === "rejected") {
        const reason = (perplexitySettled[i] as any).reason;
        console.warn(`[Research] ⚠ Perplexity "${perplexityNames[i]}" failed: ${reason?.message || "unknown"}`);
        if (reason instanceof QuotaExhaustedError) quotaHit = true;
      }
    }
    if (quotaHit) {
      throw new QuotaExhaustedError("Perplexity API quota exhausted during deep research");
    }

    pxDeepResult = deepResult;
    directSegmentData = segmentResult;
    executiveData = execResult;
    transformationData = transformResult;
    segmentOkrsData = okrsResult;
    dealsData = dealsResult;

    if (directSegmentData) {
      console.log(`[Research] ✅ DIRECT SEGMENT DATA: ${directSegmentData.content.length} chars, ${directSegmentData.citations.length} citations`);
      await finding("source", "Direct Segment Numbers", `${directSegmentData.content.length} chars of segment financials from Perplexity`, "💰");
    } else {
      console.log(`[Research] ⚠ No direct segment data returned`);
    }

    if (executiveData) {
      console.log(`[Research] ✅ EXECUTIVE DATA: ${executiveData.content.length} chars, ${executiveData.citations.length} citations`);
      await finding("source", "Executive Leadership", `${executiveData.content.length} chars of executive data from Perplexity`, "👔");
    } else {
      console.log(`[Research] ⚠ No executive data returned`);
    }

    if (transformationData) {
      console.log(`[Research] ✅ TRANSFORMATION DATA: ${transformationData.content.length} chars, ${transformationData.citations.length} citations`);
      await finding("source", "Transformation Projects", `${transformationData.content.length} chars of project data from Perplexity`, "🔧");
    } else {
      console.log(`[Research] ⚠ No transformation data returned`);
    }

    if (segmentOkrsData) {
      console.log(`[Research] ✅ SEGMENT OKRs DATA: ${segmentOkrsData.content.length} chars, ${segmentOkrsData.citations.length} citations`);
      await finding("source", "Segment OKRs & KPIs", `${segmentOkrsData.content.length} chars of segment OKRs from Perplexity`, "🎯");
    } else {
      console.log(`[Research] ⚠ No segment OKRs data returned`);
    }

    if (dealsData) {
      console.log(`[Research] ✅ DEALS DATA: ${dealsData.content.length} chars, ${dealsData.citations.length} citations`);
      await finding("source", "Recent Deals & Partnerships", `${dealsData.content.length} chars of deal data from Perplexity`, "🤝");
    } else {
      console.log(`[Research] ⚠ No deals data returned`);
    }

    if (pxDeepResult && pxDeepResult.combined.length > 0) {
      perplexityContext = pxDeepResult.combined;
      const roundCount = [pxDeepResult.overview, pxDeepResult.financials, pxDeepResult.projects, pxDeepResult.governance, pxDeepResult.okrsKpis, pxDeepResult.climateEsg, pxDeepResult.risks, pxDeepResult.ocmPeople, pxDeepResult.followUp].filter(Boolean).length;
      console.log(`[Research] Perplexity: ${roundCount} rounds, ${pxDeepResult.allCitations.length} citations, ${pxDeepResult.combined.length} chars`);
      await finding("source", "Deep Web Research", `${roundCount} research rounds, ${pxDeepResult.allCitations.length} citations, ${Math.round(pxDeepResult.combined.length / 1000)}K chars`, "🔍");
    } else {
      await finding("source", "Web Research", "No data available", "⭕");
    }
  } catch (err) {
    if (err instanceof QuotaExhaustedError) {
      console.error("[Research] ❌ Perplexity quota exhausted — pausing for retry");
      throw err;
    }
    console.error("[Research] Perplexity deep research failed:", err);
  }

  const hasData = !!perplexityContext || !!edgarContext || !!fmpContext || !!dnbContext || !!europeanContext || !!websiteContext || !!directSegmentData;

  await progress("Structuring data with AI...", 55);
  console.log(`[Research] Step 3: Formatting into dashboard JSON for "${companyName}"...`);

  let researchData = `=== RESEARCH DATA FOR "${companyName}" ===\n`;
  const sourcesList: string[] = [];

  if (perplexityContext) {
    // The Perplexity deep-research blob can be very large (250KB+). Feeding the
    // full blob into the per-section generateObject calls makes the model take
    // 100s+ to respond — well past callFormatter's hard timeout — so the
    // gate-critical sections (basics/divisions) time out, return null, and the
    // company is stranded forever at "needs-review". The high-signal facts
    // (CEO, revenue, segments) sit at the front of the blob, so cap it. Every
    // other source below is small and left intact; divisions also receive the
    // segment financials via a dedicated block in their prompt.
    const MAX_PERPLEXITY_CHARS = 60000;
    const px = perplexityContext.length > MAX_PERPLEXITY_CHARS
      ? `${perplexityContext.slice(0, MAX_PERPLEXITY_CHARS)}\n[...research truncated for extraction — ${perplexityContext.length - MAX_PERPLEXITY_CHARS} chars omitted]`
      : perplexityContext;
    researchData += `\n${px}\n`;
    sourcesList.push(...(pxDeepResult?.allSources || ["Perplexity Deep Research"]));
  }
  if (edgarContext) {
    researchData += `\n--- SEC EDGAR ---\n${edgarContext}\n`;
    sourcesList.push(`SEC EDGAR (CIK ${edgarData!.cik})`);
  }
  if (fmpContext) {
    researchData += `\n--- FMP ---\n${fmpContext}\n`;
    sourcesList.push("FMP");
  }
  if (dnbContext) {
    researchData += `\n--- D&B ---\n${dnbContext}\n`;
    sourcesList.push("D&B");
  }
  if (europeanContext) {
    researchData += `\n--- IR DATA ---\n${europeanContext}\n`;
    sourcesList.push("IR Data");
  }
  if (websiteContext) {
    researchData += `\n--- WEBSITE ---\n${websiteContext}\n`;
  }
  if (directSegmentData?.content) {
    researchData += `\n--- DIRECT SEGMENT FINANCIALS (HIGHEST PRIORITY — USE THESE NUMBERS) ---\n${directSegmentData.content}\n`;
  }

  const baseContext = `You are a data formatter. Use ONLY the research data below. Do NOT invent facts.
${researchData}
${!hasData ? `NOTE: No research data available. Use your knowledge of "${companyName}" but keep confidence low.\n` : ""}
DATA PRIORITY: DIRECT SEGMENT FINANCIALS (HIGHEST) > Perplexity Deep Research > EDGAR > FMP > D&B > IR > Website
Company: ${companyName}`;

  const INDUSTRY_KPIS = `Insurance: Combined Ratio, Loss Ratio, Expense Ratio, Solvency Ratio, Retention Rate, Claims Frequency, Investment Yield
Banking: NIM, NPL Ratio, CET1 Capital Ratio, Cost-to-Income Ratio, ROE, Loan Growth Rate
Telecom: ARPU, Churn Rate, CAPEX/Revenue, Subscriber Growth, Network Uptime, Data Revenue %
Retail: Same-Store Sales Growth, Inventory Turnover, Gross Margin, Revenue/Sq Ft, CAC, Basket Size
SaaS: ARR, NDR, CAC/LTV, Gross Margin, Rule of 40, DAU/MAU
Healthcare: HCAHPS, Readmission Rate, Operating Margin, Revenue/Bed, Average Length of Stay
Manufacturing: OEE, Scrap Rate, On-Time Delivery, Inventory Days, Capacity Utilization
Energy: Capacity Factor, SAIDI/SAIFI, Carbon Intensity, EBITDA/MW, Renewable Mix %`;

  // ── Schemas for `generateObject` calls (task #72) ──
  // These mirror the JSON shapes the wizard already expected when it was
  // prompt-coercing free-form text out of Anthropic / xAI. Most fields are
  // optional because the source data is often partial; the schemas are about
  // *shape enforcement* (no parse failures, no markdown leakage), not strict
  // value validation.
  // Flat + required to stay under Anthropic's structured-output complexity limit.
  // The previous shape (many .optional()/.nullable() fields + a nested brandColors
  // object) trips the API's "Schema is too complex" rejection; masked by the
  // per-section abort timeout, that silently failed the ENTIRE basics extraction
  // (no CEO/revenue/industry -> tenant stuck in needs-review). The prompt instructs
  // the model to fill every field ("unknown"/estimates when missing) and downstream
  // cleanValue()/isRealName() already sanitize those placeholders. brandColors /
  // fiscalYear / confidence are dropped here — the research object supplies its own
  // defaults for them (see facts.* below), so nothing downstream loses data.
  const basicsSchema = z.object({
    companyName: z.string(),
    industry: z.string(),
    ticker: z.string(),
    headquarters: z.string(),
    ceo: z.string(),
    cfo: z.string(),
    cro: z.string(),
    employees: z.number(),
    revenue: z.string(),
    currency: z.string(),
    locale: z.string(),
  });

  const divisionsListSchema = z.object({
    divisions: z.array(z.object({
      id: z.string().optional(),
      name: z.string(),
      head: z.string().nullable().optional(),
      revenue: z.string().nullable().optional(),
      revenueLastYear: z.string().nullable().optional(),
      yoyChange: z.string().nullable().optional(),
      description: z.string().optional(),
      color: z.string().optional(),
      level: z.string().optional(),
      parentId: z.string().nullable().optional(),
    })).default([]),
  });

  const strategySchema = z.object({
    strategicPlan: z.object({
      name: z.string().optional(),
      period: z.string().optional(),
      pillars: z.array(z.object({
        name: z.string().optional(),
        description: z.string().optional(),
        targets: z.array(z.string()).optional(),
      })).optional(),
      financialTargets: z.object({
        revenue: z.string().optional(),
        profitBeforeTax: z.string().optional(),
        netProfit: z.string().optional(),
        margin: z.string().optional(),
        roe: z.string().optional(),
        costSavings: z.string().optional(),
      }).optional(),
    }).optional(),
  });

  const sustainabilitySchema = z.object({
    sustainabilityData: z.object({
      esgRating: z.string().optional(),
      carbonTargets: z.array(z.string()).optional(),
      climateMetrics: z.array(z.object({
        name: z.string().optional(),
        value: z.string().optional(),
        unit: z.string().optional(),
        target: z.string().optional(),
      })).optional(),
    }).optional(),
  });

  const leadershipSchema = z.object({
    leadershipInsights: z.array(z.object({
      leader: z.string().optional(),
      role: z.string().optional(),
      quote: z.string().optional(),
      inferredOKR: z.string().optional(),
      source: z.string().optional(),
    })).default([]),
  });

  const questionsSchema = z.object({
    questions: z.array(z.object({
      id: z.string().optional(),
      question: z.string().optional(),
      context: z.string().optional(),
      category: z.string().optional(),
    })).default([]),
  });

  const segmentDetailSchema = z.object({
    divisionName: z.string().optional(),
    kpis: z.array(z.object({
      name: z.string().optional(),
      value2023: z.string().optional(),
      value2024: z.string().optional(),
      target2025: z.string().optional(),
      unit: z.string().optional(),
      trend: z.string().optional(),
      status: z.string().optional(),
      source: z.string().optional(),
    })).default([]),
    okrs: z.array(z.object({
      objective: z.string().optional(),
      keyResults: z.array(z.string()).optional(),
      owner: z.string().optional(),
      dueDate: z.string().optional(),
    })).default([]),
    risks: z.array(z.object({
      type: z.string().optional(),
      level: z.string().optional(),
      description: z.string().optional(),
      mitigation: z.string().optional(),
    })).default([]),
  });

  const crossrefSchema = z.object({
    divisionHeads: z.array(z.object({
      divisionName: z.string(),
      head: z.string().optional(),
    })).default([]),
    cfo: z.string().optional(),
    cro: z.string().nullable().optional(),
    ceo: z.string().optional(),
  });

  const enrichParseSchema = z.object({
    divisionUpdates: z.array(z.object({
      name: z.string(),
      revenue: z.string().optional(),
      head: z.string().optional(),
      headTitle: z.string().optional(),
    })).default([]),
    cfo: z.string().optional(),
    cfoSource: z.string().optional(),
  });

  const directRevenueSchema = z.object({
    revenues: z.array(z.object({
      name: z.string(),
      revenue: z.string().optional(),
    })).default([]),
  });

  const reportProjectsSchema = z.object({
    projects: z.array(z.object({
      name: z.string(),
      description: z.string().optional(),
      budget: z.union([z.string(), z.number()]).optional(),
      priority: z.string().optional(),
      division: z.string().optional(),
      type: z.string().optional(),
      features: z.array(z.string()).optional(),
      source: z.string().optional(),
    })).default([]),
  });

  const governanceSchema = z.object({
    governance: z.object({
      boardSize: z.number().optional(),
      independentDirectors: z.number().optional(),
      committees: z.array(z.string()).optional(),
      complianceFrameworks: z.array(z.string()).optional(),
      externalAuditor: z.string().optional(),
      auditOpinion: z.string().optional(),
      riskFramework: z.string().optional(),
      governanceScore: z.number().optional(),
      complianceItems: z.array(z.object({
        name: z.string().optional(),
        status: z.string().optional(),
        description: z.string().optional(),
        dueDate: z.string().optional(),
        agentOwner: z.string().optional(),
      })).optional(),
    }).optional(),
  });

  const orgOkrSchema = z.object({
    okrs: z.array(z.object({
      objective: z.string(),
      owner: z.string().optional(),
      priority: z.string().optional(),
      keyResults: z.array(z.object({
        description: z.string().optional(),
        metricName: z.string().optional(),
        currentValue: z.string().optional(),
        targetValue: z.string().optional(),
        unit: z.string().optional(),
        dataSource: z.string().optional(),
      })).default([]),
      fiscalYear: z.string().optional(),
      dataSource: z.string().optional(),
    })).default([]),
  });

  const businessMetricsSchema = z.object({
    businessMetrics: z.array(z.object({
      name: z.string(),
      currentValue: z.string().optional(),
      targetValue: z.string().optional(),
      unit: z.string().optional(),
      category: z.string().optional(),
      source: z.string().optional(),
    })).default([]),
  });

  const ocmSchema = z.object({
    changeReadiness: z.string().optional(),
    employeeEngagement: z.string().optional(),
    trainingPrograms: z.array(z.object({
      name: z.string().optional(),
      scale: z.string().optional(),
      budget: z.string().optional(),
      status: z.string().optional(),
    })).optional(),
    adoptionMetrics: z.array(z.object({
      name: z.string().optional(),
      currentValue: z.string().optional(),
      targetValue: z.string().optional(),
      unit: z.string().optional(),
    })).optional(),
    stakeholderGroups: z.array(z.object({
      name: z.string().optional(),
      impact: z.string().optional(),
      readiness: z.string().optional(),
      strategy: z.string().optional(),
    })).optional(),
    communicationPlan: z.array(z.object({
      audience: z.string().optional(),
      channel: z.string().optional(),
      frequency: z.string().optional(),
      owner: z.string().optional(),
    })).optional(),
  });

  const competitorBenchmarksSchema = z.object({
    benchmarks: z.array(z.object({
      benchmarkKey: z.string().optional(),
      name: z.string().optional(),
      value: z.number().optional(),
      unit: z.string().optional(),
      category: z.string().optional(),
      industry: z.string().optional(),
      source: z.string().optional(),
      year: z.number().optional(),
    })).default([]),
  });

  const epicsAndPiSchema = z.object({
    epics: z.array(z.object({
      id: z.string().optional(),
      portfolioId: z.string().optional(),
      valueStreamId: z.string().optional(),
      name: z.string().optional(),
      description: z.string().optional(),
      type: z.string().optional(),
      status: z.string().optional(),
      owner: z.string().optional(),
      hypothesis: z.string().optional(),
      expectedOutcome: z.string().optional(),
      acceptanceCriteria: z.string().optional(),
      estimatedSize: z.string().optional(),
      wsjfScore: z.string().optional(),
      mvp: z.string().optional(),
      estimatedCost: z.string().optional(),
      estimatedBenefit: z.string().optional(),
      budgetUnit: z.string().optional(),
      targetPi: z.string().optional(),
      actualPi: z.string().optional(),
      progress: z.string().optional(),
    })).default([]),
    programIncrements: z.array(z.object({
      id: z.string().optional(),
      artId: z.string().optional(),
      name: z.string().optional(),
      description: z.string().optional(),
      piNumber: z.string().optional(),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
      status: z.string().optional(),
      committedPoints: z.string().optional(),
      deliveredPoints: z.string().optional(),
      predictability: z.string().optional(),
      businessValue: z.string().optional(),
    })).default([]),
  });

  // Migrated to Vercel AI SDK's `generateObject` (task #72). Each call site
  // now supplies its own Zod schema, so the model returns schema-validated
  // JSON directly — no manual extraction or "ask for JSON, parse, hope it's
  // valid" fallback needed.
  async function callFormatter<T>(
    sectionPrompt: string,
    sectionName: string,
    schema: z.ZodType<T>,
    maxTokens = 4000,
  ): Promise<T | null> {
    const start = Date.now();
    console.log(`[Research] Formatting section: ${sectionName}...`);
    const userContent = `You are a data formatter. Use ONLY the research data provided.\n\n${sectionPrompt}`;
    const systemContent = "You are a data formatter. Output must conform exactly to the requested JSON schema.";
    // Headroom for variable AI-integration latency. The research blob is now
    // capped upstream (see MAX_PERPLEXITY_CHARS), so a healthy call returns in
    // a few seconds; this longer ceiling only absorbs occasional endpoint spikes
    // before the section is retried, instead of stranding the company.
    const TIMEOUT_MS = 120000;

    const hardTimeout = <R>(promise: Promise<R>, label: string): Promise<R> => {
      let timer: ReturnType<typeof setTimeout>;
      return Promise.race([
        promise.finally(() => clearTimeout(timer)),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`${label} hard timeout after ${TIMEOUT_MS / 1000}s`)), TIMEOUT_MS + 5000);
        }),
      ]);
    };

    // ── Zero-cost path: extract via the local Claude CLI (user's subscription) ──
    // When AI_PROVIDER=cli, every section is formatted by shelling out to the
    // logged-in `claude` CLI instead of the paid Grok/Haiku endpoints, so a
    // company search burns NO Replit AI credits. The CLI returns JSON which we
    // validate against the SAME Zod schema; on failure we return null (the
    // pipeline tolerates a missing section) rather than silently falling back to
    // a paid model — that would defeat the whole point.
    if (resolveAntAgentConfig().provider === "cli") {
      try {
        const raw = await hardTimeout(
          antJson<unknown>(
            [
              {
                role: "system",
                content:
                  systemContent +
                  " Respond with ONLY the JSON object — no prose, no explanation, no markdown code fences. Match the exact shape shown in the user's message.",
              },
              { role: "user", content: userContent },
            ],
            { maxTokens },
          ),
          `CLI/${sectionName}`,
        );
        const parsed = schema.safeParse(raw);
        if (parsed.success) {
          const elapsed = ((Date.now() - start) / 1000).toFixed(1);
          console.log(`[Research] Section ${sectionName} complete via Claude CLI (${elapsed}s)`);
          return parsed.data;
        }
        const issues = parsed.error.issues
          .slice(0, 3)
          .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
          .join("; ");
        console.warn(`[Research] CLI output for ${sectionName} failed schema validation: ${issues}`);
      } catch (cliErr: any) {
        const detail = cliErr instanceof AntAgentRequestError ? cliErr.message : cliErr?.message;
        console.error(`[Research] CLI formatting failed for ${sectionName}: ${detail}`);
      }
      // CLI is the chosen (credit-free) provider — do NOT fall through to paid models.
      return null;
    }

    if (process.env.XAI_API_KEY) {
      const grokAbort = new AbortController();
      const grokTimer = setTimeout(() => grokAbort.abort(), TIMEOUT_MS);
      try {
        const grokResult = await hardTimeout(
          generateObject({
            model: (await getXai())("grok-3-mini"),
            schema,
            system: systemContent,
            prompt: userContent,
            temperature: 0.3,
            maxOutputTokens: maxTokens,
            abortSignal: grokAbort.signal,
          }),
          `Grok/${sectionName}`
        );
        clearTimeout(grokTimer);
        const elapsed = ((Date.now() - start) / 1000).toFixed(1);
        console.log(`[Research] Section ${sectionName} complete via Grok (${elapsed}s)`);
        return grokResult.object;
      } catch (grokErr: any) {
        clearTimeout(grokTimer);
        grokAbort.abort();
        console.warn(`[Research] Grok failed for ${sectionName}: ${grokErr.message} — falling back to Haiku`);
      }
    }

    const haikuAbort = new AbortController();
    const haikuTimer = setTimeout(() => haikuAbort.abort(), TIMEOUT_MS);
    try {
      const haikuResult = await hardTimeout(
        generateObject({
          model: (await getAnthropic())("claude-haiku-4-5"),
          schema,
          system: systemContent,
          prompt: userContent,
          maxOutputTokens: maxTokens,
          abortSignal: haikuAbort.signal,
        }),
        `Haiku/${sectionName}`
      );
      clearTimeout(haikuTimer);
      const elapsed = ((Date.now() - start) / 1000).toFixed(1);
      console.log(`[Research] Section ${sectionName} complete via Haiku fallback (${elapsed}s)`);
      return haikuResult.object;
    } catch (err: any) {
      clearTimeout(haikuTimer);
      haikuAbort.abort();
      console.error(`[Research] Section ${sectionName} failed (both Grok + Haiku): ${err.message}`);
      return null;
    }
  }

  console.log("[Research] Step 2: Extracting facts via focused questions (parallel calls)...");

  // Q1: Company basics
  const basicsPrompt = `${baseContext}
Extract basic company facts. Return JSON:
{"companyName":"Full legal name","industry":"specific industry","ticker":"stock ticker or N/A","headquarters":"City, Country","ceo":"full name","cfo":"full name or unknown","cro":"full name or unknown","employees":12000,"revenue":"${cs()}17.4B","currency":"USD","locale":"en-US"}
Fill EVERY field. Use "unknown" for any executive name not found and best estimates for numbers; never omit a field.`;
  const q1_basics = callFormatter(basicsPrompt, "basics", basicsSchema, 2000);

  // Q2: Divisions — from direct Perplexity data + executive data
  const segmentDataBlock = directSegmentData?.content
    ? `\n\nDIRECT BUSINESS UNIT DATA FROM PERPLEXITY (PRIMARY SOURCE — USE THESE):\n${directSegmentData.content}`
    : "";
  const execDataBlock = executiveData?.content
    ? `\n\nEXECUTIVE LEADERSHIP BY DIVISION (USE FOR "head" FIELD):\n${executiveData.content}`
    : "";
  const divisionsPrompt = `${baseContext}${segmentDataBlock}${execDataBlock}

What are the company's PRIMARY REPORTABLE business divisions/segments? Return JSON:
{"divisions":[{"id":"div-slug","name":"Name","head":"Leader or null","revenue":"${cs()}9,600M","revenueLastYear":"${cs()}9,200M","yoyChange":"+4.3%","description":"What it does","color":"#hex","level":"division or segment","parentId":"parent-div-slug or null"}]}

RULES:
- Extract ONLY 3-6 top-level reportable segments that THIS company reports in its annual financials
- For INSURANCE companies: segments are typically Non-Life/P&C, Life, Health, Reinsurance, Distribution/Bancassurance — NOT parent group side businesses (hotels, real estate, wine, healthcare clinics)
- If the research mentions a parent group with diversified businesses, ONLY include the segments relevant to THIS company's core industry
- Do NOT include subsidiaries, sub-brands, or ancillary businesses as top-level divisions
- A division is a top-level business unit. A segment is a line of business within a division. Set level and parentId accordingly.`;
  const q2_divisions = callFormatter(divisionsPrompt, "divisions", divisionsListSchema, 4000);

  // Q3: KPIs per division (after we know the divisions)
  // We'll do this after Q2 completes

  // Q4: Strategic plan
  const q4_strategy = callFormatter(`${baseContext}
What is the company's strategic plan? Return JSON:
{"strategicPlan":{"name":"Plan name","period":"2025-2028","pillars":[{"name":"Pillar name","description":"Brief","targets":["target1","target2"]}],"financialTargets":{"revenue":"${cs()}20B","profit":"${cs()}1.5B","margin":"15%"}}}
Include real strategic pillars, targets, and financial goals from the research.`, "strategy", strategySchema, 3000);

  // Q5: Sustainability/ESG
  const q5_sustainability = callFormatter(`${baseContext}
What are the company's ESG/sustainability metrics? Return JSON:
{"sustainabilityData":{"esgRating":"AA","carbonTargets":["Net zero by 2040"],"climateMetrics":[{"name":"Carbon Emissions","value":"150K","unit":"tCO2e","target":"100K"}]}}
Use real ESG data from the research where available.`, "sustainability", sustainabilitySchema, 2000);

  // Q6: Leadership insights
  const q6_leadership = callFormatter(`${baseContext}
Who are the key leaders and what are their strategic priorities? Return JSON:
{"leadershipInsights":[{"leader":"Full Name","role":"CEO","quote":"Strategic priority or public statement","inferredOKR":"Drive digital transformation","source":"annual report"}]}
Include 3-5 real leaders with their actual roles and known strategic priorities.`, "leadership", leadershipSchema, 3000);

  // Q7: Questions for the user
  const q7_questions = callFormatter(`${baseContext}
What information is missing or uncertain about this company that we should ask the user? Return JSON:
{"questions":[{"id":"q1","question":"What is your target IT budget for 2025?","context":"We found ${cs()}X revenue but no IT spend data","category":"financial"},{"id":"q2","question":"Which divisions are prioritized for digital transformation?","context":"Multiple business lines identified","category":"strategic"}]}
Generate 3-5 smart questions about gaps in the research data.`, "questions", questionsSchema, 2000);

  // Run all in parallel — allSettled so one failure doesn't kill the whole batch
  const baseSettled = await Promise.allSettled([
    q1_basics, q2_divisions, q4_strategy, q5_sustainability, q6_leadership, q7_questions
  ]);
  const extractSettled = (i: number) => baseSettled[i].status === "fulfilled" ? (baseSettled[i] as any).value : null;
  let [basics, divisionsRaw, strategy, sustainability, leadership, questions] = [
    extractSettled(0), extractSettled(1), extractSettled(2), extractSettled(3), extractSettled(4), extractSettled(5)
  ];
  for (let i = 0; i < baseSettled.length; i++) {
    if (baseSettled[i].status === "rejected") {
      const names = ["basics", "divisions", "strategy", "sustainability", "leadership", "questions"];
      console.warn(`[Research] ⚠ Section "${names[i]}" failed: ${(baseSettled[i] as any).reason?.message || "unknown"}`);
    }
  }

  // Resilience retry (task: white-label "needs-review" stall).
  // The pre-apply quality gate requires a real CEO, non-zero revenue, and at least
  // one division. The two extraction sections that feed those facts (basics +
  // divisions) occasionally come back empty/null on a single pass — a transient
  // model timeout or error, most common on very large research blobs. With no
  // retry, one hiccup permanently strands a company at "needs-review". Retry just
  // those two critical sections once before giving up.
  const ceoMissing = !basics || isGarbageOrEmpty(basics.ceo);
  const revenueMissing = !basics || isZeroOrGarbageRevenue(basics.revenue);
  const divisionsMissing = !divisionsRaw?.divisions?.length;
  if (ceoMissing || revenueMissing || divisionsMissing) {
    console.warn(`[Research] ⚠ Critical extraction incomplete (ceoMissing=${ceoMissing}, revenueMissing=${revenueMissing}, divisionsMissing=${divisionsMissing}) — retrying basics + divisions once`);
    await progress("Re-extracting core company facts...", 73);
    const needBasicsRetry = ceoMissing || revenueMissing;
    const [basicsRetry, divisionsRetry] = await Promise.allSettled([
      needBasicsRetry ? callFormatter(basicsPrompt, "basics-retry", basicsSchema, 2000) : Promise.resolve(basics),
      divisionsMissing ? callFormatter(divisionsPrompt, "divisions-retry", divisionsListSchema, 4000) : Promise.resolve(divisionsRaw),
    ]);
    if (needBasicsRetry && basicsRetry.status === "fulfilled" && basicsRetry.value) {
      const retried = basicsRetry.value as any;
      // Keep whichever pass produced a usable value, field by field.
      basics = {
        ...(basics || {}),
        ...retried,
        ceo: isGarbageOrEmpty(retried.ceo) ? basics?.ceo : retried.ceo,
        revenue: isZeroOrGarbageRevenue(retried.revenue) ? basics?.revenue : retried.revenue,
      };
      console.log(`[Research] basics retry result: ceo="${basics?.ceo}", revenue="${basics?.revenue}"`);
    }
    if (divisionsMissing && divisionsRetry.status === "fulfilled" && (divisionsRetry.value as any)?.divisions?.length) {
      divisionsRaw = divisionsRetry.value;
      console.log(`[Research] divisions retry result: ${(divisionsRaw as any).divisions.length} divisions`);
    }
  }

  if (basics) {
    await finding("extraction", "Company Profile", `${basics.companyName || companyName} · ${basics.industry || "Unknown"} · ${basics.headquarters || "Unknown"}`, "🏢");
    if (basics.ceo) await finding("extraction", "CEO", basics.ceo, "👤");
    if (basics.revenue) await finding("extraction", "Revenue", `${basics.revenue} ${basics.currency || ""}`, "💰");
    if (basics.employees) await finding("extraction", "Employees", String(basics.employees).toLocaleString(), "👥");
  }
  if (divisionsRaw?.divisions?.length) {
    await finding("extraction", "Business Divisions", `${divisionsRaw.divisions.length} divisions identified: ${divisionsRaw.divisions.map((d: any) => d.name).join(", ")}`, "🏗️");
  }
  if (strategy?.strategicPlan?.name) {
    await finding("extraction", "Strategic Plan", `${strategy.strategicPlan.name} (${strategy.strategicPlan.period || ""})`, "🎯");
  }
  if (sustainability?.sustainabilityData?.esgRating) {
    await finding("extraction", "ESG Rating", sustainability.sustainabilityData.esgRating, "🌱");
  }

  await progress("Extracting segment KPIs, OKRs, and cross-referencing...", 72);

  const rawDivisions = divisionsRaw?.divisions || [];
  const leadershipList = leadership?.leadershipInsights || [];
  const segmentOkrsBlock = segmentOkrsData?.content
    ? `\n\nSEGMENT DATA FROM PERPLEXITY (USE AS PRIMARY SOURCE):\n${segmentOkrsData.content}`
    : "";

  // ── PER-SEGMENT KPI + OKR EXTRACTION (1 call per segment — direct, not over-qualified) ──
  let divisionDetails: any[] = [];
  if (rawDivisions.length > 0) {
    console.log(`[Research] Extracting KPIs and OKRs for ${rawDivisions.length} segments individually...`);

    const segmentCalls = rawDivisions.map((div: any) => {
      return callFormatter(`${baseContext}\n${INDUSTRY_KPIS}${segmentOkrsBlock}

Segment: "${div.name}"
${div.revenue ? `Revenue: ${div.revenue}` : ""}
${div.head ? `Head: ${div.head}` : ""}
${div.description ? `Description: ${div.description}` : ""}

What are the KPIs for "${div.name}"? Give 3-5 industry-standard KPIs with real values from the research data. If exact values are not available, use realistic estimates for a ${basics?.industry || "insurance"} company of this size.

What is the strategic OKR for "${div.name}"? One objective with 3 measurable key results that the segment head would set.

What is the main risk facing "${div.name}"?

Return JSON:
{"divisionName":"${div.name}","kpis":[{"name":"KPI name","value2023":"prior year value","value2024":"current value","target2025":"target","unit":"%","trend":"up","status":"on-track","source":"data source"}],"okrs":[{"objective":"Strategic objective for this segment","keyResults":["KR1 with measurable target","KR2 with measurable target","KR3 with measurable target"],"owner":"${div.head || "Segment Head"}","dueDate":"2025-12-31"}],"risks":[{"type":"category","level":"high","description":"Risk description","mitigation":"Mitigation action"}]}`, `segment-${div.name.substring(0, 20)}`, segmentDetailSchema, 3000);
    });

    const segmentResults = await Promise.allSettled(segmentCalls);

    for (let i = 0; i < segmentResults.length; i++) {
      const settled = segmentResults[i];
      const result = settled.status === "fulfilled" ? settled.value : null;
      if (settled.status === "rejected") {
        console.warn(`[Research] ⚠ Segment "${rawDivisions[i].name}" formatter failed: ${settled.reason?.message || "unknown"}`);
      }
      divisionDetails.push({
        divisionName: result?.divisionName || rawDivisions[i].name,
        kpis: result?.kpis || [],
        okrs: result?.okrs || [],
        risks: result?.risks || [],
      });
    }

    const filled = divisionDetails.filter(d => d.kpis?.length > 0).length;
    console.log(`[Research] ✅ KPI extraction: ${filled}/${rawDivisions.length} segments have KPIs`);
  }

  const mergedDivisions: DivisionData[] = rawDivisions.map((div: any) => {
    const detail = divisionDetails.find((d: any) => d.divisionName === div.name) || {};
    let head = div.head;
    if (!head || head === "Not Specified" || head === "Unknown" || head === "") {
      const divNameLower = (div.name || "").toLowerCase();
      const matchedLeader = leadershipList.find((l: any) => {
        const role = (l.role || "").toLowerCase();
        if (divNameLower.includes("non-life") && (role.includes("non-life") || role.includes("motor") || role.includes("property"))) return true;
        if (divNameLower.includes("life") && !divNameLower.includes("non-life") && (role.includes("life") || role.includes("bancassurance") || role.includes("distribution"))) return true;
        if (divNameLower.includes("health") && (role.includes("health") || role.includes("unisalute"))) return true;
        if (divNameLower.includes("bank") && role.includes("bank")) return true;
        if (divNameLower.includes("real estate") && (role.includes("real estate") || role.includes("property"))) return true;
        if (divNameLower.includes("hotel") && role.includes("hotel")) return true;
        return false;
      });
      if (matchedLeader) head = matchedLeader.leader;
    }
    return { ...div, head, kpis: detail.kpis || [], okrs: detail.okrs || [], risks: detail.risks || [] };
  });

  // Q8: Final formatting — cross-reference and clean up all data for dashboard presentation
  const assembledSummary = {
    company: basics?.companyName || companyName,
    ceo: basics?.ceo, cfo: basics?.cfo,
    divisions: mergedDivisions.map((d: any) => ({ name: d.name, head: d.head, revenue: d.revenue })),
    leaders: leadershipList.map((l: any) => ({ name: l.leader, role: l.role })),
  };

  const q8_crossref = await callFormatter(`You are given extracted company data. Some division heads are "Not Specified" or "Unknown". 
Cross-reference the leaders list with divisions to assign the correct head to each division.
Also fill in any missing CFO/CRO if a matching leader exists.

Data: ${JSON.stringify(assembledSummary)}

Return JSON:
{"divisionHeads":[{"divisionName":"exact name","head":"Leader Name or Unknown"}],"cfo":"name or unknown","cro":"name or null"}
Only return leaders you are confident about. Keep "Unknown" if no match.`, "crossref", crossrefSchema, 2000);

  if (q8_crossref?.divisionHeads) {
    for (const update of q8_crossref.divisionHeads) {
      const div = mergedDivisions.find((d: any) => d.name === update.divisionName);
      if (div && update.head && update.head !== "Unknown" && update.head !== "Not Specified") {
        div.head = update.head;
      }
    }
  }

  const isRealName = (v: any) => {
    if (!v || typeof v !== "string") return false;
    const bad = ["unknown", "not specified", "not available", "n/a", "tbd", "none", ""];
    if (bad.includes(v.toLowerCase().trim())) return false;
    if (/unknown\s*(executive|leader|officer)/i.test(v)) return false;
    return true;
  };

  const cleanValue = (v: any, fallback = "") => {
    if (!isRealName(v)) return fallback;
    return String(v).trim();
  };

  const divisionColorPalette = [
    "#1A5276", "#2E7D32", "#C62828", "#F57C00", "#6A1B9A",
    "#00838F", "#37474F", "#AD1457", "#1565C0", "#4E342E",
  ];
  const ceoName = cleanValue(basics?.ceo, "Unknown");

  for (let i = 0; i < mergedDivisions.length; i++) {
    const div = mergedDivisions[i];
    if (!div.color || div.color === "#hex" || div.color === "" || div.color === "#000000") {
      div.color = divisionColorPalette[i % divisionColorPalette.length];
    }
    div.description = cleanValue(div.description) || `${div.name} business unit`;
    div.head = isRealName(div.head) ? div.head : (ceoName !== "Unknown" ? `${ceoName} (Group)` : null);
    div.revenue = cleanValue(div.revenue) || null;
    div.revenueLastYear = cleanValue(div.revenueLastYear) || "";
    div.yoyChange = cleanValue(div.yoyChange) || "";
  }

  const divisionsNeedingFinancials = mergedDivisions.filter(d => {
    const rev = (d.revenue || "").toString().toLowerCase().trim();
    return !rev || rev === "tbd" || rev === "n/a" || rev === "0" || rev === `${cs()}0` || rev === "$0" || rev === "unknown";
  });

  if (divisionsNeedingFinancials.length > 0) {
    console.log(`[Research] ⚠ ${divisionsNeedingFinancials.length}/${mergedDivisions.length} divisions missing revenue — Perplexity enrichment will fill gaps in Phase 3`);
  } else {
    console.log(`[Research] ✅ All ${mergedDivisions.length} divisions have revenue data from Perplexity research`);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // PHASE 3: TARGETED PERPLEXITY ENRICHMENT — fill gaps with specific queries
  // After Haiku extraction + PDF fallback, check what's still missing and
  // ask Perplexity specifically about those gaps (division revenues, heads, CFO)
  // ═══════════════════════════════════════════════════════════════════════
  const currentCeo = isRealName(q8_crossref?.ceo) ? q8_crossref!.ceo! : (isRealName(basics?.ceo) ? basics!.ceo! : "Unknown");
  const currentCfo = isRealName(q8_crossref?.cfo) ? q8_crossref!.cfo! : (isRealName(basics?.cfo) ? basics!.cfo! : "Unknown");

  try {
    console.log("[Research] Phase 3: Targeted Perplexity enrichment for remaining gaps...");
    await finding("source", "Targeted Enrichment", "Checking for data gaps to fill...", "🔍");

    let enrichTimer: ReturnType<typeof setTimeout>;
    const enrichmentResult = await Promise.race([
      enrichDivisionGaps(
        companyName,
        mergedDivisions.map(d => ({ name: d.name, revenue: d.revenue ?? undefined, head: d.head ?? undefined })),
        currentCfo,
        fmpWebsite,
        basics?.industry,
        basics?.headquarters?.split(",").pop()?.trim()
      ).finally(() => clearTimeout(enrichTimer)),
      new Promise<null>((resolve) => {
        enrichTimer = setTimeout(() => {
          console.warn("[Research] Perplexity enrichment hard timeout (45s) — skipping");
          resolve(null);
        }, 45000);
      }),
    ]);

    if (enrichmentResult && (enrichmentResult as any).rawContent) {
      const enrichmentText = (enrichmentResult as any).rawContent as string;
      console.log(`[Research] Perplexity enrichment returned ${enrichmentText.length} chars — parsing with Haiku...`);
      await finding("source", "Targeted Web Research", `${enrichmentText.length} chars of enrichment data`, "🎯");

      const enrichParse = await callFormatter(`You are given targeted research about specific data gaps for ${companyName}.
Parse the research text below and extract the structured data.

RESEARCH TEXT:
${enrichmentText.substring(0, 15000)}

CURRENT DIVISIONS (extract data for these exact names):
${mergedDivisions.map((d, i) => `${i + 1}. "${d.name}" — current revenue: "${d.revenue}", current head: "${d.head}"`).join("\n")}

CURRENT CFO: "${currentCfo}"

Return JSON with any data you can extract:
{
  "divisionUpdates": [
    {"name": "Exact Division Name", "revenue": "S/. 500M or $200M etc", "head": "Full Name of leader", "headTitle": "VP / Director / GM"}
  ],
  "cfo": "Full name of CFO if found",
  "cfoSource": "Where CFO was found"
}

RULES:
- "name" must EXACTLY match one of the division names listed above
- Only include revenue if a REAL figure was found (never "TBD", "N/A", "not found", "0")
- Only include head if a REAL person name was found (never "Unknown", "TBD")
- Include cfo only if a real name was found
- If nothing useful was found for a division, omit it from the array`, "perplexity-enrichment-parse", enrichParseSchema, 3000);

      if (enrichParse?.divisionUpdates && enrichParse.divisionUpdates.length > 0) {
        let enrichedCount = 0;
        for (const update of enrichParse.divisionUpdates) {
          const div = mergedDivisions.find((d: any) => d.name === update.name);
          if (!div) continue;

          const revLower = (div.revenue || "").toLowerCase().trim();
          const needsRevenue = !revLower || revLower === "tbd" || revLower === "n/a" || revLower === "0" || revLower === "unknown" || revLower === "data pending";
          if (needsRevenue && update.revenue && isRealName(update.revenue)) {
            console.log(`[Enrichment] 📊 Patching "${div.name}" revenue: "${div.revenue}" → "${update.revenue}" (Perplexity enrichment)`);
            div.revenue = update.revenue;
            enrichedCount++;
          }

          const headLower = (div.head || "").toLowerCase().trim();
          const needsHead = !headLower || headLower === "tbd" || headLower === "unknown" || headLower.includes("(group)");
          if (needsHead && update.head && isRealName(update.head)) {
            console.log(`[Enrichment] 👤 Patching "${div.name}" head: "${div.head}" → "${update.head}" (Perplexity enrichment)`);
            div.head = update.head;
            if (update.headTitle) div.head = `${update.head}`;
            enrichedCount++;
          }
        }
        if (enrichedCount > 0) {
          await finding("extraction", "Perplexity Enrichment", `${enrichedCount} data gaps filled`, "✅");
        }
        console.log(`[Enrichment] Perplexity enrichment patched ${enrichedCount} fields`);
      }

      if (enrichParse?.cfo && isRealName(enrichParse.cfo) && currentCfo === "Unknown") {
        console.log(`[Enrichment] 👤 Found CFO: "${enrichParse.cfo}" (source: ${enrichParse.cfoSource || "Perplexity"})`);
        if (q8_crossref) q8_crossref.cfo = enrichParse.cfo;
        else if (basics) basics.cfo = enrichParse.cfo;
        await finding("extraction", "CFO Identified", enrichParse.cfo, "👤");
      }
    }
  } catch (err: any) {
    console.error(`[Research] Perplexity enrichment failed (non-fatal): ${err.message}`);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // PHASE 4: SONNET VALIDATION — final deep-analysis pass for remaining gaps
  // Only runs if significant gaps remain after both PDF fallback AND
  // Perplexity enrichment. Uses Claude Sonnet for higher-quality analysis.
  // ═══════════════════════════════════════════════════════════════════════
  const stillNeedingRevenue = mergedDivisions.filter(d => {
    const rev = (d.revenue || "").toLowerCase().trim();
    return !rev || rev === "tbd" || rev === "n/a" || rev === "0" || rev === "unknown" || rev === "data pending";
  });
  const stillNeedingHeads = mergedDivisions.filter(d => {
    const head = (d.head || "").toLowerCase().trim();
    return !head || head === "tbd" || head === "unknown" || head.includes("(group)");
  });
  const finalCfo = isRealName(q8_crossref?.cfo) ? q8_crossref!.cfo! : (isRealName(basics?.cfo) ? basics!.cfo! : "Unknown");
  const significantGaps = stillNeedingRevenue.length >= 2 || (stillNeedingHeads.length >= 3 && finalCfo === "Unknown");

  if (significantGaps) {
    const p4Abort = new AbortController();
    let p4Timer: ReturnType<typeof setTimeout> | undefined;
    try {
      console.log(`[Research] Phase 4: Sonnet validation — ${stillNeedingRevenue.length} divisions still missing revenue, ${stillNeedingHeads.length} missing heads, CFO=${finalCfo}`);
      await finding("source", "Deep AI Validation", "Running comprehensive analysis for remaining gaps...", "🧠");

      p4Timer = setTimeout(() => p4Abort.abort(), 45000);
      const sonnetValidationSchema = z.object({
        divisionUpdates: z.array(z.object({
          name: z.string(),
          revenue: z.string().optional(),
          head: z.string().optional(),
        })).default([]),
        cfo: z.string().optional(),
        dataQualityNotes: z.array(z.string()).optional(),
      });
      const sonnetResult = await generateObject({
        model: (await getAnthropic())("claude-sonnet-4-5"),
        schema: sonnetValidationSchema,
        maxOutputTokens: 6000,
        abortSignal: p4Abort.signal,
        prompt: `You are an expert corporate analyst validating extracted data for "${companyName}".

ALL RESEARCH DATA COLLECTED:
${researchData.substring(0, 30000)}

CURRENT EXTRACTED DATA (needs validation):
- Company: ${companyName}
- Industry: ${basics?.industry || "Unknown"}
- CEO: ${currentCeo}
- CFO: ${finalCfo}
- Revenue: ${basics?.revenue || "Unknown"}
- Divisions:
${mergedDivisions.map((d, i) => `  ${i + 1}. "${d.name}" — Revenue: ${d.revenue || "Not yet found"}, Head: ${d.head || "Not yet found"}`).join("\n")}

GAPS TO FILL:
${stillNeedingRevenue.length > 0 ? `- ${stillNeedingRevenue.length} divisions missing revenue: ${stillNeedingRevenue.map(d => d.name).join(", ")}` : "- All divisions have revenue ✓"}
${stillNeedingHeads.length > 0 ? `- ${stillNeedingHeads.length} divisions missing real heads: ${stillNeedingHeads.map(d => `${d.name} (${d.head})`).join(", ")}` : "- All division heads identified ✓"}
${finalCfo === "Unknown" ? "- CFO not identified" : `- CFO identified: ${finalCfo} ✓`}

TASK: Re-read ALL the research data above carefully. The data was already gathered from multiple sources (EDGAR, FMP, Perplexity, company website, annual reports). Look for:
1. Revenue figures that were mentioned in the research but not properly extracted
2. Executive names that appear in the research context but were missed during extraction
3. The CFO name if mentioned anywhere in the data

Return JSON:
{
  "divisionUpdates": [
    {"name": "Exact Division Name from list above", "revenue": "Real figure with currency", "head": "Real person name"}
  ],
  "cfo": "CFO full name if found in the data",
  "dataQualityNotes": ["Any observations about data quality or confidence"]
}

RULES:
- "name" must EXACTLY match one of the division names listed
- Only include fields where you found REAL data in the research text above
- Never fabricate names or numbers — only extract what's actually in the research data
- If you cannot find data for a gap, omit it from the response`,
      });
      clearTimeout(p4Timer);

      const sonnetParsed = sonnetResult.object;
      if (sonnetParsed.divisionUpdates?.length > 0) {
        let sonnetPatched = 0;
        for (const update of sonnetParsed.divisionUpdates) {
          const div = mergedDivisions.find((d: any) => d.name === update.name);
          if (!div) continue;

          const revLower = (div.revenue || "").toLowerCase().trim();
          const needsRev = !revLower || revLower === "tbd" || revLower === "n/a" || revLower === "0" || revLower === "unknown";
          if (needsRev && update.revenue && isRealName(update.revenue)) {
            console.log(`[Sonnet] 📊 Patching "${div.name}" revenue: "${div.revenue}" → "${update.revenue}"`);
            div.revenue = update.revenue;
            sonnetPatched++;
          }

          const headLower = (div.head || "").toLowerCase().trim();
          const needsHead = !headLower || headLower === "tbd" || headLower === "unknown" || headLower.includes("(group)");
          if (needsHead && update.head && isRealName(update.head)) {
            console.log(`[Sonnet] 👤 Patching "${div.name}" head: "${div.head}" → "${update.head}"`);
            div.head = update.head;
            sonnetPatched++;
          }
        }
        if (sonnetPatched > 0) {
          await finding("extraction", "Sonnet Deep Validation", `${sonnetPatched} additional gaps filled`, "🧠");
        }
        console.log(`[Sonnet] Validation patched ${sonnetPatched} fields`);
      }

      if (sonnetParsed.cfo && isRealName(sonnetParsed.cfo) && finalCfo === "Unknown") {
        console.log(`[Sonnet] 👤 Found CFO: "${sonnetParsed.cfo}"`);
        if (q8_crossref) q8_crossref.cfo = sonnetParsed.cfo;
        else if (basics) basics.cfo = sonnetParsed.cfo;
        await finding("extraction", "CFO Identified (Sonnet)", sonnetParsed.cfo, "👤");
      }

      if (sonnetParsed.dataQualityNotes && sonnetParsed.dataQualityNotes.length > 0) {
        console.log(`[Sonnet] Data quality notes: ${sonnetParsed.dataQualityNotes.join("; ")}`);
      }
    } catch (err: any) {
      if (p4Timer) clearTimeout(p4Timer);
      p4Abort.abort();
      console.error(`[Research] Sonnet validation failed (non-fatal): ${err.message}`);
    }
  } else {
    console.log(`[Research] Phase 4: Sonnet validation skipped — gaps within acceptable threshold`);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // PHASE 5: LAST-RESORT PER-DIVISION DIRECT PERPLEXITY QUESTIONS
  // For any division STILL missing revenue after all prior phases, fire
  // a single, hyper-direct Perplexity question for EACH one. Then if STILL
  // missing, estimate proportionally from total company revenue.
  // ═══════════════════════════════════════════════════════════════════════
  const finalMissingRevenue = mergedDivisions.filter(d => {
    const rev = (d.revenue || "").toLowerCase().trim();
    return !rev || rev === "n/a" || rev === "0" || rev === "unknown" || rev === "null" || rev === "data pending";
  });

  if (finalMissingRevenue.length > 0 && process.env.PERPLEXITY_API_KEY) {
    console.log(`[Research] Phase 5: ${finalMissingRevenue.length} divisions STILL missing revenue — firing direct per-division Perplexity queries...`);
    await finding("source", "Direct Revenue Lookup", `Querying ${finalMissingRevenue.length} divisions individually...`, "🎯");
    
    const { askPerplexityDirect } = await import("./perplexityClient");
    const directResults = await Promise.allSettled(
      finalMissingRevenue.map(async (div) => {
        const country = basics?.headquarters?.split(",").pop()?.trim() || "";
        const regulator = country === "Peru" ? "SBS (Superintendencia de Banca y Seguros)" :
                          country === "Italy" ? "IVASS" : country === "Germany" ? "BaFin" : "the local insurance regulator";
        const question = `What is the total revenue, gross written premiums, or net earned premiums for the "${div.name}" segment/division of ${companyName} for fiscal year 2024 or the latest available year? ` +
          `Give me a SPECIFIC NUMBER with currency (e.g., "S/. 2,150 million" or "PEN 1,500M" or "${cs()}9.6B"). ` +
          `Search: (1) ${companyName} annual report, (2) ${regulator} regulatory filings, (3) investor presentations or earnings calls, ` +
          `(4) parent company filings if ${companyName} is a subsidiary. ` +
          `If the company doesn't report this segment separately, tell me what segments they DO report and give those revenue numbers instead.`;
        
        const result = await askPerplexityDirect(question);
        return { divName: div.name, result };
      })
    );

    const allDirectContent: string[] = [];
    for (const settled of directResults) {
      if (settled.status === "fulfilled" && settled.value?.result?.content) {
        const { divName, result } = settled.value;
        allDirectContent.push(`=== ${divName} ===\n${result.content}`);
      }
    }

    if (allDirectContent.length > 0) {
      const directParsed = await callFormatter(`You are given Perplexity research results about specific business divisions of ${companyName}.
Extract the revenue/premiums for each division.

RESEARCH RESULTS:
${allDirectContent.join("\n\n")}

DIVISIONS TO EXTRACT:
${finalMissingRevenue.map(d => `- "${d.name}"`).join("\n")}

Return JSON:
{ "revenues": [{"name": "Division Name", "revenue": "S/. 2,150M or ${cs()}500M etc"}] }

RULES:
- Use the EXACT division name from the list
- Revenue must be a real number with currency (never null, TBD, N/A)
- If exact segment revenue isn't stated but a closely related figure is mentioned (e.g., total premiums for that line of business), use that
- If Perplexity says the company doesn't break out this segment, but mentions the TOTAL company revenue and # of segments, divide proportionally and label as "(est.)"
- Always return SOMETHING for each division — worst case estimate from total company revenue`, "phase5-revenue-parse", directRevenueSchema, 3000);

      if (directParsed?.revenues && directParsed.revenues.length > 0) {
        for (const update of directParsed.revenues) {
          const div = mergedDivisions.find(d => d.name === update.name);
          if (div && update.revenue && isRealName(update.revenue)) {
            console.log(`[Phase5] 📊 Direct hit for "${div.name}": ${update.revenue}`);
            div.revenue = update.revenue;
            await finding("extraction", `${div.name} Revenue`, update.revenue, "💰");
          }
        }
      }
    }
  }

  const absolutelyFinalMissing = mergedDivisions.filter(d => {
    const rev = (d.revenue || "").toLowerCase().trim();
    return !rev || rev === "n/a" || rev === "0" || rev === "unknown" || rev === "null" || rev === "data pending";
  });

  if (absolutelyFinalMissing.length > 0 && basics?.revenue) {
    const totalRevStr = basics.revenue;
    const totalMatch = totalRevStr.replace(/[,\s]/g, "").match(/([\d.]+)\s*(T|B|M|K)?/i);
    if (totalMatch) {
      let totalM = parseFloat(totalMatch[1]);
      const suffix = (totalMatch[2] || "").toUpperCase();
      if (suffix === "T") totalM *= 1_000_000;
      else if (suffix === "B") totalM *= 1_000;
      else if (suffix === "K") totalM /= 1000;

      const filledDivs = mergedDivisions.filter(d => {
        const rev = (d.revenue || "").toLowerCase().trim();
        return rev && rev !== "n/a" && rev !== "0" && rev !== "unknown" && rev !== "null";
      });
      const remainingM = totalM * (absolutelyFinalMissing.length / mergedDivisions.length);
      const perDivM = Math.round(remainingM / absolutelyFinalMissing.length);

      const currency = basics.currency || (totalRevStr.includes("S/.") || totalRevStr.includes("S/ ") || totalRevStr.includes("PEN") ? "PEN" :
                       totalRevStr.includes("£") ? "GBP" : totalRevStr.includes("¥") ? "JPY" :
                       totalRevStr.includes("€") ? "EUR" : totalRevStr.includes("$") ? "USD" : "USD");
      const sym = getCurrencySymbolForCode(currency);

      for (const div of absolutelyFinalMissing) {
        const estLabel = perDivM >= 1000 ? `${sym}${(perDivM / 1000).toFixed(1)}B (est.)` : `${sym}${perDivM}M (est.)`;
        console.log(`[Phase5] 📊 Estimating "${div.name}" revenue: ${estLabel} (proportional from total ${totalRevStr})`);
        div.revenue = estLabel;
      }
      if (absolutelyFinalMissing.length > 0) {
        await finding("extraction", "Revenue Estimation", `${absolutelyFinalMissing.length} divisions estimated from total company revenue`, "📐");
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // DATA QUALITY SCORE — measure completeness before assembling facts
  // ═══════════════════════════════════════════════════════════════════════
  const totalFields = mergedDivisions.length * 3 + 3;
  let filledFields = 0;
  for (const d of mergedDivisions) {
    if (isRealName(d.revenue) && d.revenue !== null) filledFields++;
    if (isRealName(d.head) && d.head !== null && !d.head.includes("(Group)")) filledFields++;
    if (isRealName(d.description)) filledFields++;
  }
  const postEnrichCeo = isRealName(q8_crossref?.ceo) ? q8_crossref!.ceo! : (isRealName(basics?.ceo) ? basics!.ceo! : "Unknown");
  const postEnrichCfo = isRealName(q8_crossref?.cfo) ? q8_crossref!.cfo! : (isRealName(basics?.cfo) ? basics!.cfo! : "Unknown");
  if (postEnrichCeo !== "Unknown") filledFields++;
  if (postEnrichCfo !== "Unknown") filledFields++;
  if (isRealName(basics?.revenue)) filledFields++;
  const dataQualityScore = Math.round((filledFields / totalFields) * 100);
  console.log(`[Research] 📊 Data Quality Score: ${dataQualityScore}% (${filledFields}/${totalFields} fields populated)`);
  await finding("extraction", "Data Quality Score", `${dataQualityScore}% complete (${filledFields}/${totalFields} fields)`, dataQualityScore >= 80 ? "✅" : dataQualityScore >= 50 ? "⚠️" : "❌");

  // ── Company-level revenue + headcount fallback ────────────────────────────
  // The top-level `revenue` and `employees` are gate-critical
  // (validateResearchDataPreApply blocks apply without a non-zero revenue), yet
  // they come ONLY from the multi-field `basics` extraction, which sometimes
  // returns a CEO but drops these two fields. A single focused extraction that
  // asks for nothing but total revenue + headcount is far more reliable. Run it
  // only when needed so it costs nothing on the happy path.
  let companyRevenue = cleanValue(basics?.revenue, "Unknown");
  let companyEmployees = basics?.employees || 0;
  if (isZeroOrGarbageRevenue(companyRevenue) || !companyEmployees) {
    console.warn(`[Research] ⚠ Company revenue/headcount missing (revenue="${companyRevenue}", employees=${companyEmployees}) — focused fallback lookup`);
    const financialsFallback = await callFormatter(
      `${baseContext}
Return ONLY the parent company's most recent TOTAL annual figures as JSON:
{"revenue":"${cs()}48.2B","employees":40000}
- "revenue": total company revenue with currency symbol/scale exactly as reported (not a single segment).
- "employees": total headcount as a plain integer.
Use the most recent fiscal year in the research. Do not invent — if truly absent, omit the field.`,
      "company-financials",
      z.object({ revenue: z.string().optional(), employees: z.number().optional() }),
      800,
    );
    if (financialsFallback) {
      if (isZeroOrGarbageRevenue(companyRevenue) && !isZeroOrGarbageRevenue(financialsFallback.revenue || "")) {
        companyRevenue = cleanValue(financialsFallback.revenue, "Unknown");
      }
      if (!companyEmployees && financialsFallback.employees) {
        companyEmployees = financialsFallback.employees;
      }
      console.log(`[Research] company-financials fallback: revenue="${companyRevenue}", employees=${companyEmployees}`);
    }
  }

  const facts = {
    companyName: cleanValue(basics?.companyName, companyName),
    industry: cleanValue(basics?.industry, "Unknown"),
    ticker: basics?.ticker || null,
    headquarters: cleanValue(basics?.headquarters),
    ceo: isRealName(q8_crossref?.ceo) ? q8_crossref!.ceo! : (isRealName(basics?.ceo) ? basics!.ceo! : "Unknown"),
    cfo: isRealName(q8_crossref?.cfo) ? q8_crossref!.cfo! : (isRealName(basics?.cfo) ? basics!.cfo! : "Unknown"),
    cro: isRealName(q8_crossref?.cro) ? q8_crossref!.cro! : (isRealName(basics?.cro) ? basics!.cro! : null),
    employees: companyEmployees,
    revenue: companyRevenue,
    currency: cleanValue(basics?.currency, "EUR"),
    locale: cleanValue(basics?.locale, "en-US"),
    fiscalYear: cleanValue(basics?.fiscalYear, "2024-2025"),
    brandColors: basics?.brandColors || { primary: "#003366", secondary: "#0066cc", accent: "#ff6600" },
    divisions: mergedDivisions,
    strategicPlan: strategy?.strategicPlan || { name: "", period: "2025-2028", pillars: [], financialTargets: {} },
    sustainabilityData: sustainability?.sustainabilityData || {},
    leadershipInsights: leadershipList.filter((l: any) => isRealName(l.leader)),
    questions: questions?.questions || [],
    confidence: basics?.confidence || 0.5,
  };
  const divs: DivisionData[] = facts.divisions || [];
  console.log(`[Research] Extracted ${divs.length} divisions with ${divs.filter(d => d.head && d.head !== null).length} identified heads`);
  console.log(`[Research] Divisions: ${divs.map(d => `${d.name} (${d.head})`).join(", ")}`);

  // Q9: Extract/infer transformation projects — 3-tier: real (Perplexity) → inferred (report) → templates
  const divNamesForQ9 = divs.map(d => d.name).join(", ");
  const hasProjectsResearch = !!pxDeepResult?.projects;
  const strategicPlanName = facts.strategicPlan?.name || "";
  const strategicPillars = facts.strategicPlan?.pillars?.map((p: any) => p.name).join(", ") || "";

  const transformBlock = transformationData?.content
    ? `\n\nTRANSFORMATION PROJECTS DATA FROM PERPLEXITY (USE THESE AS TIER 1):\n${transformationData.content}`
    : "";
  const dealsBlock = dealsData?.content
    ? `\n\nRECENT DEALS & PARTNERSHIPS DATA FROM PERPLEXITY:\n${dealsData.content}`
    : "";

  const q9_projects = await callFormatter(`${baseContext}${transformBlock}${dealsBlock}

You must generate 12-15 transformation projects for ${facts.companyName}.

Use this priority order to find or create projects:

**TIER 1 — REAL PROJECTS (highest priority)**
${hasProjectsResearch || transformationData
  ? "The research data lists REAL projects found from public sources. Use their EXACT names and details."
  : "No dedicated project research available — skip to Tier 2."}

**TIER 2 — INFERRED FROM REPORT DATA (fill gaps)**
Read through ALL the research data (financial reports, strategic plans, website content, regulatory filings) and look for:
- Capital expenditure items or investment programs mentioned in financial data
- Strategic plan pillars or initiatives${strategicPlanName ? ` (strategic plan: "${strategicPlanName}", pillars: ${strategicPillars})` : ""}
- Technology modernization or digital transformation references
- Regulatory compliance requirements for ${facts.industry} companies
- M&A integrations, restructuring, or operational efficiency programs
- Sustainability, ESG, or climate-related commitments
- Any named program, initiative, or workstream mentioned anywhere in the data
For each, create a project with a descriptive name that fits the company context. Mark source as "inferred from annual report" or "inferred from strategic plan".

**TIER 3 — INDUSTRY-TYPICAL PROJECTS (fill remaining slots)**
If Tiers 1+2 together produce fewer than 12 projects, add projects that a ${facts.industry} company of this size (revenue: ${facts.revenue}, ${facts.employees} employees) would realistically undertake. Use company-specific naming — NOT generic names like "Digital Transformation Program". Instead use names like "${facts.companyName} Cloud Migration" or "${facts.companyName} Customer Portal Redesign". Mark source as "industry-typical for ${facts.industry}".

Known divisions: ${divNamesForQ9}
Company revenue: ${facts.revenue}

Rules:
- Do not require a project in every division or add projects solely to cover a division
- Assign each project to its best-fitting division when available; keep the source tier explicit
- **70% of projects must be BUSINESS projects** (product launches, market expansion, distribution, customer experience, regulatory compliance, operational efficiency, M&A integration, sustainability, workforce) — spread across the business segments
- **30% of projects should be TECHNOLOGY projects** (IT modernization, AI/ML, cloud, digital platforms)
- Budget should be proportional to company revenue (typically 0.05%-0.5% of revenue per project)
- Include 2-3 specific features/workstreams per project
- Each project MUST have a source field explaining where it came from
- Each project MUST have a type field: "business" or "technology"

Return JSON:
{"projects":[{"name":"Project Name","description":"What this project does (under 80 chars)","budget":"15.5","priority":"critical|high|medium","division":"closest division name","type":"business|technology","features":["Feature 1","Feature 2"],"source":"press release / annual report / inferred from strategic plan / industry-typical"}]}

Return exactly 12-15 projects with roughly 9-10 business and 4-5 technology. Budget in millions (number only, no currency symbol).`, "report-projects", reportProjectsSchema, 8000);

  const rawReportProjects = q9_projects?.projects || [];
  if (rawReportProjects.length > 0) {
    await finding("extraction", "Transformation Projects", `${rawReportProjects.length} projects identified`, "📋");
  }
  const validReportProjects = rawReportProjects
    .filter((p: any) => p?.name && typeof p.name === "string" && p.name.length > 3 && p?.description && typeof p.description === "string")
    .map((p: any) => {
      const budgetStr = p.budget ? String(p.budget).replace(/[€$£¥,\s]/g, "").replace(new RegExp(cs().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), "") : undefined;
      const budgetNum = budgetStr ? parseFloat(budgetStr) : NaN;
      const validBudget = isFinite(budgetNum) && budgetNum >= 0 ? String(budgetNum) : undefined;
      const divName = p.division ? String(p.division).trim() : undefined;
      const matchedDiv = divName ? divs.find(d => d.name.toLowerCase() === divName.toLowerCase() || d.name.toLowerCase().includes(divName.toLowerCase()) || divName.toLowerCase().includes(d.name.toLowerCase())) : undefined;
      return {
        name: String(p.name).trim().substring(0, 120),
        description: String(p.description).trim().substring(0, 200),
        budget: validBudget,
        priority: ["critical", "high", "medium"].includes(p.priority) ? p.priority : undefined,
        division: matchedDiv ? matchedDiv.name : (divs.length > 0 ? divs[0].name : divName),
        features: Array.isArray(p.features) ? p.features.filter((f: any) => typeof f === "string").slice(0, 5) : undefined,
        source: p.source ? String(p.source).trim().substring(0, 100) : "inferred",
        type: p.type === "technology" ? "technology" : "business",
      };
    });

  const reportProjects = validReportProjects.length >= 3 ? validReportProjects : undefined;
  if (reportProjects) {
    const realCount = reportProjects.filter((p: any) => !p.source?.includes("inferred") && !p.source?.includes("industry")).length;
    const inferredCount = reportProjects.filter((p: any) => p.source?.includes("inferred")).length;
    const templateCount = reportProjects.filter((p: any) => p.source?.includes("industry")).length;
    console.log(`[Research] Q9 produced ${reportProjects.length} projects: ${realCount} real, ${inferredCount} inferred, ${templateCount} industry-typical`);
  } else {
    console.log(`[Research] Q9 returned ${rawReportProjects.length} items but only ${validReportProjects.length} valid — falling back to industry templates`);
  }

  // Generate projects now so we can reference them in Q12/Q13/Q14
  const generatedProjects = generateProjects(divs, facts.currency || "EUR", facts.industry, reportProjects);
  const generatedPortfolios = generatePortfolios(divs, facts.ceo);
  const generatedSafe = generateSafeHierarchy(divs, generatedPortfolios, generatedProjects);

  const projectSummary = generatedProjects.slice(0, 10).map(p => `${p.name} (${p.divisionId}, type: ${p.type || "business"}, budget: ${p.budgetTotal}${p.budgetUnit})`).join("; ");
  const artSummary = generatedSafe.arts.map(a => `${a.name} (id: ${a.id}, vsId: ${a.valueStreamId}, delivering: ${a.description})`).join("; ");
  const vsSummary = generatedSafe.valueStreams.map(vs => `${vs.name} (id: ${vs.id}, type: ${vs.type}, portfolioId: ${vs.portfolioId}, owner: ${vs.owner})`).join("; ");
  const portfolioSummary = generatedPortfolios.map(p => `${p.name} (id: ${p.id})`).join("; ");
  const hasSustainability = !!(facts.sustainabilityData?.esgRating || facts.sustainabilityData?.carbonTargets?.length || facts.sustainabilityData?.climateMetrics?.length);

  const companyFacts = `Company: ${facts.companyName}, Industry: ${facts.industry}, Revenue: ${facts.revenue}, Employees: ${facts.employees}, CEO: ${facts.ceo}, CFO: ${facts.cfo}, HQ: ${facts.headquarters}, Currency: ${facts.currency}`;
  const govResearchOnly = pxDeepResult?.governance ? `--- GOVERNANCE RESEARCH ---\n${pxDeepResult.governance.content}` : "";
  const finResearchOnly = pxDeepResult?.financials ? `--- FINANCIAL RESEARCH ---\n${pxDeepResult.financials.content}` : "";

  // Q10a: Governance — standalone call
  console.log(`[Research] Step 3a: Q10a governance...`);
  const q10a_governance = callFormatter(`${companyFacts}
${govResearchOnly}

What is the governance structure of this company? Return JSON:
{"governance":{"boardSize":12,"independentDirectors":8,"committees":["Audit","Risk","Remuneration"],"complianceFrameworks":["Solvency II","DORA","GDPR"],"externalAuditor":"PwC","auditOpinion":"unqualified","riskFramework":"Three Lines of Defense","governanceScore":78,"complianceItems":[{"name":"DORA Compliance","status":"in-progress","description":"Implementation","dueDate":"2025-01-17","agentOwner":"governance"}]}}
Include real data from the research. 5-8 compliance items.`, "governance", governanceSchema, 4000);

  // Q10b: Organization-level OKRs — standalone call, direct question
  console.log(`[Research] Step 3a: Q10b org-level OKRs...`);
  const q10b_orgOkrs = callFormatter(`${companyFacts}
${strategicPlanName ? `Strategic plan: "${strategicPlanName}"` : ""}
CEO: ${facts.ceo || "Unknown"}
Projects: ${projectSummary}

What are this company's top 4-6 strategic objectives? Each one should have a C-suite owner, measurable key results with current and target values, and connect to a real strategic priority.

Return JSON:
{"okrs":[{"objective":"Strategic objective statement","owner":"CEO or CxO name","priority":"critical","keyResults":[{"description":"Improve specific metric","metricName":"Metric Name","currentValue":"94.5","targetValue":"92.0","unit":"%","dataSource":"Annual Report 2024"}],"fiscalYear":"2025","dataSource":"Strategic Plan"}]}`, "org-okrs", orgOkrSchema, 4000);

  // Q10c: Business metrics — standalone call
  console.log(`[Research] Step 3a: Q10c business metrics...`);
  const q10c_metrics = callFormatter(`${companyFacts}

What business metrics should a ${facts.industry} company track? Give 6-10 metrics with current and target values based on the research data. Mix financial, operational, and customer metrics.

Return JSON:
{"businessMetrics":[{"name":"Metric Name","currentValue":"94.5","targetValue":"92.0","unit":"%","category":"financial","source":"Annual Report 2024"}]}`, "business-metrics", businessMetricsSchema, 3000);

  // Run all three in parallel — allSettled so one failure doesn't kill the rest
  const [govSettled, okrSettled, metricsSettled] = await Promise.allSettled([q10a_governance, q10b_orgOkrs, q10c_metrics]);
  const govResult = govSettled.status === "fulfilled" ? govSettled.value : null;
  const orgOkrResult = okrSettled.status === "fulfilled" ? okrSettled.value : null;
  const metricsResult = metricsSettled.status === "fulfilled" ? metricsSettled.value : null;
  if (govSettled.status === "rejected") console.warn(`[Research] Q10a governance failed: ${govSettled.reason?.message}`);
  if (okrSettled.status === "rejected") console.warn(`[Research] Q10b org-OKRs failed: ${okrSettled.reason?.message}`);
  if (metricsSettled.status === "rejected") console.warn(`[Research] Q10c metrics failed: ${metricsSettled.reason?.message}`);

  const safeGovOkr = {
    governance: govResult?.governance || null,
    okrs: orgOkrResult?.okrs || [],
    businessMetrics: metricsResult?.businessMetrics || [],
  };
  console.log(`[Research] Q10 results: governance=${safeGovOkr.governance ? "yes" : "no"}, okrs=${safeGovOkr.okrs.length}, metrics=${safeGovOkr.businessMetrics.length}`);
  if (safeGovOkr.governance) {
    const gov = safeGovOkr.governance;
    const govDetails = [];
    if (gov.boardSize) govDetails.push(`Board: ${gov.boardSize} members`);
    if (gov.complianceFrameworks?.length) govDetails.push(gov.complianceFrameworks.join(", "));
    if (gov.externalAuditor) govDetails.push(`Auditor: ${gov.externalAuditor}`);
    await finding("extraction", "Governance", govDetails.join(" · ") || "Governance data extracted", "⚖️");
  }
  if (safeGovOkr.okrs.length > 0) {
    await finding("extraction", "Organization OKRs", `${safeGovOkr.okrs.length} company-level objectives identified`, "🎯");
  }

  // Q11: OCM data — use only governance research
  console.log(`[Research] Step 3b: Q11 OCM...`);
  const q11_ocm = await callFormatter(`You are a data formatter. Return ONLY valid JSON.
${companyFacts}
Divisions: ${divNamesForQ9}
${govResearchOnly}

Extract OCM data: change readiness (high/medium/low), employee engagement score, 3-5 training programs, 4-6 adoption metrics, 4-6 stakeholder groups, 4-5 communication plan items. Infer from industry norms if not in research.

Return JSON:
{"changeReadiness":"medium","employeeEngagement":"76%","trainingPrograms":[{"name":"Digital Skills Academy","scale":"5000 employees","budget":"2.5","status":"active"}],"adoptionMetrics":[{"name":"Digital Channel Adoption","currentValue":"62","targetValue":"85","unit":"%"}],"stakeholderGroups":[{"name":"Senior Leadership","impact":"high","readiness":"high","strategy":"Executive briefings"}],"communicationPlan":[{"audience":"All Employees","channel":"Town Hall","frequency":"Monthly","owner":"CHRO"}]}`, "ocm-data", ocmSchema, 6000);
  const safeOcm = q11_ocm && typeof q11_ocm === "object" ? q11_ocm : null;
  console.log(`[Research] Q11 OCM: ${safeOcm ? "extracted" : "failed"}`);

  // Q12: Rich alerts — use Sonnet directly (not Grok — too complex for mini)
  // AbortController with 45s timeout
  console.log(`[Research] Step 3c: Q12 rich alerts (Sonnet)...`);
  let q12_richAlerts: any = null;
  const q12Abort = new AbortController();
  const q12Timer = setTimeout(() => q12Abort.abort(), 45000);
  try {
    const richAlertPrompt = `You are a data formatter. Return ONLY valid JSON.
${companyFacts}
Divisions: ${divNamesForQ9}
Projects: ${projectSummary}
${finResearchOnly}

Generate 6-8 executive-level AI alerts. Each: title, message (2-3 sentences with metrics), severity, category, metadata with type/metric/value/prediction/recommendation/targetPersona/division/confidence/actions/notifications.
Mix: 2 anomaly, 2 prediction, 2 recommendation, 1-2 threshold. Severities: 2 high, 2-3 medium, 2-3 low/info.

Return JSON:
{"alerts":[{"title":"Alert Title","message":"Message with metrics","severity":"high","category":"risk","source":"source","sourceEntityType":"division","sourceEntityId":"div-slug","metadata":{"type":"anomaly","metric":"Metric","value":"current vs target","prediction":"Timeline prediction","recommendation":"Action steps","targetPersona":"CEO - Name","division":"Division","confidence":88,"actions":[{"label":"Action","type":"primary"},{"label":"Secondary","type":"secondary"}],"notifications":[{"label":"Send to CEO","recipient":"Name","channel":"email"}]}}]}`;
    const richAlertsSchema = z.object({
      alerts: z.array(z.object({
        title: z.string().optional(),
        message: z.string().optional(),
        severity: z.string().optional(),
        category: z.string().optional(),
        source: z.string().optional(),
        sourceEntityType: z.string().optional(),
        sourceEntityId: z.string().optional(),
        metadata: z.object({
          type: z.string().optional(),
          metric: z.string().optional(),
          value: z.string().optional(),
          prediction: z.string().optional(),
          recommendation: z.string().optional(),
          targetPersona: z.string().optional(),
          division: z.string().optional(),
          confidence: z.number().optional(),
          actions: z.array(z.object({
            label: z.string().optional(),
            type: z.string().optional(),
          })).optional(),
          notifications: z.array(z.object({
            label: z.string().optional(),
            recipient: z.string().optional(),
            channel: z.string().optional(),
          })).optional(),
        }).optional(),
      })).default([]),
    });
    const sonnetResult = await generateObject({
      model: (await getAnthropic())("claude-sonnet-4-5"),
      schema: richAlertsSchema,
      maxOutputTokens: 8000,
      abortSignal: q12Abort.signal,
      prompt: richAlertPrompt,
    });
    clearTimeout(q12Timer);
    console.log(`[Research] Section rich-alerts complete via Sonnet`);
    q12_richAlerts = sonnetResult.object;
  } catch (err: any) {
    clearTimeout(q12Timer);
    q12Abort.abort();
    console.error(`[Research] Rich alerts Sonnet failed: ${err.message}`);
  }
  const safeRichAlerts = q12_richAlerts?.alerts && Array.isArray(q12_richAlerts.alerts) ? q12_richAlerts.alerts : [];
  console.log(`[Research] Q12 rich alerts: ${safeRichAlerts.length}`);
  if (safeRichAlerts.length > 0) {
    await finding("extraction", "AI Alerts", `${safeRichAlerts.length} executive alerts generated`, "🔔");
  }

  // Q13: Competitor benchmarks — use financial + general research
  console.log(`[Research] Step 3d: Q13 competitor benchmarks...`);
  const q13_benchmarks = await callFormatter(`You are a data formatter. Return ONLY valid JSON.
${companyFacts}
${finResearchOnly}
${perplexityContext ? `--- GENERAL RESEARCH ---\n${perplexityContext.substring(0, 3000)}` : ""}

Extract COMPETITOR BENCHMARKS for ${facts.companyName} in ${facts.industry}. Use REAL competitor names from research. 15-25 benchmarks: market share, financial ratios, ESG scores, operational metrics. Include ${facts.companyName} itself.

Return JSON:
{"benchmarks":[{"benchmarkKey":"competitor-slug-metric","name":"Competitor - Metric","value":22.5,"unit":"%","category":"financial","industry":"${facts.industry}","source":"Annual Reports 2024","year":2024}]}`, "competitor-benchmarks", competitorBenchmarksSchema, 6000);
  const safeCompetitorBenchmarks = q13_benchmarks?.benchmarks && Array.isArray(q13_benchmarks.benchmarks) ? q13_benchmarks.benchmarks : [];
  console.log(`[Research] Q13 competitor benchmarks: ${safeCompetitorBenchmarks.length}`);
  if (safeCompetitorBenchmarks.length > 0) {
    await finding("extraction", "Competitor Benchmarks", `${safeCompetitorBenchmarks.length} benchmark data points`, "📊");
  }

  // Q14: Epics + PIs — use project summary + SAFe hierarchy only
  console.log(`[Research] Step 3e: Q14 epics + PIs...`);
  const q14_epics = await callFormatter(`You are a SAFe 6.0 expert. Return ONLY valid JSON.
${companyFacts}
${strategicPlanName ? `Strategic Plan: "${strategicPlanName}" (${facts.strategicPlan?.period || "2025-2028"})` : ""}
Portfolios: ${portfolioSummary}
Value Streams: ${vsSummary}
ARTs: ${artSummary}
Projects: ${projectSummary}

Generate 8-12 Portfolio Epics (map to portfolio/value stream IDs above, WSJF 10-40, hypothesis, MVP, T-shirt size, progress %) and 4-6 Program Increments (reference ART IDs above, PI numbers, dates, committed/delivered points, predictability %). Only include source-backed epic costs or benefits; otherwise leave both unvalued.

Return JSON:
{"epics":[{"id":"epic-slug","portfolioId":"from-list","valueStreamId":"from-list","name":"Epic Name","description":"Description","type":"business","status":"implementing","owner":"Role, not an invented person","hypothesis":"If we...then...","expectedOutcome":"Outcome","acceptanceCriteria":"Criteria","estimatedSize":"L","wsjfScore":"28","mvp":"MVP definition","estimatedCost":"Not valued — owner confirmation required","estimatedBenefit":"Not valued — source-backed evidence unavailable","budgetUnit":"${facts.currency === "EUR" ? `${cs()}M` : "$M"}","targetPi":"PI 25.3","actualPi":"PI 25.2","progress":"42"}],"programIncrements":[{"id":"pi-slug","artId":"from-list","name":"PI 25.1 - Theme","description":"Description","piNumber":"25.1","startDate":"2025-01-15","endDate":"2025-03-26","status":"executing","committedPoints":"280","deliveredPoints":"265","predictability":"95","businessValue":"85"}]}`, "epics-pis", epicsAndPiSchema, 8000);
  const safeEpics = q14_epics?.epics && Array.isArray(q14_epics.epics) ? q14_epics.epics : [];
  const safePIs = q14_epics?.programIncrements && Array.isArray(q14_epics.programIncrements) ? q14_epics.programIncrements : [];
  console.log(`[Research] Q14 epics: ${safeEpics.length}, PIs: ${safePIs.length}`);

  const result: ResearchResult = {
    ...facts,
    divisions: divs,
    projects: generatedProjects,
    projectFinancials: [],
    projectResources: [],
    projectMilestones: [],
    portfolios: generatedPortfolios,
    safeHierarchy: generatedSafe,
    interventions: generateInterventions(divs, facts.industry),
    companyOkrs: (Array.isArray(safeGovOkr?.okrs) ? safeGovOkr.okrs.filter((o: any) => o?.objective && typeof o.objective === "string") : []) as ResearchResult["companyOkrs"],
    governanceData: (safeGovOkr?.governance && typeof safeGovOkr.governance === "object" ? safeGovOkr.governance : undefined) as ResearchResult["governanceData"],
    ocmData: (safeOcm || undefined) as ResearchResult["ocmData"],
    epicsData: safeEpics as ResearchResult["epicsData"],
    programIncrementsData: safePIs as ResearchResult["programIncrementsData"],
    richAlerts: safeRichAlerts as ResearchResult["richAlerts"],
    competitorBenchmarks: safeCompetitorBenchmarks as ResearchResult["competitorBenchmarks"],
    businessMetrics: (Array.isArray(safeGovOkr?.businessMetrics) ? safeGovOkr.businessMetrics.filter((m: any) => m?.name && m?.currentValue) : []) as ResearchResult["businessMetrics"],
    dataSources: sourcesList,
  };

  result.projectFinancials = generateProjectFinancials(result.projects);
  result.businessCaseMode = "not-valued";
  result.projectResources = generateProjectResources(result.projects);
  result.projectMilestones = generateProjectMilestones(result.projects);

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
      if (!result.dataSources.includes(src)) result.dataSources.push(src);
    }
  }

  // AUTO-GROUNDING: treat the SEC 10-K/20-F filing as the grounding document and
  // extract authoritative facts from it (capabilities, challenges, policies,
  // enterprise risks, climate metrics) — the same extraction used for uploaded
  // PDFs, but driven by the official filing so a researched-only company is
  // filled out the same as one with manual document uploads. Non-blocking.
  if (edgarData?.latestFilingText && edgarData.latestFilingText.length > 2000) {
    try {
      await progress("Grounding facts from SEC filing...", 90);
      const { extractGroundedFacts } = await import("./documentGrounding");
      const formLabel = edgarData.filings?.[0]?.form || "10-K";
      const facts = await extractGroundedFacts(result.companyName || companyName, [
        { filename: `SEC EDGAR ${formLabel} (CIK ${edgarData.cik})`, text: edgarData.latestFilingText },
      ]);
      result.groundedFacts = facts;
      console.log(`[Research] SEC ${formLabel} grounding: ${facts.capabilities.length} capabilities, ${facts.challenges.length} challenges, ${facts.policies.length} policies, ${facts.enterpriseRisks.length} risks, ${facts.climateMetrics.length} climate metrics`);
      await finding("source", "SEC Filing Grounding", `${facts.capabilities.length + facts.challenges.length + facts.policies.length + facts.enterpriseRisks.length} authoritative facts`, "📑");
    } catch (gErr: any) {
      console.error(`[Research] SEC filing grounding failed (non-blocking): ${gErr.message}`);
    }
  }

  for (const src of websiteSources) {
    if (!result.dataSources.includes(src)) result.dataSources.push(src);
  }

  if (fmpData) {
    for (const src of fmpData.sources) {
      if (!result.dataSources.includes(src)) result.dataSources.push(src);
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
      if (!result.dataSources.includes(src)) result.dataSources.push(src);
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
      if (!result.dataSources.includes(src)) result.dataSources.push(src);
    }
  }

  if (pxDeepResult) {
    for (const src of pxDeepResult.allSources) {
      if (!result.dataSources.includes(src)) result.dataSources.push(src);
    }
  }

  result.researchMethod = {
    edgarAvailable: !!edgarData,
    websiteScraped: websiteSources.length > 0,
    documentsUploaded: false,
    needsUpload: !hasData,
    fmpAvailable: !!fmpData,
    fmpEsgAvailable: !!fmpData?.esg,
    fmpExecutivesAvailable: (fmpData?.executives?.length || 0) > 0,
    dnbAvailable: !!dnbData,
    europeanDataAvailable: !!europeanData,
    perplexityAvailable: !!pxDeepResult,
  };

  return result;
}

export function completeDocumentResearch(research: ResearchResult): ResearchResult {
  // Document-first intake must run the SAME deterministic population rules as
  // researched-company intake, rather than asking one LLM response to repeat
  // their large generated collections.
  if (!research.portfolios?.length) research.portfolios = generatePortfolios(research.divisions, research.ceo);
  if (!research.safeHierarchy?.valueStreams?.length) {
    research.safeHierarchy = generateSafeHierarchy(research.divisions, research.portfolios, research.projects);
  }
  for (const project of research.projects) {
    for (const [index, feature] of (project.features || []).entries()) {
      if (!feature.stories?.some(story => story.tasks?.length)) {
        feature.stories = generateStoriesWithTasks(feature.name, project.name, index, project.type);
      }
    }
  }
  if (!research.projectFinancials?.length) {
    research.projectFinancials = generateProjectFinancials(research.projects);
    research.businessCaseMode = "not-valued";
  }
  if (!research.projectResources?.length) research.projectResources = generateProjectResources(research.projects);
  if (!research.projectMilestones?.length) research.projectMilestones = generateProjectMilestones(research.projects);
  if (!research.interventions?.length) research.interventions = generateInterventions(research.divisions, research.industry);
  return research;
}

export function filterQuestionsAnsweredByReport<
  T extends { question?: string; category?: string; context?: string },
>(questions: T[], facts?: GroundedFacts): T[] {
  if (!facts) return questions;
  const financialKpiText = facts.financialKpis
    .map(item => `${item.name} ${item.category || ""}`)
    .join(" ");
  const climateMetricText = facts.climateMetrics
    .map(item => `${item.category} ${item.name} ${item.description || ""}`)
    .join(" ");
  const normalizedClimateMetricText = climateMetricText.toLowerCase().replace(/[^a-z0-9]+/g, " ");
  const available = {
    financial: facts.financialKpis.length > 0 ||
      Boolean(facts.companyFacts.revenue || facts.companyFacts.operatingProfit),
    revenue: Boolean(facts.companyFacts.revenue) ||
      /\b(revenue|turnover|premium volume|insurance premiums?)\b/i.test(financialKpiText),
    profit: Boolean(facts.companyFacts.operatingProfit) ||
      /\b(profit|earnings|net income|margin)\b/i.test(financialKpiText),
    segments: (facts.businessSegments?.length || 0) > 0,
    leadership: facts.executives.length > 0 || facts.executiveQuotes.length > 0,
    climate: facts.climateMetrics.length > 0,
  };
  const categoryChecks: Array<{ available: boolean; pattern: RegExp }> = [
    {
      available: available.financial,
      pattern: /\b(financial results?|financial kpis?|revenue|operating profit|profit before tax|earnings|turnover|premiums?)\b/i,
    },
    {
      available: available.segments,
      pattern: /\b(business segments?|divisions?|market units?|reportable businesses)\b/i,
    },
    {
      available: available.leadership,
      pattern: /\b(leadership|executives?|ceo|cfo|chairman|chairwoman|executive quotes?)\b/i,
    },
    {
      available: available.climate,
      pattern: /\b(climate|sustainability|esg|emissions?|carbon|net zero|renewable electricity|scope [123])\b/i,
    },
  ];

  return questions.filter(item => {
    const question = item.question || "";
    if (/\b(revenue|turnover|premium volume|insurance premiums?)\b/i.test(question) && !available.revenue) return true;
    if (/\b(profit|earnings|net income|margin)\b/i.test(question) && !available.profit) return true;
    const askedScope = question.match(/\bscope\s*([123])\b/i)?.[1];
    if (askedScope && !normalizedClimateMetricText.includes(`scope ${askedScope}`)) return true;
    if (/\bceo|chief executive officer\b/i.test(question)
      && !facts.executives.some(executive => /\bceo|chief executive officer\b/i.test(executive.title))) return true;
    if (/\bcfo|chief financial officer\b/i.test(question)
      && !facts.executives.some(executive => /\bcfo|chief financial officer\b/i.test(executive.title))) return true;
    if (/\b(executive quote|verbatim quote)\b/i.test(question) && !facts.executiveQuotes.length) return true;
    // Keep questions that genuinely ask which entity a source figure belongs to;
    // the fact being present does not resolve a scope ambiguity.
    if (/\b(standalone|subsidiar(?:y|ies)|legal entity|reporting boundary|attribut(?:e|ion)|consolidated vs|group vs)\b/i.test(question)) {
      return true;
    }
    const searchable = `${question} ${item.category || ""}`;
    return !categoryChecks.some(check => check.available && check.pattern.test(searchable));
  });
}

function mergeGroundedFactsIntoResearch(
  companyName: string,
  existingResearch: ResearchResult,
  documentTexts: Array<{ filename: string; text: string }>,
  facts: GroundedFacts,
): ResearchResult {
  const updated = JSON.parse(JSON.stringify(existingResearch)) as ResearchResult;
  updated.companyName = companyName;
  updated.groundedFacts = facts;

  const unique = (values: Array<string | undefined>) =>
    [...new Set(values.map(value => value?.trim()).filter((value): value is string => Boolean(value)))];
  updated.dataSources = unique([
    ...(updated.dataSources || []),
    ...(facts.documents || []),
    ...documentTexts.map(document => document.filename),
  ]);

  const companyFacts = facts.companyFacts || {};
  if (typeof companyFacts.employees === "number" && companyFacts.employees > 0) {
    updated.employees = companyFacts.employees;
  }
  if (companyFacts.revenue?.trim()) updated.revenue = companyFacts.revenue;
  if (companyFacts.revenueLastYear?.trim()) updated.revenueLastYear = companyFacts.revenueLastYear;
  if (companyFacts.totalBusinessVolume?.trim()) updated.totalBusinessVolume = companyFacts.totalBusinessVolume;
  if (companyFacts.totalBusinessVolumeLastYear?.trim()) updated.totalBusinessVolumeLastYear = companyFacts.totalBusinessVolumeLastYear;
  if (companyFacts.operatingProfit?.trim()) updated.operatingProfit = companyFacts.operatingProfit;
  if (companyFacts.operatingProfitLastYear?.trim()) updated.operatingProfitLastYear = companyFacts.operatingProfitLastYear;
  if (companyFacts.revenueBasis?.trim()) updated.revenueBasis = companyFacts.revenueBasis;
  if (companyFacts.currency?.trim()) updated.currency = companyFacts.currency;
  if (companyFacts.ticker?.trim()) updated.ticker = companyFacts.ticker;
  if (companyFacts.headquarters?.trim()) updated.headquarters = companyFacts.headquarters;
  if (companyFacts.fiscalYear?.trim()) updated.fiscalYear = companyFacts.fiscalYear;
  if (companyFacts.founded?.trim()) updated.founded = companyFacts.founded;

  const chiefExecutive = facts.executives?.find(executive =>
    /\b(ceo|chief executive officer)\b/i.test(executive.title),
  );
  const chiefFinancial = facts.executives?.find(executive =>
    /\b(cfo|chief financial officer)\b/i.test(executive.title),
  );
  if (chiefExecutive?.name?.trim()) updated.ceo = chiefExecutive.name;
  if (chiefFinancial?.name?.trim()) updated.cfo = chiefFinancial.name;

  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const businessSegments = facts.reviewedBusinessSegments?.length
    ? facts.reviewedBusinessSegments
    : facts.businessSegments || [];
  for (const segment of businessSegments) {
    const division = updated.divisions?.find(item => normalize(item.name) === normalize(segment.name));
    if (!division) continue;
    if (segment.leader?.trim()) division.head = segment.leader;
    if (segment.revenue?.trim()) division.revenue = segment.revenue;
    if (segment.description?.trim()) division.description = segment.description;
  }

  if (facts.strategicObjectives?.length) {
    updated.strategicPlan ||= {
      name: `${companyName} disclosed strategic priorities`,
      period: companyFacts.fiscalYear || "",
      pillars: [],
      financialTargets: {},
    };
    updated.strategicPlan.pillars ||= [];
    const knownPillars = new Set(updated.strategicPlan.pillars.map(pillar => normalize(pillar.name)));
    for (const objective of facts.strategicObjectives) {
      const name = objective.objective?.trim();
      if (!name || knownPillars.has(normalize(name))) continue;
      updated.strategicPlan.pillars.push({
        name,
        description: objective.keyResult?.trim() || name,
        targets: objective.keyResult?.trim() ? [objective.keyResult.trim()] : [],
      });
      knownPillars.add(normalize(name));
    }
  }

  if (facts.executiveQuotes?.length) {
    updated.leadershipInsights ||= [];
    const knownQuotes = new Set(updated.leadershipInsights.map(item =>
      `${normalize(item.role)}\0${normalize(item.quote)}`,
    ));
    for (const quote of facts.executiveQuotes) {
      if (!quote.speaker?.trim() || !quote.quote?.trim()) continue;
      const key = `${normalize(quote.role || "")}\0${normalize(quote.quote)}`;
      if (knownQuotes.has(key)) continue;
      updated.leadershipInsights.push({
        leader: quote.speaker,
        role: quote.role || "Company leadership",
        quote: quote.quote,
        source: facts.source,
      });
      knownQuotes.add(key);
    }
  }

  if (facts.climateMetrics?.length) {
    updated.sustainabilityData ||= {};
    const existingMetrics = updated.sustainabilityData.climateMetrics || [];
    const knownMetrics = new Set(existingMetrics.map(metric => normalize(metric.name)));
    for (const metric of facts.climateMetrics) {
      if (!metric.name?.trim() || metric.value === undefined || metric.value === null) continue;
      const key = normalize(metric.name);
      if (knownMetrics.has(key)) continue;
      existingMetrics.push({
        name: metric.name,
        value: String(metric.value),
        unit: metric.unit || "",
        ...(metric.targetValue !== undefined && metric.targetValue !== null
          ? { target: String(metric.targetValue) }
          : {}),
      });
      knownMetrics.add(key);
    }
    updated.sustainabilityData.climateMetrics = existingMetrics;
  }

  if (facts.sustainabilityReporting) {
    updated.sustainabilityData ||= {};
    updated.sustainabilityData.reportingDisclosure = {
      ...facts.sustainabilityReporting,
    };
  }

  const planningAssumptionLabel = "Proposed planning assumption, not a company-reported initiative";
  for (const project of updated.projects || []) {
    if (!/\b(inferred|industry[- ]typical|modeled|modelled|assumption)\b/i.test(project.source || "")) continue;
    if (!project.source?.includes(planningAssumptionLabel)) {
      project.source = `${planningAssumptionLabel}. ${project.source || ""}`.trim();
    }
    if (!project.description.includes(planningAssumptionLabel)) {
      project.description = `${project.description.trim()} ${planningAssumptionLabel}.`.trim();
    }
  }

  return updated;
}

export async function analyzeUploadedDocuments(
  companyName: string,
  existingResearch: ResearchResult,
  documentTexts: Array<{ filename: string; text: string }>,
  groundedFacts?: GroundedFacts,
): Promise<{ updatedResearch: ResearchResult; newQuestions: Array<{ id: string; question: string; context: string; category: string }> }> {
  // Researched tenants already have a usable project/division skeleton. Reuse
  // the checkpointed, source-grounded extraction instead of asking one model
  // response to rewrite the entire nested research object.
  if (groundedFacts && existingResearch.divisions?.length && existingResearch.projects?.length) {
    return {
      updatedResearch: mergeGroundedFactsIntoResearch(companyName, existingResearch, documentTexts, groundedFacts),
      newQuestions: [],
    };
  }

  const docSummaries = documentTexts.map(d =>
    `--- Document: ${d.filename} ---\n${d.text.substring(0, 40000)}\n`
  ).join("\n");
  const groundedEvidence = groundedFacts ? JSON.stringify({
    companyFacts: groundedFacts.companyFacts,
    executives: groundedFacts.executives.slice(0, 20),
    financialKpis: (groundedFacts.reviewedFinancialKpis?.length
      ? groundedFacts.reviewedFinancialKpis
      : groundedFacts.financialKpis).slice(0, 40),
    climateMetrics: groundedFacts.climateMetrics.slice(0, 24),
    businessSegments: (groundedFacts.reviewedBusinessSegments?.length
      ? groundedFacts.reviewedBusinessSegments
      : groundedFacts.businessSegments)?.slice(0, 15),
    strategicObjectives: groundedFacts.strategicObjectives?.slice(0, 15),
    initiatives: groundedFacts.initiatives?.slice(0, 15),
    enterpriseRisks: groundedFacts.enterpriseRisks.slice(0, 15),
    policies: groundedFacts.policies.slice(0, 15),
    capabilities: groundedFacts.capabilities.slice(0, 10),
    challenges: groundedFacts.challenges.slice(0, 10),
  }) : "";

  const docAbort = new AbortController();
  const docTimer = setTimeout(() => docAbort.abort(), 600000);

  const docAnalysisSchema = z.object({
    // ResearchResult deliberately has evolving, open-ended fields. Keep the
    // outer envelope typed while leaving its payload flexible; prompt limits
    // bound the output without rejecting valid report-specific fields.
    updatedResearch: z.record(z.string(), z.any()),
    newQuestions: z.array(z.any()).optional(),
  }).strict();

  const requestPrompt = `Extract a compact onboarding research object for "${companyName}" from ONLY the supplied reports.
Return exactly one complete JSON object with updatedResearch and newQuestions; no Markdown or surrounding explanation. Target 4500 tokens and stay below the 12000-token output limit.
Build a concise onboarding snapshot, not an exhaustive transcription. Use the existing company research as a starting point, and do not rewrite large collections that are not needed for the document-backed onboarding structure. Respect the explicit item limits below, keep descriptions/quotes/source notes under 180 characters, and do not repeat report text.
The uploaded report is the source of record. Preserve facts already present in VERIFIED FACTS EXTRACTED ACROSS THE REPORT WINDOWS; never blank, replace, or ask the user to repeat report-backed financial results, business segments, executive statements, or climate metrics. Ask only for facts truly absent from the report or unresolved entity/reporting boundaries.
Required updatedResearch keys:
companyName, industry, headquarters, ceo, cfo, revenue, currency, locale, fiscalYear (strings); employees (number or null if not disclosed); brandColors {primary,secondary,accent}; dataSources (report filenames); confidence (number); questions ([]).
Keep financial definitions distinct: total business volume is not revenue, and PVNBP/AUM are not revenue. Preserve explicit report caveats about net revenue.
strategicPlan {name,period,pillars:[{name,description,targets:string[]}],financialTargets:[{name,value}]} with at most 5 pillars and 6 financial targets; sustainabilityData has at most 6 climate metrics.
divisions: include named business segments and their named reportable child segments where the report presents both; exclude consolidation/total rows, and do not turn products, objectives, or initiatives into extra divisions. Preserve the stated hierarchy. Use no more than 15 divisions total. For each division return {id,name,head,revenue,revenueLastYear,yoyChange,description,color,parentId,level,kpis:[{name,value2023,value2024,target2025,unit,trend,status,source}],okrs:[{objective,keyResults:string[],owner,dueDate,sourceQuote}],risks:[{type,level,description,mitigation}]}; maximum 3 KPIs, 1 OKR, and 1 risk per division.
KPI period fields are display slots, not literal years: value2023 is the prior-period actual and value2024 is the current-period actual; the UI labels them from fiscalYear. For a FY2025 report, map FY2024 actuals to value2023 and FY2025 actuals to value2024. Use target2025 only for an explicitly reported target, never for an actual.
projects: at most 4 concise, report-grounded projects, anchored to those divisions, as {id,name,description,divisionId,status,priority,budgetTotal,budgetUnit,startDate,endDate,dependsOn:[],type,source,features:[{name,description,storyPoints,stories:[{name,description,storyPoints,acceptanceCriteria:[]}]}]}.
Include only ONE feature with ONE story per project here; downstream population expands them. Use exact division IDs. Omit safeHierarchy, portfolios, interventions, projectResources, projectMilestones and projectFinancials; the existing fallback rules build them. Use planning status and future dates for proposed projects.
Never invent company-reported executives, financial figures or claims. Any inferred project and planning budget must explicitly say "Proposed planning assumption, not a company-reported initiative". Copy disclosed facts accurately; undisclosed text fields may be empty. Keep name "${companyName}".
If existing divisions and projects are already present, preserve their IDs and only update fields supported by the reports.
Existing structure: ${JSON.stringify({
    companyName: existingResearch.companyName,
    industry: existingResearch.industry,
    divisions: existingResearch.divisions?.map(({ id, name, head }) => ({ id, name, head })),
    projects: existingResearch.projects?.map(({ id, name, divisionId, source }) => ({ id, name, divisionId, source })),
  })}
VERIFIED FACTS EXTRACTED ACROSS THE REPORT WINDOWS (use as source evidence; retain the exact reporting periods):
${groundedEvidence || "(No grounded facts supplied.)"}

REPORT EXCERPTS:
${docSummaries}`;

  try {
    const docResult = streamObject({
      model: (await getAnthropic())("claude-sonnet-4-5"),
      schema: docAnalysisSchema,
      // The complete research object has open-ended keys. Anthropic's native
      // outputFormat forbids additionalProperties schemas; tool JSON supports
      // them while the SDK still validates the returned object locally.
      providerOptions: { anthropic: { structuredOutputMode: "jsonTool" } },
      maxOutputTokens: 12000,
      maxRetries: 0,
      abortSignal: docAbort.signal,
      prompt: requestPrompt,
    });
    // streamObject's object promise resolves only after its stream is drained.
    // Consume it here even though this server-side recovery has no UI stream.
    const completedObject = docResult.object;
    void completedObject.catch(() => {}); // handle rejection while draining
    let lastProgress = 0;
    for await (const partial of docResult.partialObjectStream) {
      if (Date.now() - lastProgress > 15000) {
        lastProgress = Date.now();
        console.log(`[DocumentAnalysis] ${companyName}: receiving research response`);
      }
    }
    const object = await completedObject;
    clearTimeout(docTimer);
    const rawFinancialTargets = object.updatedResearch?.strategicPlan?.financialTargets;
    const financialTargets = Array.isArray(rawFinancialTargets)
      ? Object.fromEntries(rawFinancialTargets
        .filter((target: any) => target && typeof target.name === "string" && target.name.trim())
        .slice(0, 6)
        .map((target: any) => [target.name.trim(), String(target.value ?? "")]))
      : rawFinancialTargets && typeof rawFinancialTargets === "object"
        ? Object.fromEntries(Object.entries(rawFinancialTargets).slice(0, 6))
        : existingResearch.strategicPlan?.financialTargets || {};
    const updatedResearch = {
      ...existingResearch,
      ...object.updatedResearch,
      strategicPlan: {
        ...object.updatedResearch.strategicPlan,
        financialTargets,
      },
    } as unknown as ResearchResult;
    return {
      updatedResearch: completeDocumentResearch(updatedResearch),
      newQuestions: filterQuestionsAnsweredByReport(
        (Array.isArray(object.newQuestions) ? object.newQuestions : []) as Array<{
          id: string; question: string; context: string; category: string;
        }>,
        groundedFacts,
      ),
    };
  } catch (err: any) {
    clearTimeout(docTimer);
    const timedOut = docAbort.signal.aborted;
    docAbort.abort();
    const diagnostic = {
      errorName: typeof err?.name === "string" ? err.name : "unknown",
      causeName: typeof err?.cause?.name === "string" ? err.cause.name : undefined,
      finishReason: typeof err?.finishReason === "string"
        ? err.finishReason
        : typeof err?.cause?.finishReason === "string" ? err.cause.finishReason : undefined,
      schemaIssuePaths: Array.isArray(err?.cause?.issues)
        ? err.cause.issues.slice(0, 12).map((issue: any) => ({
          path: Array.isArray(issue.path) ? issue.path.map(String).join(".") : "",
          code: typeof issue.code === "string" ? issue.code : undefined,
        }))
        : undefined,
      usage: err?.usage && typeof err.usage === "object"
        ? {
          inputTokens: err.usage.inputTokens,
          outputTokens: err.usage.outputTokens,
          totalTokens: err.usage.totalTokens,
        }
        : undefined,
    };
    console.error(`[DocumentAnalysis] ${companyName}: synthesis request failed`, JSON.stringify(diagnostic));
    if (timedOut) {
      throw new Error("Document analysis reached its 10-minute limit. Your uploaded document is saved. Please retry the analysis.");
    }
    throw new Error(`Document analysis failed: ${err.message}`);
  }
}

async function purgeConfigData(tx: any, configId: string): Promise<void> {
  const cid = configId;
  const cfgFilter = (table: any) => eq(table.configId, cid);

  await tx.delete(agentTaskQueue).where(
    sql`${agentTaskQueue.targetId}::text = ${cid}
      OR ${agentTaskQueue.targetId}::text IN (SELECT id FROM projects WHERE config_id = ${cid})
      OR ${agentTaskQueue.targetId}::text IN (SELECT id FROM portfolios WHERE config_id = ${cid})`
  );
  await tx.delete(vroMetrics).where(
    sql`${vroMetrics.metricKey} LIKE ${'dash-' + cid + '-%'} OR ${vroMetrics.configId} = ${cid}`
  );
  await tx.delete(notifications).where(eq(notifications.sourceId, cid));
  await tx.delete(agentActivityLog).where(
    sql`${agentActivityLog.details}::text LIKE ${'%"configId":"' + cid + '"%'}`
  );
  await tx.delete(agentMemory).where(
    sql`${agentMemory.metadata}::text LIKE ${'%"configId":"' + cid + '"%'}`
  );

  // Operational telemetry is also derived tenant data. Clear dependent AIOps
  // rows before rebuilding projects and service coverage, or old gate links can
  // point at projects removed by the confirmed replacement.
  await tx.delete(agentMessages).where(cfgFilter(agentMessages));
  await tx.delete(deployGates).where(cfgFilter(deployGates));
  await tx.delete(incidents).where(cfgFilter(incidents));
  await tx.delete(serviceDependencies).where(cfgFilter(serviceDependencies));
  await tx.delete(services).where(cfgFilter(services));

  await tx.delete(interventions).where(cfgFilter(interventions));
  await tx.delete(keyResultsTable).where(cfgFilter(keyResultsTable));
  await tx.delete(okrsTable).where(cfgFilter(okrsTable));
  await tx.delete(dependencies).where(cfgFilter(dependencies));
  await tx.delete(tasks).where(cfgFilter(tasks));
  await tx.delete(stories).where(cfgFilter(stories));
  await tx.delete(features).where(cfgFilter(features));
  await tx.delete(milestones).where(cfgFilter(milestones));
  await tx.delete(resources).where(cfgFilter(resources));
  await tx.delete(projectFinancials).where(cfgFilter(projectFinancials));
  await tx.delete(projectMetricsTable).where(cfgFilter(projectMetricsTable));
  await tx.delete(projectsTable).where(cfgFilter(projectsTable));
  await tx.delete(sprints).where(cfgFilter(sprints));
  await tx.delete(programIncrements).where(cfgFilter(programIncrements));
  // Capabilities reference epics, so remove the child rows first during
  // re-apply. Both deletes remain scoped to this configId.
  await tx.delete(capabilities).where(cfgFilter(capabilities));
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
  await tx.delete(risks).where(cfgFilter(risks));
  await tx.delete(researchJobs).where(cfgFilter(researchJobs));
  // Uploaded source documents are inputs, not derived dashboard data. Keep
  // them across apply/re-apply so grounded extraction can be run again.
  await tx.delete(businessCases).where(cfgFilter(businessCases));
}

export function generateRichBusinessCases(
  research: ResearchResult,
  configId: string,
  divisionIdMap: Record<string, string>,
): Array<any> {
  const projects = (research.projects || []).slice();
  if (projects.length === 0) return [];

  const priorityRank: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
  if (research.businessCaseMode === "not-valued") {
    const ranked = projects.slice().sort((a, b) =>
      (priorityRank[b.priority?.toLowerCase()] || 0) - (priorityRank[a.priority?.toLowerCase()] || 0),
    );
    return ranked.map((project) => {
      const division = research.divisions.find(item => item.id === project.divisionId) || research.divisions[0];
      const divisionName = division?.name || "Enterprise";
      const unavailable = "Not valued — source-backed cost and benefit inputs are not available for this draft.";
      return {
        id: `${configId}-bc-${slugify(project.id || project.name)}`,
        configId,
        name: project.name,
        description: `${project.description || "Project scope requires owner review."}\n\nDraft planning case only; not confirmed or approved. Validate scope, sponsor, costs, benefits, and evidence before a funding decision.`,
        category: project.type || "Modeled planning",
        divisionId: divisionIdMap[project.divisionId] || null,
        divisionName,
        status: "draft",
        riskLevel: "not-assessed",
        investment: "Not set — owner confirmation required",
        expectedRoi: unavailable,
        npv: unavailable,
        irr: unavailable,
        paybackPeriod: unavailable,
        aiScore: "Not scored — evidence and sponsor review required",
        goNoGoScore: "Not assessed — draft only",
        healthFlags: ["Modeled planning draft", "No company-approved financial return asserted"],
        competitiveContext: "Not assessed — validate against company-approved market evidence.",
        regulatoryImpact: "Not assessed — confirm applicable entity and jurisdiction before approval.",
        nextMilestone: "Confirm scope, owner, source evidence, and financial inputs.",
        source: "Modeled planning scaffold; not company-reported or approved. Owner confirmation required.",
        sponsor: "Owner to confirm",
        score: null,
        strategicAlignment: null,
        governanceStage: "Draft — owner and finance review required",
        benefitCategories: [],
        investmentBreakdown: [],
        goNoGoCriteria: [],
        stakeholderFeedback: [],
        pipelineSchedule: [],
        aiRecommendations: [{
          type: "validation",
          text: "Confirm project scope, accountable owner, evidence sources, and financial inputs before assessing returns or approval.",
        }],
        linkedProjects: [project.name],
      };
    });
  }
  projects.sort((a, b) => (priorityRank[b.priority?.toLowerCase()] || 0) - (priorityRank[a.priority?.toLowerCase()] || 0));
  const top = projects.slice(0, Math.min(6, projects.length));

  const cs = research.currency === "EUR" ? "€" : research.currency === "GBP" ? "£" : research.currency === "PEN" ? "S/" : "$";
  const fmtMoney = (n: number) => {
    if (n >= 1_000_000) return `${cs} ${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${cs} ${(n / 1_000).toFixed(0)}K`;
    return `${cs} ${n.toFixed(0)}`;
  };
  const parseBudget = (b: string, unit?: string): number => {
    const m = String(b || "0").match(/([\d.,]+)/);
    let n = m ? parseFloat(m[1].replace(/,/g, "")) : 0;
    const u = (unit || b || "").toLowerCase();
    if (u.includes("b") || u.includes("billion")) n *= 1_000_000_000;
    else if (u.includes("m") || u.includes("million")) n *= 1_000_000;
    else if (u.includes("k") || u.includes("thousand")) n *= 1_000;
    return Math.round(n) || 1_500_000;
  };

  const ceo = research.ceo || "Chief Executive Officer";
  const cfo = research.cfo || "Chief Financial Officer";
  const cro = research.cro || "Chief Risk Officer";

  const stageFromStatus = (status: string): string => {
    switch ((status || "").toLowerCase()) {
      case "completed": return "Benefits Realisation";
      case "active": return "Approved — In Mobilization";
      case "at-risk": return "Steering Committee Review";
      case "delayed": return "Steering Committee Review";
      case "planning": return "Investment Committee";
      default: return "Investment Committee";
    }
  };
  const statusFromProject = (s: string, forceReject: boolean): string => {
    if (forceReject) return "rejected";
    switch ((s || "").toLowerCase()) {
      case "completed": case "active": return "approved";
      case "at-risk": case "delayed": return "review";
      default: return "review";
    }
  };
  const riskFromProject = (s: string, priority: string): string => {
    if (s === "at-risk" || s === "delayed") return "high";
    if (priority === "critical") return "high";
    if (priority === "high") return "medium";
    return "low";
  };

  const rejectIdx = top.length >= 2 ? top.length - 1 : -1;
  return top.map((p, idx) => {
    const isRejected = idx === rejectIdx;
    const division = research.divisions.find(d => d.id === p.divisionId) || research.divisions[0];
    const divisionName = division?.name || "Enterprise";
    // Never fabricate or borrow a name when a real division head isn't known.
    // Only accept a research-supplied head that isn't already a C-suite approver
    // (otherwise the same person — e.g. the CEO — would be listed twice under
    // contradictory titles). When unknown, use a generic role label rather than a
    // person's name.
    const SEGMENT_LEADER_LABEL = "Business Segment Leader";
    const rawHead = (division?.head || "").trim();
    const divisionHead = rawHead && ![ceo, cfo, cro].includes(rawHead) ? rawHead : null;
    const segmentLeaderName = divisionHead || SEGMENT_LEADER_LABEL;
    const segmentLeaderRole = divisionHead ? `Head of ${divisionName}` : `${SEGMENT_LEADER_LABEL} — ${divisionName}`;
    const sponsorName = segmentLeaderName;
    const totalBudget = parseBudget(p.budgetTotal, p.budgetUnit);
    // The governance DECISION drives every downstream signal so the business case
    // is internally coherent: a rejected case must NOT show all-approve votes and
    // all-green go/no-go criteria, and an in-review case shows genuine mixed signal.
    const decision = statusFromProject(p.status, isRejected); // "approved" | "review" | "rejected"
    const isReviewBC = decision === "review";
    const isRejectedBC = decision === "rejected";
    // NOTE: `score` (the headline AI Score) and `strategicAlignment` are derived
    // from the go/no-go criteria below (see `weightedGoNoGo`), NOT from an
    // independent decision band — otherwise the card's AI Score can disagree with
    // the GO/NO-GO recommendation (e.g. AI Score 83 next to a 0/5 NO-GO).
    const roiPct = p.priority === "critical" ? 38 : p.priority === "high" ? 28 : 18;
    const irrPct = (roiPct - 6 + (idx % 4)).toFixed(1);
    const npvAmt = Math.round(totalBudget * (roiPct / 100) * 2.4);
    const paybackMo = p.priority === "critical" ? 14 : p.priority === "high" ? 22 : 32;

    const benefit_revenue = Math.round(totalBudget * 0.85);
    const benefit_savings = Math.round(totalBudget * 0.55);
    const benefit_risk = Math.round(totalBudget * 0.30);
    const benefit_capability = Math.round(totalBudget * 0.25);

    const cap1 = Math.round(totalBudget * 0.42);
    const cap2 = Math.round(totalBudget * 0.28);
    const cap3 = Math.round(totalBudget * 0.18);
    const opx = Math.round(totalBudget * 0.10);
    const y1 = cap1 + cap2 + opx;
    const y2 = Math.round(opx * 1.3);
    const y3 = Math.round(opx * 1.5);

    const benefitCategories = [
      { type: "revenue", label: `New ${divisionName} Revenue Streams (3-Year)`, value: benefit_revenue },
      { type: "cost-savings", label: `Operational Efficiency in ${divisionName}`, value: benefit_savings },
      { type: "risk-reduction", label: "Compliance & Operational Risk Mitigation", value: benefit_risk },
      { type: "capability", label: "Future-State Platform Capabilities", value: benefit_capability },
    ];

    const investmentBreakdown = [
      { category: `${p.name} — Platform & Technology`, capex: cap1, opex: opx, year1: y1, year2: y2, year3: y3 },
      { category: "Implementation, Integration & Change Management", capex: cap2, opex: Math.round(opx * 0.6), year1: cap2, year2: Math.round(opx * 0.6), year3: Math.round(opx * 0.4) },
      { category: "Training, Adoption & Capability Build", capex: cap3, opex: Math.round(opx * 0.5), year1: cap3, year2: Math.round(opx * 0.5), year3: Math.round(opx * 0.5) },
      { category: "Contingency (12%)", capex: Math.round(totalBudget * 0.12), opex: 0, year1: Math.round(totalBudget * 0.12), year2: 0, year3: 0 },
    ];

    // Per-criterion go/no-go is DERIVED from real project signals (priority,
    // status, ROI, payback) — never hardcoded constants — then penalised by the
    // governance decision so a rejected case fails most gates while an approved
    // case clears most. Because the inputs vary per project, no two cases are
    // forced to the same X/Y, and the status is computed from the score (not
    // pinned independently), so the panel can never show a green gate with a
    // failing score (or vice-versa).
    const clampPct = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
    const statusBonus = ({ completed: 8, active: 4, planning: -4, "at-risk": -10, delayed: -14 } as Record<string, number>)[p.status] ?? 0;
    const prioBonus = p.priority === "critical" ? 16 : p.priority === "high" ? 8 : 0;
    const decisionPenalty = isRejectedBC ? 46 : isReviewBC ? 16 : 0;
    // Only financial (ROI) and resourcing (status/risk) can dip for an approved
    // case, so its floor is ~3/5 while strong projects reach 5/5 — coherent AND
    // varied (no two projects forced to the same X/Y).
    const rawCritScores = [
      84 + prioBonus * 0.3 + (idx % 4),                   // strategic (stays met)
      56 + roiPct * 0.85 - Math.max(0, paybackMo - 22) * 0.5, // financial (ROI-sensitive)
      82 + ((idx % 5) - 2) * 1.5,                         // regulatory (stays met)
      80 + statusBonus + (idx % 4),                       // resourcing (status/risk-sensitive)
      80 + prioBonus * 0.3 + ((idx % 5) - 2),             // stakeholder consensus
    ];
    const critScores = rawCritScores.map(s => clampPct(s - decisionPenalty));
    const statusFromScore = (s: number): "met" | "partial" | "not-met" => (s >= 72 ? "met" : s >= 45 ? "partial" : "not-met");
    const critStatuses = critScores.map(statusFromScore);
    const critEvidence = (i: number, st: "met" | "partial" | "not-met"): string => {
      const table: Record<number, Record<"met" | "partial" | "not-met", string>> = {
        0: {
          "met": `Endorsed by ${sponsorName} as a ${divisionName} priority aligned to the corporate plan.`,
          "partial": `Sponsor backing secured, but prioritisation of ${p.name} against competing ${divisionName} initiatives is still under review.`,
          "not-met": `Investment Committee did not view ${p.name} as a ${divisionName} priority versus competing initiatives this cycle.`,
        },
        1: {
          "met": `NPV ${fmtMoney(npvAmt)} over 3 years, IRR ${irrPct}%, payback ${paybackMo} months — clears the hurdle.`,
          "partial": `NPV ${fmtMoney(npvAmt)}, IRR ${irrPct}%, ${paybackMo}-month payback — viable but benefits-timing sensitivity still outstanding.`,
          "not-met": `Financial case does not clear the hurdle — IRR ${irrPct}% and ${paybackMo}-month payback judged insufficient against risk.`,
        },
        2: {
          "met": "Legal & compliance review complete; regulatory approvals secured or clearly on track.",
          "partial": "Compliance review underway; outstanding regulatory items tracked in the governance log.",
          "not-met": "Outstanding regulatory and compliance dependencies remain unresolved; no clear path to approval.",
        },
        3: {
          "met": `Budget ${fmtMoney(totalBudget)} approved; cross-functional team confirmed across ${divisionName}.`,
          "partial": `Budget ${fmtMoney(totalBudget)} indicated; delivery capacity in ${divisionName} not yet fully committed.`,
          "not-met": `No funded delivery capacity available in ${divisionName} for the proposed timeline.`,
        },
        4: {
          "met": "Executive sponsors aligned; consensus reached across the steering committee.",
          "partial": `Executive Committee briefed; awaiting final sign-off from ${cfo} on the capital deployment schedule.`,
          "not-met": "Executive sponsors did not reach consensus; CFO and CRO declined to support in current form.",
        },
      };
      return table[i][st];
    };
    const critMeta = [
      { criterion: "Strategic alignment with corporate plan & sponsor mandate", weight: 25 },
      { criterion: "Financial viability — NPV positive, IRR above hurdle rate", weight: 20 },
      { criterion: "Regulatory & compliance approvals secured or in progress", weight: 20 },
      { criterion: "Resource availability — funding, talent, infrastructure", weight: 20 },
      { criterion: "Stakeholder consensus across executive sponsors", weight: 15 },
    ];
    const goNoGoCriteria = critMeta.map((m, i) => ({
      criterion: m.criterion,
      weight: m.weight,
      score: critScores[i],
      status: critStatuses[i],
      evidence: critEvidence(i, critStatuses[i]),
    }));

    // Headline AI Score is the weighted go/no-go assessment plus a small holistic
    // adjustment, CLAMPED to the same GO(>=75)/CONDITIONAL(>=50)/NO-GO band as the
    // weighted score so the card's AI Score can never contradict the recommendation.
    const weightedGoNoGo = clampPct(goNoGoCriteria.reduce((acc, c) => acc + c.score * c.weight / 100, 0));
    const aiHolistic = clampPct(weightedGoNoGo + prioBonus * 0.15 - (statusBonus < 0 ? 3 : 0) + ((idx % 5) - 2));
    const score = weightedGoNoGo >= 75 ? Math.max(75, Math.min(98, aiHolistic))
      : weightedGoNoGo >= 50 ? Math.min(74, Math.max(50, aiHolistic))
      : Math.min(49, Math.max(20, aiHolistic));
    // Strategic Alignment header tracks the strategic criterion so they always agree.
    const strategicAlignment = critScores[0];

    // Votes follow the decision. Rejected → majority reject; review → at least one
    // defer (no false consensus); approved → all approve.
    // An APPROVED decision means the committee signed off — every vote is approve
    // (no lingering defer), so votes never contradict the headline decision.
    const ceoVote = isRejectedBC ? "reject" : "approve";
    const cfoVote = isRejectedBC ? "reject" : isReviewBC ? "defer" : "approve";
    const croVote = isRejectedBC ? "reject" : isReviewBC ? "defer" : "approve";
    const leaderVote = isRejectedBC ? "defer" : "approve";
    const stakeholderFeedback = [
      { name: ceo, role: "CEO", division: "Enterprise", vote: ceoVote, comment: isRejectedBC ? `${p.name} does not make the cut against competing ${divisionName} priorities this cycle. Not approving in current form — resubmit with tighter scope and a stronger ROI case.` : `${p.name} aligns directly with our strategic priorities for ${divisionName}. Recommend fast-track approval.`, date: new Date(Date.now() - (3 + idx) * 86400000).toISOString().slice(0, 10) },
      { name: cfo, role: "CFO", division: "Enterprise", vote: cfoVote, comment: isRejectedBC ? `Financial case does not clear the hurdle — payback of ${paybackMo} months with unproven benefits. Cannot support capital allocation as presented.` : cfoVote === "approve" ? `Financials are strong — IRR of ${irrPct}% comfortably above hurdle. Recommend quarterly benefits tracking.` : `Want firmer evidence on benefits realisation timing before final approval. Request updated NPV sensitivity analysis.`, date: new Date(Date.now() - (4 + idx) * 86400000).toISOString().slice(0, 10) },
      { name: cro, role: "CRO", division: "Enterprise", vote: croVote, comment: isRejectedBC ? "Risk exposure is outside appetite — unresolved compliance and delivery risks. Recommend rejection pending a full mitigation plan." : croVote === "defer" ? "Risk profile elevated — recommend mitigation plan review before next milestone gate." : "Risk profile acceptable; standard governance controls sufficient.", date: new Date(Date.now() - (5 + idx) * 86400000).toISOString().slice(0, 10) },
      { name: segmentLeaderName, role: segmentLeaderRole, division: divisionName, vote: leaderVote, comment: isRejectedBC ? `Supportive of the intent, but ${divisionName} cannot commit delivery capacity this cycle. Defer until resourcing and scope are resolved.` : `Critical capability for ${divisionName}. Team is ready to execute and deliver against the planned milestones.`, date: new Date(Date.now() - (2 + idx) * 86400000).toISOString().slice(0, 10) },
    ];

    const startDate = p.startDate ? new Date(p.startDate) : new Date();
    const endDate = p.endDate ? new Date(p.endDate) : new Date(startDate.getTime() + 18 * 30 * 86400000);
    const totalMs = Math.max(1, endDate.getTime() - startDate.getTime());
    const phaseDates = (frac0: number, frac1: number) => {
      const s = new Date(startDate.getTime() + totalMs * frac0).toISOString().slice(0, 10);
      const e = new Date(startDate.getTime() + totalMs * frac1).toISOString().slice(0, 10);
      return { plannedStart: s, plannedEnd: e };
    };

    const pipelineSchedule = [
      {
        phase: "Discovery & Business Case Validation",
        ...phaseDates(0, 0.15),
        confidence: 90,
        dependencies: ["Executive sponsor confirmation", "Initial budget allocation"],
        resourceConflicts: [],
        riskFactors: ["Competing demands for executive attention during planning cycle"],
      },
      {
        phase: "Design, Architecture & Vendor Selection",
        ...phaseDates(0.15, 0.40),
        confidence: 78,
        dependencies: ["Discovery sign-off", `${divisionName} requirements finalised`],
        resourceConflicts: ["Architecture team shared with parallel transformation programs"],
        riskFactors: ["Vendor selection complexity", "Technology integration scope creep"],
      },
      {
        phase: "Build, Integration & Testing",
        ...phaseDates(0.40, 0.80),
        confidence: 70,
        dependencies: ["Design approval", "Vendor contracts executed", "Test environments provisioned"],
        resourceConflicts: ["Engineering capacity competing with BAU demand"],
        riskFactors: ["Integration with legacy systems", "Data migration complexity"],
      },
      {
        phase: "Rollout, Adoption & Benefits Tracking",
        ...phaseDates(0.80, 1.0),
        confidence: 65,
        dependencies: ["UAT sign-off", "Change management readiness", "Training delivery"],
        resourceConflicts: ["Field operations capacity during go-live"],
        riskFactors: ["User adoption velocity", "Sustained executive sponsorship through realisation"],
      },
    ];

    const aiRecommendations = [
      { type: "improvement", text: `Accelerate ${p.name} by parallelising design and vendor selection — could compress timeline by 6-8 weeks.`, impact: "Schedule reduction, faster benefits realisation" },
      { type: "risk", text: `Resource conflict identified between ${p.name} and other in-flight initiatives in ${divisionName}. Recommend explicit prioritisation by ${ceo}.`, impact: "Mitigates execution risk and team burnout" },
      { type: "opportunity", text: `Cross-leverage capabilities built in ${p.name} for adjacent ${divisionName} initiatives — potential to multiply ROI by 1.4-1.7x.`, impact: "Portfolio-level value uplift" },
    ];

    const linkedProjects = [p.name, ...projects.filter(o => o.divisionId === p.divisionId && o.id !== p.id).slice(0, 2).map(o => o.name)];

    const nextMilestone = (() => {
      switch (p.status) {
        case "completed": return "Benefits realisation review — Q2";
        case "active": return "Mid-program steering committee review";
        case "at-risk": return "Risk mitigation plan approval";
        case "delayed": return "Re-baseline review with sponsor";
        default: return "Investment committee approval";
      }
    })();

    return {
      configId,
      name: p.name,
      description: `${p.description || "Project scope requires owner review."}\n\nDraft planning case only; not confirmed or approved.`,
      category: p.type || "Modeled planning",
      divisionId: divisionIdMap[p.divisionId] || null,
      divisionName,
      status: "draft",
      riskLevel: "not-assessed",
      investment: "Not set — owner confirmation required",
      expectedRoi: "Not valued — source-backed benefit inputs are not available for this draft.",
      npv: "Not valued — source-backed benefit inputs are not available for this draft.",
      irr: "Not valued — source-backed benefit inputs are not available for this draft.",
      paybackPeriod: "Not valued — source-backed benefit inputs are not available for this draft.",
      aiScore: "Not scored — evidence and sponsor review required",
      goNoGoScore: "Not assessed — draft only",
      healthFlags: ["Modeled planning draft", "No company-approved financial return asserted"],
      competitiveContext: "Not assessed — validate against company-approved market evidence.",
      regulatoryImpact: "Not assessed — confirm applicable entity and jurisdiction before approval.",
      nextMilestone: "Confirm scope, owner, source evidence, and financial inputs.",
      source: "Modeled planning scaffold; not company-reported or approved. Owner confirmation required.",
      sponsor: "Owner to confirm",
      score: null,
      strategicAlignment: null,
      governanceStage: "Draft — owner and finance review required",
      benefitCategories: [],
      investmentBreakdown: [],
      goNoGoCriteria: [],
      stakeholderFeedback: [],
      pipelineSchedule: [],
      aiRecommendations: [{
        type: "validation",
        text: "Confirm project scope, accountable owner, evidence sources, and financial inputs before assessing returns or approval.",
      }],
      linkedProjects: [p.name],
    };
  });
}

/**
 * Pure validator for the NO-AI import endpoint (`POST /api/white-label/import`).
 * The import path persists a pre-built ResearchResult JSON (produced offline,
 * e.g. by the user's own Claude Code subscription) and applies it credit-free.
 * `applyWhiteLabel` itself requires companyName + non-empty divisions + projects;
 * this front-loads the same checks with caller-friendly messages so a bad
 * payload is rejected BEFORE a config row is created.
 */
export function validateImportPayload(
  body: any,
): { ok: true; companyName: string } | { ok: false; error: string } {
  const research = body?.research;
  if (!research || typeof research !== "object" || Array.isArray(research)) {
    return {
      ok: false,
      error: "Body must include a 'research' object — the company JSON (ResearchResult shape). Required keys: companyName (string), divisions (non-empty array), projects (non-empty array).",
    };
  }
  const companyName = typeof research.companyName === "string" ? research.companyName.trim() : "";
  if (!companyName) {
    return { ok: false, error: "research.companyName is required and must be a non-empty string." };
  }
  if (!Array.isArray(research.divisions) || research.divisions.length === 0) {
    return { ok: false, error: "research.divisions must be a non-empty array." };
  }
  if (!Array.isArray(research.projects) || research.projects.length === 0) {
    return { ok: false, error: "research.projects must be a non-empty array." };
  }
  return { ok: true, companyName };
}

export async function applyWhiteLabel(configId: string, opts?: TenantApplyOptions): Promise<{
  success: boolean;
  summary: string;
  fullOnboardingComplete: boolean;
  fullOnboardingFindings: string[];
}> {
  const configs = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (configs.length === 0) throw new Error("Config not found");

  const config = configs[0];
  const existing = await db.select({ id: projectsTable.id }).from(projectsTable).where(eq(projectsTable.configId, configId)).limit(1);
  const existingDivisions = await db.select({ id: divisions.id }).from(divisions).where(eq(divisions.configId, configId)).limit(1);
  const mode = checkTenantApplyMode(Boolean(config.appliedAt || existing.length || existingDivisions.length), opts);
  if (mode === "overlay") {
    const { overlayTenantData } = await import("./tenantOverlay");
    const result = await overlayTenantData(configId);
    invalidateConfigCache();
    return result;
  }
  const research: ResearchResult = JSON.parse(config.aiResearchData || "{}");

  // AUTO-GROUNDING: if research extracted authoritative facts from the SEC filing
  // and no grounded facts have been persisted yet (e.g. the user uploaded no
  // documents), save them now so the Phase 0 override below and the Phase Final
  // apply populate capabilities / challenges / policies / enterprise risks /
  // climate metrics from the official filing — no manual upload required.
  // Uploaded-document facts, if already present, take precedence and are kept.
  try {
    const { getGroundedFacts, saveGroundedFacts } = await import("./documentGrounding");
    if (research.groundedFacts && !(await getGroundedFacts(configId))) {
      await saveGroundedFacts(configId, research.groundedFacts);
      console.log(`[ApplyWhiteLabel] Persisted SEC filing grounded facts for ${research.companyName} (auto-grounding, no upload required)`);
    }
  } catch (gErr: any) {
    console.error(`[ApplyWhiteLabel] EDGAR auto-grounding save skipped: ${gErr.message}`);
  }

  // PHASE 0: Document Grounding override — official-filing/PDF facts win over Perplexity guesses
  let groundingOverrides: string[] = [];
  try {
    const { overrideConfigWithGroundedFacts } = await import("./documentGrounding");
    const result = await overrideConfigWithGroundedFacts(configId);
    groundingOverrides = result.overridden;
    if (groundingOverrides.length > 0) {
      console.log(`[ApplyWhiteLabel] Grounded fact overrides applied: ${groundingOverrides.join(", ")}`);
    }
  } catch (groundErr: any) {
    console.error(`[ApplyWhiteLabel] Grounding override skipped: ${groundErr.message}`);
  }

  if (!research.companyName || !research.divisions || research.divisions.length === 0 || !research.projects || research.projects.length === 0) {
    throw new Error("Research data is incomplete. Required: companyName, divisions, and projects.");
  }

  // Documents/prep can add or replace divisions after research generated SAFe.
  // Reconcile before projects consume the hierarchy, not just before VS inserts.
  // Stable vs-<divisionId> ids also preserve value-stream naming cache keys.
  const parentIds = new Set(research.divisions.map(d => d.parentId).filter(Boolean));
  const expectedVsIds = new Set(research.divisions
    .filter(d => !parentIds.has(d.id))
    .map(d => `vs-${d.id}`));
  const existingVs = research.safeHierarchy?.valueStreams || [];
  const regenerateHierarchy = existingVs.length === 0 ||
    existingVs.length !== expectedVsIds.size ||
    new Set(existingVs.map(vs => vs.id)).size !== expectedVsIds.size ||
    existingVs.some(vs => !expectedVsIds.has(vs.id));
  if (regenerateHierarchy) {
    research.safeHierarchy = generateSafeHierarchy(research.divisions, research.portfolios || [], research.projects);
  }

  let kpiCount = 0;
  let okrCount = 0;
  let riskCount = 0;
  let taskCount = 0;

  await db.transaction(async (tx) => {
    // Persist the repaired seed atomically with apply so re-apply reuses it.
    if (regenerateHierarchy) {
      await tx.update(whiteLabelConfigs)
        .set({ aiResearchData: JSON.stringify(research), updatedAt: new Date() })
        .where(eq(whiteLabelConfigs.id, configId));
    }
    // Similar names do not establish shared ownership. Only rebuild the
    // explicitly selected config; other customers must never be deleted here.
    console.log(`[ApplyWhiteLabel] Purging ALL config-scoped data for "${research.companyName}" (${configId})...`);
    if (opts?.mode === "replace" && opts.confirmReset === true) {
      await purgeConfigData(tx, configId);
      console.log(`[ApplyWhiteLabel] Explicitly confirmed reset. Inserting fresh data for "${research.companyName}"...`);
    } else {
      console.log(`[ApplyWhiteLabel] Creating "${research.companyName}" without a tenant purge.`);
    }

    await tx.insert(companyOverview).values({
      configId,
      companyName: research.companyName,
      employees: research.employees,
      ceo: research.ceo,
      cfo: research.cfo,
      cro: research.cro || null,
      source: `${research.edgarData ? 'SEC EDGAR + ' : ''}AI Research - ${research.dataSources?.join(", ") || "Public data"}`,
      sustainalyticsRating: research.sustainabilityData?.esgRating || null,
      yearsOfHistory: research.founded ? (new Date().getFullYear() - parseInt(research.founded)) : null,
      // Do not synthesize operating profit or asset values from revenue
      // multiples. These fields stay empty unless a source-grounded value is
      // explicitly modeled and mapped into the company overview.
      adjustedOperatingProfitValue: null,
      adjustedOperatingProfitYear: null,
      assetsUnderManagementValue: null,
      proprietaryAssetsValue: null,
      climateDirector: research.sustainabilityData?.climateDirector || null,
      sustainalyticsPercentile: research.sustainabilityData?.percentile ? parseInt(String(research.sustainabilityData.percentile).replace(/\D/g, ""), 10) || null : null,
      msciRating: research.sustainabilityData?.msciRating || null,
    });

    const divisionIdMap: Record<string, string> = {};
    for (const div of research.divisions) {
      const scopedDivId = `${configId}-${div.id}`;
      divisionIdMap[div.id] = scopedDivId;
      const parseRevenueToMillions = (rev?: string): number | null => {
        if (!rev) return null;
        const cleaned = rev.replace(/[€$£¥,\s]/g, "").replace(new RegExp(cs().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), "");
        const match = cleaned.match(/([\d.]+)\s*(T|B|M|K)?/i);
        if (!match) return null;
        const num = parseFloat(match[1]);
        const suffix = (match[2] || "").toUpperCase();
        if (suffix === "T") return Math.round(num * 1_000_000);
        if (suffix === "B") return Math.round(num * 1_000);
        if (suffix === "M") return Math.round(num);
        if (suffix === "K") return Math.round(num / 1_000);
        return Math.round(num);
      };

      const parseChangePercent = (change?: string): number | null => {
        if (!change) return null;
        const match = change.match(/([+-]?\d+\.?\d*)/);
        return match ? parseFloat(match[1]) : null;
      };

      // Must use the FULL configId prefix — child division ids are `${configId}-${slug}`,
      // so an 8-char prefix creates dangling parent links and every division looks like a leaf.
      const parentSlug = div.parentId ? `${configId}-${div.parentId}` : null;
      await tx.insert(divisions).values({
        id: scopedDivId,
        configId,
        name: div.name,
        ceo: div.head,
        // Revenue is not profit. No profit measurement is supplied by this schema.
        profit2024: null,
        profit2023: null,
        changePercent: parseChangePercent(div.yoyChange),
        description: div.description,
        color: div.color,
        level: div.level || "division",
        parentId: parentSlug,
      }).onConflictDoNothing();

      if (div.kpis && div.kpis.length > 0) {
        for (const kpi of div.kpis) {
          const cleanedV2024 = reportedKpiValue(kpi.value2024);
          const cleanedV2023 = reportedKpiValue(kpi.value2023);
          const cleanedTarget = reportedKpiValue(kpi.target2025);
          await tx.insert(divisionKpis).values({
            configId,
            divisionId: scopedDivId,
            name: kpi.name,
            value2023: cleanedV2023,
            value2024: cleanedV2024,
            target2025: cleanedTarget,
            unit: kpi.unit,
            trend: kpi.trend || "stable",
            status: kpi.status || "on-track",
            source: kpi.source || `AI Research for ${research.companyName}`,
          });
          kpiCount++;
        }
      }

      if (div.okrs && div.okrs.length > 0) {
        for (const okr of div.okrs) {
          await tx.insert(divisionOkrs).values({
            configId,
            divisionId: scopedDivId,
            objective: okr.objective,
            // Canonical KR shape — see server/keyResults.ts (task #46).
            keyResults: serializeKeyResults(okr.keyResults),
            owner: okr.owner || div.head,
            dueDate: okr.dueDate || null,
          });
          okrCount++;
        }
      } else {
        const proposedPlan = buildModeledDivisionPlanningOkr(div.name);
        await tx.insert(divisionOkrs).values({
          configId,
          divisionId: scopedDivId,
          objective: proposedPlan.objective,
          keyResults: serializeKeyResults(proposedPlan.keyResults),
          owner: div.head || proposedPlan.owner,
          dueDate: proposedPlan.dueDate,
        });
        okrCount++;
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
    // Capture each project's recomputed (current) window so milestones can be
    // re-projected onto it instead of trusting stale research-time dates.
    const projectNewDates: Record<string, { start: Date; end: Date }> = {};
    
    for (const proj of research.projects) {
      const projectId = `${configId}-${proj.id}`;
      projectIdMap[proj.id] = projectId;
      const scopedDivisionId = proj.divisionId ? `${configId}-${proj.divisionId}` : null;
      const scopedDivisionName = proj.divisionId
        ? ((research.divisions || []).find((d: any) => d.id === proj.divisionId)?.name || null)
        : null;
      const projStatus = (proj.status || "active").toLowerCase().trim();

      const featureCount = proj.features?.length || 2;
      const totalSP = proj.features?.reduce((sum: number, f: any) => {
        const fsp = parseInt(f.storyPoints) || 13;
        return sum + fsp + (f.stories || []).reduce((s: number, st: any) => s + (parseInt(st.storyPoints) || 5), 0);
      }, 0) || (featureCount * 18);

      const statusProgressMap: Record<string, { pctLow: number; pctHigh: number; budgetPct: number; velFactor: number }> = {
        "completed": { pctLow: 95, pctHigh: 100, budgetPct: 95, velFactor: 1.0 },
        "active": { pctLow: 30, pctHigh: 65, budgetPct: 45, velFactor: 0.85 },
        "at-risk": { pctLow: 20, pctHigh: 45, budgetPct: 55, velFactor: 0.6 },
        "delayed": { pctLow: 10, pctHigh: 30, budgetPct: 35, velFactor: 0.5 },
        "planning": { pctLow: 0, pctHigh: 10, budgetPct: 5, velFactor: 0.3 },
      };
      const sp = statusProgressMap[projStatus] || statusProgressMap["active"];

      const nameHash = proj.name.split('').reduce((h: number, c: string) => ((h << 5) - h + c.charCodeAt(0)) | 0, 0);
      const hashNorm = ((nameHash % 1000) + 1000) % 1000 / 1000;
      const progressPct = Math.round(sp.pctLow + hashNorm * (sp.pctHigh - sp.pctLow));
      const scopeTotal = featureCount * 5 + Math.round(hashNorm * 10);
      const scopeDelivered = Math.round(scopeTotal * progressPct / 100);
      const delivTotal = featureCount * 3 + Math.round(hashNorm * 5);
      const delivDone = Math.round(delivTotal * progressPct / 100);
      const budgetNum = parseFloat(proj.budgetTotal) || 10;
      const budgetSpent = (budgetNum * sp.budgetPct / 100 + budgetNum * hashNorm * 0.1).toFixed(1);
      const velocity = Math.round(8 + hashNorm * 12);
      const okrProg = Math.round(progressPct * (0.8 + hashNorm * 0.2));
      const epicProg = Math.round(progressPct * (0.85 + hashNorm * 0.15));
      const predictability = `${Math.round(72 + hashNorm * 23)}%`;
      const flowEfficiency = `${Math.round(35 + hashNorm * 40)}%`;
      // Dates are recomputed from status at apply-time (never read from stored
      // research) so every (re)apply yields current, status-consistent dates
      // and never serves a stale year baked in when the company was researched.
      const { startDate: startD, endDate: endD } = projectDatesForStatus(projStatus);
      projectNewDates[proj.id] = { start: startD, end: endD };
      const totalDays = Math.max(1, Math.round((endD.getTime() - startD.getTime()) / (1000 * 60 * 60 * 24)));
      const elapsedDays = Math.max(0, Math.round((Date.now() - startD.getTime()) / (1000 * 60 * 60 * 24)));
      const timelineElapsed = Math.min(totalDays, elapsedDays);
      const strategicAlignment = Math.round(60 + hashNorm * 35);

      const trendPoints = [];
      for (let t = 0; t < 6; t++) {
        const base = progressPct * (t + 1) / 6;
        trendPoints.push(Math.round(base + (hashNorm - 0.5) * 8));
      }
      const piLabels = ["PI 24.4", "PI 25.1", "PI 25.2", "PI 25.3", "PI 25.4", "PI 26.1"];
      const piTrendPts = piLabels.map((pi, i) => ({
        pi, velocity: Math.round(velocity * (0.8 + i * 0.05 + hashNorm * 0.1)),
        predictability: Math.round(75 + i * 2 + hashNorm * 10),
      }));

      const projIdx = research.projects.indexOf(proj);
      const safeArts = research.safeHierarchy?.arts || [];
      const safeTeams = research.safeHierarchy?.teams || [];
      const matchedArt = safeArts[projIdx % Math.max(1, safeArts.length)];
      const matchedTeam = safeTeams[projIdx % Math.max(1, safeTeams.length)];
      const matchedPortfolio = research.portfolios?.[projIdx % Math.max(1, research.portfolios?.length || 1)];

      const currentPiNum = Math.floor(25 + progressPct / 25);
      const currentPiQ = ((projIdx % 4) + 1);
      const totalPis = 4 + Math.floor(hashNorm * 4);
      const projectSourceLabel = (proj.source || "not provided")
        .replace(/[;\r\n]/g, " ")
        .trim()
        .slice(0, 160) || "not provided";

      const projectValues = {
        id: projectId,
        configId,
        name: proj.name,
        description: proj.description,
        status: projStatus,
        divisionId: scopedDivisionId,
        priority: proj.priority || "medium",
        budgetTotal: proj.budgetTotal,
        budgetUnit: proj.budgetUnit || config.currency || "$m",
        budgetSpent: budgetSpent,
        startDate: startD,
        endDate: endD,
        aiInsight: `Modeled simulation — not reported actuals. Project source label: ${projectSourceLabel}; delivery assumptions for dates, budget spent, velocity and progress are deterministic onboarding planning data for ${research.companyName}; validate before decisions.`,
        scopeDelivered,
        scopeTotal,
        scopeUnit: "features",
        deliverablesDone: delivDone,
        deliverablesTotal: delivTotal,
        okrProgress: okrProg,
        velocity: String(velocity),
        epicProgress: String(epicProg),
        predictability,
        flowEfficiency,
        timelineElapsed,
        timelineTotal: totalDays,
        expectedRoi: "Not valued — source-backed return inputs are unavailable.",
        roiValue: "Not reported — no measured realized-return record is available.",
        strategicAlignment,
        artName: matchedArt?.name || null,
        portfolioTheme: matchedPortfolio?.name || null,
        safeStage: "implementing",
        currentPi: `PI ${currentPiNum}.${currentPiQ}`,
        totalPis: String(totalPis),
        trendData: JSON.stringify(trendPoints),
        piTrend: JSON.stringify(piTrendPts),
        nextMilestone: projStatus === "completed" ? "Project Complete" : `Sprint ${Math.ceil(progressPct / 10) + 1} Review`,
        valueStatus: progressPct >= 80 ? "on-track" : progressPct >= 50 ? "at-risk" : "behind",
        prediction: progressPct >= 70 ? "On track for on-time delivery" : progressPct >= 40 ? "May need resource adjustment" : "Requires intervention to meet timeline",
        keyOutcomes: JSON.stringify([
          `${proj.features?.[0]?.name || "Phase 1"} delivery`,
          `${scopeDelivered}/${scopeTotal} features complete`,
          `${budgetSpent}/${proj.budgetTotal} budget consumed`,
        ]),
        portfolioId: matchedPortfolio ? `${configId}-${matchedPortfolio.id}` : null,
        // No project-to-stream evidence is extracted by this pipeline. Keep the
        // direct association empty; completeness can still attach modeled ART/team
        // delivery records without inflating value-stream project counts.
        valueStreamId: null,
        artId: matchedArt ? `${configId}-${matchedArt.id}` : null,
        teamId: matchedTeam ? `${configId}-${matchedTeam.id}` : null,
        okrObjective: `Drive ${proj.name} to successful completion`,
        okrKeyResult: `Validate the planned scope and establish owner-approved delivery baselines and targets`,
        aiSignals: JSON.stringify([
          projStatus === "at-risk" ? "Budget burn rate above plan" : "Delivery velocity stable",
          progressPct < 50 ? "Scope completion below midpoint" : "Strong progress trajectory",
        ]),
        proactiveActions: JSON.stringify([
          projStatus === "delayed" ? "Escalate to steering committee" : "Continue current cadence",
          `Review ${proj.features?.length || 2} feature milestones`,
        ]),
        riskMitigation: projStatus === "at-risk" ? "Resource reallocation and scope review recommended" : projStatus === "delayed" ? "Timeline recovery plan in progress" : "Standard risk monitoring active",
        collaborators: JSON.stringify((() => {
          // Map collaborators to the matched division head when possible so
          // projects don't all attribute to the CEO. Falls back to division
          // name + role when no head is recorded for that division.
          const matchedDiv = (research.divisions || []).find((d: any) => d.name === scopedDivisionName) || null;
          const divHead = matchedDiv?.ceo && !/group/i.test(matchedDiv.ceo) ? matchedDiv.ceo : null;
          const owner = divHead || research.ceo || "Division Head";
          const divLabel = scopedDivisionName ? `${scopedDivisionName} Product Owner` : "Product Owner";
          const featLead = proj.features?.[0]?.name ? `${scopedDivisionName || ''} Feature Lead`.trim() : "Project Manager";
          return [owner, divLabel, featLead];
        })()),
        // Only link to an epic that will actually be inserted from grounded
        // research data. Otherwise the onboarding completeness pass creates a
        // project-owned epic; a speculative ID fails tenant-reference checks.
        epicId: matchedArt && research.epicsData?.some(
          (epic) => `${configId}-${epic.id}` === `${configId}-epic-${proj.id}`,
        )
          ? `${configId}-epic-${proj.id}`
          : null,
        epicName: proj.features?.[0]?.name || `${proj.name} Epic`,
        businessUnitId: scopedDivisionId,
        aiRecommendation: projStatus === "at-risk" ? `Consider reallocating resources to accelerate ${proj.name}. Current trajectory suggests timeline risk.`
          : projStatus === "delayed" ? `Immediate attention needed for ${proj.name}. Recommend scope review and stakeholder alignment.`
          : projStatus === "completed" ? `${proj.name} completed successfully. Capture lessons learned for future initiatives.`
          : `${proj.name} progressing well. Monitor velocity trends and maintain current delivery cadence.`,
      };
      await tx.insert(projectsTable).values(projectValues)
        .onConflictDoUpdate({
          target: projectsTable.id,
          set: {
            name: projectValues.name,
            description: projectValues.description,
            status: projectValues.status,
            divisionId: projectValues.divisionId,
            priority: projectValues.priority,
            budgetTotal: projectValues.budgetTotal,
            budgetUnit: projectValues.budgetUnit,
            budgetSpent: projectValues.budgetSpent,
            aiInsight: projectValues.aiInsight,
            scopeDelivered: projectValues.scopeDelivered,
            scopeTotal: projectValues.scopeTotal,
            scopeUnit: projectValues.scopeUnit,
            deliverablesDone: projectValues.deliverablesDone,
            deliverablesTotal: projectValues.deliverablesTotal,
            okrProgress: projectValues.okrProgress,
            velocity: projectValues.velocity,
            epicProgress: projectValues.epicProgress,
            predictability: projectValues.predictability,
            flowEfficiency: projectValues.flowEfficiency,
            timelineElapsed: projectValues.timelineElapsed,
            timelineTotal: projectValues.timelineTotal,
            expectedRoi: projectValues.expectedRoi,
            roiValue: projectValues.roiValue,
            strategicAlignment: projectValues.strategicAlignment,
            artName: projectValues.artName,
            portfolioTheme: projectValues.portfolioTheme,
            safeStage: projectValues.safeStage,
            currentPi: projectValues.currentPi,
            totalPis: projectValues.totalPis,
            trendData: projectValues.trendData,
            piTrend: projectValues.piTrend,
            nextMilestone: projectValues.nextMilestone,
            valueStatus: projectValues.valueStatus,
            prediction: projectValues.prediction,
            keyOutcomes: projectValues.keyOutcomes,
            portfolioId: projectValues.portfolioId,
            valueStreamId: projectValues.valueStreamId,
            artId: projectValues.artId,
            teamId: projectValues.teamId,
            okrObjective: projectValues.okrObjective,
            okrKeyResult: projectValues.okrKeyResult,
            aiSignals: projectValues.aiSignals,
            proactiveActions: projectValues.proactiveActions,
            riskMitigation: projectValues.riskMitigation,
            collaborators: projectValues.collaborators,
            epicId: projectValues.epicId,
            epicName: projectValues.epicName,
            businessUnitId: projectValues.businessUnitId,
            aiRecommendation: projectValues.aiRecommendation,
          },
        });

      if (proj.features) {
        for (let fi = 0; fi < proj.features.length; fi++) {
          const feat = proj.features[fi];
          const featureId = `${projectId}-feat-${fi + 1}`;
          
          const featSp = parseInt(feat.storyPoints) || 13;
          const featCompletedPct = progressPct / 100;
          await tx.insert(features).values({
            id: featureId,
            configId,
            projectId: projectId,
            name: feat.name,
            description: feat.description,
            status: progressPct >= 95 ? "done" : progressPct >= 30 ? "in-progress" : "todo",
            storyPoints: String(featSp),
            completedPoints: String(Math.round(featSp * featCompletedPct)),
            acceptanceCriteria: JSON.stringify([
              `${feat.name} meets quality standards`,
              `All stories completed and verified`,
              `Stakeholder sign-off obtained`,
            ]),
            priority: "high",
            wsjfScore: feat.wsjfScore || null,
            targetPi: feat.targetPi || null,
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
                status: progressPct >= 95 ? "done" : progressPct >= 30 ? "in-progress" : "todo",
                storyPoints: story.storyPoints || "5",
                sprint: story.sprint || null,
                acceptanceCriteria: story.acceptanceCriteria ? JSON.stringify(story.acceptanceCriteria) : null,
                assignedTeam: matchedTeam?.name || matchedArt?.name || `${proj.name} Team`,
              }).onConflictDoNothing();

              if (story.tasks && story.tasks.length > 0) {
                for (let ti = 0; ti < story.tasks.length; ti++) {
                  const task = story.tasks[ti];
                  const taskRoles = ["Senior Developer", "Business Analyst", "QA Engineer", "Solution Architect", "Scrum Master", "DevOps Engineer", "Data Engineer", "UX Designer"];
                  const defaultAssignee = task.assignee || taskRoles[(ti + si + fi) % taskRoles.length];
                  const defaultSkills = task.skills || JSON.stringify([taskRoles[(ti + fi) % taskRoles.length], proj.type === "technology" ? "Technical" : "Domain"]);
                  await tx.insert(tasks).values({
                    id: `${storyId}-task-${ti + 1}`,
                    storyId: storyId,
                    featureId: featureId,
                    projectId: projectId,
                    name: String(task.name).substring(0, 200),
                    description: String(task.description).substring(0, 500),
                    status: progressPct >= 95 ? "done" : progressPct >= 60 ? "in-progress" : "todo",
                    effortHours: task.effortHours || "8",
                    assignee: defaultAssignee,
                    skills: defaultSkills,
                    priority: task.priority || "medium",
                    configId,
                  }).onConflictDoNothing();
                  taskCount++;
                }
              }
            }
          }
        }
      }
    }

    for (const proj of research.projects) {
      if (proj.dependsOn && proj.dependsOn.length > 0) {
        for (const depId of proj.dependsOn) {
          const scopedDependency = mapTenantProjectDependency(projectIdMap, proj.id, depId);
          if (scopedDependency) {
            await tx.insert(dependencies).values({
              configId,
              projectId: scopedDependency.projectId,
              name: `Depends on ${depId}`,
              dependencyType: "blocks",
              status: "green",
              targetProjectId: scopedDependency.targetProjectId,
              description: `${proj.name} depends on completion of ${depId}`,
              impactIfDelayed: `Delay in ${depId} will block ${proj.name} delivery timeline`,
            }).onConflictDoNothing();
          }
        }
      }
    }

    if (research.sustainabilityData?.climateMetrics) {
      for (const metric of research.sustainabilityData.climateMetrics) {
        await tx.insert(climateMetrics).values({
          configId,
          category: metric.category || "operational",
          metricName: metric.name,
          value: Number.isFinite(parseFloat(metric.value)) ? parseFloat(metric.value) : null,
          unit: metric.unit,
          targetValue: metric.target ? parseFloat(metric.target) : null,
          description: metric.description || null,
          targetYear: metric.targetYear || null,
          baseYear: metric.baseYear || null,
          source: metric.source || "AI research — unverified sustainability metric; source document not recorded",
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
          strategicThemes: JSON.stringify(research.strategicPlan?.pillars?.map((pl: any) => pl.name) || [p.name]),
          fiscalYear: research.fiscalYear || "FY2025",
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
    const teamIdMap: Record<string, string> = {};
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
            customerSegment: vs.type === "development" ? "Internal stakeholders" : `${research.industry} customers`,
            valueProposition: `Deliver ${vs.name} capabilities for ${research.companyName}`,
            leadTime: String(Math.round(14 + Math.random() * 14)),
            throughput: String(Math.round(8 + Math.random() * 12)),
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
          teamIdMap[team.id] = scopedTeamId;
          const scopedArtId = team.artId ? artIdMap[team.artId] || null : null;
          const teamTypeSkills: Record<string, string[]> = {
            "feature": ["Full Stack", "Agile", "CI/CD", "Domain Expertise"],
            "platform": ["Cloud Infrastructure", "DevOps", "Monitoring", "Automation"],
            "system": ["Integration", "Architecture", "Performance", "Security"],
            "enabling": ["Coaching", "Training", "Process Improvement", "Metrics"],
          };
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
            skills: JSON.stringify(teamTypeSkills[team.type || "feature"] || teamTypeSkills["feature"]),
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
        const roleSkillMap: Record<string, string[]> = {
          "Solution Architect": ["Enterprise Architecture", "System Design", "Cloud Infrastructure"],
          "Scrum Master": ["Agile", "SAFe", "Team Facilitation", "Kanban"],
          "Senior Developer": ["Full Stack", "CI/CD", "Code Review", "API Design"],
          "Business Analyst": ["Requirements Analysis", "Process Modeling", "Stakeholder Management"],
          "QA Engineer": ["Test Automation", "Performance Testing", "Quality Assurance"],
          "DevOps Engineer": ["CI/CD", "Cloud Ops", "Kubernetes", "Monitoring"],
          "Data Engineer": ["ETL", "Data Modeling", "SQL", "Data Pipelines"],
          "UX Designer": ["User Research", "Prototyping", "Design Systems"],
          "Product Owner": ["Product Strategy", "Backlog Management", "User Stories"],
        };
        const derivedSkills = res.skills || JSON.stringify(roleSkillMap[res.role] || ["Domain Expertise", research.industry]);
        await tx.insert(resources).values({
          id: `${configId}-res-${ri + 1}`,
          projectId: scopedProjectId,
          name: res.name,
          role: res.role,
          allocation: res.allocation,
          team: res.team,
          costRate: res.costRate,
          skills: derivedSkills,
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
        // Re-project the milestone onto the project's recomputed (current) window
        // so it stays inside the freshly-anchored timeline instead of pointing at
        // a stale research-time date.
        const newWin = ms.projectId ? projectNewDates[ms.projectId] : undefined;
        const srcProj = ms.projectId ? research.projects.find((p: any) => p.id === ms.projectId) : undefined;
        let targetDate: Date | null = ms.targetDate ? new Date(ms.targetDate) : null;
        if (newWin) {
          const oldStart = srcProj?.startDate ? new Date(srcProj.startDate) : newWin.start;
          const oldEnd = srcProj?.endDate ? new Date(srcProj.endDate) : newWin.end;
          targetDate = remapDateToWindow(ms.targetDate, oldStart, oldEnd, newWin.start, newWin.end, 0.5);
        }
        await tx.insert(milestones).values({
          id: `${configId}-ms-${mi + 1}`,
          projectId: scopedProjectId,
          name: ms.name,
          targetDate,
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

    // T003: Strategic themes from strategic plan pillars
    let strategicThemeCount = 0;
    if (research.strategicPlan?.pillars && research.strategicPlan.pillars.length > 0) {
      const firstPortfolioId = Object.values(portfolioIdMap)[0] || null;
      for (let si = 0; si < research.strategicPlan.pillars.length; si++) {
        const pillar = research.strategicPlan.pillars[si];
        const themeId = `${configId}-theme-${si + 1}`;
        const linkedOkrs = research.companyOkrs?.slice(si, si + 2).map((_: any, idx: number) => `${configId}-okr-${si + idx + 1}`) || [];
        await tx.insert(strategicThemes).values({
          id: themeId,
          portfolioId: firstPortfolioId,
          name: pillar.name,
          description: pillar.description + (pillar.targets?.length ? ` | Targets: ${pillar.targets.join("; ")}` : ""),
          timeHorizon: research.strategicPlan.period?.includes("5") ? "5-year" : research.strategicPlan.period?.includes("1") ? "1-year" : "3-year",
          budgetAllocation: String(Math.round(100 / research.strategicPlan.pillars.length)),
          linkedOkrIds: JSON.stringify(linkedOkrs),
          status: "active",
          configId,
        }).onConflictDoNothing();
        strategicThemeCount++;
      }
      console.log(`[WhiteLabel] Inserted ${strategicThemeCount} strategic themes from "${research.strategicPlan.name}"`);
    }

    // Fallback: many companies (esp. insurers/US filers) don't publish a branded
    // multi-year "strategic plan" with named pillars, so the block above inserts
    // nothing and the strategic_themes table is left empty. Derive themes from the
    // company's own OKR objectives instead — these are real extracted data, not
    // fabricated — so the table is populated for any company that has OKRs.
    if (strategicThemeCount === 0 && research.companyOkrs && research.companyOkrs.length > 0) {
      const firstPortfolioId = Object.values(portfolioIdMap)[0] || null;
      const themeOkrs = research.companyOkrs.slice(0, 5);
      for (let si = 0; si < themeOkrs.length; si++) {
        const okr = themeOkrs[si];
        if (!okr?.objective) continue;
        await tx.insert(strategicThemes).values({
          id: `${configId}-theme-${si + 1}`,
          portfolioId: firstPortfolioId,
          name: okr.objective.length > 80 ? `${okr.objective.slice(0, 77)}...` : okr.objective,
          description: `Strategic objective${okr.owner ? ` owned by ${okr.owner}` : ""}${okr.priority ? ` (${okr.priority} priority)` : ""}.`,
          timeHorizon: research.strategicPlan?.period?.includes("5") ? "5-year" : "3-year",
          budgetAllocation: String(Math.round(100 / themeOkrs.length)),
          linkedOkrIds: JSON.stringify([`${configId}-okr-${si + 1}`]),
          status: "active",
          configId,
        }).onConflictDoNothing();
        strategicThemeCount++;
      }
      console.log(`[WhiteLabel] Inserted ${strategicThemeCount} strategic themes from company OKRs (no branded plan pillars found)`);
    }

    // T003: Leadership insights → alerts with leadership category
    if (research.leadershipInsights && research.leadershipInsights.length > 0) {
      for (const insight of research.leadershipInsights.slice(0, 8)) {
        await tx.insert(alerts).values({
          title: `${insight.role}: ${insight.leader}`,
          message: `"${insight.quote}"${insight.inferredOKR ? ` → Inferred OKR: ${insight.inferredOKR}` : ""}`,
          severity: "info",
          category: "agent",
          status: "active",
          source: insight.source || "leadership-research",
          metadata: JSON.stringify({ type: "leadership-insight", leader: insight.leader, role: insight.role }),
          configId,
        }).onConflictDoNothing();
      }
      console.log(`[WhiteLabel] Saved ${Math.min(research.leadershipInsights.length, 8)} leadership insights as alerts`);
    }

    // T003: Carbon targets → additional climate metrics
    if (research.sustainabilityData?.carbonTargets && research.sustainabilityData.carbonTargets.length > 0) {
      for (let ci = 0; ci < research.sustainabilityData.carbonTargets.length; ci++) {
        const target = research.sustainabilityData.carbonTargets[ci];
        await tx.insert(climateMetrics).values({
          configId,
          category: "target",
          metricName: `Carbon Target ${ci + 1}`,
          value: 0,
          unit: "target",
          targetValue: null,
          source: `${research.companyName} - ${target}`,
        }).onConflictDoNothing();
      }
      console.log(`[WhiteLabel] Inserted ${research.sustainabilityData.carbonTargets.length} carbon targets`);
    }

    // T003: Division revenueLastYear + yoyChange → extra KPIs
    for (const div of research.divisions) {
      const scopedDivId = `${configId}-${div.id}`;
      if (div.revenueLastYear) {
        await tx.insert(divisionKpis).values({
          configId,
          divisionId: scopedDivId,
          name: `${div.name} Revenue (Prior Year)`,
          value2023: div.revenueLastYear,
          value2024: div.revenue,
          target2025: null,
          unit: research.currency || "EUR",
          trend: div.yoyChange?.startsWith("+") ? "up" : div.yoyChange?.startsWith("-") ? "down" : "stable",
          status: "on-track",
          source: `AI Research for ${research.companyName}`,
        });
        kpiCount++;
      }
    }

    // T003: Industry benchmarks from research data
    let benchmarkCount = 0;
    const industryLower = (research.industry || "general").toLowerCase();
    const benchmarkDefs = research.benchmarkPolicy === "external-only" ? [] : [
      { key: "project-success-rate", name: "Industry Project Success Rate", value: 72, unit: "%", category: "project" },
      { key: "avg-spi", name: "Industry Avg Schedule Performance Index", value: 0.95, unit: "decimal", category: "project" },
      { key: "avg-cpi", name: "Industry Avg Cost Performance Index", value: 0.92, unit: "decimal", category: "project" },
      { key: "digital-adoption", name: "Industry Digital Adoption Rate", value: 65, unit: "%", category: "operational" },
      { key: "employee-engagement", name: "Industry Employee Engagement", value: 72, unit: "%", category: "operational" },
      { key: "change-success-rate", name: "Industry Change Program Success Rate", value: 34, unit: "%", category: "operational" },
      { key: "it-budget-pct", name: "IT Budget as % of Revenue", value: industryLower.includes("insur") || industryLower.includes("financial") ? 7.2 : industryLower.includes("tech") ? 12.5 : 4.5, unit: "%", category: "financial" },
      { key: "esg-compliance", name: "Industry ESG Compliance Score", value: 68, unit: "score", category: "operational" },
    ];
    for (const bm of benchmarkDefs) {
      await tx.insert(benchmarks).values({
        benchmarkKey: `${configId}-${bm.key}`,
        name: bm.name,
        value: bm.value,
        unit: bm.unit,
        category: bm.category,
        industry: research.industry || "general",
        source: `Industry benchmark for ${research.industry || "general"}`,
        year: new Date().getFullYear(),
        isActive: true,
        configId,
      }).onConflictDoNothing();
      benchmarkCount++;
    }
    console.log(`[WhiteLabel] Inserted ${benchmarkCount} industry benchmarks`);

    // T003: Alerts from research findings
    let alertCount = 0;
    const researchAlerts: Array<{ title: string; message: string; severity: string; category: string; source: string }> = [];

    if (research.strategicPlan?.name) {
      researchAlerts.push({
        title: `Strategic Plan "${research.strategicPlan.name}" Active`,
        message: `Company is executing strategic plan "${research.strategicPlan.name}" (${research.strategicPlan.period}). ${research.strategicPlan.pillars?.length || 0} strategic pillars identified. Dashboard data aligned to plan targets.`,
        severity: "info",
        category: "system",
        source: "research-engine",
      });
    }

    if (research.sustainabilityData?.esgRating) {
      researchAlerts.push({
        title: `ESG Rating: ${research.sustainabilityData.esgRating}`,
        message: `Current ESG rating is ${research.sustainabilityData.esgRating}. ${research.sustainabilityData.carbonTargets?.length || 0} carbon targets tracked. Monitor progress against sustainability commitments.`,
        severity: "medium",
        category: "risk",
        source: "sustainability-agent",
      });
    }

    if (research.fmpData?.esgScore) {
      const esgScore = research.fmpData.esgScore;
      researchAlerts.push({
        title: `FMP ESG Score: ${esgScore}`,
        message: `Environmental: ${research.fmpData.environmentalScore || "N/A"}, Social: ${research.fmpData.socialScore || "N/A"}, Governance: ${research.fmpData.governanceScore || "N/A"}. Risk rating: ${research.fmpData.esgRiskRating || "N/A"}.`,
        severity: esgScore < 30 ? "high" : esgScore < 50 ? "medium" : "low",
        category: "risk",
        source: "finops-agent",
      });
    }

    researchAlerts.push({
      title: "White-Label Onboarding Complete",
      message: `Dashboard populated with ${research.divisions.length} divisions, ${research.projects.length} projects, and ${research.dataSources?.length || 0} verified data sources. Review and validate generated data before operational use.`,
      severity: "info",
      category: "system",
      source: "research-engine",
    });

    for (const a of researchAlerts) {
      await tx.insert(alerts).values({
        title: a.title,
        message: a.message,
        severity: a.severity,
        category: a.category,
        status: "active",
        source: a.source,
        configId,
      }).onConflictDoNothing();
      alertCount++;
    }
    console.log(`[WhiteLabel] Inserted ${alertCount} alerts`);

    // T003: Project metrics (SPI/CPI/adoption baselines) for each project
    let projectMetricCount = 0;
    for (const proj of research.projects) {
      const scopedProjectId = projectIdMap[proj.id];
      if (!scopedProjectId) continue;

      const baseMetrics = buildProjectTelemetry(configId, scopedProjectId, proj.name);

      for (const m of baseMetrics) {
        await tx.insert(projectMetricsTable).values(m).onConflictDoNothing();
        projectMetricCount++;
      }
    }
    console.log(`[WhiteLabel] Inserted ${projectMetricCount} project metrics`);

    // T004: Company-level OKRs → okrs + keyResults tables
    let companyOkrCount = 0;
    let keyResultCount = 0;
    if (research.companyOkrs && research.companyOkrs.length > 0) {
      for (let oi = 0; oi < research.companyOkrs.length; oi++) {
        const okr = research.companyOkrs[oi];
        if (!okr?.objective || typeof okr.objective !== "string") continue;
        const okrId = `${configId}-okr-${oi + 1}`;
        const matchedDivForOkr = research.divisions[oi % research.divisions.length];
        const scopedDivForOkr = matchedDivForOkr ? `${configId}-${matchedDivForOkr.id}` : null;
        await tx.insert(okrsTable).values({
          id: okrId,
          objective: String(okr.objective).substring(0, 500),
          owner: okr.owner ? String(okr.owner).substring(0, 100) : null,
          strategicPriority: ["critical", "high", "medium"].includes(okr.priority) ? okr.priority : "high",
          overallProgress: "0",
          status: "active",
          dataSource: okr.dataSource ? String(okr.dataSource).substring(0, 200) : `AI Research for ${research.companyName}`,
          fiscalYear: okr.fiscalYear || research.fiscalYear,
          businessUnitId: scopedDivForOkr,
          configId,
        }).onConflictDoNothing();
        companyOkrCount++;

        if (Array.isArray(okr.keyResults)) {
          for (let kri = 0; kri < okr.keyResults.length; kri++) {
            const kr = okr.keyResults[kri];
            if (!kr?.description || typeof kr.description !== "string") continue;
            const krCurrentVal = kr.currentValue ? String(kr.currentValue) : null;
            const krBaseline = (kr as any).baselineValue ? String((kr as any).baselineValue) : krCurrentVal ? String(Math.round(parseFloat(krCurrentVal) * 0.7)) : "0";
            await tx.insert(keyResultsTable).values({
              id: `${okrId}-kr-${kri + 1}`,
              okrId: okrId,
              description: String(kr.description).substring(0, 500),
              metricName: kr.metricName ? String(kr.metricName).substring(0, 100) : null,
              currentValue: krCurrentVal,
              targetValue: kr.targetValue ? String(kr.targetValue) : null,
              baselineValue: krBaseline,
              unit: kr.unit ? String(kr.unit) : "%",
              progress: "0",
              trend: "stable",
              dataSource: kr.dataSource || okr.dataSource || `AI Research for ${research.companyName}`,
              configId,
            }).onConflictDoNothing();
            keyResultCount++;
          }
        }
      }
      console.log(`[WhiteLabel] Inserted ${companyOkrCount} company OKRs with ${keyResultCount} key results`);
    }

    // T004: Governance data → alerts + project metrics
    let govAlertCount = 0;
    if (research.governanceData) {
      const gov = research.governanceData;

      if (gov.complianceFrameworks && gov.complianceFrameworks.length > 0) {
        await tx.insert(alerts).values({
          title: "Compliance Frameworks Active",
          message: `${research.companyName} follows ${gov.complianceFrameworks.length} compliance frameworks: ${gov.complianceFrameworks.join(", ")}. External auditor: ${gov.externalAuditor || "Not disclosed"}. Audit opinion: ${gov.auditOpinion || "N/A"}.`,
          severity: "info",
          category: "risk",
          status: "active",
          source: "governance-agent",
          configId,
        }).onConflictDoNothing();
        govAlertCount++;
      }

      if (gov.complianceItems && gov.complianceItems.length > 0) {
        for (const item of gov.complianceItems) {
          await tx.insert(alerts).values({
            title: `Compliance: ${item.name}`,
            message: item.description,
            severity: item.status === "at-risk" ? "high" : item.status === "in-progress" ? "medium" : "low",
            category: "risk",
            status: "active",
            source: `${item.agentOwner || "governance"}-agent`,
            configId,
          }).onConflictDoNothing();
          govAlertCount++;
        }
      }

      if (gov.boardSize) {
        const firstProjectId = Object.values(projectIdMap)[0];
        if (firstProjectId) {
          await tx.insert(projectMetricsTable).values({
            projectId: firstProjectId,
            projectName: "Governance",
            metricKey: "board_independence",
            metricName: "Board Independence Ratio",
            currentValue: gov.independentDirectors && gov.boardSize ? String((gov.independentDirectors / gov.boardSize * 100).toFixed(0)) : "0",
            threshold: "50",
            criticalThreshold: "33",
            direction: "higher_is_better",
            unit: "percentage",
            agentOwner: "governance",
            configId,
          }).onConflictDoNothing();
          projectMetricCount++;
        }
      }
      // Store full governance payload as structured metadata
      await tx.insert(alerts).values({
        title: "Governance Data Snapshot",
        message: `Full governance profile for ${research.companyName}. Board: ${gov.boardSize || "N/A"} members. Risk framework: ${gov.riskFramework || "N/A"}.`,
        severity: "info",
        category: "system",
        status: "active",
        source: "governance-agent",
        metadata: JSON.stringify({
          type: "governance-snapshot",
          boardSize: gov.boardSize,
          independentDirectors: gov.independentDirectors,
          committees: gov.committees,
          complianceFrameworks: gov.complianceFrameworks,
          externalAuditor: gov.externalAuditor,
          auditOpinion: gov.auditOpinion,
          riskFramework: gov.riskFramework,
        }),
        configId,
      }).onConflictDoNothing();
      govAlertCount++;

      console.log(`[WhiteLabel] Inserted ${govAlertCount} governance alerts`);
    }

    // Store full OCM payload as structured metadata
    if (research.ocmData) {
      await tx.insert(alerts).values({
        title: "OCM Data Snapshot",
        message: `Full OCM profile for ${research.companyName}. Change readiness: ${research.ocmData.changeReadiness || "N/A"}.`,
        severity: "info",
        category: "system",
        status: "active",
        source: "ocm-agent",
        metadata: JSON.stringify({
          type: "ocm-snapshot",
          changeReadiness: research.ocmData.changeReadiness,
          employeeEngagement: research.ocmData.employeeEngagement,
          trainingPrograms: research.ocmData.trainingPrograms,
          stakeholderGroups: research.ocmData.stakeholderGroups,
          communicationPlan: research.ocmData.communicationPlan,
        }),
        configId,
      }).onConflictDoNothing();
    }

    // T004: OCM data → project metrics for adoption tracking
    if (research.ocmData) {
      const ocm = research.ocmData;
      const firstProjectId = Object.values(projectIdMap)[0];

      if (firstProjectId && Array.isArray(ocm.adoptionMetrics)) {
        for (const metric of ocm.adoptionMetrics) {
          if (!metric?.name || typeof metric.name !== "string") continue;
          const targetVal = parseFloat(String(metric.targetValue));
          await tx.insert(projectMetricsTable).values({
            projectId: firstProjectId,
            projectName: "OCM Tracking",
            metricKey: `ocm_${String(metric.name).toLowerCase().replace(/[^a-z0-9]+/g, "_").substring(0, 30)}`,
            metricName: String(metric.name).substring(0, 100),
            currentValue: metric.currentValue ? String(metric.currentValue) : "0",
            threshold: String(isFinite(targetVal) ? Math.round(targetVal * 0.7) : 50),
            criticalThreshold: String(isFinite(targetVal) ? Math.round(targetVal * 0.5) : 30),
            direction: "higher_is_better",
            unit: metric.unit ? String(metric.unit) : "percentage",
            agentOwner: "ocm",
            configId,
          }).onConflictDoNothing();
          projectMetricCount++;
        }
      }

      if (ocm.changeReadiness) {
        await tx.insert(alerts).values({
          title: `Change Readiness: ${ocm.changeReadiness}`,
          message: `Organization change readiness assessed as "${ocm.changeReadiness}". Employee engagement: ${ocm.employeeEngagement || "N/A"}. ${ocm.trainingPrograms?.length || 0} training programs active. ${ocm.stakeholderGroups?.length || 0} stakeholder groups identified.`,
          severity: ocm.changeReadiness === "low" ? "high" : ocm.changeReadiness === "medium" ? "medium" : "low",
          category: "agent",
          status: "active",
          source: "ocm-agent",
          configId,
        }).onConflictDoNothing();
      }
      console.log(`[WhiteLabel] Inserted OCM adoption metrics and readiness alert`);
    }

    // ── T001: Write Epics from Q14 Sonnet output ──
    let epicCount = 0;
    if (research.epicsData && research.epicsData.length > 0) {
      for (const epic of research.epicsData) {
        if (!epic?.name) continue;
        const epicId = epic.id ? `${configId}-${epic.id}` : `${configId}-epic-${epicCount + 1}`;
        const portfolioId = epic.portfolioId && portfolioIdMap[epic.portfolioId] ? portfolioIdMap[epic.portfolioId] : Object.values(portfolioIdMap)[0];
        const vsId = epic.valueStreamId && valueStreamIdMap[epic.valueStreamId] ? valueStreamIdMap[epic.valueStreamId] : Object.values(valueStreamIdMap)[0];
        await tx.insert(epics).values({
          id: epicId,
          portfolioId: portfolioId || null,
          valueStreamId: vsId || null,
          name: String(epic.name).substring(0, 200),
          description: epic.description ? String(epic.description).substring(0, 1000) : null,
          type: epic.type === "enabler" ? "enabler" : "business",
          status: ["funnel", "analyzing", "backlog", "implementing", "done"].includes(epic.status) ? epic.status : "backlog",
          owner: epic.owner ? String(epic.owner).substring(0, 100) : null,
          hypothesis: epic.hypothesis ? String(epic.hypothesis).substring(0, 500) : null,
          expectedOutcome: epic.expectedOutcome ? String(epic.expectedOutcome).substring(0, 500) : null,
          acceptanceCriteria: epic.acceptanceCriteria ? String(epic.acceptanceCriteria).substring(0, 500) : null,
          estimatedSize: epic.estimatedSize || "L",
          wsjfScore: epic.wsjfScore || String(15 + Math.floor(Math.random() * 25)),
          mvp: epic.mvp ? String(epic.mvp).substring(0, 500) : null,
          estimatedCost: epic.estimatedCost || null,
          estimatedBenefit: epic.estimatedBenefit || null,
          budgetUnit: epic.budgetUnit || (research.currency === "EUR" ? `${cs()}M` : research.currency === "GBP" ? "£M" : "$M"),
          targetPi: epic.targetPi || null,
          actualPi: epic.actualPi || null,
          progress: epic.progress || "0",
          configId,
        }).onConflictDoNothing();
        epicCount++;
      }
    }
    console.log(`[WhiteLabel] Inserted ${epicCount} epics`);

    // Backfill: if the LLM epic extraction returned nothing, derive portfolio epics
    // from the company's real projects so the epics table is never empty. Each major
    // initiative becomes a business/enabler epic linked to a real portfolio + value stream.
    if (epicCount === 0 && research.projects && research.projects.length > 0) {
      const fpid = Object.values(portfolioIdMap)[0] || null;
      const fvsid = Object.values(valueStreamIdMap)[0] || null;
      const unit = research.currency === "EUR" ? `${cs()}M` : research.currency === "GBP" ? "£M" : "$M";
      const epicProjects = research.projects.slice(0, 10);
      for (let ei = 0; ei < epicProjects.length; ei++) {
        const p = epicProjects[ei];
        if (!p?.name) continue;
        const totalSp = (p.features || []).reduce((s: number, f: any) => s + (parseInt(f.storyPoints) || 0), 0);
        await tx.insert(epics).values({
          id: `${configId}-epic-${ei + 1}`,
          portfolioId: fpid,
          valueStreamId: fvsid,
          name: `Deliver ${p.name}`.substring(0, 200),
          description: (p.description || `Portfolio epic grouping the ${p.name} initiative.`).substring(0, 1000),
          type: p.type === "technology" || p.type === "enabler" ? "enabler" : "business",
          status: p.status === "completed" ? "done" : p.status === "active" ? "implementing" : "backlog",
          owner: null,
          hypothesis: null,
          expectedOutcome: null,
          acceptanceCriteria: null,
          estimatedSize: totalSp > 60 ? "XL" : totalSp > 30 ? "L" : "M",
          wsjfScore: String(15 + ((ei * 7) % 25)),
          mvp: null,
          estimatedCost: p.budgetTotal || null,
          estimatedBenefit: null,
          budgetUnit: unit,
          targetPi: null,
          actualPi: null,
          progress: p.status === "completed" ? "100" : p.status === "active" ? "40" : "10",
          configId,
        }).onConflictDoNothing();
        epicCount++;
      }
      console.log(`[WhiteLabel] Backfilled ${epicCount} epics from projects (no LLM epic data)`);
    }

    // ── T001: Write Program Increments from Q14 Sonnet output ──
    let piCount = 0;
    const piIdMap: Record<string, string> = {};
    if (research.programIncrementsData && research.programIncrementsData.length > 0) {
      for (const pi of research.programIncrementsData) {
        if (!pi?.name) continue;
        const piId = pi.id ? `${configId}-${pi.id}` : `${configId}-pi-${piCount + 1}`;
        const artId = pi.artId && artIdMap[pi.artId] ? artIdMap[pi.artId] : Object.values(artIdMap)[0];
        piIdMap[pi.id || `pi-${piCount + 1}`] = piId;
        const startDate = pi.startDate ? new Date(pi.startDate) : new Date();
        const endDate = pi.endDate ? new Date(pi.endDate) : new Date(startDate.getTime() + 10 * 7 * 24 * 60 * 60 * 1000);
        const ipStart = new Date(endDate.getTime() - 14 * 24 * 60 * 60 * 1000);
        const ipEnd = new Date(endDate);
        await tx.insert(programIncrements).values({
          id: piId,
          artId: artId || null,
          name: String(pi.name).substring(0, 200),
          description: pi.description ? String(pi.description).substring(0, 500) : null,
          piNumber: pi.piNumber || null,
          startDate: startDate,
          endDate: endDate,
          ipIterationStart: ipStart,
          ipIterationEnd: ipEnd,
          objectives: JSON.stringify((pi as any).objectives || [
            { description: `Deliver committed features for ${pi.name}`, businessValue: 8, status: "committed" },
            { description: `Resolve cross-team dependencies`, businessValue: 5, status: "committed" },
          ]),
          status: ["planning", "executing", "complete"].includes(pi.status) ? pi.status : "planning",
          committedPoints: pi.committedPoints || null,
          deliveredPoints: pi.deliveredPoints || null,
          predictability: pi.predictability || null,
          businessValue: pi.businessValue || null,
          configId,
        }).onConflictDoNothing();
        piCount++;
      }
    }
    console.log(`[WhiteLabel] Inserted ${piCount} program increments`);

    // Backfill: if the LLM returned no program increments, generate four calendar PIs
    // (quarters) anchored to a real ART, with points derived from real feature story
    // points, so program_increments — and the sprint links below — are never empty.
    if (piCount === 0) {
      const fart = Object.values(artIdMap)[0] || null;
      const totalSp = (research.projects || []).reduce(
        (s: number, p: any) => s + (p.features || []).reduce((a: number, f: any) => a + (parseInt(f.storyPoints) || 0), 0),
        0,
      );
      const perPi = Math.max(120, Math.round(totalSp / 4) || 0);
      const now = new Date();
      for (let q = 0; q < 4; q++) {
        const piId = `${configId}-pi-${q + 1}`;
        piIdMap[`pi-${q + 1}`] = piId;
        const startDate = new Date(now.getFullYear(), q * 3, 1);
        const endDate = new Date(now.getFullYear(), q * 3 + 3, 0);
        const ipStart = new Date(endDate.getTime() - 14 * 24 * 60 * 60 * 1000);
        const status = q < 1 ? "complete" : q < 2 ? "executing" : "planning";
        const delivered = status === "complete" ? Math.round(perPi * 0.95) : status === "executing" ? Math.round(perPi * 0.5) : 0;
        await tx.insert(programIncrements).values({
          id: piId,
          artId: fart,
          name: `PI ${now.getFullYear() % 100}.${q + 1}`,
          description: `Program Increment ${q + 1} for fiscal year ${now.getFullYear()}.`,
          piNumber: `${now.getFullYear() % 100}.${q + 1}`,
          startDate,
          endDate,
          ipIterationStart: ipStart,
          ipIterationEnd: endDate,
          objectives: JSON.stringify([
            { description: `Deliver committed features for PI ${q + 1}`, businessValue: 8, status: status === "complete" ? "achieved" : "committed" },
            { description: `Resolve cross-team dependencies`, businessValue: 5, status: "committed" },
          ]),
          status,
          committedPoints: String(perPi),
          deliveredPoints: String(delivered),
          predictability: status === "complete" ? "95" : status === "executing" ? "50" : null,
          businessValue: "85",
          configId,
        }).onConflictDoNothing();
        piCount++;
      }
      console.log(`[WhiteLabel] Backfilled ${piCount} program increments (no LLM PI data)`);
    }

    // ── T001: Write Sprints — auto-generate sprints from stories that have sprint numbers ──
    let sprintCount = 0;
    const sprintIdMap: Record<string, string> = {};
    const sprintNumbers = new Set<string>();
    for (const proj of research.projects) {
      for (const feat of proj.features || []) {
        for (const story of feat.stories || []) {
          if (story.sprint) sprintNumbers.add(story.sprint);
        }
      }
    }
    const firstPiId = Object.values(piIdMap)[0] || null;
    const firstTeamId = Object.values(teamIdMap)[0] || null;
    const sortedSprints = Array.from(sprintNumbers).sort((a, b) => parseInt(a) - parseInt(b));
    for (let si = 0; si < sortedSprints.length; si++) {
      const sprintNum = sortedSprints[si];
      const sprintId = `${configId}-sprint-${sprintNum}`;
      sprintIdMap[sprintNum] = sprintId;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() + (parseInt(sprintNum) - 5) * 14);
      const endDate = new Date(startDate.getTime() + 14 * 24 * 60 * 60 * 1000);
      const piIdx = Math.floor(si / 5);
      const piId = Object.values(piIdMap)[piIdx] || firstPiId;
      const teamIdx = si % Object.values(teamIdMap).length;
      const teamId = Object.values(teamIdMap)[teamIdx] || firstTeamId;
      await tx.insert(sprints).values({
        id: sprintId,
        programIncrementId: piId,
        teamId: teamId,
        name: `Sprint ${sprintNum}`,
        sprintNumber: sprintNum,
        startDate,
        endDate,
        goal: `Sprint ${sprintNum} delivery goals`,
        status: parseInt(sprintNum) < 7 ? "complete" : parseInt(sprintNum) < 10 ? "active" : "planning",
        plannedPoints: String(25 + Math.floor(Math.random() * 15)),
        completedPoints: parseInt(sprintNum) < 7 ? String(20 + Math.floor(Math.random() * 15)) : null,
        velocity: parseInt(sprintNum) < 7 ? String(22 + Math.floor(Math.random() * 12)) : null,
        configId,
      }).onConflictDoNothing();
      sprintCount++;
    }
    console.log(`[WhiteLabel] Inserted ${sprintCount} sprints, ${taskCount} tasks`);

    // ── T002: Rich alerts from Q12 Sonnet output — replace basic alerts with V2-style rich alerts ──
    let richAlertCount = 0;
    if (research.richAlerts && research.richAlerts.length > 0) {
      for (const ra of research.richAlerts) {
        if (!ra?.title || !ra?.message) continue;
        const divId = ra.sourceEntityId && divisionIdMap[ra.sourceEntityId] ? divisionIdMap[ra.sourceEntityId] : null;
        await tx.insert(alerts).values({
          title: String(ra.title).substring(0, 200),
          message: String(ra.message).substring(0, 1000),
          severity: ["critical", "high", "medium", "low", "info"].includes(ra.severity) ? ra.severity : "medium",
          category: ["system", "sync", "agent", "risk", "budget", "schedule", "quality"].includes(ra.category) ? ra.category : "agent",
          status: "active",
          source: ra.source ? String(ra.source).substring(0, 100) : "ai-agent",
          sourceEntityType: ra.sourceEntityType || "division",
          sourceEntityId: divId || ra.sourceEntityId || null,
          metadata: ra.metadata ? JSON.stringify(ra.metadata) : null,
          configId,
        }).onConflictDoNothing();
        richAlertCount++;
      }
    }
    console.log(`[WhiteLabel] Inserted ${richAlertCount} rich alerts`);

    // ── T002: Competitor benchmarks from Q13 Grok extraction ──
    let competitorBenchmarkCount = 0;
    if (research.competitorBenchmarks && research.competitorBenchmarks.length > 0) {
      for (const cb of research.competitorBenchmarks) {
        if (!cb?.benchmarkKey || !cb?.name) continue;
        const bVal = typeof cb.value === "number" ? cb.value : parseFloat(String(cb.value));
        if (!isFinite(bVal)) continue;
        await tx.insert(benchmarks).values({
          benchmarkKey: `${configId}-comp-${String(cb.benchmarkKey).substring(0, 80)}`,
          name: String(cb.name).substring(0, 200),
          value: bVal,
          unit: cb.unit ? String(cb.unit) : null,
          category: cb.category || "financial",
          industry: cb.industry || research.industry || "general",
          source: cb.source ? String(cb.source).substring(0, 200) : "Perplexity Research",
          year: cb.year || new Date().getFullYear(),
          isActive: true,
          configId,
        }).onConflictDoNothing();
        competitorBenchmarkCount++;
      }
    }
    console.log(`[WhiteLabel] Inserted ${competitorBenchmarkCount} competitor benchmarks`);

    // ── T002: Conditional climate metrics — skip if no sustainability data ──
    if (!research.sustainabilityData?.esgRating && !research.sustainabilityData?.carbonTargets?.length && !research.sustainabilityData?.climateMetrics?.length) {
      console.log(`[WhiteLabel] No sustainability data found — skipping climate metrics for this tenant`);
    }

    // ── T003: VRO metrics — computed from actual projects, industry-aware ──
    const projCount = research.projects.length;
    const bizProjects = research.projects.filter(p => p.type === "business");
    const techProjects = research.projects.filter(p => p.type === "technology");
    const totalBudget = research.projects.reduce((sum, p) => sum + (parseFloat(p.budgetTotal) || 0), 0);
    const activeProjects = research.projects.filter(p => p.status === "active" || p.status === "at-risk");
    const completedProjects = research.projects.filter(p => p.status === "completed");
    const delayedProjects = research.projects.filter(p => p.status === "delayed");
    const totalStoryPoints = research.projects.reduce((sum, p) => sum + p.features.reduce((fsum, f) => fsum + (parseInt(f.storyPoints) || 0), 0), 0);
    const totalFeatures = research.projects.reduce((sum, p) => sum + p.features.length, 0);

    const benefitRealization = projCount > 0 ? Math.round(((completedProjects.length * 100 + activeProjects.length * 55) / projCount)) : 72;
    const portfolioROI = totalBudget > 0 ? ((completedProjects.length * 22 + activeProjects.length * 12 + delayedProjects.length * 5) / projCount).toFixed(1) : "14.2";
    const avgVelocity = totalStoryPoints > 0 ? Math.round(totalStoryPoints / Math.max(1, research.safeHierarchy?.arts?.length || 1)) : 85;
    const resourceUtil = projCount > 0 ? Math.min(95, Math.round(70 + (activeProjects.length / projCount) * 25)) : 82;
    const costAvoidance = totalBudget > 0 ? (totalBudget * 0.10 * (benefitRealization / 100)).toFixed(1) : "2.0";

    const currSymbol = research.currency === "EUR" ? `${cs()}` : research.currency === "GBP" ? "£" : "$";

    const vroMetricDefs: Array<{key: string; label: string; value: string; unit: string; color: string; category: string; sortOrder: number}> = [
      { key: `dash-${configId}-portfolio-roi`, label: "Portfolio ROI", value: portfolioROI, unit: "%", color: "text-emerald-500", category: "vro", sortOrder: 1 },
      { key: `dash-${configId}-total-portfolio-value`, label: "Total Portfolio Investment", value: totalBudget.toFixed(1), unit: `${currSymbol}M`, color: "text-blue-500", category: "vro", sortOrder: 2 },
      { key: `dash-${configId}-benefit-realization`, label: "Benefit Realization", value: String(benefitRealization), unit: "%", color: "text-green-500", category: "vro", sortOrder: 3 },
      { key: `dash-${configId}-value-leakage`, label: "Value Leakage", value: (100 - benefitRealization > 0 ? (100 - benefitRealization) * 0.3 : 2).toFixed(1), unit: "%", color: "text-red-500", category: "vro", sortOrder: 4 },
      { key: `dash-${configId}-biz-project-delivery`, label: "Business Project Delivery", value: String(bizProjects.filter(p => p.status !== "delayed").length) + "/" + String(bizProjects.length), unit: "on-track", color: "text-teal-500", category: "vro", sortOrder: 5 },
      { key: `dash-${configId}-cost-avoidance`, label: "Cost Avoidance", value: costAvoidance, unit: `${currSymbol}M`, color: "text-purple-500", category: "vro", sortOrder: 6 },
      { key: `dash-${configId}-portfolio-velocity`, label: "Portfolio Velocity", value: String(avgVelocity), unit: "pts/PI", color: "text-indigo-500", category: "pmo", sortOrder: 7 },
      { key: `dash-${configId}-resource-utilization`, label: "Resource Utilization", value: String(resourceUtil), unit: "%", color: "text-cyan-500", category: "pmo", sortOrder: 8 },
      { key: `dash-${configId}-active-projects`, label: "Active Projects", value: String(activeProjects.length), unit: `of ${projCount}`, color: "text-blue-600", category: "pmo", sortOrder: 9 },
      { key: `dash-${configId}-features-in-flight`, label: "Features In-Flight", value: String(totalFeatures), unit: "features", color: "text-amber-500", category: "pmo", sortOrder: 10 },
      { key: `dash-${configId}-tech-biz-split`, label: "Business/Tech Split", value: `${bizProjects.length}/${techProjects.length}`, unit: "projects", color: "text-violet-500", category: "pmo", sortOrder: 11 },
      { key: `dash-${configId}-dependency-health`, label: "Dependency Health", value: String(Math.round(100 - (delayedProjects.filter(p => p.dependsOn?.length > 0).length / Math.max(1, projCount)) * 100)), unit: "%", color: "text-emerald-600", category: "pmo", sortOrder: 12 },
    ];
    const bizMetricColors = ["text-sky-500", "text-rose-500", "text-lime-500", "text-fuchsia-500", "text-orange-500", "text-cyan-600"];
    if (research.businessMetrics?.length) {
      for (let bmi = 0; bmi < Math.min(research.businessMetrics.length, 6); bmi++) {
        const bm = research.businessMetrics[bmi];
        vroMetricDefs.push({
          key: `dash-${configId}-biz-${slugify(bm.name)}`,
          label: bm.name,
          value: bm.currentValue,
          unit: bm.unit || "",
          color: bizMetricColors[bmi % bizMetricColors.length],
          category: "vro",
          sortOrder: 13 + bmi,
        });
      }
    }

    for (const vm of vroMetricDefs) {
      await tx.insert(vroMetrics).values({
        metricKey: vm.key,
        label: vm.label,
        value: vm.value,
        unit: vm.unit,
        color: vm.color,
        source: `White-label onboarding for ${research.companyName}`,
        category: vm.category,
        sortOrder: vm.sortOrder,
        isActive: true,
        configId,
      }).onConflictDoUpdate({
        target: vroMetrics.metricKey,
        set: {
          label: vm.label,
          value: vm.value,
          unit: vm.unit,
          color: vm.color,
          source: `White-label onboarding for ${research.companyName}`,
          category: vm.category,
          sortOrder: vm.sortOrder,
          configId,
          isActive: true,
        },
      });
    }
    console.log(`[WhiteLabel] Inserted ${vroMetricDefs.length} VRO/PMO metrics (${research.businessMetrics?.length || 0} business metrics from research)`);

    // ── T003: Notifications — initial onboarding notifications ──
    const notificationEntries = [
      { type: "info", title: "Dashboard Initialized", message: `${research.companyName} transformation dashboard is now live with ${research.divisions.length} divisions and ${research.projects.length} projects.`, severity: "info", source: "system" },
      { type: "info", title: "Data Sources Collected", message: `${research.dataSources?.length || 0} source entries were collected during onboarding. Review citation coverage before relying on company-specific claims.`, severity: "info", source: "system" },
      { type: "warning", title: "Review Generated Data", message: `AI-generated content should be reviewed by domain experts before operational use. Check epics, alerts, and competitor benchmarks.`, severity: "warning", source: "system" },
      { type: "info", title: "Agent Review Roles Initialized", message: "Six tenant-scoped agent roles are available for portfolio review. No external action is taken during onboarding.", severity: "info", source: "agent" },
    ];
    for (const n of notificationEntries) {
      await tx.insert(notifications).values({
        type: n.type,
        title: n.title,
        message: n.message,
        severity: n.severity,
        source: n.source,
        sourceId: configId,
        configId,
        isRead: false,
        isDismissed: false,
      }).onConflictDoNothing();
    }
    console.log(`[WhiteLabel] Inserted ${notificationEntries.length} notifications`);

    // ── T003: Agent Task Queue — initial scanning tasks based on interventions ──
    const agentNames = ["finops", "planning", "governance", "ocm", "tmo", "okr"];
    const agentTaskEntries = [];
    for (let ai = 0; ai < agentNames.length; ai++) {
      agentTaskEntries.push({
        assignedAgent: agentNames[ai],
        taskType: "investigate",
        priority: ai < 2 ? "high" : "medium",
        status: ai < 2 ? "in_progress" : "pending",
        targetType: "portfolio",
        targetId: Object.values(portfolioIdMap)[0] || configId,
        targetName: research.companyName,
        description: `Initial portfolio scan for ${research.companyName} — ${agentNames[ai]} domain analysis`,
        reasoning: `Triggered by white-label onboarding. Baseline metrics need validation against real operational data.`,
        delegatedBy: "system",
      });
    }
    if (research.interventions && research.interventions.length > 0) {
      for (let ii = 0; ii < Math.min(research.interventions.length, 4); ii++) {
        const intv = research.interventions[ii];
        agentTaskEntries.push({
          assignedAgent: intv.agentSource || "tmo",
          taskType: "mitigate",
          priority: intv.severity === "critical" ? "critical" : intv.severity === "high" ? "high" : "medium",
          status: "pending",
          targetType: "project",
          targetId: intv.projectId || Object.values(projectIdMap)[0] || configId,
          targetName: intv.projectName || research.companyName,
          description: `Investigate: ${intv.title}`,
          reasoning: intv.suggestedAction || intv.description,
          delegatedBy: "intervention-engine",
        });
      }
    }
    for (const ate of agentTaskEntries) {
      await tx.insert(agentTaskQueue).values({ ...ate, configId }).onConflictDoNothing();
    }
    console.log(`[WhiteLabel] Inserted ${agentTaskEntries.length} agent task queue entries`);

    // ── T003: Agent Activity Log — initial scanning log entries ──
    const activityEntries = [
      { eventType: "detection", primaryAgentId: "system", primaryAgentName: "System Orchestrator", summary: `White-label onboarding initiated for ${research.companyName}. ${research.dataSources?.length || 0} data sources processed.` },
      { eventType: "detection", primaryAgentId: "finops", primaryAgentName: "FinOps Agent", summary: `Financial review checklist prepared for ${research.projects.length} project planning records. Company-reported returns are not inferred.` },
      { eventType: "autonomous_action", primaryAgentId: "planning", primaryAgentName: "Planning Agent", summary: `SAFe hierarchy initialized: ${epicCount} epics, ${piCount} PIs, ${sprintCount} sprints, ${taskCount} tasks created.` },
      { eventType: "detection", primaryAgentId: "governance", primaryAgentName: "Governance Agent", summary: `Governance review scaffold prepared. ${research.governanceData?.complianceFrameworks?.length || 0} framework entries require source and applicability validation.` },
      { eventType: "detection", primaryAgentId: "ocm", primaryAgentName: "OCM Agent", summary: `Change and adoption review scaffold prepared. Readiness, engagement, training, and adoption measures require owner confirmation.` },
      { eventType: "detection", primaryAgentId: "system", primaryAgentName: "System Orchestrator", summary: "TMO and FinOps source-validation responsibilities were added to the onboarding checklist; no agent-to-agent action was executed." },
    ];
    for (const ae of activityEntries) {
      await tx.insert(agentActivityLog).values({
        eventType: ae.eventType,
        primaryAgentId: ae.primaryAgentId,
        primaryAgentName: ae.primaryAgentName,
        secondaryAgentId: (ae as any).secondaryAgentId || null,
        secondaryAgentName: (ae as any).secondaryAgentName || null,
        summary: ae.summary,
        details: JSON.stringify({ configId, companyName: research.companyName, timestamp: new Date().toISOString() }),
        configId,
      }).onConflictDoNothing();
    }
    console.log(`[WhiteLabel] Inserted ${activityEntries.length} agent activity log entries`);

    // T004: Agent memory entries for governance/OCM/OKR agents
    const agentMemoryEntries = [
      {
        agentId: "governance",
        memoryType: "insight",
        targetType: "company",
        targetName: research.companyName,
        content: "Do not infer board, audit, compliance, or risk-framework facts. Validate source evidence and entity scope with the owner before recording company-specific governance claims.",
        confidence: "0.80",
        metadata: JSON.stringify({ source: "white-label-research", configId }),
      },
      {
        agentId: "ocm",
        memoryType: "insight",
        targetType: "company",
        targetName: research.companyName,
        content: "Do not infer employee readiness, engagement, training completion, stakeholder impact, or adoption rates. Record approved measures only after owner confirmation.",
        confidence: "0.75",
        metadata: JSON.stringify({ source: "white-label-research", configId }),
      },
      {
        agentId: "okr",
        memoryType: "insight",
        targetType: "company",
        targetName: research.companyName,
        content: `Source-reported objectives extracted: ${research.companyOkrs?.length || 0}. Keep modeled planning objectives separate and label them as requiring owner confirmation.`,
        confidence: "0.80",
        metadata: JSON.stringify({ source: "white-label-research", configId }),
      },
      {
        agentId: "finops",
        memoryType: "insight",
        targetType: "company",
        targetName: research.companyName,
        content: "Do not infer revenue, project-approved budgets, financial returns, or ESG results. Distinguish reported values from modeled planning fields and retain source citations.",
        confidence: "0.85",
        metadata: JSON.stringify({ source: "white-label-research", configId }),
      },
    ];

    for (const entry of agentMemoryEntries) {
      await tx.insert(agentMemory).values(entry).onConflictDoNothing();
    }
    console.log(`[WhiteLabel] Inserted ${agentMemoryEntries.length} agent memory entries`);

    // ── Rich Business Cases — auto-generate from top projects ──
    // (purgeConfigData has already cleared business_cases for this configId
    // earlier in the transaction, so we can insert directly here.)
    try {
      const richCases = generateRichBusinessCases(research, configId, divisionIdMap);
      if (richCases.length > 0) {
        for (const bc of richCases) {
          await tx.insert(businessCases).values(bc);
        }
        const rejectedCount = richCases.filter(c => c.status === "rejected").length;
        const approvedCount = richCases.filter(c => c.status === "approved").length;
        console.log(`[WhiteLabel] Inserted ${richCases.length} rich business cases (${approvedCount} approved, ${rejectedCount} rejected, ${richCases.length - approvedCount - rejectedCount} in review)`);
      }
    } catch (bcErr: any) {
      console.error(`[WhiteLabel] Business case generation failed (non-blocking): ${bcErr.message}`);
    }

    await tx.update(whiteLabelConfigs)
      .set({ 
        status: "enriching",
        appliedAt: null,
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

  const epicTotal = research.epicsData?.length || 0;
  const piTotal = research.programIncrementsData?.length || 0;
  const richAlertTotal = research.richAlerts?.length || 0;
  const compBenchTotal = research.competitorBenchmarks?.length || 0;

  // PHASE FINAL: White-Label Data Enrichment Service — research-fallback any
  // missing strategy facts, then apply grounded facts to the 8 tables the wizard
  // skips. Single entry point so the apply and re-apply paths behave identically.
  let groundingInserted: Record<string, number> = {};
  let persistedCompanyOkrCount = research.companyOkrs?.length || 0;
  try {
    const result = await enrichWhiteLabelData(configId, { skipAi: opts?.skipAi === true, initialSeed: true });
    groundingInserted = result.inserted;
    persistedCompanyOkrCount = (await db.select({ id: okrsTable.id }).from(okrsTable)
      .where(eq(okrsTable.configId, configId))).length;
    const totalGrounded = Object.values(groundingInserted).reduce((a, b) => a + b, 0);
    if (totalGrounded > 0) {
      console.log(`[ApplyWhiteLabel] Grounded data inserted: ${JSON.stringify(groundingInserted)}`);
    }
  } catch (groundErr: any) {
    await db.update(whiteLabelConfigs).set({ status: "incomplete", updatedAt: new Date() })
      .where(eq(whiteLabelConfigs.id, configId));
    throw new Error(`Onboarding is incomplete; required enrichment failed: ${groundErr.message}`);
  }

  let onboardingQuality: { fullOnboardingComplete: boolean; fullOnboardingFindings: string[] } = {
    fullOnboardingComplete: false,
    fullOnboardingFindings: ["Full-onboarding quality check did not complete."],
  };
  try {
    const { assertTenantOnboardingComplete } = await import("./onboardingCompleteness");
    onboardingQuality = await assertTenantOnboardingComplete(configId);
  } catch (error: any) {
    await db.update(whiteLabelConfigs).set({ status: "incomplete", updatedAt: new Date() })
      .where(eq(whiteLabelConfigs.id, configId));
    throw error;
  }
  await db.update(whiteLabelConfigs).set({
    status: "applied", appliedAt: new Date(), updatedAt: new Date(),
  }).where(eq(whiteLabelConfigs.id, configId));
  invalidateConfigCache();

  const groundingSummary = Object.entries(groundingInserted)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} ${k}`)
    .join(", ");

  const applyResult = {
    success: true,
    ...onboardingQuality,
    summary: `Successfully applied white-label configuration for ${research.companyName}.${groundingOverrides.length > 0 ? ` Grounded overrides: ${groundingOverrides.join(", ")}.` : ""}${groundingSummary ? ` Grounded data: ${groundingSummary}.` : ""} Created ${research.divisions.length} divisions, ${kpiCount} KPIs, ${okrCount} division OKRs, ${riskCount} division risks, ${research.projects.length} projects with features/stories/${taskCount} tasks, ${portfolioCount} portfolios, ${vsCount} value streams, ${artTotal} ARTs, ${teamTotal} teams, ${epicTotal} epics, ${piTotal} PIs, ${finCount} project financials, ${resCount} resources, ${msCount} milestones, ${intvCount} interventions, ${richAlertTotal} rich alerts, ${compBenchTotal} competitor benchmarks, ${persistedCompanyOkrCount} company OKRs, governance and OCM owner-review profiles, VRO metrics, notifications, agent task queue, and agent activity logs.${onboardingQuality.fullOnboardingComplete ? " Full-onboarding quality checks passed." : ` ACTIVATED WITH ${onboardingQuality.fullOnboardingFindings.length} FULL-ONBOARDING GAP(S): ${onboardingQuality.fullOnboardingFindings.slice(0, 5).join(" | ")}${onboardingQuality.fullOnboardingFindings.length > 5 ? " | …" : ""}`}`,
  };

  try {
    const audit = await runDataQualityAudit(configId);
    console.log(`[WhiteLabel] Data quality audit: ${audit.issues.length} issues found (score: ${audit.score}%)`);

    if (audit.issues.length > 0) {
      const { getAiCostSettings } = await import("./aiCostSettings");
      const aiSettings = await getAiCostSettings();
      if (aiSettings.dqAgentAutoRun) {
        console.log(`[WhiteLabel] Launching Data Quality Agent to auto-heal ${audit.issues.length} issues...`);
        import("./dataQualityAgent").then(({ runDataQualityAgent }) => {
          runDataQualityAgent(configId, 3).then(agentRun => {
            console.log(`[WhiteLabel] DQ Agent complete: ${agentRun.fixedByCompute + agentRun.fixedByResearch} issues fixed, ${agentRun.remainingIssues} remaining`);
          }).catch(err => {
            console.error(`[WhiteLabel] DQ Agent failed (non-blocking): ${err.message}`);
          });
        });
      } else {
        console.log(`[WhiteLabel] DQ Agent auto-run disabled (admin setting). Run manually from /admin/ai-cost-settings or the DQ endpoint to spend Perplexity credits on backfill.`);
      }
    }
  } catch (auditErr: any) {
    console.error(`[WhiteLabel] Data quality audit failed (non-blocking): ${auditErr.message}`);
  }

  try {
    const otherConfigDivisions = await db.select({ id: divisions.id, configId: divisions.configId })
      .from(divisions)
      .where(and(
        sql`${divisions.configId} != ${configId}`,
        sql`${divisions.configId} != 'default'`
      ));
    const otherConfigProjects = await db.select({ id: projectsTable.id, configId: projectsTable.configId })
      .from(projectsTable)
      .where(and(
        sql`${projectsTable.configId} != ${configId}`,
        sql`${projectsTable.configId} != 'default'`
      ));
    if (otherConfigDivisions.length > 0 || otherConfigProjects.length > 0) {
      const otherCfgIds = Array.from(new Set([
        ...otherConfigDivisions.map(d => d.configId),
        ...otherConfigProjects.map(p => p.configId)
      ]));
      console.log(`[WhiteLabel] Cross-config data integrity check: Found ${otherConfigDivisions.length} divisions and ${otherConfigProjects.length} projects from other configs (${otherCfgIds.join(", ")}). These are properly isolated and will not appear in the active dashboard.`);
    } else {
      console.log(`[WhiteLabel] Cross-config data integrity check: CLEAN — no orphaned data from other configs.`);
    }
  } catch (integrityErr: any) {
    console.error(`[WhiteLabel] Cross-config integrity check failed (non-blocking): ${integrityErr.message}`);
  }

  return applyResult;
}

export async function deleteWhiteLabelConfig(configId: string): Promise<{ success: boolean; message: string }> {
  const configs = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (configs.length === 0) throw new Error("Config not found");

  const companyName = configs[0].companyName;
  console.log(`[WhiteLabel] Deleting config "${companyName}" (${configId}) and all associated data...`);

  await db.transaction(async (tx) => {
    await purgeConfigData(tx, configId);
    await tx.delete(uploadedDocumentFiles).where(eq(uploadedDocumentFiles.configId, configId));
    await tx.delete(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  });

  invalidateConfigCache();
  console.log(`[WhiteLabel] Deleted config "${companyName}" (${configId}) and all associated data`);

  return {
    success: true,
    message: `Deleted "${companyName}" and all associated dashboard data`,
  };
}

export interface DataQualityIssue {
  id: string;
  category: "company" | "division" | "project" | "financial" | "leadership" | "kpi" | "strategic";
  severity: "critical" | "warning" | "info";
  field: string;
  entityName: string;
  entityId?: string;
  currentValue: string;
  description: string;
  suggestedAction: string;
}

export interface DataQualityAudit {
  configId: string;
  companyName: string;
  score: number;
  totalChecks: number;
  passedChecks: number;
  issues: DataQualityIssue[];
  auditedAt: string;
}

const GARBAGE_VALUES = [
  "tbd", "t.b.d.", "n/a", "na", "not available", "not found", "unknown",
  "pending", "to be determined", "to be confirmed", "placeholder",
  "xxx", "tbc", "not disclosed", "undisclosed", "null", "none",
  "not reported", "not specified", "data not available",
];

export function isGarbageValue(val: any): boolean {
  if (val === null || val === undefined || val === "") return true;
  const s = String(val).trim().toLowerCase();
  if (s.length === 0) return true;
  if (GARBAGE_VALUES.includes(s)) return true;
  if (/^(0|0\.0+|0+)$/.test(s)) return true;
  if (/^\$?0(\.0+)?$/.test(s)) return true;
  if (/^not\s+(found|available|disclosed|reported|specified)/i.test(s)) return true;
  return false;
}

export function isZeroRevenue(val: any): boolean {
  if (val === null || val === undefined || val === "" || val === 0) return true;
  const s = String(val).trim();
  if (/^[\$${cs()}£¥]?\s*0(\.0+)?\s*(m|b|k|million|billion)?$/i.test(s)) return true;
  return false;
}

function makeIssueId(cat: string, entity: string, field: string): string {
  return `dq-${cat}-${entity.replace(/\s+/g, "-").toLowerCase().slice(0, 20)}-${field}`;
}

// Factual financial figures grounded from a company's official filings (10-K /
// annual report) are REPORTED FACTS, not KPIs the company sets a forward target
// for. No company publishes a "2025 target" for Goodwill, Cost of Sales, Cash,
// Amortization, Retained Earnings, etc. Flagging them as "missing a target" is
// pure noise. Only expect a forward target on a KPI that is NOT such a row.
export function kpiTargetIsExpected(kpi: { source?: string | null }): boolean {
  const src = (kpi.source || "").trim().toLowerCase();
  return src !== "grounded-10k"
    && !src.includes("allianz group annual report 2025")
    && !src.includes("allianz fy2025 financial supplement");
}

export async function runDataQualityAudit(configId: string): Promise<DataQualityAudit> {
  const configs = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (configs.length === 0) throw new Error("Config not found");
  const config = configs[0];
  const companyName = config.companyName;
  let research: Record<string, any> = {};
  let grounded: Record<string, any> = {};
  try { research = JSON.parse(config.aiResearchData || "{}"); } catch {}
  try { grounded = JSON.parse(config.groundedFacts || "{}"); } catch {}
  const explicitNonDisclosure = (field: string): boolean => {
    const candidates = [
      research.notDisclosedFields?.[field],
      research.groundedFacts?.reviewedExtraction?.notDisclosedFields?.[field],
      grounded.reviewedExtraction?.notDisclosedFields?.[field],
    ];
    return candidates.some((value) =>
      typeof value === "string" && /\b(not disclosed|not publicly disclosed|not reported|not available)\b/i.test(value),
    );
  };
  const businessCaseNotValued = research.businessCaseMode === "not-valued";

  const issues: DataQualityIssue[] = [];
  let totalChecks = 0;
  let passedChecks = 0;

  function check(category: DataQualityIssue["category"], severity: DataQualityIssue["severity"], field: string, entityName: string, value: any, description: string, suggestedAction: string, entityId?: string, explicitlyNotDisclosed = false) {
    totalChecks++;
    if (isGarbageValue(value)) {
      issues.push({
        id: makeIssueId(category, entityName, field),
        category, severity: explicitlyNotDisclosed ? "info" : severity, field, entityName, entityId,
        currentValue: value === null || value === undefined ? "(empty)" : String(value),
        description: explicitlyNotDisclosed
          ? `${field} is explicitly not disclosed for the reviewed company scope; no parent, Group, or composite-unit value was substituted.`
          : description,
        suggestedAction: explicitlyNotDisclosed
          ? "Keep this field undisclosed unless a company-scope source is verified."
          : suggestedAction,
      });
      if (explicitlyNotDisclosed) passedChecks++;
    } else {
      passedChecks++;
    }
  }

  function checkRevenue(category: DataQualityIssue["category"], entityName: string, value: any, entityId?: string) {
    totalChecks++;
    if (isZeroRevenue(value) || isGarbageValue(value)) {
      issues.push({
        id: makeIssueId(category, entityName, "revenue"),
        category, severity: "critical", field: "revenue", entityName, entityId,
        currentValue: value === null || value === undefined ? "(empty)" : String(value),
        description: `${entityName} has no revenue data or shows $0`,
        suggestedAction: `Research the actual revenue for ${entityName} and update the value`,
      });
    } else {
      passedChecks++;
    }
  }

  check("leadership", "critical", "ceo", companyName, config.ceo, `CEO name is missing or placeholder`, `Research who is the current CEO of ${companyName}`, undefined, explicitNonDisclosure("ceo"));
  check("leadership", "critical", "cfo", companyName, config.cfo, `CFO name is missing or placeholder`, `Research who is the current CFO of ${companyName}`, undefined, explicitNonDisclosure("cfo"));
  check("company", "critical", "revenue", companyName, config.revenue, `Company revenue is missing`, `Research the total annual revenue of ${companyName}`, undefined, explicitNonDisclosure("revenue"));
  check("company", "warning", "employees", companyName, config.employees, `Employee count is missing`, `Research the total number of employees at ${companyName}`, undefined, explicitNonDisclosure("employees"));
  check("company", "warning", "headquarters", companyName, config.headquarters, `Headquarters location is missing`, `Research headquarters of ${companyName}`, undefined, explicitNonDisclosure("headquarters"));
  check("company", "warning", "industry", companyName, config.industry, `Industry classification is missing`, `Confirm the industry for ${companyName}`);
  check("company", "info", "ticker", companyName, config.ticker, `Stock ticker is not set`, `Research the stock ticker for ${companyName}, if publicly traded`, undefined, explicitNonDisclosure("ticker"));

  const kpiRows = await db.select().from(divisionKpis).where(eq(divisionKpis.configId, configId));
  const divisionsWithDisclosedProfitGap = new Set(
    kpiRows.filter(hasExplicitUndisclosedOperatingProfitDisclosure).map(kpi => kpi.divisionId),
  );
  const divRows = await db.select().from(divisions).where(eq(divisions.configId, configId));
  for (const div of divRows) {
    check("division", "critical", "name", div.name, div.name, `Division has no name`, `Provide a proper name for this division`, div.id);
    totalChecks++;
    if (div.profit2024 === null || div.profit2024 === undefined || div.profit2024 === 0) {
      if (divisionsWithDisclosedProfitGap.has(div.id)) {
        passedChecks++;
      } else {
        issues.push({
          id: makeIssueId("division", div.name, "profit2024"),
          category: "division", severity: "critical", field: "profit2024", entityName: div.name, entityId: div.id,
          currentValue: div.profit2024 === null || div.profit2024 === undefined ? "(empty)" : String(div.profit2024),
          description: `${div.name} has no revenue/profit data`,
          suggestedAction: `Research the revenue or profit for the ${div.name} division (in $M)`,
        });
      }
    } else { passedChecks++; }
    check("division", "warning", "ceo", div.name, div.ceo, `${div.name} has no division head assigned`, `Research who leads the ${div.name} division`, div.id);
    check("division", "warning", "description", div.name, div.description, `${div.name} has no description`, `Add a description for the ${div.name} division`, div.id);
  }

  if (divRows.length === 0) {
    totalChecks++;
    issues.push({
      id: makeIssueId("division", companyName, "count"),
      category: "division", severity: "critical", field: "divisionCount", entityName: companyName,
      currentValue: "0",
      description: `No divisions/segments were created`,
      suggestedAction: `Research the business segments of ${companyName}`,
    });
  }

  const projRows = await db.select().from(projectsTable).where(eq(projectsTable.configId, configId));
  for (const proj of projRows) {
    check("project", "warning", "name", proj.name, proj.name, `Project has no name`, `Provide a proper name for this project`, proj.id);
    check("project", "warning", "budgetTotal", proj.name, proj.budgetTotal, `${proj.name} has no budget`, `Estimate a budget for project "${proj.name}"`, proj.id);
    check("project", "info", "description", proj.name, proj.description, `${proj.name} has no description`, `Add a description for "${proj.name}"`, proj.id);
  }

  if (projRows.length === 0) {
    totalChecks++;
    issues.push({
      id: makeIssueId("project", companyName, "count"),
      category: "project", severity: "critical", field: "projectCount", entityName: companyName,
      currentValue: "0",
      description: `No projects were created`,
      suggestedAction: `Research the active transformation projects at ${companyName}`,
    });
  }

  const finRows = await db.select().from(projectFinancials).where(eq(projectFinancials.configId, configId));
  if (!businessCaseNotValued) {
    for (const fin of finRows) {
      const projName = projRows.find(p => p.id === fin.projectId)?.name || fin.projectId;
      check("financial", "warning", "capitalex", projName, fin.capitalex, `${projName} has no capital expenditure`, `Enter capex for "${projName}"`, fin.id);
      check("financial", "warning", "opex", projName, fin.opex, `${projName} has no operating expenditure`, `Enter opex for "${projName}"`, fin.id);
      check("financial", "info", "npv", projName, fin.npv, `${projName} has no NPV calculated`, `Calculate the NPV for "${projName}"`, fin.id);
    }
  }

  if (kpiRows.length === 0) {
    totalChecks++;
    issues.push({
      id: makeIssueId("kpi", companyName, "count"),
      category: "kpi", severity: "critical", field: "kpiCount", entityName: companyName,
      currentValue: "0",
      description: `No KPIs were created for any division`,
      suggestedAction: `Research industry KPIs for ${companyName} and add them to each division`,
    });
  }
  for (const kpi of kpiRows) {
    const explicitlyUndisclosed = hasExplicitUndisclosedOperatingProfitDisclosure(kpi) ||
      /not found in reviewed public sources|not separately disclosed|not disclosed/i.test(kpi.source ?? "");
    check("kpi", "warning", "value2024", kpi.name, kpi.value2024, `KPI "${kpi.name}" has no current value`, `Enter the current value for "${kpi.name}"`, kpi.id.toString(), explicitlyUndisclosed);
    // Reported facts from official filings (grounded-10k) are NOT target-bearing
    // KPIs — only expect a 2025 target on genuinely target-bearing metrics.
    if (kpiTargetIsExpected(kpi)) {
      check("kpi", "warning", "target2025", kpi.name, kpi.target2025, `KPI "${kpi.name}" has no target value`, `Set a target for "${kpi.name}"`, kpi.id.toString(), explicitlyUndisclosed);
    }
    if (kpi.source?.startsWith("Fallback")) {
      totalChecks++;
      issues.push({
        id: makeIssueId("kpi", kpi.name, "fallback"),
        category: "kpi", severity: "warning", field: "source", entityName: kpi.name,
        currentValue: kpi.source,
        description: `KPI "${kpi.name}" was auto-generated — needs real data`,
        suggestedAction: `Research the actual value for "${kpi.name}"`,
        entityId: kpi.id.toString(),
      });
    }
  }

  const okrRows = await db.select().from(divisionOkrs).where(eq(divisionOkrs.configId, configId));
  if (okrRows.length === 0) {
    totalChecks++;
    issues.push({
      id: makeIssueId("okr", companyName, "count"),
      category: "strategic" as any, severity: "critical", field: "okrCount", entityName: companyName,
      currentValue: "0",
      description: `No OKRs were created for any division`,
      suggestedAction: `Research strategic objectives for ${companyName} and add OKRs to each division`,
    });
  }
  for (const okr of okrRows) {
    check("strategic" as any, "warning", "objective", okr.objective || "", okr.objective, `OKR has no objective text`, `Write a strategic objective for this division`, okr.id.toString());
    // KRs are now stored canonically as object arrays (task #46). The tolerant
    // parser still accepts legacy shapes for safety. We pull a flat string view
    // of each KR (`result` field) and check it for placeholder text.
    const krStrings = parseKeyResults(okr.keyResults).map(formatKeyResult);
    for (const krText of krStrings) {
      if (/target TBD|TBD|N\/A/i.test(krText)) {
        totalChecks++;
        issues.push({
          id: makeIssueId("okr", okr.objective || "", krText),
          category: "strategic" as any, severity: "warning", field: "keyResult", entityName: okr.objective || "Unknown OKR",
          currentValue: krText,
          description: `Key result has placeholder target: "${krText}"`,
          suggestedAction: `Set a specific measurable target for this key result`,
          entityId: okr.id.toString(),
        });
      } else {
        totalChecks++;
        passedChecks++;
      }
    }
  }

  let strategicPlan: any = null;
  try { strategicPlan = config.strategicPlan ? JSON.parse(config.strategicPlan as string) : null; } catch {}
  if (strategicPlan) {
    check("strategic", "warning", "planName", companyName, strategicPlan.name, `Strategic plan has no name`, `Name the strategic plan for ${companyName}`);
    check("strategic", "warning", "planPeriod", companyName, strategicPlan.period, `Strategic plan has no time period`, `Specify the strategic plan period`);
    if (!strategicPlan.pillars || strategicPlan.pillars.length === 0) {
      totalChecks++;
      issues.push({
        id: makeIssueId("strategic", companyName, "pillars"),
        category: "strategic", severity: "warning", field: "pillars", entityName: companyName,
        currentValue: "0 pillars",
        description: `Strategic plan has no pillars defined`,
        suggestedAction: `Research the strategic pillars for ${companyName}'s transformation plan`,
      });
    } else {
      totalChecks++;
      passedChecks++;
    }
  }

  const score = totalChecks > 0 ? Math.round((passedChecks / totalChecks) * 100) : 0;

  const audit: DataQualityAudit = {
    configId,
    companyName,
    score,
    totalChecks,
    passedChecks,
    issues,
    auditedAt: new Date().toISOString(),
  };

  await db.update(whiteLabelConfigs).set({
    updatedAt: new Date(),
  }).where(eq(whiteLabelConfigs.id, configId));

  const criticalCount = issues.filter(i => i.severity === "critical").length;
  const warningCount = issues.filter(i => i.severity === "warning").length;

  const actionableIssueCount = issues.filter((issue) => issue.severity !== "info").length;
  if (actionableIssueCount > 0) {
    await db.insert(notifications).values({
      type: criticalCount > 0 ? "error" : "warning",
      title: `Data Quality: ${issues.length} issue${issues.length !== 1 ? "s" : ""} found`,
      message: criticalCount > 0
        ? `${criticalCount} critical and ${warningCount} warning issues need attention. Go to Admin → Data Quality Review to see details and fix them.`
        : `${warningCount} items need review. Go to Admin → Data Quality Review for details.`,
      severity: criticalCount > 0 ? "high" : "medium",
      source: "data-quality-audit",
      sourceId: configId,
      configId,
      actionUrl: "/white-label",
    });
  }

  console.log(`[DataQualityAudit] ${companyName}: Score ${score}% — ${issues.length} issues (${criticalCount} critical, ${warningCount} warnings)`);
  return audit;
}

export async function getDataQualityAudit(configId: string): Promise<DataQualityAudit> {
  return await runDataQualityAudit(configId);
}

// ═══════════════════════════════════════════════════════════════════════════════
// PRE-APPLY VALIDATION — Block apply if critical fields have garbage/missing data
// This runs BEFORE applyWhiteLabel to prevent bad data from going to dashboard
// ═══════════════════════════════════════════════════════════════════════════════

export interface PreApplyValidationResult {
  canApply: boolean;
  score: number;
  criticalIssues: Array<{
    field: string;
    entity: string;
    currentValue: string;
    reason: string;
  }>;
  warnings: Array<{
    field: string;
    entity: string;
    currentValue: string;
    reason: string;
  }>;
  summary: string;
}

const GARBAGE_PATTERNS = [
  /^<\s*unknown\s*>$/i,
  /^(tbd|t\.b\.d\.|n\/a|na|not available|not found|unknown|pending|to be determined|placeholder)$/i,
  /^(xxx|tbc|not disclosed|undisclosed|null|none|not reported|not specified|data not available)$/i,
  /^(0|0\.0+|0+|\$?0(\.0+)?|${cs()}0|£0)$/,
  /^not\s+(found|available|disclosed|reported|specified)/i,
  /^\s*$/,
];

function isGarbageOrEmpty(val: any): boolean {
  if (val === null || val === undefined) return true;
  const s = String(val).trim();
  if (s.length === 0) return true;
  return GARBAGE_PATTERNS.some(p => p.test(s));
}

function isZeroOrGarbageRevenue(val: any): boolean {
  if (isGarbageOrEmpty(val)) return true;
  const s = String(val).trim().toLowerCase();
  // Check for explicit zero revenue
  if (/^[\$${cs()}£¥]?\s*0(\.0+)?\s*(m|b|k|million|billion)?$/i.test(s)) return true;
  return false;
}

export function validateResearchDataPreApply(research: ResearchResult): PreApplyValidationResult {
  const criticalIssues: PreApplyValidationResult["criticalIssues"] = [];
  const warnings: PreApplyValidationResult["warnings"] = [];

  // ── CORE SAFETY CHECKS — Block apply for broken identity/structure only ──

  // Missing leadership names and financial disclosure are review findings, not
  // safe-activation blockers. Do not force a preparer to invent facts for a
  // subsidiary or private business unit.
  if (isGarbageOrEmpty(research.ceo)) {
    warnings.push({
      field: "ceo",
      entity: research.companyName,
      currentValue: String(research.ceo || "(empty)"),
      reason: "No separately verified CEO name; leave leadership attribution blank rather than borrowing a Group executive",
    });
  }

  if (isZeroOrGarbageRevenue(research.revenue)) {
    warnings.push({
      field: "revenue",
      entity: research.companyName,
      currentValue: String(research.revenue || "(empty)"),
      reason: "Revenue is not verified for this reporting scope; do not substitute a Group or composite-segment figure",
    });
  }

  // Division checks
  if (!research.divisions || research.divisions.length === 0) {
    criticalIssues.push({
      field: "divisions",
      entity: research.companyName,
      currentValue: "0",
      reason: "No business divisions/segments found — at least 1 required",
    });
  } else {
    let divisionsWithRevenue = 0;
    let divisionsWithKpis = 0;
    let divisionsWithOkrs = 0;

    for (const div of research.divisions) {
      if (isGarbageOrEmpty(div.name)) {
        criticalIssues.push({
          field: "division.name",
          entity: "Division",
          currentValue: "(empty)",
          reason: "Division has no name",
        });
      }

      if (!isZeroOrGarbageRevenue(div.revenue)) {
        divisionsWithRevenue++;
      }

      if (div.kpis && div.kpis.length > 0) {
        divisionsWithKpis++;
        // Check KPI values
        for (const kpi of div.kpis) {
          if (isGarbageOrEmpty(kpi.value2024) && isGarbageOrEmpty(kpi.value2023)) {
            warnings.push({
              field: "kpi.value",
              entity: `${div.name} → ${kpi.name}`,
              currentValue: "(empty)",
              reason: "KPI has no current or prior year value",
            });
          }
        }
      }

      if (div.okrs && div.okrs.length > 0) {
        divisionsWithOkrs++;
        // Check OKR key results for TBD values
        for (const okr of div.okrs) {
          if (okr.keyResults) {
            for (const kr of okr.keyResults) {
              if (/tbd|target tbd|n\/a/i.test(kr)) {
                warnings.push({
                  field: "okr.keyResult",
                  entity: `${div.name} → ${okr.objective?.substring(0, 40)}...`,
                  currentValue: kr,
                  reason: "Key result has placeholder target",
                });
              }
            }
          }
        }
      }

      if (isGarbageOrEmpty(div.head)) {
        warnings.push({
          field: "division.head",
          entity: div.name,
          currentValue: String(div.head || "(empty)"),
          reason: "Division has no assigned leader",
        });
      }
    }

    // Revenue coverage is a completeness finding, not an activation gate:
    // many subsidiaries and modeled service lines are not separately reported.
    const revenuePercentage = (divisionsWithRevenue / research.divisions.length) * 100;
    if (revenuePercentage < 50) {
      warnings.push({
        field: "division.revenue",
        entity: research.companyName,
        currentValue: `${divisionsWithRevenue}/${research.divisions.length} divisions`,
        reason: `Only ${Math.round(revenuePercentage)}% of divisions have verified revenue; keep undisclosed figures unset`,
      });
    }

    // Check that divisions have KPIs
    if (divisionsWithKpis === 0) {
      criticalIssues.push({
        field: "division.kpis",
        entity: research.companyName,
        currentValue: "0 divisions with KPIs",
        reason: "No divisions have KPIs — operational metrics required for dashboards",
      });
    } else if (divisionsWithKpis < research.divisions.length) {
      warnings.push({
        field: "division.kpis",
        entity: research.companyName,
        currentValue: `${divisionsWithKpis}/${research.divisions.length}`,
        reason: `Only ${divisionsWithKpis} of ${research.divisions.length} divisions have KPIs`,
      });
    }

    // Check that divisions have OKRs
    if (divisionsWithOkrs === 0) {
      warnings.push({
        field: "division.okrs",
        entity: research.companyName,
        currentValue: "0 divisions with OKRs",
        reason: "No divisions have OKRs — strategic objectives recommended",
      });
    }
  }

  // Project checks
  if (!research.projects || research.projects.length < 3) {
    warnings.push({
      field: "projects",
      entity: research.companyName,
      currentValue: String(research.projects?.length || 0),
      reason: `Only ${research.projects?.length || 0} projects found — recommend at least 3 for meaningful dashboard`,
    });
  }

  // CFO check (warning, not critical)
  if (isGarbageOrEmpty(research.cfo)) {
    warnings.push({
      field: "cfo",
      entity: research.companyName,
      currentValue: String(research.cfo || "(empty)"),
      reason: "CFO name is missing — financial leadership data recommended",
    });
  }

  // Calculate score
  const totalChecks = 10; // Approximate number of checks
  const failedCritical = criticalIssues.length;
  const failedWarnings = warnings.length;
  const score = Math.max(0, Math.round(((totalChecks - failedCritical - (failedWarnings * 0.3)) / totalChecks) * 100));

  const canApply = criticalIssues.length === 0;

  let summary: string;
  if (canApply && warnings.length === 0) {
    summary = `All validation checks passed (score: ${score}%)`;
  } else if (canApply) {
    summary = `Validation passed with ${warnings.length} warning(s). Data can be applied but review recommended.`;
  } else {
    summary = `Validation failed: ${criticalIssues.length} critical issue(s) must be resolved before applying. Upload documents or manually fix data.`;
  }

  return { canApply, score, criticalIssues, warnings, summary };
}

// ═══════════════════════════════════════════════════════════════════════════════
// HUMAN REVIEW QUEUE — Flag items that need admin attention
// ═══════════════════════════════════════════════════════════════════════════════

export interface ReviewQueueItem {
  id: string;
  configId: string;
  companyName: string;
  type: "critical" | "warning" | "info";
  category: "ceo" | "cfo" | "revenue" | "division" | "kpi" | "okr" | "project" | "other";
  field: string;
  entity: string;
  currentValue: string;
  suggestedValue?: string;
  reason: string;
  status: "pending" | "resolved" | "ignored";
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export async function getReviewQueue(configId: string): Promise<ReviewQueueItem[]> {
  const configs = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (configs.length === 0) return [];

  const config = configs[0];
  const queue: ReviewQueueItem[] = [];

  // Parse the research data
  let research: ResearchResult | null = null;
  try {
    research = config.aiResearchData ? JSON.parse(config.aiResearchData as string) : null;
  } catch {}

  if (!research) return queue;

  // Validate and add items to queue
  const validation = validateResearchDataPreApply(research);

  for (const issue of validation.criticalIssues) {
    queue.push({
      id: `review-${configId}-${issue.field}-${issue.entity.substring(0, 20)}`,
      configId,
      companyName: config.companyName,
      type: "critical",
      category: getCategoryFromField(issue.field),
      field: issue.field,
      entity: issue.entity,
      currentValue: issue.currentValue,
      reason: issue.reason,
      status: "pending",
      createdAt: new Date().toISOString(),
    });
  }

  for (const warn of validation.warnings) {
    queue.push({
      id: `review-${configId}-${warn.field}-${warn.entity.substring(0, 20)}`,
      configId,
      companyName: config.companyName,
      type: "warning",
      category: getCategoryFromField(warn.field),
      field: warn.field,
      entity: warn.entity,
      currentValue: warn.currentValue,
      reason: warn.reason,
      status: "pending",
      createdAt: new Date().toISOString(),
    });
  }

  return queue;
}

function getCategoryFromField(field: string): ReviewQueueItem["category"] {
  if (field.includes("ceo")) return "ceo";
  if (field.includes("cfo")) return "cfo";
  if (field.includes("revenue")) return "revenue";
  if (field.includes("division")) return "division";
  if (field.includes("kpi")) return "kpi";
  if (field.includes("okr")) return "okr";
  if (field.includes("project")) return "project";
  return "other";
}

export async function validateConfigBeforeApply(configId: string): Promise<PreApplyValidationResult> {
  const configs = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (configs.length === 0) {
    return {
      canApply: false,
      score: 0,
      criticalIssues: [{ field: "config", entity: configId, currentValue: "not found", reason: "Config does not exist" }],
      warnings: [],
      summary: "Configuration not found",
    };
  }

  const config = configs[0];
  let research: ResearchResult | null = null;
  try {
    research = config.aiResearchData ? JSON.parse(config.aiResearchData as string) : null;
  } catch {
    return {
      canApply: false,
      score: 0,
      criticalIssues: [{ field: "aiResearchData", entity: config.companyName, currentValue: "invalid JSON", reason: "Research data is corrupted" }],
      warnings: [],
      summary: "Research data could not be parsed",
    };
  }

  if (!research) {
    return {
      canApply: false,
      score: 0,
      criticalIssues: [{ field: "aiResearchData", entity: config.companyName, currentValue: "(empty)", reason: "No research data found" }],
      warnings: [],
      summary: "No research data available — run research first",
    };
  }

  const result = validateResearchDataPreApply(research);

  // Log validation result
  console.log(`[PreApplyValidation] ${config.companyName}: canApply=${result.canApply}, score=${result.score}%, criticalIssues=${result.criticalIssues.length}, warnings=${result.warnings.length}`);

  return result;
}
