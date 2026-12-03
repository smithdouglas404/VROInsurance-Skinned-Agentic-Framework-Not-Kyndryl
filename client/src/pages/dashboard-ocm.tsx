import { useState, useEffect } from 'react';
import { formatFiniteFixed, formatFiniteNumber, formatFinitePercent } from "@/lib/formatters";
import { SavedTenantRecords } from "@/components/SavedTenantRecords";
import { Link } from 'wouter';
import { usePageContext } from "@/contexts/PageContext";
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Users, BookOpen, MessageSquare, TrendingUp,
  Award, ChevronDown, ChevronRight,
  Bot, Building2, Brain, AlertCircle, RefreshCw,
  Route, CheckCircle2, UserRound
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
import { CrossAgentActivityFeed } from '@/components/CrossAgentActivityFeed';
import { DrillDownDrawer } from '@/components/DrillDownDrawer';
import { useSimulation } from '@/contexts/SimulationContext';
import { useAgentData } from '@/hooks/useAgentData';
import { useOCMData } from '@/hooks/useAgentDashboardData';
import { 
  type DataMode,
  type TransformedReadinessMetric,
  type TransformedStakeholderGroup,
  type TransformedTrainingProgram,
  type OcmJourney
} from '@/lib/agentDataTransformers';
import { AIRecommendations } from "@/components/AIRecommendations";
import { ActionItemsPanel } from "@/components/ActionItemsPanel";
import { AiopsLinkedActionBanner } from "@/components/AiopsLinkedActionBanner";
import { CompanyLogo } from "@/components/CompanyLogo";
import { useCompanyConfig } from "@/lib/company-config-context";
import { DashboardShell } from '@/components/agent-first/DashboardShell';
import { AgentWidgetCard } from '@/components/agent-first/AgentWidgetCard';
import { AgentCommentary } from '@/components/agent-first/AgentCommentary';
import { GenerativeWidget } from '@/components/agent-first/GenerativeWidget';
import { PendingInterventionsSidecar } from '@/components/PendingInterventionsSidecar';
import { HitlAccordion } from '@/components/HitlAccordion';
import { agentColors } from '@/lib/designTokens';
import { FitText, FitTextGroup } from '@/components/FitText';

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

function ReadinessMetricCard({ metric, mode }: { metric: TransformedReadinessMetric, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);
  const progressPercent = (metric.score / metric.target) * 100;

  return (
    <div className="border rounded-lg bg-white overflow-hidden hover:shadow-md transition-all">
      <div 
        className="p-4 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`readiness-${metric.category.toLowerCase()}`}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
            <span className="font-semibold">{metric.category}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-2xl font-bold text-pink-600">{metric.score}%</span>
            <span className="text-xs text-gray-400">/ {metric.target}%</span>
          </div>
        </div>
        <Progress value={progressPercent > 100 ? 100 : progressPercent} className="h-2" />
        <p className="text-xs text-gray-500 mt-2">{metric.description}</p>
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
              <div className={`p-3 rounded-lg border ${mode === 'VRO' ? 'bg-purple-50 border-purple-100' : 'bg-gray-100 border-gray-200'}`}>
                <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                  <Bot className={`h-4 w-4 ${mode === 'VRO' ? 'text-purple-500' : 'text-gray-400'}`} />
                  {mode === 'VRO' ? 'AI-Driven Insight' : 'Current Status'}
                </h4>
                <p className="text-sm text-gray-700">{metric.aiInsight}</p>
              </div>

              {mode === 'VRO' && metric.trend != null && (
                <div className="mt-4 grid grid-cols-1 gap-2">
                  <div className="bg-white p-2 rounded border text-center">
                    <p className="text-xs text-gray-500">Trend</p>
                    <p className="font-bold text-green-600">+{metric.trend}%</p>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StakeholderCard({ group, mode }: { group: TransformedStakeholderGroup, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);

  const getSentimentColor = (sentiment: string) => {
    switch (sentiment) {
      case 'positive': return 'bg-green-100 text-green-700';
      case 'neutral': return 'bg-gray-100 text-gray-700';
      case 'mixed': return 'bg-amber-100 text-amber-700';
      case 'negative': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="border rounded-lg bg-white overflow-hidden hover:shadow-md transition-all">
      <div 
        className="p-4 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`stakeholder-${group.name.toLowerCase().replace(/\s+/g, '-')}`}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
            <span className="font-semibold">{group.name}</span>
          </div>
          <Badge className={getSentimentColor(group.sentiment)}>{group.sentiment}</Badge>
        </div>
        <div className="flex items-center justify-between text-sm">
            <span className="text-gray-500">{formatFiniteNumber(group.count)} people</span>
            <span className="font-bold text-blue-600">{formatFinitePercent(group.engagement, 0)} engaged</span>
        </div>
        <Progress value={group.engagement} className="h-1.5 mt-2" />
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
              <div className={`p-3 rounded-lg border ${mode === 'VRO' ? 'bg-blue-50 border-blue-100' : 'bg-gray-100 border-gray-200'}`}>
                <h4 className="font-semibold text-sm mb-2">Engagement Actions</h4>
                <p className="text-sm text-gray-700">{group.aiActions}</p>
              </div>

              {/* VRO synthesised Response Rate / NPS removed — surface real values once available from /api/ocm-data */}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TrainingCard({ program, mode: _mode }: { program: TransformedTrainingProgram, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);
  const completionRate = program.enrolled > 0 ? Math.round((program.completed / program.enrolled) * 100) : 0;

  return (
    <div className="border rounded-lg bg-white overflow-hidden hover:shadow-md transition-all">
      <div 
        className="p-4 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`training-${program.name.toLowerCase().replace(/\s+/g, '-')}`}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
            <span className="font-semibold text-sm">{program.name}</span>
          </div>
          <div className="flex items-center gap-1">
            <Award className="h-4 w-4 text-amber-500" />
            <span className="font-bold">{formatFiniteFixed(program.satisfaction, 1)}</span>
          </div>
        </div>
        <div className="flex items-center justify-between text-xs text-gray-500">
          <span>{formatFiniteNumber(program.completed)} / {formatFiniteNumber(program.enrolled)} completed</span>
          <span className="font-bold text-green-600">{completionRate}%</span>
        </div>
        <Progress value={completionRate} className="h-1.5 mt-2" />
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
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500">Format</p>
                  <p className="font-semibold text-sm">{program.format}</p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500">Duration</p>
                  <p className="font-semibold text-sm">{program.duration}</p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500">Reportable Segment</p>
                  <p className="font-semibold text-sm">{program.division}</p>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Deck-derived, per-tenant engagement journey (e.g. GuideWell's QBR slide-7
// Clementine narrative). Rendered only when the tenant's grounded facts carry
// an ocmJourney — all other tenants keep the generic OCM console unchanged.
function EngagementJourneyCard({ journey }: { journey: OcmJourney }) {
  return (
    <AgentWidgetCard
      title="Member Engagement Journey"
      subtitle={journey.title}
      icon={<Route className="h-4 w-4" />}
      badges={<Badge variant="outline" className="text-xs">{journey.stages.length} stages</Badge>}
      testId="widget-engagement-journey"
    >
      <div className="space-y-4">
        <p className="text-sm text-gray-700" data-testid="text-journey-vision">{journey.vision}</p>

        <div className="p-3 rounded-lg border bg-pink-50 border-pink-100" data-testid="card-journey-persona">
          <h4 className="font-semibold text-sm mb-1 flex items-center gap-2">
            <UserRound className="h-4 w-4 text-pink-500" />
            Meet {journey.persona.name}, {journey.persona.age}
          </h4>
          <ul className="text-xs text-gray-600 list-disc pl-5 space-y-0.5">
            {journey.persona.profile.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {journey.stages.map((stage) => (
            <div key={stage.step} className="border rounded-lg bg-white p-3" data-testid={`journey-stage-${stage.step}`}>
              <div className="flex items-center gap-2 mb-1">
                <span className="flex items-center justify-center h-5 w-5 rounded-full bg-[var(--color-brand-primary)] text-white text-[10px] font-bold shrink-0">
                  {stage.step}
                </span>
                <span className="font-semibold text-sm">{stage.name}</span>
              </div>
              <p className="text-xs text-gray-600">{stage.detail}</p>
            </div>
          ))}
        </div>

        <div className="p-3 rounded-lg border bg-green-50 border-green-100" data-testid="card-journey-outcomes">
          <h4 className="font-semibold text-sm mb-2">Outcomes</h4>
          <ul className="space-y-1">
            {journey.outcomes.map((o, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-gray-700">
                <CheckCircle2 className="h-3.5 w-3.5 text-green-600 shrink-0 mt-0.5" />
                <span>{o}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-[10px] text-gray-400" data-testid="text-journey-source">Source: {journey.source}</p>
      </div>
    </AgentWidgetCard>
  );
}

export default function OCMDashboard() {
  const { dataMode, viewMode, setViewMode } = useSimulation();
  const { setPageContext } = usePageContext();
  const liveData = useAgentData('ocm');
  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [drillDownEntity, setDrillDownEntity] = useState({ type: '', id: '' });
  const { companyName } = useCompanyConfig();

  // Update page context for Ask PM
  useEffect(() => {
    setPageContext({
      pageType: 'dashboard',
      entityId: 'ocm',
      entityName: 'OCM Intelligence Console',
      breadcrumb: ['Dashboard', 'OCM']
    });
  }, [setPageContext]);

  const { isDefault } = useCompanyConfig();
  const handleDrillDown = (entityType: string, entityId: string) => {
    if (entityType === 'metric' && !isDefault) return;
    setDrillDownEntity({ type: entityType, id: entityId });
    setDrillDownOpen(true);
  };
  
  const { readiness: readinessMetrics, stakeholders: stakeholderGroups, trainingPrograms, companyMetrics, ocmJourney, isLoading, error } = useOCMData();
  
  const avgReadiness = readinessMetrics.length > 0 ? Math.round(readinessMetrics.reduce((sum, m) => sum + m.score, 0) / readinessMetrics.length) : 0;
  const totalCompleted = trainingPrograms.reduce((sum, p) => sum + p.completed, 0);
  const totalEnrolled = trainingPrograms.reduce((sum, p) => sum + p.enrolled, 0);
  const completionRate = totalEnrolled > 0 ? Math.round((totalCompleted / totalEnrolled) * 100) : 0;
  const avgSatisfaction = trainingPrograms.length > 0
    ? formatFiniteFixed(trainingPrograms.reduce((sum, p) => sum + p.satisfaction, 0) / trainingPrograms.length, 1)
    : '0.0';
  
  const positiveStakeholders = stakeholderGroups.filter(g => g.sentiment === 'positive').length;
  const negativeStakeholders = stakeholderGroups.filter(g => g.sentiment === 'negative' || g.sentiment === 'mixed').length;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background font-sans text-foreground">
        <NavBar />
        <div className="flex">
          <AgentSidebar />
          <main className="flex-1 px-8 py-8 space-y-8" data-testid="loading-ocm">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-lg" />
              <div className="space-y-2"><Skeleton className="h-7 w-64" /><Skeleton className="h-4 w-48" /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              {[1,2,3,4,5].map(i => (
                <Card key={i}><CardContent className="p-4 space-y-3"><Skeleton className="h-3 w-20" /><Skeleton className="h-7 w-24" /><Skeleton className="h-1.5 w-full" /></CardContent></Card>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card><CardContent className="p-6 space-y-3">{[1,2,3,4,5].map(i => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}</CardContent></Card>
              <Card><CardContent className="p-6 space-y-3">{[1,2,3,4].map(i => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}</CardContent></Card>
              <Card><CardContent className="p-6 space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}</CardContent></Card>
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
            <Alert variant="destructive" data-testid="error-ocm">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Failed to load OCM data</AlertTitle>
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
        <Users className="h-3 w-3 mr-1" /> OCM Agent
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
          <SavedTenantRecords module="ocm" />
          <DashboardShell
            title="OCM Intelligence Console"
            subtitle="OCM Intelligence & Adoption Operations"
            titleSlot={titleSlot}
            actions={<ViewModeToggle viewMode={viewMode} setViewMode={setViewMode} />}
            hero={
              <GenerativeWidget
                endpoint="/api/agent/widget"
                prompt={`Compose a chart showing stakeholder engagement % across all stakeholder groups for the OCM team. Use a bar chart with one bar per stakeholder group ranked highest to lowest. Include a 1-2 sentence OCM commentary on which groups need engagement actions next, considering sentiment and ADKAR readiness across ${companyName}.`}
                context={{ mode: dataMode.toLowerCase(), agent: 'ocm' }}
                id={`ocm-hero-widget-${dataMode}`}
                initialTitle="OCM · composing stakeholder engagement read-out…"
                testId="ocm-hero-widget"
              />
            }
            sidecar={<PendingInterventionsSidecar agent="OCM" onNavigateToProject={(id) => handleDrillDown('project', id)} />}
            testId="ocm-shell"
          >
            <HitlAccordion agent="OCM" onNavigateToProject={(id) => handleDrillDown('project', id)} />
            <AiopsLinkedActionBanner />
            <ActionItemsPanel title="OCM Items Needing Attention" agentFilter="OCM" />

            <FitTextGroup>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                <Card className="relative transition-shadow" data-testid="metric-readiness">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-500">Change Readiness</p>
                        <FitText className="font-bold text-pink-600" maxFontSize={24}>{liveData.metrics.avgConfidence || avgReadiness}%</FitText>
                      </div>
                      <TrendingUp className="h-8 w-8 text-pink-200 flex-shrink-0 ml-2" />
                    </div>
                    <Progress value={Number.isFinite(liveData.metrics.avgConfidence || avgReadiness) ? liveData.metrics.avgConfidence || avgReadiness : 0} className="h-1.5 mt-2" />
                  </CardContent>
                </Card>
                <Card className="transition-shadow" data-testid="metric-training">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-500">Training Completion</p>
                        <FitText className="font-bold text-blue-600" maxFontSize={24}>{completionRate}%</FitText>
                      </div>
                      <BookOpen className="h-8 w-8 text-blue-200 flex-shrink-0 ml-2" />
                    </div>
                    <p className="text-xs text-gray-500 mt-2">{formatFiniteNumber(totalCompleted)} completed</p>
                  </CardContent>
                </Card>
                <Card className="relative transition-shadow" data-testid="metric-sentiment">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-500">Stakeholder Sentiment</p>
                        <FitText className="font-bold text-green-600" maxFontSize={24}>{positiveStakeholders}/{stakeholderGroups.length}</FitText>
                      </div>
                      <MessageSquare className="h-8 w-8 text-green-200 flex-shrink-0 ml-2" />
                    </div>
                    <p className="text-xs text-gray-500 mt-2">positive groups</p>
                  </CardContent>
                </Card>
                <Card className="transition-shadow" data-testid="metric-satisfaction">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-500">Avg Satisfaction</p>
                        <FitText className="font-bold text-amber-600" maxFontSize={24}>{avgSatisfaction}/5</FitText>
                      </div>
                      <Award className="h-8 w-8 text-amber-200 flex-shrink-0 ml-2" />
                    </div>
                    <p className="text-xs text-gray-500 mt-2">training rating</p>
                  </CardContent>
                </Card>
                <Card className="transition-shadow" data-testid="metric-staff">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-gray-500">Impacted Staff</p>
                        <FitText className="font-bold text-purple-600" maxFontSize={24}>{formatFiniteNumber(companyMetrics?.totalEmployees, {}, '0')}</FitText>
                      </div>
                      <Building2 className="h-8 w-8 text-purple-200 flex-shrink-0 ml-2" />
                    </div>
                    <p className="text-xs text-gray-500 mt-2">{companyName} employees</p>
                  </CardContent>
                </Card>
              </div>
            </FitTextGroup>

            <AgentCommentary
              agentName="OCM Agent"
              commentary={
                negativeStakeholders > 0
                  ? `${negativeStakeholders} stakeholder group${negativeStakeholders === 1 ? '' : 's'} are tracking negative or mixed sentiment despite ${avgReadiness}% average ADKAR readiness. Recommend prioritising engagement plays on the lowest-sentiment groups before the next change wave — training completion is at ${completionRate}% and provides leverage.`
                  : `All ${stakeholderGroups.length} stakeholder groups are tracking positive or neutral with ${avgReadiness}% average ADKAR readiness and ${completionRate}% training completion. OCM Agent will continue monitoring sentiment drift and surface interventions if signals shift.`
              }
              reasoning="Computed from ADKAR readiness scores + stakeholder sentiment + training completion. Live agent confidence from `useAgentData('ocm')`."
              sources={[
                { label: 'readiness_metrics', caption: 'ADKAR scoring per category' },
                { label: 'stakeholder_groups', caption: 'Sentiment + engagement %' },
                { label: 'training_programs', caption: 'Completion + satisfaction' },
                { label: 'live agent telemetry', caption: 'ocm · last 5m' },
              ]}
              confidence={negativeStakeholders > 0 ? 0.72 : 0.84}
              compact
            />

            <AIRecommendations agentType="ocm" />

            {ocmJourney && <EngagementJourneyCard journey={ocmJourney} />}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <AgentWidgetCard
                title="ADKAR Readiness"
                subtitle="Click any category to expand"
                icon={<TrendingUp className="h-4 w-4" />}
                badges={<Badge variant="outline" className="text-xs">{readinessMetrics.length} categories</Badge>}
                testId="widget-adkar-readiness"
              >
                <div className="space-y-3">
                  {readinessMetrics.map((metric, i) => (
                    <ReadinessMetricCard key={i} metric={metric} mode={dataMode} />
                  ))}
                </div>
              </AgentWidgetCard>

              <AgentWidgetCard
                title="Segment Stakeholders"
                subtitle={`From ${companyName} business units`}
                icon={<MessageSquare className="h-4 w-4" />}
                badges={<Badge variant="outline" className="text-xs">{stakeholderGroups.length} groups</Badge>}
                testId="widget-stakeholders"
              >
                <div className="space-y-3">
                  {stakeholderGroups.map((group, i) => (
                    <StakeholderCard key={i} group={group} mode={dataMode} />
                  ))}
                </div>
              </AgentWidgetCard>

              <AgentWidgetCard
                title="Training Programs"
                subtitle="Strategic plan 2025-2027"
                icon={<BookOpen className="h-4 w-4" />}
                badges={<Badge variant="outline" className="text-xs">{trainingPrograms.length} programs</Badge>}
                testId="widget-training-programs"
              >
                <div className="space-y-3">
                  {trainingPrograms.map((program, i) => (
                    <TrainingCard key={i} program={program} mode={dataMode} />
                  ))}
                </div>
              </AgentWidgetCard>
            </div>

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
