import { db } from "./db";
import { 
  whiteLabelConfigs, companyOverview, divisions, divisionKpis, divisionOkrs, divisionRisks,
  projects as projectsTable, features, stories, tasks, dependencies, milestones, resources,
  climateMetrics, enterpriseRiskCategories, enterpriseRisks, benchmarks,
  strategicThemes, valueStreams, arts, teams, epics, alerts,
  projectFinancials, projectMetrics as projectMetricsTable, okrs as okrsTable, keyResults as keyResultsTable,
  portfolios, interventions, agentMemory,
  programIncrements, sprints, vroMetrics, notifications, agentTaskQueue, agentActivityLog
} from "@shared/schema";
import { eq, sql } from "drizzle-orm";
import { invalidateConfigCache } from "./storage";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";
import { researchFromEdgar, buildEdgarContext, type EdgarCompanyData } from "./edgarClient";
import { scrapeCompanyWebsite, buildWebsiteContext } from "./webScraper";
import { researchFromFmp, buildFmpContext, type FmpCompanyData } from "./fmpClient";
import { researchFromDnb, buildDnbContext, type DnbCompanyData } from "./dnbClient";
import { isEuropeanCompany, researchFromEuropeanSources, buildEuropeanContext, extractTextFromPdfUrl, extractPdfLinksFromHtml, fetchPageHtml, type EuropeanCompanyData } from "./europeanDataClient";
import { deepResearchWithPerplexity, buildPerplexityContext, enrichDivisionGaps, type PerplexityResearchResult } from "./perplexityClient";

const anthropic = new Anthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
  timeout: 10 * 60 * 1000,
});

const xai = new OpenAI({
  apiKey: process.env.XAI_API_KEY,
  baseURL: "https://api.x.ai/v1",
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

const PROJECT_TEMPLATES: Record<string, Array<{name: string; desc: string; priority: string; features: string[]}>> = {
  "Insurance": [
    { name: "Claims Platform Modernization", desc: "End-to-end digital claims processing with AI triage", priority: "critical", features: ["AI Claims Triage", "Digital FNOL Portal"] },
    { name: "Telematics & IoT Platform", desc: "Usage-based insurance with connected device data", priority: "high", features: ["Device Integration Hub", "Risk Scoring Engine"] },
    { name: "Digital Underwriting Engine", desc: "Automated underwriting with real-time risk assessment", priority: "critical", features: ["Risk Model API", "Pricing Optimization"] },
    { name: "Customer Portal Redesign", desc: "Unified self-service portal for policyholders", priority: "high", features: ["Policy Management", "Claims Tracking"] },
    { name: "Regulatory Compliance Suite", desc: "Solvency II and IVASS reporting automation", priority: "critical", features: ["SCR Calculator", "Regulatory Reporting"] },
    { name: "Bancassurance Integration", desc: "Cross-channel distribution through banking partnerships", priority: "high", features: ["Product Catalog API", "Channel Integration"] },
    { name: "Health Insurance Portal", desc: "Digital health services and claims management", priority: "medium", features: ["Provider Network", "Health Claims"] },
    { name: "Cybersecurity Enhancement", desc: "Enterprise security posture improvement program", priority: "high", features: ["Zero Trust Architecture", "SOC Modernization"] },
    { name: "Data Analytics Platform", desc: "Enterprise data lake and advanced analytics capabilities", priority: "high", features: ["Data Lake Setup", "BI Dashboard Suite"] },
    { name: "Legacy System Migration", desc: "Core insurance system modernization to cloud-native", priority: "critical", features: ["Cloud Migration", "API Gateway"] },
    { name: "ESG Reporting Framework", desc: "Sustainability data collection and CSRD compliance", priority: "medium", features: ["Carbon Tracking", "ESG Dashboard"] },
    { name: "Agent & Broker Portal", desc: "Digital tools for insurance intermediaries", priority: "medium", features: ["Quote Engine", "Commission Management"] },
    { name: "Fraud Detection System", desc: "ML-powered fraud prevention across all lines", priority: "high", features: ["Pattern Detection", "Alert Management"] },
  ],
  "default": [
    { name: "Digital Transformation Platform", desc: "Core digital capabilities modernization", priority: "critical", features: ["Cloud Migration", "API Platform"] },
    { name: "Customer Experience Redesign", desc: "Unified omnichannel customer journey", priority: "high", features: ["Self-Service Portal", "Mobile App"] },
    { name: "Data & Analytics Platform", desc: "Enterprise data lake and BI capabilities", priority: "high", features: ["Data Lake", "BI Dashboards"] },
    { name: "Process Automation Suite", desc: "RPA and workflow automation across operations", priority: "medium", features: ["RPA Bots", "Workflow Engine"] },
    { name: "Cybersecurity Program", desc: "Enterprise security enhancement", priority: "critical", features: ["Zero Trust", "SOC Upgrade"] },
    { name: "ERP Modernization", desc: "Core enterprise systems upgrade", priority: "high", features: ["Cloud ERP", "Integration Layer"] },
    { name: "AI/ML Operations", desc: "Machine learning platform for business insights", priority: "medium", features: ["ML Pipeline", "Model Serving"] },
    { name: "Compliance & Reporting", desc: "Regulatory compliance automation", priority: "high", features: ["Compliance Engine", "Report Generator"] },
    { name: "Supply Chain Optimization", desc: "End-to-end supply chain visibility", priority: "medium", features: ["Tracking System", "Vendor Portal"] },
    { name: "HR & Talent Platform", desc: "Workforce management modernization", priority: "medium", features: ["Talent Management", "Learning Platform"] },
    { name: "Sustainability Dashboard", desc: "ESG metrics tracking and reporting", priority: "medium", features: ["Carbon Tracking", "ESG Reports"] },
    { name: "Innovation Lab", desc: "Rapid prototyping and experimentation", priority: "low", features: ["Prototype Toolkit", "A/B Testing"] },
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

const TASK_TEMPLATES = [
  { name: "Requirements analysis and specification", skills: "Business Analysis", effort: "16" },
  { name: "Technical architecture design", skills: "Solution Architecture", effort: "24" },
  { name: "API design and contract definition", skills: "Backend Development", effort: "12" },
  { name: "Database schema design and migration", skills: "Data Engineering", effort: "8" },
  { name: "Core implementation", skills: "Full Stack Development", effort: "32" },
  { name: "Integration testing setup", skills: "QA Engineering", effort: "16" },
  { name: "Unit test coverage", skills: "Development, Testing", effort: "12" },
  { name: "Security review and hardening", skills: "Security Engineering", effort: "8" },
  { name: "Performance optimization", skills: "Performance Engineering", effort: "12" },
  { name: "Documentation and runbook creation", skills: "Technical Writing", effort: "8" },
  { name: "CI/CD pipeline configuration", skills: "DevOps", effort: "8" },
  { name: "UAT support and defect resolution", skills: "QA, Development", effort: "16" },
  { name: "Data migration and validation", skills: "Data Engineering", effort: "20" },
  { name: "UI/UX implementation", skills: "Frontend Development", effort: "24" },
  { name: "Monitoring and alerting setup", skills: "SRE, DevOps", effort: "8" },
];

function generateStoriesWithTasks(featureName: string, projectName: string, featureIndex: number): ResearchResult["projects"][0]["features"][0]["stories"] {
  const baseSprint = 5 + featureIndex * 2;
  const storyDefs = [
    { suffix: "Design & Architecture", sp: 5, taskOffset: 0 },
    { suffix: "Core Implementation", sp: 8, taskOffset: 3 },
    { suffix: "Integration & Testing", sp: 5, taskOffset: 6 },
  ];

  return storyDefs.map((sd, si) => {
    const sprint = baseSprint + si;
    const taskCount = 2 + Math.floor(Math.random() * 2);
    const taskStartIdx = (sd.taskOffset + featureIndex * 3) % TASK_TEMPLATES.length;
    const tasks: NonNullable<ResearchResult["projects"][0]["features"][0]["stories"][0]["tasks"]> = [];
    for (let ti = 0; ti < taskCount; ti++) {
      const tmpl = TASK_TEMPLATES[(taskStartIdx + ti) % TASK_TEMPLATES.length];
      tasks.push({
        name: `${tmpl.name} — ${featureName}`,
        description: `${tmpl.name} for ${featureName} in ${projectName}`,
        effortHours: tmpl.effort,
        skills: tmpl.skills,
        priority: ti === 0 ? "high" : "medium",
      });
    }
    return {
      name: `${featureName} - ${sd.suffix}`,
      description: `${sd.suffix} for ${featureName} in ${projectName}`,
      storyPoints: String(sd.sp + Math.floor(Math.random() * 3)),
      sprint: String(sprint),
      acceptanceCriteria: [
        `${sd.suffix} deliverables complete and reviewed`,
        `All acceptance tests passing`,
        `Documentation updated`,
      ],
      tasks,
    };
  });
}

function generateProjects(divisions: DivisionData[], currency: string, industry: string, reportProjects?: Array<{name: string; description: string; budget?: string; priority?: string; division?: string; features?: string[]; source?: string}>): ResearchResult["projects"] {
  const templates = matchIndustryTemplates(industry);
  const currUnit = currency === "EUR" ? "€m" : currency === "GBP" ? "£m" : "$m";
  const statuses = ["active", "active", "active", "active", "active", "active", "at-risk", "at-risk", "delayed", "completed"];
  const priorities = ["critical", "high", "high", "medium"];
  const projects: ResearchResult["projects"] = [];

  if (reportProjects && reportProjects.length > 0) {
    console.log(`[Research] Using ${reportProjects.length} projects extracted from annual report data`);
    for (let i = 0; i < reportProjects.length; i++) {
      const rp = reportProjects[i];
      const projId = slugify(rp.name);
      const matchedDiv = rp.division
        ? divisions.find(d => d.name.toLowerCase().includes(rp.division!.toLowerCase()) || rp.division!.toLowerCase().includes(d.name.toLowerCase()))
        : null;
      const div = matchedDiv || divisions[i % divisions.length];
      const startOffset = Math.floor(Math.random() * 6);
      const duration = 12 + Math.floor(Math.random() * 18);
      const startDate = new Date(2024, startOffset, 1 + Math.floor(Math.random() * 28));
      const endDate = new Date(startDate.getTime() + duration * 30 * 24 * 60 * 60 * 1000);
      const budget = rp.budget || (3 + Math.random() * 20).toFixed(1);
      const feats = rp.features?.length ? rp.features : ["Phase 1 Implementation", "Integration & Testing"];

      projects.push({
        id: projId,
        name: rp.name,
        description: rp.description,
        divisionId: div?.id || `div-${i}`,
        status: statuses[i % statuses.length],
        priority: rp.priority || priorities[i % priorities.length],
        budgetTotal: String(budget).replace(/[€$£,]/g, ""),
        budgetUnit: currUnit,
        startDate: startDate.toISOString().split("T")[0],
        endDate: endDate.toISOString().split("T")[0],
        dependsOn: i > 0 && Math.random() > 0.6 ? [slugify(reportProjects[Math.floor(Math.random() * i)].name)] : [],
        source: rp.source || "inferred",
        features: feats.map((fname, fi) => ({
          name: fname,
          description: `${fname} for ${rp.name}`,
          storyPoints: String(8 + Math.floor(Math.random() * 13)),
          wsjfScore: String(15 + Math.floor(Math.random() * 25)),
          targetPi: `PI ${25 + Math.floor(fi / 2)}.${(fi % 4) + 1}`,
          stories: generateStoriesWithTasks(fname, rp.name, fi),
        })),
      });
    }
    return projects;
  }

  for (let i = 0; i < Math.min(templates.length, 13); i++) {
    const t = templates[i];
    const div = divisions[i % divisions.length];
    const projId = slugify(t.name);
    const startOffset = Math.floor(Math.random() * 12);
    const duration = 12 + Math.floor(Math.random() * 18);
    const startDate = new Date(2024, startOffset, 1 + Math.floor(Math.random() * 28));
    const endDate = new Date(startDate.getTime() + duration * 30 * 24 * 60 * 60 * 1000);
    const budget = (3 + Math.random() * 20).toFixed(1);

    const dependsOn: string[] = [];
    if (i > 0 && Math.random() > 0.5) {
      dependsOn.push(slugify(templates[Math.floor(Math.random() * i)].name));
    }

    projects.push({
      id: projId,
      name: t.name,
      description: t.desc,
      divisionId: div?.id || `div-${i}`,
      status: statuses[i % statuses.length],
      priority: t.priority || priorities[i % priorities.length],
      budgetTotal: budget,
      budgetUnit: currUnit,
      startDate: startDate.toISOString().split("T")[0],
      endDate: endDate.toISOString().split("T")[0],
      dependsOn,
      features: t.features.map((fname, fi) => ({
        name: fname,
        description: `${fname} implementation for ${t.name}`,
        storyPoints: String(8 + Math.floor(Math.random() * 13)),
        wsjfScore: String(15 + Math.floor(Math.random() * 25)),
        targetPi: `PI ${25 + Math.floor(fi / 2)}.${(fi % 4) + 1}`,
        stories: generateStoriesWithTasks(fname, t.name, fi),
      })),
    });
  }
  return projects;
}

function generateProjectFinancials(projects: ResearchResult["projects"], currency: string): NonNullable<ResearchResult["projectFinancials"]> {
  return projects.map(p => {
    const total = parseFloat(p.budgetTotal) || 10;
    const capex = (total * 0.65).toFixed(1);
    const opex = (total * 0.25).toFixed(1);
    const contingency = (total * 0.10).toFixed(1);
    return {
      projectId: p.id,
      capex, opex, contingency,
      npv: (total * (1.2 + Math.random() * 0.8)).toFixed(1),
      irr: `${(15 + Math.floor(Math.random() * 20))}%`,
      paybackMonths: String(12 + Math.floor(Math.random() * 24)),
    };
  });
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
    budgetUnit: "€M",
  }));
}

function generateSafeHierarchy(divisions: DivisionData[]): NonNullable<ResearchResult["safeHierarchy"]> {
  const valueStreams: NonNullable<ResearchResult["safeHierarchy"]>["valueStreams"] = [];
  const arts: NonNullable<ResearchResult["safeHierarchy"]>["arts"] = [];
  const teams: NonNullable<ResearchResult["safeHierarchy"]>["teams"] = [];
  const portfolioId = "digital-transformation";
  const types: Array<"operational" | "development"> = ["operational", "development"];
  const teamTypes: Array<"feature" | "platform" | "enabler" | "shared-services"> = ["feature", "platform", "enabler", "shared-services"];

  for (let di = 0; di < Math.min(divisions.length, 6); di++) {
    const div = divisions[di];
    const vsId = `vs-${div.id}`;
    valueStreams.push({
      id: vsId,
      portfolioId,
      name: `${div.name} Value Stream`,
      description: `End-to-end value delivery for ${div.name}`,
      type: types[di % 2],
      owner: div.head || `VS Owner ${di + 1}`,
    });

    const artId = `art-${div.id}`;
    const velocity = 200 + Math.floor(Math.random() * 200);
    arts.push({
      id: artId,
      valueStreamId: vsId,
      portfolioId,
      name: `${div.name} ART`,
      description: `Agile Release Train for ${div.name} transformation`,
      releaseTrainEngineer: `RTE-${div.name.split(" ")[0]}`,
      productManager: `PM-${div.name.split(" ")[0]}`,
      systemArchitect: `SA-${div.name.split(" ")[0]}`,
      teamCount: String(3 + Math.floor(Math.random() * 4)),
      velocity: String(velocity),
      predictability: `${75 + Math.floor(Math.random() * 20)}%`,
    });

    const teamCount = 2 + Math.floor(Math.random() * 3);
    for (let ti = 0; ti < teamCount; ti++) {
      teams.push({
        id: `team-${div.id}-${ti + 1}`,
        artId,
        name: `${div.name.split(" ")[0]} Team ${ti + 1}`,
        description: `${teamTypes[ti % teamTypes.length]} team for ${div.name}`,
        type: teamTypes[ti % teamTypes.length],
        scrumMaster: `SM-${div.name.split(" ")[0]}-${ti + 1}`,
        productOwner: `PO-${div.name.split(" ")[0]}-${ti + 1}`,
        techLead: `TL-${div.name.split(" ")[0]}-${ti + 1}`,
        memberCount: String(6 + Math.floor(Math.random() * 5)),
        capacity: String(30 + Math.floor(Math.random() * 15)),
        velocity: String(25 + Math.floor(Math.random() * 20)),
      });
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
  let perplexityData: PerplexityResearchResult | null = null;
  let perplexityContext = "";

  const progress = async (step: string, percent: number) => {
    if (onProgress) await onProgress(step, percent).catch(() => {});
  };

  const finding = async (category: string, label: string, value: string, icon: string = "📊") => {
    if (onFinding) await onFinding({ category, label, value, icon }).catch(() => {});
  };

  try {
    await progress("Checking SEC EDGAR filings...", 10);
    console.log(`[Research] Step 1: Checking SEC EDGAR for "${companyName}"...`);
    edgarData = await researchFromEdgar(companyName);
    if (edgarData) {
      edgarContext = buildEdgarContext(edgarData);
      console.log(`[Research] EDGAR data found: ${edgarData.filings.length} filings, CIK ${edgarData.cik}`);
      await finding("source", "SEC EDGAR", `${edgarData.filings.length} filings found (CIK: ${edgarData.cik})`, "🏛️");
    } else {
      console.log(`[Research] No EDGAR data found for "${companyName}"`);
      await finding("source", "SEC EDGAR", "No US filings — not a US-listed company", "⭕");
    }
  } catch (err) {
    console.error("[Research] EDGAR lookup failed (non-fatal):", err);
  }

  try {
    await progress("Checking D&B business data...", 18);
    console.log(`[Research] Step 1a: Checking D&B for company profile, financials & risk...`);
    dnbData = await researchFromDnb(companyName);
    if (dnbData) {
      dnbContext = buildDnbContext(dnbData);
      console.log(`[Research] D&B data found: ${dnbData.sources.join(", ")}`);
      await finding("source", "D&B Business Data", `Profile found — ${dnbData.sources.length} data sources`, "🏢");
    } else {
      console.log(`[Research] No D&B data available for "${companyName}"`);
      await finding("source", "D&B Business Data", "No match in D&B directory", "⭕");
    }
  } catch (err) {
    console.error("[Research] D&B lookup failed (non-fatal):", err);
  }

  try {
    await progress("Checking FMP financial data...", 25);
    console.log(`[Research] Step 1b: Checking FMP for ESG scores, profile & executives...`);
    const edgarTicker = edgarData?.ticker || undefined;
    fmpData = await researchFromFmp(companyName, edgarTicker);
    if (fmpData) {
      fmpContext = buildFmpContext(fmpData);
      console.log(`[Research] FMP data found: ${fmpData.sources.join(", ")}`);
      const fmpDetails = [];
      if (fmpData.profile) fmpDetails.push(fmpData.profile.industry || "profile");
      if (fmpData.executives?.length) fmpDetails.push(`${fmpData.executives.length} executives`);
      if (fmpData.esgScore) fmpDetails.push(`ESG: ${fmpData.esgScore.totalEsg || "scored"}`);
      await finding("source", "Financial Data (FMP)", fmpDetails.join(" · ") || "Data retrieved", "💹");
    } else {
      console.log(`[Research] No FMP data available for "${companyName}"`);
      await finding("source", "Financial Data (FMP)", "No ticker match found", "⭕");
    }
  } catch (err) {
    console.error("[Research] FMP lookup failed (non-fatal):", err);
  }

  const fmpCountry = fmpData?.profile?.country;
  const fmpWebsite = fmpData?.profile?.website;
  const fmpIndustry = fmpData?.profile?.industry?.toLowerCase() || "";
  const isInsurance = fmpIndustry.includes("insurance") ||
    companyName.toLowerCase().includes("insurance") ||
    companyName.toLowerCase().includes("assicura") ||
    companyName.toLowerCase().includes("seguros");
  try {
    await progress("Checking investor relations data...", 32);
    console.log(`[Research] Step 1b2: Checking IR data sources for "${companyName}" (country: ${fmpCountry || 'unknown'}, website: ${fmpWebsite || 'unknown'})...`);
    europeanData = await researchFromEuropeanSources(companyName, fmpWebsite, fmpCountry, isInsurance);
    if (europeanData) {
      europeanContext = buildEuropeanContext(europeanData);
      console.log(`[Research] IR data found: ${europeanData.sources.length} sources`);
      await finding("source", "Investor Relations Data", `${europeanData.sources.length} investor relations sources`, "🏢");
    } else {
      console.log(`[Research] No IR data found for "${companyName}"`);
      await finding("source", "Investor Relations Data", "No IR pages found", "⭕");
    }
  } catch (err) {
    console.error("[Research] IR data lookup failed (non-fatal):", err);
  }

  try {
    await progress("Scraping company website...", 38);
    console.log(`[Research] Step 1c: Scraping company website for "${companyName}" (known URL: ${fmpWebsite || 'none'})...`);
    const scrapedData = await scrapeCompanyWebsite(companyName, fmpWebsite || undefined);
    if (scrapedData) {
      websiteContext = buildWebsiteContext(scrapedData);
      websiteSources = scrapedData.sources;
      console.log(`[Research] Website data found: ${scrapedData.pages.length} pages, ${scrapedData.combinedText.length} chars`);
      await finding("source", "Company Website", `${scrapedData.pages.length} pages scraped (${Math.round(scrapedData.combinedText.length / 1000)}K chars)`, "🌐");
    } else {
      console.log(`[Research] No website data could be scraped for "${companyName}"`);
      await finding("source", "Company Website", "Could not access website", "⭕");
    }
  } catch (err) {
    console.error("[Research] Website scrape failed (non-fatal):", err);
  }

  let pxDeepResult: Awaited<ReturnType<typeof deepResearchWithPerplexity>> | null = null;

  try {
    await progress("Running Perplexity deep research (8 rounds + follow-up)...", 40);
    console.log(`[Research] Step 1d: Running Perplexity DEEP RESEARCH (8 parallel rounds + follow-up) for "${companyName}"...`);
    const fmpWebsite = fmpData?.profile?.website;
    const fmpIndustryStr = fmpData?.profile?.industry;
    const fmpCountryStr = fmpData?.profile?.country;

    pxDeepResult = await deepResearchWithPerplexity(
      companyName,
      fmpWebsite,
      fmpIndustryStr,
      fmpCountryStr,
      undefined,
      undefined,
      async (msg) => { await progress(msg, 45); },
    );

    if (pxDeepResult.combined.length > 0) {
      perplexityData = pxDeepResult.overview;
      perplexityContext = pxDeepResult.combined;
      const roundCount = [pxDeepResult.overview, pxDeepResult.financials, pxDeepResult.projects, pxDeepResult.governance, pxDeepResult.okrsKpis, pxDeepResult.climateEsg, pxDeepResult.risks, pxDeepResult.ocmPeople, pxDeepResult.followUp].filter(Boolean).length;
      console.log(`[Research] Perplexity deep research: ${roundCount} rounds, ${pxDeepResult.allCitations.length} citations, ${pxDeepResult.combined.length} chars total`);
      await finding("source", "Deep Web Research", `${roundCount} research rounds completed, ${pxDeepResult.allCitations.length} citations, ${Math.round(pxDeepResult.combined.length / 1000)}K chars`, "🔍");
      if (pxDeepResult.financials) await finding("source", "Financial Ratios & Ratings", `${pxDeepResult.financials.citations.length} sources with ratios, credit ratings, segment data`, "💰");
      if (pxDeepResult.okrsKpis) await finding("source", "OKRs & KPIs", `Strategic objectives, key results, and performance targets`, "🎯");
      if (pxDeepResult.climateEsg) await finding("source", "Climate & ESG", `ESG ratings, emissions data, sustainability commitments`, "🌍");
      if (pxDeepResult.risks) await finding("source", "Enterprise Risks", `Risk categories, mitigation strategies`, "⚠️");
      if (pxDeepResult.ocmPeople) await finding("source", "People & Change Mgmt", `Training programs, engagement scores, change initiatives`, "👥");
      if (pxDeepResult.projects) await finding("source", "Projects & Initiatives", `Transformation projects, tech investments`, "🚀");
      if (pxDeepResult.governance) await finding("source", "Governance & Compliance", `Board structure, certifications, audit data`, "⚖️");
    } else {
      console.log(`[Research] No Perplexity data available for "${companyName}"`);
      await finding("source", "Web Research", "No web research data available", "⭕");
    }
  } catch (err) {
    console.error("[Research] Perplexity deep research failed (non-fatal):", err);
  }

  const hasExternalData = !!edgarContext || !!websiteContext || !!fmpContext || !!dnbContext || !!europeanContext || !!perplexityContext;
  if (!hasExternalData) {
    console.log(`[Research] No external data found — AI will rely on training data. Consider uploading documents for better results.`);
  }

  await progress("Extracting company data with AI...", 55);
  console.log(`[Research] Step 2: Formatting research into dashboard JSON for "${companyName}"...`);

  let researchData = `=== COLLECTED RESEARCH DATA FOR "${companyName}" ===\n`;
  const sourcesList: string[] = [];

  if (perplexityContext) {
    researchData += `\n${perplexityContext}\n`;
    sourcesList.push(...(pxDeepResult?.allSources || ["Perplexity Deep Research"]));
  }

  if (edgarContext) {
    researchData += `\n--- SEC EDGAR (Verified US Securities Filings) ---\n${edgarContext}\n`;
    sourcesList.push(`SEC EDGAR (CIK ${edgarData!.cik})`);
  }

  if (fmpContext) {
    researchData += `\n--- FINANCIAL MODELING PREP (Verified Financial Data) ---\n${fmpContext}\n`;
    sourcesList.push("FMP");
  }

  if (dnbContext) {
    researchData += `\n--- DUN & BRADSTREET (Verified Business Data) ---\n${dnbContext}\n`;
    sourcesList.push("D&B Direct+");
  }

  if (europeanContext) {
    researchData += `\n--- EUROPEAN DATA (Investor Relations & Annual Reports) ---\n${europeanContext}\n`;
    sourcesList.push("European IR Data");
  }

  if (websiteContext) {
    researchData += `\n--- COMPANY WEBSITE ---\n${websiteContext}\n`;
  }

  const baseContext = `You are a data formatter. Use ONLY the research data below. Do NOT invent facts.
${researchData}
${!hasExternalData ? `NOTE: No external data available. Use your knowledge of "${companyName}" but keep confidence low.\n` : ""}
DATA PRIORITY: Perplexity Deep Research (PRIMARY — 8 rounds of targeted questions) > EDGAR > FMP > D&B > European IR > Website
Company: ${companyName}`;

  const INDUSTRY_KPIS = `Insurance: Combined Ratio, Loss Ratio, Expense Ratio, Solvency Ratio, Retention Rate, Claims Frequency, Investment Yield
Banking: NIM, NPL Ratio, CET1 Capital Ratio, Cost-to-Income Ratio, ROE, Loan Growth Rate
Telecom: ARPU, Churn Rate, CAPEX/Revenue, Subscriber Growth, Network Uptime, Data Revenue %
Retail: Same-Store Sales Growth, Inventory Turnover, Gross Margin, Revenue/Sq Ft, CAC, Basket Size
SaaS: ARR, NDR, CAC/LTV, Gross Margin, Rule of 40, DAU/MAU
Healthcare: HCAHPS, Readmission Rate, Operating Margin, Revenue/Bed, Average Length of Stay
Manufacturing: OEE, Scrap Rate, On-Time Delivery, Inventory Days, Capacity Utilization
Energy: Capacity Factor, SAIDI/SAIFI, Carbon Intensity, EBITDA/MW, Renewable Mix %`;

  function parseJsonResponse(text: string, sectionName: string): any {
    text = text.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error(`No JSON in ${sectionName} response`);
    let jsonStr = match[0];
    try {
      return JSON.parse(jsonStr);
    } catch (parseErr: any) {
      jsonStr = jsonStr.replace(/,\s*([}\]])/g, "$1");
      let depth = 0;
      for (const ch of jsonStr) { if (ch === '{' || ch === '[') depth++; if (ch === '}' || ch === ']') depth--; }
      while (depth > 0) { jsonStr += jsonStr.lastIndexOf('[') > jsonStr.lastIndexOf('{') ? ']' : '}'; depth--; }
      return JSON.parse(jsonStr);
    }
  }

  async function callFormatter(sectionPrompt: string, sectionName: string, maxTokens = 4000): Promise<any> {
    const start = Date.now();
    console.log(`[Research] Formatting section: ${sectionName}...`);
    const systemNote = sectionName === "divisions" ? "Your JSON must include EXACTLY 5 divisions in the divisions array. Never return fewer than 5 divisions.\n\n" : "";
    const userContent = `${systemNote ? systemNote + "\n" : ""}You are a data formatter. Use ONLY the research data provided. Return ONLY valid JSON. No markdown, no explanation, just the JSON object.\n\n${sectionPrompt}`;

    if (process.env.XAI_API_KEY) {
      try {
        const grokResponse = await xai.chat.completions.create({
          model: "grok-3-mini",
          max_tokens: maxTokens,
          temperature: 0.3,
          messages: [
            { role: "system", content: "You are a data formatter. Return ONLY valid JSON. No markdown, no explanation, just the JSON object." },
            { role: "user", content: userContent }
          ],
        });
        const text = grokResponse.choices[0]?.message?.content || "";
        const elapsed = ((Date.now() - start) / 1000).toFixed(1);
        console.log(`[Research] Section ${sectionName} complete via Grok (${elapsed}s, ${text.length} chars)`);
        return parseJsonResponse(text, sectionName);
      } catch (grokErr: any) {
        console.warn(`[Research] Grok failed for ${sectionName}: ${grokErr.message} — falling back to Haiku`);
      }
    }

    try {
      const haikuMsg = await anthropic.messages.create({
        model: "claude-haiku-4-5",
        max_tokens: maxTokens,
        messages: [
          { role: "user", content: userContent }
        ],
      });
      const text = haikuMsg.content[0]?.type === "text" ? haikuMsg.content[0].text : "";
      const elapsed = ((Date.now() - start) / 1000).toFixed(1);
      console.log(`[Research] Section ${sectionName} complete via Haiku fallback (${elapsed}s, ${text.length} chars)`);
      return parseJsonResponse(text, sectionName);
    } catch (err: any) {
      console.error(`[Research] Section ${sectionName} failed (both Grok + Haiku): ${err.message}`);
      return null;
    }
  }

  console.log("[Research] Step 2: Extracting facts via focused questions (parallel calls)...");

  // Q1: Company basics
  const q1_basics = callFormatter(`${baseContext}
Extract basic company facts. Return JSON:
{"companyName":"Full legal name","industry":"specific industry","ticker":"stock ticker or null","headquarters":"City, Country","ceo":"full name","cfo":"full name or unknown","cro":"full name or null","employees":12000,"revenue":"€17.4B","currency":"EUR","locale":"it-IT","fiscalYear":"2024","brandColors":{"primary":"#003366","secondary":"#0066cc","accent":"#ff6600"},"confidence":0.85}
Fill ALL fields from the research. Use best estimates where exact data unavailable.`, "basics", 2000);

  // Q2: Divisions/business units
  const q2_divisions = callFormatter(`${baseContext}
What are the main business divisions/areas/brands of this company? Return JSON:
{"divisions":[{"id":"div-slug","name":"Real division or brand name","head":"Leader full name","revenue":"€9.6B","revenueLastYear":"€8.9B","yoyChange":"+7.8%","description":"Brief description under 50 chars","color":"#hex"}]}
List ALL real divisions, business lines, and major brands (typically 4-8). Include the leader/head of each if known. Use real names from the research, not generic labels.
CRITICAL: revenue, revenueLastYear, and yoyChange MUST contain real financial figures from annual reports or research. Never return "0", "$0", or "€0" — if data is unavailable for a division, use null. Search the research context thoroughly for segment/divisional revenue breakdowns.`, "divisions", 4000);

  // Q3: KPIs per division (after we know the divisions)
  // We'll do this after Q2 completes

  // Q4: Strategic plan
  const q4_strategy = callFormatter(`${baseContext}
What is the company's strategic plan? Return JSON:
{"strategicPlan":{"name":"Plan name","period":"2025-2028","pillars":[{"name":"Pillar name","description":"Brief","targets":["target1","target2"]}],"financialTargets":{"revenue":"€20B","profit":"€1.5B","margin":"15%"}}}
Include real strategic pillars, targets, and financial goals from the research.`, "strategy", 3000);

  // Q5: Sustainability/ESG
  const q5_sustainability = callFormatter(`${baseContext}
What are the company's ESG/sustainability metrics? Return JSON:
{"sustainabilityData":{"esgRating":"AA","carbonTargets":["Net zero by 2040"],"climateMetrics":[{"name":"Carbon Emissions","value":"150K","unit":"tCO2e","target":"100K"}]}}
Use real ESG data from the research where available.`, "sustainability", 2000);

  // Q6: Leadership insights
  const q6_leadership = callFormatter(`${baseContext}
Who are the key leaders and what are their strategic priorities? Return JSON:
{"leadershipInsights":[{"leader":"Full Name","role":"CEO","quote":"Strategic priority or public statement","inferredOKR":"Drive digital transformation","source":"annual report"}]}
Include 3-5 real leaders with their actual roles and known strategic priorities.`, "leadership", 3000);

  // Q7: Questions for the user
  const q7_questions = callFormatter(`${baseContext}
What information is missing or uncertain about this company that we should ask the user? Return JSON:
{"questions":[{"id":"q1","question":"What is your target IT budget for 2025?","context":"We found €X revenue but no IT spend data","category":"financial"},{"id":"q2","question":"Which divisions are prioritized for digital transformation?","context":"Multiple business lines identified","category":"strategic"}]}
Generate 3-5 smart questions about gaps in the research data.`, "questions", 2000);

  // Run all in parallel
  const [basics, divisionsRaw, strategy, sustainability, leadership, questions] = await Promise.all([
    q1_basics, q2_divisions, q4_strategy, q5_sustainability, q6_leadership, q7_questions
  ]);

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

  await progress("Extracting division KPIs and cross-referencing...", 72);
  // Now get KPIs for each division (separate call so we can reference division names)
  const divNames = (divisionsRaw?.divisions || []).map((d: any) => d.name).join(", ");
  const q3_kpis = divNames ? await callFormatter(`${baseContext}\n${INDUSTRY_KPIS}
For these divisions: ${divNames}
Return KPIs, OKRs, and risks for each division. Return JSON:
{"divisionDetails":[{"divisionName":"Exact division name","kpis":[{"name":"Industry KPI","value2023":"","value2024":"","target2025":"","unit":"%","trend":"up","status":"on-track","source":"annual report"}],"okrs":[{"objective":"","keyResults":["KR1","KR2","KR3"],"owner":"","dueDate":"2025-12-31"}],"risks":[{"type":"regulatory","level":"high","description":"Brief risk","mitigation":"Brief action"}]}]}
Include 3 KPIs, 1 OKR, and 1 risk per division. Use industry-specific KPIs from the reference data.`, "division-kpis", 8000) : null;

  // Merge divisions with their KPIs
  const rawDivisions = divisionsRaw?.divisions || [];
  const divisionDetails = q3_kpis?.divisionDetails || [];
  const leadershipList = leadership?.leadershipInsights || [];

  const mergedDivisions: DivisionData[] = rawDivisions.map((div: any) => {
    const detail = divisionDetails.find((d: any) => d.divisionName === div.name) || {};
    let head = div.head;
    if (!head || head === "Not Specified" || head === "Unknown" || head === "") {
      const divNameLower = (div.name || "").toLowerCase();
      const matchedLeader = leadershipList.find((l: any) => {
        const role = (l.role || "").toLowerCase();
        if (divNameLower.includes("non-life") && (role.includes("non-life") || role.includes("motor") || role.includes("property"))) return true;
        if (divNameLower.includes("life") && !divNameLower.includes("non-life") && (role.includes("life") || role.includes("bancassurance"))) return true;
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
Only return leaders you are confident about. Keep "Unknown" if no match.`, "crossref", 2000);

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
    div.head = isRealName(div.head) ? div.head : (ceoName !== "Unknown" ? `${ceoName} (Group)` : "TBD");
    div.revenue = cleanValue(div.revenue) || "TBD";
    div.revenueLastYear = cleanValue(div.revenueLastYear) || "";
    div.yoyChange = cleanValue(div.yoyChange) || "";
  }

  function isSafePublicUrl(urlStr: string): boolean {
    try {
      const parsed = new URL(urlStr);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
      const host = parsed.hostname.toLowerCase();
      if (host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "[::1]") return false;
      if (host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) return false;
      if (/^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
      if (host.startsWith("169.254.")) return false;
      return true;
    } catch { return false; }
  }

  const divisionsNeedingFinancials = mergedDivisions.filter(d => {
    const rev = (d.revenue || "").toString().toLowerCase().trim();
    return !rev || rev === "tbd" || rev === "n/a" || rev === "0" || rev === "€0" || rev === "$0" || rev === "unknown";
  });

  if (divisionsNeedingFinancials.length > 0) {
    console.log(`[Research] ⚠ ${divisionsNeedingFinancials.length}/${mergedDivisions.length} divisions missing revenue data — initiating Annual Report PDF fallback...`);

    let annualReportPdfText: string | null = null;
    const companyWebsite = fmpWebsite || "";
    const divNamesForSearch = mergedDivisions.map(d => d.name);
    const divNamesNeedingRevenue = divisionsNeedingFinancials.map(d => d.name);

    try {
      let pdfUrl: string | null = null;

      if (europeanData?.annualReportText) {
        annualReportPdfText = europeanData.annualReportText;
        console.log(`[Research] Re-using already-extracted annual report PDF text (${annualReportPdfText.length} chars)`);
      } else if (europeanData?.annualReportUrl) {
        console.log(`[Research] Downloading annual report PDF from European IR: ${europeanData.annualReportUrl}`);
        annualReportPdfText = await extractTextFromPdfUrl(europeanData.annualReportUrl);
      }

      if (!annualReportPdfText) {
        console.log(`[Research] No cached annual report — searching for annual report PDF via Perplexity...`);
        if (process.env.PERPLEXITY_API_KEY) {
          try {
            const pxController = new AbortController();
            const pxTimeout = setTimeout(() => pxController.abort(), 15000);
            const pxRes = await fetch("https://api.perplexity.ai/chat/completions", {
              method: "POST",
              headers: {
                "Authorization": `Bearer ${process.env.PERPLEXITY_API_KEY}`,
                "Content-Type": "application/json",
              },
              signal: pxController.signal,
              body: JSON.stringify({
                model: "sonar",
                messages: [
                  { role: "system", content: "You find direct PDF download URLs for annual reports. Return ONLY the URL, nothing else." },
                  { role: "user", content: `Find the direct PDF download URL for the most recent annual report (2023 or 2024) of ${companyName}. Look on their investor relations page${companyWebsite ? ` at ${companyWebsite}` : ""}. I need a direct link ending in .pdf. Return ONLY the URL.` }
                ],
                max_tokens: 500,
              }),
            });
            clearTimeout(pxTimeout);
            if (pxRes.ok) {
              const pxJson = await pxRes.json();
              const pxText = pxJson?.choices?.[0]?.message?.content || "";
              const urlMatch = pxText.match(/https?:\/\/[^\s"'<>]+\.pdf/i);
              if (urlMatch && isSafePublicUrl(urlMatch[0])) {
                pdfUrl = urlMatch[0];
                console.log(`[Research] Perplexity found annual report PDF: ${pdfUrl}`);
              } else if (urlMatch) {
                console.warn(`[Research] Perplexity returned unsafe URL, skipping: ${urlMatch[0]}`);
              }
            }
          } catch (err: any) {
            console.warn(`[Research] Perplexity PDF URL search failed: ${err.message}`);
          }
        }

        if (!pdfUrl) {
          console.log(`[Research] Trying direct IR page scrape for PDF links...`);
          const irPaths = [
            "/investor-relations", "/investors", "/en/investor-relations",
            "/investor-relations/annual-report", "/investors/annual-reports",
            "/investors/financial-reports", "/en/investors",
          ];
          const baseUrls: string[] = [];
          if (companyWebsite) baseUrls.push(companyWebsite.replace(/\/$/, ""));

          const cleaned = companyName.toLowerCase()
            .replace(/\s+(inc\.?|corp\.?|corporation|company|co\.?|ltd\.?|limited|plc|s\.?p\.?a\.?|ag|se|n\.?v\.?|s\.?a\.?|group|holdings?)$/i, "")
            .trim();
          const slug = cleaned.replace(/[^a-z0-9]+/g, "");
          for (const tld of [".com", ".it", ".de", ".fr", ".group", ".eu", ".co.uk"]) {
            baseUrls.push(`https://www.${slug}${tld}`);
          }

          for (const base of baseUrls) {
            if (pdfUrl) break;
            for (const path of irPaths) {
              if (pdfUrl) break;
              const irUrl = `${base}${path}`;
              try {
                const html = await fetchPageHtml(irUrl);
                if (html && html.length > 500) {
                  const { annualReports } = extractPdfLinksFromHtml(html, irUrl);
                  const safeReports = annualReports.filter(u => isSafePublicUrl(u));
                  if (safeReports.length > 0) {
                    pdfUrl = safeReports[0];
                    console.log(`[Research] Found annual report PDF link on ${irUrl}: ${pdfUrl}`);
                  }
                }
              } catch {}
            }
          }
        }

        if (pdfUrl) {
          console.log(`[Research] Downloading annual report PDF: ${pdfUrl}`);
          annualReportPdfText = await extractTextFromPdfUrl(pdfUrl);
          if (annualReportPdfText) {
            console.log(`[Research] Extracted ${annualReportPdfText.length} chars from annual report PDF`);
          } else {
            console.log(`[Research] Failed to extract text from PDF: ${pdfUrl}`);
          }
        }
      }

      if (annualReportPdfText && annualReportPdfText.length > 200) {
        console.log(`[Research] Extracting segment financials from annual report PDF text via Sonnet...`);
        const pdfPrompt = `You are given the text content of a company's annual report. Extract the revenue/premium figures for each business division/segment.

ANNUAL REPORT TEXT (first 30000 chars):
${annualReportPdfText.substring(0, 30000)}

ALL COMPANY DIVISIONS (for context):
${divNamesForSearch.map((n, i) => `${i + 1}. ${n}${divNamesNeedingRevenue.includes(n) ? " ⚠️ NEEDS REVENUE DATA" : ""}`).join("\n")}

PRIORITY: Find revenue data especially for these divisions that are MISSING financial data:
${divNamesNeedingRevenue.map((n, i) => `- ${n}`).join("\n")}

Return JSON with the financial data. Use the EXACT division name from the list above as "divisionName":
{"segmentFinancials":[{"divisionName":"Exact division name from list above","revenue":"€9.6B","revenueLastYear":"€8.9B","yoyChange":"+7.8%","source":"page X of annual report"}]}

RULES:
- The annual report may be in ANY language (Italian, Spanish, Portuguese, French, German, etc.). You MUST read and understand the content regardless of language.
- Match each division to the closest segment in the annual report:
  * Italian: "Danni" = Non-Life, "Vita" = Life, "Premi" = Premiums, "Ricavi" = Revenue
  * Spanish: "Seguros de Vida" = Life Insurance, "Seguros Generales" = General/Non-Life, "Primas" = Premiums, "Primas netas" = Net premiums, "Ingresos" = Revenue, "Ramos" = Lines of business, "Siniestros" = Claims, "Resultado técnico" = Technical result
  * Portuguese: "Seguros de Vida" = Life, "Prêmios" = Premiums, "Receita" = Revenue
  * French: "Assurance Vie" = Life, "Primes" = Premiums, "Chiffre d'affaires" = Revenue
  * German: "Lebensversicherung" = Life, "Beiträge" = Premiums, "Umsatz" = Revenue
- IMPORTANT: "divisionName" must be the EXACT name from the division list above, not the name from the annual report
- Use the EXACT currency and format from the report (e.g. €9,612m = "€9.6B", S/1,234M = "S/1.2B")
- For Peruvian Soles use "S/" prefix. For other currencies, use the symbol from the report
- Convert millions to billions where appropriate for readability
- Look for tables with "primas netas" (net premiums), "primas brutas" (gross premiums), segment breakdowns, or notes to the financial statements
- If a segment cannot be found in the report, omit it from the array
- Never return "0" or "€0" — only return real figures
- Include ALL divisions you can find data for, but especially prioritize those marked ⚠️`;

        let segmentExtraction: any = null;
        const pdfStart = Date.now();
        try {
          const sonnetMsg = await anthropic.messages.create({
            model: "claude-sonnet-4-5",
            max_tokens: 4000,
            messages: [
              { role: "user", content: `You are a data formatter. Return ONLY valid JSON. No markdown, no explanation, just the JSON object.\n\n${pdfPrompt}` }
            ],
          });
          const text = sonnetMsg.content[0]?.type === "text" ? sonnetMsg.content[0].text : "";
          const elapsed = ((Date.now() - pdfStart) / 1000).toFixed(1);
          console.log(`[Research] Section segment-financials-from-pdf complete via Sonnet (${elapsed}s, ${text.length} chars)`);
          segmentExtraction = parseJsonResponse(text, "segment-financials-from-pdf");
        } catch (sonnetErr: any) {
          console.warn(`[Research] Sonnet failed for PDF extraction: ${sonnetErr.message} — falling back to Grok`);
          segmentExtraction = await callFormatter(pdfPrompt, "segment-financials-from-pdf", 4000);
        }

        if (segmentExtraction?.segmentFinancials?.length > 0) {
          console.log(`[Research] Segment extraction returned ${segmentExtraction.segmentFinancials.length} segments: ${segmentExtraction.segmentFinancials.map((s: any) => `"${s.divisionName}" (${s.revenue || "no rev"})`).join(", ")}`);
          console.log(`[Research] Divisions needing financials: ${divisionsNeedingFinancials.map(d => `"${d.name}"`).join(", ")}`);
          let patched = 0;

          const stripParens = (s: string) => s.replace(/\s*\(.*?\)\s*/g, " ").trim().toLowerCase();
          const tokenize = (s: string) => s.toLowerCase().split(/[\s\-()&,]+/).filter(t => t.length > 2);

          function scoreDivisionMatch(segName: string, divName: string): number {
            const sLower = segName.toLowerCase().trim();
            const dLower = divName.toLowerCase().trim();
            if (dLower === sLower) return 100;
            const dStripped = stripParens(divName);
            const sStripped = stripParens(segName);
            if (dStripped === sStripped) return 95;
            if (dStripped.startsWith(sStripped) || sStripped.startsWith(dStripped)) return 80;
            const sTokens = tokenize(segName);
            const dTokens = tokenize(divName);
            const overlap = sTokens.filter(st => dTokens.some(dt => dt.includes(st) || st.includes(dt)));
            if (overlap.length === 0) return 0;
            const ratio = overlap.length / Math.max(sTokens.length, 1);
            return Math.round(ratio * 70);
          }

          for (const seg of segmentExtraction.segmentFinancials) {
            const sName = (seg.divisionName || "").trim();
            if (!sName || sName.length < 3) continue;
            const segRevStr = (seg.revenue || "").toString().toLowerCase().trim();
            const badRevValues = ["data not available in provided text", "n/a", "tbd", "not available", "not disclosed", "not reported", "unknown", "0", "€0", "$0", "null", "none", "pending", "data pending", "not specified"];
            if (!segRevStr || badRevValues.some(bad => segRevStr.includes(bad))) {
              console.log(`[Research] Skipping segment "${sName}" — no usable revenue: "${seg.revenue}"`);
              continue;
            }

            let bestDiv: typeof mergedDivisions[0] | null = null;
            let bestScore = 0;
            for (const d of mergedDivisions) {
              let score = scoreDivisionMatch(sName, d.name);
              const dRevLower = (d.revenue || "").toString().toLowerCase().trim();
              const dNeedsRev = !dRevLower || dRevLower === "tbd" || dRevLower === "n/a" || dRevLower === "0" || dRevLower === "€0" || dRevLower === "$0" || dRevLower === "unknown" || dRevLower === "null";
              if (dNeedsRev && score >= 30) score += 15;
              if (score > bestScore) {
                bestScore = score;
                bestDiv = d;
              }
            }

            if (bestDiv && bestScore >= 30) {
              const revLower = (bestDiv.revenue || "").toString().toLowerCase().trim();
              const needsRevenue = !revLower || revLower === "tbd" || revLower === "n/a" || revLower === "0" || revLower === "€0" || revLower === "$0" || revLower === "unknown"
                || revLower === "null" || revLower === "pending" || revLower === "data pending";
              console.log(`[Research] Segment "${sName}" best-matched div "${bestDiv.name}" (score=${bestScore}) — revenue="${bestDiv.revenue}" needsRevenue=${needsRevenue} segRevenue="${seg.revenue}"`);
              if (needsRevenue && seg.revenue) {
                console.log(`[Research] 📊 Patching "${bestDiv.name}" revenue: ${bestDiv.revenue} → ${seg.revenue} (from annual report)`);
                bestDiv.revenue = seg.revenue;
                if (seg.revenueLastYear) bestDiv.revenueLastYear = seg.revenueLastYear;
                if (seg.yoyChange) bestDiv.yoyChange = seg.yoyChange;
                patched++;
              }
            } else {
              console.log(`[Research] ⚠ Segment "${sName}" did NOT match any division (best score=${bestScore})`);
            }
          }
          console.log(`[Research] ✅ Patched ${patched}/${divisionsNeedingFinancials.length} divisions with annual report financial data`);
        } else {
          console.log(`[Research] Annual report PDF did not yield structured segment financials`);
        }
      } else {
        console.log(`[Research] No annual report PDF text available — division financials remain as-is`);
      }
    } catch (err: any) {
      console.error(`[Research] Annual report financial fallback failed (non-fatal): ${err.message}`);
    }
  } else {
    console.log(`[Research] ✅ All ${mergedDivisions.length} divisions have revenue data — no annual report fallback needed`);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // PHASE 3: TARGETED PERPLEXITY ENRICHMENT — fill gaps with specific queries
  // After Haiku extraction + PDF fallback, check what's still missing and
  // ask Perplexity specifically about those gaps (division revenues, heads, CFO)
  // ═══════════════════════════════════════════════════════════════════════
  const currentCeo = isRealName(q8_crossref?.ceo) ? q8_crossref.ceo : (isRealName(basics?.ceo) ? basics.ceo : "Unknown");
  const currentCfo = isRealName(q8_crossref?.cfo) ? q8_crossref.cfo : (isRealName(basics?.cfo) ? basics.cfo : "Unknown");

  try {
    console.log("[Research] Phase 3: Targeted Perplexity enrichment for remaining gaps...");
    await finding("source", "Targeted Enrichment", "Checking for data gaps to fill...", "🔍");

    const enrichmentResult = await enrichDivisionGaps(
      companyName,
      mergedDivisions.map(d => ({ name: d.name, revenue: d.revenue, head: d.head })),
      currentCfo,
      fmpWebsite,
      basics?.industry,
      basics?.headquarters?.split(",").pop()?.trim()
    );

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
- If nothing useful was found for a division, omit it from the array`, "perplexity-enrichment-parse", 3000);

      if (enrichParse?.divisionUpdates?.length > 0) {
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
  const finalCfo = isRealName(q8_crossref?.cfo) ? q8_crossref.cfo : (isRealName(basics?.cfo) ? basics.cfo : "Unknown");
  const significantGaps = stillNeedingRevenue.length >= 2 || (stillNeedingHeads.length >= 3 && finalCfo === "Unknown");

  if (significantGaps) {
    try {
      console.log(`[Research] Phase 4: Sonnet validation — ${stillNeedingRevenue.length} divisions still missing revenue, ${stillNeedingHeads.length} missing heads, CFO=${finalCfo}`);
      await finding("source", "Deep AI Validation", "Running comprehensive analysis for remaining gaps...", "🧠");

      const sonnetResponse = await anthropic.messages.create({
        model: "claude-sonnet-4-5",
        max_tokens: 6000,
        messages: [{
          role: "user",
          content: `You are an expert corporate analyst validating extracted data for "${companyName}".

ALL RESEARCH DATA COLLECTED:
${researchData.substring(0, 30000)}

CURRENT EXTRACTED DATA (needs validation):
- Company: ${companyName}
- Industry: ${basics?.industry || "Unknown"}
- CEO: ${currentCeo}
- CFO: ${finalCfo}
- Revenue: ${basics?.revenue || "Unknown"}
- Divisions:
${mergedDivisions.map((d, i) => `  ${i + 1}. "${d.name}" — Revenue: ${d.revenue || "TBD"}, Head: ${d.head || "TBD"}`).join("\n")}

GAPS TO FILL:
${stillNeedingRevenue.length > 0 ? `- ${stillNeedingRevenue.length} divisions missing revenue: ${stillNeedingRevenue.map(d => d.name).join(", ")}` : "- All divisions have revenue ✓"}
${stillNeedingHeads.length > 0 ? `- ${stillNeedingHeads.length} divisions missing real heads: ${stillNeedingHeads.map(d => `${d.name} (${d.head})`).join(", ")}` : "- All division heads identified ✓"}
${finalCfo === "Unknown" ? "- CFO not identified" : `- CFO identified: ${finalCfo} ✓`}

TASK: Re-read ALL the research data above carefully. The data was already gathered from multiple sources (EDGAR, FMP, Perplexity, company website, annual reports). Look for:
1. Revenue figures that were mentioned in the research but not properly extracted
2. Executive names that appear in the research context but were missed during extraction
3. The CFO name if mentioned anywhere in the data

Return ONLY valid JSON:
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
- If you cannot find data for a gap, omit it from the response`
        }],
      });

      const sonnetText = sonnetResponse.content[0]?.type === "text" ? sonnetResponse.content[0].text : "";
      const jsonMatch = sonnetText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const sonnetParsed = JSON.parse(jsonMatch[0]);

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

          if (sonnetParsed.dataQualityNotes?.length > 0) {
            console.log(`[Sonnet] Data quality notes: ${sonnetParsed.dataQualityNotes.join("; ")}`);
          }
        } catch (parseErr: any) {
          console.warn(`[Sonnet] Failed to parse validation response: ${parseErr.message}`);
        }
      }
    } catch (err: any) {
      console.error(`[Research] Sonnet validation failed (non-fatal): ${err.message}`);
    }
  } else {
    console.log(`[Research] Phase 4: Sonnet validation skipped — gaps within acceptable threshold`);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // DATA QUALITY SCORE — measure completeness before assembling facts
  // ═══════════════════════════════════════════════════════════════════════
  const totalFields = mergedDivisions.length * 3 + 3;
  let filledFields = 0;
  for (const d of mergedDivisions) {
    if (isRealName(d.revenue) && d.revenue !== "TBD") filledFields++;
    if (isRealName(d.head) && !d.head.includes("(Group)")) filledFields++;
    if (isRealName(d.description)) filledFields++;
  }
  const postEnrichCeo = isRealName(q8_crossref?.ceo) ? q8_crossref.ceo : (isRealName(basics?.ceo) ? basics.ceo : "Unknown");
  const postEnrichCfo = isRealName(q8_crossref?.cfo) ? q8_crossref.cfo : (isRealName(basics?.cfo) ? basics.cfo : "Unknown");
  if (postEnrichCeo !== "Unknown") filledFields++;
  if (postEnrichCfo !== "Unknown") filledFields++;
  if (isRealName(basics?.revenue)) filledFields++;
  const dataQualityScore = Math.round((filledFields / totalFields) * 100);
  console.log(`[Research] 📊 Data Quality Score: ${dataQualityScore}% (${filledFields}/${totalFields} fields populated)`);
  await finding("extraction", "Data Quality Score", `${dataQualityScore}% complete (${filledFields}/${totalFields} fields)`, dataQualityScore >= 80 ? "✅" : dataQualityScore >= 50 ? "⚠️" : "❌");

  const facts = {
    companyName: cleanValue(basics?.companyName, companyName),
    industry: cleanValue(basics?.industry, "Unknown"),
    ticker: basics?.ticker || null,
    headquarters: cleanValue(basics?.headquarters),
    ceo: isRealName(q8_crossref?.ceo) ? q8_crossref.ceo : (isRealName(basics?.ceo) ? basics.ceo : "Unknown"),
    cfo: isRealName(q8_crossref?.cfo) ? q8_crossref.cfo : (isRealName(basics?.cfo) ? basics.cfo : "Unknown"),
    cro: isRealName(q8_crossref?.cro) ? q8_crossref.cro : (isRealName(basics?.cro) ? basics.cro : null),
    employees: basics?.employees || 0,
    revenue: cleanValue(basics?.revenue, "Unknown"),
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
  console.log(`[Research] Extracted ${divs.length} divisions with ${divs.filter(d => d.head && d.head !== "TBD").length} identified heads`);
  console.log(`[Research] Divisions: ${divs.map(d => `${d.name} (${d.head})`).join(", ")}`);

  // Q9: Extract/infer transformation projects — 3-tier: real (Perplexity) → inferred (report) → templates
  const divNamesForQ9 = divs.map(d => d.name).join(", ");
  const hasProjectsResearch = !!perplexityProjectsContext;
  const strategicPlanName = facts.strategicPlan?.name || "";
  const strategicPillars = facts.strategicPlan?.pillars?.map((p: any) => p.name).join(", ") || "";

  const q9_projects = await callFormatter(`${baseContext}

You must generate 12-15 transformation projects for ${facts.companyName}.

Use this priority order to find or create projects:

**TIER 1 — REAL PROJECTS (highest priority)**
${hasProjectsResearch
  ? "The PERPLEXITY PROJECTS RESEARCH section lists REAL projects found from public sources. Use their EXACT names and details."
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
- Every division must have at least 1 project assigned to it
- Budget should be proportional to company revenue (typically 0.05%-0.5% of revenue per project)
- Include 2-3 specific features/workstreams per project
- Each project MUST have a source field explaining where it came from

Return JSON:
{"projects":[{"name":"Project Name","description":"What this project does (under 80 chars)","budget":"15.5","priority":"critical|high|medium","division":"closest division name","features":["Feature 1","Feature 2"],"source":"press release / annual report / inferred from strategic plan / industry-typical"}]}

Return exactly 12-15 projects. Budget in millions (number only, no currency symbol).`, "report-projects", 8000);

  const rawReportProjects = q9_projects?.projects || [];
  if (rawReportProjects.length > 0) {
    await finding("extraction", "Transformation Projects", `${rawReportProjects.length} projects identified`, "📋");
  }
  const validReportProjects = rawReportProjects
    .filter((p: any) => p?.name && typeof p.name === "string" && p.name.length > 3 && p?.description && typeof p.description === "string")
    .map((p: any) => {
      const budgetStr = p.budget ? String(p.budget).replace(/[€$£,\s]/g, "") : undefined;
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
  const generatedSafe = generateSafeHierarchy(divs);

  const projectSummary = generatedProjects.slice(0, 10).map(p => `${p.name} (${p.divisionId}, budget: ${p.budgetTotal}${p.budgetUnit})`).join("; ");
  const artSummary = generatedSafe.arts.map(a => `${a.name} (id: ${a.id}, vsId: ${a.valueStreamId})`).join("; ");
  const vsSummary = generatedSafe.valueStreams.map(vs => `${vs.name} (id: ${vs.id}, portfolioId: ${vs.portfolioId})`).join("; ");
  const portfolioSummary = generatedPortfolios.map(p => `${p.name} (id: ${p.id})`).join("; ");
  const hasSustainability = !!(facts.sustainabilityData?.esgRating || facts.sustainabilityData?.carbonTargets?.length || facts.sustainabilityData?.climateMetrics?.length);

  const companyFacts = `Company: ${facts.companyName}, Industry: ${facts.industry}, Revenue: ${facts.revenue}, Employees: ${facts.employees}, CEO: ${facts.ceo}, CFO: ${facts.cfo}, HQ: ${facts.headquarters}, Currency: ${facts.currency}`;
  const govResearchOnly = perplexityGovernanceContext ? `--- GOVERNANCE RESEARCH ---\n${perplexityGovernanceContext}` : "";
  const finResearchOnly = perplexityFinancialContext ? `--- FINANCIAL RESEARCH ---\n${perplexityFinancialContext}` : "";

  // Q10: Governance + OKRs — use only governance research, not full context
  console.log(`[Research] Step 3a: Q10 governance/OKR...`);
  const q10_govOkr = await callFormatter(`You are a data formatter. Return ONLY valid JSON.
${companyFacts}
Divisions: ${divNamesForQ9}
${strategicPlanName ? `Strategic plan: "${strategicPlanName}"` : ""}
${govResearchOnly}

Extract GOVERNANCE and COMPANY-LEVEL OKR data.

**GOVERNANCE**: Board size, independent directors, committees, compliance frameworks (DORA, Solvency II, GDPR etc), external auditor, risk framework, 5-8 compliance monitoring items.
**OKRs**: 4-6 company-level objectives with 2-3 key results each, real targets, current/target values, C-suite owners.

Return JSON:
{"governance":{"boardSize":12,"independentDirectors":8,"committees":["Audit","Risk","Remuneration"],"complianceFrameworks":["Solvency II","DORA","GDPR"],"externalAuditor":"PwC","auditOpinion":"unqualified","riskFramework":"Three Lines of Defense","complianceItems":[{"name":"DORA Compliance","status":"in-progress","description":"Implementation","dueDate":"2025-01-17","agentOwner":"governance"}]},"okrs":[{"objective":"Achieve 15% ROE","owner":"CEO Name","priority":"critical","keyResults":[{"description":"Improve combined ratio","metricName":"Combined Ratio","currentValue":"94.5","targetValue":"92.0","unit":"%","dataSource":"Annual Report"}],"fiscalYear":"2025","dataSource":"Strategic Plan"}]}`, "governance-okr", 6000);
  const safeGovOkr = q10_govOkr && typeof q10_govOkr === "object" ? q10_govOkr : null;
  console.log(`[Research] Q10 governance/OKR: ${safeGovOkr ? "extracted" : "failed"}`);
  if (safeGovOkr?.governance) {
    const gov = safeGovOkr.governance;
    const govDetails = [];
    if (gov.boardSize) govDetails.push(`Board: ${gov.boardSize} members`);
    if (gov.complianceFrameworks?.length) govDetails.push(gov.complianceFrameworks.join(", "));
    if (gov.externalAuditor) govDetails.push(`Auditor: ${gov.externalAuditor}`);
    await finding("extraction", "Governance", govDetails.join(" · ") || "Governance data extracted", "⚖️");
  }
  if (safeGovOkr?.okrs?.length) {
    await finding("extraction", "OKRs", `${safeGovOkr.okrs.length} company-level objectives identified`, "🎯");
  }

  // Q11: OCM data — use only governance research
  console.log(`[Research] Step 3b: Q11 OCM...`);
  const q11_ocm = await callFormatter(`You are a data formatter. Return ONLY valid JSON.
${companyFacts}
Divisions: ${divNamesForQ9}
${govResearchOnly}

Extract OCM data: change readiness (high/medium/low), employee engagement score, 3-5 training programs, 4-6 adoption metrics, 4-6 stakeholder groups, 4-5 communication plan items. Infer from industry norms if not in research.

Return JSON:
{"changeReadiness":"medium","employeeEngagement":"76%","trainingPrograms":[{"name":"Digital Skills Academy","scale":"5000 employees","budget":"2.5","status":"active"}],"adoptionMetrics":[{"name":"Digital Channel Adoption","currentValue":"62","targetValue":"85","unit":"%"}],"stakeholderGroups":[{"name":"Senior Leadership","impact":"high","readiness":"high","strategy":"Executive briefings"}],"communicationPlan":[{"audience":"All Employees","channel":"Town Hall","frequency":"Monthly","owner":"CHRO"}]}`, "ocm-data", 6000);
  const safeOcm = q11_ocm && typeof q11_ocm === "object" ? q11_ocm : null;
  console.log(`[Research] Q11 OCM: ${safeOcm ? "extracted" : "failed"}`);

  // Q12: Rich alerts — use financial research + company facts
  console.log(`[Research] Step 3c: Q12 rich alerts...`);
  const q12_richAlerts = await callFormatter(`You are a data formatter. Return ONLY valid JSON.
${companyFacts}
Divisions: ${divNamesForQ9}
Projects: ${projectSummary}
${finResearchOnly}

Generate 6-8 executive-level AI alerts. Each: title, message (2-3 sentences with metrics), severity, category, metadata with type/metric/value/prediction/recommendation/targetPersona/division/confidence/actions/notifications.
Mix: 2 anomaly, 2 prediction, 2 recommendation, 1-2 threshold. Severities: 2 high, 2-3 medium, 2-3 low/info.

Return JSON:
{"alerts":[{"title":"Alert Title","message":"Message with metrics","severity":"high","category":"risk","source":"source","sourceEntityType":"division","sourceEntityId":"div-slug","metadata":{"type":"anomaly","metric":"Metric","value":"current vs target","prediction":"Timeline prediction","recommendation":"Action steps","targetPersona":"CEO - Name","division":"Division","confidence":88,"actions":[{"label":"Action","type":"primary"},{"label":"Secondary","type":"secondary"}],"notifications":[{"label":"Send to CEO","recipient":"Name","channel":"email"}]}}]}`, "rich-alerts", 8000);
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
{"benchmarks":[{"benchmarkKey":"competitor-slug-metric","name":"Competitor - Metric","value":22.5,"unit":"%","category":"financial","industry":"${facts.industry}","source":"Annual Reports 2024","year":2024}]}`, "competitor-benchmarks", 6000);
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

Generate 8-12 Portfolio Epics (map to portfolio/value stream IDs above, WSJF 10-40, hypothesis, MVP, cost/benefit in ${facts.currency}, T-shirt size, progress %) and 4-6 Program Increments (reference ART IDs above, PI numbers, dates, committed/delivered points, predictability %).

Return JSON:
{"epics":[{"id":"epic-slug","portfolioId":"from-list","valueStreamId":"from-list","name":"Epic Name","description":"Description","type":"business","status":"implementing","owner":"Name","hypothesis":"If we...then...","expectedOutcome":"Outcome","acceptanceCriteria":"Criteria","estimatedSize":"L","wsjfScore":"28","mvp":"MVP definition","estimatedCost":"12","estimatedBenefit":"45","budgetUnit":"${facts.currency === "EUR" ? "€M" : "$M"}","targetPi":"PI 25.3","actualPi":"PI 25.2","progress":"42"}],"programIncrements":[{"id":"pi-slug","artId":"from-list","name":"PI 25.1 - Theme","description":"Description","piNumber":"25.1","startDate":"2025-01-15","endDate":"2025-03-26","status":"executing","committedPoints":"280","deliveredPoints":"265","predictability":"95","businessValue":"85"}]}`, "epics-pis", 8000);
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
    companyOkrs: Array.isArray(safeGovOkr?.okrs) ? safeGovOkr.okrs.filter((o: any) => o?.objective && typeof o.objective === "string") : [],
    governanceData: safeGovOkr?.governance && typeof safeGovOkr.governance === "object" ? safeGovOkr.governance : undefined,
    ocmData: safeOcm || undefined,
    epicsData: safeEpics,
    programIncrementsData: safePIs,
    richAlerts: safeRichAlerts,
    competitorBenchmarks: safeCompetitorBenchmarks,
    dataSources: sourcesList,
  };

  result.projectFinancials = generateProjectFinancials(result.projects, facts.currency || "EUR");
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

  if (perplexityFinancialData) {
    for (const src of perplexityFinancialData.sources) {
      if (!result.dataSources.includes(src)) {
        result.dataSources.push(src);
      }
    }
  }

  if (perplexityProjectsData) {
    for (const src of perplexityProjectsData.sources) {
      if (!result.dataSources.includes(src)) {
        result.dataSources.push(src);
      }
    }
  }

  if (perplexityGovernanceData) {
    for (const src of perplexityGovernanceData.sources) {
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
    perplexityAvailable: !!perplexityData || !!perplexityFinancialData || !!perplexityProjectsData || !!perplexityGovernanceData,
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
  let taskCount = 0;

  await db.transaction(async (tx) => {
    console.log(`[ApplyWhiteLabel] Clearing ALL config-scoped data before applying "${research.companyName}" (${configId})...`);
    await tx.delete(interventions);
    await tx.delete(keyResultsTable);
    await tx.delete(okrsTable);
    await tx.delete(dependencies);
    await tx.delete(tasks);
    await tx.delete(stories);
    await tx.delete(features);
    await tx.delete(milestones);
    await tx.delete(resources);
    await tx.delete(projectFinancials);
    await tx.delete(projectMetricsTable);
    await tx.delete(projectsTable);
    await tx.delete(sprints);
    await tx.delete(programIncrements);
    await tx.delete(epics);
    await tx.delete(teams);
    await tx.delete(arts);
    await tx.delete(valueStreams);
    await tx.delete(strategicThemes);
    await tx.delete(portfolios);
    await tx.delete(divisionKpis);
    await tx.delete(divisionOkrs);
    await tx.delete(divisionRisks);
    await tx.delete(divisions);
    await tx.delete(companyOverview);
    await tx.delete(climateMetrics);
    await tx.delete(enterpriseRisks);
    await tx.delete(enterpriseRiskCategories);
    await tx.delete(alerts);
    await tx.delete(benchmarks);
    console.log(`[ApplyWhiteLabel] All old data cleared. Inserting fresh data for "${research.companyName}"...`);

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

    const divisionIdMap: Record<string, string> = {};
    for (const div of research.divisions) {
      const scopedDivId = `${configId}-${div.id}`;
      divisionIdMap[div.id] = scopedDivId;
      const parseRevenueToMillions = (rev?: string): number | null => {
        if (!rev || rev === "TBD") return null;
        const cleaned = rev.replace(/[€$£¥,\s]/g, "");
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

      await tx.insert(divisions).values({
        id: scopedDivId,
        configId,
        name: div.name,
        ceo: div.head,
        profit2024: parseRevenueToMillions(div.revenue),
        profit2023: parseRevenueToMillions(div.revenueLastYear),
        changePercent: parseChangePercent(div.yoyChange),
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
                status: "in-progress",
                storyPoints: story.storyPoints || "5",
                sprint: story.sprint || null,
                acceptanceCriteria: story.acceptanceCriteria ? JSON.stringify(story.acceptanceCriteria) : null,
              }).onConflictDoNothing();

              if (story.tasks && story.tasks.length > 0) {
                for (let ti = 0; ti < story.tasks.length; ti++) {
                  const task = story.tasks[ti];
                  await tx.insert(tasks).values({
                    id: `${storyId}-task-${ti + 1}`,
                    storyId: storyId,
                    featureId: featureId,
                    projectId: projectId,
                    name: String(task.name).substring(0, 200),
                    description: String(task.description).substring(0, 500),
                    status: "todo",
                    effortHours: task.effortHours || "8",
                    assignee: task.assignee || null,
                    skills: task.skills || null,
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

    // T003: Strategic themes from strategic plan pillars
    let strategicThemeCount = 0;
    if (research.strategicPlan?.pillars && research.strategicPlan.pillars.length > 0) {
      const firstPortfolioId = Object.values(portfolioIdMap)[0] || null;
      for (let si = 0; si < research.strategicPlan.pillars.length; si++) {
        const pillar = research.strategicPlan.pillars[si];
        const themeId = `${configId}-theme-${si + 1}`;
        await tx.insert(strategicThemes).values({
          id: themeId,
          portfolioId: firstPortfolioId,
          name: pillar.name,
          description: pillar.description + (pillar.targets?.length ? ` | Targets: ${pillar.targets.join("; ")}` : ""),
          timeHorizon: research.strategicPlan.period?.includes("5") ? "5-year" : research.strategicPlan.period?.includes("1") ? "1-year" : "3-year",
          budgetAllocation: String(Math.round(100 / research.strategicPlan.pillars.length)),
          status: "active",
          configId,
        }).onConflictDoNothing();
        strategicThemeCount++;
      }
      console.log(`[WhiteLabel] Inserted ${strategicThemeCount} strategic themes from "${research.strategicPlan.name}"`);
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
    const benchmarkDefs = [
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

      const baseMetrics = [
        { key: "spi", name: "Schedule Performance Index", value: (0.88 + Math.random() * 0.2).toFixed(2), threshold: "0.90", critical: "0.80", direction: "higher_is_better", unit: "decimal", agent: "planning" },
        { key: "cpi", name: "Cost Performance Index", value: (0.85 + Math.random() * 0.2).toFixed(2), threshold: "0.90", critical: "0.80", direction: "higher_is_better", unit: "decimal", agent: "finops" },
        { key: "change_adoption", name: "Change Adoption Rate", value: (55 + Math.random() * 30).toFixed(0), threshold: "60", critical: "40", direction: "higher_is_better", unit: "percentage", agent: "ocm" },
        { key: "sprint_velocity", name: "Sprint Velocity", value: (25 + Math.random() * 20).toFixed(0), threshold: "20", critical: "15", direction: "higher_is_better", unit: "points", agent: "planning" },
      ];

      for (const m of baseMetrics) {
        await tx.insert(projectMetricsTable).values({
          projectId: scopedProjectId,
          projectName: proj.name,
          metricKey: m.key,
          metricName: m.name,
          currentValue: m.value,
          threshold: m.threshold,
          criticalThreshold: m.critical,
          direction: m.direction,
          unit: m.unit,
          agentOwner: m.agent,
          configId,
        }).onConflictDoNothing();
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
        await tx.insert(okrsTable).values({
          id: okrId,
          objective: String(okr.objective).substring(0, 500),
          owner: okr.owner ? String(okr.owner).substring(0, 100) : null,
          strategicPriority: ["critical", "high", "medium"].includes(okr.priority) ? okr.priority : "high",
          overallProgress: "0",
          status: "active",
          dataSource: okr.dataSource ? String(okr.dataSource).substring(0, 200) : `AI Research for ${research.companyName}`,
          fiscalYear: okr.fiscalYear || research.fiscalYear,
          configId,
        }).onConflictDoNothing();
        companyOkrCount++;

        if (Array.isArray(okr.keyResults)) {
          for (let kri = 0; kri < okr.keyResults.length; kri++) {
            const kr = okr.keyResults[kri];
            if (!kr?.description || typeof kr.description !== "string") continue;
            await tx.insert(keyResultsTable).values({
              id: `${okrId}-kr-${kri + 1}`,
              okrId: okrId,
              description: String(kr.description).substring(0, 500),
              metricName: kr.metricName ? String(kr.metricName).substring(0, 100) : null,
              currentValue: kr.currentValue ? String(kr.currentValue) : null,
              targetValue: kr.targetValue ? String(kr.targetValue) : null,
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
          budgetUnit: epic.budgetUnit || (research.currency === "EUR" ? "€M" : research.currency === "GBP" ? "£M" : "$M"),
          targetPi: epic.targetPi || null,
          actualPi: epic.actualPi || null,
          progress: epic.progress || "0",
          configId,
        }).onConflictDoNothing();
        epicCount++;
      }
    }
    console.log(`[WhiteLabel] Inserted ${epicCount} epics`);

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
        await tx.insert(programIncrements).values({
          id: piId,
          artId: artId || null,
          name: String(pi.name).substring(0, 200),
          description: pi.description ? String(pi.description).substring(0, 500) : null,
          piNumber: pi.piNumber || null,
          startDate: startDate,
          endDate: endDate,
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

    // ── T003: VRO metrics — seed global metrics with ON CONFLICT DO NOTHING ──
    const vroMetricDefs = [
      { key: `dash-${configId}-current-roi`, label: "Current ROI", value: (12 + Math.random() * 8).toFixed(1), unit: "%", color: "text-emerald-500", category: "vro", sortOrder: 1 },
      { key: `dash-${configId}-net-present-value`, label: "Net Present Value", value: (45 + Math.random() * 30).toFixed(0), unit: "M", color: "text-blue-500", category: "vro", sortOrder: 2 },
      { key: `dash-${configId}-payback-period`, label: "Payback Period", value: (2.5 + Math.random() * 1.5).toFixed(1), unit: "years", color: "text-amber-500", category: "vro", sortOrder: 3 },
      { key: `dash-${configId}-cost-avoidance`, label: "Cost Avoidance", value: (18 + Math.random() * 12).toFixed(0), unit: "M", color: "text-purple-500", category: "vro", sortOrder: 4 },
      { key: `dash-${configId}-value-leakage`, label: "Value Leakage", value: (3 + Math.random() * 4).toFixed(1), unit: "%", color: "text-red-500", category: "vro", sortOrder: 5 },
      { key: `dash-${configId}-benefit-realization`, label: "Benefit Realization", value: (72 + Math.random() * 18).toFixed(0), unit: "%", color: "text-green-500", category: "vro", sortOrder: 6 },
      { key: `dash-${configId}-portfolio-velocity`, label: "Portfolio Velocity", value: (85 + Math.random() * 10).toFixed(0), unit: "pts/PI", color: "text-indigo-500", category: "pmo", sortOrder: 7 },
      { key: `dash-${configId}-resource-utilization`, label: "Resource Utilization", value: (78 + Math.random() * 12).toFixed(0), unit: "%", color: "text-cyan-500", category: "pmo", sortOrder: 8 },
    ];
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
      }).onConflictDoNothing();
    }
    console.log(`[WhiteLabel] Inserted ${vroMetricDefs.length} VRO metrics`);

    // ── T003: Notifications — initial onboarding notifications ──
    const notificationEntries = [
      { type: "info", title: "Dashboard Initialized", message: `${research.companyName} transformation dashboard is now live with ${research.divisions.length} divisions and ${research.projects.length} projects.`, severity: "info", source: "system" },
      { type: "success", title: "Data Sources Verified", message: `${research.dataSources?.length || 0} data sources verified during onboarding. All research citations preserved for audit trail.`, severity: "info", source: "system" },
      { type: "warning", title: "Review Generated Data", message: `AI-generated content should be reviewed by domain experts before operational use. Check epics, alerts, and competitor benchmarks.`, severity: "warning", source: "system" },
      { type: "info", title: "Agent Network Active", message: `${6} AI agents are now monitoring your transformation portfolio. Initial scanning complete.`, severity: "info", source: "agent" },
    ];
    for (const n of notificationEntries) {
      await tx.insert(notifications).values({
        type: n.type,
        title: n.title,
        message: n.message,
        severity: n.severity,
        source: n.source,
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
      await tx.insert(agentTaskQueue).values(ate).onConflictDoNothing();
    }
    console.log(`[WhiteLabel] Inserted ${agentTaskEntries.length} agent task queue entries`);

    // ── T003: Agent Activity Log — initial scanning log entries ──
    const activityEntries = [
      { eventType: "detection", primaryAgentId: "system", primaryAgentName: "System Orchestrator", summary: `White-label onboarding initiated for ${research.companyName}. ${research.dataSources?.length || 0} data sources processed.` },
      { eventType: "autonomous_action", primaryAgentId: "finops", primaryAgentName: "FinOps Agent", summary: `Financial baseline established: Revenue ${research.revenue} (${research.currency}). ${research.projects.length} project budgets seeded.` },
      { eventType: "autonomous_action", primaryAgentId: "planning", primaryAgentName: "Planning Agent", summary: `SAFe hierarchy initialized: ${epicCount} epics, ${piCount} PIs, ${sprintCount} sprints, ${taskCount} tasks created.` },
      { eventType: "autonomous_action", primaryAgentId: "governance", primaryAgentName: "Governance Agent", summary: `Governance profile loaded. ${research.governanceData?.complianceFrameworks?.length || 0} compliance frameworks, ${research.governanceData?.committees?.length || 0} board committees tracked.` },
      { eventType: "autonomous_action", primaryAgentId: "ocm", primaryAgentName: "OCM Agent", summary: `Change readiness: ${research.ocmData?.changeReadiness || "not assessed"}. ${research.ocmData?.trainingPrograms?.length || 0} training programs, ${research.ocmData?.stakeholderGroups?.length || 0} stakeholder groups mapped.` },
      { eventType: "agent_to_agent", primaryAgentId: "tmo", primaryAgentName: "TMO Agent", secondaryAgentId: "finops", secondaryAgentName: "FinOps Agent", summary: `Cross-agent coordination: TMO requested FinOps budget validation for ${research.projects.length} projects.` },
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
      }).onConflictDoNothing();
    }
    console.log(`[WhiteLabel] Inserted ${activityEntries.length} agent activity log entries`);

    // T004: Clean up prior agent memory entries for this config (scoped via metadata JSON)
    await tx.delete(agentMemory).where(
      sql`${agentMemory.metadata}::text LIKE ${'%"configId":"' + configId + '"%'}`
    );

    // T004: Agent memory entries for governance/OCM/OKR agents
    const agentMemoryEntries = [
      {
        agentId: "governance",
        memoryType: "insight",
        targetType: "company",
        targetName: research.companyName,
        content: `Initial governance profile: ${research.governanceData?.complianceFrameworks?.join(", ") || "No frameworks identified"}. Board: ${research.governanceData?.boardSize || "N/A"} members (${research.governanceData?.independentDirectors || "N/A"} independent). External auditor: ${research.governanceData?.externalAuditor || "Not disclosed"}.`,
        confidence: "0.80",
        metadata: JSON.stringify({ source: "white-label-research", configId }),
      },
      {
        agentId: "ocm",
        memoryType: "insight",
        targetType: "company",
        targetName: research.companyName,
        content: `Initial OCM baseline: Change readiness="${research.ocmData?.changeReadiness || "unknown"}". Employee engagement: ${research.ocmData?.employeeEngagement || "N/A"}. ${research.ocmData?.trainingPrograms?.length || 0} training programs, ${research.ocmData?.stakeholderGroups?.length || 0} stakeholder groups mapped.`,
        confidence: "0.75",
        metadata: JSON.stringify({ source: "white-label-research", configId }),
      },
      {
        agentId: "okr",
        memoryType: "insight",
        targetType: "company",
        targetName: research.companyName,
        content: `Initial OKR set: ${research.companyOkrs?.length || 0} company-level objectives extracted. Strategic plan: "${research.strategicPlan?.name || "N/A"}" (${research.strategicPlan?.period || "N/A"}). ${research.strategicPlan?.pillars?.length || 0} strategic pillars mapped to themes.`,
        confidence: "0.80",
        metadata: JSON.stringify({ source: "white-label-research", configId }),
      },
      {
        agentId: "finops",
        memoryType: "insight",
        targetType: "company",
        targetName: research.companyName,
        content: `Financial baseline: Revenue ${research.revenue} (${research.currency}). ${research.projects.length} projects with total budgets. ESG score: ${research.fmpData?.esgScore || "N/A"}. Industry: ${research.industry}.`,
        confidence: "0.85",
        metadata: JSON.stringify({ source: "white-label-research", configId }),
      },
    ];

    for (const entry of agentMemoryEntries) {
      await tx.insert(agentMemory).values(entry).onConflictDoNothing();
    }
    console.log(`[WhiteLabel] Inserted ${agentMemoryEntries.length} agent memory entries`);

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

  const epicTotal = research.epicsData?.length || 0;
  const piTotal = research.programIncrementsData?.length || 0;
  const richAlertTotal = research.richAlerts?.length || 0;
  const compBenchTotal = research.competitorBenchmarks?.length || 0;

  return {
    success: true,
    summary: `Successfully applied white-label configuration for ${research.companyName}. Created ${research.divisions.length} divisions, ${kpiCount} KPIs, ${okrCount} division OKRs, ${riskCount} division risks, ${research.projects.length} projects with features/stories/${taskCount} tasks, ${portfolioCount} portfolios, ${vsCount} value streams, ${artTotal} ARTs, ${teamTotal} teams, ${epicTotal} epics, ${piTotal} PIs, ${finCount} project financials, ${resCount} resources, ${msCount} milestones, ${intvCount} interventions, ${richAlertTotal} rich alerts, ${compBenchTotal} competitor benchmarks, ${research.companyOkrs?.length || 0} company OKRs, ${research.governanceData ? "governance data" : "no governance data"}, ${research.ocmData ? "OCM data" : "no OCM data"}, VRO metrics, notifications, agent task queue, and agent activity logs.`,
  };
}

export async function deleteWhiteLabelConfig(configId: string): Promise<{ success: boolean; message: string }> {
  const configs = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (configs.length === 0) throw new Error("Config not found");

  const companyName = configs[0].companyName;
  console.log(`[WhiteLabel] Deleting config "${companyName}" (${configId}) and all associated data...`);

  await db.transaction(async (tx) => {
    const cfgFilter = (table: any) => eq(table.configId, configId);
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
    await tx.delete(agentMemory).where(
      sql`${agentMemory.metadata}::text LIKE ${'%"configId":"' + configId + '"%'}`
    );
    await tx.delete(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  });

  invalidateConfigCache();
  console.log(`[WhiteLabel] Deleted config "${companyName}" (${configId}) and all associated data`);

  return {
    success: true,
    message: `Deleted "${companyName}" and all associated dashboard data`,
  };
}
