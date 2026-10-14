import { getActiveCurrencySymbol } from '../lib/utils';
import { formatMoney } from '@/lib/formatters';
import { useState, useEffect } from 'react';
import { Link } from 'wouter';
import { useCompanyConfig } from '@/lib/company-config-context';
import { usePageContext } from "@/contexts/PageContext";
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Calendar, CheckCircle2, Flag,
  ChevronRight, ChevronDown, BarChart3, Target, Bot,
  TrendingUp, Brain, AlertCircle, RefreshCw
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AgentSidebar, MobileMenuButton } from '@/components/AgentSidebar';
import { RouteBreadcrumb } from '@/components/RouteBreadcrumb';
import { CrossAgentCollaboration } from '@/components/CrossAgentCollaboration';
import { ProactiveAdjustmentsCard } from '@/components/aiops/AiopsCrossPageCards';
import { CrossAgentActivityFeed } from '@/components/CrossAgentActivityFeed';
import { DrillDownDrawer } from '@/components/DrillDownDrawer';
import { useSegments } from '@/hooks/useCompanyData';
import { useQuery } from '@tanstack/react-query';
import { useSimulation } from '@/contexts/SimulationContext';
import { useAgentData } from '@/hooks/useAgentData';
import { usePlanningData } from '@/hooks/useAgentDashboardData';
import { 
  type DataMode,
  type TransformedMilestone,
  type TransformedDeadline
} from '@/lib/agentDataTransformers';
import { AIRecommendations } from "@/components/AIRecommendations";
import { ActionItemsPanel } from "@/components/ActionItemsPanel";
import { AiopsLinkedActionBanner } from "@/components/AiopsLinkedActionBanner";
import { CompanyLogo } from "@/components/CompanyLogo";
import { DashboardShell } from '@/components/agent-first/DashboardShell';
import { AgentWidgetCard } from '@/components/agent-first/AgentWidgetCard';
import { AgentCommentary } from '@/components/agent-first/AgentCommentary';
import { GenerativeWidget } from '@/components/agent-first/GenerativeWidget';
import { PendingInterventionsSidecar } from '@/components/PendingInterventionsSidecar';
import { HitlAccordion } from '@/components/HitlAccordion';
import { agentColors } from '@/lib/designTokens';
import { FitText, FitTextGroup } from '@/components/FitText';
import { PlanningAssumptionsEditor } from '@/components/PlanningAssumptionsEditor';

function cs() { return getActiveCurrencySymbol(); }

function NavBar() {
  return (
    <header className="h-16 border-b border-border bg-white flex items-center px-4 md:px-8 justify-between sticky top-0 z-50">
      <div className="flex items-center gap-4 md:gap-8">
        <MobileMenuButton />
        <Link href="/">
          <CompanyLogo size="md" className="cursor-pointer whitespace-nowrap" />
        </Link>
        <nav className="hidden md:flex gap-6">
          <Link href="/dashboard" className="text-sm font-medium text-[var(--color-brand-primary)]">Dashboard</Link>
        </nav>
      </div>
    </header>
  );
}

function ViewModeToggle({ viewMode, setViewMode }: { viewMode: string; setViewMode: (v: 'realtime' | 'snapshot') => void }) {
  return (
    <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-1">
      <button
        onClick={() => setViewMode('realtime')}
        className={`px-3 py-1.5 rounded text-xs font-medium transition-all ${viewMode === 'realtime' ? 'bg-white shadow-sm text-green-700' : 'text-gray-500'}`}
        data-testid="btn-realtime"
      >
        Real-time
      </button>
      <button
        onClick={() => setViewMode('snapshot')}
        className={`px-3 py-1.5 rounded text-xs font-medium transition-all ${viewMode === 'snapshot' ? 'bg-white shadow-sm text-blue-700' : 'text-gray-500'}`}
        data-testid="btn-snapshot"
      >
        Historical Trend
      </button>
    </div>
  );
}

function MilestoneCard({ milestone, mode }: { milestone: TransformedMilestone, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'complete': return 'bg-green-500';
      case 'in-progress': return 'bg-blue-500';
      case 'upcoming': return 'bg-purple-500';
      case 'at-risk': return 'bg-red-500';
      case 'planned': return 'bg-gray-400';
      default: return 'bg-gray-400';
    }
  };

  const budgetVariance = null;

  return (
    <div className="border rounded-lg bg-white overflow-hidden hover:shadow-md transition-all">
      <div 
        className="p-4 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`milestone-${milestone.name.toLowerCase().replace(/\s+/g, '-')}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
            <div className={`w-3 h-3 rounded-full ${getStatusColor(milestone.status)}`} aria-hidden="true" />
            <span className="font-semibold">{milestone.name}</span>
          </div>
          <Badge variant={
            milestone.status === 'complete' ? 'default' :
            milestone.status === 'in-progress' ? 'secondary' :
            milestone.status === 'at-risk' ? 'destructive' : 'outline'
          }>
            {milestone.status}
          </Badge>
        </div>
        <div className="flex items-center justify-between text-xs text-gray-500 ml-7 mb-2">
          <span>{milestone.startDate} → {milestone.endDate}</span>
          <span className="font-bold text-indigo-600">{milestone.progress}%</span>
        </div>
        <Progress value={milestone.progress} className="h-2 ml-7" />
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="border-t border-gray-100"
          >
            <div className="p-4 bg-gray-50">
              <div className="mb-4">
                <h4 className="font-semibold text-sm mb-2">Deliverables</h4>
                <div className="flex flex-wrap gap-2">
                  {milestone.deliverables.map((d, i) => (
                    <Badge key={i} variant="outline" className="text-xs">{d}</Badge>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 mb-4">
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500">Planned Budget</p>
                  <p className="font-bold text-blue-600">Awaiting entry</p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500">Actual Spend</p>
                  <p className="font-bold text-blue-600">
                    Awaiting entry
                  </p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500">Reportable Segment</p>
                  <p className="font-bold text-gray-700">{milestone.division}</p>
                </div>
              </div>

              <div className={`p-3 rounded-lg border ${mode === 'VRO' ? 'bg-purple-50 border-purple-100' : 'bg-gray-100 border-gray-200'}`}>
                <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                  <Bot className={`h-4 w-4 ${mode === 'VRO' ? 'text-purple-500' : 'text-gray-400'}`} />
                  {mode === 'VRO' ? 'AI Insight' : 'Status Update'}
                </h4>
                <p className="text-sm text-gray-700">{milestone.aiInsight}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DeadlineCard({ deadline, mode }: { deadline: TransformedDeadline, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border rounded-lg bg-white overflow-hidden hover:shadow-md transition-all">
      <div 
        className="p-3 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`deadline-${deadline.task.toLowerCase().replace(/\s+/g, '-')}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
            <span className="font-medium text-sm">{deadline.task}</span>
          </div>
          <Badge variant={
            deadline.status === 'complete' ? 'default' :
            deadline.status === 'on-track' ? 'secondary' :
            deadline.status === 'at-risk' ? 'destructive' : 'outline'
          } className="text-[10px]">
            {deadline.status}
          </Badge>
        </div>
        <div className="flex items-center justify-between text-xs text-gray-500 ml-6 mt-1">
          <span>{deadline.date}</span>
          <span>{deadline.owner}</span>
        </div>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="border-t border-gray-100"
          >
            <div className="p-3 bg-gray-50">
              <div className="grid grid-cols-2 gap-2 mb-3">
                <div className="bg-white p-2 rounded border">
                  <p className="text-xs text-gray-500">Reportable Segment</p>
                  <p className="font-medium text-sm">{deadline.division}</p>
                </div>
                <div className="bg-white p-2 rounded border">
                  <p className="text-xs text-gray-500">Owner</p>
                  <p className="font-medium text-sm">{deadline.owner}</p>
                </div>
              </div>
              <div className={`p-2 rounded border ${mode === 'VRO' ? 'bg-blue-50 border-blue-100' : 'bg-gray-100'}`}>
                <p className="text-xs text-gray-500">AI Prediction</p>
                <p className="font-medium text-sm">{deadline.aiPrediction}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function PlanningDashboard() {
  const { dataMode, viewMode, setViewMode } = useSimulation();
  const { setPageContext } = usePageContext();
  const { milestones, deadlines, companyMetrics, isLoading, error, planningScenario } = usePlanningData();
  const liveData = useAgentData('planning', planningScenario);
  const scenario = liveData.metrics.planningScenario;
  const { data: divisions = [] } = useSegments();
  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [drillDownEntity, setDrillDownEntity] = useState({ type: '', id: '' });

  // Update page context for Ask PM
  useEffect(() => {
    setPageContext({
      pageType: 'dashboard',
      entityId: 'planning',
      entityName: 'Strategic Planning Console',
      breadcrumb: ['Dashboard', 'Planning']
    });
  }, [setPageContext]);

  const { isDefault } = useCompanyConfig();
  const handleDrillDown = (entityType: string, entityId: string) => {
    if (entityType === 'metric' && !isDefault) return;
    setDrillDownEntity({ type: entityType, id: entityId });
    setDrillDownOpen(true);
  };
  
  const completedPhases = milestones.filter(m => m.status === 'complete').length;
  const currentPhase = milestones.find(m => m.status === 'in-progress');
  const overallProgress = milestones.length > 0 ? Math.round(milestones.reduce((sum, m) => sum + m.progress, 0) / milestones.length) : 0;
  
  const onTrackDeadlines = deadlines.filter(d => d.status === 'on-track' || d.status === 'complete').length;
  const atRiskDeadlines = deadlines.filter(d => d.status === 'at-risk').length;

  const { data: projectsList = [] } = useQuery<Array<{ status?: string }>>({ queryKey: ['/api/projects'] });
  const allProjects = divisions.flatMap(d => d.potentialProjects);
  const fromDivisions = allProjects.filter(p => p.status === 'in-progress' || p.status === 'active' || p.status === 'at-risk').length;
  const fromApi = projectsList.filter(p => ['in-progress','active','at-risk'].includes((p.status || '').toLowerCase())).length;
  const inProgressProjects = fromDivisions || fromApi;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background font-sans text-foreground">
        <NavBar />
        <div className="flex">
          <AgentSidebar />
          <main className="flex-1 px-8 py-8 space-y-8" data-testid="loading-planning">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-lg" />
              <div className="space-y-2"><Skeleton className="h-7 w-64" /><Skeleton className="h-4 w-48" /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              {[1,2,3,4,5].map(i => (
                <Card key={i}><CardContent className="p-4 space-y-3"><Skeleton className="h-3 w-20" /><Skeleton className="h-7 w-24" /><Skeleton className="h-1.5 w-full" /></CardContent></Card>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card><CardContent className="p-6 space-y-3">{[1,2,3,4].map(i => <Skeleton key={i} className="h-20 w-full rounded-lg" />)}</CardContent></Card>
              <Card><CardContent className="p-6 space-y-3">{[1,2,3,4].map(i => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}</CardContent></Card>
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background font-sans text-foreground">
        <NavBar />
        <div className="flex">
          <AgentSidebar />
          <main className="flex-1 px-8 py-8">
            <Alert variant="destructive" data-testid="error-planning">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Failed to load planning data</AlertTitle>
              <AlertDescription className="flex items-center justify-between">
                <span>{error instanceof Error ? error.message : 'An unexpected error occurred.'}</span>
                <Button variant="outline" size="sm" onClick={() => window.location.reload()} className="ml-4 shrink-0">
                  <RefreshCw className="h-4 w-4 mr-1" /> Retry
                </Button>
              </AlertDescription>
            </Alert>
          </main>
        </div>
      </div>
    );
  }

  const titleSlot = (
    <>
      <Badge className="bg-green-100 text-green-700 gap-1">
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
        </span>
        Live
      </Badge>
      <Badge variant="outline">{dataMode} Mode</Badge>
      <Badge variant="outline" className="text-[10px] border-0" style={{ background: agentColors.surface, color: agentColors.text }}>
        <Calendar className="h-3 w-3 mr-1" /> Planning Agent
      </Badge>
    </>
  );

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <NavBar />
      <RouteBreadcrumb />
      
      <div className="flex">
        <AgentSidebar />
        
        <main className="flex-1 px-4 md:px-8 py-8 min-w-0">
          <DashboardShell
            title="Strategic Planning Console"
            subtitle="Capacity Command & Planning Intelligence"
            titleSlot={titleSlot}
            actions={<ViewModeToggle viewMode={viewMode} setViewMode={setViewMode} />}
            hero={
              <GenerativeWidget
                endpoint="/api/agent/widget"
                prompt={`Compose a chart that shows roadmap milestone progress (% complete) for the active programme. Use a bar chart with one bar per milestone in chronological order. Include a 1-2 sentence Planning commentary on which milestones are slipping vs. plan and which capacity moves the agent recommends next. Use ${cs()} for any currency references.`}
                context={{ mode: dataMode.toLowerCase(), agent: 'planning', currency: cs() }}
                id={`planning-hero-widget-${dataMode}`}
                initialTitle="Planning · composing roadmap progress read-out…"
                testId="planning-hero-widget"
              />
            }
            sidecar={<PendingInterventionsSidecar agent="Planning" onNavigateToProject={(id) => handleDrillDown('project', id)} />}
            testId="planning-shell"
          >
            <HitlAccordion agent="Planning" onNavigateToProject={(id) => handleDrillDown('project', id)} />
            <AiopsLinkedActionBanner />
            {/* Hoisted from page-bottom so AIOps deep-links land on a visible row, not below the fold. */}
            <ProactiveAdjustmentsCard />
            <ActionItemsPanel title="Planning Items Needing Attention" agentFilter="Planning" />
            <PlanningAssumptionsEditor />

            <FitTextGroup>
              <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-4">
                <Card className="relative transition-shadow" data-testid="metric-phase">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-500">Current Phase</p>
                        <FitText className="font-bold text-indigo-600" maxFontSize={24}>{completedPhases + 1}/{milestones.length}</FitText>
                      </div>
                      <Flag className="h-8 w-8 text-indigo-200 flex-shrink-0 ml-2" />
                    </div>
                    <p className="text-xs text-gray-500 mt-2">{currentPhase?.name.replace('Phase ', '').split(':')[1]?.trim() || 'Development'}</p>
                  </CardContent>
                </Card>
                <Card className="transition-shadow" data-testid="metric-progress">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-500">Overall Progress</p>
                        <FitText className="font-bold text-green-600" maxFontSize={24}>{liveData.metrics.avgConfidence || overallProgress}%</FitText>
                      </div>
                      <Target className="h-8 w-8 text-green-200 flex-shrink-0 ml-2" />
                    </div>
                    <Progress value={liveData.metrics.avgConfidence || overallProgress} className="h-1.5 mt-2" />
                  </CardContent>
                </Card>
                <Card className="transition-shadow" data-testid="metric-scenario-progress">
                  <CardContent className="p-4">
                    <div className="min-w-0">
                      <p className="text-xs text-gray-500">Scenario Progress</p>
                      <FitText className="font-bold text-teal-600" maxFontSize={24}>{scenario?.progressPercent ?? 0}%</FitText>
                    </div>
                    <Progress value={scenario?.progressPercent ?? 0} className="h-1.5 mt-2" />
                    <p className="text-xs text-gray-500 mt-2">Saved planning progress profile</p>
                  </CardContent>
                </Card>
                <Card className="transition-shadow" data-testid="metric-budget">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-500">Budget Status</p>
                        <FitText className="font-bold text-blue-600" maxFontSize={24}>Awaiting entry</FitText>
                      </div>
                      <BarChart3 className="h-8 w-8 text-blue-200 flex-shrink-0 ml-2" />
                    </div>
                    <p className="text-xs text-gray-500 mt-2">Project budgets are available in the project financials.</p>
                  </CardContent>
                </Card>
                <Card className="relative transition-shadow" data-testid="metric-deadlines">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-500">Deadlines On Track</p>
                        <FitText className="font-bold text-green-600" maxFontSize={24}>{onTrackDeadlines}/{deadlines.length}</FitText>
                      </div>
                      <CheckCircle2 className="h-8 w-8 text-green-200 flex-shrink-0 ml-2" />
                    </div>
                    {(liveData.metrics.atRiskProjects || atRiskDeadlines) > 0 && (
                      <p className="text-xs text-red-600 mt-2">{liveData.metrics.atRiskProjects || atRiskDeadlines} at risk</p>
                    )}
                  </CardContent>
                </Card>
                <Card className="transition-shadow" data-testid="metric-projects">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-500">Active Projects</p>
                        <FitText className="font-bold text-purple-600" maxFontSize={24}>{liveData.metrics.totalProjects || inProgressProjects}</FitText>
                      </div>
                      <TrendingUp className="h-8 w-8 text-purple-200 flex-shrink-0 ml-2" />
                    </div>
                    <p className="text-xs text-gray-500 mt-2">across group functions</p>
                  </CardContent>
                </Card>
              </div>
            </FitTextGroup>

            <AgentCommentary
              agentName="Planning Agent"
              commentary={
                atRiskDeadlines > 0
                  ? `${atRiskDeadlines} deadline${atRiskDeadlines === 1 ? '' : 's'} flagged at-risk. Roadmap is ${overallProgress}% complete with ${onTrackDeadlines}/${deadlines.length} commitments on-track. The agent recommends a capacity rebalance to the slipping milestones below before the next steering review.`
                  : `Roadmap is ${overallProgress}% complete and ${onTrackDeadlines}/${deadlines.length} deadlines are on-track. Planning Agent is monitoring milestone burndown and will queue interventions if velocity dips below the threshold.`
              }
              reasoning="Computed from the milestone roadmap (status + progress) joined to deadline status. Live agent confidence from `useAgentData('planning')`."
              sources={[
                { label: 'milestones', caption: 'Roadmap rows for the active programme' },
                { label: 'deadlines', caption: 'Tenant-scoped commitment dates' },
                { label: 'live agent telemetry', caption: 'planning · last 5m' },
              ]}
              confidence={atRiskDeadlines > 0 ? 0.74 : 0.83}
              compact
            />

            <AIRecommendations agentType="planning" />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <AgentWidgetCard
                title="Program Roadmap"
                subtitle="Click any milestone to expand the agent's analysis"
                icon={<Flag className="h-4 w-4" />}
                badges={<Badge variant="outline" className="text-xs">{milestones.length} milestones</Badge>}
                testId="widget-roadmap"
              >
                <div className="space-y-3">
                  {milestones.map((milestone, i) => (
                    <MilestoneCard key={i} milestone={milestone} mode={dataMode} />
                  ))}
                </div>
              </AgentWidgetCard>

              <AgentWidgetCard
                title="Upcoming Deadlines"
                subtitle="Click any deadline to expand the agent's prediction"
                icon={<CheckCircle2 className="h-4 w-4" />}
                badges={<Badge variant="outline" className="text-xs">{deadlines.length} commitments</Badge>}
                testId="widget-deadlines"
              >
                <div className="space-y-3">
                  {deadlines.map((deadline, i) => (
                    <DeadlineCard key={i} deadline={deadline} mode={dataMode} />
                  ))}
                </div>
              </AgentWidgetCard>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Reportable Segments Projects Pipeline</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {divisions.map((segment) => (
                    <Link key={segment.id} href={`/segment/${segment.id}`}>
                      <div 
                        className="p-4 rounded-lg border hover:shadow-md transition-all cursor-pointer"
                        style={{ borderLeftColor: segment.color, borderLeftWidth: '4px' }}
                      >
                        <p className="text-sm font-medium text-gray-500">{segment.name}</p>
                        <div className="flex items-center gap-2 mt-2">
                          <span className="text-2xl font-bold" style={{ color: segment.color }}>
                            {segment.potentialProjects.length}
                          </span>
                          <span className="text-sm text-gray-500">projects</span>
                        </div>
                        <div className="flex gap-2 mt-2">
                          {segment.potentialProjects.filter((p: any) => p.status === 'in-progress').length > 0 && (
                            <Badge variant="secondary" className="text-[10px]">
                              {segment.potentialProjects.filter((p: any) => p.status === 'in-progress').length} active
                            </Badge>
                          )}
                          {segment.potentialProjects.filter((p: any) => p.priority === 'high').length > 0 && (
                            <Badge variant="destructive" className="text-[10px]">
                              {segment.potentialProjects.filter((p: any) => p.priority === 'high').length} high priority
                            </Badge>
                          )}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Brain className="h-5 w-5" />
                  Cross-Agent Activity
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CrossAgentActivityFeed maxItems={5} compact />
              </CardContent>
            </Card>

            <CrossAgentCollaboration />
          </DashboardShell>
        </main>
      </div>

      <DrillDownDrawer
        isOpen={drillDownOpen}
        onClose={() => setDrillDownOpen(false)}
        entityType={drillDownEntity.type}
        entityId={drillDownEntity.id}
      />
    </div>
  );
}
