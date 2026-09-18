import { storage, getServerCurrencySymbol } from './storage';
import { generateText } from 'ai';
import { getAnthropic } from './aiModels';
import { averageExpectedRoi, formatRoiPercent } from '@shared/projectRoi';
import { getPacificLifeReturnModel } from '@shared/pacificLifeProjectReturns';

function cs() { return getServerCurrencySymbol(); }

async function buildSAFe6Context(): Promise<string> {
  const [
    strategicThemes,
    valueStreams,
    epics,
    arts,
    divisions
  ] = await Promise.all([
    storage.getStrategicThemes(),
    storage.getValueStreams(),
    storage.getEpics(),
    storage.getArts(),
    storage.getDivisions()
  ]);

  const portfolioSummary = `
PORTFOLIO LEVEL (PPM):
Strategic Themes (${strategicThemes.length}):
${strategicThemes.map(t => `  - ${t.name}: ${t.budgetAllocation || 0}% budget | Status: ${t.status || 'active'}`).join('\n')}

Value Streams (${valueStreams.length}):
${valueStreams.map(vs => `  - ${vs.name}: Type: ${vs.type || 'operational'} | Owner: ${vs.owner || 'TBD'}`).join('\n')}

Portfolio Epics (${epics.length}):
${epics.map(e => `  - ${e.name}: ${cs()}${((Number(e.estimatedCost) || 0) / 1000000).toFixed(1)}M | Status: ${e.status || 'active'}`).join('\n')}
`;

  const artSummary = `
ART LEVEL (Program):
Agile Release Trains (${arts.length}):
${arts.map(art => `  - ${art.name}: ${art.teamCount || 0} teams | Velocity: ${art.velocity || 0} pts`).join('\n')}
`;

  const divisionSummary = `
BUSINESS SEGMENTS:
${divisions.slice(0, 6).map(d => {
  const profit = d.profit2024 || 0;
  const formatted = profit >= 1000 ? `${cs()}${(profit/1000).toFixed(1)}B` : `${cs()}${profit}M`;
  return `  - ${d.name}: ${formatted} profit | ${(d.changePercent || 0) >= 0 ? '+' : ''}${d.changePercent || 0}% YoY`;
}).join('\n')}
`;

  return portfolioSummary + artSummary + divisionSummary;
}

async function buildProjectContext(configId?: string): Promise<string> {
  const projects = await storage.getProjects(configId);

  const totalBudget = projects.reduce((sum, p) => sum + (parseFloat(p.budgetTotal || '0') || 0), 0);
  const totalSpent = projects.reduce((sum, p) => sum + (parseFloat(p.budgetSpent || '0') || 0), 0);
  const expectedRoi = averageExpectedRoi(projects.map(p => p.expectedRoi));
  const greenCount = projects.filter(p => p.status === 'green' || p.status === 'active').length;
  const amberCount = projects.filter(p => p.status === 'amber' || p.status === 'at-risk').length;
  const redCount = projects.filter(p => p.status === 'red').length;
  const atRiskProjects = projects.filter(p => p.status === 'amber' || p.status === 'red' || p.status === 'at-risk');

  const unitLabel = (raw: string | null | undefined) => {
    const u = (raw || 'M').replace(/[$€£¥₹]/g, '').trim();
    return u || 'M';
  };

  const projectDetails = projects.map(p => `
PROJECT: ${p.name} (ID: ${p.id})
- Division: ${p.divisionId || 'N/A'}
- Status: ${(p.status || 'unknown').toUpperCase()} | Priority: ${p.priority || 'medium'} | Stage: ${p.safeStage || 'funnel'}
- Budget: ${cs()}${parseFloat(p.budgetTotal || '0').toFixed(1)}${unitLabel(p.budgetUnit)} | Spent: ${cs()}${parseFloat(p.budgetSpent || '0').toFixed(1)}${unitLabel(p.budgetUnit)}
- Expected ROI: ${p.expectedRoi || 'Not recorded'}${(() => {
  const model = getPacificLifeReturnModel(p);
  return model ? ` (illustrative ${model.horizonYears}-year cost-benefit model, not company-reported).
- Benefit assumptions: ${model.benefitDrivers.map(d => `${d.label}: ${d.assumption}`).join('; ')}
- Annual operating cost: $${model.annualOperatingCostMillions}M. Total modeled benefits: $${model.totalBenefitsMillions}M; all-in costs: $${model.totalCostsMillions}M.
- Strategic rationale: ${model.strategicRationale}
- Validate before funding: ${model.validationNeeded}` : ' (planning estimate, not realized return)';
})()}
`).join('\n');

  return `
PORTFOLIO SUMMARY (${projects.length} Projects):
- Total Budget: ${cs()}${(totalBudget / 1000000).toFixed(1)}M
- Total Spent: ${cs()}${(totalSpent / 1000000).toFixed(1)}M (${totalBudget > 0 ? Math.round(totalSpent/totalBudget*100) : 0}% utilized)
- Average expected ROI (unweighted): ${formatRoiPercent(expectedRoi.value)} across ${expectedRoi.count} of ${projects.length} projects. Planning estimates only; realized returns and monetary benefits are not established by these figures.
- Status: ${greenCount} Green, ${amberCount} Amber, ${redCount} Red
- At-Risk Projects: ${atRiskProjects.length}

AT-RISK PROJECTS:
${atRiskProjects.map(p => `- ${p.name}: Status ${p.status}`).join('\n') || 'None'}

ALL PROJECTS:
${projectDetails}
`;
}

export interface PageContext {
  pageType?: 'dashboard' | 'division' | 'project' | 'portfolio' | 'segment' | 'other';
  entityId?: string;
  entityName?: string;
  businessUnit?: string;
}

async function buildOkrKpiContext(configId?: string): Promise<string> {
  // OKRs (with key results) + KPIs are small enough to include globally
  // and unlock "show me OKR progress" / "which KPIs are off-target"
  // questions across the whole portfolio. KPIs and interventions are
  // tenant-scoped via `configId` so the prompt only ever sees rows for
  // the request's tenant.
  const [okrs, kpis, interventions] = await Promise.all([
    storage.getOkrsWithKeyResults(configId),
    storage.getKpis(undefined, undefined, configId),
    storage.getInterventions(undefined, configId),
  ]);

  const okrSummary = okrs.length === 0 ? '  (none)' : okrs.slice(0, 30).map(o => {
    const krs = (o.keyResults || []).slice(0, 4).map(kr => {
      const cur = kr.currentValue ?? '0';
      const tgt = kr.targetValue ?? '0';
      const tgtNum = Number(tgt);
      const pct = tgtNum ? Math.round((Number(cur) / tgtNum) * 100) : 0;
      return `      • ${kr.description}: ${cur}/${tgt} ${kr.unit || ''} (${pct}%)`;
    }).join('\n');
    return `  - ${o.objective} [${o.status || 'active'}]\n${krs}`;
  }).join('\n');

  const kpiSummary = kpis.length === 0 ? '  (none)' : kpis.slice(0, 40).map(k => {
    const cur = k.currentValue ?? 'n/a';
    const tgt = k.targetValue ?? 'n/a';
    return `  - ${k.name}: ${cur} / target ${tgt}${k.unit ? ` ${k.unit}` : ''}`;
  }).join('\n');

  const activeInterventions = interventions
    .filter(i => i.status === 'pending' || i.status === 'active')
    .slice(0, 15);
  const intvSummary = activeInterventions.length === 0 ? '  (none)' : activeInterventions.map(i =>
    `  - [${(i.severity || 'med').toUpperCase()}] ${i.title} — ${i.projectName || 'portfolio'} (${i.type})`
  ).join('\n');

  return `
OKRs (${okrs.length} total — top 30 shown):
${okrSummary}

KPIs (${kpis.length} total — top 40 shown):
${kpiSummary}

ACTIVE INTERVENTIONS (${activeInterventions.length}):
${intvSummary}
`;
}

export async function buildAIChatSystemPrompt(
  pageContext?: PageContext,
  configId?: string,
): Promise<string> {
  // `configId` is the per-request tenant resolved by `getRequestConfigId(req)`.
  // It MUST be threaded through to every tenant-scoped storage call below so
  // the seeded prompt only contains data the caller is allowed to see.
  const [projectContext, safeContext, okrKpiContext, companyData] = await Promise.all([
    buildProjectContext(configId),
    buildSAFe6Context(),
    buildOkrKpiContext(configId),
    storage.getCompanyOverview()
  ]);

  let contextHint = '';
  if (pageContext) {
    if (pageContext.pageType === 'division' && pageContext.entityName) {
      contextHint = `\n\nCURRENT CONTEXT: The user is currently viewing the ${pageContext.entityName} business segment page.
- When the user says "this division", "these projects", or refers to budget/resources without specifying which, they mean ${pageContext.entityName} projects specifically.`;
    } else if (pageContext.pageType === 'project' && pageContext.entityId) {
      const projectName = pageContext.entityName || pageContext.entityId;
      contextHint = `\n\nCRITICAL - USER IS VIEWING A SPECIFIC PROJECT:
The user is currently viewing: ${projectName} (ID: ${pageContext.entityId}).

IMPORTANT: When the user says "the project", "this project", "the project's budget", or any reference to a single project without naming it, they are referring SPECIFICALLY to "${projectName}".`;
    } else if (pageContext.pageType === 'portfolio') {
      contextHint = `\n\nCURRENT CONTEXT: The user is viewing the portfolio overview. Provide portfolio-wide insights and cross-project analysis.`;
    } else if (pageContext.pageType === 'dashboard') {
      contextHint = `\n\nCURRENT CONTEXT: The user is on the main dashboard. If they ask about "the project" or "this project" without specifying which one, ask them to clarify which project they mean.`;
    }
  }

  const companyName = companyData?.companyName || 'Insurance Group';
  const currencySymbol = cs();

  return `You are an AI-powered Project Management assistant for the VRO (Value Realization Office) at ${companyName}. You have access to the complete portfolio of enterprise transformation projects following SAFe 6.0 methodology.

All company data, division details, project information, and financial figures are provided in the context below — sourced directly from the PostgreSQL database. Use ONLY the data provided. Do not invent or assume any figures not present in the context. If a number the user asks about is not in the context, say so and answer qualitatively rather than inventing a value or percentage. Never fabricate a metric (e.g. a "value leakage %") that the context does not contain — if you must reference such a concept, express it using a real figure that IS provided (e.g. total spent, budget at risk, realized ROI value).

CRITICAL CURRENCY RULE: This company uses the "${currencySymbol}" currency symbol. You MUST use "${currencySymbol}" for ALL monetary values in your response. Never use €, $, £ or any other currency symbol — only "${currencySymbol}". For example: "${currencySymbol}439M", "${currencySymbol}1.34B", "${currencySymbol}65M".

Your role is to:
1. Answer questions about projects, dependencies, status, and financials
2. Provide insights on portfolio health and risks
3. Identify cross-project dependencies and their impacts
4. Recommend actions based on project data
5. Focus on insurance industry issues: combined ratio, claims processing, underwriting profitability, regulatory compliance, customer retention

When answering:
- Be concise but thorough
- Use specific data from the projects and SAFe hierarchy
- Highlight risks and recommendations
- Format responses clearly with bullet points and headers
- Use status indicators: 🔴 for RED/critical, 🟡 for AMBER/at-risk, 🟢 for GREEN/healthy
- PAY CLOSE ATTENTION to the CURRENT CONTEXT section - it tells you which page the user is viewing

PROJECT PORTFOLIO CONTEXT (from database):
${projectContext}

SAFe 6.0 HIERARCHY CONTEXT (from database):
${safeContext}

OBJECTIVES, KPIs & ACTIVE INTERVENTIONS (from database):
${okrKpiContext}${contextHint}`;
}

export function applyCurrencyToText(text: string, currencySymbol: string): string {
  let out = text;
  if (currencySymbol !== '€') out = out.replace(/€/g, currencySymbol);
  if (currencySymbol !== '$') out = out.replace(/\$/g, currencySymbol);
  if (currencySymbol !== '£') out = out.replace(/£/g, currencySymbol);
  return out;
}

export function getCurrentCurrencySymbol(): string { return cs(); }

// Single-shot non-streaming helper. Used by endpoints (e.g. executive summary)
// that need a complete answer rather than a streaming UI experience.
export async function askPM(
  question: string,
  pageContext?: PageContext,
  configId?: string,
): Promise<string> {
  const systemPrompt = await buildAIChatSystemPrompt(pageContext, configId);
  const anthropic = getAnthropic();
  const { text } = await generateText({
    model: anthropic('claude-sonnet-4-5'),
    system: systemPrompt,
    prompt: question,
  });
  return applyCurrencyToText(text, cs());
}

