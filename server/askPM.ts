import { storage, getServerCurrencySymbol } from './storage';
import { getConfigCurrencySymbol } from './pmTenant';
import { generateText } from 'ai';
import { getAnthropic } from './aiModels';
import { averageExpectedRoi, formatRoiPercent } from '@shared/projectRoi';
import { getPacificLifeReturnModel } from '@shared/pacificLifeProjectReturns';
import { aggregateProjectBudgets, formatBudgetAggregate, formatRecordedBudget } from '@shared/projectBudget';
import { getProjectStatus, summarizeProjectStatuses } from '@shared/projectStatus';
import { groundNarrativeText } from './narrativeGrounding';

function cs() { return getServerCurrencySymbol(); }

export type PMContextStorage = Pick<typeof storage,
  'getProjects' | 'getStrategicThemes' | 'getValueStreams' | 'getEpics' | 'getArts' |
  'getDivisions' | 'getOkrsWithKeyResults' | 'getKpis' | 'getInterventions' | 'getCompanyOverview'>;

async function buildSAFe6Context(configId: string, data: PMContextStorage, currencySymbol: string): Promise<string> {
  const [
    strategicThemes,
    valueStreams,
    epics,
    arts,
    divisions
  ] = await Promise.all([
    data.getStrategicThemes(undefined, configId),
    data.getValueStreams(undefined, configId),
    data.getEpics(undefined, undefined, configId),
    data.getArts(undefined, configId),
    data.getDivisions(configId)
  ]);

  const portfolioSummary = `
PORTFOLIO LEVEL (PPM):
Strategic Themes (${strategicThemes.length}):
${strategicThemes.map(t => `  - ${t.name}: ${t.budgetAllocation == null ? 'Budget allocation pending' : `${t.budgetAllocation}% budget`} | Status: ${t.status || 'unknown'}`).join('\n')}

Value Streams (${valueStreams.length}):
${valueStreams.map(vs => `  - ${vs.name}: Type: ${vs.type || 'operational'} | Owner: ${vs.owner || 'TBD'}`).join('\n')}

Portfolio Epics (${epics.length}):
${epics.map(e => `  - ${e.name}: Estimated cost as recorded: ${e.estimatedCost?.trim() || 'Awaiting entry'} | Recorded cost unit: ${e.budgetUnit || 'Unspecified'} (do not infer or convert missing units) | Status: ${e.status || 'unknown'}`).join('\n')}
`;

  const artSummary = `
ART LEVEL (Program):
Agile Release Trains (${arts.length}):
${arts.map(art => `  - ${art.name}: ${art.teamCount ?? 'Awaiting entry'} teams | Velocity: ${art.velocity ?? 'Awaiting entry'} pts`).join('\n')}
`;

  const divisionSummary = `
BUSINESS SEGMENTS:
${divisions.slice(0, 6).map(d => {
  const profit = d.profit2024;
  const formatted = profit == null ? 'Awaiting entry' : profit >= 1000 ? `${currencySymbol}${(profit/1000).toFixed(1)}B` : `${currencySymbol}${profit}M`;
  return `  - ${d.name}: ${formatted} profit (unverified stored 2024 field, not substantiated reported actuals; historical estimates may be present) | ${d.changePercent == null ? 'YoY pending' : `${d.changePercent}% YoY (unverified)`}`;
}).join('\n')}
`;

  return portfolioSummary + artSummary + divisionSummary;
}

async function buildProjectContext(configId: string, data: PMContextStorage): Promise<string> {
  const projects = await data.getProjects(configId);

  const budgetSummary = aggregateProjectBudgets(projects);
  const expectedRoi = averageExpectedRoi(projects.map(p => p.expectedRoi));
  const statuses = summarizeProjectStatuses(projects);
  const atRiskProjects = projects.filter(p => ['amber', 'red'].includes(getProjectStatus(p.status).tone));

  const projectDetails = projects.map(p => `
PROJECT: ${p.name} (ID: ${p.id})
- Division: ${p.divisionId || 'N/A'}
- Status: ${(p.status || 'unknown').toUpperCase()} | Priority: ${p.priority || 'medium'} | Stage: ${p.safeStage || 'funnel'}
- Budget (as recorded): ${formatRecordedBudget(p.budgetTotal, p.budgetUnit)} | Spent (as recorded): ${formatRecordedBudget(p.budgetSpent, p.budgetUnit)}
- Expected ROI: ${p.expectedRoi || 'Awaiting entry'}${(() => {
  const model = getPacificLifeReturnModel(p);
  return model ? ` (${model.horizonYears}-year cost-benefit model).
- Benefit assumptions: ${model.benefitDrivers.map(d => `${d.label}: ${d.assumption}`).join('; ')}
- Annual operating cost: $${model.annualOperatingCostMillions}M. Total modeled benefits: $${model.totalBenefitsMillions}M; all-in costs: $${model.totalCostsMillions}M.
- Strategic rationale: ${model.strategicRationale}
- Validate before funding: ${model.validationNeeded}` : ' (planning estimate, not realized return)';
})()}
`).join('\n');

  return `
PORTFOLIO SUMMARY (${projects.length} Projects):
- Budget by currency (base units, no FX): ${formatBudgetAggregate(budgetSummary)}
- Spent by currency (base units, no FX): ${formatBudgetAggregate(budgetSummary, 'spent')}
- Excluded/incomplete records: ${JSON.stringify(budgetSummary.excluded)}
- Average expected ROI (unweighted): ${formatRoiPercent(expectedRoi.value)} across ${expectedRoi.count} of ${projects.length} projects. Planning estimates only; realized returns and monetary benefits are not established by these figures.
- Status: ${statuses.green} Green, ${statuses.amber} Amber, ${statuses.red} Red, ${statuses.planning} Planning, ${statuses.unknown} Unknown, ${statuses.other} other neutral
- Health: ${statuses.healthScore === null ? 'Not assessed' : `${statuses.healthScore}%`}; denominator ${statuses.assessed}. ${statuses.healthDefinition}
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

async function buildOkrKpiContext(configId: string, data: PMContextStorage): Promise<string> {
  // OKRs (with key results) + KPIs are small enough to include globally
  // and unlock "show me OKR progress" / "which KPIs are off-target"
  // questions across the whole portfolio. KPIs and interventions are
  // tenant-scoped via `configId` so the prompt only ever sees rows for
  // the request's tenant.
  const [okrs, kpis, interventions] = await Promise.all([
    data.getOkrsWithKeyResults(configId),
    data.getKpis(undefined, undefined, configId),
    data.getInterventions(undefined, configId),
  ]);

  const okrSummary = okrs.length === 0 ? '  (none)' : okrs.slice(0, 30).map(o => {
    const krs = (o.keyResults || []).slice(0, 4).map(kr => {
      const cur = kr.currentValue ?? 'awaiting entry';
      const tgt = kr.targetValue ?? 'awaiting entry';
      const tgtNum = Number(tgt);
      const pct = Number.isFinite(Number(cur)) && Number.isFinite(tgtNum) && tgtNum !== 0
        ? Math.round((Number(cur) / tgtNum) * 100) : null;
      return `      • ${kr.description}: ${cur}/${tgt} ${kr.unit || ''} (${pct == null ? 'progress not established' : `${pct}%`})`;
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
  dependencies: { storage?: PMContextStorage; currencySymbol?: (configId: string) => Promise<string> } = {},
): Promise<string> {
  if (!configId) throw new Error('PM chat requires an explicit configId');
  const data = dependencies.storage ?? storage;
  const currencySymbol = await (dependencies.currencySymbol ?? getConfigCurrencySymbol)(configId);
  // `configId` is the per-request tenant resolved by `getRequestConfigId(req)`.
  // It MUST be threaded through to every tenant-scoped storage call below so
  // the seeded prompt only contains data the caller is allowed to see.
  const [projectContext, safeContext, okrKpiContext, companyData] = await Promise.all([
    buildProjectContext(configId, data),
    buildSAFe6Context(configId, data, currencySymbol),
    buildOkrKpiContext(configId, data),
    data.getCompanyOverview(configId)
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

  const companyName = companyData?.companyName || 'the selected company (name pending)';

  return `You are an AI-powered Project Management assistant for the VRO (Value Realization Office) at ${companyName}. You have access to the complete portfolio of enterprise transformation projects following SAFe 6.0 methodology.

All company data, division details, project information, and financial figures are provided in the context below — sourced directly from the PostgreSQL database. Use ONLY the data provided. Do not invent or assume any figures not present in the context. If a number the user asks about is not in the context, say so and answer qualitatively rather than inventing a value or percentage. Never fabricate a metric (e.g. a "value leakage %") that the context does not contain — if you must reference such a concept, express it using a real figure that IS provided (e.g. total spent, budget at risk, realized ROI value).

CRITICAL CURRENCY RULE: The configured currency symbol is "${currencySymbol}". Preserve the currency and scale of each supplied financial record. Never change a currency symbol to imply conversion; no FX conversion is available.
CURRENTNESS: This is saved application data, not live external research. Retrieval time does not establish source freshness. Preserve stated reporting periods and use plain metric names such as Expected ROI. Do not append provenance disclaimers or parenthetical data-classification labels to the answer.
ACTION SAFETY: Questions and recommendations are read-only. Only an explicit request to create a proposal can queue a pending intervention, and only for an authenticated user. Executable changes require separate human approval; never claim a change has been executed.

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
${okrKpiContext}
END DATABASE EVIDENCE
${contextHint}`;
}

export function applyCurrencyToText(text: string, currencySymbol: string): string {
  // Retained for legacy callers. Symbol replacement is not FX conversion.
  return text;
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
  const evidence = systemPrompt.split('PROJECT PORTFOLIO CONTEXT (from database):')[1]?.split('END DATABASE EVIDENCE')[0] ?? '';
  const grounded = groundNarrativeText(text, evidence);
  return `${grounded.text}\n\nEvidence: saved portfolio records retrieved ${new Date().toISOString()}; not live external research.${grounded.changed ? ' Unsupported numeric claims were withheld.' : ''}`;
}

