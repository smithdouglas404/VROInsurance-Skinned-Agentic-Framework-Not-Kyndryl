import { db } from "./db";
import { projects as projectsTable, divisions as divisionsTable, divisionKpis, divisionOkrs, risks as risksTable, milestones as milestonesTable, projectFinancials, strategicThemes as stTable, valueStreams as vsTable, epics as epicsTable, features as featuresTable, stories as storiesTable, tasks as tasksTable, arts as artsTable, teams as teamsTable, enterpriseRisks as enterpriseRisksTable, enterpriseRiskCategories as enterpriseRiskCategoriesTable, whiteLabelConfigs } from "@shared/schema";
import { eq } from "drizzle-orm";
import { aggregateProjectBudgets, parseBudgetNumber } from "@shared/projectBudget";
import { getProjectStatus, summarizeProjectStatuses } from "@shared/projectStatus";
import { averageExpectedRoi, parseRoiPercent } from "@shared/projectRoi";
import { getActiveConfigId, getServerCurrencySymbol, getCurrencySymbolForCode } from './storage';
import { storage } from "./storage";

// Tenant scoping (Task #121 + portfolio leak fix): when called from a request
// handler, callers MUST pass the request-scoped configId resolved via
// `getRequestConfigId(req)`. Without it, this function would otherwise fall
// back to the global most-recently-applied tenant, leaking another tenant's
// budget/currency for ~5s after the active tenant is switched.

function cs() { return getServerCurrencySymbol(); }

async function resolveCurrencySymbolFor(cfgId: string): Promise<string> {
  try {
    const rows = await db.select({ currency: whiteLabelConfigs.currency })
      .from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.id, cfgId))
      .limit(1);
    const code = rows[0]?.currency ?? 'USD';
    return getCurrencySymbolForCode(String(code));
  } catch {
    return cs();
  }
}

interface AISignal { type: string; message: string; confidence: number; dataSource: string; }
interface ProactiveAction { id: string; action: string; impact: string; urgency: string; type: string; isAutonomous?: boolean; }
interface TrendPoint { week: string; value: number; }
interface SAFeMetrics {
  velocity: number; predictability: number; flowEfficiency: number; currentPI: string;
  epicId: string; epicName: string; epicProgress: number;
  okr?: { objective: string; keyResult: string; progress: number };
  piTrend: { pi: string; velocity: number; predictability: number }[];
}

interface PMOProject {
  id: string; name: string; bu: string; status: string;
  description?: string | null; projectType?: string | null; projectStatus?: string | null; divisionId?: string | null;
  budget: { spent: number | null; total: number | null; unit: string };
  timeline: { elapsed: number; total: number; unit: string };
  deliverables: { completed: number; total: number };
  scope?: { delivered: number; total: number; unit: string };
  milestones?: { name: string; date: string; status: string }[];
  risks: string[];
  nextMilestone: string;
  safe: SAFeMetrics;
  safeStage: string;
  aiSignals: AISignal[];
  proactiveActions: ProactiveAction[];
  trendData: TrendPoint[];
}

interface VROProgram {
  id: string; name: string; bu: string;
  valueStatus: string; expectedROI: string; roiValue: number | null; valueRealized: number | null;
  strategicAlignment: number; aiInsight: string; prediction: string;
  keyOutcomes: { outcome: string; progress: number; target: number; unit: string }[];
  collaborators: string[];
  riskMitigation: string;
  safe: SAFeMetrics;
  aiSignals: AISignal[];
  proactiveActions: ProactiveAction[];
  trendData: TrendPoint[];
}

interface RiskIssue {
  id: string; category: string; name: string; severity: string; trend: string;
  description: string; exposure: string; mitigation: string; owner: string;
  aiAlert?: string; lastReview: string; source: string;
}

interface BUPortfolio {
  id: string; name: string; description: string;
  projectCount: number; programCount: number;
  totalBudget: number | null; budgetSpent: number | null; valueRealized: number | null; expectedValue: number | null;
  budgetSummary: ReturnType<typeof aggregateProjectBudgets>;
  statusSummary: ReturnType<typeof summarizeProjectStatuses>;
  healthScore: number | null; strategicAlignment: number;
  activeEpics: number; completedEpics: number;
  currentPI: string; velocity: number; predictability: number; flowEfficiency: number;
  topAISignal: AISignal; topAction: ProactiveAction;
  okrs: { objective: string; progress: number; status: string }[];
}

export async function getPortfolioData(configId?: string) {
  const cfgId = configId ?? await getActiveConfigId();
  const currencySymbol = await resolveCurrencySymbolFor(cfgId);
  const cfgWhere = (table: any) => eq(table.configId, cfgId);
  const [allProjects, allDivisions, allRisks, allMilestones, allStrategicThemes, allValueStreams, allEpics, allFeatures, allStories, allTasks, allArts, allTeams, allEnterpriseRisks, allEnterpriseRiskCategories] = await Promise.all([
    storage.getProjects(cfgId),
    db.select().from(divisionsTable).where(cfgWhere(divisionsTable)),
    db.select().from(risksTable).where(cfgWhere(risksTable)),
    db.select().from(milestonesTable).where(cfgWhere(milestonesTable)),
    db.select().from(stTable).where(cfgWhere(stTable)),
    db.select().from(vsTable).where(cfgWhere(vsTable)),
    db.select().from(epicsTable).where(cfgWhere(epicsTable)),
    db.select().from(featuresTable).where(cfgWhere(featuresTable)),
    db.select().from(storiesTable).where(cfgWhere(storiesTable)),
    db.select().from(tasksTable).where(cfgWhere(tasksTable)),
    db.select().from(artsTable).where(cfgWhere(artsTable)),
    db.select().from(teamsTable).where(cfgWhere(teamsTable)),
    db.select().from(enterpriseRisksTable).where(cfgWhere(enterpriseRisksTable)),
    db.select().from(enterpriseRiskCategoriesTable).where(cfgWhere(enterpriseRiskCategoriesTable)),
  ]);

  const divMap = new Map(allDivisions.map(d => [d.id, d]));

  const milestonesByProject = new Map<string, typeof allMilestones>();
  for (const m of allMilestones) {
    const list = milestonesByProject.get(m.projectId) || [];
    list.push(m);
    milestonesByProject.set(m.projectId, list);
  }

  const risksByProject = new Map<string, typeof allRisks>();
  for (const r of allRisks) {
    if (r.projectId) {
      const list = risksByProject.get(r.projectId) || [];
      list.push(r);
      risksByProject.set(r.projectId, list);
    }
  }

  function parseJson<T>(val: string | null | undefined, fallback: T): T {
    if (!val) return fallback;
    try { return JSON.parse(val); } catch { return fallback; }
  }

  const pmoProjects: PMOProject[] = allProjects.map(p => {
    const div = p.divisionId ? divMap.get(p.divisionId) : undefined;
    const projMilestones = milestonesByProject.get(p.id) || [];
    const projRisks = risksByProject.get(p.id) || [];

    return {
      id: p.id,
      name: p.name,
      description: p.description ?? null,
      projectType: p.projectType ?? null,
      projectStatus: p.status ?? null,
      divisionId: p.divisionId ?? null,
      bu: div?.name ?? '',
      status: getProjectStatus(p.status).tone === 'neutral' ? getProjectStatus(p.status).key : getProjectStatus(p.status).tone,
      budget: { spent: parseBudgetNumber(p.budgetSpent), total: parseBudgetNumber(p.budgetTotal), unit: p.budgetUnit ?? '' },
      timeline: { elapsed: p.timelineElapsed ?? 0, total: p.timelineTotal ?? 0, unit: 'months' },
      deliverables: { completed: p.deliverablesDone ?? 0, total: p.deliverablesTotal ?? 0 },
      scope: p.scopeDelivered ? { delivered: p.scopeDelivered, total: p.scopeTotal ?? 0, unit: p.scopeUnit ?? 'features' } : undefined,
      milestones: projMilestones.map(m => ({ name: m.name, date: m.targetDate?.toISOString().split('T')[0] ?? '', status: m.status ?? 'pending' })),
      risks: projRisks.map(r => r.name ?? ''),
      nextMilestone: p.nextMilestone ?? (projMilestones[0]?.name ?? ''),
      safe: {
        velocity: parseInt(p.velocity ?? '0'),
        predictability: parseInt(p.predictability ?? '0'),
        flowEfficiency: parseInt(p.flowEfficiency ?? '0'),
        currentPI: p.currentPi ?? 'PI 25.1',
        epicId: p.epicId ?? '',
        epicName: p.epicName ?? '',
        epicProgress: parseInt(p.epicProgress ?? '0'),
        okr: p.okrObjective ? { objective: p.okrObjective, keyResult: p.okrKeyResult ?? '', progress: p.okrProgress ?? 0 } : undefined,
        piTrend: parseJson(p.piTrend, []),
      },
      safeStage: p.safeStage ?? 'funnel',
      aiSignals: parseJson(p.aiSignals, []),
      proactiveActions: parseJson(p.proactiveActions, []),
      trendData: parseJson(p.trendData, []),
    };
  });

  const vroPrograms: VROProgram[] = allProjects.map(p => {
    const div = p.divisionId ? divMap.get(p.divisionId) : undefined;
    return {
      id: `vro-${p.id}`,
      name: p.name,
      bu: div?.name ?? '',
      valueStatus: p.valueStatus ?? 'on-track',
      expectedROI: p.expectedRoi ?? '',
      roiValue: parseRoiPercent(p.expectedRoi),
      valueRealized: null,
      strategicAlignment: p.strategicAlignment ?? 85,
      aiInsight: p.aiInsight ?? '',
      prediction: p.prediction ?? '',
      keyOutcomes: parseJson(p.keyOutcomes, []),
      collaborators: parseJson(p.collaborators, []),
      riskMitigation: p.riskMitigation ?? '',
      safe: {
        velocity: parseInt(p.velocity ?? '0'),
        predictability: parseInt(p.predictability ?? '0'),
        flowEfficiency: parseInt(p.flowEfficiency ?? '0'),
        currentPI: p.currentPi ?? 'PI 25.1',
        epicId: p.epicId ?? '',
        epicName: p.epicName ?? '',
        epicProgress: parseInt(p.epicProgress ?? '0'),
        okr: p.okrObjective ? { objective: p.okrObjective, keyResult: p.okrKeyResult ?? '', progress: p.okrProgress ?? 0 } : undefined,
        piTrend: parseJson(p.piTrend, []),
      },
      aiSignals: parseJson(p.aiSignals, []),
      proactiveActions: parseJson(p.proactiveActions, []),
      trendData: parseJson(p.trendData, []),
    };
  });

  const categoryMap = new Map(allEnterpriseRiskCategories.map(c => [c.id, c]));
  const defaultCategories = ['environmental', 'regulatory', 'non-financial', 'market', 'operational'];

  const riskIssues: RiskIssue[] = allEnterpriseRisks
    .slice(0, 8)
    .map((r, idx) => {
      const cat = categoryMap.get(r.categoryId);
      return {
        id: r.id,
        category: cat?.name ?? defaultCategories[idx % defaultCategories.length],
        name: r.name,
        severity: r.severity ?? 'medium',
        trend: r.trend ?? 'stable',
        description: r.description ?? '',
        exposure: '',
        mitigation: '',
        owner: '',
        aiAlert: undefined,
        lastReview: new Date().toISOString().split('T')[0],
        source: 'Enterprise Risk Management',
      };
    });

  const buPortfolios: BUPortfolio[] = allDivisions
    .filter(d => !['div-corporate', 'div-life'].includes(d.id))
    .map(div => {
      const divPmoProjects = pmoProjects.filter(p => p.bu === div.name);
      const divVroPrograms = vroPrograms.filter(p => p.bu === div.name);

      const budgetSummary = aggregateProjectBudgets(allProjects.filter(p => p.divisionId === div.id));
      const totalBudget = budgetSummary.totalBudget;
      const budgetSpent = budgetSummary.totalSpent;
      const valueRealized = null;
      const expectedValue = null;
      const avgVelocity = divPmoProjects.length > 0 ? Math.round(divPmoProjects.reduce((s, p) => s + p.safe.velocity, 0) / divPmoProjects.length) : 0;
      const avgPredictability = divPmoProjects.length > 0 ? Math.round(divPmoProjects.reduce((s, p) => s + p.safe.predictability, 0) / divPmoProjects.length) : 0;
      const avgFlowEfficiency = divPmoProjects.length > 0 ? Math.round(divPmoProjects.reduce((s, p) => s + p.safe.flowEfficiency, 0) / divPmoProjects.length) : 0;
      const statusSummary = summarizeProjectStatuses(divPmoProjects);
      const healthScore = statusSummary.healthScore;
      const avgAlignment = divVroPrograms.length > 0 ? Math.round(divVroPrograms.reduce((s, p) => s + p.strategicAlignment, 0) / divVroPrograms.length) : 85;

      const topSignal = divPmoProjects.flatMap(p => p.aiSignals)[0] ?? { type: 'insight', message: 'Operating within normal parameters', confidence: 70, dataSource: 'Portfolio analytics' };
      const topAction = divPmoProjects.flatMap(p => p.proactiveActions)[0] ?? { id: `port-${div.id}`, action: 'Continue current trajectory', impact: 'Maintain performance', urgency: 'this-month', type: 'accelerate' };

      return {
        id: `portfolio-${div.id.replace('div-', '')}`,
        name: div.name,
        description: div.description ?? '',
        projectCount: divPmoProjects.length,
        programCount: divVroPrograms.length,
        totalBudget,
        budgetSpent,
        budgetSummary,
        statusSummary,
        valueRealized,
        expectedValue,
        healthScore,
        strategicAlignment: avgAlignment,
        activeEpics: divPmoProjects.length * 2,
        completedEpics: Math.floor(divPmoProjects.length * 1.5),
        currentPI: divPmoProjects[0]?.safe.currentPI ?? 'PI 25.1',
        velocity: avgVelocity,
        predictability: avgPredictability,
        flowEfficiency: avgFlowEfficiency,
        topAISignal: topSignal,
        topAction: topAction,
        okrs: divVroPrograms.slice(0, 2).map(p => ({
          objective: p.safe.okr?.objective ?? p.name,
          progress: p.safe.okr?.progress ?? 50,
          status: (p.safe.okr?.progress ?? 50) >= 60 ? 'on-track' : (p.safe.okr?.progress ?? 50) >= 30 ? 'at-risk' : 'behind',
        })),
      };
    });

  const pmoSummary = {
    totalProjects: pmoProjects.length,
    ...summarizeProjectStatuses(allProjects),
    totalBudget: aggregateProjectBudgets(allProjects).totalBudget,
    totalSpent: aggregateProjectBudgets(allProjects).totalSpent,
    budgetSummary: aggregateProjectBudgets(allProjects),
  };

  const vroSummary = {
    totalPrograms: vroPrograms.length,
    accelerating: vroPrograms.filter(p => p.valueStatus === 'accelerating').length,
    onTrack: vroPrograms.filter(p => p.valueStatus === 'on-track').length,
    atRisk: vroPrograms.filter(p => p.valueStatus === 'at-risk').length,
    totalExpectedROI: null,
    averageExpectedROI: averageExpectedRoi(allProjects.map(p => p.expectedRoi)),
    totalRealized: null,
    avgStrategicAlignment: vroPrograms.length > 0 ? Math.round(vroPrograms.reduce((s, p) => s + p.strategicAlignment, 0) / vroPrograms.length) : 0,
  };

  const riskSummary = {
    total: riskIssues.length,
    critical: riskIssues.filter(r => r.severity === 'critical').length,
    high: riskIssues.filter(r => r.severity === 'high').length,
    medium: riskIssues.filter(r => r.severity === 'medium').length,
    worsening: riskIssues.filter(r => r.trend === 'worsening').length,
    withAIAlerts: riskIssues.filter(r => r.aiAlert).length,
  };

  const safeEntities = {
    strategicThemes: allStrategicThemes,
    valueStreams: allValueStreams,
    epics: allEpics,
    features: allFeatures,
    stories: allStories,
    tasks: allTasks,
    arts: allArts,
    teams: allTeams,
  };

  return {
    pmoProjects,
    vroPrograms,
    riskIssues,
    buPortfolios,
    pmoSummary,
    vroSummary,
    riskSummary,
    safeEntities,
  };
}
