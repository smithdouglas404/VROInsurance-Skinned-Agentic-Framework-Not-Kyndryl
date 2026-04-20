import { useState, useEffect } from 'react';
import { Link } from 'wouter';
import { usePageContext } from "@/contexts/PageContext";
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Shield, CheckCircle2, Clock, AlertOctagon,
  Users, ChevronDown, ChevronRight, Bot,
  TrendingUp, TrendingDown, Brain, AlertCircle, RefreshCw,
  AlertTriangle, Flame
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
import { useRiskData } from '@/hooks/useCompanyData';
import { useSimulation } from '@/contexts/SimulationContext';
import { useAgentData } from '@/hooks/useAgentData';
import { useGovernanceData } from '@/hooks/useAgentDashboardData';
import { 
  type DataMode,
  type TransformedGovernanceItem
} from '@/lib/agentDataTransformers';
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

function GovernanceItemCard({ item, mode }: { item: TransformedGovernanceItem, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'complete': return 'default';
      case 'in-review': return 'secondary';
      case 'pending': return 'outline';
      default: return 'outline';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'text-red-600 bg-red-50';
      case 'medium': return 'text-amber-600 bg-amber-50';
      case 'low': return 'text-green-600 bg-green-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  return (
    <div className="border rounded-lg bg-white overflow-hidden hover:shadow-md transition-all">
      <div 
        className="p-4 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`governance-item-${item.title.toLowerCase().replace(/\s+/g, '-')}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
            <span className="font-semibold">{item.title}</span>
          </div>
          <Badge variant={getStatusColor(item.status)}>{item.status}</Badge>
        </div>
        <div className="flex items-center gap-4 text-xs text-gray-500 ml-6">
          <span className={`px-2 py-0.5 rounded ${getPriorityColor(item.priority)}`}>{item.priority}</span>
          <span>Due: {item.dueDate}</span>
          <span>Owner: {item.owner}</span>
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
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500">Type</p>
                  <p className="font-semibold text-sm capitalize">{item.type}</p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500">Completion Status</p>
                  <p className={`font-semibold text-sm ${item.completionTime.includes('ahead') ? 'text-green-600' : item.completionTime.includes('Delayed') ? 'text-red-600' : 'text-blue-600'}`}>
                    {item.completionTime}
                  </p>
                </div>
              </div>

              <div className="bg-white p-3 rounded-lg border mb-4">
                <p className="text-xs text-gray-500">Related Risks</p>
                <p className="font-semibold text-sm">{item.relatedRisks} high-severity risks in category</p>
              </div>
              
              <div className={`p-3 rounded-lg border ${mode === 'VRO' ? 'bg-purple-50 border-purple-100' : 'bg-gray-100 border-gray-200'}`}>
                <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                  <Bot className={`h-4 w-4 ${mode === 'VRO' ? 'text-purple-500' : 'text-gray-400'}`} />
                  {mode === 'VRO' ? 'AI Assistance' : 'Manual Process'}
                </h4>
                <p className="text-sm text-gray-700">{item.aiStatus}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function RiskCategoryCard({ category }: { category: any }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border rounded-lg bg-white overflow-hidden hover:shadow-md transition-all">
      <div 
        className="p-4 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`risk-category-${category.id}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
            <Shield className="h-5 w-5" style={{ color: category.color }} />
            <span className="font-semibold">{category.name}</span>
          </div>
          <Badge variant="outline">{category.subRisks?.length || 0} sub-risks</Badge>
        </div>
        <p className="text-xs text-gray-500 ml-9">{category.subtitle}</p>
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
              <div className="space-y-3">
                {category.subRisks?.map((subRisk: any, i: number) => (
                  <div key={i} className="bg-white p-3 rounded-lg border">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium text-sm">{subRisk.name}</span>
                      <div className="flex items-center gap-2">
                        <Badge variant={
                          subRisk.severity === 'high' ? 'destructive' :
                          subRisk.severity === 'medium' ? 'secondary' : 'outline'
                        } className="text-[10px]">
                          {subRisk.severity}
                        </Badge>
                        {subRisk.trend === 'improving' ? (
                          <TrendingDown className="h-4 w-4 text-green-500" />
                        ) : subRisk.trend === 'worsening' ? (
                          <TrendingUp className="h-4 w-4 text-red-500" />
                        ) : (
                          <span className="text-xs text-gray-400">stable</span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-gray-600">{subRisk.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function GovernanceDashboard() {
  const { dataMode, setDataMode, viewMode, setViewMode } = useSimulation();
  const { setPageContext } = usePageContext();
  const liveData = useAgentData('governance');
  const { data: riskData = { categories: [], threeLines: [], overview: {}, emergingRisks: { keyEmergingRisks: [] }, climateRiskCategories: [] } } = useRiskData();
  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [drillDownEntity, setDrillDownEntity] = useState({ type: '', id: '' });
  const { companyName } = useCompanyConfig();

  // Update page context for Ask PM
  useEffect(() => {
    setPageContext({
      pageType: 'dashboard',
      entityId: 'governance',
      entityName: 'Risk & Governance Console',
      breadcrumb: ['Dashboard', 'Governance']
    });
  }, [setPageContext]);

  const { isDefault } = useCompanyConfig();
  const handleDrillDown = (entityType: string, entityId: string) => {
    if (entityType === 'metric' && !isDefault) return;
    setDrillDownEntity({ type: entityType, id: entityId });
    setDrillDownOpen(true);
  };
  
  const { governanceItems, riskMetrics, companyMetrics, isLoading, error } = useGovernanceData();
  
  const completedCount = governanceItems.filter(i => i.status === 'complete').length;
  const pendingCount = governanceItems.filter(i => i.status === 'pending').length;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background font-sans text-foreground">
        <NavBar />
        <div className="flex">
          <AgentSidebar />
          <main className="flex-1 px-8 py-8 space-y-8" data-testid="loading-governance">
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
              <Card><CardContent className="p-6 space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}</CardContent></Card>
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
            <Alert variant="destructive" data-testid="error-governance">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Failed to load governance data</AlertTitle>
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
                <div className="p-2 bg-red-500 rounded-lg">
                  <Shield className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-foreground">Risk & Governance Console</h1>
                  <p className="text-muted-foreground">Compliance, Risk & Decision Intelligence</p>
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

          <ActionItemsPanel title="Governance Items Needing Attention" agentFilter="Governance" />

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8">
            <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'governance-decisions')} data-testid="metric-decisions">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Decisions Complete</p>
                    <p className="text-2xl font-bold text-green-600">{completedCount}/{governanceItems.length}</p>
                  </div>
                  <CheckCircle2 className="h-8 w-8 text-green-200" />
                </div>
                <Progress value={(completedCount / governanceItems.length) * 100} className="h-1.5 mt-2" />
              </CardContent>
            </Card>
            <Card className="relative cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'governance-pending')} data-testid="metric-pending">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Pending Actions</p>
                    <p className="text-2xl font-bold text-amber-600">{liveData.metrics.pendingActions || pendingCount}</p>
                  </div>
                  <Clock className="h-8 w-8 text-amber-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">{(liveData.metrics.pendingActions || pendingCount) > 0 ? 'Requires attention' : 'All clear'}</p>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'governance-compliance')} data-testid="metric-compliance">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Compliance Score</p>
                    <p className="text-2xl font-bold text-green-600">{liveData.metrics.avgConfidence || riskMetrics?.complianceScore}%</p>
                  </div>
                  <Shield className="h-8 w-8 text-green-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">Regulatory aligned</p>
              </CardContent>
            </Card>
            <Card className="relative cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'governance-high-risks')} data-testid="metric-high-risks">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">High Risks</p>
                    <p className="text-2xl font-bold text-red-600">{liveData.metrics.atRiskProjects || riskMetrics?.high}</p>
                  </div>
                  <AlertOctagon className="h-8 w-8 text-red-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">Actively monitored</p>
              </CardContent>
            </Card>
            <Card data-testid="metric-cro">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">CRO</p>
                    <p className="text-lg font-bold text-blue-600">{companyMetrics?.cro}</p>
                  </div>
                  <Users className="h-8 w-8 text-blue-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">Chief Risk Officer</p>
              </CardContent>
            </Card>
          </div>

          <div className="mb-8">
            <AIRecommendations agentType="governance" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center justify-between">
                  <span>Governance Queue</span>
                  <Badge variant="outline" className="text-xs">Click to expand</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {governanceItems.map((item, i) => (
                    <GovernanceItemCard key={i} item={item} mode={dataMode} />
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center justify-between">
                  <span>Risk Categories</span>
                  <Badge variant="outline" className="text-xs">From {companyName} Risk Framework</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {riskData.categories.slice(0, 5).map((category: any) => (
                    <RiskCategoryCard key={category.id} category={category} />
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {(() => {
            const roadblocks = riskData.categories.flatMap((cat: any) =>
              (cat.subRisks || [])
                .filter((r: any) => {
                  const sev = (r.severity || '').toLowerCase();
                  return sev === 'critical' || sev === 'high';
                })
                .map((r: any) => ({ ...r, category: cat.name }))
            );
            if (roadblocks.length === 0) return null;
            return (
              <Card className="mb-8 border-amber-200 bg-amber-50/30">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                    Potential Roadblocks
                    <Badge variant="outline" className="ml-2 text-amber-700 border-amber-300">{roadblocks.length} caution items</Badge>
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">Key risks that could impact strategic OKR delivery regardless of execution quality</p>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {roadblocks.map((risk: any, i: number) => (
                      <div key={`${risk.name}-${risk.category}`} className="p-4 rounded-lg border bg-white" data-testid={`roadblock-${i}`}>
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex items-center gap-3">
                            <div className={`p-1.5 rounded-lg ${risk.severity === 'critical' ? 'bg-red-100' : 'bg-amber-100'}`}>
                              <Flame className={`h-4 w-4 ${risk.severity === 'critical' ? 'text-red-600' : 'text-amber-600'}`} />
                            </div>
                            <div>
                              <h4 className="font-semibold text-sm">{risk.name}</h4>
                              <span className="text-xs text-gray-500">{risk.category}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={risk.severity === 'critical' ? 'destructive' : 'secondary'} className="text-[10px] capitalize">
                              {risk.severity}
                            </Badge>
                            {risk.trend && (
                              <Badge variant="outline" className="text-[10px] capitalize gap-1">
                                {risk.trend === 'worsening' ? <TrendingUp className="h-3 w-3 text-red-500" /> :
                                 risk.trend === 'improving' ? <TrendingDown className="h-3 w-3 text-green-500" /> :
                                 <AlertTriangle className="h-3 w-3 text-amber-500" />}
                                {risk.trend}
                              </Badge>
                            )}
                          </div>
                        </div>
                        {risk.description && (
                          <p className="text-sm text-gray-600 mt-2 pl-10">{risk.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })()}

          <Card className="mb-8">
            <CardHeader>
              <CardTitle className="text-lg">Enterprise Risk Governance Framework</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {riskData.threeLines.map((line: any) => (
                  <div key={line.line} className="p-4 rounded-lg border bg-gray-50">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-8 h-8 rounded-full bg-blue-500 text-white flex items-center justify-center font-bold">
                        {line.line}
                      </div>
                      <h4 className="font-semibold">{line.name}</h4>
                    </div>
                    <p className="text-sm text-gray-600 mb-2">{line.role}</p>
                    <p className="text-xs text-gray-500">{line.accountable}</p>
                  </div>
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
