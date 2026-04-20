import { getActiveCurrencySymbol } from '../lib/utils';
import { useState, useEffect } from 'react';
import { Link } from 'wouter';
import { useCompanyConfig } from '@/lib/company-config-context';
import { usePageContext } from "@/contexts/PageContext";
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Calculator, DollarSign, TrendingUp, PieChart,
  BarChart3, ChevronDown, ChevronRight, Building2, Bot,
  ArrowUpRight, ArrowDownRight, Brain, AlertCircle, RefreshCw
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
import { formatMoney, formatFinancial, formatPercent, hasFinancialData } from '@/lib/formatters';
import { useSimulation } from '@/contexts/SimulationContext';
import { useAgentData } from '@/hooks/useAgentData';
import { 
  type DataMode,
  type TransformedCostCategory,
  type TransformedSavingsOpportunity
} from '@/lib/agentDataTransformers';
import { useFinOpsData } from '@/hooks/useAgentDashboardData';
import { AIRecommendations } from "@/components/AIRecommendations";
import { ActionItemsPanel } from "@/components/ActionItemsPanel";
import { CompanyLogo } from "@/components/CompanyLogo";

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

function CostCategoryCard({ category, mode }: { category: TransformedCostCategory, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);
  const isOverBudget = category.variance > 0;

  return (
    <div className="border rounded-lg bg-white overflow-hidden hover:shadow-md transition-all">
      <div 
        className="p-4 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`cost-category-${category.name.toLowerCase().replace(/\s+/g, '-')}`}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
            <span className="font-semibold">{category.name}</span>
          </div>
          <Badge variant={isOverBudget ? 'destructive' : 'default'}>
            {isOverBudget ? '+' : ''}{category.variance.toFixed(1)}%
          </Badge>
        </div>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-xs text-gray-500">Budget</p>
            <p className="font-bold">{cs()}{category.budget}M</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">YTD Spend</p>
            <p className="font-bold">{cs()}{category.spent}M</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Forecast</p>
            <p className={`font-bold ${isOverBudget ? 'text-red-600' : 'text-green-600'}`}>{cs}{category.forecast}M</p>
          </div>
        </div>
        <Progress value={(category.spent / category.budget) * 100} className="h-1.5 mt-3" />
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
                  <p className="text-xs text-gray-500">Segment Owner</p>
                  <p className="font-semibold text-sm">{category.division}</p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500">Savings Identified</p>
                  <p className="font-bold text-green-600">{cs()}{category.savings}M</p>
                </div>
              </div>
              
              <div className={`p-3 rounded-lg border ${mode === 'VRO' ? 'bg-purple-50 border-purple-100' : 'bg-gray-100 border-gray-200'}`}>
                <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                  <Bot className={`h-4 w-4 ${mode === 'VRO' ? 'text-purple-500' : 'text-gray-400'}`} />
                  {mode === 'VRO' ? 'AI-Driven Analysis' : 'Manual Analysis'}
                </h4>
                <p className="text-sm text-gray-700">{category.aiInsight}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SavingsOpportunityCard({ opportunity, mode }: { opportunity: TransformedSavingsOpportunity, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border rounded-lg bg-white overflow-hidden hover:shadow-md transition-all">
      <div 
        className="p-4 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`savings-${opportunity.area.toLowerCase().replace(/\s+/g, '-')}`}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
            <span className="font-semibold text-sm">{opportunity.area}</span>
          </div>
          <Badge variant={
            opportunity.status === 'validated' ? 'default' :
            opportunity.status === 'in-progress' ? 'secondary' : 'outline'
          }>
            {opportunity.status}
          </Badge>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xl font-bold text-green-600">{cs()}{opportunity.potential.toFixed(1)}M</p>
            <p className="text-xs text-gray-500">potential savings</p>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold text-blue-600">{opportunity.confidence}%</p>
            <p className="text-xs text-gray-500">confidence</p>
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
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500">Reportable Segment</p>
                  <p className="font-semibold text-sm">{opportunity.division}</p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500">Payback Period</p>
                  <p className="font-semibold text-sm">{opportunity.paybackMonths} months</p>
                </div>
              </div>
              
              <div className="bg-purple-50 p-3 rounded-lg border border-purple-100">
                <h4 className="font-semibold text-sm mb-2 flex items-center gap-2 text-purple-800">
                  <Bot className="h-4 w-4 text-purple-500" />
                  AI Insight
                </h4>
                <p className="text-sm text-gray-700">{opportunity.aiInsight}</p>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className="bg-white p-2 rounded border text-center">
                  <p className="text-xs text-gray-500">ROI</p>
                  <p className="font-bold text-blue-600">{opportunity.roi.toFixed(1)}x</p>
                </div>
                <div className="bg-white p-2 rounded border text-center">
                  <p className="text-xs text-gray-500">Implementation</p>
                  <p className="font-bold text-green-600">{mode === 'VRO' ? 'Low Risk' : 'Medium Risk'}</p>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function FinOpsDashboard() {
  const { dataMode, setDataMode, viewMode, setViewMode } = useSimulation();
  const { setPageContext } = usePageContext();
  const liveData = useAgentData('finops');
  const { data: divisions = [] } = useSegments();
  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [drillDownEntity, setDrillDownEntity] = useState({ type: '', id: '' });

  // Update page context for Ask PM
  useEffect(() => {
    setPageContext({
      pageType: 'dashboard',
      entityId: 'finops',
      entityName: 'FinOps Intelligence Center',
      breadcrumb: ['Dashboard', 'FinOps']
    });
  }, [setPageContext]);

  const { isDefault } = useCompanyConfig();
  const handleDrillDown = (entityType: string, entityId: string) => {
    // Option C: hardcoded metric dossiers exist only for the default UnipolSai dashboard.
    if (entityType === 'metric' && !isDefault) return;
    setDrillDownEntity({ type: entityType, id: entityId });
    setDrillDownOpen(true);
  };
  
  const { costCategories, savingsOpportunities, companyMetrics, isLoading, error } = useFinOpsData();

  const totalBudget = costCategories.reduce((sum, c) => sum + c.budget, 0);
  const totalSpent = costCategories.reduce((sum, c) => sum + c.spent, 0);
  const totalForecast = costCategories.reduce((sum, c) => sum + c.forecast, 0);
  const totalSavings = savingsOpportunities.reduce((sum, s) => sum + s.potential, 0);
  const utilizationRate = Math.round((totalSpent / totalBudget) * 100);
  const forecastVariance = ((totalForecast - totalBudget) / totalBudget) * 100;

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <NavBar />
      <RouteBreadcrumb />
      
      <div className="flex">
        <AgentSidebar />
        
        <main className="flex-1 px-4 md:px-8 py-8 min-w-0">
          {isLoading ? (
            <div className="space-y-8" data-testid="loading-finops">
              <div className="flex items-center gap-3 mb-2">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <div className="space-y-2">
                  <Skeleton className="h-7 w-64" />
                  <Skeleton className="h-4 w-48" />
                </div>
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
            </div>
          ) : error ? (
            <Alert variant="destructive" data-testid="error-finops">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Failed to load FinOps data</AlertTitle>
              <AlertDescription className="flex items-center justify-between">
                <span>{error instanceof Error ? error.message : 'An unexpected error occurred.'}</span>
                <Button variant="outline" size="sm" onClick={() => window.location.reload()} className="ml-4 shrink-0">
                  <RefreshCw className="h-4 w-4 mr-1" /> Retry
                </Button>
              </AlertDescription>
            </Alert>
          ) : (<>
          <div className="mb-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-green-500 rounded-lg">
                  <Calculator className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-foreground">FinOps Intelligence Center</h1>
                  <p className="text-muted-foreground">Cost Optimization & Financial Analytics</p>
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

          <ActionItemsPanel title="FinOps Items Needing Attention" agentFilter="FinOps" />

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8">
            <Card className="relative cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'finops-budget')} data-testid="metric-budget">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Total Budget</p>
                    <p className="text-2xl font-bold text-blue-600">{cs()}{liveData.metrics.totalValue || totalBudget}M</p>
                  </div>
                  <DollarSign className="h-8 w-8 text-blue-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">FY 2025 allocation</p>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'finops-spend')} data-testid="metric-spend">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">YTD Spend</p>
                    <p className="text-2xl font-bold text-green-600">{cs()}{liveData.metrics.realizedValue || totalSpent}M</p>
                  </div>
                  <TrendingUp className="h-8 w-8 text-green-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">{utilizationRate}% utilized</p>
              </CardContent>
            </Card>
            <Card className="relative cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'finops-forecast')} data-testid="metric-forecast">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Forecast</p>
                    <p className={`text-2xl font-bold ${forecastVariance > 0 ? 'text-amber-600' : 'text-green-600'}`}>{cs()}{totalForecast}M</p>
                  </div>
                  <BarChart3 className="h-8 w-8 text-amber-200" />
                </div>
                <p className={`text-xs mt-2 ${forecastVariance > 0 ? 'text-amber-600' : 'text-green-600'}`}>
                  {forecastVariance > 0 ? '+' : ''}{forecastVariance.toFixed(1)}% vs budget
                </p>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'finops-savings')} data-testid="metric-savings">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Savings Identified</p>
                    <p className="text-2xl font-bold text-purple-600">{cs()}{totalSavings.toFixed(1)}M</p>
                  </div>
                  <PieChart className="h-8 w-8 text-purple-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">{liveData.metrics.totalProjects || savingsOpportunities.length} opportunities</p>
              </CardContent>
            </Card>
            <Card className="relative cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('metric', 'finops-profit')} data-testid="metric-profit">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Group Profit</p>
                    <p className="text-2xl font-bold text-blue-600">{cs()}{companyMetrics?.totalProfit}M</p>
                  </div>
                  <Building2 className="h-8 w-8 text-blue-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">2024 actual</p>
              </CardContent>
            </Card>
          </div>

          <div className="mb-8">
            <AIRecommendations agentType="finops" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center justify-between">
                  <span>Reportable Segments Cost Performance</span>
                  <Badge variant="outline" className="text-xs">Click to expand</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {costCategories.map((category, i) => (
                    <CostCategoryCard key={i} category={category} mode={dataMode} />
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center justify-between">
                  <span>Savings Opportunities</span>
                  <Badge variant="outline" className="text-xs">From Segment Projects</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {savingsOpportunities.map((opportunity, i) => (
                    <SavingsOpportunityCard key={i} opportunity={opportunity} mode={dataMode} />
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="mb-8">
            <CardHeader>
              <CardTitle className="text-lg">Reportable Segments Financial Performance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {divisions.map((segment) => (
                  <Link key={segment.id} href={`/segment/${segment.id}`}>
                    <div 
                      className="p-4 rounded-lg border hover:shadow-md transition-all cursor-pointer"
                      style={{ borderLeftColor: segment.color, borderLeftWidth: '4px' }}
                    >
                      <p className="text-sm font-medium text-gray-500">{segment.name}</p>
                      <p className="text-2xl font-bold" style={{ color: segment.color }}>{formatFinancial(segment.profit2024)}</p>
                      {hasFinancialData(segment.changePercent) ? (
                        <div className="flex items-center gap-1 mt-1">
                          {(segment.changePercent ?? 0) >= 0 ? (
                            <ArrowUpRight className="h-4 w-4 text-green-500" />
                          ) : (
                            <ArrowDownRight className="h-4 w-4 text-red-500" />
                          )}
                          <span className={`text-sm font-medium ${(segment.changePercent ?? 0) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {formatPercent(segment.changePercent)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 mt-1 inline-block">—</span>
                      )}
                      <p className="text-xs text-gray-400 mt-1">{segment.ceo}</p>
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
          </>)}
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
