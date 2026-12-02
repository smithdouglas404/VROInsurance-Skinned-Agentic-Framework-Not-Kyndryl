import { useState, Component, type ErrorInfo, type ReactNode } from "react";
import { FloatingPanelProvider } from "@/contexts/FloatingPanelContext";
import { ValueOfficeTheme } from "@/components/value/ValueOfficeTheme";
import ValueOfficeWorkspace from "@/pages/ValueOfficeWorkspace";
import { Switch, Route, Redirect, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SimulationProvider } from "@/components/SimulationProvider";
import { SimulationProvider as EventSimulationProvider } from "@/contexts/SimulationContext";
import { PageContextProvider } from "@/contexts/PageContext";
import { LiveEventDrawer } from "@/components/LiveEventDrawer";
import { FloatingAlertBanner } from "@/components/FloatingAlertBanner";
import { QuotaPausedBanner } from "@/components/QuotaPausedBanner";
import { CrossAgentActivityFeed } from "@/components/CrossAgentActivityFeed";
import { AlertBubble } from "@/components/AlertBubble";
import { AskPMChat } from "@/components/AskPMChat";
import { RealTimeNotifications } from "@/components/RealTimeNotifications";
import { SideNotificationPanel } from "@/components/SideNotificationPanel";
import { WebSocketProvider } from "@/contexts/WebSocketContext";
import { useLiveMetrics, useCrossAgentFeed } from "@/hooks/useAgentData";
import { CurrencyProvider } from "@/lib/currency-context";
import { CompanyConfigProvider, useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { SidebarProvider } from "@/hooks/useSidebar";
import { motion, AnimatePresence, useReducedMotion, MotionConfig } from "framer-motion";
import { Activity, ChevronDown, ChevronUp, X } from "lucide-react";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import Dashboard from "@/pages/dashboard";
import { isUnifiedWorkbenchV2Screen, nonAllianzValueOfficeRedirect, rootEntryPath } from "@/lib/dashboardLanding";
import UnifiedWorkbenchV2Page from "@/pages/UnifiedWorkbenchV2Page";
import ValueProposition from "@/pages/value-proposition";
import SegmentPage from "@/pages/SegmentPage";
import SustainabilityPage from "@/pages/SustainabilityPage";
import RiskCenter from "@/pages/RiskCenter";
import VROFramework from "@/pages/vro-framework";
import VROAgentDashboard from "@/pages/dashboard-vro";
import VROPolicyAmendment from "@/pages/vro-policy-amendment";
import TMODashboard from "@/pages/dashboard-tmo";
import FinOpsDashboard from "@/pages/dashboard-finops";
import OKRDashboard from "@/pages/dashboard-okr";
import GovernanceDashboard from "@/pages/dashboard-governance";
import PlanningDashboard from "@/pages/dashboard-planning";
import OCMDashboard from "@/pages/dashboard-ocm";
import RiskDashboard from "@/pages/dashboard-risk";
import ProjectDetailPage from "@/pages/ProjectDetailPage";
import ProjectIngestionPage from "@/pages/ProjectIngestionPage";
import AgentCommandCenterPage from "@/pages/AgentCommandCenterPage";
import OperationalHealthPage from "@/pages/OperationalHealthPage";
import AiopsObservabilityPage from "@/pages/AiopsObservabilityPage";
import MCPConfigPage from "@/pages/MCPConfigPage";
import SettingsPage from "@/pages/SettingsPage";
import WhiteLabelWizardPage from "@/pages/WhiteLabelWizardPage";
import AdminWidgetGalleryPage from "@/pages/AdminWidgetGalleryPage";
import AdminAICostSettingsPage from "@/pages/AdminAICostSettingsPage";
import MondayVroIntegrationPage from "@/pages/MondayVroIntegrationPage";
import VroImportCenterPage from "@/pages/VroImportCenterPage";
import ComposedDashboardPage from "@/pages/ComposedDashboardPage";
import DeliveryExecutivePage from "@/pages/DeliveryExecutivePage";
import MnaWorkspacePage from "@/pages/MnaWorkspacePage";
import ValueOperationsPage from "@/pages/ValueOperationsPage";
import ProductManagementPage from "@/pages/ProductManagementPage";
import { legacyProjectRedirectPath } from "@/lib/projectNavigation";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";

function Router() {
  return (
    <Switch>
      <Route path="/" component={RootLanding} />
      <Route path="/home" component={Home} />
      <Route path="/dashboard" component={DashboardLanding} />
      <Route path="/value-office" component={ValueOfficeLanding} />
      {/* Previous workspace, kept reachable so none of its live workflows are lost while V2 is wired to data. */}
      <Route path="/value-office/classic" component={ValueOfficeWorkspace} />
      <Route path="/mna" component={MnaWorkspacePage} />
      <Route path="/white-label/new" component={WhiteLabelWizardPage} />
      <Route path="/dashboard/pmo" component={Dashboard} />
      <Route path="/dashboard/tmo" component={TMODashboard} />
      <Route path="/dashboard/finops" component={FinOpsDashboard} />
      <Route path="/dashboard/okr" component={OKRDashboard} />
      <Route path="/dashboard/governance" component={GovernanceDashboard} />
      <Route path="/dashboard/planning" component={PlanningDashboard} />
      <Route path="/dashboard/ocm" component={OCMDashboard} />
      <Route path="/dashboard/vro" component={VROAgentDashboard} />
      <Route path="/value-operations" component={() => <ValueOperationsPage />} />
      <Route path="/product-management" component={ProductManagementPage} />
      <Route path="/dashboard/vro/policy-amendment" component={VROPolicyAmendment} />
      <Route path="/dashboard/risk" component={RiskDashboard} />
      <Route path="/value-proposition" component={ValueProposition} />
      <Route path="/segment/:id" component={SegmentPage} />
      <Route path="/division/:id" component={SegmentPage} />
      <Route path="/sustainability" component={SustainabilityPage} />
      {/* Legacy /risk route — redirect to the new agent-first Risk dashboard for back-compat. */}
      <Route path="/risk">{() => { window.location.replace('/dashboard/risk'); return null; }}</Route>
      {/* Back-compat: there is no standalone projects list page; portfolio browsing happens via the dashboard. */}
      <Route path="/projects"><Redirect to="/dashboard?tab=portfolios" /></Route>
      <Route path="/projects/:id">
        {(params) => (
          <Redirect to={legacyProjectRedirectPath(params.id, window.location.search)} />
        )}
      </Route>
      <Route path="/projects/:rest*"><Redirect to="/dashboard?tab=portfolios" /></Route>
      <Route path="/vro-framework" component={VROFramework} />
      <Route path="/project/:id" component={ProjectDetailPage} />
      <Route path="/ingestion" component={ProjectIngestionPage} />
      <Route path="/command-center" component={AgentCommandCenterPage} />
      <Route path="/operational-health" component={OperationalHealthPage} />
      <Route path="/aiops">
        <Redirect to={`/aiops-observability${window.location.search}${window.location.hash}`} />
      </Route>
      <Route path="/aiops-observability" component={AiopsObservabilityPage} />
      <Route path="/delivery-executive" component={DeliveryExecutivePage} />
      <Route path="/mcp-config" component={MCPConfigPage} />
      <Route path="/settings" component={SettingsPage} />
      <Route path="/admin/widget-gallery" component={AdminWidgetGalleryPage} />
      <Route path="/admin/ai-cost-settings" component={AdminAICostSettingsPage} />
      <Route path="/admin"><Redirect to="/admin/import-center" /></Route>
      <Route path="/admin/monday-vro" component={MondayVroIntegrationPage} />
      <Route path="/admin/import-center" component={VroImportCenterPage} />
      <Route path="/dashboard/composed/:layoutId" component={ComposedDashboardPage} />
      <Route path="/white-label" component={WhiteLabelWizardPage} />
      <Route key="company-switcher" path="/white-label/switch" component={WhiteLabelWizardPage} />
      <Route path="/select" component={WhiteLabelWizardPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function DashboardLanding() {
  const company = useCompanyConfig();
  const companyResolved = useCompanyConfigResolved();
  if (!companyResolved) {
    return <div className="min-h-screen bg-slate-50 p-8 text-sm text-slate-600" role="status" aria-busy="true">Loading workspace…</div>;
  }
  if (company.id === ALLIANZ_VRO_CONFIG_ID) return <UnifiedWorkbenchV2Page />;
  return <Dashboard />;
}

function ValueOfficeLanding() {
  const company = useCompanyConfig();
  const companyResolved = useCompanyConfigResolved();
  if (!companyResolved) {
    return <div className="min-h-screen bg-slate-50 p-8 text-sm text-slate-600" role="status" aria-busy="true">Loading workspace…</div>;
  }
  const redirectTo = nonAllianzValueOfficeRedirect(
    company.id,
    window.location.search,
    window.location.hash,
  );
  if (redirectTo) return <Redirect to={redirectTo} />;
  return <UnifiedWorkbenchV2Page />;
}

function RootLanding() {
  const company = useCompanyConfig();
  const companyResolved = useCompanyConfigResolved();
  if (!companyResolved) {
    return <div className="min-h-screen bg-slate-50 p-8 text-sm text-slate-600" role="status" aria-busy="true">Loading workspace…</div>;
  }
  return <Redirect to={rootEntryPath(company.id)} />;
}

function GlobalAIOverlay() {
  const [location] = useLocation();
  const [isExpanded, setIsExpanded] = useState(false);
  const [isVisible, setIsVisible] = useState(() => {
    const saved = localStorage.getItem('ai-overlay-visible');
    // Default to hidden - user must explicitly open it
    return saved === 'true';
  });
  const messages = useCrossAgentFeed();
  const metrics = useLiveMetrics();
  const shouldReduceMotion = useReducedMotion();
  
  // Check if we should show on this route
  const shouldShowOverlay = location && (
    location === '/dashboard' || 
    location.startsWith('/dashboard/') || 
    location.startsWith('/segment/') ||
    location.startsWith('/division/') ||
    location.startsWith('/project/')
  );
  
  // Handle visibility change - also collapse when hiding
  const handleSetVisible = (visible: boolean) => {
    setIsVisible(visible);
    if (!visible) {
      setIsExpanded(false); // Collapse when hiding
    }
    localStorage.setItem('ai-overlay-visible', String(visible));
  };
  
  const activeAlerts = metrics.activeAlerts;
  const messageCount = messages.length;
  
  // Only show on specified pages
  if (!shouldShowOverlay) {
    return null;
  }

  if (!isVisible) {
    return (
      <motion.button
        initial={shouldReduceMotion ? false : { scale: 0 }}
        animate={{ scale: 1 }}
        className="fixed bottom-4 right-4 z-50 bg-blue-600 hover:bg-blue-700 text-white p-3 rounded-full shadow-lg"
        onClick={() => handleSetVisible(true)}
        data-testid="button-show-ai-overlay"
        aria-label="Show AI agent activity overlay"
      >
        <Activity size={20} />
        {activeAlerts > 0 && (
          <AlertBubble 
            count={activeAlerts} 
            severity={activeAlerts > 5 ? 'critical' : 'warning'} 
          />
        )}
      </motion.button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm sm:w-96" data-testid="global-ai-overlay">
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
            className="bg-white rounded-lg shadow-xl border border-gray-200 overflow-hidden max-h-[400px] overflow-y-auto"
          >
            <div className="flex items-center justify-end p-2 border-b border-gray-100 sm:hidden">
              <button
                onClick={(e) => { e.stopPropagation(); setIsExpanded(false); }}
                className="p-1 rounded hover:bg-gray-100 text-gray-500"
                data-testid="button-close-ai-overlay"
                aria-label="Close AI overlay"
              >
                <X size={16} />
              </button>
            </div>
            <CrossAgentActivityFeed compact={false} maxItems={8} />
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-lg shadow-lg p-3 cursor-pointer"
        onClick={() => setIsExpanded(!isExpanded)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsExpanded(!isExpanded); } }}
        data-testid="button-toggle-ai-feed"
        role="button"
        tabIndex={0}
        aria-label={isExpanded ? "Collapse AI agent activity feed" : "Expand AI agent activity feed"}
        aria-expanded={isExpanded}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="relative">
              <Activity size={18} />
              {activeAlerts > 0 && (
                <AlertBubble 
                  count={activeAlerts} 
                  severity={activeAlerts > 5 ? 'critical' : 'warning'}
                  className="-top-2 -right-2"
                />
              )}
            </div>
            <div>
              <span className="text-sm font-medium">AI Agent Activity</span>
              <span className="text-xs opacity-80 ml-2">
                {messageCount} messages
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleSetVisible(false);
              }}
              className="hover:bg-white/20 rounded p-1 transition-colors"
              data-testid="button-hide-ai-overlay"
              aria-label="Hide AI agent activity overlay"
            >
              <X size={14} />
            </button>
          </div>
        </div>
        
        {!isExpanded && messageCount > 0 && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mt-2 pt-2 border-t border-white/20"
          >
            <CrossAgentActivityFeed compact={true} maxItems={3} />
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; error: Error | null }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary] React render crash:', error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 40, fontFamily: 'sans-serif' }}>
          <h1 style={{ color: 'var(--color-brand-accent)' }}>Something went wrong</h1>
          <p style={{ color: 'var(--color-neutral-grey500)', marginTop: 8 }}>{this.state.error?.message}</p>
          <button
            onClick={() => { this.setState({ hasError: false, error: null }); window.location.href = '/'; }}
            style={{ marginTop: 16, padding: '8px 16px', background: 'var(--color-brand-primary)', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}
          >
            Go Home
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/** App-wide floating overlays, suppressed where the V2 Unified Workbench owns the whole viewport. */
function GlobalOverlays() {
  const [location] = useLocation();
  const company = useCompanyConfig();
  if (isUnifiedWorkbenchV2Screen(location, company.id)) return null;
  return <>
    <SideNotificationPanel />
    <LiveEventDrawer />
    <ConditionalAskPMChat />
  </>;
}

function ConditionalAskPMChat() {
  const [location] = useLocation();
  // Exclude certain routes entirely
  if (location === '/' || location === '/home' || location.startsWith('/white-label') || location.startsWith('/select')) {
    return null;
  }
  // This component renders its own isDefault check via useCompanyConfig internally
  return <AskPMChat />;
}

function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <CompanyConfigProvider>
          <ValueOfficeTheme />
          <CurrencyProvider>
            <WebSocketProvider>
              <SimulationProvider>
                <EventSimulationProvider>
                  <PageContextProvider>
                    <SidebarProvider>
                    <TooltipProvider>
                      <FloatingPanelProvider>
                        <GlobalOverlays />
                        <QuotaPausedBanner />
                        <Router />
                      </FloatingPanelProvider>
                    </TooltipProvider>
                    </SidebarProvider>
                  </PageContextProvider>
                </EventSimulationProvider>
              </SimulationProvider>
            </WebSocketProvider>
          </CurrencyProvider>
          </CompanyConfigProvider>
        </QueryClientProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}

export default App;
