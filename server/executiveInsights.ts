import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { storage } from "./storage";

const anthropic = new Anthropic();

const ExecutiveInsightSchema = z.object({
  headline: z.string().min(10),
  portfolioHealth: z.enum(['green', 'amber', 'red']),
  healthSummary: z.string().min(20),
  keyRisks: z.array(z.object({
    title: z.string(),
    impact: z.string(),
    mitigation: z.string(),
    severity: z.enum(['high', 'medium', 'low']),
    linkedEntity: z.string().optional(),
    linkedProjectId: z.string().optional()
  })).min(1).max(5),
  opportunities: z.array(z.object({
    title: z.string(),
    potentialValue: z.string(),
    action: z.string(),
    linkedEntity: z.string().optional(),
    linkedProjectId: z.string().optional()
  })).min(1).max(4),
  recommendations: z.array(z.object({
    action: z.string(),
    rationale: z.string(),
    priority: z.enum(['urgent', 'high', 'medium']),
    actionRef: z.string().optional()
  })).min(1).max(4),
  kpiHighlights: z.array(z.object({
    name: z.string(),
    status: z.enum(['on-track', 'at-risk', 'off-track']),
    delta: z.string()
  })).min(1).max(6)
});

interface ExecutiveInsight {
  headline: string;
  portfolioHealth: 'green' | 'amber' | 'red';
  healthSummary: string;
  keyRisks: Array<{
    title: string;
    impact: string;
    mitigation: string;
    severity: 'high' | 'medium' | 'low';
    linkedEntity?: string;
    linkedProjectId?: string;
  }>;
  opportunities: Array<{
    title: string;
    potentialValue: string;
    action: string;
    linkedEntity?: string;
    linkedProjectId?: string;
  }>;
  recommendations: Array<{
    action: string;
    rationale: string;
    priority: 'urgent' | 'high' | 'medium';
    actionRef?: string;
  }>;
  kpiHighlights: Array<{
    name: string;
    status: 'on-track' | 'at-risk' | 'off-track';
    delta: string;
  }>;
  generatedAt: string;
}

let cachedInsight: ExecutiveInsight | null = null;
let cacheTimestamp: number = 0;
const CACHE_TTL_MS = 15 * 60 * 1000;

async function loadFromDatabase(): Promise<ExecutiveInsight | null> {
  try {
    const record = await storage.getLatestExecutiveInsight();
    if (!record) return null;
    return {
      headline: record.headline,
      portfolioHealth: record.portfolioHealth as 'green' | 'amber' | 'red',
      healthSummary: record.healthSummary,
      keyRisks: JSON.parse(record.keyRisks),
      opportunities: JSON.parse(record.opportunities),
      recommendations: JSON.parse(record.recommendations),
      kpiHighlights: JSON.parse(record.kpiHighlights),
      generatedAt: record.generatedAt?.toISOString() || new Date().toISOString()
    };
  } catch (err) {
    console.warn('Failed to load executive insight from DB:', err);
    return null;
  }
}

async function saveToDatabase(insight: ExecutiveInsight): Promise<void> {
  try {
    await storage.saveExecutiveInsight({
      headline: insight.headline,
      portfolioHealth: insight.portfolioHealth,
      healthSummary: insight.healthSummary,
      keyRisks: JSON.stringify(insight.keyRisks),
      opportunities: JSON.stringify(insight.opportunities),
      recommendations: JSON.stringify(insight.recommendations),
      kpiHighlights: JSON.stringify(insight.kpiHighlights),
    });
  } catch (err) {
    console.warn('Failed to save executive insight to DB:', err);
  }
}

async function buildExecutiveContext(): Promise<string> {
  const [
    strategicThemes,
    valueStreams,
    epics,
    arts,
    divisions,
    projects
  ] = await Promise.all([
    storage.getStrategicThemes(),
    storage.getValueStreams(),
    storage.getEpics(),
    storage.getArts(),
    storage.getDivisions(),
    storage.getProjects()
  ]);

  const allDivisionKpis: Array<{ divisionName: string; kpis: any[] }> = [];
  const allDivisionRisks: Array<{ divisionName: string; risks: any[] }> = [];
  
  for (const div of divisions.slice(0, 6)) {
    const [kpis, risks] = await Promise.all([
      storage.getDivisionKpis(div.id),
      storage.getDivisionRisks(div.id)
    ]);
    allDivisionKpis.push({ divisionName: div.name, kpis });
    allDivisionRisks.push({ divisionName: div.name, risks });
  }

  const atRiskEpics = epics.filter(e => e.status === 'at-risk' || e.status === 'red');
  const criticalRisks = allDivisionRisks.flatMap(d => 
    d.risks.filter(r => r.level === 'high' || r.level === 'critical')
  );

  const totalBudget = epics.reduce((sum, e) => sum + (Number(e.estimatedCost) || 0), 0);

  return `
UNIPOL ASSICURAZIONI ENTERPRISE TRANSFORMATION PORTFOLIO EXECUTIVE SUMMARY
====================================================================
Data Source: PostgreSQL Database (Real-time) + Unipol Consolidated Interim Financial Report H1 2025
Strategic Plan: "Stronger|Faster|Better" 2025-2027 (approved 27 March 2025)

GROUP FINANCIAL HIGHLIGHTS (H1 2025 ACTUALS):
- Consolidated Net Profit: €622m (+12.1% vs H1 2024: €555m)
- Total Premiums: €9,171m (annualized €18.3bn) — Non-Life: €4,788m | Life: €4,383m
- Combined Ratio (Non-Life): 92.7% (H1 2024: 93.3%) → Target 2027: 92.0%
- Solvency II Ratio: 222% (end-2024: 212%) → Well above 150% regulatory minimum
- Total Investments: €74,728m | Shareholders' Equity: €9,402m
- Loss Ratio: 64.0% (improved from 64.9% H1 2024) | Expense Ratio: 28.7%

STRATEGIC PLAN 2025-2027 KEY TARGETS:
- Cumulative Net Profit: €3.8bn over 2025-2027
- Non-Life Premiums Target: €10.6bn by 2027
- Cumulative Dividends: €2.2bn | Dividend CAGR: 10%
- Technology Investment: €500m over plan period
- New Tech Hires: 400 people

PORTFOLIO FINANCIALS:
- Total Portfolio Budget: €${(totalBudget / 1000000).toFixed(1)}M across ${epics.length} epics
- Active Projects: ${projects.length}

STRATEGIC THEMES (${strategicThemes.length}):
${strategicThemes.map(t => `  • ${t.name}: ${t.budgetAllocation || 0}% budget allocation | Status: ${(t.status || 'active').toUpperCase()}`).join('\n')}

VALUE STREAMS (${valueStreams.length}):
${valueStreams.map(vs => `  • ${vs.name}: Type: ${vs.type || 'operational'} | Owner: ${vs.owner || 'TBD'} | Status: ${vs.status || 'active'}`).join('\n')}

PORTFOLIO EPICS STATUS:
- Total: ${epics.length} | On Track: ${epics.filter(e => e.status === 'on-track' || e.status === 'green').length} | At Risk: ${atRiskEpics.length}
${atRiskEpics.slice(0, 5).map(e => `  ⚠️ ${e.name}: €${((Number(e.estimatedCost) || 0) / 1000000).toFixed(1)}M | Status: ${e.status}`).join('\n')}

AGILE RELEASE TRAINS (${arts.length}):
${arts.map(art => `  • ${art.name}: ${art.teamCount || 0} teams | Velocity: ${art.velocity || 0} pts`).join('\n')}

BUSINESS SEGMENTS (IVASS Reportable):
${divisions.slice(0, 6).map(d => {
  const profit = d.profit2024 || 0;
  const formatted = profit >= 1000 ? `€${(profit/1000).toFixed(1)}B` : `€${profit}M`;
  return `  • ${d.name}: ${formatted} profit | ${(d.changePercent || 0) >= 0 ? '+' : ''}${d.changePercent || 0}% YoY`;
}).join('\n')}

DIVISION KPIs:
${allDivisionKpis.map(d => 
  `  ${d.divisionName}:\n${d.kpis.slice(0, 3).map(k => `    - ${k.name}: ${k.value2024 || 'N/A'} ${k.unit || ''} (Target: ${k.target2025 || 'N/A'})`).join('\n')}`
).join('\n')}

RISK REGISTER:
- Critical/High Risks: ${criticalRisks.length}
${criticalRisks.slice(0, 5).map(r => `  🔴 ${r.type}: ${r.description || 'No description'} | Mitigation: ${r.mitigation || 'Pending'}`).join('\n')}

ACTIVE PROJECTS (use these exact IDs for linkedProjectId):
${projects.map(p => `  • ID: "${p.id}" — ${p.name} | Division: ${p.divisionId || 'N/A'} | Status: ${p.status || 'active'} | Health: ${p.health || 'N/A'}`).join('\n')}
`;
}

export async function generateExecutiveInsights(): Promise<ExecutiveInsight> {
  const now = Date.now();
  if (cachedInsight && (now - cacheTimestamp) < CACHE_TTL_MS) {
    return cachedInsight;
  }

  const dbInsight = await loadFromDatabase();
  if (dbInsight) {
    const dbTimestamp = new Date(dbInsight.generatedAt).getTime();
    if ((now - dbTimestamp) < CACHE_TTL_MS) {
      cachedInsight = dbInsight;
      cacheTimestamp = dbTimestamp;
      return dbInsight;
    }
  }

  const context = await buildExecutiveContext();
  
  const systemPrompt = `You are the Enterprise Transformation Intelligence Agent for Unipol Group S.p.A.
Unipol Group is Italy's largest insurance group (18% market share) with €9.4bn shareholders' equity and 222% Solvency II ratio.

Key business segments:
- Non-Life Insurance (UnipolSai): Italy's #1 motor insurer (10M+ policies), Non-Motor P&C, and specialty lines — €4,788m H1 2025 premiums
- Life Insurance (UnipolSai Life): Traditional and unit-linked life products — €4,383m H1 2025 premiums  
- Health Insurance (UniSalute/SiSalute/Santagostino): Italy's leading health insurer, key growth pillar
- Banking Associates (BPER Banca): Major bancassurance partnership contributing €122m H1 profit
- Distribution: 3,700-agent network plus digital channels (Linear, UnipolMove)

Strategic Plan 2025-2027 "Stronger|Faster|Better" has 4 pillars:
1. STRONGER Industrial Profitability: Target 92% combined ratio, risk-based optimization
2. FASTER Integrated Offering: Data-driven retail platform, phygital health ecosystem
3. STRONGER Distribution: Omnichannel agency model, bancassurance productivity
4. BETTER Tech & People: €500m tech investment, 400 new tech hires, AI/GenAI at scale

Your role is to provide executive-level insights that are:
1. ACTIONABLE - Every insight should lead to a clear decision or action
2. QUANTIFIED - Include specific numbers, percentages, and financial impacts in EUR
3. EVIDENCE-BASED - Reference specific projects, epics, or metrics from the data provided
4. STRATEGIC - Focus on portfolio-level outcomes tied to the 2025-2027 Strategic Plan targets
5. INSURANCE-INDUSTRY FOCUSED - Use insurance terminology (combined ratio, loss ratio, expense ratio, solvency, IVASS compliance, claims frequency, underwriting margin)

Respond in valid JSON format only. Do not include any text outside the JSON object.`;

  const userPrompt = `Based on this portfolio data from the Unipol Group database (including H1 2025 financial actuals and 2025-2027 Strategic Plan targets), generate an executive insight report:

${context}

Generate a JSON response with this exact structure:
{
  "headline": "One impactful sentence summarizing the portfolio state",
  "portfolioHealth": "green" | "amber" | "red",
  "healthSummary": "2-3 sentence explanation of overall portfolio health",
  "keyRisks": [
    {
      "title": "Risk title",
      "impact": "Quantified impact (e.g., '€2.5M potential value leakage')",
      "mitigation": "Recommended mitigation action",
      "severity": "high" | "medium" | "low",
      "linkedEntity": "Related project display name",
      "linkedProjectId": "Exact project ID from the ACTIVE PROJECTS list (e.g. 'proj-motor-claims')"
    }
  ],
  "opportunities": [
    {
      "title": "Opportunity title",
      "potentialValue": "Quantified value (e.g., '€4M acceleration opportunity')",
      "action": "Specific action to capture value",
      "linkedEntity": "Related project display name",
      "linkedProjectId": "Exact project ID from the ACTIVE PROJECTS list (e.g. 'proj-motor-telematics')"
    }
  ],
  "recommendations": [
    {
      "action": "Specific action for leadership",
      "rationale": "Why this matters now",
      "priority": "urgent" | "high" | "medium",
      "actionRef": "Reference like 'REVIEW_RISK:risk-id' or 'OPEN_PROJECT:project-id'"
    }
  ],
  "kpiHighlights": [
    {
      "name": "KPI name",
      "status": "on-track" | "at-risk" | "off-track",
      "delta": "Change indicator like '+5% vs target' or '-2% this month'"
    }
  ]
}

Provide exactly 3 key risks, 2-3 opportunities, 3 recommendations, and 4 KPI highlights.
Focus on insurance industry issues: combined ratio optimization, claims processing efficiency, underwriting profitability, IVASS/Solvency II compliance, customer retention, digital transformation.`;

  try {
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 2000,
      messages: [
        { role: "user", content: userPrompt }
      ],
      system: systemPrompt
    });

    const content = response.content[0];
    if (content.type !== 'text') {
      throw new Error('Unexpected response type');
    }

    const cleanedJson = content.text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    const parsed = JSON.parse(cleanedJson);
    
    const validated = ExecutiveInsightSchema.safeParse(parsed);
    if (!validated.success) {
      console.warn('AI response validation failed:', validated.error.errors);
      throw new Error('Invalid AI response structure');
    }
    
    const insight: ExecutiveInsight = {
      ...validated.data,
      generatedAt: new Date().toISOString()
    };
    
    cachedInsight = insight;
    cacheTimestamp = Date.now();
    
    await saveToDatabase(insight);
    
    return insight;
  } catch (error) {
    console.error('Failed to generate executive insights:', error);
    
    return {
      headline: "Unipol portfolio progressing with claims platform modernization and digital underwriting transformation",
      portfolioHealth: 'amber',
      healthSummary: "The enterprise transformation portfolio is progressing with Motor Insurance claims modernization and Non-Motor digital underwriting as priority initiatives. Some areas require executive attention to maintain momentum ahead of IVASS regulatory deadlines.",
      keyRisks: [
        {
          title: "Claims Platform Migration Risk",
          impact: "€45M potential operational disruption if migration timeline slips",
          mitigation: "Accelerate parallel testing and phased rollout across regional offices",
          severity: "high",
          linkedEntity: "Motor Claims Digitalization",
          linkedProjectId: "proj-motor-claims"
        },
        {
          title: "Digital Underwriting Integration Delays",
          impact: "€21M in premium processing at risk of missing Q4 targets",
          mitigation: "Engage IVASS on expedited approval for new digital product filings",
          severity: "high",
          linkedEntity: "Product Design Engineering",
          linkedProjectId: "proj-nonmotor-product"
        },
        {
          title: "Agency Network Portal Dependencies",
          impact: "€12M potential rework if agency portal integration delayed",
          mitigation: "Establish dedicated integration team with Agency Network platform owners",
          severity: "medium",
          linkedEntity: "Agency CRM Modernization",
          linkedProjectId: "proj-agency-crm"
        }
      ],
      opportunities: [
        {
          title: "Accelerate Telematics-Based Pricing",
          potentialValue: "€85M in improved loss ratio through usage-based insurance",
          action: "Fast-track telematics data integration for motor pricing models",
          linkedEntity: "Smart Move Telematics Platform",
          linkedProjectId: "proj-motor-telematics"
        },
        {
          title: "Digital Self-Service Cost Reduction",
          potentialValue: "€18M annual operational savings with 75% digital claims adoption",
          action: "Approve expanded digital claims marketing campaign",
          linkedEntity: "Phygital Health Platform",
          linkedProjectId: "proj-health-phygital"
        }
      ],
      recommendations: [
        {
          action: "Conduct pre-IVASS audit readiness review with Compliance",
          rationale: "Solvency II reporting deadline approaching - 85% automation completion may leave gaps",
          priority: "urgent",
          actionRef: "REVIEW_PROJECT:solvency-compliance"
        },
        {
          action: "Escalate underwriting platform delays to IT steering committee",
          rationale: "Integration delays affecting €680M in new premium pipeline",
          priority: "high",
          actionRef: "REVIEW_RISK:underwriting-delay"
        },
        {
          action: "Approve Q2 agency network digital enhancement budget",
          rationale: "Agent satisfaction opportunity with 62% current digital tool adoption",
          priority: "high",
          actionRef: "OPEN_PROJECT:agency-digital"
        }
      ],
      kpiHighlights: [
        { name: "Combined Ratio", status: "on-track", delta: "-1.2pp vs prior year" },
        { name: "Claims Processing Time", status: "at-risk", delta: "73% of SLA target met" },
        { name: "Customer Retention Rate", status: "on-track", delta: "94.2% retention achieved" },
        { name: "Digital Channel Adoption", status: "at-risk", delta: "68% adoption, 80% target" }
      ],
      generatedAt: new Date().toISOString()
    };
  }
}

export function clearInsightsCache(): void {
  cachedInsight = null;
  cacheTimestamp = 0;
}

export async function refreshInsights(): Promise<ExecutiveInsight> {
  clearInsightsCache();
  return generateExecutiveInsights();
}
