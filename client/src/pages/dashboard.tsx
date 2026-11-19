import { getActiveCurrencySymbol } from '../lib/utils';
import { motion, AnimatePresence } from "framer-motion";
import { Activity, Clock, TrendingUp, Filter, Search, User, Target, Link as LinkIcon, FileText, ArrowRight, RefreshCw, Play, Pause, Download, TrendingDown, Brain, BarChart3, Building2, AlertCircle, Briefcase, AlertOctagon, PieChart, FileCode, Zap, Settings, Network, ChevronDown } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link, useLocation, useSearch } from "wouter";
import { useState, useEffect, useMemo } from "react";
import { usePageContext } from "@/contexts/PageContext";
import { useEnrichedProjects } from "@/hooks/useProjects";
import { BupaGroupReportPanel } from "@/components/BupaGroupReportPanel";
import { BUPA_GROUP_ID } from "@shared/bupaGroupReport";
import { useBupaGroupReport } from "@/hooks/useBupaGroupReport";
import { BupaReportedRevenue } from "@/components/BupaReportedRevenue";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { ScenarioChartsGrid } from "@/components/ScenarioCharts";
import { BusinessPerformanceSection } from "@/components/BusinessPerformance";
import { AIExecutiveInsights } from "@/components/AIExecutiveInsights";
import { CompanySustainabilityStrip } from "@/components/CompanySustainabilityStrip";
import { UnifiedMetricsSection } from "@/components/UnifiedMetricsSection";
import { AIAlertTicker } from "@/components/AIAlertTicker";
import { BusinessCaseAssessment } from "@/components/BusinessCaseAssessment";
import { SavedTenantRecords } from "@/components/SavedTenantRecords";
import { KPIAttributionPanel } from "@/components/KPIAttributionPanel";
import { AutonomousRiskAgent } from "@/components/AutonomousRiskAgent";
import { MultiAgentDiscussion } from "@/components/MultiAgentDiscussion";
import { AgentCommandCenterRedesigned } from "@/components/agent-first/AgentCommandCenterRedesigned";
import { AgentSidebar } from "@/components/AgentSidebar";
import { CrossAgentCollaboration } from "@/components/CrossAgentCollaboration";
import { Scenario, scenarios as defaultScenarios, lgAnnualReportData as defaultLgAnnualReportData } from "@/lib/scenarios";
import { useDivisionKpis, useDivisions } from "@/hooks/useCompanyData";
import { useDemoMode, useToggleDemoMode } from "@/hooks/useAppConfig";
import { formatMoney, formatFinancial, formatPercent, hasFinancialData } from "@/lib/formatters";
import { resolveDivisionProfitPeriods } from "@shared/divisionProfitPeriods";
import { getReportedAustraliaProfitSubset } from "@shared/divisionFinancialDisclosure";
import { colors } from "@/lib/designTokens";
import { Leaf, Shield, Sparkles, Building, ChevronRight, Bot } from "lucide-react";
import { DrillDownDrawer } from "@/components/DrillDownDrawer";
import { ExternalInfluencesPanel } from "@/components/ExternalInfluences";
import { SimulationProvider } from "@/components/SimulationProvider";
import { useSimulation } from "@/lib/liveSimulationEngine";
import { Switch } from "@/components/ui/switch";
import { GitBranch, BookOpen, Compass } from "lucide-react";
import { setActionNotificationCallback } from "@/lib/backgroundAgentMonitor";
import { toast } from "sonner";
import { ActionAuditTimeline } from "@/components/ActionAuditTimeline";
import { ProjectLifecycleCommandCenter } from "@/components/ProjectLifecycleCommandCenter";
import { AiopsLinkedActionBanner } from "@/components/AiopsLinkedActionBanner";
import { InfrastructureOptimizationCard, ProactiveAdjustmentsCard } from "@/components/aiops/AiopsCrossPageCards";
import { NotificationsDropdown } from "@/components/NotificationsDropdown";
import { HelpMenu } from "@/components/HelpMenu";
import { CompanyLogo } from "@/components/CompanyLogo";
import { useAIAlerts, useClimateData, useRiskData } from "@/hooks/useCompanyData";
import { AIAgentRecommendation } from "@/components/AIAgentRecommendation";
import { PodcastPlayer } from "@/components/PodcastPlayer";
import { CollapsibleSection } from "@/components/CollapsibleSection";
import { MAActivityPanel } from "@/components/CompanyProfilePanel";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { Globe, Radio } from "lucide-react";
import { MobileMenuButton } from "@/components/AgentSidebar";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { AllianzValueHome } from "@/components/value/AllianzValueHome";
import { AllianzPmoWorkspace } from "@/components/value/AllianzPmoWorkspace";
import { BusinessCaseLifecycle } from "@/components/BusinessCaseLifecycle";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";

import { cssVar } from "@/lib/designTokens";
import { shouldRedirectLegacyPmo } from "@/lib/legacyRoutes";
import { useAuth } from "@/hooks/use-auth";

function cs() { return getActiveCurrencySymbol(); }


const NEE = {
  blue: cssVar.brandPrimary,
  teal: cssVar.brandSecondary,
  red: cssVar.brandAccent,
  yellow: cssVar.brandYellow,
  grey500: cssVar.neutralGrey500,
  grey700: cssVar.neutralGrey700,
};


function LiveIndicatorButton({ isLive, onToggle }: { isLive: boolean; onToggle: () => void }) {
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={onToggle}
      className={cn(
        "gap-2 transition-all",
        isLive ? "border-[var(--color-brand-secondary)] text-[var(--color-brand-secondary)] bg-[var(--color-brand-secondary)]/10" : "border-gray-300"
      )}
      data-testid="button-live-toggle"
      aria-label={isLive ? "Pause live simulation" : "Start live simulation"}
    >
      {isLive ? (
        <>
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
          </span>
          LIVE
          <Pause size={14} />
        </>
      ) : (
        <>
          <span className="h-2 w-2 rounded-full bg-gray-400"></span>
          PAUSED
          <Play size={14} />
        </>
      )}
    </Button>
  );
}


function NavBar() {
  const { logout, isLoggingOut } = useAuth();
  const [searchText, setSearchText] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [, setLocation] = useLocation();
  const { data: projects = [] } = useEnrichedProjects();
  const searchResults = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    if (!query) return [];
    return projects
      .filter(project => `${project.name} ${project.bu} ${project.description}`.toLowerCase().includes(query))
      .slice(0, 8);
  }, [projects, searchText]);

  return (
    <header data-testid="value-office-header" className="h-16 border-b border-border bg-white flex items-center px-4 md:px-8 justify-between sticky top-0 z-50">
      <div className="flex items-center gap-4 md:gap-8">
        <MobileMenuButton />
        <Link href="/" aria-label="Go to home page">
          <CompanyLogo size="md" className="cursor-pointer" data-testid="link-home" />
        </Link>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative w-64 hidden md:block">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search projects..."
            className="pl-9 h-9 bg-background border-border rounded-[4px]" 
            data-testid="input-search"
            aria-label="Search projects"
            value={searchText}
            onChange={(event) => {
              setSearchText(event.target.value);
              setSearchOpen(true);
            }}
            onFocus={() => setSearchOpen(true)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setSearchOpen(false);
              if (event.key === "Enter" && searchResults[0]) {
                setSearchOpen(false);
                setSearchText("");
                setLocation(`/project/${encodeURIComponent(searchResults[0].id)}`);
              }
            }}
          />
          {searchOpen && searchText.trim() && (
            <div className="absolute right-0 top-11 z-[70] max-h-80 w-80 overflow-y-auto rounded-md border border-gray-200 bg-white p-1 shadow-lg" role="listbox" aria-label="Project search results">
              {searchResults.length ? searchResults.map(project => (
                <Link
                  key={project.id}
                  href={`/project/${encodeURIComponent(project.id)}`}
                  onClick={() => { setSearchOpen(false); setSearchText(""); }}
                  className="block rounded px-3 py-2 text-sm hover:bg-gray-50"
                  role="option"
                >
                  <span className="block font-medium text-gray-900">{project.name}</span>
                  <span className="block truncate text-xs text-gray-500">{project.bu}</span>
                </Link>
              )) : (
                <p className="px-3 py-3 text-xs text-gray-500" role="status">No projects match “{searchText}”.</p>
              )}
            </div>
          )}
        </div>
        <NotificationsDropdown />
        <HelpMenu />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" className="rounded-full" data-testid="button-user" aria-label="User profile menu">
              <User className="h-5 w-5 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem data-testid="menu-item-settings" asChild>
              <Link href="/settings">
                <Settings className="h-4 w-4 mr-2" />
                Dashboard settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              data-testid="menu-item-logout"
              className="text-red-600"
              disabled={isLoggingOut}
              onSelect={(event) => {
                event.preventDefault();
                logout();
              }}
            >
              {isLoggingOut ? "Signing out…" : "Sign out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

function DashboardContent() {
  const [location, navigate] = useLocation();
  const search = useSearch();
  const { setPageContext } = usePageContext();
  const { isDefault, companyName, id: configId } = useCompanyConfig();
  const companyConfigResolved = useCompanyConfigResolved();
  const isAllianz = configId === ALLIANZ_VRO_CONFIG_ID;
  const isBupa = /^bupa\b/i.test(companyName);
  const showBupaSegments = isBupa && new URLSearchParams(search).get("tab") === "segments";
  const scenarios = isDefault ? defaultScenarios : [];
  const lgAnnualReportData = isDefault ? defaultLgAnnualReportData : null;
  const [selectedScenario] = useState<Scenario | null>(isDefault ? defaultScenarios[0] : null);
  const [activeTab, setActiveTab] = useState("overview");
  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [drillDownEntity, setDrillDownEntity] = useState<{type: string; id: string} | null>(null);
  const [riskReportAlert, setRiskReportAlert] = useState<typeof aiAlerts[number] | null>(null);
  
  const { state, toggleLive, forceUpdate } = useSimulation();
  
  // Fetch divisions from API (DB-backed)
  const { data: divisions = [], isLoading: divisionsLoading } = useDivisions();
  const apacPropertyCasualty = divisions.find((division) => division.name === "Asia Pacific (Property-Casualty)");
  const { data: apacDivisionKpis = [] } = useDivisionKpis(apacPropertyCasualty?.id ?? "");
  const australiaProfitSubset = getReportedAustraliaProfitSubset(apacDivisionKpis);
  const { data: aiAlerts = [] } = useAIAlerts();
  const { data: dashboardEnrichedProjects = [] } = useEnrichedProjects();
  const { data: bupaReport } = useBupaGroupReport();
  const reportedSegment = (id:string) => bupaReport?.segments.find(s=>`${BUPA_GROUP_ID}-${s.key}`===id);
  const { data: climateData } = useClimateData();
  const { data: riskData } = useRiskData();

  const emissionsReduction = climateData?.headline?.operationalFootprintReduction?.value
    ?? climateData?.operational?.scope1And2Reduction?.value
    ?? null;
  const emissionsLabel = emissionsReduction !== null
    ? `${emissionsReduction > 0 ? '-' : ''}${Math.abs(emissionsReduction)}%`
    : '—';
  const reportedSustainabilityMetrics = climateData?.reportedSustainability?.metrics
    ? (["giving", "ocean", "responsible-assets"] as const)
        .map(id => climateData.reportedSustainability.metrics.find((metric: any) => metric.id === id))
        .filter(Boolean)
    : [];

  // Update page context for Ask PM
  useEffect(() => {
    setPageContext({
      pageType: 'dashboard',
      entityId: 'integrated-management',
      entityName: 'Command Center',
      breadcrumb: ['Dashboard']
    });
  }, [setPageContext]);

  // Read tab from URL query parameter on mount
  useEffect(() => {
    const searchParams = new URLSearchParams(search);
    const tabParam = searchParams.get('tab');
    if (tabParam) {
      // Aliases so deep links from older docs/menus still resolve.
      const TAB_ALIASES: Record<string, string> = {
        kpis: 'kpi-tracking',
        kpi: 'kpi-tracking',
        portfolio: 'portfolios',
        'business-case': 'business-cases',
      };
      setActiveTab(TAB_ALIASES[tabParam] ?? tabParam);
      // Keep nested views (such as KPI project mapping) available while their
      // components mount, and preserve shareable dashboard links.
    } else setActiveTab(isAllianz && window.location.pathname === "/dashboard/pmo" ? "pmo" : "overview");
  }, [search]);

  // Legacy /dashboard/pmo URLs redirect to the project list (Ingestion).
  // Exception (Task #30): when AIOps deep-links a PMO recommendation via
  // `?action=<id>`, stay on the PMO dashboard so the linked-action banner +
  // highlight hook can scroll/pulse the matching row. Predicate lives in
  // `@/lib/legacyRoutes` so it can be regression-tested in isolation.
  useEffect(() => {
    if (!companyConfigResolved) return;
    const search = typeof window !== 'undefined' ? window.location.search : '';
    if (shouldRedirectLegacyPmo(location, search, isAllianz)) {
      navigate('/ingestion', { replace: true });
    }
  }, [location, search, companyConfigResolved, isAllianz]);
  
  // Surface genuine critical actions without starting random background activity.
  useEffect(() => {
    setActionNotificationCallback((agentName, action, target, severity) => {
      if (severity === 'critical') {
        toast.error(`${agentName} ${action} ${target}`, {
          description: "Critical agent action - immediate attention required",
          duration: 8000,
        });
      }
    });
    return () => {
      setActionNotificationCallback(() => {});
    };
  }, []);
  
  const handleDrillDown = (type: string, id: string) => {
    if (type === 'division' || type === 'segment') {
      navigate(`/segment/${encodeURIComponent(id)}?fromTab=${encodeURIComponent(activeTab)}${isBupa ? `&tenant=${encodeURIComponent(configId)}` : ""}`);
      return;
    }
    if (type === 'sustainability' && id === 'sustainability-overview') {
      navigate('/sustainability');
      return;
    }
    if (type === 'risk' && id === 'risk-overview') {
      navigate('/dashboard/governance');
      return;
    }
    setDrillDownEntity({ type, id });
    setDrillDownOpen(true);
  };




  
  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <NavBar />
      <RouteBreadcrumb activeTab={activeTab} />

      <div className="flex">
        <AgentSidebar activeTab={activeTab} onTabChange={setActiveTab} />
        
        <main className="flex-1 px-4 md:px-8 py-8 min-w-0">
        <AiopsLinkedActionBanner />
        {/* PMO destination rows for AIOps deep-links (Task #34).
            Both cards render `data-action-ids` from `triggeredAgentActions`,
            which the AIOps simulator emits in matched FinOps/PMO/Planning
            triplets — so a `pmo-cost-savings-<svc>` or `pmo-blocker-<svc>`
            link lands on the same callout row that the originating
            FinOps/Planning agent surfaced. */}
        {location === '/dashboard/pmo' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6" data-testid="section-pmo-aiops-handoff-targets">
            <InfrastructureOptimizationCard />
            <ProactiveAdjustmentsCard />
          </div>
        )}
        {/* Title section - Only show on Overview tab */}
        {activeTab === "overview" && !isAllianz && (
          <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <h1 className="text-2xl font-semibold text-foreground tracking-tight" data-testid="text-dashboard-title">
                Portfolio Command Center
              </h1>
            </motion.div>
          </div>
        )}



        {/* Tab Content - Navigation handled by sidebar */}
        <Tabs value={activeTab} onValueChange={(tab) => {
          setActiveTab(tab);
          const url = new URL(window.location.href);
          url.searchParams.set("tab", tab);
          if (tab !== "kpi-tracking") url.searchParams.delete("kpiView");
          window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
        }} className={activeTab === "overview" && isAllianz ? "mt-0" : "mt-8"}>
          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-6">
            {!companyConfigResolved ? (
              <section
                aria-busy="true"
                aria-label="Loading company workspace"
                className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground"
                data-testid="company-workspace-loading"
                role="status"
              >
                Loading company workspace…
              </section>
            ) : isAllianz ? <AllianzValueHome /> : <>
            <CollapsibleSection
              storageKey="overview-executive-insights"
              defaultExpanded={true}
              icon={<Brain className="h-4 w-4 text-blue-600" />}
              title="AI Executive Intelligence"
              summary="Portfolio health & recommendations"
              data-testid="collapsible-executive-insights"
            >
              <AIExecutiveInsights />
            </CollapsibleSection>

            <UnifiedMetricsSection onDrillDown={handleDrillDown} />

            <CollapsibleSection
              storageKey="overview-podcast"
              defaultExpanded={false}
              icon={<Radio className="h-4 w-4 text-purple-600" />}
              title="Intelligence Podcast"
              summary="AI-generated audio briefing"
              data-testid="collapsible-podcast"
            >
              <PodcastPlayer />
            </CollapsibleSection>

            <CollapsibleSection
              storageKey="overview-ai-alerts"
              defaultExpanded={true}
              icon={<Brain className="h-4 w-4 text-purple-600" />}
              title="Portfolio Insights"
              badge={<Badge variant="outline" className="text-xs">{aiAlerts.filter(a => a.severity === 'critical' || a.severity === 'warning').length} Active</Badge>}
              summary={`Most significant findings across the portfolio`}
              data-testid="collapsible-ai-alerts"
            >
              <div className="space-y-3" data-testid="critical-alerts-section">
                <p className="text-sm text-muted-foreground">
                  Cross-portfolio analysis — AI agents surface the most impactful insights from projects, risks, KPIs, and strategic objectives across all divisions.
                </p>
                <div className="space-y-3">
                  {aiAlerts.slice(0, 5).map(alert => (
                    <AIAgentRecommendation
                      key={alert.id}
                      alert={alert}
                      accentColor={cssVar.brandPrimary}
                      onAction={(alertId, action) => {
                        const alertData = aiAlerts.find(a => a.id === alertId);
                        if (action === 'Open Risk Center') {
                          const category = alertData?.title?.toLowerCase().includes('credit') ? 'credit'
                            : alertData?.title?.toLowerCase().includes('liquidity') ? 'liquidity'
                            : alertData?.title?.toLowerCase().includes('market') ? 'market'
                            : alertData?.title?.toLowerCase().includes('insurance') ? 'insurance'
                            : '';
                          navigate(`/dashboard/governance${category ? `?highlight=${category}` : ''}`);
                        } else if (action === 'Generate Risk Report') {
                          if (alertData) setRiskReportAlert(alertData);
                        } else if (action === 'View At-Risk Projects' || action === 'View Projects' || action === 'View Project') {
                          // Try to navigate directly to the specific project named in the alert.
                          // Server description format: "...are at risk or delayed: <Name1>, <Name2> and N more."
                          const desc = alertData?.description || '';
                          const afterColon = desc.split(/:\s*/).slice(1).join(': ');
                          const cleaned = afterColon
                            .replace(/\s+and\s+\d+\s+more\.?\s*$/i, '')
                            .replace(/\.\s*$/, '');
                          const namesFromDesc = cleaned
                            ? cleaned.split(/,\s*/).map(s => s.trim()).filter(Boolean)
                            : [];
                          const matched = namesFromDesc
                            .map(n => dashboardEnrichedProjects.find(p => p.name.toLowerCase() === n.toLowerCase()))
                            .filter((p): p is NonNullable<typeof p> => !!p);
                          if (matched.length === 1) {
                            navigate(`/project/${matched[0].id}`);
                          } else {
                            // Preserve division context — open the segment page
                            // directly on its Projects tab so the user lands in
                            // the in-context project list instead of being bounced.
                            const divisionId = (alertData as any)?.divisionId;
                            if (divisionId) {
                              navigate(`/segment/${encodeURIComponent(divisionId)}?tab=projects&fromTab=portfolios`);
                            } else {
                              navigate('/ingestion');
                            }
                          }
                        } else if (action === 'View OKR Status') {
                          navigate('/dashboard/okr');
                        } else if (action === 'View Resource Map') {
                          navigate('/dashboard/planning');
                        } else if (action === 'Schedule Review' || action === 'Schedule Triage') {
                          if (alertData) setRiskReportAlert(alertData);
                        } else if (action === 'Details') {
                          if (alertData) setRiskReportAlert(alertData);
                        } else if (action === 'WSJF Prioritization') {
                          navigate('/dashboard/planning');
                        } else {
                          if (alertData) {
                            setRiskReportAlert(alertData);
                          } else {
                            setDrillDownEntity({ type: 'alert-action', id: `${alertId}-${action}` });
                            setDrillDownOpen(true);
                          }
                        }
                      }}
                    />
                  ))}
                </div>
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              storageKey="overview-external-influences"
              defaultExpanded={false}
              icon={<Globe className="h-4 w-4 text-purple-600" />}
              title="External Forces"
              summary="Regulatory & market influences"
              data-testid="collapsible-external-influences"
            >
              <ExternalInfluencesPanel compact />
            </CollapsibleSection>

            <div className="flex items-center justify-between pt-2 border-t border-gray-100">
              <Sheet>
                <SheetTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-blue-600 transition-colors cursor-pointer"
                    data-testid="button-view-sources"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span className="underline underline-offset-2">View Sources & Citations</span>
                  </button>
                </SheetTrigger>
                <SheetContent side="right" className="w-[440px] sm:max-w-[440px] overflow-y-auto">
                  <SheetHeader>
                    <SheetTitle className="flex items-center gap-2">
                      <FileText className="h-5 w-5 text-gray-600" />
                      Data Sources & Citations
                    </SheetTitle>
                  </SheetHeader>
                  <div className="mt-6 space-y-4 text-xs text-muted-foreground">
                    <div>
                      <p className="font-semibold text-gray-700 text-sm mb-2">Data Sources</p>
                      <div className="space-y-1">
                        <p>† All financial and operational data sourced from {companyName} corporate disclosures and annual reports</p>
                        <p>† Division-level performance metrics from business segment reporting</p>
                        <p>† Project portfolio data tracked through enterprise transformation programs</p>
                      </div>
                    </div>
                    <div>
                      <p className="font-semibold text-gray-700 text-sm mb-2">Actuals — Progress Tracking</p>
                      <p>† Financial report actuals — {companyName} Consolidated Financial Reports</p>
                    </div>
                    <div className="pt-3 border-t border-gray-100 text-[11px] text-gray-400">
                      <p>Last updated: {new Date().toLocaleString()}</p>
                      <p>{state.isLive ? "Data refreshes every 4 seconds (LIVE)" : "Live updates paused"}</p>
                    </div>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
            
            </>}
          </TabsContent>

          {isAllianz && <TabsContent value="pmo"><AllianzPmoWorkspace onDrillDown={handleDrillDown} /></TabsContent>}
          {isAllianz && <TabsContent value="opportunities"><div className="allianz-value-workspace"><header className="av-heading"><div><p className="av-eyebrow">Allianz Group · Opportunity intake</p><h1>Opportunities</h1><p>Capture the investment, sponsor, segment and measures; use the saved assessment and human review before progressing.</p></div><Link className="av-button" href="/dashboard?tab=business-cases&view=value-pipeline">Continue to Business Cases</Link></header><BusinessCaseLifecycle view="opportunities" /></div></TabsContent>}

          {/* Portfolios Tab - BU Programs */}
          <TabsContent value={showBupaSegments ? "segments" : "portfolios"} className="space-y-6">
            <BupaGroupReportPanel section="segments" />
            {isBupa && configId!==BUPA_GROUP_ID && <Link className="inline-flex rounded border bg-white px-4 py-2 text-sm font-medium text-sky-800 hover:bg-sky-50" href={`/dashboard?tab=segments&tenant=${BUPA_GROUP_ID}`}>View Bupa Group annual-report revenue</Link>}
            {!showBupaSegments && <><SavedTenantRecords module="projects" />
            {/* AI Executive Intelligence - Portfolio-level insights */}
            <AIExecutiveInsights />
            </>}

            {/* Reportable Segments & Corporate Functions Overview */}
            <div className="space-y-4">
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-purple-600" />
                  {companyName?.toLowerCase().includes("burns") ? "Global Practices & Service Lines" : "Business Divisions & Segments"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {companyName?.toLowerCase().includes("burns")
                    ? "Click any global practice or service line to view detailed projects and metrics"
                    : "Click any division or segment to view detailed projects and metrics"}
                </p>
              </div>
              {divisionsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
                </div>
              ) : (() => {
                const topLevel = divisions.filter((d: any) => !d.parentId && (d.level === 'segment' || d.level === 'support' || (configId === BUPA_GROUP_ID && d.level === "group")));
                const linkedProjectCount = (id: string) => {
                  const ids = new Set([id]);
                  let size = 0;
                  while (size !== ids.size) {
                    size = ids.size;
                    for (const d of divisions as Array<{ id: string; parentId?: string | null }>) if (d.parentId && ids.has(d.parentId)) ids.add(d.id);
                  }
                  return dashboardEnrichedProjects.filter(p => p.divisionId && ids.has(p.divisionId)).length;
                };
                const childDivisions = divisions.filter((d: any) => d.parentId && d.level === 'division');
                const hasHierarchy = topLevel.length > 0 && childDivisions.length > 0;

                if (!hasHierarchy) {
                  return (
                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
                      {divisions.map((segment) => (
                        <div 
                          key={segment.id}
                          className="p-3 rounded-lg border bg-white hover:shadow-md transition-all cursor-pointer group flex flex-col"
                          style={{ borderLeftColor: segment.color || '#666', borderLeftWidth: '4px' }}
                          data-testid={`card-segment-${segment.id}`}
                          onClick={() => handleDrillDown("segment", segment.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown("segment", segment.id); } }}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <p className="text-xs text-gray-500 min-w-0 break-words">{segment.name}</p>
                            <ChevronRight className="h-4 w-4 text-gray-400 group-hover:text-gray-600 transition-colors flex-shrink-0 mt-0.5" />
                          </div>
                          <div className="mt-auto pt-2">
                            <BupaReportedRevenue segment={reportedSegment(segment.id)} compact/>
                            {isBupa && <p className="text-sm font-medium" data-testid={`segment-project-count-${segment.id}`}>
                              {linkedProjectCount(segment.id)} linked projects
                            </p>}
                            {(() => {
                              const profit = resolveDivisionProfitPeriods({
                                profit2023: segment.profit2023,
                                profit2024: segment.profit2024,
                                profit2025: segment.profit2025,
                                changePercent: segment.changePercent,
                                useFY2025Actual: segment.profitProvenance?.status === "verified",
                              });
                              return hasFinancialData(profit.currentProfit) ? (
                              <>
                                <p className="text-lg font-bold leading-tight" style={{ color: segment.color || '#333' }}>{formatFinancial(profit.currentProfit)}</p>
                                <p className={`text-[10px] ${segment.profitProvenance?.status === "verified" ? "text-emerald-700" : "text-amber-700"}`}>
                                  {segment.profitProvenance?.status === "verified"
                                    ? `FY${profit.currentYear} ${configId === BUPA_GROUP_ID ? "underlying profit" : "adjusted operating income"} · sourced`
                                    : isBupa ? "Annual net operating benefit" : "Unverified recorded profit"}
                                </p>
                                {segment.profitProvenance?.status === "verified" && profit.priorProfit != null && (
                                  <p className="text-[10px] text-gray-500">
                                    FY{profit.priorYear}: {formatFinancial(profit.priorProfit)} · 2025 Annual Report, p. {configId === BUPA_GROUP_ID ? "14" : "18"}
                                  </p>
                                )}
                                {hasFinancialData(profit.changePercent) ? (
                                  <Badge variant={(profit.changePercent ?? 0) >= 0 ? "default" : "destructive"} className="text-xs mt-1">
                                    {formatPercent(profit.changePercent)}
                                  </Badge>
                                ) : null}
                              </>
                              ) : segment.name === "Asia Pacific (Property-Casualty)" ? (
                                <>
                                  <p className="text-sm font-medium" style={{ color: segment.color || '#333' }}>
                                    APAC-wide adjusted operating income not separately reported
                                  </p>
                                  {australiaProfitSubset ? (
                                    <div className="mt-1 rounded bg-slate-50 px-2 py-1.5">
                                      <p className="text-base font-bold leading-tight" style={{ color: segment.color || '#333' }}>
                                        {formatFinancial(australiaProfitSubset.currentProfit)}
                                      </p>
                                      <p className="text-[10px] text-emerald-700">
                                        FY{australiaProfitSubset.currentYear} operating profit · Australia only
                                      </p>
                                      <p className="text-[10px] text-gray-600">
                                        FY{australiaProfitSubset.priorYear}: {formatFinancial(australiaProfitSubset.priorProfit)} · not an APAC total
                                      </p>
                                      {australiaProfitSubset.sourceUrl ? (
                                        <a
                                          href={australiaProfitSubset.sourceUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-[10px] text-blue-700 underline underline-offset-2"
                                          title={australiaProfitSubset.source}
                                          onClick={(event) => event.stopPropagation()}
                                          onKeyDown={(event) => event.stopPropagation()}
                                        >
                                          FY2025 Financial Supplement · Australia row
                                        </a>
                                      ) : (
                                        <p className="text-[10px] text-gray-500" title={australiaProfitSubset.source}>
                                          FY2025 Financial Supplement · Australia row
                                        </p>
                                      )}
                                    </div>
                                  ) : (
                                    <p className="text-[10px] text-gray-500">No separately scoped Australia figure is available.</p>
                                  )}
                                  <p className="mt-1 text-xs font-medium" style={{ color: segment.color || '#333' }}>View Details</p>
                                </>
                              ) : (
                              <p className="text-sm font-medium" style={{ color: segment.color || '#333' }}>View Details</p>
                              );
                            })()}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                }

                return (
                  <div className="space-y-4">
                    {topLevel.map((div: any) => {
                      const childSegments = childDivisions.filter((s: any) => s.parentId === div.id);
                      const divProfit = resolveDivisionProfitPeriods({
                        profit2023: div.profit2023,
                        profit2024: div.profit2024,
                        profit2025: div.profit2025,
                        changePercent: div.changePercent,
                        useFY2025Actual: div.profitProvenance?.status === "verified",
                      });
                      return (
                        <div key={div.id} className="rounded-lg border bg-white overflow-hidden" data-testid={`division-group-${div.id}`}>
                          {isBupa && <p className="px-4 pt-3 text-sm" data-testid={`segment-project-count-${div.id}`}>{linkedProjectCount(div.id)} linked projects</p>}
                          <div 
                            className="p-4 cursor-pointer hover:bg-gray-50 transition-colors"
                            style={{ borderLeftColor: div.color || '#666', borderLeftWidth: '4px' }}
                            onClick={() => handleDrillDown("segment", div.id)}
                            data-testid={`card-division-${div.id}`}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown("segment", div.id); } }}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <div>
                                  <p className="font-semibold text-sm">{div.name}</p>
                                  {div.ceo && <p className="text-xs text-muted-foreground">{div.ceo}</p>}
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                {hasFinancialData(divProfit.currentProfit) && (
                                  <div className="text-right">
                                  <BupaReportedRevenue segment={reportedSegment(div.id)} compact/>
                                    <p className="text-lg font-bold" style={{ color: div.color || '#333' }}>{formatFinancial(divProfit.currentProfit)}</p>
                                    <p className={`text-[10px] ${div.profitProvenance?.status === "verified" ? "text-emerald-700" : "text-amber-700"}`}>
                                      {div.profitProvenance?.status === "verified"
                                        ? `FY${divProfit.currentYear} ${configId === BUPA_GROUP_ID ? "underlying profit" : "adjusted operating income"} · sourced`
                                        : isBupa ? "Annual net operating benefit" : "Unverified recorded profit"}
                                    </p>
                                    {div.profitProvenance?.status === "verified" && divProfit.priorProfit != null && (
                                      <p className="text-[10px] text-gray-500">
                                        FY{divProfit.priorYear}: {formatFinancial(divProfit.priorProfit)} · 2025 Annual Report, p. {configId === BUPA_GROUP_ID ? "14" : "18"}
                                      </p>
                                    )}
                                    {hasFinancialData(divProfit.changePercent) && (
                                      <Badge variant={(divProfit.changePercent ?? 0) >= 0 ? "default" : "destructive"} className="text-xs">
                                        {formatPercent(divProfit.changePercent)}
                                      </Badge>
                                    )}
                                  </div>
                                )}
                                <ChevronRight className="h-4 w-4 text-gray-400" />
                              </div>
                            </div>
                            {div.description && <p className="text-xs text-muted-foreground mt-1">{div.description}</p>}
                          </div>
                          {childSegments.length > 0 && (
                            <div className="border-t bg-gray-50/50 p-3">
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                                {childSegments.map((seg: any) => {
                                  const segProfit = resolveDivisionProfitPeriods({
                                    profit2023: seg.profit2023,
                                    profit2024: seg.profit2024,
                                    profit2025: seg.profit2025,
                                    changePercent: seg.changePercent,
                                    useFY2025Actual: seg.profitProvenance?.status === "verified",
                                  });
                                  return <div
                                    key={seg.id}
                                    className="p-2 rounded border bg-white hover:shadow-sm transition-all cursor-pointer"
                                    style={{ borderLeftColor: seg.color || div.color || '#666', borderLeftWidth: '3px' }}
                                    data-testid={`card-segment-${seg.id}`}
                                    onClick={() => handleDrillDown("segment", seg.id)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown("segment", seg.id); } }}
                                  >
                                    <p className="text-xs font-medium">{seg.name}</p>
                                    <BupaReportedRevenue segment={reportedSegment(seg.id)} compact/>
                                    {hasFinancialData(segProfit.currentProfit) ? (
                                      <p className="text-sm font-bold mt-0.5" style={{ color: seg.color || div.color || '#333' }}>
                                        {formatFinancial(segProfit.currentProfit)}{" "}
                                        <span className={`text-[10px] font-normal ${seg.profitProvenance?.status === "verified" ? "text-emerald-700" : "text-amber-700"}`}>
                                          {seg.profitProvenance?.status === "verified"
                                            ? `FY${segProfit.currentYear} ${configId === BUPA_GROUP_ID ? "underlying profit" : "adjusted operating income"} · sourced`
                                            : isBupa ? "Annual net operating benefit" : "Unverified recorded profit"}
                                        </span>
                                        {seg.profitProvenance?.status === "verified" && segProfit.priorProfit != null && (
                                          <span className="block text-[10px] font-normal text-gray-500">
                                            FY{segProfit.priorYear}: {formatFinancial(segProfit.priorProfit)} · 2025 Annual Report, p. {configId === BUPA_GROUP_ID ? "14" : "18"}
                                          </span>
                                        )}
                                      </p>
                                    ) : (
                                      <p className="text-xs text-muted-foreground mt-0.5">View</p>
                                    )}
                                  </div>;
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
              {showBupaSegments && <SavedTenantRecords module="segments" />}
              
              {!showBupaSegments && <>{!climateData?.reportedSustainability && <div
                className="p-3 rounded-lg border border-green-200 bg-green-50 hover:shadow-md transition-all cursor-pointer group" 
                data-testid="card-sustainability"
                onClick={() => handleDrillDown("sustainability", "sustainability-overview")}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown("sustainability", "sustainability-overview"); } }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <Leaf className="h-4 w-4 text-green-600" />
                      <p className="text-xs text-green-700 font-medium">Sustainability</p>
                    </div>
                    {reportedSustainabilityMetrics.length > 0 ? (
                      <div className="mt-2 grid gap-2 sm:grid-cols-3" data-testid="reported-sustainability-summary">
                        {reportedSustainabilityMetrics.map((metric: any) => (
                          <div key={metric.id} className="min-w-0 rounded-md border border-green-200 bg-white/70 px-2 py-1.5">
                            <p className="break-words text-sm font-bold leading-tight text-green-700">{metric.displayValue}</p>
                            <p className="mt-0.5 text-[11px] font-medium leading-tight text-green-800">{metric.name}</p>
                            <p className="mt-1 text-[10px] leading-tight text-green-600">{metric.period}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <>
                        <p className="text-lg font-bold text-green-600">{emissionsLabel}</p>
                        <p className="text-[10px] text-amber-700">Unverified recorded climate metric</p>
                        <p className="text-xs text-green-600">emissions</p>
                      </>
                    )}
                  </div>
                  <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-green-400 transition-colors group-hover:text-green-600" />
                </div>
              </div>}
              
              <div 
                className="p-3 rounded-lg border border-slate-200 bg-slate-50 hover:shadow-md transition-all cursor-pointer group" 
                data-testid="card-risk"
                onClick={() => handleDrillDown("risk", "risk-overview")}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown("risk", "risk-overview"); } }}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1">
                      <Shield className="h-4 w-4 text-slate-600" />
                      <p className="text-xs text-slate-700 font-medium">Risk Center</p>
                    </div>
                    <p className="text-lg font-bold text-slate-600">5 Categories</p>
                    <p className="text-xs text-slate-500">3 Lines</p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-slate-600 transition-colors" />
                </div>
              </div>
              </>}
            </div>

            {!showBupaSegments && <>{climateData?.reportedSustainability && (
              <CompanySustainabilityStrip
                companyName={climateData.reportedSustainability.companyName}
                metrics={reportedSustainabilityMetrics}
              />
            )}

            <CollapsibleSection
              storageKey="portfolios-ma-activity"
              defaultExpanded={true}
              icon={<TrendingUp className="h-4 w-4 text-green-600" />}
              title="M&A Activity"
              summary="Recent acquisitions & divestitures"
              data-testid="collapsible-ma-activity"
            >
              <MAActivityPanel />
            </CollapsibleSection>

            {/* Autonomous Risk Mitigation */}
            <AutonomousRiskAgent onNavigateToProject={(id) => navigate(`/project/${id}`)} />

            {/* Multi-Agent Discussion */}
            <MultiAgentDiscussion />

            {/* Cross-Agent Collaboration */}
            <CrossAgentCollaboration />

            {/* Agent Activity & Audit Trail */}
            <ActionAuditTimeline maxItems={12} />
            </>}

          </TabsContent>

          {/* Business Cases Tab */}
          <TabsContent value="business-cases">
            <SavedTenantRecords module="business-cases" />
            <BusinessCaseAssessment />
          </TabsContent>

          {/* KPI Tracking Tab */}
          <TabsContent value="kpi-tracking">
            <SavedTenantRecords module="kpis" />
            <KPIAttributionPanel />
          </TabsContent>

          {/* Project Lifecycle Command Center - VRO Only */}
          <TabsContent value="lifecycle">
            <ProjectLifecycleCommandCenter onDrillDown={handleDrillDown} />
          </TabsContent>

          {/* Business Performance Tab */}
          <TabsContent value="performance">
            {isDefault ? (
              <BusinessPerformanceSection mode="VRO" />
            ) : (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <Building2 className="h-12 w-12 text-muted-foreground/40 mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">Business Performance</h3>
                <p className="text-muted-foreground max-w-md" data-testid="performance-not-available">
                  Financial performance data for {companyName} is not yet available. Apply company-specific data through the White-Label Wizard.
                </p>
              </div>
            )}
          </TabsContent>


          {/* Agent Command Center Tab — agent-first redesign (task #87).
              The redesigned cockpit is now the only Command Center surface;
              the legacy AgentCommandCenter component is no longer mounted
              from the dashboard. */}
          <TabsContent value="agent-command" className="space-y-8">
            <AgentCommandCenterRedesigned onNavigateToProject={(id) => navigate(`/project/${id}`)} />
          </TabsContent>

        </Tabs>
      </main>
      </div>
      
      <footer className="mt-12 py-6 border-t border-border bg-white px-8">
        <div className="container mx-auto">
          <div className="flex justify-between items-center text-sm text-muted-foreground">
            <p>© {new Date().getFullYear()} {companyName}. Internal Use Only.</p>
          </div>
        </div>
      </footer>

      <DrillDownDrawer
        isOpen={drillDownOpen}
        onClose={() => setDrillDownOpen(false)}
        entityType={drillDownEntity?.type || ""}
        entityId={drillDownEntity?.id || ""}
        dataMode="VRO"
        onNavigate={(type, id) => {
          setDrillDownEntity({ type, id });
        }}
      />

      <Sheet open={!!riskReportAlert} onOpenChange={(open) => { if (!open) setRiskReportAlert(null); }}>
        <SheetContent className="sm:max-w-lg overflow-y-auto" data-testid="sheet-risk-report">
          <SheetHeader>
            <SheetTitle data-testid="text-risk-report-title">Risk Report</SheetTitle>
          </SheetHeader>
          {riskReportAlert && (
            <div className="space-y-4 mt-4">
              <div className="flex items-center gap-2">
                <Badge variant={riskReportAlert.severity === 'critical' ? 'destructive' : 'secondary'} data-testid="badge-report-severity">
                  {riskReportAlert.severity}
                </Badge>
                <Badge variant="outline" data-testid="badge-report-type">{riskReportAlert.type}</Badge>
                <span className="text-sm text-muted-foreground ml-auto">Confidence: {riskReportAlert.confidence}%</span>
              </div>

              <div>
                <h3 className="font-semibold text-lg" data-testid="text-report-alert-title">{riskReportAlert.title}</h3>
                <p className="text-sm text-muted-foreground mt-1">{riskReportAlert.description}</p>
              </div>

              <div className="p-3 bg-purple-50 rounded-lg border border-purple-100">
                <p className="text-xs font-semibold text-purple-700 uppercase tracking-wide mb-1">Prediction</p>
                <p className="text-sm text-gray-800" data-testid="text-report-prediction">{riskReportAlert.prediction}</p>
              </div>

              <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
                <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide mb-1">Recommendation</p>
                <p className="text-sm text-gray-800" data-testid="text-report-recommendation">{riskReportAlert.recommendation}</p>
              </div>

              <div className="p-3 bg-gray-50 rounded-lg border">
                <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Key Metrics</p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-muted-foreground">Metric:</span>
                    <span className="ml-1 font-medium" data-testid="text-report-metric">{riskReportAlert.metric}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Value:</span>
                    <span className="ml-1 font-medium" data-testid="text-report-value">{riskReportAlert.value}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Division:</span>
                    <span className="ml-1 font-medium" data-testid="text-report-division">{riskReportAlert.division}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Target:</span>
                    <span className="ml-1 font-medium" data-testid="text-report-target">{riskReportAlert.targetPersona}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Source:</span>
                    <span className="ml-1 font-medium" data-testid="text-report-source">{riskReportAlert.source}</span>
                  </div>
                </div>
              </div>

              {riskData?.categories && (() => {
                const severityCounts = { high: 0, medium: 0, low: 0 };
                const relatedCategories: { name: string; severity: string; subRisks: { name: string; severity: string; trend: string }[] }[] = [];
                const alertTitle = riskReportAlert.title.toLowerCase();
                for (const cat of riskData.categories) {
                  const matchesCategory = alertTitle.includes(cat.id) || alertTitle.includes(cat.name.toLowerCase().replace(' risk', ''));
                  for (const sr of cat.subRisks || []) {
                    if (sr.severity === 'high') severityCounts.high++;
                    else if (sr.severity === 'medium') severityCounts.medium++;
                    else severityCounts.low++;
                  }
                  if (matchesCategory) {
                    relatedCategories.push({ name: cat.name, severity: cat.subRisks?.some((r: { name: string; severity: string; trend: string }) => r.severity === 'high') ? 'high' : 'medium', subRisks: cat.subRisks || [] });
                  }
                }
                return (
                  <>
                    <div className="p-3 bg-amber-50 rounded-lg border border-amber-100" data-testid="section-severity-breakdown">
                      <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide mb-2">Enterprise Severity Breakdown</p>
                      <div className="flex gap-3">
                        <div className="flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-full bg-red-500" />
                          <span className="text-sm font-medium">{severityCounts.high} High</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-full bg-amber-500" />
                          <span className="text-sm font-medium">{severityCounts.medium} Medium</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-full bg-green-500" />
                          <span className="text-sm font-medium">{severityCounts.low} Low</span>
                        </div>
                      </div>
                    </div>

                    {relatedCategories.length > 0 && (
                      <div className="p-3 bg-red-50 rounded-lg border border-red-100" data-testid="section-related-risks">
                        <p className="text-xs font-semibold text-red-700 uppercase tracking-wide mb-2">Related Enterprise Risks</p>
                        <div className="space-y-2">
                          {relatedCategories.map((cat, ci) => (
                            <div key={ci}>
                              <p className="text-sm font-medium">{cat.name}</p>
                              <div className="ml-3 mt-1 space-y-1">
                                {cat.subRisks.slice(0, 4).map((sr, si) => (
                                  <div key={si} className="flex items-center gap-2 text-xs">
                                    <Badge variant={sr.severity === 'high' ? 'destructive' : 'secondary'} className="text-[10px] px-1.5 py-0">
                                      {sr.severity}
                                    </Badge>
                                    <span className="text-gray-700">{sr.name}</span>
                                    <span className={`text-[10px] ${sr.trend === 'worsening' ? 'text-red-500' : sr.trend === 'improving' ? 'text-green-500' : 'text-gray-400'}`}>
                                      {sr.trend}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {relatedCategories.length === 0 && riskData.emergingRisks?.keyEmergingRisks?.length > 0 && (
                      <div className="p-3 bg-red-50 rounded-lg border border-red-100" data-testid="section-emerging-risks">
                        <p className="text-xs font-semibold text-red-700 uppercase tracking-wide mb-2">Key Emerging Risks</p>
                        <div className="space-y-1">
                          {riskData.emergingRisks.keyEmergingRisks.slice(0, 3).map((er: { name: string; impact: string; probability: string; horizon: string }, i: number) => (
                            <div key={i} className="flex items-center gap-2 text-xs">
                              <Badge variant={er.impact === 'high' ? 'destructive' : 'secondary'} className="text-[10px] px-1.5 py-0">
                                {er.impact}
                              </Badge>
                              <span className="text-gray-700">{er.name}</span>
                              <span className="text-gray-400">{er.horizon}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}

              <div className="flex gap-2 pt-2">
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => {
                    const category = riskReportAlert.title?.toLowerCase().includes('credit') ? 'credit'
                      : riskReportAlert.title?.toLowerCase().includes('liquidity') ? 'liquidity'
                      : riskReportAlert.title?.toLowerCase().includes('market') ? 'market'
                      : riskReportAlert.title?.toLowerCase().includes('insurance') ? 'insurance'
                      : '';
                    setRiskReportAlert(null);
                    navigate(`/dashboard/governance${category ? `?highlight=${category}` : ''}`);
                  }}
                  data-testid="button-report-open-risk-center"
                >
                  Open Risk Center
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setRiskReportAlert(null)}
                  data-testid="button-report-close"
                >
                  Close
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default function Dashboard() {
  return (
    <SimulationProvider>
      <DashboardContent />
    </SimulationProvider>
  );
}
