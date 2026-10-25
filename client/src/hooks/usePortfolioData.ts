import { useQuery } from "@tanstack/react-query";
import { Zap, Target, Scale, ShieldCheck, Eye, Network, TrendingDown, ListFilter } from "lucide-react";
import type { aggregateProjectBudgets } from "@shared/projectBudget";
import type { summarizeProjectStatuses } from "@shared/projectStatus";

export interface AISignal {
  type: string;
  message: string;
  confidence: number;
  dataSource: string;
}

export interface ProactiveAction {
  id: string;
  action: string;
  impact: string;
  urgency: string;
  type: string;
  isAutonomous?: boolean;
}

export interface TrendPoint {
  week: string;
  value: number;
}

export interface SAFeMetrics {
  velocity: number;
  predictability: number;
  flowEfficiency: number;
  currentPI: string;
  epicId: string;
  epicName: string;
  epicProgress: number;
  okr?: { objective: string; keyResult: string; progress: number };
  piTrend: { pi: string; velocity: number; predictability: number }[];
  portfolio?: { id: string; name: string; strategicTheme?: string; lpmCadence?: string; budgetTotal?: string; budgetAllocated?: string; };
  valueStream?: { id: string; name: string; type?: string; owner?: string; flowEfficiency?: string; leadTime?: string; };
  art?: { id: string; name: string; releaseTrainEngineer?: string; productManager?: string; systemArchitect?: string; piCadence?: string; teamCount?: string; velocity?: string; predictability?: string; };
  team?: { id: string; name: string; type?: string; scrumMaster?: string; productOwner?: string; techLead?: string; memberCount?: string; capacity?: string; velocity?: string; };
  programIncrement?: { id: string; name: string; piNumber?: string; startDate?: string; endDate?: string; status?: string; committedPoints?: string; deliveredPoints?: string; predictability?: string; };
}

export type SAFePortfolioStage = "funnel" | "reviewing" | "analyzing" | "portfolio-backlog" | "implementing" | "done";

export interface PMOProject {
  id: string;
  name: string;
  description?: string | null;
  projectType?: "traditional" | "use-case" | null;
  projectStatus?: string | null;
  divisionId?: string | null;
  bu: string;
  status: string;
  budget: { spent: number | null; total: number | null; unit: string };
  timeline: { elapsed: number; total: number; unit: string };
  deliverables: { completed: number; total: number };
  scope?: { delivered: number; total: number; unit: string };
  milestones?: { name: string; date: string; status: string }[];
  risks: string[];
  nextMilestone: string;
  safe: SAFeMetrics;
  safeStage: SAFePortfolioStage;
  aiSignals: AISignal[];
  proactiveActions: ProactiveAction[];
  trendData: TrendPoint[];
}

export interface VROProgram {
  id: string;
  name: string;
  bu: string;
  valueStatus: "accelerating" | "on-track" | "at-risk" | "blocked";
  expectedROI: string;
  roiValue: number | null;
  valueRealized: number | null;
  strategicAlignment: number;
  aiInsight: string;
  prediction: string;
  keyOutcomes: { outcome: string; progress: number; target: number; unit: string }[];
  collaborators: string[];
  riskMitigation: string;
  safe: SAFeMetrics;
  aiSignals: AISignal[];
  proactiveActions: ProactiveAction[];
  trendData: TrendPoint[];
}

export interface RiskIssue {
  id: string;
  category: string;
  name: string;
  severity: string;
  trend: string;
  description: string;
  exposure: string;
  mitigation: string;
  owner: string;
  aiAlert?: string;
  lastReview: string;
  source: string;
}

export interface BUPortfolio {
  id: string;
  name: string;
  description: string;
  projectCount: number;
  programCount: number;
  totalBudget: number | null;
  budgetSpent: number | null;
  valueRealized: number | null;
  expectedValue: number | null;
  budgetSummary: ReturnType<typeof aggregateProjectBudgets>;
  statusSummary: ReturnType<typeof summarizeProjectStatuses>;
  healthScore: number | null;
  strategicAlignment: number;
  activeEpics: number;
  completedEpics: number;
  currentPI: string;
  velocity: number;
  predictability: number;
  flowEfficiency: number;
  topAISignal: AISignal;
  topAction: ProactiveAction;
  okrs: { objective: string; progress: number; status: string }[];
}

export interface PortfolioData {
  pmoProjects: PMOProject[];
  vroPrograms: VROProgram[];
  riskIssues: RiskIssue[];
  buPortfolios: BUPortfolio[];
  pmoSummary: {
    totalProjects: number;
    green: number;
    amber: number;
    red: number;
    totalBudget: number | null;
    totalSpent: number | null;
    planning: number;
    unknown: number;
    other: number;
    budgetSummary: ReturnType<typeof aggregateProjectBudgets>;
  };
  vroSummary: {
    totalPrograms: number;
    accelerating: number;
    onTrack: number;
    atRisk: number;
    totalExpectedROI: number | null;
    totalRealized: number | null;
    avgStrategicAlignment: number;
  };
  riskSummary: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    worsening: number;
    withAIAlerts: number;
  };
  safeEntities: {
    strategicThemes: any[];
    valueStreams: any[];
    epics: any[];
    features: any[];
    stories: any[];
    tasks: any[];
    arts: any[];
    teams: any[];
  };
}

export function usePortfolioData() {
  return useQuery<PortfolioData>({
    queryKey: ["/api/portfolio-data"],
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

export function usePMOProjects() {
  const { data, isLoading, error } = usePortfolioData();
  return {
    pmoProjects: data?.pmoProjects ?? [],
    pmoSummary: data?.pmoSummary ?? { totalProjects: 0, green: 0, amber: 0, red: 0, planning: 0, unknown: 0, other: 0, totalBudget: null, totalSpent: null },
    isLoading,
    error,
  };
}

export function useVROPrograms() {
  const { data, isLoading, error } = usePortfolioData();
  return {
    vroPrograms: data?.vroPrograms ?? [],
    vroSummary: data?.vroSummary ?? { totalPrograms: 0, accelerating: 0, onTrack: 0, atRisk: 0, totalExpectedROI: null, totalRealized: null, avgStrategicAlignment: 0 },
    isLoading,
    error,
  };
}

export function useRiskIssues() {
  const { data, isLoading, error } = usePortfolioData();
  return {
    riskIssues: data?.riskIssues ?? [],
    riskSummary: data?.riskSummary ?? { total: 0, critical: 0, high: 0, medium: 0, worsening: 0, withAIAlerts: 0 },
    isLoading,
    error,
  };
}

export function useBUPortfolios() {
  const { data, isLoading, error } = usePortfolioData();
  return {
    buPortfolios: data?.buPortfolios ?? [],
    isLoading,
    error,
  };
}

export function useSafeEntities() {
  const { data, isLoading, error } = usePortfolioData();
  return {
    strategicThemes: data?.safeEntities?.strategicThemes ?? [],
    valueStreams: data?.safeEntities?.valueStreams ?? [],
    epics: data?.safeEntities?.epics ?? [],
    features: data?.safeEntities?.features ?? [],
    stories: data?.safeEntities?.stories ?? [],
    tasks: data?.safeEntities?.tasks ?? [],
    arts: data?.safeEntities?.arts ?? [],
    teams: data?.safeEntities?.teams ?? [],
    isLoading,
    error,
  };
}

export const SAFE_STAGES: SAFePortfolioStage[] = [
  'funnel', 'reviewing', 'analyzing', 'portfolio-backlog', 'implementing', 'done'
];

export const SAFE_STAGE_LABELS: Record<SAFePortfolioStage, string> = {
  'funnel': 'Funnel',
  'reviewing': 'Reviewing',
  'analyzing': 'Analyzing',
  'portfolio-backlog': 'Portfolio Backlog',
  'implementing': 'Implementing',
  'done': 'Done'
};

export const GROUP_FUNCTIONS = [
  'Motor Insurance',
  'Non-Motor Insurance',
  'Health Insurance',
  'Agency Network',
  'Distribution'
] as const;

export type GroupFunction = typeof GROUP_FUNCTIONS[number];

export function getStageCounts(projects: PMOProject[]) {
  const counts: Record<SAFePortfolioStage, number> = {
    funnel: 0, reviewing: 0, analyzing: 0, 'portfolio-backlog': 0, implementing: 0, done: 0,
  };
  for (const p of projects) {
    if (p.safeStage in counts) counts[p.safeStage as SAFePortfolioStage]++;
  }
  return counts;
}

export function getGroupFunctionCounts(projects: PMOProject[]) {
  const counts: Record<string, number> = {};
  for (const p of projects) {
    counts[p.bu] = (counts[p.bu] || 0) + 1;
  }
  return counts;
}

export function getProjectsByMetricId(_metricId: string, projects: PMOProject[]) {
  return projects;
}

export interface VROMetric {
  name: string;
  cadence: string;
}

export interface Challenge {
  id: string;
  number: number;
  title: string;
  problem: string;
  solution: string;
  mechanism: string[];
  metrics: { label: string; before?: string; after?: string; value?: string }[];
  vroMetrics: VROMetric[];
  coreTrackingFields: string[];
  icon: any;
  themes: string[];
  relatedIds: string[];
  strategicAlignment: string[];
}

const ICON_MAP: Record<string, any> = { Zap, Target, Scale, ShieldCheck, Eye, Network, TrendingDown, ListFilter };

function getIconComponent(name: string) {
  return ICON_MAP[name] ?? Zap;
}

export function useChallenges() {
  return useQuery<Challenge[]>({
    queryKey: ["/api/challenges"],
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    select: (data: any[]) => data.map(c => ({
      ...c,
      mechanism: typeof c.mechanism === 'string' ? JSON.parse(c.mechanism) : (c.mechanism ?? []),
      metrics: typeof c.metrics === 'string' ? JSON.parse(c.metrics) : (c.metrics ?? []),
      vroMetrics: typeof c.vroMetrics === 'string' ? JSON.parse(c.vroMetrics) : (c.vroMetrics ?? []),
      coreTrackingFields: typeof c.coreTrackingFields === 'string' ? JSON.parse(c.coreTrackingFields) : (c.coreTrackingFields ?? []),
      themes: typeof c.themes === 'string' ? JSON.parse(c.themes) : (c.themes ?? []),
      relatedIds: typeof c.relatedIds === 'string' ? JSON.parse(c.relatedIds) : (c.relatedIds ?? []),
      strategicAlignment: typeof c.strategicAlignment === 'string' ? JSON.parse(c.strategicAlignment) : (c.strategicAlignment ?? []),
      icon: getIconComponent(c.iconName),
    })),
  });
}
