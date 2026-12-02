import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { 
  Repeat, Calculator, Target, 
  Shield, Calendar, Users, Sparkles, ChevronRight,
  BarChart3, Building2, Briefcase, PieChart, Upload, Bot, Activity,
  Settings, Network, Zap, PanelLeftClose, PanelLeft, X, Menu, ArrowLeftRight,
  LayoutGrid, Pin, Plus, ChartNoAxesCombined, ChevronDown, MoreHorizontal, BookOpen as BookIcon, CircleHelp
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { useAllAgentsSummary } from '@/hooks/useAgentData';
import { AgentType } from '@/lib/dataHub';
import { useSidebar } from '@/hooks/useSidebar';
import { useCompanyConfig } from '@/lib/company-config-context';
import { tenantFetch } from '@/lib/queryClient';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import type { DashboardLayout } from '@shared/schema';
import { ALLIANZ_VRO_CONFIG_ID } from '@shared/vroAgent';
import { portfolioProjectHealth } from '@shared/vroPortfolio';

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
}

const coreNavItems: NavItem[] = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "portfolios", label: "Portfolios", icon: Building2 },
  { id: "business-cases", label: "Business Cases", icon: Briefcase },
  { id: "mna", label: "M&A", icon: Briefcase },
  { id: "kpi-tracking", label: "KPIs", icon: PieChart },
  { id: "agent-command", label: "Agent Command", icon: Bot },
  { id: "operational-health", label: "Operational Health", icon: Activity },
  { id: "aiops-observability", label: "AIOps & Observability", icon: Zap },
  { id: "ingestion", label: "Project Ingestion", icon: Upload },
  { id: "vro-framework", label: "VRO Framework", icon: Sparkles },
];

// Per-tenant nav hiding: menu ids hidden for specific tenants (matched by
// company slug substring). GuideWell hides the observability pair.
const TENANT_HIDDEN_NAV: Array<{ slugIncludes: string; hiddenIds: string[] }> = [
  { slugIncludes: "guidewell", hiddenIds: ["operational-health", "aiops-observability"] },
];

export function visibleNavItems(companySlug: string, configId?: string): NavItem[] {
  const slug = (companySlug || "").toLowerCase();
  const hidden = new Set(
    TENANT_HIDDEN_NAV.filter((r) => slug.includes(r.slugIncludes)).flatMap((r) => r.hiddenIds),
  );
  const items = coreNavItems.filter((item) => !hidden.has(item.id));
  if (configId === ALLIANZ_VRO_CONFIG_ID) {
    return [
      { id: "value-realization", label: "Value Realization", icon: ChartNoAxesCombined },
      { id: "value-inbox", label: "Action Inbox", icon: Shield },
      { id: "value-projects", label: "Product Management", icon: LayoutGrid },
      { id: "value-pmo", label: "PMO Agent", icon: Activity },
      { id: "value-agents", label: "Value Agents", icon: Bot },
      { id: "portfolios", label: "Segments", icon: Building2 },
      { id: "value-skills", label: "Skills Library", icon: BookIcon },
      ...items.filter(item => !["overview", "business-cases", "portfolios"].includes(item.id)),
      { id: "value-notifications", label: "Notification Center", icon: Activity },
      { id: "vro-agent", label: "VRO Agent workspace", icon: Activity },
    ];
  }
  if (slug.includes("intact")) {
    items.splice(1, 0, { id: "delivery-executive", label: "Delivery Executive", icon: ChartNoAxesCombined });
  }
  // MetLife uses the Bupa layout: segments and every oversight dashboard stay in the main menu.
  if (slug.includes("metlife")) {
    items.splice(2, 0,
      { id: "metlife-segments", label: "Business Segments", icon: Building2 },
      { id: "bupa-okrs", label: "OKRs", icon: Target },
      { id: "bupa-ocm", label: "OCM", icon: Users },
      { id: "bupa-risk", label: "Risk", icon: Shield },
      { id: "bupa-governance", label: "Governance", icon: BookIcon },
    );
  }
  if (slug.includes("bupa")) {
    items.splice(2, 0,
      { id: "bupa-segments", label: "Business Segments", icon: Building2 },
      { id: "bupa-okrs", label: "OKRs", icon: Target },
      { id: "bupa-ocm", label: "OCM", icon: Users },
      { id: "bupa-risk", label: "Risk", icon: Shield },
      { id: "bupa-governance", label: "Governance", icon: BookIcon },
    );
  }
  return items;
}

const primaryNavOrder = ["mna", "kpi-tracking", "vro-framework", "portfolios", "vro-agent"];
const valueRealizationChildren: NavItem[] = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "create-opportunity", label: "Create Opportunity", icon: Plus },
  { id: "create-business-case", label: "Create Business Case", icon: Briefcase },
  { id: "value-map", label: "Explore Portfolio", icon: Network },
];
const valueNavRoutes: Record<string, string> = {
  "bupa-segments": "/dashboard?tab=segments",
  "metlife-segments": "/dashboard?tab=portfolios",
  "bupa-okrs": "/dashboard/okr",
  "bupa-ocm": "/dashboard/ocm",
  "bupa-risk": "/dashboard/risk",
  "bupa-governance": "/dashboard/governance",
  "value-realization": "/dashboard?tab=overview",
  "value-inbox": "/value-operations?tab=inbox",
  "value-map": "/value-office",
  "opportunities": "/dashboard?tab=opportunities",
  "create-opportunity": "/dashboard?tab=opportunities&create=opportunity",
  "create-business-case": "/dashboard?tab=business-cases&view=value-pipeline&create=business-case",
  "value-projects": "/product-management",
  "value-pmo": "/dashboard?tab=pmo",
  "value-agents": "/value-operations?tab=monitoring",
  "value-skills": "/value-operations?tab=skills",
  "value-notifications": "/value-operations?tab=notifications",
  "business-cases": "/dashboard?tab=business-cases",
  "kpi-tracking": "/dashboard?tab=kpi-tracking",
  "portfolios": "/dashboard?tab=portfolios",
  "overview": "/dashboard?tab=overview",
};

export function isValueNavActive(id: string, pathname: string, search = typeof window === "undefined" ? "" : window.location.search) {
  const target = valueNavRoutes[id];
  if (!target) return false;
  const [path, query = ""] = target.split("?");
  if (pathname !== path) return false;
  const current = new URLSearchParams(search);
  return [...new URLSearchParams(query)].every(([key, value]) =>
    (current.get(key) ?? (key === "tab" ? (path === "/dashboard" ? "overview" : "monitoring") : "")) === value);
}

export function splitNavigation(items: NavItem[], companySlug = "") {
  if (/bupa|metlife/.test(companySlug.toLowerCase())) {
    return { primary: items, more: [] as NavItem[] };
  }
  const byId = new Map(items.map((item) => [item.id, item]));
  const order = items.some(item => item.id === "value-inbox")
    ? ["value-realization", "value-inbox", "value-projects", "kpi-tracking", "value-pmo",
      "value-skills", "value-agents", "portfolios"]
    : primaryNavOrder;
  return {
    primary: order.flatMap((id) => {
      const item = byId.get(id);
      return item ? [item] : [];
    }),
    more: items.filter((item) => !order.includes(item.id)),
  };
}

interface Agent {
  id: AgentType | 'policy' | 'risk';
  name: string;
  shortName: string;
  icon: React.ElementType;
  href: string;
  color: string;
  description: string;
}

const agents: Agent[] = [
  {
    id: 'integrated-management',
    name: 'Integrated Management',
    shortName: 'IMA',
    icon: Sparkles,
    href: '/dashboard',
    color: 'bg-gradient-to-r from-teal-500 to-blue-500',
    description: 'Unified Value & Delivery'
  },
  {
    id: 'tmo',
    name: 'Transformation',
    shortName: 'TMO',
    icon: Repeat,
    href: '/dashboard/tmo',
    color: 'bg-teal-500',
    description: 'Change & adoption'
  },
  {
    id: 'finops',
    name: 'FinOps',
    shortName: 'FIN',
    icon: Calculator,
    href: '/dashboard/finops',
    color: 'bg-green-500',
    description: 'Cost optimization'
  },
  {
    id: 'okr',
    name: 'OKR Agent',
    shortName: 'OKR',
    icon: Target,
    href: '/dashboard/okr',
    color: 'bg-orange-500',
    description: 'Objectives & key results'
  },
  {
    id: 'governance',
    name: 'Governance',
    shortName: 'GOV',
    icon: Shield,
    href: '/dashboard/governance',
    color: 'bg-red-500',
    description: 'Compliance, policies & risk'
  },
  {
    id: 'planning',
    name: 'Strategic Planning',
    shortName: 'PLN',
    icon: Calendar,
    href: '/dashboard/planning',
    color: 'bg-indigo-500',
    description: 'Strategy & roadmap alignment'
  },
  {
    id: 'ocm',
    name: 'OCM',
    shortName: 'OCM',
    icon: Users,
    href: '/dashboard/ocm',
    color: 'bg-pink-500',
    description: 'Organizational change'
  }
];

interface AgentSidebarProps {
  activeTab?: string;
  onTabChange?: (tab: string) => void;
}

export function MobileMenuButton() {
  const { setMobileOpen } = useSidebar();
  return (
    <button
      className="md:hidden p-2 rounded-lg hover:bg-gray-100 transition-colors"
      onClick={() => setMobileOpen(true)}
      data-testid="button-mobile-menu"
      aria-label="Open navigation menu"
    >
      <Menu className="h-5 w-5 text-gray-600" />
    </button>
  );
}

export function AgentSidebar({ activeTab = "overview", onTabChange = () => {} }: AgentSidebarProps) {
  const [location, setLocation] = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const [valueRealizationOpen, setValueRealizationOpen] = useState(false);
  const agentSummary = useAllAgentsSummary();
  const { collapsed, mobileOpen, toggleCollapsed, closeMobile } = useSidebar();
  const { companySlug, id: companyConfigId } = useCompanyConfig();
  const navItems = visibleNavItems(companySlug, companyConfigId);
  const { primary: primaryNavItems, more: moreNavItems } = splitNavigation(navItems, companySlug);
  const isAllianzVro = companyConfigId === ALLIANZ_VRO_CONFIG_ID;
  const opportunitiesQuery = useQuery<{
    configId: string; canEdit: boolean;
    opportunities: { id: string; name: string; stage: string; version: number }[];
  }>({
    queryKey: ["business-case-opportunities", companyConfigId],
    enabled: isAllianzVro,
    staleTime: 10_000,
    queryFn: async () => {
      const response = await tenantFetch("/api/business-case-lifecycle/opportunities", {
        headers: { "x-config-id": companyConfigId },
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not check saved Project Opportunities.");
      if (body.configId !== companyConfigId || !Array.isArray(body.opportunities))
        throw new Error("Opportunity records belong to another company or are incomplete.");
      return body;
    },
  });
  const portfolioQuery = useQuery<{
    state: { configId: string };
    projects: { id: string; name: string; status: string }[];
  }>({
    queryKey: ["vro-portfolio", companyConfigId],
    enabled: isAllianzVro,
    staleTime: 15_000,
    queryFn: async () => {
      const response = await tenantFetch("/api/vro-portfolio", {
        headers: { "x-config-id": companyConfigId },
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not load portfolio project statuses.");
      if (body.state?.configId !== companyConfigId || !Array.isArray(body.projects))
        throw new Error("Portfolio project statuses are unavailable for this company.");
      return body;
    },
  });
  const portfolioHealth = portfolioProjectHealth(
    portfolioQuery.data?.projects,
    portfolioQuery.isLoading && !portfolioQuery.data,
  );
  const hasEligibleOpportunity = (opportunitiesQuery.data?.opportunities.length || 0) > 0;
  const valueChildActive = valueRealizationChildren.some(item => {
    if (item.id === "create-opportunity" && location.startsWith("/dashboard") &&
        new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("tab") === "opportunities") return true;
    if (item.id === "create-business-case" && location.startsWith("/dashboard") &&
        new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("view") === "value-pipeline") return true;
    return isValueNavActive(item.id, location);
  });
  const valueGroupExpanded = valueRealizationOpen || valueChildActive;
  
  const isOnDashboard = location === '/dashboard' || location === '/';

  const { data: layoutsData } = useQuery<{ layouts: DashboardLayout[] }>({
    queryKey: ['/api/layouts'],
    staleTime: 30_000,
  });
  const myLayouts = layoutsData?.layouts ?? [];
  const pinnedLayouts = myLayouts.filter((l) => l.pinned).slice(0, 6);

  const isActive = (href: string) => {
    if (href === '/dashboard' && location === '/dashboard') return true;
    if (href !== '/dashboard' && location.startsWith(href)) return true;
    return false;
  };

  const getAgentMetrics = (agentId: string) => {
    if (agentId === 'policy' || agentId === 'risk') return null;
    const metrics = agentSummary[agentId as AgentType];
    return metrics;
  };

  const handleNavClick = (itemId: string) => {
    if (valueNavRoutes[itemId]) {
      const target = valueNavRoutes[itemId];
      setLocation(itemId === "bupa-segments" ? `${target}&tenant=${encodeURIComponent(companyConfigId)}` : target);
      closeMobile();
      return;
    }
    if (itemId === 'ingestion') {
      setLocation('/ingestion');
      closeMobile();
      return;
    }
    if (itemId === 'agent-command') {
      setLocation('/command-center');
      closeMobile();
      return;
    }
    if (itemId === 'operational-health') {
      setLocation('/operational-health');
      closeMobile();
      return;
    }
    if (itemId === 'aiops-observability') {
      setLocation('/aiops-observability');
      closeMobile();
      return;
    }
    if (itemId === 'delivery-executive') {
      setLocation('/delivery-executive');
      closeMobile();
      return;
    }
    if (itemId === 'vro-framework') {
      setLocation('/vro-framework');
      closeMobile();
      return;
    }
    if (itemId === 'vro-agent') {
      setLocation('/dashboard/vro');
      closeMobile();
      return;
    }
    if (itemId === 'mna') {
      setLocation('/mna');
      closeMobile();
      return;
    }
    setLocation(`/dashboard?tab=${encodeURIComponent(itemId)}`);
    onTabChange(itemId);
    closeMobile();
  };

  const renderNavButton = (item: NavItem) => {
    const Icon = item.icon;
    const routeMap: Record<string, string> = { 'ingestion': '/ingestion', 'agent-command': '/command-center', 'operational-health': '/operational-health', 'aiops-observability': '/aiops-observability', 'delivery-executive': '/delivery-executive', 'vro-framework': '/vro-framework', 'vro-agent': '/dashboard/vro', 'mna': '/mna' };
    const isItemActive = isValueNavActive(item.id, location) || (routeMap[item.id] ? location.startsWith(routeMap[item.id]) : (activeTab === item.id && isOnDashboard));
    const activeClass = "bg-[var(--color-brand-primary)] text-white";
    
    const button = (
      <button
        key={item.id}
        onClick={() => handleNavClick(item.id)}
        className={cn(
          "w-full px-3 py-2 rounded-lg cursor-pointer transition-all text-left flex items-center gap-3",
          isItemActive ? activeClass : "hover:bg-gray-100 text-gray-700"
        )}
        data-testid={`nav-${item.id}`}
        aria-label={`Navigate to ${item.label}`}
        aria-current={isItemActive ? "page" : undefined}
      >
        <Icon className={cn("h-4 w-4 flex-shrink-0", isItemActive ? "text-white" : "text-gray-500")} />
        {!collapsed && <span className="text-sm font-medium">{item.label}</span>}
      </button>
    );

    if (collapsed) {
      return (
        <Tooltip key={item.id}>
          <TooltipTrigger asChild>{button}</TooltipTrigger>
          <TooltipContent side="right">{item.label}</TooltipContent>
        </Tooltip>
      );
    }
    return button;
  };

  const renderValueRealizationGroup = () => {
    const healthClass = portfolioHealth.state === "red" ? "bg-red-600"
      : portfolioHealth.state === "amber" ? "bg-amber-500"
        : portfolioHealth.state === "green" ? "bg-emerald-600" : "bg-gray-400";
    const healthText = portfolioQuery.isError ? "Status unavailable"
      : portfolioHealth.state === "loading" ? "Loading health"
        : portfolioHealth.state === "unknown" ? "Health unknown"
          : `${portfolioHealth.label} · ${portfolioHealth.projectCount}`;
    const parent = (
      <button
        type="button"
        onClick={() => setValueRealizationOpen(open => !open)}
        className={cn(
          "w-full px-3 py-2 rounded-lg transition-all text-left flex items-center gap-3",
          valueChildActive ? "bg-[var(--color-brand-primary)] text-white" : "hover:bg-gray-100 text-gray-700",
          collapsed && "justify-center px-2",
        )}
        data-testid="nav-value-realization"
        aria-label={`Value Realization. Portfolio health: ${healthText}`}
        aria-expanded={valueGroupExpanded}
        aria-controls="sidebar-value-realization-content"
      >
        <ChartNoAxesCombined className={cn("h-4 w-4 flex-shrink-0", valueChildActive ? "text-white" : "text-gray-500")} />
        {!collapsed && <>
          <span className="text-sm font-medium">Value Realization</span>
          <span className="ml-auto flex items-center gap-1.5 text-[10px] font-medium" title={healthText}>
            <span className={cn("h-2 w-2 rounded-full", healthClass)} aria-hidden="true" />
            <span className={valueChildActive ? "text-white/80" : "text-gray-500"}>{healthText}</span>
          </span>
          <ChevronDown className={cn("h-4 w-4 flex-shrink-0 transition-transform", valueGroupExpanded && "rotate-180")} />
        </>}
      </button>
    );
    return <div key="value-realization" data-testid="value-realization-nav-group">
      {collapsed ? <Tooltip>
        <TooltipTrigger asChild>{parent}</TooltipTrigger>
        <TooltipContent side="right">Value Realization · Portfolio health: {healthText}</TooltipContent>
      </Tooltip> : parent}
      {valueGroupExpanded && <div id="sidebar-value-realization-content" className="ml-3 mt-1 space-y-0.5 border-l border-gray-200 pl-2" data-testid="value-realization-nav-children">
        {valueRealizationChildren.map(item => {
          const Icon = item.icon;
          const isBusinessCase = item.id === "create-business-case";
          const isCreate = item.id === "create-opportunity";
          const permissionReady = opportunitiesQuery.data?.canEdit !== false;
          const disabled = (isBusinessCase && (!hasEligibleOpportunity || !permissionReady || opportunitiesQuery.isLoading || opportunitiesQuery.isError))
            || (isCreate && !permissionReady);
          const reason = opportunitiesQuery.isError
            ? "Saved opportunities could not be checked. Refresh the page and try again."
            : !permissionReady
              ? "Sign in with an Editor or Admin account to create records."
              : !hasEligibleOpportunity && isBusinessCase
                ? "Save a Project Opportunity first. Then select it to start a Business Case."
                : "";
          const active = isValueNavActive(item.id, location) ||
            (item.id === "overview" && isValueNavActive("overview", location)) ||
            (item.id === "value-map" && location.startsWith("/value-office"));
          const button = <button
            key={item.id}
            type="button"
            onClick={() => !disabled && handleNavClick(item.id)}
            disabled={disabled}
            title={disabled ? reason : undefined}
            aria-label={disabled ? `${item.label}. ${reason}` : item.label}
            aria-current={active ? "page" : undefined}
            data-testid={`nav-${item.id}`}
            className={cn(
              "w-full px-2.5 py-2 rounded-md text-left flex items-center gap-2.5 text-sm transition-colors",
              active ? "bg-gray-100 text-gray-900 font-semibold" : "text-gray-600 hover:bg-gray-50",
              disabled && "cursor-not-allowed text-gray-400 opacity-70 hover:bg-transparent",
            )}
          >
            <Icon className="h-4 w-4 flex-shrink-0" />
            {!collapsed && <span className="min-w-0 truncate">{item.label}</span>}
            {disabled && !collapsed && <CircleHelp className="ml-auto h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />}
          </button>;
          return collapsed ? <Tooltip key={item.id}><TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent side="right">{item.label}{disabled ? ` · ${reason}` : ""}</TooltipContent></Tooltip> : button;
        })}
        {!collapsed && !opportunitiesQuery.isLoading && !opportunitiesQuery.isError && !hasEligibleOpportunity &&
          <p className="px-2.5 pt-1 text-xs text-gray-500" data-testid="business-case-disabled-reason">
            Save a Project Opportunity first. Then select it to start a Business Case.
          </p>}
        {!collapsed && <div className="px-2.5 pt-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">Portfolio health · {healthText}</p>
          {portfolioQuery.isError && <p className="mt-1 text-xs text-gray-500">Project status data could not be loaded; no health rating is inferred.</p>}
          {!portfolioQuery.isError && portfolioHealth.state === "unknown" && <p className="mt-1 text-xs text-gray-500">No current portfolio project statuses are available.</p>}
          {!portfolioQuery.isError && portfolioHealth.state !== "unknown" && portfolioHealth.state !== "loading" &&
            <p className="mt-1 text-xs text-gray-500">
              {portfolioHealth.drivers.length
                ? `${portfolioHealth.drivers.length} project${portfolioHealth.drivers.length === 1 ? "" : "s"} need attention.`
                : "No projects currently need attention."}
            </p>}
          <Link href="/dashboard?tab=portfolios" onClick={closeMobile}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-brand-primary)] hover:underline"
            data-testid="link-sidebar-portfolio-health">
            Review portfolio health <ChevronRight className="h-3 w-3" />
          </Link>
        </div>}
      </div>}
    </div>;
  };

  const sidebarContent = (
    <>
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100">
        {!collapsed && <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Navigation</span>}
        <button
          onClick={toggleCollapsed}
          className={cn(
            "p-1.5 rounded-md hover:bg-gray-100 transition-colors text-gray-400 hover:text-gray-600",
            collapsed && "mx-auto"
          )}
          data-testid="button-toggle-sidebar"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-1.5" aria-label="Dashboard navigation">
        {!collapsed && (
          <div className="px-3 mb-0.5">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span>
              Views
            </span>
          </div>
        )}
        <div className="px-2 space-y-0.5">
          {primaryNavItems.map((item) => item.id === "value-realization"
            ? renderValueRealizationGroup()
            : renderNavButton(item))}
        </div>

        <div className="mx-3 my-1.5 border-t border-gray-200" />

        <button
          type="button"
          onClick={() => setMoreOpen((open) => !open)}
          className={cn(
            "mx-2 mb-1 w-[calc(100%-1rem)] px-3 py-2 rounded-lg transition-colors text-left flex items-center gap-3",
            moreOpen || moreNavItems.some((item) => {
              const routeMap: Record<string, string> = { ingestion: "/ingestion", "agent-command": "/command-center", "operational-health": "/operational-health", "aiops-observability": "/aiops-observability", "delivery-executive": "/delivery-executive" };
              return isValueNavActive(item.id, location) || (routeMap[item.id] ? location.startsWith(routeMap[item.id]) : activeTab === item.id && isOnDashboard);
            }) || agents.some((agent) => isActive(agent.href))
              ? "bg-gray-50 text-gray-700"
              : "text-gray-500 hover:bg-gray-100 hover:text-gray-700",
            collapsed && "justify-center px-2",
          )}
          data-testid="button-sidebar-more"
          aria-label="More navigation"
          title={collapsed ? "More navigation" : undefined}
          aria-expanded={moreOpen}
          aria-controls="sidebar-more-content"
        >
          {collapsed ? <MoreHorizontal className="h-4 w-4" /> : <span className="text-sm font-medium">More</span>}
          {!collapsed && <ChevronDown className={cn("ml-auto h-4 w-4 transition-transform", moreOpen && "rotate-180")} />}
        </button>

        {moreOpen && (
          <div id="sidebar-more-content" data-testid="sidebar-more-content">
            <div className="px-3 mb-0.5">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span>
                Views
              </span>
            </div>
            <div className="px-2 space-y-0.5">
              {moreNavItems.map((item) => renderNavButton(item))}
            </div>

            <div className="mx-3 my-1.5 border-t border-gray-200" />
        
            {!collapsed && (
              <div className="px-3 mb-0.5">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  Agent Dashboards
                </span>
              </div>
            )}
            {agents.map((agent) => {
          const Icon = agent.icon;
          const active = isActive(agent.href);
          const metrics = getAgentMetrics(agent.id);
          
          const agentLink = (
            <Link key={agent.id} href={agent.href} onClick={closeMobile} aria-label={`Navigate to ${agent.name} agent dashboard`}>
              <div
                className={cn(
                  "mx-2 mb-1 px-3 py-2.5 rounded-lg cursor-pointer transition-all group relative",
                  active 
                    ? "bg-[var(--color-brand-primary)] text-white" 
                    : "hover:bg-gray-100 text-gray-700",
                  collapsed && "flex justify-center"
                )}
                data-testid={`sidebar-agent-${agent.id}`}
                aria-current={active ? "page" : undefined}
              >
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "p-1.5 rounded-md relative flex-shrink-0",
                    active ? "bg-white/20" : agent.color
                  )}>
                    <Icon className={cn("h-4 w-4", active ? "text-white" : "text-white")} />
                  </div>
                  {!collapsed && (
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-sm truncate">{agent.name}</span>
                        <span className={cn(
                          "text-[10px] font-bold px-1.5 py-0.5 rounded",
                          active ? "bg-white/20 text-white" : "bg-gray-100 text-gray-500"
                        )}>
                          {agent.shortName}
                        </span>
                      </div>
                      <p className={cn(
                        "text-xs truncate",
                        active ? "text-white/70" : "text-gray-500"
                      )}>
                        {agent.description}
                      </p>
                    </div>
                  )}
                  {!collapsed && (
                    <ChevronRight className={cn(
                      "h-4 w-4 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0",
                      active ? "text-white" : "text-gray-400"
                    )} />
                  )}
                </div>
              </div>
            </Link>
          );

          if (collapsed) {
            return (
              <Tooltip key={agent.id}>
                <TooltipTrigger asChild>{agentLink}</TooltipTrigger>
                <TooltipContent side="right">{agent.name}</TooltipContent>
              </Tooltip>
            );
          }
          return agentLink;
            })}

          </div>
        )}

        {!collapsed && (
          <div className="px-3 mb-0.5 flex items-center justify-between">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-brand-primary,#6366F1)]"></span>
              My Dashboards
            </span>
            <Link href="/dashboard/composed/new" onClick={closeMobile} aria-label="Compose a new dashboard">
              <button
                className="p-0.5 rounded hover:bg-gray-100 text-gray-400 hover:text-[var(--color-brand-primary,#6366F1)]"
                data-testid="button-sidebar-compose-shortcut"
                title="Compose with the agent"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </Link>
          </div>
        )}
        <div className="px-2 space-y-0.5 mb-1">
          {pinnedLayouts.length === 0 && !collapsed && (
            <Link href="/dashboard/composed/new" onClick={closeMobile} aria-label="Compose a dashboard with the agent">
              <div
                className="mx-1 px-3 py-2 rounded-lg cursor-pointer transition-all flex items-center gap-2 text-xs text-gray-500 hover:bg-gray-50 border border-dashed border-gray-200"
                data-testid="button-sidebar-compose-empty"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--color-brand-primary,#6366F1)]" />
                <span>Compose with the agent</span>
              </div>
            </Link>
          )}
          {pinnedLayouts.map((layout) => {
            const href = `/dashboard/composed/${layout.id}`;
            const active = location === href;
            const linkEl = (
              <Link key={layout.id} href={href} onClick={closeMobile} aria-label={`Open ${layout.name}`}>
                <div
                  className={cn(
                    'mx-1 px-3 py-1.5 rounded-md cursor-pointer transition-all flex items-center gap-2 text-sm group',
                    active ? 'bg-[var(--color-brand-primary,#6366F1)]/10 text-[var(--color-brand-primary,#6366F1)] font-medium' : 'hover:bg-gray-100 text-gray-700',
                    collapsed && 'justify-center px-2',
                  )}
                  data-testid={`link-pinned-layout-${layout.id}`}
                  aria-current={active ? 'page' : undefined}
                >
                  <Pin className="h-3.5 w-3.5 flex-shrink-0" />
                  {!collapsed && <span className="truncate flex-1">{layout.name}</span>}
                </div>
              </Link>
            );
            if (collapsed) {
              return (
                <Tooltip key={layout.id}>
                  <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                  <TooltipContent side="right">{layout.name}</TooltipContent>
                </Tooltip>
              );
            }
            return linkEl;
          })}
          {!collapsed && myLayouts.length > pinnedLayouts.length && (
            <div className="px-3 pt-1 text-[10px] text-gray-400" data-testid="text-more-layouts-hint">
              +{myLayouts.length - pinnedLayouts.length} more saved
            </div>
          )}
        </div>

        <div className="mx-3 my-1.5 border-t border-gray-200" />

        {!collapsed && (
          <div className="px-3 mb-0.5">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span>
              Admin
            </span>
          </div>
        )}
        <div className="px-2 space-y-1">
          {[
            { href: '/settings', icon: Settings, label: 'Settings', testId: 'nav-settings', ariaLabel: 'Navigate to Settings' },
            { href: '/mcp-config', icon: Network, label: 'MCP Config', testId: 'nav-mcp-config', ariaLabel: 'Navigate to MCP Configuration' },
            { href: '/admin/monday-vro', icon: Network, label: 'Monday API', testId: 'nav-monday-api', ariaLabel: 'Navigate to Monday API setup' },
          ].map(item => {
            const linkEl = (
              <Link key={item.href} href={item.href} onClick={closeMobile} aria-label={item.ariaLabel}>
                <div className="w-full px-3 py-2 rounded-lg cursor-pointer transition-all text-left flex items-center gap-3 hover:bg-gray-100 text-gray-700" data-testid={item.testId}>
                  <item.icon className="h-4 w-4 text-gray-500 flex-shrink-0" />
                  {!collapsed && <span className="text-sm font-medium">{item.label}</span>}
                </div>
              </Link>
            );
            if (collapsed) {
              return (
                <Tooltip key={item.href}>
                  <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                  <TooltipContent side="right">{item.label}</TooltipContent>
                </Tooltip>
              );
            }
            return linkEl;
          })}
        </div>
      </nav>

      <div className="px-2 py-1 border-t border-gray-200">
        {(() => {
          const switchLink = (
            <Link href="/white-label/switch" onClick={closeMobile} aria-label="Switch Company">
              <div className="w-full px-3 py-2 rounded-lg cursor-pointer transition-all text-left flex items-center gap-3 hover:bg-gray-100 text-gray-700" data-testid="nav-switch-company">
                <ArrowLeftRight className="h-4 w-4 text-gray-500 flex-shrink-0" />
                {!collapsed && <span className="text-sm font-medium">Switch Company</span>}
              </div>
            </Link>
          );
          if (collapsed) {
            return (
              <Tooltip>
                <TooltipTrigger asChild>{switchLink}</TooltipTrigger>
                <TooltipContent side="right">Switch Company</TooltipContent>
              </Tooltip>
            );
          }
          return switchLink;
        })()}
      </div>

    </>
  );

  return (
    <TooltipProvider delayDuration={300}>
      {/* Desktop sidebar */}
      <aside className={cn(
        "bg-white border-r border-gray-200 flex-col h-[calc(100vh-64px)] sticky top-16 transition-all duration-200 hidden md:flex",
        collapsed ? "w-16" : "w-64"
      )} data-testid="sidebar-desktop" aria-label="Main navigation sidebar">
        {sidebarContent}
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[60] md:hidden" data-testid="sidebar-mobile-overlay">
          <div className="absolute inset-0 bg-black/40" onClick={closeMobile} />
          <aside className="absolute left-0 top-0 h-full w-[calc(100vw-3rem)] max-w-72 bg-white shadow-xl flex flex-col animate-in slide-in-from-left duration-200">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
              <span className="text-sm font-semibold text-gray-700">Navigation</span>
              <button
                onClick={closeMobile}
                className="p-1.5 rounded-md hover:bg-gray-100 transition-colors"
                data-testid="button-close-mobile-menu"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5 text-gray-500" />
              </button>
            </div>
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Render non-collapsed version for mobile drawer */}
              <MobileSidebarContent
                activeTab={activeTab}
                onTabChange={onTabChange}
                closeMobile={closeMobile}
              />
            </div>
          </aside>
        </div>
      )}
    </TooltipProvider>
  );
}

function MobileSidebarContent({ activeTab, onTabChange, closeMobile }: { activeTab: string; onTabChange: (tab: string) => void; closeMobile: () => void }) {
  const [location, setLocation] = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const { companySlug, id: companyConfigId } = useCompanyConfig();
  const navItems = visibleNavItems(companySlug, companyConfigId);
  const { primary: primaryNavItems, more: moreNavItems } = splitNavigation(navItems, companySlug);
  const isOnDashboard = location === '/dashboard' || location === '/';
  const { data: layoutsData } = useQuery<{ layouts: DashboardLayout[] }>({
    queryKey: ['/api/layouts'],
    staleTime: 30_000,
  });
  const pinnedLayouts = (layoutsData?.layouts ?? []).filter((layout) => layout.pinned).slice(0, 6);

  const isActive = (href: string) => {
    if (href === '/dashboard' && location === '/dashboard') return true;
    if (href !== '/dashboard' && location.startsWith(href)) return true;
    return false;
  };

  const handleNavClick = (itemId: string) => {
    if (valueNavRoutes[itemId]) {
      setLocation(valueNavRoutes[itemId]);
      closeMobile();
      return;
    }
    if (itemId === 'ingestion') {
      setLocation('/ingestion');
      closeMobile();
      return;
    }
    if (itemId === 'agent-command') {
      setLocation('/command-center');
      closeMobile();
      return;
    }
    if (itemId === 'operational-health') {
      setLocation('/operational-health');
      closeMobile();
      return;
    }
    if (itemId === 'aiops-observability') {
      setLocation('/aiops-observability');
      closeMobile();
      return;
    }
    if (itemId === 'delivery-executive') {
      setLocation('/delivery-executive');
      closeMobile();
      return;
    }
    if (itemId === 'vro-framework') {
      setLocation('/vro-framework');
      closeMobile();
      return;
    }
    if (itemId === 'vro-agent') {
      setLocation('/dashboard/vro');
      closeMobile();
      return;
    }
    if (itemId === 'mna') {
      setLocation('/mna');
      closeMobile();
      return;
    }
    setLocation(`/dashboard?tab=${encodeURIComponent(itemId)}`);
    onTabChange(itemId);
    closeMobile();
  };

  return (
    <>
      <nav className="flex-1 overflow-y-auto py-1.5" aria-label="Dashboard navigation">
        <div className="px-3 mb-0.5">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-brand-primary)]"></span>
            Focus
          </span>
        </div>
        <div className="px-2 space-y-0.5">
          {primaryNavItems.map((item) => {
            const Icon = item.icon;
            const mobileRouteMap: Record<string, string> = { 'ingestion': '/ingestion', 'agent-command': '/command-center', 'operational-health': '/operational-health', 'aiops-observability': '/aiops-observability', 'delivery-executive': '/delivery-executive', 'vro-framework': '/vro-framework', 'vro-agent': '/dashboard/vro', 'mna': '/mna' };
            const isItemActive = isValueNavActive(item.id, location) || (mobileRouteMap[item.id] ? location.startsWith(mobileRouteMap[item.id]) : (activeTab === item.id && isOnDashboard));
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={cn(
                  "w-full px-3 py-2 rounded-lg cursor-pointer transition-all text-left flex items-center gap-3",
                  isItemActive ? "bg-[var(--color-brand-primary)] text-white" : "hover:bg-gray-100 text-gray-700"
                )}
                data-testid={`nav-mobile-${item.id}`}
                aria-label={`Navigate to ${item.label}`}
                aria-current={isItemActive ? "page" : undefined}
              >
                <Icon className={cn("h-4 w-4 flex-shrink-0", isItemActive ? "text-white" : "text-gray-500")} />
                <span className="text-sm font-medium">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mx-3 my-1.5 border-t border-gray-200" />

        <button
          type="button"
          onClick={() => setMoreOpen((open) => !open)}
          className={cn(
            "mx-2 mb-1 w-[calc(100%-1rem)] px-3 py-2 rounded-lg transition-colors text-left flex items-center gap-3",
            moreOpen || moreNavItems.some((item) => {
              const routeMap: Record<string, string> = { ingestion: "/ingestion", "agent-command": "/command-center", "operational-health": "/operational-health", "aiops-observability": "/aiops-observability", "delivery-executive": "/delivery-executive" };
              return isValueNavActive(item.id, location) || (routeMap[item.id] ? location.startsWith(routeMap[item.id]) : activeTab === item.id && isOnDashboard);
            }) || agents.some((agent) => isActive(agent.href))
              ? "bg-gray-50 text-gray-700"
              : "text-gray-500 hover:bg-gray-100 hover:text-gray-700",
          )}
          data-testid="button-mobile-sidebar-more"
          aria-expanded={moreOpen}
          aria-controls="mobile-sidebar-more-content"
        >
          <span className="text-sm font-medium">More</span>
          <ChevronDown className={cn("ml-auto h-4 w-4 transition-transform", moreOpen && "rotate-180")} />
        </button>

        {moreOpen && <div id="mobile-sidebar-more-content" data-testid="mobile-sidebar-more-content">
          <div className="px-3 mb-0.5">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span>
              Other views
            </span>
          </div>
          <div className="px-2 space-y-0.5">
            {moreNavItems.map((item) => {
              const Icon = item.icon;
              const routeMap: Record<string, string> = { ingestion: "/ingestion", "agent-command": "/command-center", "operational-health": "/operational-health", "aiops-observability": "/aiops-observability", "delivery-executive": "/delivery-executive" };
              const active = isValueNavActive(item.id, location) || (routeMap[item.id] ? location.startsWith(routeMap[item.id]) : activeTab === item.id && isOnDashboard);
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={cn(
                    "w-full px-3 py-2 rounded-lg cursor-pointer transition-all text-left flex items-center gap-3",
                    active ? "bg-[var(--color-brand-primary)] text-white" : "hover:bg-gray-100 text-gray-700",
                  )}
                  data-testid={`nav-mobile-${item.id}`}
                  aria-label={`Navigate to ${item.label}`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon className={cn("h-4 w-4 flex-shrink-0", active ? "text-white" : "text-gray-500")} />
                  <span className="text-sm font-medium">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mx-3 my-1.5 border-t border-gray-200" />
          <div className="px-3 mb-0.5">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              Agent Dashboards
            </span>
          </div>
          {agents.map((agent) => {
          const Icon = agent.icon;
          const active = isActive(agent.href);
          return (
            <Link key={agent.id} href={agent.href} onClick={closeMobile} aria-label={`Navigate to ${agent.name} agent dashboard`}>
              <div
                className={cn(
                  "mx-2 mb-1 px-3 py-2.5 rounded-lg cursor-pointer transition-all group relative",
                  active ? "bg-[var(--color-brand-primary)] text-white" : "hover:bg-gray-100 text-gray-700"
                )}
                data-testid={`sidebar-mobile-agent-${agent.id}`}
                aria-current={active ? "page" : undefined}
              >
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "p-1.5 rounded-md relative flex-shrink-0",
                    active ? "bg-white/20" : agent.color
                  )}>
                    <Icon className="h-4 w-4 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm truncate">{agent.name}</span>
                      <span className={cn(
                        "text-[10px] font-bold px-1.5 py-0.5 rounded",
                        active ? "bg-white/20 text-white" : "bg-gray-100 text-gray-500"
                      )}>
                        {agent.shortName}
                      </span>
                    </div>
                    <p className={cn("text-xs truncate", active ? "text-white/70" : "text-gray-500")}>
                      {agent.description}
                    </p>
                  </div>
                </div>
              </div>
            </Link>
          );
          })}
        </div>}

        <div className="mx-3 my-1.5 border-t border-gray-200" />
        <div className="px-3 mb-0.5 flex items-center justify-between">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">My Dashboards</span>
          <Link href="/dashboard/composed/new" onClick={closeMobile} aria-label="Compose a new dashboard">
            <span className="p-1 rounded hover:bg-gray-100 text-gray-500" data-testid="button-mobile-sidebar-compose">
              <Plus className="h-3.5 w-3.5" />
            </span>
          </Link>
        </div>
        <div className="px-2 space-y-0.5">
          {pinnedLayouts.length === 0 && (
            <Link href="/dashboard/composed/new" onClick={closeMobile} aria-label="Compose a dashboard with the agent">
              <div className="mx-1 px-3 py-2 rounded-lg text-xs text-gray-500 hover:bg-gray-50 border border-dashed border-gray-200">
                <Sparkles className="inline h-3.5 w-3.5 mr-2 text-[var(--color-brand-primary)]" />
                Compose with the agent
              </div>
            </Link>
          )}
          {pinnedLayouts.map((layout) => {
            const href = `/dashboard/composed/${layout.id}`;
            const active = location === href;
            return (
              <Link key={layout.id} href={href} onClick={closeMobile} aria-label={`Open ${layout.name}`}>
                <div
                  className={cn("mx-1 px-3 py-1.5 rounded-md flex items-center gap-2 text-sm", active ? "bg-[var(--color-brand-primary)]/10 text-[var(--color-brand-primary)] font-medium" : "hover:bg-gray-100 text-gray-700")}
                  data-testid={`link-mobile-pinned-layout-${layout.id}`}
                  aria-current={active ? "page" : undefined}
                >
                  <Pin className="h-3.5 w-3.5 flex-shrink-0" />
                  <span className="truncate">{layout.name}</span>
                </div>
              </Link>
            );
          })}
        </div>

        <div className="mx-3 my-1.5 border-t border-gray-200" />

        <div className="px-3 mb-0.5">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-gray-400"></span>
            Admin
          </span>
        </div>
        <div className="px-2 space-y-1">
          <Link href="/settings" onClick={closeMobile}>
            <div className="w-full px-3 py-2 rounded-lg cursor-pointer transition-all text-left flex items-center gap-3 hover:bg-gray-100 text-gray-700" data-testid="nav-mobile-settings">
              <Settings className="h-4 w-4 text-gray-500" />
              <span className="text-sm font-medium">Settings</span>
            </div>
          </Link>
          <Link href="/mcp-config" onClick={closeMobile}>
            <div className="w-full px-3 py-2 rounded-lg cursor-pointer transition-all text-left flex items-center gap-3 hover:bg-gray-100 text-gray-700" data-testid="nav-mobile-mcp-config">
              <Network className="h-4 w-4 text-gray-500" />
              <span className="text-sm font-medium">MCP Config</span>
            </div>
          </Link>
        </div>
      </nav>

      <div className="px-2 py-1 border-t border-gray-200">
        <Link href="/white-label/switch" onClick={closeMobile} aria-label="Switch Company">
          <div className="w-full px-3 py-2 rounded-lg cursor-pointer transition-all text-left flex items-center gap-3 hover:bg-gray-100 text-gray-700" data-testid="nav-mobile-switch-company">
            <ArrowLeftRight className="h-4 w-4 text-gray-500 flex-shrink-0" />
            <span className="text-sm font-medium">Switch Company</span>
          </div>
        </Link>
      </div>

    </>
  );
}
