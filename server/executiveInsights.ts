import { generateObject } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { z } from "zod";
import { storage, getActiveConfigId, getServerCurrencySymbol } from './storage';

// Tenant scoping (Task #121): the insight generator runs as a scheduled
// background job and as an on-demand request handler that aggregates a
// snapshot of the active tenant. The single `getActiveConfigId()` call
// below resolves to the *globally* active white-label config — when called
// from a request handler that needs a different tenant, refactor to thread a
// configId argument in.

function cs() { return getServerCurrencySymbol(); }

const anthropic = createAnthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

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

const cachedInsights: Map<string, { insight: ExecutiveInsight; timestamp: number }> = new Map();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

// Tracks in-flight regenerations per configId so that concurrent requests
// (and stale-while-revalidate background refreshes) don't fire duplicate
// Anthropic calls.
const inFlightRegens: Map<string, Promise<ExecutiveInsight>> = new Map();

async function loadFromDatabase(configId: string): Promise<ExecutiveInsight | null> {
  try {
    const record = await storage.getLatestExecutiveInsight(configId);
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

async function saveToDatabase(insight: ExecutiveInsight, configId: string): Promise<void> {
  try {
    await storage.saveExecutiveInsight({
      configId,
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
  console.log('[ExecutiveInsights] Building context from database...');
  const ctxStart = Date.now();
  const [
    strategicThemes,
    valueStreams,
    epics,
    arts,
    divisions,
    projects,
    vroMetrics,
    companyData
  ] = await Promise.all([
    storage.getStrategicThemes(),
    storage.getValueStreams(),
    storage.getEpics(),
    storage.getArts(),
    storage.getDivisions(),
    storage.getProjects(),
    storage.getVroMetrics(),
    storage.getCompanyOverview()
  ]);

  const divisionResults = await Promise.all(
    divisions.slice(0, 7).map(async (div) => {
      const [kpis, risks] = await Promise.all([
        storage.getDivisionKpis(div.id),
        storage.getDivisionRisks(div.id)
      ]);
      return { divisionName: div.name, kpis, risks };
    })
  );

  const allDivisionKpis = divisionResults.map(d => ({ divisionName: d.divisionName, kpis: d.kpis }));
  const allDivisionRisks = divisionResults.map(d => ({ divisionName: d.divisionName, risks: d.risks }));

  const atRiskEpics = epics.filter(e => e.status === 'at-risk' || e.status === 'red');
  const criticalRisks = allDivisionRisks.flatMap(d => 
    d.risks.filter(r => r.level === 'high' || r.level === 'critical')
  );

  const totalBudget = epics.reduce((sum, e) => sum + (Number(e.estimatedCost) || 0), 0);
  const greenProjects = projects.filter(p => p.status === 'green' || p.status === 'on-track').length;
  const amberProjects = projects.filter(p => p.status === 'amber' || p.status === 'at-risk').length;
  const redProjects = projects.filter(p => p.status === 'red' || p.status === 'off-track').length;

  const companyName = companyData?.companyName || 'Insurance Group';
  const profit = companyData?.adjustedOperatingProfitValue || 0;
  const assets = companyData?.assetsUnderManagementValue || 0;
  const equity = companyData?.proprietaryAssetsValue || 0;
  const dataSource = companyData?.source || 'Latest Results';

  const vroOnly = vroMetrics.filter(m => m.category === 'vro' || m.category === 'dashboard-vro');
  const pmoOnly = vroMetrics.filter(m => m.category === 'dashboard-pmo');

  const context = `
${companyName} — ENTERPRISE TRANSFORMATION PORTFOLIO EXECUTIVE SUMMARY
====================================================================
Data Source: PostgreSQL Database (Real-time) | Financial Source: ${dataSource}

GROUP FINANCIAL HIGHLIGHTS (from database):
- Group Net Result: ${cs()}${profit}m
- Total Investments: ${cs()}${assets}m
- Shareholders' Equity: ${cs()}${equity}m
- Employees: ${companyData?.employees || 'N/A'}
- CEO: ${companyData?.ceo || 'N/A'}
- ESG Ratings: Sustainalytics ${companyData?.sustainalyticsRating || 'N/A'} (${companyData?.sustainalyticsPercentile || 'N/A'}th percentile) | MSCI ${companyData?.msciRating || 'N/A'}

PORTFOLIO OVERVIEW:
- Total Portfolio Budget: ${cs()}${(totalBudget / 1000000).toFixed(1)}M across ${epics.length} epics
- Active Projects: ${projects.length} across ${divisions.length} divisions
- Project Health: ${greenProjects} Green | ${amberProjects} Amber | ${redProjects} Red

VRO METRICS (Value Realization — business value delivery):
${vroOnly.map(m => `  • ${m.label}: ${m.value}${m.unit ? ' ' + m.unit : ''}`).join('\n')}

PMO METRICS (Delivery Execution — schedule, resources, throughput):
${pmoOnly.map(m => `  • ${m.label}: ${m.value}${m.unit ? ' ' + m.unit : ''}`).join('\n')}

STRATEGIC THEMES (${strategicThemes.length}):
${strategicThemes.map(t => `  • ${t.name}: Budget ${t.budgetAllocation || 'N/A'} | Status: ${(t.status || 'active').toUpperCase()}`).join('\n')}

VALUE STREAMS (${valueStreams.length}):
${valueStreams.map(vs => `  • ${vs.name}: Type: ${vs.type || 'operational'} | Owner: ${vs.owner || 'TBD'} | Status: ${vs.status || 'active'}`).join('\n')}

PORTFOLIO EPICS STATUS:
- Total: ${epics.length} | On Track: ${epics.filter(e => e.status === 'on-track' || e.status === 'green').length} | At Risk: ${atRiskEpics.length}
${atRiskEpics.slice(0, 5).map(e => `  ⚠️ ${e.name}: ${cs()}${((Number(e.estimatedCost) || 0) / 1000000).toFixed(1)}M | Status: ${e.status}`).join('\n')}

AGILE RELEASE TRAINS (${arts.length}):
${arts.map(art => `  • ${art.name}: ${art.teamCount || 0} teams | Velocity: ${art.velocity || 0} pts`).join('\n')}

BUSINESS SEGMENTS (from database):
${divisions.slice(0, 7).map(d => {
  const divProfit = d.profit2024 || 0;
  const formatted = divProfit >= 1000 ? `${cs()}${(divProfit/1000).toFixed(1)}B` : `${cs()}${divProfit}M`;
  return `  • ${d.name}: ${formatted} premiums/profit | ${(d.changePercent || 0) >= 0 ? '+' : ''}${d.changePercent || 0}% YoY`;
}).join('\n')}

DIVISION KPIs (from database — includes combined ratios, premiums, solvency, loss ratios):
${allDivisionKpis.map(d => 
  `  ${d.divisionName}:\n${d.kpis.slice(0, 5).map(k => `    - ${k.name}: ${k.value2024 || 'N/A'} ${k.unit || ''} (Target: ${k.target2025 || 'N/A'})`).join('\n')}`
).join('\n')}

RISK REGISTER:
- Critical/High Risks: ${criticalRisks.length}
${criticalRisks.slice(0, 5).map(r => `  🔴 ${r.type}: ${r.description || 'No description'} | Mitigation: ${r.mitigation || 'Pending'}`).join('\n')}

ACTIVE PROJECTS (use these exact IDs for linkedProjectId):
${projects.map(p => `  • ID: "${p.id}" — ${p.name} | Division: ${p.divisionId || 'N/A'} | Status: ${p.status || 'active'}`).join('\n')}
`;
  console.log(`[ExecutiveInsights] Context built in ${Date.now() - ctxStart}ms (${context.length} chars)`);
  return context;
}

export async function generateExecutiveInsights(forceRefresh = false): Promise<ExecutiveInsight> {
  const configId = await getActiveConfigId();
  const now = Date.now();

  if (!forceRefresh) {
    // 1) Fresh in-memory cache → instant return.
    const cached = cachedInsights.get(configId);
    if (cached && (now - cached.timestamp) < CACHE_TTL_MS) {
      return cached.insight;
    }

    // 2) Anything in the DB → return it immediately, even if it's stale.
    //    If it IS stale, kick off a background regen so the next load is fresh.
    //    Only the very first load (no DB record at all) ever blocks on Anthropic.
    const dbInsight = await loadFromDatabase(configId);
    if (dbInsight) {
      const dbTimestamp = new Date(dbInsight.generatedAt).getTime();
      const isFresh = (now - dbTimestamp) < CACHE_TTL_MS;
      cachedInsights.set(configId, { insight: dbInsight, timestamp: dbTimestamp });

      if (!isFresh) {
        const ageHours = ((now - dbTimestamp) / (60 * 60 * 1000)).toFixed(1);
        console.log(`[ExecutiveInsights] Serving stale DB record (${ageHours}h old) for configId=${configId.substring(0, 8)} — refreshing in background`);
        // Fire and forget; deduped by configId via inFlightRegens.
        runRegenInBackground(configId);
      }

      return dbInsight;
    }
  }

  // 3) Force refresh OR no DB record at all → block on a fresh regeneration,
  //    but dedupe so concurrent callers share the same in-flight call.
  return regenerateInsights(configId);
}

// Triggers a background regeneration without awaiting it. Safe to call
// concurrently — duplicate calls share the same in-flight promise.
function runRegenInBackground(configId: string): void {
  if (inFlightRegens.has(configId)) return;
  // We deliberately don't await this Promise; errors are logged inside
  // regenerateInsights and inFlightRegens is cleaned up there too.
  void regenerateInsights(configId);
}

async function regenerateInsights(configId: string): Promise<ExecutiveInsight> {
  const existing = inFlightRegens.get(configId);
  if (existing) return existing;

  const promise = (async () => {
    try {
      return await doGenerateInsights(configId);
    } finally {
      inFlightRegens.delete(configId);
    }
  })();

  inFlightRegens.set(configId, promise);
  return promise;
}

async function doGenerateInsights(configId: string): Promise<ExecutiveInsight> {
  const context = await buildExecutiveContext();
  
  const companyOverview = await storage.getCompanyOverview();
  const companyName = companyOverview?.companyName || "the company";

  const currencySymbol = cs();
  const systemPrompt = `You are the Enterprise Transformation Intelligence Agent for ${companyName}.

All company financials, division data, KPIs, strategic themes, and project details are provided in the context below — sourced directly from the PostgreSQL database. Use ONLY the data provided. Do not invent or assume any financial figures not present in the context.

CRITICAL CURRENCY RULE: This company uses the "${currencySymbol}" currency symbol. You MUST use "${currencySymbol}" for ALL monetary values in your response. Never use €, $, £ or any other currency symbol — only "${currencySymbol}". For example: "${currencySymbol}439M", "${currencySymbol}1.34B", "${currencySymbol}65M".

Your role is to provide executive-level insights that are:
1. ACTIONABLE - Every insight should lead to a clear decision or action
2. QUANTIFIED - Include specific numbers, percentages, and financial impacts using ${currencySymbol} symbol
3. EVIDENCE-BASED - Reference specific projects, epics, or metrics from the data provided
4. STRATEGIC - Focus on portfolio-level outcomes tied to strategic plan targets
5. INDUSTRY-FOCUSED - Use appropriate industry terminology for ${companyName}'s business`;

  const userPrompt = `Based on this portfolio data sourced from the database, generate an executive insight report:

${context}

Generate a JSON response with this exact structure:
{
  "headline": "One impactful sentence summarizing the portfolio state",
  "portfolioHealth": "green" | "amber" | "red",
  "healthSummary": "2-3 sentence explanation of overall portfolio health",
  "keyRisks": [
    {
      "title": "Risk title",
      "impact": "Quantified impact (e.g., ${cs()}2.5M potential value leakage)",
      "mitigation": "Recommended mitigation action",
      "severity": "high" | "medium" | "low",
      "linkedEntity": "Related project display name",
      "linkedProjectId": "Exact project ID from the ACTIVE PROJECTS list (e.g. 'proj-motor-claims')"
    }
  ],
  "opportunities": [
    {
      "title": "Opportunity title",
      "potentialValue": "Quantified value (e.g., ${cs()}4M acceleration opportunity)",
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
Focus on industry-relevant issues for ${companyName}: operational efficiency, regulatory compliance, customer retention, digital transformation, and strategic growth.`;

  try {
    console.log(`[ExecutiveInsights] Calling Anthropic API for configId=${configId.substring(0,8)}...`);
    const startTime = Date.now();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);

    let object;
    try {
      ({ object } = await generateObject({
        model: anthropic("claude-sonnet-4-5"),
        schema: ExecutiveInsightSchema,
        system: systemPrompt,
        prompt: userPrompt,
        maxOutputTokens: 4000,
        abortSignal: controller.signal,
        providerOptions: {
          anthropic: { structuredOutputMode: 'jsonTool' },
        },
      }));
    } finally {
      clearTimeout(timeout);
    }

    console.log(`[ExecutiveInsights] Anthropic API responded in ${Date.now() - startTime}ms`);

    const insight: ExecutiveInsight = {
      ...object,
      generatedAt: new Date().toISOString()
    };
    
    cachedInsights.set(configId, { insight, timestamp: Date.now() });
    
    await saveToDatabase(insight, configId);
    
    return insight;
  } catch (error) {
    console.error('[ExecutiveInsights] Failed to generate:', error instanceof Error ? error.message : error);
    
    const dbFallback = await loadFromDatabase(configId);
    if (dbFallback && !dbFallback.headline.includes('temporarily unavailable')) {
      console.log('[ExecutiveInsights] Returning previous successful DB insight as fallback');
      cachedInsights.set(configId, { insight: dbFallback, timestamp: Date.now() - CACHE_TTL_MS + 5 * 60 * 1000 });
      return dbFallback;
    }

    const projects = await storage.getProjects();
    const greenCount = projects.filter(p => p.status === 'green' || p.status === 'on-track').length;
    const amberCount = projects.filter(p => p.status === 'amber' || p.status === 'at-risk').length;
    const health: 'green' | 'amber' | 'red' = amberCount > greenCount ? 'amber' : 'green';

    return {
      headline: `Portfolio has ${projects.length} active projects: ${greenCount} green, ${amberCount} amber — AI analysis temporarily unavailable`,
      portfolioHealth: health,
      healthSummary: `AI-powered analysis is temporarily unavailable. The portfolio contains ${projects.length} active projects with ${greenCount} on track and ${amberCount} requiring attention. Please refresh to retry AI analysis.`,
      keyRisks: [
        {
          title: "AI Analysis Unavailable",
          impact: "Executive insight generation failed — data shown is from project status only",
          mitigation: "Click refresh to retry AI-powered analysis",
          severity: "medium"
        }
      ],
      opportunities: [
        {
          title: "Refresh for Full Analysis",
          potentialValue: "AI-powered insights available on retry",
          action: "Click the refresh button to regenerate executive intelligence"
        }
      ],
      recommendations: [
        {
          action: "Retry executive insight generation",
          rationale: "AI service temporarily unavailable",
          priority: "high"
        }
      ],
      kpiHighlights: [
        { name: "Active Projects", status: "on-track", delta: `${projects.length} total` },
        { name: "Green Projects", status: "on-track", delta: `${greenCount} on track` },
        { name: "Amber Projects", status: amberCount > 0 ? "at-risk" : "on-track", delta: `${amberCount} need attention` },
        { name: "AI Status", status: "off-track", delta: "Temporarily unavailable" }
      ],
      generatedAt: new Date().toISOString()
    };
  }
}

export function clearInsightsCache(): void {
  cachedInsights.clear();
}

export async function refreshInsights(): Promise<ExecutiveInsight> {
  clearInsightsCache();
  return generateExecutiveInsights(true);
}
