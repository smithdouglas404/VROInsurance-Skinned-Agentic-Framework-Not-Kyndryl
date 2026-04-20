import { useState, useEffect } from 'react';
import { Link } from 'wouter';
import { usePageContext } from "@/contexts/PageContext";
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Target, CheckCircle2, TrendingUp, AlertTriangle,
  ChevronRight, ChevronDown, Bot, DollarSign,
  Building2, Repeat, Brain, AlertCircle, RefreshCw
} from 'lucide-react';
import { formatValueInMillions } from '@/lib/formatters';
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
  type TransformedObjective,
  type TransformedEnterpriseOkr
} from '@/lib/agentDataTransformers';
import { useOKRData } from '@/hooks/useAgentDashboardData';
import { AIRecommendations } from "@/components/AIRecommendations";
import { ActionItemsPanel } from "@/components/ActionItemsPanel";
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

function ObjectiveCard({ objective, mode }: { objective: TransformedObjective, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);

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
                <span className="flex items-center gap-1 text-green-600">
                  <DollarSign className="h-3 w-3" />
                  {formatValueInMillions(objective.totalValueImpact.costSavings + objective.totalValueImpact.revenueImpact)} value
                </span>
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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
                <div className="bg-white p-3 rounded-lg border flex items-center gap-3">
                  <DollarSign className="h-5 w-5 text-green-500" />
                  <div>
                    <p className="text-xs text-gray-500">Cost Savings</p>
                    <p className="font-bold text-green-600">{formatValueInMillions(objective.totalValueImpact.costSavings)}</p>
                  </div>
                </div>
                <div className="bg-white p-3 rounded-lg border flex items-center gap-3">
                  <TrendingUp className="h-5 w-5 text-blue-500" />
                  <div>
                    <p className="text-xs text-gray-500">Revenue Impact</p>
                    <p className="font-bold text-blue-600">{formatValueInMillions(objective.totalValueImpact.revenueImpact)}</p>
                  </div>
                </div>
              </div>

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
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className="overflow-hidden border-l-4 border-l-orange-400" data-testid={`enterprise-okr-${okr.id}`}>
      <div
        className="p-4 cursor-pointer hover:bg-orange-50/50 transition-colors"
        onClick={() => setExpanded(!expanded)}
        data-testid={`enterprise-okr-toggle-${okr.id}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-sm ${
              okr.status === 'ahead' ? 'bg-green-500' :
              okr.status === 'on-track' ? 'bg-blue-500' : 'bg-amber-500'
            }`}>
              {okr.overallProgress}%
            </div>
            <div>
              <h3 className="font-semibold text-base">{okr.name}</h3>
              <p className="text-xs text-gray-500 mt-0.5">{okr.description}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={
              okr.status === 'ahead' ? 'default' :
              okr.status === 'on-track' ? 'secondary' : 'destructive'
            } className="text-xs capitalize">
              {okr.status.replace('-', ' ')}
            </Badge>
            <Badge variant="outline" className="text-xs">{okr.keyResults.length} KRs</Badge>
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
          </div>
        </div>
        <Progress value={okr.overallProgress} className="h-1.5 mt-3" />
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
                <div key={kr.id} className="p-3 bg-gray-50 rounded-lg border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-sm">{kr.name}</span>
                    <span className="text-sm font-bold text-orange-600">{kr.progress}%</span>
                  </div>
                  <Progress value={kr.progress} className="h-1.5 mb-2" />
                  <div className="flex items-center gap-4 text-xs text-gray-500">
                    <span>Current: {kr.currentValue} {kr.unit}</span>
                    <span>Target: {kr.targetValue} {kr.unit}</span>
                    <Badge variant="outline" className="text-[10px] capitalize">{kr.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}

export default function OKRDashboard() {
  const { dataMode, setDataMode, viewMode, setViewMode } = useSimulation();
  const { setPageContext } = usePageContext();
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

  const allOkrCount = enterpriseOkrs.length + objectives.length;
  const allProgressItems = [
    ...enterpriseOkrs.map(o => o.overallProgress),
    ...objectives.map(o => o.progress)
  ];
  const avgProgress = allOkrCount > 0 ? Math.round(allProgressItems.reduce((a, b) => a + b, 0) / allOkrCount) : 0;
  const totalValue = objectives.reduce((sum, o) => sum + o.totalValueImpact.costSavings + o.totalValueImpact.revenueImpact, 0);
  const totalInitiatives = objectives.reduce((sum, o) => 
    sum + o.keyResults.reduce((s, kr) => s + kr.linkedInitiatives.length, 0), 0);

  const aheadCount = enterpriseOkrs.filter(o => o.status === 'ahead').length + objectives.filter(o => o.status === 'ahead').length;
  const onTrackCount = enterpriseOkrs.filter(o => o.status === 'on-track').length + objectives.filter(o => o.status === 'on-track').length;
  const atRiskCount = enterpriseOkrs.filter(o => o.status === 'at-risk').length + objectives.filter(o => o.status === 'at-risk').length;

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
                <div className="p-2 bg-orange-500 rounded-lg">
                  <Target className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-foreground">OKR Agent</h1>
                  <p className="text-muted-foreground">Objectives, Key Results & Progress Tracking</p>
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

          <ActionItemsPanel title="OKR Items Needing Attention" agentFilter="OKR" />

          <div className="grid grid-cols-1 md:grid-cols-6 gap-4 mb-8">
            <Card className="relative cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'okr-progress')} data-testid="metric-progress">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Overall Progress</p>
                    <p className="text-2xl font-bold text-orange-600">{liveData.metrics.avgConfidence || avgProgress}%</p>
                  </div>
                  <Target className="h-8 w-8 text-orange-200" />
                </div>
                <Progress value={liveData.metrics.avgConfidence || avgProgress} className="h-1.5 mt-2" />
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'okr-value')} data-testid="metric-value">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Total Value</p>
                    <p className="text-2xl font-bold text-green-600">{formatValueInMillions(liveData.metrics.totalValue || totalValue)}</p>
                  </div>
                  <DollarSign className="h-8 w-8 text-green-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">across all OKRs</p>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'okr-ahead')} data-testid="metric-ahead">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Ahead</p>
                    <p className="text-2xl font-bold text-green-600">{aheadCount}</p>
                  </div>
                  <TrendingUp className="h-8 w-8 text-green-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">exceeding targets</p>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'okr-on-track')} data-testid="metric-on-track">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">On Track</p>
                    <p className="text-2xl font-bold text-blue-600">{onTrackCount}</p>
                  </div>
                  <CheckCircle2 className="h-8 w-8 text-blue-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">meeting targets</p>
              </CardContent>
            </Card>
            <Card className="relative cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'okr-at-risk')} data-testid="metric-at-risk">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">At Risk</p>
                    <p className="text-2xl font-bold text-amber-600">{liveData.metrics.atRiskProjects || atRiskCount}</p>
                  </div>
                  <AlertTriangle className="h-8 w-8 text-amber-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">needs attention</p>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'okr-initiatives')} data-testid="metric-initiatives">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Linked Initiatives</p>
                    <p className="text-2xl font-bold text-purple-600">{liveData.metrics.totalProjects || totalInitiatives}</p>
                  </div>
                  <Repeat className="h-8 w-8 text-purple-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">contributing</p>
              </CardContent>
            </Card>
          </div>

          <div className="mb-8">
            <AIRecommendations agentType="okr" />
          </div>

          {enterpriseOkrs.length > 0 && (
            <div className="space-y-4 mb-8">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <Target className="h-5 w-5 text-orange-500" />
                  Enterprise OKRs
                </h2>
                <Badge variant="outline" className="text-xs">{enterpriseOkrs.length} objectives</Badge>
              </div>
              {enterpriseOkrs.map((okr) => (
                <EnterpriseOkrCard key={okr.id} okr={okr} />
              ))}
            </div>
          )}

          <div className="space-y-4 mb-8">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Building2 className="h-5 w-5 text-blue-500" />
                Division OKRs
              </h2>
              <Badge variant="outline" className="text-xs">Click to expand for initiative details</Badge>
            </div>
            {objectives.map((objective) => (
              <ObjectiveCard key={objective.id} objective={objective} mode={dataMode} />
            ))}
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
