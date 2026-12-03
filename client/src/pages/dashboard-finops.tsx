import { getActiveCurrencySymbol } from '../lib/utils';
import { formatFiniteFixed } from '@/lib/formatters';
import { formatBudgetAggregate } from '@shared/projectBudget';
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
import { InfrastructureOptimizationCard } from '@/components/aiops/AiopsCrossPageCards';
import { CrossAgentActivityFeed } from '@/components/CrossAgentActivityFeed';
import { DrillDownDrawer } from '@/components/DrillDownDrawer';
import { useSegments } from '@/hooks/useCompanyData';
import { formatMoney, formatFinancial, formatPercent, hasFinancialData } from '@/lib/formatters';
import { resolveDivisionProfitPeriods } from '@shared/divisionProfitPeriods';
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
import { DashboardShell } from '@/components/agent-first/DashboardShell';
import { AgentWidgetCard } from '@/components/agent-first/AgentWidgetCard';
import { AgentCommentary } from '@/components/agent-first/AgentCommentary';
import { GenerativeWidget } from '@/components/agent-first/GenerativeWidget';
import { PendingInterventionsSidecar } from '@/components/PendingInterventionsSidecar';
import { HitlAccordion } from '@/components/HitlAccordion';
import { AiopsLinkedActionBanner } from '@/components/AiopsLinkedActionBanner';
import { agentColors } from '@/lib/designTokens';
import { FitText, FitTextGroup } from '@/components/FitText';
import { PlanningAssumptionsEditor } from '@/components/PlanningAssumptionsEditor';
import { formatCompactCurrency } from '@shared/compactCurrency';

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

function CostCategoryCard({ category, mode }: { category: TransformedCostCategory, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);
  const isOverBudget = category.variance != null && category.variance > 0;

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
            {formatFiniteFixed(category.variance, 1, 'Awaiting entry')}{category.variance != null && Number.isFinite(category.variance) ? '%' : ''}
          </Badge>
        </div>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-xs text-gray-500">Budget</p>
            <p className="font-bold">{formatBudgetAggregate(category.budgetSummary)}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Recorded spend (period unspecified)</p>
            <p className="font-bold">{formatBudgetAggregate(category.budgetSummary, 'spent')}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Forecast</p>
            <p className={`font-bold ${isOverBudget ? 'text-red-600' : 'text-green-600'}`}>Awaiting entry</p>
          </div>
        </div>
        {category.budgetSummary.utilizationPct != null && <Progress value={category.budgetSummary.utilizationPct} className="h-1.5 mt-3" />}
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
                   <p className="font-bold text-green-600">Awaiting entry</p>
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
            <p className="text-xl font-bold text-green-600">{formatMoney(Number(opportunity.potential) || 0)}</p>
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
                  <p className="font-bold text-blue-600">{formatFiniteFixed(opportunity.roi, 1)}{Number.isFinite(opportunity.roi) ? 'x' : ''}</p>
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
  const { dataMode, viewMode, setViewMode } = useSimulation();
  const { setPageContext } = usePageContext();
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
  
  const { costCategories, savingsOpportunities, companyMetrics, isLoading, error, budgetSummary, planningScenario } = useFinOpsData();
  const liveData = useAgentData('finops', planningScenario);
  const scenario = liveData.metrics.planningScenario;
  const utilizationRate = budgetSummary.utilizationPct;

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
        <Calculator className="h-3 w-3 mr-1" /> FinOps Agent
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
          ) : (
            <DashboardShell
              title="FinOps Intelligence Center"
              subtitle="Cost Optimization & Financial Analytics"
              titleSlot={titleSlot}
              actions={<ViewModeToggle viewMode={viewMode} setViewMode={setViewMode} />}
              hero={
                <GenerativeWidget
                  endpoint="/api/agent/widget"
                  prompt={`Compose a chart showing FY budget utilisation by reportable segment for the FinOps team. Use a bar chart with one bar per segment. Include a 1-2 sentence FinOps commentary highlighting which segments are running hottest against their forecast and where ${cs()}-denominated savings opportunities are largest.`}
                  context={{ mode: dataMode.toLowerCase(), agent: 'finops', currency: cs() }}
                  id={`finops-hero-widget-${dataMode}`}
                  initialTitle="FinOps · composing budget utilisation read-out…"
                  testId="finops-hero-widget"
                />
              }
              sidecar={<PendingInterventionsSidecar agent="FinOps" onNavigateToProject={(id) => handleDrillDown('project', id)} />}
              testId="finops-shell"
            >
              <HitlAccordion agent="FinOps" onNavigateToProject={(id) => handleDrillDown('project', id)} />
              <AiopsLinkedActionBanner />
              {/* Hoisted from page-bottom so AIOps deep-links land on a visible row, not below the fold. */}
              <InfrastructureOptimizationCard />
              <ActionItemsPanel title="FinOps Items Needing Attention" agentFilter="FinOps" />
              <PlanningAssumptionsEditor />

              <FitTextGroup>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                  <Card className="relative transition-shadow" data-testid="metric-budget">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-gray-500">Total Budget</p>
                          <FitText className="font-bold text-blue-600" maxFontSize={24}>{formatBudgetAggregate(budgetSummary)}</FitText>
                        </div>
                        <DollarSign className="h-8 w-8 text-blue-200 flex-shrink-0 ml-2" />
                      </div>
                      <p className="text-xs text-gray-500 mt-2">By recorded currency; explicit scales only, no FX</p>
                    </CardContent>
                  </Card>
                  <Card className="transition-shadow" data-testid="metric-spend">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-gray-500">Recorded Spend</p>
                          <FitText className="font-bold text-green-600" maxFontSize={24}>{formatBudgetAggregate(budgetSummary, 'spent')}</FitText>
                        </div>
                        <TrendingUp className="h-8 w-8 text-green-200 flex-shrink-0 ml-2" />
                      </div>
                      <p className="text-xs text-gray-500 mt-2">{utilizationRate == null ? "Utilization unavailable across incomplete or mixed-currency records" : `${Math.round(utilizationRate)}% utilized`}</p>
                    </CardContent>
                  </Card>
                  <Card className="relative transition-shadow" data-testid="metric-forecast">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-gray-500">Forecast</p>
                          <FitText className="font-bold text-gray-600" maxFontSize={24}>{scenario ? formatCompactCurrency(scenario.firstYearGrossBenefit, scenario.currency) : "Awaiting entry"}</FitText>
                        </div>
                        <BarChart3 className="h-8 w-8 text-amber-200 flex-shrink-0 ml-2" />
                      </div>
                      <p className="text-xs mt-2 text-gray-500">
                        {scenario ? `Year 1 at ${Math.round((scenario.firstYearGrossBenefit / (scenario.annualGrossBenefit || 1)) * 100)}% ramp` : "Set planning assumptions to calculate a forecast."}
                      </p>
                    </CardContent>
                  </Card>
                  <Card className="transition-shadow" data-testid="metric-savings">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-gray-500">5-Year Net Benefit</p>
                          <FitText className="font-bold text-purple-600" maxFontSize={24}>{scenario ? formatCompactCurrency(scenario.netBenefit, scenario.currency) : "Awaiting entry"}</FitText>
                        </div>
                        <PieChart className="h-8 w-8 text-purple-200 flex-shrink-0 ml-2" />
                      </div>
                      <p className="text-xs text-gray-500 mt-2">From the planning benefit and cost assumptions.</p>
                    </CardContent>
                  </Card>
                  <Card className="relative transition-shadow" data-testid="metric-profit">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-gray-500">Group Profit</p>
                          <FitText className="font-bold text-blue-600" maxFontSize={24}>{formatMoney(Number(companyMetrics?.totalProfit) || 0)}</FitText>
                        </div>
                        <Building2 className="h-8 w-8 text-blue-200 flex-shrink-0 ml-2" />
                      </div>
                      <p className="text-xs text-amber-700 mt-2">Unverified aggregate of recorded profit fields — not reported actuals</p>
                    </CardContent>
                  </Card>
                </div>
              </FitTextGroup>

              <AgentCommentary
                agentName="FinOps Agent"
                commentary="Forecast, projected benefits, ROI, and NPV use the saved planning assumptions. Project budgets and recorded spend remain unchanged."
                reasoning="Scenario values are calculated separately; no planning assumption is written into finance actuals or approvals."
                sources={[
                  { label: 'projects', caption: 'Tenant-scoped recorded budget amounts and units' },
                ]}
                compact
              />

              <AIRecommendations agentType="finops" />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <AgentWidgetCard
                  title="Reportable Segments Cost Performance"
                  subtitle="Click any segment to expand the agent's analysis"
                  icon={<DollarSign className="h-4 w-4" />}
                  badges={<Badge variant="outline" className="text-xs">{costCategories.length} segments</Badge>}
                  testId="widget-cost-performance"
                >
                  <div className="space-y-3">
                    {costCategories.map((category, i) => (
                      <CostCategoryCard key={i} category={category} mode={dataMode} />
                    ))}
                  </div>
                </AgentWidgetCard>

                <AgentWidgetCard
                  title="Savings Opportunities"
                  subtitle="Calculated from the saved planning assumptions"
                  icon={<PieChart className="h-4 w-4" />}
                  badges={<Badge variant="outline" className="text-xs">{scenario ? formatCompactCurrency(scenario.annualRunRateNetBenefit, scenario.currency) : "Set assumptions"}</Badge>}
                  testId="widget-savings-opportunities"
                >
                  <div className="space-y-3">
                    {savingsOpportunities.map((opportunity, i) => (
                      <SavingsOpportunityCard key={i} opportunity={opportunity} mode={dataMode} />
                    ))}
                  </div>
                </AgentWidgetCard>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Reportable Segments Financial Performance</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {divisions.map((segment) => {
                      const profit = resolveDivisionProfitPeriods({
                        profit2023: segment.profit2023,
                        profit2024: segment.profit2024,
                        profit2025: segment.profit2025,
                        changePercent: segment.changePercent,
                        useFY2025Actual: segment.profitProvenance?.status === "verified",
                      });
                      return <Link key={segment.id} href={`/segment/${segment.id}`}>
                        <div 
                          className="p-4 rounded-lg border hover:shadow-md transition-all cursor-pointer"
                          style={{ borderLeftColor: segment.color, borderLeftWidth: '4px' }}
                        >
                          <p className="text-sm font-medium text-gray-500">{segment.name}</p>
                          <FitText className="font-bold" style={{ color: segment.color }} maxFontSize={24}>{formatFinancial(profit.currentProfit)}</FitText>
                          <p className={`text-[10px] ${segment.profitProvenance?.status === "verified" ? "text-emerald-700" : "text-amber-700"}`}>
                            {segment.profitProvenance?.status === "verified"
                              ? `FY${profit.currentYear} adjusted operating income · sourced`
                              : "Unverified recorded profit"}
                          </p>
                          {segment.profitProvenance?.status === "verified" && profit.priorProfit != null && (
                            <p className="text-[10px] text-gray-500">
                              FY{profit.priorYear}: {formatFinancial(profit.priorProfit)} · 2025 Annual Report, p. 18
                            </p>
                          )}
                          {hasFinancialData(profit.changePercent) ? (
                            <div className="flex items-center gap-1 mt-1">
                              {(profit.changePercent ?? 0) >= 0 ? (
                                <ArrowUpRight className="h-4 w-4 text-green-500" />
                              ) : (
                                <ArrowDownRight className="h-4 w-4 text-red-500" />
                              )}
                              <span className={`text-sm font-medium ${(profit.changePercent ?? 0) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                {formatPercent(profit.changePercent)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 mt-1 inline-block">—</span>
                          )}
                          <p className="text-xs text-gray-400 mt-1">{segment.ceo}</p>
                        </div>
                      </Link>;
                    })}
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
          )}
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
