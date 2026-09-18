import { generateObject } from "ai";
import { getAnthropic } from "./aiModels";
import { z } from "zod";
import { storage, getActiveConfigId, getServerCurrencySymbol } from './storage';
import { buildReStrategyBrief } from "./pacificLifeReStrategyBrief";
import type { ReStrategyBrief } from "@shared/reStrategyBrief";

// Tenant scoping (Task #121): the insight generator runs as a scheduled
// background job and as an on-demand request handler that aggregates a
// snapshot of the active tenant. The single `getActiveConfigId()` call
// below resolves to the *globally* active white-label config — when called
// from a request handler that needs a different tenant, refactor to thread a
// configId argument in.

function cs() { return getServerCurrencySymbol(); }

// "Budget at risk" — the concrete figure that stands in for any "value
// leakage" narrative: total estimatedCost of epics currently at-risk/red.
// Shared with the /api/portfolio/metrics dashboard card so the number the
// AI narrative cites and the number shown on the dashboard are identical.
export function computeAtRiskEpicBudget(epics: Array<{ status: string | null; estimatedCost: unknown }>): { amount: number; count: number } {
  const atRiskEpics = epics.filter(e => e.status === 'at-risk' || e.status === 'red');
  const amount = atRiskEpics.reduce((sum, e) => sum + (Number(e.estimatedCost) || 0), 0);
  return { amount, count: atRiskEpics.length };
}

const anthropic = getAnthropic();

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

export interface ExecutiveInsight {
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
  reStrategyBrief?: ReStrategyBrief;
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

async function buildExecutiveContext(configId: string): Promise<string> {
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
    storage.getStrategicThemes(undefined, configId),
    storage.getValueStreams(undefined, configId),
    storage.getEpics(undefined, undefined, configId),
    storage.getArts(undefined, configId),
    storage.getDivisions(configId),
    storage.getProjects(configId),
    storage.getVroMetrics(undefined, configId),
    storage.getCompanyOverview(configId)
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

  // Real portfolio financials computed the same way as the /api/portfolio/metrics
  // endpoint and the dashboard cards — so any figure the model cites here is
  // traceable to a value shown elsewhere in the app. No invented percentages.
  const num = (v: unknown) => { const n = parseFloat(String(v ?? '')); return Number.isFinite(n) ? n : 0; };
  const totalProjectBudget = projects.reduce((sum, p) => sum + num(p.budgetTotal), 0);
  const totalProjectSpent = projects.reduce((sum, p) => sum + num(p.budgetSpent), 0);
  const budgetUtilization = totalProjectBudget > 0 ? Math.round((totalProjectSpent / totalProjectBudget) * 100) : null;
  const totalRoiValue = projects.reduce((sum, p) => sum + num(p.roiValue), 0);
  const expectedRoiVals = projects.map(p => num(p.expectedRoi)).filter(n => n > 0);
  const avgExpectedRoi = expectedRoiVals.length ? Math.round(expectedRoiVals.reduce((a, b) => a + b, 0) / expectedRoiVals.length) : null;
  // "Value at risk" — the concrete figure that stands in for any "leakage"
  // narrative: total budget of epics currently at-risk/red. Never a made-up %.
  const atRiskEpicBudget = computeAtRiskEpicBudget(epics).amount;
  const budgetUnit = (projects[0]?.budgetUnit || `${cs()}m`).replace(/[$€£¥₹]/g, '').trim() || 'm';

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

PORTFOLIO FINANCIALS (from database — the ONLY money/ROI figures you may cite):
- Project Budget (allocated): ${cs()}${totalProjectBudget.toFixed(1)}${budgetUnit}
- Project Budget (spent): ${cs()}${totalProjectSpent.toFixed(1)}${budgetUnit}${budgetUtilization != null ? ` (${budgetUtilization}% utilized)` : ''}
- Realized ROI value (sum of project roi_value): ${cs()}${totalRoiValue.toFixed(1)}${budgetUnit}
- Average expected ROI across projects: ${avgExpectedRoi != null ? `${avgExpectedRoi}%` : 'N/A'}
- Budget at risk (total budget of at-risk/red epics — use THIS for any "value at risk"/"leakage" statement, never a made-up %): ${cs()}${(atRiskEpicBudget / 1000000).toFixed(1)}M across ${atRiskEpics.length} epics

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
${atRiskEpics.slice(0, 5).map(e => `  ⚠️ ${e.name}: ${cs()}${(Number(e.estimatedCost) || 0).toFixed(1)}M | Status: ${e.status}`).join('\n')}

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

async function attachReStrategyBrief(insight: ExecutiveInsight, configId: string): Promise<ExecutiveInsight> {
  const companyOverview = await storage.getCompanyOverview(configId);
  const reStrategyBrief = buildReStrategyBrief(configId, companyOverview?.companyName || "the company");
  return reStrategyBrief ? { ...insight, reStrategyBrief } : insight;
}

export async function generateExecutiveInsights(forceRefresh = false, requestConfigId?: string): Promise<ExecutiveInsight> {
  const configId = requestConfigId ?? await getActiveConfigId();
  const now = Date.now();

  if (!forceRefresh) {
    // 1) Fresh in-memory cache → instant return.
    const cached = cachedInsights.get(configId);
    if (cached && (now - cached.timestamp) < CACHE_TTL_MS) {
      return attachReStrategyBrief(cached.insight, configId);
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

      return attachReStrategyBrief(dbInsight, configId);
    }
  }

  // 3) Force refresh OR no DB record at all → block on a fresh regeneration,
  //    but dedupe so concurrent callers share the same in-flight call.
  const insight = await regenerateInsights(configId);
  return attachReStrategyBrief(insight, configId);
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
  const context = await buildExecutiveContext(configId);
  
  const companyOverview = await storage.getCompanyOverview(configId);
  const companyName = companyOverview?.companyName || "the company";

  const currencySymbol = cs();
  const systemPrompt = `You are the Enterprise Transformation Intelligence Agent for ${companyName}.

All company financials, division data, KPIs, strategic themes, and project details are provided in the context below — sourced directly from the PostgreSQL database. Use ONLY the data provided. Do not invent or assume any financial figures not present in the context.

CRITICAL CURRENCY RULE: This company uses the "${currencySymbol}" currency symbol. You MUST use "${currencySymbol}" for ALL monetary values in your response. Never use €, $, £ or any other currency symbol — only "${currencySymbol}". For example: "${currencySymbol}439M", "${currencySymbol}1.34B", "${currencySymbol}65M".

Your role is to provide executive-level insights that are:
1. ACTIONABLE - Every insight should lead to a clear decision or action
2. GROUNDED - Cite ONLY figures that literally appear in the context below (portfolio budget, spent, budget utilization, realized ROI value, average expected ROI, budget at risk, KPI values/targets, VRO/PMO metric values, division financials, epic costs). NEVER invent, extrapolate, or compute a new percentage or amount that is not printed in the context. If you want to reference a quantity that is not provided (e.g. a "value leakage %"), either express it using a real figure that IS provided (e.g. the "Budget at risk" amount) or describe it qualitatively with NO number. Omitting a number is always better than inventing one.
3. EVIDENCE-BASED - Reference specific projects, epics, or metrics from the data provided
4. STRATEGIC - Focus on portfolio-level outcomes tied to strategic plan targets
5. INDUSTRY-FOCUSED - Use appropriate industry terminology for ${companyName}'s business
6. CURRENCY - Every monetary value must use the "${currencySymbol}" symbol.`;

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
      "impact": "Impact stated using ONLY a figure printed in the context (e.g. the Budget at risk amount, an epic cost, or a KPI gap). If no relevant figure exists in the context, describe the impact qualitatively with NO invented number.",
      "mitigation": "Recommended mitigation action",
      "severity": "high" | "medium" | "low",
      "linkedEntity": "Related project display name",
      "linkedProjectId": "Exact project ID from the ACTIVE PROJECTS list"
    }
  ],
  "opportunities": [
    {
      "title": "Opportunity title",
      "potentialValue": "Value stated using ONLY a figure printed in the context (e.g. realized ROI value, an epic cost, budget utilization headroom). If no relevant figure exists, describe the value qualitatively with NO invented number.",
      "action": "Specific action to capture value",
      "linkedEntity": "Related project display name",
      "linkedProjectId": "Exact project ID from the ACTIVE PROJECTS list"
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
      "name": "KPI name (must be a KPI/metric named in the context)",
      "status": "on-track" | "at-risk" | "off-track",
      "delta": "Value-vs-target derived ONLY from the KPI's value and target as printed in the context (e.g. current 92 vs target 95). Do NOT invent a change figure the context does not support."
    }
  ]
}

Provide exactly 3 key risks, 2-3 opportunities, 3 recommendations, and 4 KPI highlights.
Focus on industry-relevant issues for ${companyName}: operational efficiency, regulatory compliance, customer retention, digital transformation, and strategic growth.
REMINDER: Every number in your entire response must be copied or directly derived from the context above. If a figure is not in the context, describe it in words instead of inventing a value.`;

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

    const projects = await storage.getProjects(configId);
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

export function clearInsightsCache(configId?: string): void {
  if (configId) {
    cachedInsights.delete(configId);
    return;
  }
  cachedInsights.clear();
}

export async function refreshInsights(requestConfigId?: string): Promise<ExecutiveInsight> {
  const configId = requestConfigId ?? await getActiveConfigId();
  clearInsightsCache(configId);
  return generateExecutiveInsights(true, configId);
}
