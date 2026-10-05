import { useQuery } from "@tanstack/react-query";
import type { EnrichedProject } from "@/lib/projects";
import { parseBudgetNumber } from "@shared/projectBudget";
import { getProjectStatus } from "@shared/projectStatus";
import { parseRoiPercent } from "@shared/projectRoi";
import type { AllianzFinancialScenario } from "@shared/allianzFinancialScenario";

const MS_PER_MONTH = 1000 * 60 * 60 * 24 * 30.4375;

/**
 * Derive a project's timeline (in MONTHS) from its start/end dates. The stored
 * `timeline_elapsed`/`timeline_total` columns are unreliable across tenants
 * (some hold months, some days, some arbitrary caps), so dates are the source
 * of truth. Returns {0,0} only when dates are missing/invalid.
 */
function computeTimelineFromDates(
  startDate?: string,
  endDate?: string,
  status?: string,
): { elapsed: number; total: number; unit: "months" } {
  const start = startDate ? new Date(startDate) : null;
  const end = endDate ? new Date(endDate) : null;
  if (!start || !end || isNaN(start.getTime()) || isNaN(end.getTime())) {
    return { elapsed: 0, total: 0, unit: "months" };
  }
  const total = Math.max(1, Math.round((end.getTime() - start.getTime()) / MS_PER_MONTH));
  const isDone = (status || "").toLowerCase() === "completed";
  let elapsed = isDone
    ? total
    : Math.round((Date.now() - start.getTime()) / MS_PER_MONTH);
  elapsed = Math.min(total, Math.max(0, elapsed));
  return { elapsed, total, unit: "months" };
}

/**
 * Compute deliverables progress from multiple sources with smart fallbacks:
 * 1. Features (if any exist in features table)
 * 2. Project's own deliverablesDone/deliverablesTotal fields
 * 3. Stories + Tasks combined
 * 4. Timeline-based estimate as last resort
 */
function computeDeliverables(p: APIProject): { completed: number; total: number } {
  // Priority 1: Use features if we have them
  if (p.featureCount && p.featureCount > 0) {
    return { completed: p.featureDoneCount ?? 0, total: p.featureCount };
  }

  // Priority 2: Use project's stored deliverables fields
  const storedTotal = parseInt(String(p.deliverablesTotal || '0')) || 0;
  const storedDone = parseInt(String(p.deliverablesDone || '0')) || 0;
  if (storedTotal > 0) {
    return { completed: storedDone, total: storedTotal };
  }

  // Priority 3: Use stories + tasks combined as proxy
  const storyTotal = p.storyCount || 0;
  const storyDone = p.storyDoneCount || 0;
  const taskTotal = p.taskCount || 0;
  const taskDone = p.taskDoneCount || 0;
  const combinedTotal = storyTotal + taskTotal;
  if (combinedTotal > 0) {
    return { completed: storyDone + taskDone, total: combinedTotal };
  }

  // Priority 4: Estimate from timeline (assumes linear progress)
  const timelineTotal = parseInt(String(p.timelineTotal || '0')) || 0;
  const timelineElapsed = parseInt(String(p.timelineElapsed || '0')) || 0;
  if (timelineTotal > 0) {
    // Create synthetic deliverables based on timeline (10 units = 100%)
    const syntheticTotal = 10;
    const syntheticDone = Math.round((timelineElapsed / timelineTotal) * syntheticTotal);
    return { completed: Math.min(syntheticDone, syntheticTotal), total: syntheticTotal };
  }

  // No data available
  return { completed: 0, total: 0 };
}

export interface APIProjectDependency {
  id?: string;
  projectId?: string;
  sourceProjectId?: string;
  targetProjectId?: string | null;
  projectName?: string;
  targetProjectName?: string;
  name?: string;
  dependencyType?: string;
  type?: string;
  dependencyScope?: "project" | "external" | "unresolved";
  status?: string;
  health?: string;
  description?: string | null;
  impactIfDelayed?: string | null;
  financialImpact?: number;
}

export interface APIProject {
  id: string;
  name: string;
  description: string;
  status: string;
  businessUnitId: string;
  startDate: string;
  endDate: string;
  priority: "critical" | "high" | "medium" | "low";
  expectedRoi: string;
  roiValue: string;
  divisionId: string;
  artName: string;
  portfolioTheme: string;
  safeStage: string;
  currentPi: string;
  totalPis: string;
  velocity: string;
  predictability: string;
  flowEfficiency: string;
  epicId: string;
  epicName: string;
  epicProgress: string;
  budgetSpent: string;
  budgetTotal: string;
  budgetUnit: string;
  createdAt: string;
  featureCount: number;
  featureDoneCount?: number;
  storyCount: number;
  storyDoneCount?: number;
  taskCount: number;
  taskDoneCount?: number;
  resourceCount: number;
  dependencyCount: number;
  projectDependencyCount?: number;
  externalFactorCount?: number;
  unresolvedDependencyCount?: number;
  dependencyRecordCount?: number;
  okrObjective?: string;
  okrKeyResult?: string;
  okrProgress?: number;
  aiRecommendation?: string;
  aiInsight?: string | null;
  timelineElapsed?: number | string;
  timelineTotal?: number | string;
  deliverablesDone?: number | string;
  deliverablesTotal?: number | string;
  alerts?: any[];
  interventions?: any[];
  dependencies?: APIProjectDependency[];
  risks?: any[];
  milestones?: any[];
  nextMilestone?: string;
  riskCount?: number;
  safeContext?: {
    portfolio?: {
      id: string;
      name: string;
      strategicTheme?: string;
      lpmCadence?: string;
      budgetTotal?: string;
      budgetAllocated?: string;
    };
    valueStream?: {
      id: string;
      name: string;
      type?: string;
      owner?: string;
      flowEfficiency?: string;
      leadTime?: string;
    };
    art?: {
      id: string;
      name: string;
      releaseTrainEngineer?: string;
      productManager?: string;
      systemArchitect?: string;
      piCadence?: string;
      teamCount?: string;
      velocity?: string;
      predictability?: string;
    };
    team?: {
      id: string;
      name: string;
      type?: string;
      scrumMaster?: string;
      productOwner?: string;
      techLead?: string;
      memberCount?: string;
      capacity?: string;
      velocity?: string;
    };
    programIncrement?: {
      id: string;
      name: string;
      piNumber?: string;
      startDate?: string;
      endDate?: string;
      status?: string;
      committedPoints?: string;
      deliveredPoints?: string;
      predictability?: string;
    };
  };
}

export function mapAPIProjectToEnriched(p: APIProject): EnrichedProject {
  // Map alerts to aiSignals format - matches AISignal interface
  const alertSignals = (p.alerts || []).map(alert => ({
    type: mapAlertCategory(alert.category),
    message: alert.message || alert.title,
    confidence: alert.metadata?.confidence || 75,
    dataSource: alert.source || 'AI Agent'
  }));
  const interventionSignals = (p.interventions || []).map(inv => ({
    type: mapInterventionType(inv.type) as any,
    message: inv.suggestedAction || inv.title || inv.description || '',
    confidence: inv.confidence || 80,
    dataSource: inv.agentId || 'AI Agent'
  }));
  const aiSignals = [...alertSignals, ...interventionSignals];

  // Map interventions to proactiveActions format - matches ProactiveAction interface
  const proactiveActions = (p.interventions || []).map((inv, idx) => ({
    id: inv.id || `action-${idx}`,
    action: inv.suggestedAction || inv.title,
    impact: inv.impact || '',
    urgency: mapUrgency(inv.severity),
    type: mapInterventionType(inv.type),
    isAutonomous: inv.isAutonomous || false
  }));

  // Map dependencies - matches ProjectDependency interface
  const dependencies = (p.dependencies || []).map(dep => ({
    id: dep.id,
    projectId: dep.targetProjectId || dep.projectId || '',
    targetProjectId: dep.targetProjectId || undefined,
    targetProjectName: dep.targetProjectName,
    dependencyScope: dep.dependencyScope,
    name: dep.name,
    projectName: dep.projectName || dep.targetProjectName || dep.name || "Unknown Dependency",
    type: mapDependencyType(dep.dependencyType || dep.type || ""),
    health: mapHealthStatus(dep.status || dep.health),
    description: dep.description || `Dependency on ${dep.name || dep.targetProjectName || "Unknown Dependency"}`,
    impactIfDelayed: dep.impactIfDelayed || undefined,
    financialImpact: dep.financialImpact,
  }));

  return {
    id: p.id,
    name: p.name,
    bu: p.businessUnitId || '',
    divisionId: p.divisionId || '',
    description: p.description,
    expectedROI: p.expectedRoi,
    roiValue: parseRoiPercent(p.expectedRoi),
    priority: p.priority,
    aiRecommendation: p.aiRecommendation || "",
    status: getProjectStatus(p.status).key,
    budget: {
      spent: parseBudgetNumber(p.budgetSpent),
      total: parseBudgetNumber(p.budgetTotal),
      unit: p.budgetUnit || "",
    },
    timeline: computeTimelineFromDates(p.startDate, p.endDate, p.status),
    deliverables: computeDeliverables(p),
    risks: [],
    nextMilestone: p.nextMilestone || "",
    safe: {
      velocity: parseInt(p.velocity) || parseInt(p.safeContext?.team?.velocity || '0') || parseInt(p.safeContext?.art?.velocity || '0') || 0,
      predictability: parseInt(p.predictability?.replace('%', '') || '0') || parseInt(p.safeContext?.programIncrement?.predictability || '0') || parseInt(p.safeContext?.art?.predictability || '0') || 0,
      flowEfficiency: parseInt(p.flowEfficiency) || parseInt(p.safeContext?.valueStream?.flowEfficiency || '0') || 0,
      currentPI: p.currentPi || p.safeContext?.programIncrement?.piNumber || '',
      epicId: p.epicId,
      epicName: p.epicName,
      epicProgress: parseInt(p.epicProgress) || 0,
      okr: p.okrObjective ? {
        objective: p.okrObjective,
        keyResult: p.okrKeyResult || '',
        progress: p.okrProgress || 0
      } : undefined,
      piTrend: [],
      // Full SAFe context from database
      portfolio: p.safeContext?.portfolio,
      valueStream: p.safeContext?.valueStream,
      art: p.safeContext?.art,
      team: p.safeContext?.team,
      programIncrement: p.safeContext?.programIncrement,
    },
    safeStage: p.safeStage as any,
    aiSignals,
    proactiveActions,
    trendData: [],
    dependencies,
    dependencyCount: p.dependencyCount ?? p.projectDependencyCount ?? 0,
    projectDependencyCount: p.projectDependencyCount ?? p.dependencyCount ?? 0,
    externalFactorCount: p.externalFactorCount ?? 0,
    unresolvedDependencyCount: p.unresolvedDependencyCount ?? 0,
    dependencyRecordCount: p.dependencyRecordCount ?? 0,
    artName: p.artName || p.safeContext?.art?.name || '',
    portfolioTheme: p.portfolioTheme || p.safeContext?.portfolio?.strategicTheme || '',
    currentPI: parseInt(p.currentPi?.replace(/\D/g, "") || "0") || 0,
    totalPIs: parseInt(p.totalPis) || 0,
    velocity: parseInt(p.velocity) || parseInt(p.safeContext?.team?.velocity || '0') || 0,
    featureCount: p.featureCount || 0,
    storyCount: p.storyCount || 0,
    taskCount: p.taskCount || 0,
  };
}

function mapUrgency(severity: string): 'immediate' | 'this-week' | 'this-month' {
  if (severity === 'critical' || severity === 'high') return 'immediate';
  if (severity === 'medium') return 'this-week';
  return 'this-month';
}

function mapAlertCategory(category: string): 'warning' | 'opportunity' | 'insight' | 'prediction' {
  if (category === 'risk') return 'warning';
  if (category === 'opportunity') return 'opportunity';
  if (category === 'insight') return 'insight';
  return 'insight';
}

function mapInterventionType(type: string): 'mitigate' | 'accelerate' | 'investigate' | 'escalate' {
  if (type === 'risk' || type === 'quality') return 'mitigate';
  if (type === 'budget') return 'investigate';
  if (type === 'timeline') return 'accelerate';
  return 'investigate';
}

function mapDependencyType(type: string): 'blocks' | 'blocked-by' | 'related' {
  if (type === 'blocked-by') return 'blocked-by';
  if (type === 'blocks') return 'blocks';
  return 'related';
}

export function mapHealthStatus(status: unknown): 'green' | 'yellow' | 'red' | 'neutral' {
  const tone = getProjectStatus(status).tone;
  return tone === 'amber' ? 'yellow' : tone;
}

export function useEnrichedProjects() {
  return useQuery<EnrichedProject[], Error>({
    queryKey: ["projects", "enriched"],
    queryFn: async () => {
      const [projectsRes, divisionsRes] = await Promise.all([
        fetch("/api/projects/enriched"),
        fetch("/api/divisions"),
      ]);
      if (!projectsRes.ok) {
        throw new Error("Failed to fetch projects");
      }
      const data: APIProject[] = await projectsRes.json();
      const divisions: { id: string; name: string }[] = divisionsRes.ok
        ? await divisionsRes.json()
        : [];
      const divMap = new Map<string, string>();
      for (const d of divisions) {
        divMap.set(d.id, d.name);
        const bare = d.id.startsWith('div-') ? d.id.slice(4) : d.id;
        divMap.set(bare, d.name);
        divMap.set(`div-${bare}`, d.name);
      }
      return data.map(p => {
        const enriched = mapAPIProjectToEnriched(p);
        const resolvedName = (p.divisionId && divMap.get(p.divisionId))
          || (p.businessUnitId && divMap.get(p.businessUnitId))
          || null;
        if (resolvedName) {
          enriched.bu = resolvedName;
        }
        return enriched;
      });
    },
    staleTime: 30000,
  });
}

export function useProjectsByBU(businessUnit: string | string[]) {
  const { data: allProjects, ...rest } = useEnrichedProjects();
  const buList = Array.isArray(businessUnit) ? businessUnit : [businessUnit];
  const filtered = allProjects?.filter((p) => buList.includes(p.bu)) || [];
  return { data: filtered, ...rest };
}

export interface FullProject {
  project: APIProject;
  features: any[];
  stories: any[];
  tasks: any[];
  resources: any[];
  milestones: any[];
  dependencies: APIProjectDependency[];
  dependencyCount?: number;
  projectDependencyCount?: number;
  externalFactorCount?: number;
  unresolvedDependencyCount?: number;
  dependencyRecordCount?: number;
  risks: any[];
  financials: any;
  financialScenario?: AllianzFinancialScenario;
}

export function useFullProject(projectId: string) {
  return useQuery<FullProject, Error>({
    queryKey: ["project", projectId, "full"],
    queryFn: async () => {
      const response = await fetch(`/api/projects/${projectId}/full`);
      if (!response.ok) {
        throw new Error("Failed to fetch project");
      }
      return response.json();
    },
    enabled: !!projectId,
    staleTime: 30000,
  });
}
