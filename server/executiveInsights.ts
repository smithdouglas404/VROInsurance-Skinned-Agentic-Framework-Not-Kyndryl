import { generateObject } from "ai";
import { getModel } from "./aiModels";
import { z } from "zod";
import { storage, getActiveConfigId } from './storage';
import { buildReStrategyBrief } from "./pacificLifeReStrategyBrief";
import { buildReExecutiveCards, toExecutiveEvidenceSource } from "./pacificLifeReExecutiveEvidence";
import type { ReStrategyBrief } from "@shared/reStrategyBrief";
import type { SegmentStrategyBrief } from "@shared/segmentStrategyBrief";
import { buildSegmentStrategyBrief } from "./pacificLifeSegmentStrategyBrief";
import { cleanExecutiveText, summarizeExecutivePortfolio } from "./executiveNarrative";
import { aggregateAtRiskEpicBudgets, aggregateProjectBudgets, formatBudgetAggregate, formatRecordedBudget } from "@shared/projectBudget";
import { getProjectStatus, summarizeProjectStatuses } from "@shared/projectStatus";
import { discloseRecordedProfits, classifyProjectEvidence } from "@shared/dataProvenance";
import { discloseTenantMetricEvidence } from "./metricEvidence";
import { getGroundedFacts } from "./documentGrounding";
import { readStoredExecutiveSections } from "./storedExecutiveInsight";
import { buildBupaDemoOverview, buildBupaGroupOverview, needsBupaDemoOverview } from "./bupaDemoExecutiveOverview";
import { BUPA_GROUP_ID } from "../shared/bupaGroupReport";
import { PACIFICO_CONFIG_ID } from "../shared/pacificoProspectiveCaseCatalog";

// Tenant scoping (Task #121): the insight generator runs as a scheduled
// background job and as an on-demand request handler that aggregates a
// snapshot of the active tenant. The single `getActiveConfigId()` call
// below resolves to the *globally* active white-label config — when called
// from a request handler that needs a different tenant, refactor to thread a
// configId argument in.

// Budget at risk is recorded estimated cost for amber/red epics, not realized
// loss. Aggregate only explicit currency/scale metadata; expose exclusions and
// currency groups. Shared with the REST/UI cards; never append an assumed M.
export function computeAtRiskEpicBudget(epics: Array<{ id?: string; status: string | null; estimatedCost: unknown; budgetUnit?: unknown }>) {
  return aggregateAtRiskEpicBudgets(epics);
}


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
  })).max(5),
  opportunities: z.array(z.object({
    title: z.string(),
    potentialValue: z.string(),
    action: z.string(),
    linkedEntity: z.string().optional(),
    linkedProjectId: z.string().optional()
  })).max(4),
  recommendations: z.array(z.object({
    action: z.string(),
    rationale: z.string(),
    priority: z.enum(['urgent', 'high', 'medium']),
    actionRef: z.string().optional()
  })).max(4),
  kpiHighlights: z.array(z.object({
    name: z.string(),
    status: z.enum(['on-track', 'at-risk', 'off-track', 'reported']),
    delta: z.string()
  })).max(6)
});

export interface ExecutiveEvidenceSource {
  label: string;
  title: string;
  url: string;
  period: string;
  freshness: string;
  provenance: 'reviewed annual report' | 'company announcement';
}

interface EvidenceLinked {
  evidenceId?: string;
  classification?: 'proposed risk' | 'proposed opportunity';
  sources?: ExecutiveEvidenceSource[];
}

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
  } & EvidenceLinked>;
  opportunities: Array<{
    title: string;
    potentialValue: string;
    action: string;
    linkedEntity?: string;
    linkedProjectId?: string;
  } & EvidenceLinked>;
  recommendations: Array<{
    action: string;
    rationale: string;
    priority: 'urgent' | 'high' | 'medium';
    actionRef?: string;
    evidenceId?: string;
    sources?: ExecutiveEvidenceSource[];
  }>;
  kpiHighlights: Array<{
    name: string;
    status: 'on-track' | 'at-risk' | 'off-track' | 'reported';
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
    if (needsBupaDemoOverview(configId, record.headline)) {
      const projects = await storage.getProjects(configId);
      return configId === BUPA_GROUP_ID
        ? buildBupaGroupOverview(projects, record.generatedAt?.toISOString() || new Date().toISOString())
        : buildBupaDemoOverview(projects, record.generatedAt?.toISOString() || new Date().toISOString());
    }
    return {
      headline: record.headline,
      portfolioHealth: record.portfolioHealth as 'green' | 'amber' | 'red',
      healthSummary: record.healthSummary,
      ...readStoredExecutiveSections(record),
      generatedAt: record.generatedAt?.toISOString() || new Date().toISOString()
    };
  } catch (err) {
    console.warn('Failed to load executive insight from DB:', err);
    return null;
  }
}

const evidenceSource = toExecutiveEvidenceSource;

const uniqueSources = (sources: ExecutiveEvidenceSource[]) =>
  Array.from(new Map(sources.map(source => [`${source.url}|${source.title}|${source.period}`, source])).values());

/**
 * Promotes only reviewed segment evidence into deterministic executive
 * discussion cards. These are proposals informed by disclosures, not claims of
 * an incident, company commitment, or forecast.
 */
export function buildSourceBackedExecutiveCards(briefs: SegmentStrategyBrief[]): {
  keyRisks: ExecutiveInsight["keyRisks"];
  opportunities: ExecutiveInsight["opportunities"];
} {
  const workforce = briefs.find(brief => brief.segmentName === "Workforce Benefits");
  const institutional = briefs.find(brief => brief.segmentName === "Institutional");
  const growth = workforce?.priorities.find(priority => priority.id === "growth-quality");
  const enrollment = workforce?.priorities.find(priority => priority.id === "digital-enrollment");
  const prt = institutional?.priorities.find(priority => priority.id === "prt-execution");

  const keyRisks: ExecutiveInsight["keyRisks"] = [];
  if (growth && enrollment) {
    keyRisks.push({
      evidenceId: "reviewed-workforce-benefits-capacity",
      classification: "proposed risk",
      title: "Proposed risk: benefits growth and service capacity",
      impact: `${growth.reportedFact} ${enrollment.reportedFact}`,
      mitigation: "Test onboarding, enrollment reliability, data quality, and service capacity before proposing further acceleration; this is not an assertion of a known service incident.",
      severity: "medium",
      linkedEntity: workforce?.segmentName,
      sources: uniqueSources([...growth.sources, ...enrollment.sources].map(evidenceSource)),
    });
  }

  const opportunities: ExecutiveInsight["opportunities"] = [];
  if (prt) {
    opportunities.push({
      evidenceId: "reviewed-repeatable-jumbo-prt",
      classification: "proposed opportunity",
      title: "Proposed opportunity: repeatable jumbo PRT execution",
      potentialValue: prt.reportedFact,
      action: "Assess origination, pricing, onboarding, and post-close capacity before pursuing another transaction; this is a discussion proposal, not a forecast or announced commitment.",
      linkedEntity: institutional?.segmentName,
      linkedProjectId: prt.linkedProjectId,
      sources: prt.sources.map(evidenceSource),
    });
  }
  return { keyRisks, opportunities };
}

function reviewedSegmentBriefs(
  configId: string,
  companyName: string,
  divisions: Awaited<ReturnType<typeof storage.getDivisions>>,
  projects: Awaited<ReturnType<typeof storage.getProjects>>,
): SegmentStrategyBrief[] {
  return divisions.flatMap(division => {
    const brief = buildSegmentStrategyBrief(
      configId,
      companyName,
      division,
      projects.filter(project => project.configId === configId && project.divisionId === division.id),
    );
    return brief ? [brief] : [];
  });
}

export function mergeEvidenceCards(insight: ExecutiveInsight, briefs: SegmentStrategyBrief[], reBrief?: ReStrategyBrief | null, projectIds = new Set<string>()): ExecutiveInsight {
  const cards = buildSourceBackedExecutiveCards(briefs);
  const reCards = buildReExecutiveCards(reBrief, projectIds);
  const merge = <T extends EvidenceLinked & { title: string }>(generated: T[], reviewed: T[]) => {
    const reviewedIds = new Set(reviewed.map(card => card.evidenceId));
    const reviewedTitles = new Set(reviewed.map(card => card.title.toLowerCase()));
    const clean = generated.filter(card =>
      (!card.evidenceId || !reviewedIds.has(card.evidenceId)) &&
      !reviewedTitles.has(card.title.toLowerCase()));
    return [...reviewed, ...clean];
  };
  const generatedRisks = cards.keyRisks.length
    ? insight.keyRisks.filter(card => {
        const text = `${card.title} ${card.impact}`.toLowerCase();
        return !(/\b(workforce benefits|benefits)\b/.test(text) && /\b(growth|capacity|enrollment)\b/.test(text));
      })
    : insight.keyRisks;
  const generatedOpportunities = cards.opportunities.length
    ? insight.opportunities.filter(card => {
        const text = `${card.title} ${card.potentialValue}`.toLowerCase();
        return !(/\bprt\b|pension risk transfer|jumbo/.test(text));
      })
    : insight.opportunities;
  return {
    ...insight,
    keyRisks: merge(generatedRisks, [...cards.keyRisks, ...reCards.keyRisks]),
    opportunities: merge(generatedOpportunities, [...cards.opportunities, ...reCards.opportunities]),
    recommendations: [
      ...insight.recommendations.filter(rec => !reCards.recommendations.some(reviewed => reviewed.evidenceId === rec.evidenceId || reviewed.action === rec.action)),
      ...reCards.recommendations,
    ],
  };
}

export function groundExecutiveInsight(insight: ExecutiveInsight, evidenceText: string, openingFallback?: Pick<ExecutiveInsight, "headline" | "healthSummary">): ExecutiveInsight {
  const grounded = (text: string, fallback: string) => cleanExecutiveText(text, evidenceText, fallback);
  return {
    ...insight,
    headline: grounded(insight.headline, openingFallback?.headline ?? "Focus on delivery priorities and strategic outcomes."),
    healthSummary: grounded(insight.healthSummary, openingFallback?.healthSummary ?? "Prioritize delivery risks, review milestones, and align project owners on the next actions."),
    keyRisks: insight.keyRisks.map(risk => ({
      ...risk,
      title: grounded(risk.title, "Delivery execution risk"),
      impact: grounded(risk.impact, "This area needs focused leadership attention."),
      mitigation: grounded(risk.mitigation, "Review priorities and next steps with the project owner."),
    })),
    opportunities: insight.opportunities.map(opportunity => ({
      ...opportunity,
      title: grounded(opportunity.title, "Strategic growth opportunity"),
      potentialValue: grounded(opportunity.potentialValue, "Strengthen delivery and strategic outcomes."),
      action: grounded(opportunity.action, "Assess the opportunity and agree on next steps."),
    })),
    recommendations: insight.recommendations.map(recommendation => ({
      ...recommendation,
      action: grounded(recommendation.action, "Review delivery priorities."),
      rationale: grounded(recommendation.rationale, "Keep execution aligned with strategic outcomes."),
    })),
    kpiHighlights: insight.kpiHighlights.map(kpi => ({
      ...kpi,
      name: grounded(kpi.name, "Delivery performance"),
      delta: grounded(kpi.delta, "Review target"),
    })),
  };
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

export async function buildExecutiveContext(configId: string): Promise<string> {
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
    companyData,
    reviewedGroundedFacts
  ] = await Promise.all([
    storage.getStrategicThemes(undefined, configId),
    storage.getValueStreams(undefined, configId),
    storage.getEpics(undefined, undefined, configId),
    storage.getArts(undefined, configId),
    storage.getDivisions(configId),
    storage.getProjects(configId),
    storage.getVroMetrics(undefined, configId),
    storage.getCompanyOverview(configId),
    getGroundedFacts(configId)
  ]);

  const divisionResults = await Promise.all(
    divisions.map(async (div) => {
      const [kpis, risks] = await Promise.all([
        storage.getDivisionKpis(div.id),
        storage.getDivisionRisks(div.id)
      ]);
      return { divisionName: div.name, kpis, risks };
    })
  );

  const allDivisionKpis = divisionResults.map(d => ({ divisionName: d.divisionName, kpis: d.kpis }));
  const allDivisionRisks = divisionResults.map(d => ({ divisionName: d.divisionName, risks: d.risks }));

  const atRiskEpics = epics.filter(e => ['amber', 'red'].includes(getProjectStatus(e.status).tone));
  const criticalRisks = allDivisionRisks.flatMap(d => 
    d.risks.filter(r => r.level === 'high' || r.level === 'critical')
  );

  const projectStatuses = summarizeProjectStatuses(projects);
  const modeledProjectCount = projects.filter(project => classifyProjectEvidence(project) === "modeled").length;
  const unverifiedProjectCount = projects.length - modeledProjectCount;

  // Real portfolio financials computed the same way as the /api/portfolio/metrics
  // endpoint and the dashboard cards — so any figure the model cites here is
  // traceable to a value shown elsewhere in the app. No invented percentages.
  const projectBudget = aggregateProjectBudgets(projects);
  const epicBudget = aggregateProjectBudgets(epics.map(epic => ({
    id: epic.id,
    budgetTotal: epic.estimatedCost,
    budgetUnit: epic.budgetUnit,
  })), "total");
  const atRiskEpicBudget = computeAtRiskEpicBudget(epics).budgetSummary;

  const companyName = companyData?.companyName || 'Insurance Group';
  const segmentBriefs = reviewedSegmentBriefs(configId, companyName, divisions, projects);
  const reBrief = buildReStrategyBrief(configId, companyName);
  const dataSource = companyData?.source || 'Latest Results';
  const annualReportContext = companyName.trim().toLowerCase() === "bupa group"
    ? (reviewedGroundedFacts as any)?.executiveReportContext
    : null;
  const annualReportEvidenceSection = typeof annualReportContext === "string" && annualReportContext.trim()
    ? `\nREVIEWED BUPA GROUP FY2025 ANNUAL-REPORT EVIDENCE\nUse the quoted scope and period exactly. Do not transfer Group totals to a business unit, treat the Bupa Global/India/UK composite as standalone Bupa Global, add overlapping segment figures, or treat targets as achieved results. Reported risk ratings are not disclosed unless stated below.\n${annualReportContext.trim()}\n`
    : "";

  const vroOnly = vroMetrics.filter(m => m.category === 'vro' || m.category === 'dashboard-vro');
  const pmoOnly = vroMetrics.filter(m => m.category === 'dashboard-pmo');
  const displayStoredValue = (value: unknown) =>
    value === null || value === undefined || value === "" ? "awaiting entry" : String(value);
  const metricContext = (metric: typeof vroMetrics[number]) => {
    const evidence = discloseTenantMetricEvidence(metric, configId);
    return `  • ${metric.label}: ${metric.value}${metric.unit ? ` ${metric.unit}` : ''} [${evidence.evidenceStatus}; ${evidence.evidenceLabel}; reporting period: ${evidence.reportingPeriod || "not recorded"}; measured scope: ${evidence.measuredScope || "not recorded"}; source title: ${metric.source || "not recorded"}; source URL: ${evidence.sourceUrl || "not recorded"}; ${evidence.evidenceNote}]`;
  };
  const segmentFinancialContext = (division: typeof divisions[number]) => {
    const disclosed = discloseRecordedProfits(division);
    if (disclosed.profitProvenance.status === "verified") {
      return `  • ${division.name}: source-backed operating profit (loss), EUR millions — FY2024 ${displayStoredValue(division.profit2024)}; FY2025 ${displayStoredValue(division.profit2025)}. Source: ${disclosed.profitProvenance.source}.`;
    }
    return `  • ${division.name}: unverified stored profit-related fields (do not present as reported actuals; units and source are not established here) — profit2023 ${displayStoredValue(division.profit2023)}; profit2024 ${displayStoredValue(division.profit2024)}; profit2025 ${displayStoredValue(division.profit2025)}; changePercent ${displayStoredValue(division.changePercent)}.`;
  };

  const context = `
${companyName} — ENTERPRISE TRANSFORMATION PORTFOLIO EXECUTIVE SUMMARY
====================================================================
DATA SOURCE: Current tenant database snapshot | Recorded source label: ${dataSource} (attribution only; date, scope, and verification vary)

GROUP FINANCIAL HIGHLIGHTS (stored database values; source, reporting period, and entity scope are not independently verified here):
- Adjusted operating result: ${formatRecordedBudget(companyData?.adjustedOperatingProfitValue, companyData?.adjustedOperatingProfitUnit)}
- Assets under management / recorded asset measure: ${formatRecordedBudget(companyData?.assetsUnderManagementValue, companyData?.assetsUnderManagementUnit)}
- Proprietary assets / recorded measure: ${formatRecordedBudget(companyData?.proprietaryAssetsValue, companyData?.proprietaryAssetsUnit)}
- Employees: ${companyData?.employees || 'N/A'}
- CEO: ${companyData?.ceo || 'N/A'}
- ESG Ratings: Sustainalytics ${companyData?.sustainalyticsRating || 'N/A'} (${companyData?.sustainalyticsPercentile || 'N/A'}th percentile) | MSCI ${companyData?.msciRating || 'N/A'}
${annualReportEvidenceSection}

PORTFOLIO OVERVIEW:
- Recorded epic budgets: ${formatBudgetAggregate(epicBudget)} across ${epics.length} epics
- Stored project records: ${projects.length} across ${divisions.length} divisions (${modeledProjectCount} modeled; ${unverifiedProjectCount} unverified). Modeled records are planning examples, not company-reported initiatives.
- Project status distribution (stored status values; not independently validated): ${projectStatuses.green} Green | ${projectStatuses.amber} Amber | ${projectStatuses.red} Red | ${projectStatuses.neutral} Neutral/Unassessed
- Health definition: ${projectStatuses.healthDefinition}

PORTFOLIO FINANCIALS (stored database values; evidence varies, unknown scales and mixed currencies are excluded, never guessed; modeled budgets are not actual spend):
- Project Budget (allocated): ${formatBudgetAggregate(projectBudget, "total")}
- Project Budget (spent): ${formatBudgetAggregate(projectBudget, "spent")}
- Comparable-record budget utilization: ${projectBudget.utilizationPct != null ? `${projectBudget.utilizationPct.toFixed(1)}%` : 'N/A — not all records have one explicit currency, scale, total, and spent amount'}
- Budget at risk (recorded budgets of at-risk/red epics; do not infer missing units): ${formatBudgetAggregate(atRiskEpicBudget)} across ${atRiskEpics.length} epics

VRO METRICS (Value Realization — retain modeled and unsupported records, but never present them as reported actuals):
${vroOnly.map(metricContext).join('\n')}

PMO METRICS (Delivery Execution — retain modeled and unsupported records, but never present them as reported actuals):
${pmoOnly.map(metricContext).join('\n')}

STRATEGIC THEMES (${strategicThemes.length}):
${strategicThemes.map(t => `  • ${t.name}: Budget ${t.budgetAllocation || 'N/A'} | Status: ${(t.status || 'active').toUpperCase()}`).join('\n')}

VALUE STREAMS (${valueStreams.length}):
${valueStreams.map(vs => {
  const linkedProjects = projects.filter(project => project.valueStreamId === vs.id);
  const modeled = linkedProjects.filter(project => classifyProjectEvidence(project) === "modeled").length;
  const unverified = linkedProjects.length - modeled;
  return `  • ${vs.name}: ${linkedProjects.length} stored project links (${modeled} modeled; ${unverified} unverified) | Type: ${vs.type || 'operational'} | Owner: ${vs.owner || 'TBD'} | Status: ${vs.status || 'active'}; counts are assignments, not reported initiative totals.`;
}).join('\n')}

PORTFOLIO EPICS STATUS:
- Total: ${epics.length} | On Track: ${epics.filter(e => e.status === 'on-track' || e.status === 'green').length} | At Risk: ${atRiskEpics.length}
${atRiskEpics.slice(0, 5).map(e => `  ⚠️ ${e.name}: recorded budget ${e.estimatedCost || 'awaiting entry'} ${e.budgetUnit || '(unit unspecified)'} | Status: ${e.status}`).join('\n')}

AGILE RELEASE TRAINS (${arts.length}):
${arts.map(art => `  • ${art.name}: ${art.teamCount || 0} teams | Velocity: ${art.velocity || 0} pts`).join('\n')}

BUSINESS SEGMENT PROFIT FIELDS (show stored values with their evidence status; missing values are not zero):
${divisions.map(segmentFinancialContext).join('\n')}

DIVISION KPIs (preserve recorded period, measured scope, source evidence, and verification state; do not fill missing fields):
${allDivisionKpis.map(d => 
  `  ${d.divisionName}:\n${d.kpis.map(k => {
    const evidence = discloseTenantMetricEvidence(k, configId);
    // Verified rows also print their comparator; both in the stored unit and its currency shorthand.
    const prior = k.evidenceVerified && k.value2023 ? `; comparator-period value: ${k.value2023} ${k.unit || ''}${currencyShorthand(k.value2023, k.unit)}` : '';
    return `    - ${k.name}: ${displayStoredValue(k.value2024)} ${k.unit || '(unit not recorded)'}${currencyShorthand(k.value2024, k.unit)} [${evidence.evidenceStatus}] (target: ${displayStoredValue(k.target2025)}${prior}; reporting period: ${evidence.reportingPeriod || "not recorded"}; measured scope: ${evidence.measuredScope || "not recorded"}; source title: ${k.source || "not recorded"}; source URL: ${evidence.sourceUrl || "not recorded"})`;
  }).join('\n')}`
).join('\n')}

RISK REGISTER:
- Critical/High Risks: ${criticalRisks.length}
${criticalRisks.slice(0, 5).map(r => `  🔴 ${r.type}: ${r.description || 'No description'} | Mitigation: ${r.mitigation || 'Pending'}`).join('\n')}

ACTIVE PROJECTS (use these exact IDs for linkedProjectId):
${projects.map(p => `  • ID: "${p.id}" — ${p.name} | Division: ${p.divisionId || 'N/A'} | Status: ${p.status || 'active'} | Evidence: ${classifyProjectEvidence(p)}`).join('\n')}

REVIEWED SEGMENT STRATEGY EVIDENCE:
${segmentBriefs.length ? segmentBriefs.map(brief => [
  `${brief.segmentName}: ${brief.disclosure}`,
  ...brief.priorities.map(priority =>
    `  • ${priority.title} | REPORTED FACT: ${priority.reportedFact} | PROPOSED ACTION: ${priority.proposedAction} | SOURCES: ${priority.sources.map(source => `${source.title} (${source.period}) ${source.url}`).join('; ')}`),
].join('\n')).join('\n') : 'No reviewed segment strategy evidence is available for this tenant.'}

REVIEWED PACIFIC LIFE RE STRATEGY EVIDENCE:
${reBrief ? [
  reBrief.disclosure,
  ...reBrief.priorities.map(priority => `${priority.title} | REPORTED FACT: ${priority.reportedFact} | PROPOSED ACTION: ${priority.proposedAction} | SOURCES: ${priority.sources.map(source => `${source.title} (${source.period}) ${source.url}`).join('; ')}`),
].join('\n') : 'No reviewed Re strategy evidence is available for this tenant.'}
`;
  console.log(`[ExecutiveInsights] Context built in ${Date.now() - ctxStart}ms (${context.length} chars)`);
  return context;
}

/** Value + "USD m"/"EUR bn" → currency shorthand (e.g. " (= <symbol><value>M)"); only for explicit currency-and-scale units. */
export function currencyShorthand(value: unknown, unit: unknown): string {
  const m = typeof unit === "string" ? unit.trim().match(/^(USD|EUR|GBP)\s*(m|bn)$/i) : null;
  const n = typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
  if (!m || !/^-?\d+(\.\d+)?$/.test(n)) return "";
  const symbol = { USD: "$", EUR: "€", GBP: "£" }[m[1].toUpperCase() as "USD" | "EUR" | "GBP"];
  return ` (= ${symbol}${n}${m[2].toLowerCase() === "bn" ? "B" : "M"})`;
}

async function attachGroundedEvidence(insight: ExecutiveInsight, configId: string): Promise<ExecutiveInsight> {
  const [companyOverview, divisions, projects, evidenceText] = await Promise.all([
    storage.getCompanyOverview(configId),
    storage.getDivisions(configId),
    storage.getProjects(configId),
    buildExecutiveContext(configId),
  ]);
  const companyName = companyOverview?.companyName || "the company";
  const reStrategyBrief = buildReStrategyBrief(configId, companyName);
  const briefs = reviewedSegmentBriefs(configId, companyName, divisions, projects);
  const portfolioCounts = summarizeProjectStatuses(projects);
  const pacificoReportEvidence = configId === PACIFICO_CONFIG_ID
    ? [
        "Pacífico FY2025 Integrated Annual Report: net premiums S/ 5,425M; consolidated net income S/ 876.2M; market share 22.6%.",
        "Pacífico FY2025 segment disclosures: EPS premiums grew 5.2%; EPS market share 42.3%; Life segment net income S/ 552.6M; General insurance net income more than S/ 143M.",
        "Pacífico FY2025 operating disclosures: half of minor motor claims were declared in under five minutes; one-click journeys reduced payment time from days to hours.",
        `Current Pacífico portfolio rollup: ${portfolioCounts.total} projects; ${portfolioCounts.byStatus["on-track"] ?? 0} on track; ${portfolioCounts.byStatus["at-risk"] ?? 0} at risk; ${portfolioCounts.byStatus.critical ?? 0} critical; ${portfolioCounts.planning} planning; health score ${portfolioCounts.healthScore ?? "not available"}% across ${portfolioCounts.assessed} assessed projects.`,
      ].join("\n")
    : "";
  const narrativeEvidence = [evidenceText, pacificoReportEvidence].filter(Boolean).join("\n");
  const guarded = groundExecutiveInsight(insight, narrativeEvidence, summarizeExecutivePortfolio(companyName, projects));
  const merged = mergeEvidenceCards(guarded, briefs, reStrategyBrief, new Set(projects.filter(p => p.configId === configId).map(p => p.id)));
  return reStrategyBrief ? { ...merged, reStrategyBrief } : merged;
}

async function buildReviewedEvidenceOnlyInsight(configId: string): Promise<ExecutiveInsight | null> {
  const [companyOverview, divisions, projects] = await Promise.all([
    storage.getCompanyOverview(configId),
    storage.getDivisions(configId),
    storage.getProjects(configId),
  ]);
  const briefs = reviewedSegmentBriefs(
    configId,
    companyOverview?.companyName || "the company",
    divisions,
    projects,
  );
  const cards = buildSourceBackedExecutiveCards(briefs);
  if (!cards.keyRisks.length && !cards.opportunities.length) return null;

  return {
    ...summarizeExecutivePortfolio(companyOverview?.companyName || "Portfolio", projects),
    keyRisks: cards.keyRisks,
    opportunities: cards.opportunities,
    recommendations: [],
    kpiHighlights: [],
    generatedAt: new Date().toISOString(),
  };
}

export async function generateExecutiveInsights(forceRefresh = false, requestConfigId?: string): Promise<ExecutiveInsight> {
  const configId = requestConfigId ?? await getActiveConfigId();
  const now = Date.now();

  if (!forceRefresh) {
    // 1) Fresh in-memory cache → instant return.
    const cached = cachedInsights.get(configId);
    if (cached && (now - cached.timestamp) < CACHE_TTL_MS) {
      return attachGroundedEvidence(cached.insight, configId);
    }

    // 2) Anything in the DB → return it immediately, even if it's stale.
    //    Regeneration is explicit: serving deterministic reviewed evidence must
    //    never silently trigger a paid provider call.
    const dbInsight = await loadFromDatabase(configId);
    if (dbInsight) {
      const dbTimestamp = new Date(dbInsight.generatedAt).getTime();
      cachedInsights.set(configId, { insight: dbInsight, timestamp: dbTimestamp });
      return attachGroundedEvidence(dbInsight, configId);
    }

    // Reviewed source cards can stand on their own when no generated record
    // exists. This path does not call or write provider output.
    const evidenceOnly = await buildReviewedEvidenceOnlyInsight(configId);
    if (evidenceOnly) return attachGroundedEvidence(evidenceOnly, configId);
  }

  // 3) Explicit force refresh OR no DB/reviewed evidence → regenerate,
  //    but dedupe so concurrent callers share the same in-flight call.
  const insight = await regenerateInsights(configId);
  return attachGroundedEvidence(insight, configId);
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

  const systemPrompt = `You are the Enterprise Transformation Intelligence Agent for ${companyName}.

All company financials, division data, KPIs, strategic themes, and project details are provided in the context below — sourced directly from the PostgreSQL database. Use ONLY the data provided. Do not invent or assume any financial figures not present in the context.

EVIDENCE AND UNIT RULES: This context includes source-backed facts, modeled planning values, and unverified stored records. Preserve each evidence label and never present modeled/unverified values as reported actuals. Preserve a reported figure's original currency, period, measurement basis, and geographic scope exactly; do not convert currencies or add a company currency symbol to unitless or unverified fields. Do not call a stored target approved unless the context explicitly says it is approved.

Your role is to provide executive-level insights that are:
1. ACTIONABLE - Every insight should lead to a clear decision or action
2. GROUNDED - Cite ONLY figures that literally appear in the context below (recorded budgets and spending with explicit units, budget utilization when comparable, budget at risk, KPI values/targets, VRO/PMO metric values, division financials, epic costs). NEVER invent, extrapolate, aggregate mixed currencies/scales, or compute a new percentage or amount that is not printed in the context. If you want to reference a quantity that is not provided (e.g. a "value leakage %"), either express it using a real figure that IS provided (e.g. the "Budget at risk" amount) or describe it qualitatively with NO number. Omitting a number is always better than inventing one.
3. EVIDENCE-BASED - Reference specific projects, epics, or metrics from the data provided
4. STRATEGIC - Focus on portfolio-level outcomes tied to strategic plan targets
5. INDUSTRY-FOCUSED - Use appropriate industry terminology for ${companyName}'s business
6. UNITS - Keep the source's explicit units and scope; when currency or scale is missing, say so rather than guessing.`;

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
      "potentialValue": "Value stated using ONLY a figure printed in the context (e.g. a recorded epic cost or comparable-record budget utilization). If no relevant figure exists, describe the value qualitatively with NO invented number.",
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
      "status": "on-track" | "at-risk" | "off-track" | "reported",
      "delta": "Value-vs-target derived ONLY from the KPI's value and target as printed in the context. Use reported when a source-backed figure has no target comparison."
    }
  ]
}

Provide only risks, opportunities, recommendations, and KPI highlights supported by the supplied evidence, up to the schema maximums. Use the reported KPI status when a source-backed figure has no target comparison. Do not fill slots when evidence is absent.
Focus on industry-relevant issues for ${companyName}: operational efficiency, regulatory compliance, customer retention, digital transformation, and strategic growth.
REMINDER: Every number in your entire response must be copied or directly derived from the context above. If a figure is not in the context, describe it in words instead of inventing a value.`;

  try {
    console.log(`[ExecutiveInsights] Calling Replit AI integration for configId=${configId.substring(0,8)}...`);
    const startTime = Date.now();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);

    let object;
    try {
      ({ object } = await generateObject({
        model: getModel("claude-sonnet-4-5", "tenant"),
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

    console.log(`[ExecutiveInsights] Replit AI integration responded in ${Date.now() - startTime}ms`);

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
    const statuses = summarizeProjectStatuses(projects);
    const greenCount = statuses.green;
    const amberCount = statuses.amber;
    const health: 'green' | 'amber' | 'red' = statuses.red > 0 ? 'red' : amberCount > greenCount ? 'amber' : 'green';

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
