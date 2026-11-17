import { ReportOkrContributions } from "@/components/ReportOkrContributions";
import { SavedTenantRecords } from "@/components/SavedTenantRecords";
import { AllianzReportUpdates } from "@/components/AllianzReportUpdates";
import { useState, useEffect } from 'react';
import { Link, useLocation } from 'wouter';
import { usePageContext } from "@/contexts/PageContext";
import { motion, AnimatePresence } from 'framer-motion';
import {
  Target, CheckCircle2, TrendingUp, AlertTriangle,
  ChevronRight, ChevronDown, Bot, DollarSign,
  Building2, Repeat, Brain, AlertCircle, RefreshCw,
} from 'lucide-react';
import { formatValueInMillions, formatValueWithUnit } from '@/lib/formatters';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AgentSidebar, MobileMenuButton } from '@/components/AgentSidebar';
import { RouteBreadcrumb } from '@/components/RouteBreadcrumb';
import { CrossAgentCollaboration } from '@/components/CrossAgentCollaboration';
import { CrossAgentActivityFeed } from '@/components/CrossAgentActivityFeed';
import { DrillDownDrawer } from '@/components/DrillDownDrawer';
import { useSegments } from '@/hooks/useCompanyData';
import { useSimulation } from '@/contexts/SimulationContext';
import { useAgentData } from '@/hooks/useAgentData';
import {
  type DataMode,
  type TransformedObjective,
  type TransformedEnterpriseOkr,
} from '@/lib/agentDataTransformers';
import { useOKRData } from '@/hooks/useAgentDashboardData';
import { AIRecommendations } from "@/components/AIRecommendations";
import { ActionItemsPanel } from "@/components/ActionItemsPanel";
import { AiopsLinkedActionBanner } from "@/components/AiopsLinkedActionBanner";
import { CompanyLogo } from "@/components/CompanyLogo";
import { useCompanyConfig } from "@/lib/company-config-context";
import { agentColors } from '@/lib/designTokens';
import { cn } from '@/lib/utils';
import { FitText, FitTextGroup } from '@/components/FitText';
import { DashboardShell, DashboardSurface } from '@/components/agent-first/DashboardShell';
import { AgentWidgetCard } from '@/components/agent-first/AgentWidgetCard';
import { AgentCommentary } from '@/components/agent-first/AgentCommentary';
import { GenerativeWidget } from '@/components/agent-first/GenerativeWidget';
import { PendingInterventionsSidecar } from '@/components/PendingInterventionsSidecar';
import { HitlAccordion } from '@/components/HitlAccordion';
import { projectDetailPath } from '@/lib/projectNavigation';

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

function ObjectiveCard({ objective, mode }: { objective: TransformedObjective, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);
  const valueImpactEntries = [
    objective.totalValueImpact.costSavings == null ? null : {
      label: "Cost Savings",
      value: formatValueInMillions(objective.totalValueImpact.costSavings),
      tone: "text-green-600",
      icon: <DollarSign className="h-5 w-5 text-green-500" />,
    },
    objective.totalValueImpact.revenueImpact == null ? null : {
      label: "Revenue Impact",
      value: formatValueInMillions(objective.totalValueImpact.revenueImpact),
      tone: "text-blue-600",
      icon: <TrendingUp className="h-5 w-5 text-blue-500" />,
    },
  ].filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  return (
    <Card className="overflow-hidden" data-testid={`objective-card-${objective.id}`}>
      <div 
        className="p-4 cursor-pointer hover:bg-gray-50 transition-colors"
        onClick={() => setExpanded(!expanded)}
        data-testid={`objective-toggle-${objective.id}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`w-14 h-14 rounded-full flex items-center justify-center text-white font-bold text-lg ${
              objective.status === 'ahead' ? 'bg-green-500' :
              objective.status === 'on-track' ? 'bg-blue-500' : 'bg-amber-500'
            }`}>
              {objective.progress}%
            </div>
            <div>
              <h3 className="font-semibold text-base">{objective.title}</h3>
              <div className="flex items-center gap-3 text-xs text-gray-500 mt-1">
                <span className="flex items-center gap-1">
                  <Building2 className="h-3 w-3" />
                  {objective.division}
                </span>
                <span>{objective.owner}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={
              objective.status === 'ahead' ? 'default' :
              objective.status === 'on-track' ? 'secondary' : 'destructive'
            }>
              {objective.status}
            </Badge>
            {expanded ? (
              <ChevronDown className="h-5 w-5 text-gray-400" />
            ) : (
              <ChevronRight className="h-5 w-5 text-gray-400" />
            )}
          </div>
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
            <div className="p-4 bg-gray-50">
              {valueImpactEntries.length > 0 && (
                <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {valueImpactEntries.map((entry) => (
                    <div key={entry.label} className="flex items-center gap-3 rounded-lg border bg-white p-3">
                      {entry.icon}
                      <div>
                        <p className="text-xs text-gray-500">{entry.label}</p>
                        <p className={`font-bold ${entry.tone}`}>{entry.value}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <h4 className="font-semibold text-sm mb-3">Key Results & Linked Initiatives</h4>
              <div className="space-y-4">
                {objective.keyResults.map((kr, i) => (
                  <div key={i} className="bg-white p-4 rounded-lg border">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium text-sm">{kr.title}</span>
                      <span className="text-sm font-bold text-orange-600">{kr.progress}%</span>
                    </div>
                    <Progress value={kr.progress} className="h-1.5 mb-2" />
                    <div className="flex items-center justify-between text-xs text-gray-500 mb-3">
                      <span>Current: {kr.current}</span>
                      <span>Target: {kr.target}</span>
                    </div>
                    
                    {kr.linkedInitiatives.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-gray-100">
                        <p className="text-xs font-medium text-gray-500 mb-2 flex items-center gap-1">
                          <Repeat className="h-3 w-3" />
                          Contributing Initiatives
                        </p>
                        <div className="space-y-2">
                          {kr.linkedInitiatives.map((init, j) => (
                            <div key={j} className="flex items-center justify-between p-2 bg-orange-50 rounded border border-orange-100">
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-sm text-orange-800">{init.name}</span>
                                  <Badge variant={
                                    init.status === 'complete' ? 'default' :
                                    init.status === 'at-risk' ? 'destructive' : 'secondary'
                                  } className="text-[10px]">
                                    {init.status}
                                  </Badge>
                                </div>
                                <div className="flex items-center gap-3 text-xs text-gray-500 mt-1">
                                  <span>{init.division}</span>
                                  <span>Phase: {init.phase}</span>
                                </div>
                              </div>
                              <div className="text-right">
                                <span className="text-lg font-bold text-orange-600">+{init.contribution}%</span>
                                <p className="text-[10px] text-green-600">{init.valueImpact}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {kr.linkedInitiatives.length === 0 && (
                      <div className="mt-3 pt-3 border-t border-gray-100">
                        <p className="text-xs text-gray-400 italic">No initiatives linked to this key result</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-4 pt-4 border-t border-gray-200">
                <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                  <Bot className="h-4 w-4 text-purple-500" />
                  Collaborating Agents
                </h4>
                <div className="flex flex-wrap gap-2">
                  {objective.collaboratingAgents.map((agent, i) => (
                    <div key={i} className="flex items-center gap-2 px-3 py-2 bg-purple-50 rounded-lg border border-purple-100">
                      <div className={`w-2 h-2 rounded-full ${mode === 'VRO' ? 'bg-green-500' : 'bg-gray-400'}`} />
                      <span className="font-medium text-sm text-purple-800">{agent.agentName}</span>
                      <span className="text-xs text-gray-500">{agent.lastSync}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}

function EnterpriseOkrCard({ okr }: { okr: TransformedEnterpriseOkr }) {
  const requested = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  const [expanded, setExpanded] = useState(requested.get("objective") === okr.id);
  useEffect(() => {
    if (requested.get("objective") !== okr.id) return;
    const timer = window.setTimeout(() => {
      const target = document.getElementById(`key-result-${requested.get("kr")}`) || document.getElementById(`objective-${okr.id}`);
      target?.scrollIntoView({ block: "center" });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [okr.id]);

  return (
    <Card
      className={cn(
        'overflow-hidden border-l-4',
        okr.isNorthStar ? 'border-l-purple-500 bg-purple-50/30' : 'border-l-orange-400',
      )}
      data-testid={`enterprise-okr-${okr.id}`}
      id={`objective-${okr.id}`}
    >
      <div
        className={cn('p-4 cursor-pointer transition-colors', okr.isNorthStar ? 'hover:bg-purple-50/60' : 'hover:bg-orange-50/50')}
        onClick={() => setExpanded(!expanded)}
        data-testid={`enterprise-okr-toggle-${okr.id}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            {okr.hasMeasuredProgress && <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-sm ${
              okr.status === 'ahead' ? 'bg-green-500' :
              okr.status === 'on-track' ? 'bg-blue-500' : 'bg-amber-500'
            }`}>
              {okr.overallProgress}%
            </div>}
            <div>
              {okr.theme && (
                <Badge
                  className={cn(
                    'mb-1 text-[10px] font-semibold uppercase tracking-wide border-0',
                    okr.isNorthStar ? 'bg-purple-100 text-purple-700' : 'bg-orange-100 text-orange-700',
                  )}
                  data-testid={`okr-theme-badge-${okr.id}`}
                >
                  {okr.isNorthStar ? 'North Star · Operating Model' : okr.theme}
                </Badge>
              )}
              <h3 className="font-semibold text-base">{okr.name}</h3>
              <p className="text-xs text-gray-500 mt-0.5">{okr.description}</p>
              {okr.fiscalYear && (
                <p className="text-xs font-medium text-gray-600 mt-1" data-testid={`okr-period-${okr.id}`}>
                  Measurement period · {okr.fiscalYear}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            {okr.status && <Badge variant={
              okr.status === 'ahead' ? 'default' :
              okr.status === 'on-track' ? 'secondary' : 'destructive'
            } className="text-xs capitalize">
              {okr.status.replace('-', ' ')}
            </Badge>}
            <Badge variant="outline" className="text-xs">{okr.keyResults.length} KRs</Badge>
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
          </div>
        </div>
        {okr.hasMeasuredProgress && <Progress value={okr.overallProgress} className="h-1.5 mt-3" />}
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 space-y-3">
              {okr.keyResults.map((kr) => (
                <div key={kr.id} id={`key-result-${kr.id}`} className={cn("p-3 bg-gray-50 rounded-lg border", requested.get("kr") === kr.id && "ring-2 ring-blue-400")}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-sm">{kr.name}</span>
                    {kr.hasMeasuredProgress && <span className="text-sm font-bold text-orange-600">{kr.progress}%</span>}
                  </div>
                  {kr.hasMeasuredProgress && <Progress value={kr.progress} className="h-1.5 mb-2" />}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                    {kr.currentValue != null && (
                      <span>
                        Current: {okr.usesMeasuredResults ? formatValueWithUnit(kr.currentValue, kr.unit) : `${kr.currentValue} ${kr.unit}`}
                      </span>
                    )}
                    {kr.targetValue != null && (
                      <span>
                        Target: {okr.usesMeasuredResults ? formatValueWithUnit(kr.targetValue, kr.unit) : `${kr.targetValue} ${kr.unit}`}
                      </span>
                    )}
                    {kr.hasMeasuredProgress && kr.status && (
                      <Badge variant="outline" className="text-[10px] capitalize">{kr.status}</Badge>
                    )}
                    {okr.usesMeasuredResults && kr.lastMeasuredDate && (
                      <span>Measured {new Date(kr.lastMeasuredDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</span>
                    )}
                  </div>
                </div>
              ))}
              <ReportOkrContributions objectiveId={okr.id} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}

// ─── Agent-first composition helpers ──────────────────────────────────────

function AgentKpiTile({
  label,
  value,
  caption,
  tone = 'neutral',
  icon,
  testId,
}: {
  label: string;
  value: string;
  caption?: string;
  tone?: 'positive' | 'negative' | 'neutral' | 'warning';
  icon?: React.ReactNode;
  testId?: string;
}) {
  const valueColor =
    tone === 'positive' ? 'text-emerald-600'
    : tone === 'negative' ? 'text-red-600'
    : tone === 'warning' ? 'text-amber-600'
    : 'text-gray-900';
  return (
    <DashboardSurface compact testId={testId}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-wide text-gray-500 min-h-[28px] leading-tight">{label}</p>
          <FitText className={cn('font-semibold tracking-tight mt-0.5', valueColor)} maxFontSize={24} data-testid={testId ? `${testId}-value` : undefined}>
            {value}
          </FitText>
        </div>
        {icon && <div className="text-gray-300 flex-shrink-0">{icon}</div>}
      </div>
      {caption && <p className="text-[11px] text-gray-500 mt-2">{caption}</p>}
    </DashboardSurface>
  );
}

export default function OKRDashboard() {
  const { dataMode, setDataMode, viewMode, setViewMode } = useSimulation();
  const { setPageContext } = usePageContext();
  const [, navigate] = useLocation();
  const liveData = useAgentData('okr');
  const { data: divisions = [] } = useSegments();
  const { objectives, enterpriseOkrs, companyMetrics, isLoading, error } = useOKRData();
  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [drillDownEntity, setDrillDownEntity] = useState({ type: '', id: '' });
  const { companyName } = useCompanyConfig();

  // Update page context for Ask PM
  useEffect(() => {
    setPageContext({
      pageType: 'dashboard',
      entityId: 'okr',
      entityName: 'OKR Agent',
      breadcrumb: ['Dashboard', 'OKR']
    });
  }, [setPageContext]);

  const { isDefault } = useCompanyConfig();
  const handleDrillDown = (entityType: string, entityId: string) => {
    if (entityType === 'metric' && !isDefault) return;
    setDrillDownEntity({ type: entityType, id: entityId });
    setDrillDownOpen(true);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background font-sans text-foreground">
        <NavBar />
        <div className="flex">
          <AgentSidebar />
          <main className="flex-1 px-8 py-8 space-y-8" data-testid="loading-okr">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-lg" />
              <div className="space-y-2"><Skeleton className="h-7 w-64" /><Skeleton className="h-4 w-48" /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
              {[1,2,3,4,5,6].map(i => (
                <Card key={i}><CardContent className="p-4 space-y-3"><Skeleton className="h-3 w-20" /><Skeleton className="h-7 w-24" /><Skeleton className="h-1.5 w-full" /></CardContent></Card>
              ))}
            </div>
            <div className="space-y-4">
              {[1,2,3].map(i => <Card key={i}><CardContent className="p-4 space-y-3"><div className="flex items-center gap-4"><Skeleton className="h-14 w-14 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-5 w-48" /><Skeleton className="h-3 w-32" /></div></div></CardContent></Card>)}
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
            <Alert variant="destructive" data-testid="error-okr">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Failed to load OKR data</AlertTitle>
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

  // QBR deck grouping: split the six strategic goals from the North Star
  // operating-model OKR. Non-QBR tenants (no themes) keep the flat list.
  const hasQbrThemes = enterpriseOkrs.some((o) => o.theme);
  const strategicGoalOkrs = enterpriseOkrs.filter((o) => !o.isNorthStar);
  const northStarOkrs = enterpriseOkrs.filter((o) => o.isNorthStar);

  const allOkrCount = enterpriseOkrs.length + objectives.length;
  const allProgressItems = [
    ...enterpriseOkrs.filter(o => !o.usesMeasuredResults || o.hasMeasuredProgress).map(o => o.overallProgress),
    ...objectives.map(o => o.progress)
  ];
  const avgProgress = allOkrCount > 0 ? Math.round(allProgressItems.reduce((a, b) => a + b, 0) / allOkrCount) : 0;
  const totalInitiatives = objectives.reduce((sum, o) => 
    sum + o.keyResults.reduce((s, kr) => s + kr.linkedInitiatives.length, 0), 0);
  const totalKeyResults = enterpriseOkrs.reduce((sum, okr) => sum + okr.keyResults.length, 0)
    + objectives.reduce((sum, objective) => sum + objective.keyResults.length, 0);

  const aheadCount = enterpriseOkrs.filter(o => o.status === 'ahead').length + objectives.filter(o => o.status === 'ahead').length;
  const onTrackCount = enterpriseOkrs.filter(o => o.status === 'on-track').length + objectives.filter(o => o.status === 'on-track').length;
  const atRiskCount = enterpriseOkrs.filter(o => o.status === 'at-risk').length + objectives.filter(o => o.status === 'at-risk').length;

  const overallProgress = liveData.metrics.avgConfidence || avgProgress;
  const atRiskAggregate = liveData.metrics.atRiskProjects || atRiskCount;
  const totalInitiativesAggregate = liveData.metrics.totalProjects || totalInitiatives;

  const heroPrompt =
    `Summarise ${companyName}'s OKR portfolio. ` +
    `${enterpriseOkrs.length} enterprise objectives, ${objectives.length} division OKRs, average progress ${overallProgress}%. ` +
    `${totalKeyResults} key results and ${totalInitiativesAggregate} contributing initiatives. ` +
    `${aheadCount} ahead, ${onTrackCount} on track, ${atRiskAggregate} at risk. ` +
    `Recommend the top 3 actions an OKR lead should sequence next.`;

  const titleSlot = (
    <>
      <Target className="h-5 w-5 text-orange-600" />
      <Badge className="bg-green-100 text-green-700 gap-1">
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
        </span>
        Live
      </Badge>
      <Badge variant="outline">{dataMode} Mode</Badge>
      <Badge variant="outline" className="text-[10px] border-0" style={{ background: agentColors.surface, color: agentColors.text }}>
        <Brain className="h-3 w-3 mr-1" /> Agent-first
      </Badge>
    </>
  );

  const actions = (
    <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-1 shrink-0">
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

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <NavBar />
      <RouteBreadcrumb />

      <div className="flex">
        <AgentSidebar />

        <main className="flex-1 px-4 md:px-8 py-8 min-w-0">
          <SavedTenantRecords module="okrs" />
          <DashboardShell
            title="OKR Agent — Objective Ladder"
            subtitle={`Enterprise objectives, division OKRs, key results, and the initiatives feeding them across ${companyName}.`}
            titleSlot={titleSlot}
            actions={actions}
            hero={
              <GenerativeWidget
                id={`okr-hero-${dataMode}`}
                endpoint="/api/agent/widget"
                prompt={heroPrompt}
                context={{ mode: 'vro', agent: 'OKR', dataMode, companyName, kpis: { overallProgress, keyResults: totalKeyResults, aheadCount, onTrackCount, atRiskCount: atRiskAggregate, totalInitiatives: totalInitiativesAggregate } }}
                initialTitle="OKR portfolio — performance snapshot"
                emptyState={
                  <p className="text-sm font-medium text-gray-700">
                    {overallProgress}% overall progress · {totalKeyResults} key results · {atRiskAggregate} need attention · {totalInitiativesAggregate} linked initiatives
                  </p>
                }
                testId="generative-widget-okr-hero"
              />
            }
            sidecar={<PendingInterventionsSidecar agent="OKR" onNavigateToProject={(id) => navigate(projectDetailPath(id))} />}
            testId="dashboard-okr"
          >
            <HitlAccordion agent="OKR" onNavigateToProject={(id) => navigate(projectDetailPath(id))} />
            <AiopsLinkedActionBanner />
            <ActionItemsPanel title="OKR Items Needing Attention" agentFilter="OKR" />

            <FitTextGroup>
            <div className="grid grid-cols-1 md:grid-cols-6 gap-3" data-testid="okr-kpi-strip">
              <AgentKpiTile
                label="Overall Progress"
                value={`${overallProgress}%`}
                tone="neutral"
                icon={<Target className="h-7 w-7" />}
                testId="metric-progress"
              />
              <AgentKpiTile
                label="Key Results"
                value={String(totalKeyResults)}
                caption="across enterprise & division objectives"
                tone="neutral"
                icon={<CheckCircle2 className="h-7 w-7" />}
                testId="metric-key-results"
              />
              <AgentKpiTile
                label="Ahead"
                value={String(aheadCount)}
                caption="exceeding targets"
                tone="neutral"
                icon={<TrendingUp className="h-7 w-7" />}
                testId="metric-ahead"
              />
              <AgentKpiTile
                label="On Track"
                value={String(onTrackCount)}
                caption="meeting targets"
                tone="neutral"
                icon={<CheckCircle2 className="h-7 w-7" />}
                testId="metric-on-track"
              />
              <AgentKpiTile
                label="At Risk"
                value={String(atRiskAggregate)}
                caption="needs attention"
                tone="neutral"
                icon={<AlertTriangle className="h-7 w-7" />}
                testId="metric-at-risk"
              />
              <AgentKpiTile
                label="Linked Initiatives"
                value={String(totalInitiativesAggregate)}
                caption="contributing"
                tone="neutral"
                icon={<Repeat className="h-7 w-7" />}
                testId="metric-initiatives"
              />
            </div>
            </FitTextGroup>

            <AgentCommentary
              agentName="OKR Agent"
              commentary={
                atRiskAggregate > 0
                  ? `${atRiskAggregate} ${atRiskAggregate === 1 ? 'objective is' : 'objectives are'} at risk across ${companyName}'s ladder. The cascade points sit where TMO Agent has also flagged contributing initiatives — that is where I would sequence recovery actions first.`
                  : `Every OKR is on track or ahead. ${aheadCount} ${aheadCount === 1 ? 'objective is' : 'objectives are'} exceeding targets, freeing capacity I would propose reinvesting in stretch KRs at next sync.`
              }
              reasoning="Risk status is calculated from objective and key-result progress. TMO signals show where delivery risk overlaps; review the linked initiatives before choosing a recovery action."
              sources={[
                { label: 'Enterprise & division OKR ladder', caption: `${enterpriseOkrs.length + objectives.length} objectives · ${totalInitiativesAggregate} initiatives` },
                { label: 'TMO Agent cross-signal', caption: 'initiative status overlay' },
              ]}
              confidence={atRiskAggregate > 0 ? 0.82 : 0.74}
              testId="agent-commentary-okr-headline"
            />

            <AIRecommendations agentType="okr" />
            <AllianzReportUpdates />

            {enterpriseOkrs.length > 0 && (
              <AgentWidgetCard
                title="Enterprise OKRs"
                subtitle="Top-of-house objectives — expand to inspect key results"
                icon={<Target className="h-4 w-4" />}
                badges={<Badge variant="outline" className="text-[10px]">{enterpriseOkrs.length} objectives</Badge>}
                testId="card-enterprise-okrs"
                commentary={{
                  agentName: 'OKR Agent',
                  commentary: `Enterprise OKRs hold ${enterpriseOkrs.filter((o) => o.status === 'on-track').length} on-track and ${enterpriseOkrs.filter((o) => o.status === 'at-risk').length} at-risk. The OKR Agent watches for cascading drift from these objectives down to division KRs.`,
                  reasoning: 'Status is computed from the weighted progress of each OKR\'s key results. At-risk thresholds use the same envelope as initiative scoring.',
                  sources: [{ label: 'Enterprise OKR ladder', caption: `${enterpriseOkrs.length} top-level objectives` }],
                  confidence: 0.76,
                  compact: true,
                }}
              >
                {hasQbrThemes ? (
                  <div className="space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500" data-testid="okr-group-strategic-goals">
                      Strategic Goals ({strategicGoalOkrs.length})
                    </p>
                    {strategicGoalOkrs.map((okr) => (
                      <EnterpriseOkrCard key={okr.id} okr={okr} />
                    ))}
                    {northStarOkrs.length > 0 && (
                      <>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-purple-600 pt-2" data-testid="okr-group-north-star">
                          North Star — Operating Model
                        </p>
                        {northStarOkrs.map((okr) => (
                          <EnterpriseOkrCard key={okr.id} okr={okr} />
                        ))}
                      </>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {enterpriseOkrs.map((okr) => (
                      <EnterpriseOkrCard key={okr.id} okr={okr} />
                    ))}
                  </div>
                )}
              </AgentWidgetCard>
            )}

            <AgentWidgetCard
              title="Division OKRs"
              subtitle="Click any objective to inspect key results and contributing initiatives"
              icon={<Building2 className="h-4 w-4" />}
              badges={<Badge variant="outline" className="text-[10px]">{objectives.length} OKRs</Badge>}
              testId="card-division-okrs"
              commentary={{
                agentName: 'OKR Agent',
                commentary: atRiskCount > 0
                  ? `${atRiskCount} division OKRs are at risk. Priority is on objectives whose contributing initiatives are also flagged at-risk by the TMO Agent — those are the cascade points.`
                  : `All division OKRs are on track or ahead. Capacity headroom can be reinvested into stretch KRs flagged by the OKR Agent next sync.`,
                reasoning: 'Status combines the rolled-up KR progress with the status of contributing initiatives. Cross-agent signals from TMO are weighted at 0.4×.',
                sources: [{ label: 'Division OKRs × contributing initiatives', caption: `${objectives.length} OKRs · ${totalInitiatives} initiatives` }],
                confidence: 0.71,
                compact: true,
              }}
            >
              <div className="space-y-3">
                {objectives.map((objective) => (
                  <ObjectiveCard key={objective.id} objective={objective} mode={dataMode} />
                ))}
              </div>
            </AgentWidgetCard>

            <GenerativeWidget
              endpoint="/api/agent/widget"
              prompt={`Compose a chart that distributes the ${enterpriseOkrs.length + objectives.length} objectives across status buckets (ahead / on-track / at-risk). Use a pie chart with green/blue/amber colors. Include a 1-2 sentence OKR Agent commentary on the distribution and what action follows.`}
              context={{ mode: 'vro', dataMode, companyName, totalOkrs: enterpriseOkrs.length + objectives.length }}
              id={`gen-widget-okr-${dataMode}`}
              initialTitle="Composing OKR status mix…"
              testId="generative-widget-okr"
            />

            <AgentWidgetCard
              title="Cross-Agent Activity"
              subtitle="Recent collaboration across OKR, TMO, FinOps, and Governance agents"
              icon={<Brain className="h-4 w-4" />}
              testId="card-cross-agent-activity"
            >
              <CrossAgentActivityFeed maxItems={5} compact />
            </AgentWidgetCard>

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
