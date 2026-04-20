import { useState, useEffect } from 'react';
import { Link } from 'wouter';
import { usePageContext } from "@/contexts/PageContext";
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Repeat, Users, TrendingUp, Target, CheckCircle2, 
  AlertTriangle, ChevronDown, ChevronRight, Bot,
  Building2, Calendar, Shield, Brain, AlertCircle, RefreshCw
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
import { useSegments } from '@/hooks/useCompanyData';
import { useSimulation } from '@/contexts/SimulationContext';
import { useAgentData } from '@/hooks/useAgentData';
import { 
  type DataMode,
  type TransformedAdoptionMetric,
  type TransformedInitiative
} from '@/lib/agentDataTransformers';
import { useTMOData } from '@/hooks/useAgentDashboardData';
import { AIRecommendations } from "@/components/AIRecommendations";
import { ActionItemsPanel } from "@/components/ActionItemsPanel";
import { formatValueInMillions } from "@/lib/formatters";
import { CompanyLogo } from "@/components/CompanyLogo";
import { useCompanyConfig } from "@/lib/company-config-context";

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

function AdoptionMetricCard({ metric, mode }: { metric: TransformedAdoptionMetric, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);
  const progressPercent = (metric.adoption / metric.target) * 100;

  return (
    <div className="border rounded-lg bg-white overflow-hidden hover:shadow-md transition-all">
      <div 
        className="p-3 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`adoption-${metric.division.toLowerCase().replace(/\s+/g, '-')}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: metric.color }} />
            <span className="font-medium text-sm">{metric.division}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold text-teal-600">{metric.adoption}%</span>
            <span className="text-xs text-gray-400">/ {metric.target}%</span>
          </div>
        </div>
        <Progress value={progressPercent > 100 ? 100 : progressPercent} className="h-1.5" />
        <div className="flex items-center justify-between text-xs text-gray-500 mt-1">
          <span>{metric.users.toLocaleString()} users</span>
          <span className={metric.trend.startsWith('+') ? 'text-green-600 font-medium' : 'text-red-600'}>{metric.trend}</span>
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
              <div className={`p-2 rounded border ${mode === 'VRO' ? 'bg-purple-50 border-purple-100' : 'bg-gray-100'}`}>
                <div className="flex items-center gap-2 mb-1">
                  <Bot className={`h-4 w-4 ${mode === 'VRO' ? 'text-purple-500' : 'text-gray-400'}`} />
                  <span className="text-xs font-medium">{mode === 'VRO' ? 'AI Insight' : 'Status'}</span>
                </div>
                <p className="text-xs text-gray-700">{metric.aiInsight}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function InitiativeCard({ initiative, mode }: { initiative: TransformedInitiative, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div 
      className="border rounded-lg bg-white overflow-hidden transition-all hover:shadow-md"
      data-testid={`initiative-card-${initiative.id}`}
    >
      <div 
        className="p-4 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`initiative-toggle-${initiative.id}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-3">
            {expanded ? (
              <ChevronDown className="h-5 w-5 text-gray-400" />
            ) : (
              <ChevronRight className="h-5 w-5 text-gray-400" />
            )}
            <span className="font-semibold text-base">{initiative.name}</span>
          </div>
          <Badge variant={
            initiative.status === 'complete' ? 'default' :
            initiative.status === 'at-risk' ? 'destructive' : 'secondary'
          }>
            {initiative.status}
          </Badge>
        </div>
        <div className="flex items-center gap-4 text-xs text-gray-500 ml-8">
          <span>Phase: {initiative.phase}</span>
          <span>{initiative.impactedUsers.toLocaleString()} users</span>
          <span className="flex items-center gap-1">
            <Target className="h-3 w-3" />
            {initiative.okrMappings.length} OKRs linked
          </span>
          <span className="flex items-center gap-1">
            <Bot className="h-3 w-3" />
            {initiative.collaboratingAgents.length} agents
          </span>
        </div>
        <Progress value={initiative.progress} className="h-1.5 mt-3 ml-8" />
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
              <p className="text-sm text-gray-600 mb-4">{initiative.description}</p>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500 mb-1">Cost Savings</p>
                  <p className="text-lg font-bold text-green-600">{formatValueInMillions(initiative.valueImpact.costSavings)}</p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500 mb-1">Revenue Impact</p>
                  <p className="text-lg font-bold text-blue-600">{formatValueInMillions(initiative.valueImpact.revenueImpact)}</p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500 mb-1">Efficiency Gain</p>
                  <p className="text-lg font-bold text-purple-600">{initiative.valueImpact.efficiencyGain}%</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-lg border">
                  <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <Target className="h-4 w-4 text-orange-500" />
                    OKR Mappings
                  </h4>
                  <div className="space-y-3">
                    {initiative.okrMappings.map((okr, i) => (
                      <div key={i} className="p-2 bg-orange-50 rounded border border-orange-100">
                        <p className="font-medium text-sm text-orange-800">{okr.objectiveName}</p>
                        <div className="mt-2 space-y-1">
                          {okr.keyResults.map((kr, j) => (
                            <div key={j} className="flex items-center justify-between text-xs">
                              <span className="text-gray-600">{kr.name}</span>
                              <span className="font-bold text-orange-600">+{kr.contribution}%</span>
                            </div>
                          ))}
                        </div>
                        <p className="text-xs text-green-600 font-medium mt-2">{okr.valueImpact}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-lg border">
                  <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <Bot className="h-4 w-4 text-purple-500" />
                    Collaborating Agents
                  </h4>
                  <div className="space-y-2">
                    {initiative.collaboratingAgents.map((agent, i) => (
                      <div key={i} className="flex items-center justify-between p-2 bg-purple-50 rounded border border-purple-100">
                        <div>
                          <p className="font-medium text-sm text-purple-800">{agent.agentName}</p>
                          <p className="text-xs text-gray-500">{agent.role}</p>
                        </div>
                        <div className="text-right">
                          <Badge variant={
                            agent.status === 'active' ? 'default' :
                            agent.status === 'complete' ? 'secondary' : 'outline'
                          } className="text-[10px]">
                            {agent.status}
                          </Badge>
                          <p className="text-[10px] text-gray-400 mt-1">{agent.lastSync}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
                <div className="bg-white p-4 rounded-lg border">
                  <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-indigo-500" />
                    Milestones
                  </h4>
                  <div className="space-y-2">
                    {initiative.milestones.map((milestone, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <div className={`w-2 h-2 rounded-full ${
                          milestone.status === 'complete' ? 'bg-green-500' :
                          milestone.status === 'in-progress' ? 'bg-blue-500' : 'bg-gray-300'
                        }`} />
                        <span className="text-sm flex-1">{milestone.name}</span>
                        <span className="text-xs text-gray-500">{milestone.date}</span>
                        <Badge variant={
                          milestone.status === 'complete' ? 'default' :
                          milestone.status === 'in-progress' ? 'secondary' : 'outline'
                        } className="text-[10px]">
                          {milestone.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-lg border">
                  <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <Shield className="h-4 w-4 text-red-500" />
                    Risks & Mitigations
                  </h4>
                  <div className="space-y-2">
                    {initiative.risks.map((risk, i) => (
                      <div key={i} className="p-2 bg-red-50 rounded border border-red-100">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm text-red-800">{risk.description}</span>
                          <Badge variant={
                            risk.severity === 'high' ? 'destructive' :
                            risk.severity === 'medium' ? 'secondary' : 'outline'
                          } className="text-[10px]">
                            {risk.severity}
                          </Badge>
                        </div>
                        <p className="text-xs text-gray-600">Mitigation: {risk.mitigation}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-gray-200 flex items-center justify-between text-xs text-gray-500">
                <div className="flex items-center gap-4">
                  <span><strong>Segment:</strong> {initiative.division}</span>
                  <span><strong>Owner:</strong> {initiative.owner}</span>
                </div>
                <div className="flex items-center gap-4">
                  <span>Started: {initiative.startDate}</span>
                  <span>Target: {initiative.targetDate}</span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function TMODashboard() {
  const { dataMode, setDataMode, viewMode, setViewMode } = useSimulation();
  const { setPageContext } = usePageContext();
  const liveData = useAgentData('tmo');
  const { data: divisions = [] } = useSegments();
  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [drillDownEntity, setDrillDownEntity] = useState({ type: '', id: '' });
  const { companyName } = useCompanyConfig();

  // Update page context for Ask PM
  useEffect(() => {
    setPageContext({
      pageType: 'dashboard',
      entityId: 'tmo',
      entityName: 'Transformation Operations Hub',
      breadcrumb: ['Dashboard', 'TMO']
    });
  }, [setPageContext]);

  const { isDefault } = useCompanyConfig();
  const handleDrillDown = (entityType: string, entityId: string) => {
    if (entityType === 'metric' && !isDefault) return;
    setDrillDownEntity({ type: entityType, id: entityId });
    setDrillDownOpen(true);
  };
  
  const { adoptionMetrics, initiatives, companyMetrics, isLoading, error } = useTMOData();
  
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background font-sans text-foreground">
        <NavBar />
        <div className="flex">
          <AgentSidebar />
          <main className="flex-1 px-8 py-8 space-y-8" data-testid="loading-tmo">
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
              <Card><CardContent className="p-6 space-y-3">{[1,2,3,4].map(i => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}</CardContent></Card>
              <Card><CardContent className="p-6 space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-20 w-full rounded-lg" />)}</CardContent></Card>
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
            <Alert variant="destructive" data-testid="error-tmo">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Failed to load TMO data</AlertTitle>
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

  const avgAdoption = adoptionMetrics.length > 0 ? Math.round(adoptionMetrics.reduce((sum, m) => sum + m.adoption, 0) / adoptionMetrics.length) : 0;
  const totalUsers = adoptionMetrics.reduce((sum, m) => sum + m.users, 0);
  const completeInitiatives = initiatives.filter(i => i.status === 'complete').length;
  const atRiskInitiatives = initiatives.filter(i => i.status === 'at-risk').length;

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <NavBar />
      <RouteBreadcrumb />
      
      <div className="flex">
        <AgentSidebar />
        
        <main className="flex-1 px-4 md:px-8 py-8 min-w-0">
          <div className="mb-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-teal-500 rounded-lg">
                  <Repeat className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-foreground">Transformation Operations Hub</h1>
                  <p className="text-muted-foreground">Enterprise Transformation Management & Adoption Intelligence</p>
                </div>
                <Badge className="ml-4 bg-green-100 text-green-700 gap-1">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
                  </span>
                  Live
                </Badge>
                <Badge variant="outline" className="ml-2">{dataMode} Mode</Badge>
              </div>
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
            </div>
          </div>

          <ActionItemsPanel title="TMO Items Needing Attention" agentFilter="TMO" />

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8">
            <Card className="relative cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'tmo-adoption')} data-testid="metric-adoption">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Overall Adoption</p>
                    <p className="text-2xl font-bold text-teal-600">{liveData.metrics.avgConfidence || avgAdoption}%</p>
                  </div>
                  <Users className="h-8 w-8 text-teal-200" />
                </div>
                <Progress value={liveData.metrics.avgConfidence || avgAdoption} className="h-1.5 mt-2" />
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'tmo-users')} data-testid="metric-users">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Impacted Users</p>
                    <p className="text-2xl font-bold text-blue-600">{totalUsers.toLocaleString()}</p>
                  </div>
                  <Building2 className="h-8 w-8 text-blue-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">across {divisions.length} divisions</p>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'tmo-initiatives')} data-testid="metric-initiatives">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Active Initiatives</p>
                    <p className="text-2xl font-bold text-purple-600">{liveData.metrics.totalProjects || initiatives.length}</p>
                  </div>
                  <Repeat className="h-8 w-8 text-purple-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">{completeInitiatives} complete</p>
              </CardContent>
            </Card>
            <Card className="relative cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'tmo-at-risk')} data-testid="metric-at-risk">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">At Risk</p>
                    <p className={`text-2xl font-bold ${(liveData.metrics.atRiskProjects || atRiskInitiatives) > 0 ? 'text-red-600' : 'text-green-600'}`}>
                      {liveData.metrics.atRiskProjects || atRiskInitiatives}
                    </p>
                  </div>
                  <AlertTriangle className="h-8 w-8 text-red-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">{(liveData.metrics.atRiskProjects || atRiskInitiatives) > 0 ? 'Needs attention' : 'All healthy'}</p>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'tmo-employees')} data-testid="metric-employees">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">{companyName} Employees</p>
                    <p className="text-2xl font-bold text-green-600">{companyMetrics?.totalEmployees?.toLocaleString() ?? '—'}</p>
                  </div>
                  <CheckCircle2 className="h-8 w-8 text-green-200" />
                </div>
                <p className="text-xs text-gray-500 mt-1">total workforce</p>
                <p className="text-[10px] text-gray-400 italic">Source: NEE 10-K 2024</p>
              </CardContent>
            </Card>
          </div>

          <div className="mb-8">
            <AIRecommendations agentType="tmo" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center justify-between">
                  <span>Segment Adoption Rates</span>
                  <Badge variant="outline" className="text-xs">From {companyName} Business Units</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {adoptionMetrics.map((metric, i) => (
                    <AdoptionMetricCard key={i} metric={metric} mode={dataMode} />
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center justify-between">
                  <span>Active Change Initiatives</span>
                  <Badge variant="outline" className="text-xs">From Segment Projects</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {initiatives.map((initiative) => (
                    <InitiativeCard key={initiative.id} initiative={initiative} mode={dataMode} />
                  ))}
                </div>
              </CardContent>
            </Card>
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
