import { displayValueText } from "@/lib/valuePresentation";
import { ReportOkrContributions } from "@/components/ReportOkrContributions";
import { useAllianzDemo } from "@/lib/useAllianzDemo";
import { tenantFetch } from '@/lib/queryClient';
import { getActiveCurrencySymbol } from '../lib/utils';
import { formatMoney } from '../lib/formatters';
import { buildProjectRoi, formatRoiPercent } from "@shared/projectRoi";
import { formatRecordedBudget, normalizeProjectBudget, parseBudgetNumber } from "@shared/projectBudget";
import { formatProjectPi, parsePlannedPis } from "@shared/projectPi";
import { getPacificLifeReturnModel } from "@shared/pacificLifeProjectReturns";
import { ProjectRoiAnalysis } from "@/components/ProjectRoiAnalysis";
import { ProjectReturnScenarios } from "@/components/ProjectReturnScenarios";
import { ProjectFinancialScenario } from "@/components/ProjectFinancialScenario";
import { ProjectApplicationGenerator } from "@/components/value/ProjectApplicationGenerator";
import { LiveProjectKpis } from "@/components/value/LiveProjectKpis";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { useParams, useLocation, Link } from "wouter";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { useState, useMemo, useEffect } from "react";
import { usePageContext } from "@/contexts/PageContext";
import { useDivision } from "@/hooks/useCompanyData";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { motion, AnimatePresence } from "framer-motion";
import { 
  ArrowLeft,
  ArrowRight,
  Target, 
  Users, 
  Calendar, 
  DollarSign,
  AlertTriangle,
  CheckCircle,
  Clock,
  GitBranch,
  Link2,
  Sparkles,
  Brain,
  TrendingUp,
  BarChart3,
  ListTodo,
  Layers,
  ChevronDown,
  ChevronRight,
  FileText,
  Milestone as MilestoneIcon,
  Activity,
  ExternalLink,
  Loader2,
  X,
  AlertCircle,
  RefreshCw,
  ShieldAlert
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DrillDownDrawer } from "@/components/DrillDownDrawer";
import { PreDeployGateCard } from "@/components/PreDeployGateCard";
import { ExternalInfluencesPanel } from "@/components/ExternalInfluences";
import { RealWorldForcesPanel } from "@/components/RealWorldForcesPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProjectStatusBadge } from "@/components/ProjectStatusBadge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useFullProject } from "@/hooks/useProjects";
import { getProjectById } from "@/lib/projects";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { generateProjectInsights, SEVERITY_STYLES, type AIInsightItem, type PredictiveIndicator } from "@/lib/projectAIInsights";
import { EDITABLE_PROJECT_STATUSES, getProjectStatus, normalizeEditableProjectStatus } from "@shared/projectStatus";

function cs() { return getActiveCurrencySymbol(); }

interface Feature { id: string; name: string; description?: string; status?: string; storyPoints?: number; acceptanceCriteria?: string; stories?: Story[]; [key: string]: any; }
interface Story { id: string; name: string; description?: string; status?: string; storyPoints?: number; tasks?: Task[]; [key: string]: any; }
interface Task { id: string; name: string; description?: string; status?: string; assignee?: string; [key: string]: any; }
interface Milestone { id: string; name: string; targetDate?: string; status?: string; [key: string]: any; }
interface Resource { id: string; name: string; role?: string; allocation?: number; [key: string]: any; }
interface Dependency { id: string; name?: string; type?: string; status?: string; targetProjectName?: string; [key: string]: any; }

const priorityColors: Record<string, string> = {
  critical: 'bg-red-600 text-white',
  high: 'bg-orange-500 text-white',
  medium: 'bg-blue-500 text-white',
  low: 'bg-gray-400 text-white'
};

const stageLabels: Record<string, string> = {
  funnel: 'Funnel',
  reviewing: 'Reviewing',
  analyzing: 'Analyzing',
  backlog: 'Backlog',
  implementing: 'Implementing',
  done: 'Done'
};

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { setPageContext } = usePageContext();
  const [expandedFeatures, setExpandedFeatures] = useState<Set<string>>(new Set());
  const [expandedStories, setExpandedStories] = useState<Set<string>>(new Set());
  const [drilldownOpen, setDrilldownOpen] = useState(false);
  const [drilldownEntityType, setDrilldownEntityType] = useState('');
  const [drilldownEntityId, setDrilldownEntityId] = useState('');
  const [showSummary, setShowSummary] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const { currencySymbol: cSym, isDefault, companySlug, id: configId } = useCompanyConfig();
  const configResolved = useCompanyConfigResolved();
  const queryClient = useQueryClient();
  const allianzDemo = useAllianzDemo();
  const [executiveSummary, setExecutiveSummary] = useState<string | null>(null);
  const [statusDraft, setStatusDraft] = useState("");
  
  // Fetch project from database API
  const { data: fullProject, isLoading: isLoadingProject, isError: isProjectError, error: projectError } = useFullProject(params.id || '');
  const { data: projectWriteAccess } = useQuery<{ canEdit: boolean }>({
    queryKey: ["project-edit-capability", configId, params.id],
    queryFn: async () => {
      const query = new URLSearchParams({ projectId: params.id || "" });
      const response = await tenantFetch(`/api/kpis?${query}`, { headers: { "x-config-id": configId } });
      if (!response.ok) throw new Error(`Failed to check project editing access (${response.status})`);
      return response.json();
    },
    enabled: configResolved && Boolean(configId && params.id),
    staleTime: 60_000,
  });
  const projectStatusMutation = useMutation({
    mutationFn: async (status: string) => {
      const response = await tenantFetch(`/api/projects/${encodeURIComponent(params.id || "")}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-config-id": configId },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || `Failed to update project status (${response.status})`);
      }
      return response.json();
    },
    onSuccess: async () => {
      setStatusDraft("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["project", params.id, "full"] }),
        queryClient.invalidateQueries({ queryKey: ["portfolio-dora", configId] }),
        queryClient.invalidateQueries({ queryKey: ["value-streams-dashboard", configId] }),
        queryClient.invalidateQueries({ queryKey: ["projects", "enriched"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/business-case-lifecycle", { configId }] }),
      ]);
    },
  });
  const financialScenario = fullProject?.financialScenario;
  const projectType = fullProject?.project?.projectType ?? null;
  const projectBmad = fullProject?.project?.projectBmad ?? null;
  const linkedBusinessCase = (fullProject as any)?.businessCase || (fullProject as any)?.bc || null;
  const projectValueStreamId = (fullProject?.project as any)?.valueStreamId || "";
  const { data: projectValueStreams } = useQuery<{ valueStreams: Array<{ id: string; name: string }> }>({
    queryKey: ["value-streams-dashboard", configId, "group-predictability-v3-scopes"],
    queryFn: async () => {
      const response = await tenantFetch("/api/value-streams/dashboard", { headers: { "x-config-id": configId } });
      if (!response.ok) throw new Error(`Failed to load value streams (${response.status})`);
      return response.json();
    },
    enabled: configResolved && Boolean(configId && projectValueStreamId),
    staleTime: 30_000,
  });
  const linkedValueStream = projectValueStreams?.valueStreams.find(stream => stream.id === projectValueStreamId);
  const { data: projectCaseData } = useQuery<{
    cases: Array<{ lifecycle: {
      caseId: string; projectId: string | null; version: number;
      intake: { primarySkillId?: string | null; skillBundle: Array<{ skillId: string; version: string; trigger: string; responsibility: string }> };
    } }>;
  }>({
    queryKey: ["/api/business-case-lifecycle", { configId }],
    queryFn: async () => {
      const response = await tenantFetch("/api/business-case-lifecycle", { headers: { "x-config-id": configId } });
      if (!response.ok) throw new Error(`Failed to load linked value case (${response.status})`);
      return response.json();
    },
    enabled: configResolved && Boolean(configId && params.id),
    staleTime: 10_000,
  });
  const linkedValueCase = projectCaseData?.cases.find(({ lifecycle }) =>
    lifecycle.caseId === linkedBusinessCase?.id || lifecycle.projectId === params.id)?.lifecycle;
  const { data: divisionData } = useDivision(fullProject?.project?.divisionId || '');
  const returnModel = useMemo(
    () => fullProject?.project ? getPacificLifeReturnModel(fullProject.project) : null,
    [fullProject?.project],
  );
  
  // Transform API data to SAFeProject format for rendering
  const project = useMemo(() => {
    if (!fullProject?.project) return undefined;
    const p = fullProject.project;
    const features = fullProject.features || [];
    const stories = fullProject.stories || [];
    const tasks = fullProject.tasks || [];
    
    const mappedFeatures = features.map((f: any) => ({
      id: f.id,
      epicId: p.epicId || '',
      title: f.name,
      description: f.description || '',
      status: f.status || 'backlog',
      targetPI: parseFloat(p.currentPi?.replace(/[^\d.]/g, '') || '25.1'),
      wsjfScore: parseInt(f.wsjfScore) || 0,
      benefitHypothesis: '',
      acceptanceCriteria: f.acceptanceCriteria ? (() => { try { const parsed = JSON.parse(f.acceptanceCriteria); return Array.isArray(parsed) ? parsed : [f.acceptanceCriteria]; } catch { return [f.acceptanceCriteria]; } })() : [],
      dependencies: [],
      stories: stories.filter((s: any) => s.featureId === f.id).map((s: any) => ({
        id: s.id,
        featureId: s.featureId,
        title: s.name,
        description: s.description || '',
        status: s.status || 'backlog',
        storyPoints: parseInt(s.storyPoints) || 0,
        sprint: 1,
        assignedTeam: s.assignedTeam || 'Unassigned',
        acceptanceCriteria: s.acceptanceCriteria ? (() => { try { const parsed = JSON.parse(s.acceptanceCriteria); return Array.isArray(parsed) ? parsed : [s.acceptanceCriteria]; } catch { return [s.acceptanceCriteria]; } })() : [],
        tasks: tasks.filter((t: any) => t.storyId === s.id).map((t: any) => ({
          id: t.id,
          storyId: t.storyId,
          title: t.name,
          description: t.description || '',
          status: t.status || 'todo',
          assignee: t.assignee || 'Unassigned',
          estimatedHours: parseInt(t.effortHours) || 0,
          actualHours: t.status === 'done' ? parseInt(t.effortHours) || 0 : 0,
          priority: t.priority || 'medium'
        }))
      }))
    }));
    
    const budgetSpent = parseBudgetNumber(p.budgetSpent);
    const budgetTotal = parseBudgetNumber(p.budgetTotal);
    const normalizedBudget = normalizeProjectBudget(p);
    
    return {
      id: p.id,
      name: p.name,
      bu: divisionData?.name || p.businessUnitId || '',
      divisionId: p.divisionId || '',
      artName: p.artName || '',
      description: p.description || '',
      status: p.status as any,
      priority: p.priority as any,
      safeStage: p.safeStage as any || 'backlog',
      startDate: p.startDate?.split('T')[0] || '',
      targetEndDate: p.endDate?.split('T')[0] || '',
      currentPI: p.currentPi,
      totalPIs: parsePlannedPis(p.totalPis),
      portfolioTheme: p.portfolioTheme || '',
      velocity: parseInt(p.velocity) || 0,
      totalFTE: (fullProject.resources || []).length,
      qualityScore: (() => {
        const n = parseInt((p.predictability ?? '').toString().replace(/[^\d.]/g, ''), 10);
        return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 80;
      })(),
      burndownHealth: (() => {
        const flow = parseInt((p.flowEfficiency ?? '').toString().replace(/[^\d.]/g, ''), 10);
        if (Number.isFinite(flow)) return Math.max(0, Math.min(100, flow));
        const pred = parseInt((p.predictability ?? '').toString().replace(/[^\d.]/g, ''), 10);
        if (Number.isFinite(pred)) return Math.max(0, Math.min(100, pred));
        return 75;
      })(),
      financials: (() => {
        const bc: any = (fullProject as any).businessCase || (fullProject as any).bc || null;
        const bcSplit = bc?.cost_breakdown || bc?.costBreakdown || null;
        return {
          budget: budgetTotal,
          spent: budgetSpent,
          unit: p.budgetUnit || '',
          utilizationPct: normalizedBudget.utilizationPct,
          currency: normalizedBudget.currency,
          // Shared business-case costs are not this project's recorded spending.
          laborCost: null as number | null,
          vendorCost: null as number | null,
          infrastructureCost: null as number | null,
          contingency: null as number | null,
          roi: buildProjectRoi(p, fullProject.financials),
        };
      })(),
      features: mappedFeatures,
      milestones: (fullProject.milestones || []).map((m: any) => ({
        id: m.id,
        name: m.name,
        targetDate: m.targetDate,
        status: m.status || 'on-track',
        deliverables: m.deliverables ? (() => { try { const parsed = JSON.parse(m.deliverables); return Array.isArray(parsed) ? parsed : [m.deliverables]; } catch { return [m.deliverables]; } })() : [],
        piNumber: parseFloat((m.piNumber || '25.1').replace(/[^\d.]/g, '') || '1')
      })),
      resources: (fullProject.resources || []).map((r: any) => ({
        id: r.id,
        name: r.name,
        role: r.role,
        allocation: parseInt(r.allocation) || 100,
        team: r.team || 'Unassigned',
        costRate: parseInt(r.costRate) || 0
      })),
      dependencies: (fullProject.dependencies || []).map((d: any) => ({
        id: d.id,
        sourceProjectId: d.sourceProjectId || d.projectId,
        targetProjectId: d.targetProjectId,
        targetProjectName: d.targetProjectName,
        dependencyScope: d.dependencyScope,
        name: d.name || d.targetProjectName || 'Unknown Dependency',
        type: d.dependencyType || d.type || 'related',
        health: d.status || d.health || 'green',
        description: d.description || '',
        impactIfDelayed: d.impactIfDelayed || '',
        financialImpact: d.financialImpact
      })),
      dependencyCount: fullProject.dependencyCount ?? 0,
      projectDependencyCount: fullProject.projectDependencyCount ?? fullProject.dependencyCount ?? 0,
      externalFactorCount: fullProject.externalFactorCount ?? 0,
      unresolvedDependencyCount: fullProject.unresolvedDependencyCount ?? 0,
      riskFlags: (fullProject.risks || []).map((r: any) => displayValueText(r.description || r.name)).filter(Boolean),
      aiRecommendations: [
        financialScenario
          ? `5-year ROI estimate: ${formatRoiPercent(financialScenario.roiPercent)}`
          : `Expected ROI: ${returnModel ? `${formatRoiPercent(returnModel.roiPercent)} (illustrative ${returnModel.horizonYears}-year model)` : p.expectedRoi}`,
      ],
      vroInsights: [`Value aligned with ${p.portfolioTheme} strategic priorities`],
      pmoDataFeeds: [`Budget utilization: ${normalizedBudget.utilizationPct == null ? 'Awaiting entry' : `${Math.round(normalizedBudget.utilizationPct)}%`}`]
    };
  }, [fullProject, divisionData, returnModel, financialScenario]);

  // Rich AI insights derived from the actual project data
  const aiInsights = useMemo(() => {
    if (!fullProject?.project) return null;
    const p = fullProject.project;
    const budgetSpent = parseBudgetNumber(p.budgetSpent) ?? undefined;
    const budgetTotal = parseBudgetNumber(p.budgetTotal) ?? undefined;
    return generateProjectInsights(
      {
        id: p.id,
        name: p.name,
        status: p.status,
        priority: p.priority,
        safeStage: p.safeStage,
        startDate: p.startDate,
        targetEndDate: p.endDate,
        currentPI: p.currentPi || undefined,
        totalPIs: parsePlannedPis(p.totalPis) ?? undefined,
        velocity: parseInt(p.velocity) || undefined,
        predictability: parseInt(p.predictability) || undefined,
        flowEfficiency: parseInt(p.flowEfficiency) || undefined,
        epicProgress: parseInt(p.epicProgress) || undefined,
        expectedROI: financialScenario ? `${financialScenario.roiPercent}% 5-year EUR outlook` : returnModel ? `${returnModel.roiPercent}%` : p.expectedRoi,
        portfolioTheme: p.portfolioTheme,
        budgetSpent,
        budgetTotal,
        budgetUnit: p.budgetUnit,
        deliverablesDone: p.deliverablesDone !== undefined ? parseInt(String(p.deliverablesDone)) || undefined : undefined,
        deliverablesTotal: p.deliverablesTotal !== undefined ? parseInt(String(p.deliverablesTotal)) || undefined : undefined,
        timelineElapsed: p.timelineElapsed !== undefined ? parseInt(String(p.timelineElapsed)) || undefined : undefined,
        timelineTotal: p.timelineTotal !== undefined ? parseInt(String(p.timelineTotal)) || undefined : undefined,
        artName: p.artName,
        description: p.description,
      },
      {
        milestones: (fullProject.milestones || []).map((m: any) => ({ name: m.name, status: m.status, targetDate: m.targetDate })),
        resources: (fullProject.resources || []).map((r: any) => ({ role: r.role, allocation: r.allocation })),
        dependencies: (fullProject.dependencies || []).map((d: any) => ({ name: d.name || d.targetProjectName || '', health: d.status || d.health, impactIfDelayed: d.impactIfDelayed })),
        risks: (fullProject.risks || []).map((r: any) => ({ description: r.description || r.name, severity: r.severity || r.riskLevel })),
        features: (fullProject.features || []).map((f: any) => ({ status: f.status })),
      }
    );
  }, [fullProject, returnModel, financialScenario]);
  
  // Update page context for Ask PM chat
  const projectName = project?.name;
  const projectBU = project?.bu;
  useEffect(() => {
    if (projectName && projectBU) {
      setPageContext({
        pageType: 'project',
        entityId: params.id || '',
        entityName: projectName,
        businessUnit: projectBU,
        breadcrumb: ['Dashboard', projectBU, projectName]
      });
    }
  }, [projectName, projectBU, params.id, setPageContext]);
  
  if (isLoadingProject) {
    return (
      <div className="min-h-screen bg-gray-50" data-testid="loading-project">
        <header className="bg-white shadow-sm border-b">
          <div className="container mx-auto px-4 py-4">
            <div className="flex items-center gap-4">
              <Skeleton className="h-10 w-10 rounded" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-7 w-48" />
                <Skeleton className="h-4 w-32" />
              </div>
              <div className="text-right space-y-2">
                <Skeleton className="h-4 w-24 ml-auto" />
                <Skeleton className="h-8 w-32 ml-auto" />
              </div>
            </div>
          </div>
        </header>
        <main className="container mx-auto px-4 py-6 space-y-6">
          <div className="flex gap-2">
            {[1,2,3,4,5].map(i => <Skeleton key={i} className="h-9 w-28 rounded-md" />)}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2"><CardContent className="p-6 space-y-4">{[1,2,3].map(i => <Skeleton key={i} className="h-20 w-full rounded-lg" />)}</CardContent></Card>
            <Card><CardContent className="p-6 space-y-4">{[1,2,3,4].map(i => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}</CardContent></Card>
          </div>
        </main>
      </div>
    );
  }
  
  if (isProjectError) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-8" data-testid="error-project">
        <Alert variant="destructive" className="max-w-lg">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Failed to load project</AlertTitle>
          <AlertDescription className="mt-2">
            {projectError?.message || "An unexpected error occurred while loading the project."}
            <Button variant="outline" size="sm" className="mt-3 flex items-center gap-2" onClick={() => window.location.reload()}>
              <RefreshCw className="h-4 w-4" /> Retry
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Card className="p-8">
          <h2 className="text-xl font-bold mb-4">Project Not Found</h2>
          <p className="text-gray-600 mb-4">The project you're looking for doesn't exist.</p>
          <Button onClick={() => setLocation('/dashboard')}>Return to Dashboard</Button>
        </Card>
      </div>
    );
  }

  const toggleFeature = (featureId: string) => {
    setExpandedFeatures(prev => {
      const newSet = new Set(prev);
      if (newSet.has(featureId)) {
        newSet.delete(featureId);
      } else {
        newSet.add(featureId);
      }
      return newSet;
    });
  };

  const toggleStory = (storyId: string) => {
    setExpandedStories(prev => {
      const newSet = new Set(prev);
      if (newSet.has(storyId)) {
        newSet.delete(storyId);
      } else {
        newSet.add(storyId);
      }
      return newSet;
    });
  };

  const budgetUtilization = project.financials.utilizationPct;
  
  const totalStories = project.features.reduce((sum, f) => sum + f.stories.length, 0);
  const completedStories = project.features.reduce((sum, f) => 
    sum + f.stories.filter(s => s.status === 'done' || s.status === 'accepted').length, 0);
  
  const totalTasks = project.features.reduce((sum, f) => 
    sum + f.stories.reduce((sSum, s) => sSum + s.tasks.length, 0), 0);
  const completedTasks = project.features.reduce((sum, f) => 
    sum + f.stories.reduce((sSum, s) => sSum + s.tasks.filter(t => t.status === 'done').length, 0), 0);

  const openDrilldown = (entityType: string, entityId: string) => {
    setDrilldownEntityType(entityType);
    setDrilldownEntityId(entityId);
    setDrilldownOpen(true);
  };

  const handleDrilldownNavigate = (entityType: string, entityId: string) => {
    setDrilldownEntityType(entityType);
    setDrilldownEntityId(entityId);
  };

  const generateExecutiveSummary = async () => {
    setSummaryLoading(true);
    setShowSummary(true);
    try {
      const response = await tenantFetch('/api/ai/executive-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: params.id,
          projectName: project.name,
          projectData: {
            status: project.status,
            priority: project.priority,
            bu: project.bu,
            budget: formatRecordedBudget(project.financials.budget, project.financials.unit),
            budgetUnit: project.financials.unit || null,
            budgetUtilization,
            expectedRoi: financialScenario?.roiPercent ?? returnModel?.roiPercent ?? project.financials.roi.expectedPercent,
            returnModel: returnModel ? {
              horizonYears: returnModel.horizonYears,
              initialInvestmentMillions: returnModel.initialInvestmentMillions,
              annualOperatingCostMillions: returnModel.annualOperatingCostMillions,
              benefitDrivers: returnModel.benefitDrivers.map(({ label, annualBenefitMillions }) => ({
                label,
                annualBenefitMillions,
              })),
              totalBenefitsMillions: returnModel.totalBenefitsMillions,
              totalCostsMillions: returnModel.totalCostsMillions,
              roiPercent: returnModel.roiPercent,
              irrPercent: returnModel.irrPercent,
              paybackMonths: returnModel.paybackMonths,
              npvMillions: returnModel.npvMillions,
              discountRatePercent: returnModel.discountRatePercent,
              downsideRoiPercent: returnModel.downsideRoiPercent,
              upsideRoiPercent: returnModel.upsideRoiPercent,
              basis: "Illustrative pre-tax nominal USD millions; full investment at year 0; no terminal value",
            } : undefined,
            currentPI: project.currentPI,
            totalPIs: project.totalPIs,
            risks: project.aiRecommendations?.join(', ') || 'None identified',
            dependencies: project.dependencies?.map((d: Dependency) => d.targetProjectId).join(', ') || 'None'
          }
        })
      });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        console.error('Executive summary API error:', response.status, errData);
        setExecutiveSummary('Failed to generate summary. Please try again.');
        return;
      }
      const data = await response.json();
      if (data.summary) {
        setExecutiveSummary(data.summary);
      } else {
        setExecutiveSummary('Failed to generate summary. Please try again.');
      }
    } catch (error) {
      setExecutiveSummary('Failed to generate summary. Please try again.');
    } finally {
      setSummaryLoading(false);
    }
  };

  return (
    <>
    <DrillDownDrawer
      isOpen={drilldownOpen}
      onClose={() => setDrilldownOpen(false)}
      entityType={drilldownEntityType}
      entityId={drilldownEntityId}
      onNavigate={handleDrilldownNavigate}
    />
    <div className="min-h-screen bg-gray-50">
      <RouteBreadcrumb labelOverrides={{ [params.id || '']: project.name }} />
      <header className="bg-white shadow-sm border-b-4 border-purple-600">
        <div className="container mx-auto px-4 py-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
            <div className="flex min-w-0 items-start gap-3 lg:flex-1">
            <Button 
              variant="ghost" 
              size="icon" 
              className="mt-1 shrink-0"
              onClick={() => {
                const divIdToSegmentSlug: Record<string, string> = {
                  'div-motor': 'motor',
                  'motor': 'motor',
                  'div-nonmotor': 'non-motor',
                  'non-motor': 'non-motor',
                  'div-health': 'health',
                  'health': 'health',
                  'div-life': 'life',
                  'life': 'life',
                  'div-agency': 'agency',
                  'agency': 'agency',
                  'div-bancassurance': 'bancassurance',
                  'bancassurance': 'bancassurance',
                  'div-corporate': 'corporate',
                  'corporate': 'corporate',
                };
                const divId = project.divisionId || '';
                const segmentId = divIdToSegmentSlug[divId] || divId || 'motor';
                setLocation(`/segment/${segmentId}`);
              }} 
              data-testid="button-back"
              aria-label="Go back"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="min-w-0 flex-1 text-2xl font-bold text-gray-900" data-testid="text-project-name">
                  {project.name}
                </h1>
                <ProjectStatusBadge status={project.status} data-testid="badge-project-status" />
                <Badge className={priorityColors[project.priority] ?? "bg-slate-100 text-slate-700"} data-testid="badge-project-priority">
                  Priority: {project.priority ? project.priority.charAt(0).toUpperCase() + project.priority.slice(1) : "Not Set"}
                </Badge>
                <Badge variant="outline" className="border-purple-500 text-purple-700">
                  {stageLabels[project.safeStage]}
                </Badge>
              </div>
              <p className="text-gray-600 mt-1">{project.bu} | {project.artName}</p>
              <p className="mt-1 text-sm text-gray-500">{formatProjectPi(project.currentPI, project.totalPIs)}</p>
              {projectWriteAccess?.canEdit && (
                <div className="mt-3 flex flex-wrap items-center gap-2" data-testid="project-status-editor">
                  <label htmlFor="project-delivery-status" className="text-sm font-medium text-slate-600">Delivery status</label>
                  <select
                    id="project-delivery-status"
                    aria-label="Delivery status"
                    className="rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                    value={statusDraft || normalizeEditableProjectStatus(project.status) || ""}
                    onChange={event => setStatusDraft(event.target.value)}
                  >
                    <option value="" disabled>Choose status</option>
                    {EDITABLE_PROJECT_STATUSES.map(status => (
                      <option key={status} value={status}>{getProjectStatus(status).label}</option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    onClick={() => projectStatusMutation.mutate(statusDraft || normalizeEditableProjectStatus(project.status) || "")}
                    disabled={projectStatusMutation.isPending || !statusDraft || statusDraft === normalizeEditableProjectStatus(project.status)}
                    data-testid="button-save-project-status"
                  >
                    {projectStatusMutation.isPending ? "Saving…" : "Save status"}
                  </Button>
                  {projectStatusMutation.error && (
                    <span role="alert" className="text-sm text-red-700">{projectStatusMutation.error.message}</span>
                  )}
                </div>
              )}
              {fullProject?.project?.healthTrace?.reasons?.length ? (
                <div className="mt-2 text-sm space-y-1" data-testid="project-health-evidence">
                  <div className="text-gray-600">Delivery: <ProjectStatusBadge status={fullProject.project.healthTrace.deliveryStatus ?? "unknown"} />. Overall health includes linked AIOps evidence:</div>
                  {fullProject.project.healthTrace.reasons.map(reason => (
                    <a key={`${reason.type}-${reason.id}`} className="block text-[var(--color-brand-primary)] underline"
                      href={`/operational-health?${reason.type}=${encodeURIComponent(reason.id)}`}>
                      {reason.detail}
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
            </div>
            <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center lg:shrink-0">
            <div className="text-left sm:text-right">
              {financialScenario ? <>
                <p className={`text-2xl font-bold ${financialScenario.roiPercent < 0 ? "text-red-700" : "text-[var(--color-brand-primary)]"}`}>
                  {formatRoiPercent(financialScenario.roiPercent)}
                </p>
                <p className="text-xs text-gray-500">5-year ROI · EUR</p>
                {fullProject?.project?.expectedRoi && <p className="text-[10px] text-gray-500">Saved ROI reference: {fullProject.project.expectedRoi}</p>}
              </> : <>
                <p className="text-2xl font-bold text-purple-600">{formatRoiPercent(returnModel?.roiPercent ?? project.financials.roi.expectedPercent)}</p>
                <p className="text-xs text-gray-500">
                  {returnModel ? `${returnModel.horizonYears}-year ROI` : "Expected ROI"}
                </p>
              </>}
            </div>
            <Button 
              onClick={generateExecutiveSummary}
              className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 sm:w-auto"
              data-testid="button-executive-summary"
            >
              <Sparkles className="h-4 w-4 mr-2" />
              AI Summary
            </Button>
            <Link href={`/value-operations?project=${encodeURIComponent(params.id || "")}`}
              data-testid="project-value-link"
              className="inline-flex h-9 w-full items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 sm:w-auto">
              Value
            </Link>
            </div>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {showSummary && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="bg-gradient-to-r from-purple-50 to-indigo-50 border-b border-purple-200"
          >
            <div className="container mx-auto px-4 py-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3 mb-3">
                  <div className="h-8 w-8 rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 flex items-center justify-center">
                    <Brain className="h-4 w-4 text-white" />
                  </div>
                  <h3 className="font-semibold text-purple-900">AI Executive Summary</h3>
                  {summaryLoading && <Loader2 className="h-4 w-4 animate-spin text-purple-600" />}
                </div>
                <Button variant="ghost" size="icon" onClick={() => setShowSummary(false)} aria-label="Close summary">
                  <X className="h-4 w-4" />
                </Button>
              </div>
              {summaryLoading ? (
                <div className="flex items-center gap-2 text-purple-700">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Generating executive summary...</span>
                </div>
              ) : executiveSummary ? (
                <MarkdownRenderer content={executiveSummary} className="text-gray-700" />
              ) : null}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 mb-6">
          <Card
            className=""
            onClick={undefined}
            data-testid="card-kpi-budget"
          >
            <CardContent className="pt-4">
              <div className="flex items-center justify-between text-gray-600 mb-1">
                <div className="flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />
                  <span className="text-sm">Budget</span>
                </div>
                
              </div>
              <p className="text-2xl font-bold">{formatRecordedBudget(project.financials.budget, project.financials.unit)}</p>
              {budgetUtilization != null && <Progress value={budgetUtilization} className="h-2 mt-2" />}
              <p className="text-xs text-gray-500 mt-1">{budgetUtilization == null ? "Budget/spend awaiting entry" : `${Math.round(budgetUtilization)}% utilized`}</p>
            </CardContent>
          </Card>

          <Card
            className=""
            onClick={undefined}
            data-testid="card-kpi-velocity"
          >
            <CardContent className="pt-4">
              <div className="flex items-center justify-between text-gray-600 mb-1">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4" />
                  <span className="text-sm">Velocity</span>
                </div>
                
              </div>
              <p className="text-2xl font-bold">{project.velocity}</p>
              <p className="text-xs text-gray-500 mt-1">story points/sprint</p>
            </CardContent>
          </Card>

          <Card
            className=""
            onClick={undefined}
            data-testid="card-kpi-resources"
          >
            <CardContent className="pt-4">
              <div className="flex items-center justify-between text-gray-600 mb-1">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  <span className="text-sm">Resources</span>
                </div>
                
              </div>
              <p className="text-2xl font-bold">{project.totalFTE}</p>
              <p className="text-xs text-gray-500 mt-1">FTE allocated</p>
            </CardContent>
          </Card>

          <Card
            className=""
            onClick={undefined}
            data-testid="card-kpi-quality"
          >
            <CardContent className="pt-4">
              <div className="flex items-center justify-between text-gray-600 mb-1">
                <div className="flex items-center gap-2">
                  <Target className="h-4 w-4" />
                  <span className="text-sm">Quality Score</span>
                </div>
                
              </div>
              <p className="text-2xl font-bold">{project.qualityScore}%</p>
              <Progress value={project.qualityScore} className="h-2 mt-2" />
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue={typeof window !== "undefined" && new URLSearchParams(window.location.search).get("tab") || "overview"} className="space-y-6">
          <TabsList className="bg-white shadow-sm flex-wrap">
            <TabsTrigger value="value" data-testid="tab-value">Value</TabsTrigger>
            <TabsTrigger value="planning" data-testid="tab-planning">Planning</TabsTrigger>
            <TabsTrigger value="overview" data-testid="tab-overview">Delivery</TabsTrigger>
            <TabsTrigger value="features" data-testid="tab-features">Features & Stories</TabsTrigger>
            <TabsTrigger value="resources" data-testid="tab-resources">Resources</TabsTrigger>
            <TabsTrigger value="milestones" data-testid="tab-milestones">Milestones</TabsTrigger>
            <TabsTrigger value="dependencies" data-testid="tab-dependencies">Dependencies</TabsTrigger>
            <TabsTrigger value="financials" data-testid="tab-financials">Financials</TabsTrigger>
            <TabsTrigger value="ai-insights" data-testid="tab-ai-insights">AI Insights</TabsTrigger>
            <TabsTrigger value="external-forces" data-testid="tab-external-forces">External Forces</TabsTrigger>
          </TabsList>

          <TabsContent value="value" className="space-y-6">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card data-testid="project-value-business-case">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Business Case</CardTitle>
                </CardHeader>
                <CardContent>
                  {linkedBusinessCase?.id ? (
                    <Link
                      href={`/dashboard?tab=business-cases&case=${encodeURIComponent(linkedBusinessCase.id)}`}
                      className="block rounded-md border border-slate-200 p-3 transition hover:border-[var(--color-brand-primary)] hover:bg-slate-50"
                      data-testid="project-linked-business-case"
                    >
                      <div className="font-semibold text-slate-900">{linkedBusinessCase.name || linkedBusinessCase.title || project.name}</div>
                      <div className="mt-1 text-sm text-slate-600">
                        {[linkedBusinessCase.status, linkedBusinessCase.sponsor && `Sponsor: ${linkedBusinessCase.sponsor}`].filter(Boolean).join(" · ")}
                      </div>
                    </Link>
                  ) : (
                    <Link href="/dashboard?tab=business-cases" className="text-sm font-semibold text-[var(--color-brand-primary)]">
                      View Business Cases
                    </Link>
                  )}
                  {!!linkedValueCase?.intake.skillBundle.length && <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3" data-testid="project-originating-skill-bundle">
                    <p className="text-sm font-semibold text-slate-900">Skills applied from the Business Case</p>
                    <div className="mt-2 space-y-2">{linkedValueCase.intake.skillBundle.map((pin, index) => <div key={`${pin.skillId}:${pin.version}:${index}`} className="text-sm">
                      <div className="font-medium">{index + 1}. {pin.skillId} · v{pin.version}{linkedValueCase.intake.primarySkillId === pin.skillId ? " · Primary" : ""}</div>
                      <div className="text-xs text-slate-600">Trigger: {pin.trigger} · Responsibility: {pin.responsibility}</div>
                    </div>)}</div>
                    <p className="mt-2 text-xs text-slate-500">An attached skill runs only when its listed trigger occurs; attachment alone does not mean continuous execution.</p>
                  </div>}
                  <Link
                    href="/value-operations?tab=skills"
                    className="mt-3 inline-flex text-sm font-semibold text-[var(--color-brand-primary)] hover:underline"
                    data-testid="project-skills-library-link"
                  >
                    Open Skills Library
                  </Link>
                </CardContent>
              </Card>
              <Card data-testid="project-value-stream">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Value Stream</CardTitle>
                </CardHeader>
                <CardContent>
                  {projectValueStreamId ? (
                    <Link
                      href={`/dashboard/vro?stream=${encodeURIComponent(projectValueStreamId)}`}
                      className="block rounded-md border border-slate-200 p-3 transition hover:border-[var(--color-brand-primary)] hover:bg-slate-50"
                      data-testid="project-linked-value-stream"
                    >
                      <div className="font-semibold text-slate-900">{linkedValueStream?.name || project.portfolioTheme || "Explore assigned Value Stream"}</div>
                      <div className="mt-1 text-sm text-slate-600">Open the stream’s value proposition, linked work and outcomes.</div>
                    </Link>
                  ) : (
                    <Link href="/dashboard" className="text-sm font-semibold text-[var(--color-brand-primary)]">
                      Browse Value Streams
                    </Link>
                  )}
                </CardContent>
              </Card>
            </div>
            <ReportOkrContributions projectId={project.id} />
            {financialScenario && <ProjectFinancialScenario scenario={financialScenario} savedReference={fullProject?.project?.expectedRoi} />}
            <div className="flex flex-wrap gap-2">
              <Link href={`/value-operations?project=${encodeURIComponent(project.id)}`} className="inline-flex h-9 items-center rounded-md bg-[var(--color-brand-primary)] px-3 text-xs font-semibold text-white transition hover:opacity-90" data-testid="project-value-workspace-link">
                Open Value monitoring
              </Link>
              <Link href={`/project/${encodeURIComponent(project.id)}?tab=financials`} className="inline-flex h-9 items-center rounded-md border border-slate-200 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50" data-testid="project-value-financials-link">
                Financial details
              </Link>
            </div>
          </TabsContent>

          <TabsContent value="planning" className="space-y-6" data-testid="project-planning-tab">
            <Card>
              <CardHeader><CardTitle className="text-base">Project requirements · BRD → TRD</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
                  <div><p className="text-xs font-semibold text-slate-800">Project type</p><p className="mt-1 text-sm text-slate-600">{projectType === "use-case" ? "Use Case" : projectType === "traditional" ? "Traditional Project" : "Not selected"}</p></div>
                  {projectBmad && <span className="rounded-full bg-slate-200 px-3 py-1 text-[10px] font-bold text-slate-700">BRD / TRD v{projectBmad.version} · {projectBmad.status}</span>}
                </div>
                {projectBmad ? <>
                  <div className="rounded-lg border p-4" data-testid="project-bmad-brd"><h3 className="text-sm font-semibold">Business Requirements Document</h3><pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-6 text-slate-700">{projectBmad.brd}</pre></div>
                  <div className="rounded-lg border p-4" data-testid="project-bmad-trd"><h3 className="text-sm font-semibold">Technical Requirements Document</h3><pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-6 text-slate-700">{projectBmad.trd}</pre></div>
                  {!!projectBmad.openQuestions.length && <div className="rounded-lg border border-amber-200 bg-amber-50 p-4"><h3 className="text-sm font-semibold text-amber-900">Open questions</h3><ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-amber-900">{projectBmad.openQuestions.map((question, index) => {
                    const answer = projectBmad.questionAnswers.find(item => item.question === question)?.answer;
                    return <li key={`${question}-${index}`}>{question}{answer && <p className="mt-1 text-xs">Response: {answer}</p>}</li>;
                  })}</ul></div>}
                  {!!projectBmad.assumptions.length && <div className="rounded-lg border border-amber-200 bg-amber-50 p-4"><h3 className="text-sm font-semibold text-amber-900">Unapproved assumptions</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">{projectBmad.assumptions.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
                  {!!projectBmad.sources.length && <div className="text-xs text-slate-500">Source materials provided: {projectBmad.sources.join(" · ")}</div>}
                </> : <div className="rounded-lg border border-dashed p-5 text-sm text-slate-600">No BRD / TRD draft has been saved for this project yet.</div>}
                {projectType === "use-case" && linkedValueCase && <ProjectApplicationGenerator caseId={linkedValueCase.caseId}
                  companyId={configId} canEdit={!!projectWriteAccess?.canEdit} sourceVersion={linkedValueCase.version} />}
                {["draft", "pending approval", "returned", "deferred"].includes((project.status || "").toLowerCase()) && <Link href={`/product-management?projectId=${encodeURIComponent(project.id)}`} className="inline-flex items-center rounded-md bg-[var(--color-brand-primary)] px-3 py-2 text-xs font-semibold text-white hover:opacity-90">Continue planning in Product Management</Link>}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="overview" className="space-y-6">
            <DoraTelemetryStrip projectId={project.id} />
            <PreDeployGateCard projectId={project.id} projectName={project.name} />
            <OperationalHealthCard projectId={project.id} />
            {configId === ALLIANZ_VRO_CONFIG_ID && <LiveProjectKpis configId={configId} projectId={project.id} />}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="h-5 w-5 text-purple-600" />
                    Project Description
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {(() => {
                    const desc = displayValueText(project.description);
                    // Split off the rich PMO Plan / Phases section so the description card
                    // stays a short executive summary (typically 1-3 lines) and the long
                    // delivery plan with phase tables renders in its own collapsible card.
                    const splitMatch = desc.match(/(?:^|\n)\s*(?:##\s*PMO Plan|\*\*Phases\*\*)/i);
                    const summary = splitMatch && splitMatch.index !== undefined
                      ? desc.slice(0, splitMatch.index).trim()
                      : desc.trim();
                    const plan = splitMatch && splitMatch.index !== undefined
                      ? desc.slice(splitMatch.index).trim()
                      : '';
                    return (
                      <>
                        <p className="text-gray-700 leading-relaxed line-clamp-5" data-testid="text-project-summary">{summary}</p>
                        {plan && (
                          <details className="mt-4 group" data-testid="details-delivery-plan">
                            <summary className="cursor-pointer text-sm font-medium text-purple-700 hover:text-purple-900 inline-flex items-center gap-1 select-none">
                              <ChevronRight className="h-4 w-4 group-open:rotate-90 transition-transform" />
                              View full delivery plan
                            </summary>
                            <div className="mt-3 pt-3 border-t border-gray-200 max-h-[500px] overflow-y-auto pr-2">
                              <MarkdownRenderer content={plan} className="text-sm" />
                            </div>
                          </details>
                        )}
                      </>
                    );
                  })()}
                  <div className="grid grid-cols-2 gap-4 mt-6">
                    <div className="p-3 bg-gray-50 rounded-lg" data-testid="tile-start-date">
                      <p className="text-sm text-gray-500">Start Date</p>
                      <p className="font-medium">{project.startDate}</p>
                    </div>
                    <div className="p-3 bg-gray-50 rounded-lg" data-testid="tile-end-date">
                      <p className="text-sm text-gray-500">Target End Date</p>
                      <p className="font-medium">{project.targetEndDate}</p>
                    </div>
                    <div className="p-3 bg-gray-50 rounded-lg" data-testid="tile-theme">
                      <p className="text-sm text-gray-500">Portfolio Theme</p>
                      <p className="font-medium">{project.portfolioTheme}</p>
                    </div>
                    <div className="p-3 bg-gray-50 rounded-lg" data-testid="tile-art">
                      <p className="text-sm text-gray-500">Agile Release Train</p>
                      <p className="font-medium">{project.artName}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 text-purple-600" />
                    Progress Summary
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div
                    className="p-2 -m-2"
                    onClick={undefined}
                    data-testid="progress-features"
                  >
                    <div className="flex justify-between text-sm mb-1">
                      <span className="flex items-center gap-1">Features </span>
                      <span>{project.features.filter(f => f.status === 'done').length}/{project.features.length}</span>
                    </div>
                    <Progress value={(project.features.filter(f => f.status === 'done').length / Math.max(1, project.features.length)) * 100} className="h-2" />
                  </div>
                  <div
                    className="p-2 -m-2"
                    onClick={undefined}
                    data-testid="progress-stories"
                  >
                    <div className="flex justify-between text-sm mb-1">
                      <span className="flex items-center gap-1">Stories </span>
                      <span>{completedStories}/{totalStories}</span>
                    </div>
                    <Progress value={(completedStories / Math.max(1, totalStories)) * 100} className="h-2" />
                  </div>
                  <div
                    className="p-2 -m-2"
                    onClick={undefined}
                    data-testid="progress-tasks"
                  >
                    <div className="flex justify-between text-sm mb-1">
                      <span className="flex items-center gap-1">Tasks </span>
                      <span>{completedTasks}/{totalTasks}</span>
                    </div>
                    <Progress value={(completedTasks / Math.max(1, totalTasks)) * 100} className="h-2" />
                  </div>
                  <div
                    className="p-2 -m-2"
                    onClick={undefined}
                    data-testid="progress-burndown"
                  >
                    <div className="flex justify-between text-sm mb-1">
                      <span className="flex items-center gap-1">Burndown Health </span>
                      <span>{project.burndownHealth}%</span>
                    </div>
                    <Progress value={project.burndownHealth} className="h-2" />
                  </div>
                </CardContent>
              </Card>
            </div>

            {project.riskFlags.length > 0 && (
              <Card className="border-red-200 bg-red-50">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-red-700">
                    <AlertTriangle className="h-5 w-5" />
                    Risk Flags
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {project.riskFlags.map((flag, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 text-red-600 mt-0.5 flex-shrink-0" />
                        <span className="text-red-800">{flag}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Brain className="h-5 w-5 text-blue-600" />
                    Value Insights
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-3">
                    {project.vroInsights.map((insight, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 p-2 bg-blue-50 rounded-lg"
                        onClick={undefined}
                        data-testid={`vro-insight-${idx}`}
                      >
                        <Sparkles className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
                        <span className="text-sm text-blue-800 flex-1">{insight}</span>
                        
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Activity className="h-5 w-5 text-green-600" />
                    Delivery Data Feeds
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-3">
                    {project.pmoDataFeeds.map((feed, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 p-2 bg-green-50 rounded-lg"
                        onClick={undefined}
                        data-testid={`pmo-feed-${idx}`}
                      >
                        <CheckCircle className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                        <span className="text-sm text-green-800 flex-1">{feed}</span>
                        
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="features" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Layers className="h-5 w-5 text-purple-600" />
                  SAFe Hierarchy: Features → Stories → Tasks
                </CardTitle>
              </CardHeader>
              <CardContent>
                {project.features.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">No features defined yet for this project.</p>
                ) : (
                  <div className="space-y-4">
                    {project.features.map(feature => (
                      <div key={feature.id} className="border rounded-lg">
                        <div 
                          className="flex items-center gap-3 p-4 bg-purple-50 cursor-pointer hover:bg-purple-100 transition-colors"
                          onClick={() => toggleFeature(feature.id)}
                          data-testid={`feature-${feature.id}`}
                        >
                          {expandedFeatures.has(feature.id) ? (
                            <ChevronDown className="h-5 w-5 text-purple-600" />
                          ) : (
                            <ChevronRight className="h-5 w-5 text-purple-600" />
                          )}
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <h3 className="font-semibold text-purple-900">{feature.title}</h3>
                              <Badge variant="outline" className="text-xs">PI {feature.targetPI}</Badge>
                              <Badge 
                                variant="outline" 
                                className={`text-xs ${
                                  feature.status === 'done' ? 'bg-green-50 text-green-700 border-green-200' :
                                  feature.status === 'implementing' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                                  'bg-gray-50 text-gray-700 border-gray-200'
                                }`}
                              >
                                {feature.status}
                              </Badge>
                            </div>
                            <p className="text-sm text-gray-600 mt-1">{feature.description}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-medium">WSJF: {feature.wsjfScore}</p>
                            <p className="text-xs text-gray-500">{feature.stories.length} stories</p>
                          </div>
                        </div>

                        <AnimatePresence>
                          {expandedFeatures.has(feature.id) && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              className="overflow-hidden"
                            >
                              <div className="p-4 border-t bg-white">
                                <div className="mb-4 p-3 bg-blue-50 rounded-lg">
                                  <p className="text-sm font-medium text-blue-800">Benefit Hypothesis</p>
                                  <p className="text-sm text-blue-700 mt-1">{feature.benefitHypothesis}</p>
                                </div>

                                {feature.acceptanceCriteria.length > 0 && (
                                  <div className="mb-4">
                                    <p className="text-sm font-medium mb-2">Acceptance Criteria</p>
                                    <ul className="list-disc list-inside text-sm text-gray-600 space-y-1">
                                      {feature.acceptanceCriteria.map((ac, idx) => (
                                        <li key={idx}>{ac}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                {feature.stories.length > 0 && (
                                  <div className="space-y-2">
                                    <p className="text-sm font-medium">Stories ({feature.stories.length})</p>
                                    {feature.stories.map(story => (
                                      <div key={story.id} className="border rounded-lg ml-4">
                                        <div 
                                          className="flex items-center gap-3 p-3 bg-gray-50 cursor-pointer hover:bg-gray-100 transition-colors"
                                          onClick={(e) => { e.stopPropagation(); toggleStory(story.id); }}
                                          data-testid={`story-${story.id}`}
                                        >
                                          {expandedStories.has(story.id) ? (
                                            <ChevronDown className="h-4 w-4 text-gray-600" />
                                          ) : (
                                            <ChevronRight className="h-4 w-4 text-gray-600" />
                                          )}
                                          <div className="flex-1">
                                            <div className="flex items-center gap-2">
                                              <span className="font-medium text-sm">{story.title}</span>
                                              <Badge 
                                                variant="outline" 
                                                className={`text-xs ${
                                                  story.status === 'done' || story.status === 'accepted' ? 'bg-green-50 text-green-700' :
                                                  story.status === 'in-progress' ? 'bg-blue-50 text-blue-700' :
                                                  'bg-gray-50 text-gray-700'
                                                }`}
                                              >
                                                {story.status}
                                              </Badge>
                                              <Badge variant="outline" className="text-xs">{story.storyPoints} pts</Badge>
                                            </div>
                                            <p className="text-xs text-gray-500">Sprint {story.sprint} | {story.assignedTeam}</p>
                                          </div>
                                          <span className="text-xs text-gray-500">{story.tasks.length} tasks</span>
                                        </div>

                                        <AnimatePresence>
                                          {expandedStories.has(story.id) && (
                                            <motion.div
                                              initial={{ height: 0, opacity: 0 }}
                                              animate={{ height: "auto", opacity: 1 }}
                                              exit={{ height: 0, opacity: 0 }}
                                              className="overflow-hidden"
                                            >
                                              <div className="p-3 border-t bg-white">
                                                <p className="text-sm text-gray-700 mb-3">{story.description}</p>
                                                
                                                {story.acceptanceCriteria.length > 0 && (
                                                  <div className="mb-3">
                                                    <p className="text-xs font-medium mb-1">Acceptance Criteria</p>
                                                    <ul className="list-disc list-inside text-xs text-gray-600 space-y-0.5">
                                                      {story.acceptanceCriteria.map((ac, idx) => (
                                                        <li key={idx}>{ac}</li>
                                                      ))}
                                                    </ul>
                                                  </div>
                                                )}

                                                {story.tasks.length > 0 && (
                                                  <div>
                                                    <p className="text-xs font-medium mb-2">Tasks</p>
                                                    <div className="space-y-1 ml-2">
                                                      {story.tasks.map(task => (
                                                        <div 
                                                          key={task.id} 
                                                          className="flex items-center gap-2 p-2 bg-gray-50 rounded text-xs"
                                                          data-testid={`task-${task.id}`}
                                                        >
                                                          <div className={`w-2 h-2 rounded-full ${
                                                            task.status === 'done' ? 'bg-green-500' :
                                                            task.status === 'in-progress' ? 'bg-blue-500' :
                                                            task.status === 'blocked' ? 'bg-red-500' :
                                                            'bg-gray-300'
                                                          }`} />
                                                          <span className="flex-1 font-medium">{task.title}</span>
                                                          <span className="text-gray-500">{task.assignee}</span>
                                                          <span className="text-gray-400">{task.actualHours || task.estimatedHours}h</span>
                                                        </div>
                                                      ))}
                                                    </div>
                                                  </div>
                                                )}
                                              </div>
                                            </motion.div>
                                          )}
                                        </AnimatePresence>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="resources" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-purple-600" />
                  Team Resources ({project.resources.length} members, {project.totalFTE} FTE)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-gray-50">
                        <th className="text-left p-3">Name</th>
                        <th className="text-left p-3">Role</th>
                        <th className="text-left p-3">Team</th>
                        <th className="text-center p-3">Allocation</th>
                        <th className="text-right p-3">Daily Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {project.resources.map(resource => (
                        <tr key={resource.id} className="border-b hover:bg-gray-50">
                          <td className="p-3 font-medium">{resource.name}</td>
                          <td className="p-3">
                            <Badge variant="outline" className="text-xs">{resource.role}</Badge>
                          </td>
                          <td className="p-3 text-gray-600">{resource.team}</td>
                          <td className="p-3 text-center">
                            <div className="flex items-center gap-2 justify-center">
                              <Progress value={resource.allocation} className="w-16 h-2" />
                              <span className="text-xs">{resource.allocation}%</span>
                            </div>
                          </td>
                          <td className="p-3 text-right">{cSym}{resource.costRate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="milestones" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MilestoneIcon className="h-5 w-5 text-purple-600" />
                  Project Milestones
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {project.milestones.map((milestone, idx) => (
                    <div key={milestone.id} className="relative">
                      {idx < project.milestones.length - 1 && (
                        <div className="absolute left-4 top-10 bottom-0 w-0.5 bg-gray-200" />
                      )}
                      <div className="flex items-start gap-4">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                          milestone.status === 'completed' ? 'bg-green-500' :
                          milestone.status === 'on-track' ? 'bg-blue-500' :
                          milestone.status === 'at-risk' ? 'bg-amber-500' :
                          'bg-red-500'
                        }`}>
                          {milestone.status === 'completed' ? (
                            <CheckCircle className="h-4 w-4 text-white" />
                          ) : (
                            <Clock className="h-4 w-4 text-white" />
                          )}
                        </div>
                        <div className="flex-1 pb-6">
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="font-semibold">{milestone.name}</h3>
                            <Badge 
                              variant="outline" 
                              className={`text-xs ${
                                milestone.status === 'completed' ? 'bg-green-50 text-green-700 border-green-200' :
                                milestone.status === 'on-track' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                                milestone.status === 'at-risk' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                'bg-red-50 text-red-700 border-red-200'
                              }`}
                            >
                              {milestone.status}
                            </Badge>
                            <Badge variant="outline" className="text-xs">PI {milestone.piNumber}</Badge>
                          </div>
                          <p className="text-sm text-gray-600 mb-2">Target: {milestone.targetDate}</p>
                          <div className="flex flex-wrap gap-2">
                            {milestone.deliverables.map((deliverable, dIdx) => (
                              <Badge key={dIdx} variant="secondary" className="text-xs">
                                {deliverable}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="dependencies" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Link2 className="h-5 w-5 text-purple-600" />
                  Cross-Project Dependencies ({project.projectDependencyCount ?? project.dependencies.filter((dep: any) => dep.dependencyScope === 'project').length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {project.dependencies.filter((dep: any) => dep.dependencyScope === 'project').length === 0 ? (
                  <p className="text-gray-500 text-center py-8">No cross-project dependencies defined.</p>
                ) : (
                  <div className="space-y-4">
                    {project.dependencies.filter((dep: any) => dep.dependencyScope === 'project').map(dep => {
                      const targetProject = getProjectById(dep.targetProjectId);
                      return (
                        <div 
                          key={dep.id} 
                          className={`p-4 rounded-lg border-2 cursor-pointer hover:shadow-md transition-shadow ${
                            dep.health === 'green' ? 'border-green-300 bg-green-50' :
                            dep.health === 'yellow' ? 'border-amber-300 bg-amber-50' :
                            'border-red-300 bg-red-50'
                          }`}
                          onClick={() => targetProject && setLocation(`/project/${targetProject.id}`)}
                          data-testid={`dependency-${dep.id}`}
                        >
                          <div className="flex items-center gap-3 mb-2">
                            <div className={`w-3 h-3 rounded-full ${
                              dep.health === 'green' ? 'bg-green-500' :
                              dep.health === 'yellow' ? 'bg-amber-500' :
                              'bg-red-500'
                            }`} />
                            <Badge variant="outline" className={`text-xs uppercase ${dep.type === 'blocked-by' ? 'border-orange-300 text-orange-700' : ''}`}>{dep.type.replace('-', ' ')}</Badge>
                            <span className="font-semibold">{targetProject?.name || dep.targetProjectName || dep.name?.replace('[Incoming] ', '') || dep.targetProjectId || 'Project Dependency'}</span>
                          </div>
                          <div className="text-xs text-gray-500 mb-2 flex items-center gap-1">
                            {dep.type === 'blocked-by' ? (
                              <><ArrowLeft className="h-3 w-3" /><span>Depends on this project</span></>
                            ) : (
                              <><ArrowRight className="h-3 w-3" /><span>This project depends on</span></>
                            )}
                          </div>
                          <p className="text-sm text-gray-700 mb-2">{dep.description}</p>
                          {dep.impactIfDelayed && (
                            <div className="flex items-start gap-2 p-2 bg-white/50 rounded">
                              <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5" />
                              <div>
                                <p className="text-xs font-medium text-amber-800">Impact if Delayed</p>
                                <p className="text-xs text-amber-700">{dep.impactIfDelayed}</p>
                              </div>
                            </div>
                          )}
                          {dep.financialImpact && (
                            <div className="mt-2 flex items-center gap-2">
                              <DollarSign className="h-4 w-4 text-red-600" />
                              <span className="text-sm font-medium text-red-700">
                                {formatMoney(dep.financialImpact / 1000000)} financial impact
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                {(project.externalFactorCount > 0 || project.unresolvedDependencyCount > 0) && (
                  <div className="mt-5 space-y-2 border-t pt-4">
                    {project.externalFactorCount > 0 && (
                      <p className="text-sm text-gray-600">
                        {project.externalFactorCount} external market, technology, or regulatory factor{project.externalFactorCount === 1 ? '' : 's'}; these are not project-to-project links.
                      </p>
                    )}
                    {project.unresolvedDependencyCount > 0 && (
                      <p className="text-sm text-amber-700">
                        {project.unresolvedDependencyCount} dependency target{project.unresolvedDependencyCount === 1 ? '' : 's'} could not be matched to a project in this portfolio.
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="financials" className="space-y-6">
            {financialScenario && <ProjectFinancialScenario scenario={financialScenario} savedReference={fullProject?.project?.expectedRoi} />}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <DollarSign className="h-5 w-5 text-green-600" />
                    Budget Breakdown
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                    <span>Total Budget</span>
                    <span className="font-bold text-lg">{formatRecordedBudget(project.financials.budget, project.financials.unit)}</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-blue-50 rounded-lg">
                    <span>Spent to Date</span>
                    <span className="font-bold text-blue-700">{formatRecordedBudget(project.financials.spent, project.financials.unit)}</span>
                  </div>
                  <div className="flex justify-between items-center p-3 rounded-lg bg-gray-50">
                    <span>Forecast at Completion</span>
                    <span className="text-sm text-gray-500">Awaiting entry</span>
                  </div>
                  
                  {(project.financials.laborCost != null || project.financials.vendorCost != null || project.financials.infrastructureCost != null || project.financials.contingency != null) ? (
                    <div className="pt-4 border-t space-y-3">
                      {project.financials.laborCost != null && (
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600">Labor Cost</span>
                          <span>{formatMoney(project.financials.laborCost / 1000000)}</span>
                        </div>
                      )}
                      {project.financials.vendorCost != null && (
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600">Vendor Cost</span>
                          <span>{formatMoney(project.financials.vendorCost / 1000000)}</span>
                        </div>
                      )}
                      {project.financials.infrastructureCost != null && (
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600">Infrastructure</span>
                          <span>{formatMoney(project.financials.infrastructureCost / 1000000)}</span>
                        </div>
                      )}
                      {project.financials.contingency != null && (
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600">Contingency</span>
                          <span>{formatMoney(project.financials.contingency / 1000000)}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="pt-4 border-t text-xs text-gray-400 italic">
                      Cost breakdown not available — link a Business Case to populate Labor / Vendor / Infrastructure / Contingency.
                    </div>
                  )}
                </CardContent>
              </Card>

              {financialScenario ? (
                <details className="rounded-lg border bg-white p-4 text-sm">
                  <summary className="cursor-pointer font-semibold text-slate-700">Saved ROI reference details</summary>
                  <div className="mt-3"><ProjectRoiAnalysis roi={project.financials.roi} model={null} /></div>
                </details>
              ) : <ProjectRoiAnalysis roi={project.financials.roi} model={returnModel} />}
            </div>
            {companySlug === "pacific-life" && returnModel && fullProject?.project && (
              <ProjectReturnScenarios key={`${companySlug}-${project.id}`} project={fullProject.project} baselineModel={returnModel} />
            )}
          </TabsContent>

          <TabsContent value="ai-insights" className="space-y-6">
            {aiInsights && (
              <>
                {/* Executive Summary */}
                <Card className="border-indigo-200" data-testid="card-ai-executive-summary">
                  <CardHeader className="bg-gradient-to-r from-indigo-50 via-purple-50 to-blue-50">
                    <div className="flex items-start justify-between gap-4">
                      <CardTitle className="flex items-center gap-2 text-indigo-900">
                        <Brain className="h-5 w-5" />
                        Executive AI Summary
                      </CardTitle>
                      <div className="flex items-center gap-3 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="text-gray-600">Health</span>
                          <Badge
                            className={
                              aiInsights.overallHealth === 'green'
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                : aiInsights.overallHealth === 'amber'
                                  ? 'bg-amber-500 text-white hover:bg-amber-600'
                                  : 'bg-red-600 text-white hover:bg-red-700'
                            }
                            data-testid="badge-ai-health"
                          >
                            {aiInsights.overallHealth.toUpperCase()}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-gray-600">Confidence</span>
                          <Badge variant="outline" className="border-indigo-400 text-indigo-700" data-testid="badge-ai-confidence">
                            {aiInsights.confidence}%
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <p className="text-sm leading-relaxed text-gray-800" data-testid="text-ai-executive-summary">
                      {aiInsights.executiveSummary}
                    </p>
                  </CardContent>
                </Card>

                {/* Recommendations + VRO Value Insights side-by-side */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card className="border-purple-200" data-testid="card-ai-recommendations">
                    <CardHeader className="bg-purple-50">
                      <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2 text-purple-800">
                          <Sparkles className="h-5 w-5" />
                          AI Recommendations
                        </CardTitle>
                        <Badge variant="outline" className="border-purple-400 text-purple-700">
                          {aiInsights.recommendations.length}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-4">
                      <div className="space-y-3">
                        {aiInsights.recommendations.map((rec, idx) => (
                          <InsightCard key={`rec-${idx}`} insight={rec} testIdPrefix={`recommendation-${idx}`} />
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="border-blue-200" data-testid="card-vro-value">
                    <CardHeader className="bg-blue-50">
                      <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2 text-blue-800">
                          <Target className="h-5 w-5" />
                          Value Insights
                        </CardTitle>
                        <Badge variant="outline" className="border-blue-400 text-blue-700">
                          {aiInsights.vroValue.length}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-4">
                      <div className="space-y-3">
                        {aiInsights.vroValue.map((insight, idx) => (
                          <InsightCard key={`vro-${idx}`} insight={insight} testIdPrefix={`vro-${idx}`} />
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Predictive Indicators — If No Action Taken */}
                <Card className="border-rose-300" data-testid="card-predictive-indicators">
                  <CardHeader className="bg-gradient-to-r from-rose-50 to-orange-50">
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2 text-rose-900">
                        <AlertTriangle className="h-5 w-5" />
                        Predictive Indicators — If No Action Taken
                      </CardTitle>
                      <Badge variant="outline" className="border-rose-400 text-rose-700">
                        {aiInsights.predictiveIndicators.length} forecast{aiInsights.predictiveIndicators.length === 1 ? '' : 's'}
                      </Badge>
                    </div>
                    <p className="text-xs text-rose-700/80 mt-1">
                      Forecasted outcomes if current trajectory continues without intervention. Probabilities derived from project trend signals.
                    </p>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <div className="space-y-3">
                      {aiInsights.predictiveIndicators.map((p, idx) => (
                        <PredictiveCard key={`pred-${idx}`} indicator={p} idx={idx} />
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* PMO Data Feeds */}
                <Card className="border-green-200" data-testid="card-pmo-feeds">
                  <CardHeader className="bg-green-50">
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2 text-green-800">
                        <Activity className="h-5 w-5" />
                        Delivery Data Feeds & Operational Signals
                      </CardTitle>
                      <Badge variant="outline" className="border-green-400 text-green-700">
                        {aiInsights.pmoSignals.length}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {aiInsights.pmoSignals.map((feed, idx) => (
                        <InsightCard key={`pmo-${idx}`} insight={feed} testIdPrefix={`pmo-${idx}`} />
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>

          <TabsContent value="external-forces" className="space-y-6">
            <RealWorldForcesPanel projectId={params.id} />
            <ExternalInfluencesPanel projectId={params.id} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
    </>
  );
}

function InsightCard({ insight, testIdPrefix }: { insight: AIInsightItem; testIdPrefix: string }) {
  const s = SEVERITY_STYLES[insight.severity];
  return (
    <div
      className={`p-3 rounded-lg border ${s.bg} ${s.border}`}
      data-testid={`insight-${testIdPrefix}`}
    >
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className={`text-sm font-semibold ${s.text}`}>{insight.title}</span>
            <Badge
              variant="outline"
              className={`text-[10px] py-0 px-1.5 h-4 border ${s.border} ${s.text}`}
            >
              {s.label}
            </Badge>
            {insight.metric && (
              <Badge variant="outline" className={`text-[10px] py-0 px-1.5 h-4 border ${s.border} ${s.text} font-mono`}>
                {insight.metric}
              </Badge>
            )}
          </div>
          <p className={`text-xs leading-relaxed ${s.text} opacity-90`}>{insight.detail}</p>
          {insight.action && (
            <div className={`mt-2 pt-2 border-t ${s.border} flex items-start gap-1.5`}>
              <ArrowRight className={`h-3.5 w-3.5 mt-0.5 flex-shrink-0 ${s.icon}`} />
              <p className={`text-xs ${s.text} font-medium`}>{insight.action}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PredictiveCard({ indicator, idx }: { indicator: PredictiveIndicator; idx: number }) {
  const s = SEVERITY_STYLES[indicator.severity];
  return (
    <div
      className={`p-3 rounded-lg border ${s.bg} ${s.border}`}
      data-testid={`predictive-indicator-${idx}`}
    >
      <div className="flex items-start gap-3">
        <Clock className={`h-5 w-5 flex-shrink-0 mt-0.5 ${s.icon}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <Badge variant="outline" className={`text-[10px] py-0 px-1.5 h-4 border ${s.border} ${s.text}`}>
              {indicator.horizon}
            </Badge>
            <Badge variant="outline" className={`text-[10px] py-0 px-1.5 h-4 border ${s.border} ${s.text}`}>
              {indicator.probability}% likely
            </Badge>
            <Badge variant="outline" className={`text-[10px] py-0 px-1.5 h-4 border ${s.border} ${s.text}`}>
              {s.label}
            </Badge>
          </div>
          <p className={`text-sm font-semibold ${s.text} mb-1`}>{indicator.outcome}</p>
          <p className={`text-xs leading-relaxed ${s.text} opacity-90`}>{indicator.impact}</p>
          <div className="mt-2">
            <Progress value={indicator.probability} className="h-1.5" />
          </div>
        </div>
      </div>
    </div>
  );
}

// ───── DORA telemetry strip (deploy freq, lead time, CFR, MTTR) ───────────
function DoraTelemetryStrip({ projectId }: { projectId: string }) {
  const [data, setData] = useState<{
    deploymentFrequencyPerWeek: number;
    leadTimeForChangesHours: number;
    changeFailureRatePct: number;
    meanTimeToRestoreMinutes: number;
    band: 'elite' | 'high' | 'medium' | 'low';
  } | null>(null);
  useEffect(() => {
    let alive = true;
    tenantFetch(`/api/observability/telemetry/${projectId}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (alive && d) setData(d); })
      .catch(() => {});
    return () => { alive = false; };
  }, [projectId]);
  if (!data) return null;
  const bandColor: Record<string, string> = {
    elite: 'bg-emerald-100 text-emerald-800',
    high: 'bg-green-100 text-green-800',
    medium: 'bg-amber-100 text-amber-800',
    low: 'bg-rose-100 text-rose-800',
  };
  const tile = (label: string, value: string, hint?: string, testId?: string) => (
    <div className="rounded-md border bg-white px-3 py-2" data-testid={testId}>
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-base font-semibold text-slate-900">{value}</div>
      {hint && <div className="text-[10px] text-slate-400">{hint}</div>}
    </div>
  );
  return (
    <div id="dora" className="rounded-lg border bg-slate-50/60 p-3 scroll-mt-24" data-testid="dora-strip">
      <div className="flex items-center justify-between mb-2">
        <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">DORA telemetry</div>
        <div className="flex items-center gap-2">
          <span className={`text-[10px] px-2 py-0.5 rounded ${bandColor[data.band]}`} data-testid="dora-band">{data.band.toUpperCase()}</span>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {tile('Deploy frequency', `${data.deploymentFrequencyPerWeek}/wk`, 'higher is better', 'dora-deploy-freq')}
        {tile('Lead time for changes', `${data.leadTimeForChangesHours}h`, 'lower is better', 'dora-lead-time')}
        {tile('Change failure rate', `${data.changeFailureRatePct}%`, 'lower is better', 'dora-cfr')}
        {tile('Mean time to restore', `${data.meanTimeToRestoreMinutes}m`, 'lower is better', 'dora-mttr')}
      </div>
    </div>
  );
}

// ───── Operational Health (AIOps drill-in target) ──────────────────────────
type ProjectImpactDetail = {
  projectId: string;
  riskScore: number;
  exposureLevel: 'critical' | 'high' | 'medium' | 'low';
  rationale: string;
  recommendedActions: string[];
  upstreamServices: Array<{ id: string; name: string; tier: string; status: string | null }>;
  openIncidentCount: number;
  failingGateCount: number;
  openIncidents: Array<{ id: string; serviceId: string | null; serviceName: string | null; severity: string | null; title: string; status: string | null; startedAt: string | null }>;
  blockedGates: Array<{ id: string; serviceName: string | null; changeRef: string | null; decision: string | null; riskScore: number | null }>;
};
const EXPOSURE_TONE: Record<ProjectImpactDetail['exposureLevel'], string> = {
  critical: 'bg-rose-100 text-rose-700 border-rose-300',
  high:     'bg-amber-100 text-amber-700 border-amber-300',
  medium:   'bg-yellow-50 text-yellow-700 border-yellow-200',
  low:      'bg-emerald-50 text-emerald-700 border-emerald-200',
};
const SEV_TONE: Record<string, string> = {
  sev1: 'bg-rose-100 text-rose-700 border-rose-200',
  sev2: 'bg-amber-100 text-amber-700 border-amber-200',
  sev3: 'bg-slate-100 text-slate-700 border-slate-200',
};
function OperationalHealthCard({ projectId }: { projectId: string }) {
  const { data, isLoading } = useQuery<{ impact: ProjectImpactDetail | null }>({
    queryKey: ['/api/predictive-risk/project-impact', projectId],
    queryFn: async (): Promise<{ impact: ProjectImpactDetail | null }> => {
      const r = await tenantFetch(`/api/predictive-risk/project-impact/${projectId}`);
      if (!r.ok) return { impact: null };
      return r.json() as Promise<{ impact: ProjectImpactDetail | null }>;
    },
    refetchInterval: 30000,
  });
  const impact = data?.impact ?? null;

  // The AIOps drill-in deep-link sets ?warningServiceId so we can highlight the
  // exact service the user came from.
  const warningServiceId = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('warningServiceId')
    : null;

  if (isLoading) {
    return (
      <Card id="operational-health" data-testid="card-operational-health">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Activity className="h-4 w-4 text-rose-600" /> Operational Health
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!impact) {
    return (
      <Card id="operational-health" data-testid="card-operational-health">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Activity className="h-4 w-4 text-slate-500" /> Operational Health
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-slate-500 italic">
            No services linked to this project yet — operational signals (incidents,
            deploy gates, SLO burn) won't appear here until at least one service is
            attached. Add a service in the Service Catalog.
          </p>
        </CardContent>
      </Card>
    );
  }

  const tone = EXPOSURE_TONE[impact.exposureLevel] || EXPOSURE_TONE.low;
  return (
    <Card id="operational-health" data-testid="card-operational-health" className="border-slate-200">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Activity className="h-4 w-4 text-rose-600" /> Operational Health
            </CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Live signals from linked services — what AIOps is seeing right now.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className={tone} data-testid="badge-exposure-level">
              {impact.exposureLevel.toUpperCase()} EXPOSURE · risk {impact.riskScore}/100
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="text-sm text-slate-700" data-testid="text-impact-rationale">
          {impact.rationale}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="text-xs font-semibold uppercase text-slate-500 mb-2 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              Open incidents ({impact.openIncidentCount})
            </div>
            {impact.openIncidents.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No open incidents on linked services.</p>
            ) : (
              <ul className="space-y-1.5" data-testid="list-open-incidents">
                {impact.openIncidents.map(i => (
                  <li
                    key={i.id}
                    className="text-xs border rounded-md p-2 bg-white"
                    data-testid={`incident-${i.id}`}
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {i.severity && (
                        <Badge variant="outline" className={SEV_TONE[i.severity] || 'bg-slate-100 text-slate-700'}>
                          {i.severity.toUpperCase()}
                        </Badge>
                      )}
                      {i.serviceName && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${i.serviceId === warningServiceId ? 'bg-violet-100 text-violet-700 font-medium' : 'text-slate-500'}`}>
                          {i.serviceName}
                        </span>
                      )}
                      {i.status && <span className="text-[10px] text-slate-400">· {i.status}</span>}
                    </div>
                    <div className="text-slate-700 mt-0.5">{i.title}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <div className="text-xs font-semibold uppercase text-slate-500 mb-2 flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
              Blocked / held deploys ({impact.failingGateCount})
            </div>
            {impact.blockedGates.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No blocked deploy gates.</p>
            ) : (
              <ul className="space-y-1.5" data-testid="list-blocked-gates">
                {impact.blockedGates.map(g => (
                  <li
                    key={g.id}
                    className="text-xs border rounded-md p-2 bg-white"
                    data-testid={`gate-${g.id}`}
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-200">
                        {g.decision?.toUpperCase() || 'BLOCK'}
                      </Badge>
                      {g.serviceName && <span className="text-[10px] text-slate-500">{g.serviceName}</span>}
                      {g.changeRef && <span className="text-[10px] text-slate-400">· {g.changeRef}</span>}
                      {g.riskScore != null && <span className="text-[10px] text-slate-500">· risk {g.riskScore}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {impact.recommendedActions.length > 0 && (
          <div>
            <div className="text-xs font-semibold uppercase text-slate-500 mb-1.5">Recommended actions</div>
            <ul className="text-xs text-slate-700 list-disc list-inside space-y-0.5" data-testid="list-recommended-actions">
              {impact.recommendedActions.map((a, i) => <li key={i}>{a}</li>)}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
