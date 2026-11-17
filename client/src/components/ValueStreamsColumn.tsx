import { type JSX, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import { Layers, Loader2, AlertCircle, CheckCircle2, AlertTriangle, XCircle, User, FolderKanban, Coins, Activity, ChevronDown, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { aggregateProjectBudgets, formatBudgetAggregate, normalizeProjectBudget } from "@shared/projectBudget";
import { valueStreamDivisionLabel } from "@shared/valueStreamScope";
import { OpsHealthChip } from "@/components/aiops/AiopsCrossPageCards";
import { ProjectStatusBadge } from "@/components/ProjectStatusBadge";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { fetchValueStreamsDashboard, valueStreamsDashboardQueryKey } from "@/lib/value-streams-dashboard";
import { useSectionLayout } from "@/hooks/useSectionLayout";
import { SectionLayoutControls } from "@/components/SectionLayoutControls";
import { isOpportunityRecord, type BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { displayValueProposition, displayValueStreamName } from "@/lib/valuePresentation";
import { exactValueTrackedProjectIds } from "@/lib/valueTracking";

interface ImpactedMetric {
  id: string;
  name: string;
  value: number | null;
  target: number | null;
  unit: string;
  role: "primary" | "supporting";
  domain: "VRO" | "PMO";
}

interface StreamProject {
  id: string;
  name: string;
  status: string;
  divisionId?: string | null;
  divisionName?: string | null;
  budgetTotal?: unknown;
  budgetSpent?: unknown;
  budgetUnit?: unknown;
  aiRelated?: boolean;
}

type Grouping = "division" | "theme";
type LinkedValueCase = {
  id: string;
  name: string;
  kind: "Opportunity" | "Business Case";
  stage: string;
  href: string;
};
type LegacyCaseRef = {
  id: string;
  name: string;
  status?: string | null;
  investment?: string | null;
  linkedProjects?: string[] | null;
};
type LifecycleCaseRef = {
  businessCase: { id: string; name: string; status?: string | null; investment?: string | null; linkedProjects?: string[] | null };
  lifecycle: BusinessCaseLifecycle;
};
type CaseInvestment = { amount: number; currency: string };

function parseCaseInvestment(value: unknown): CaseInvestment | null {
  if (typeof value !== "string") return null;
  const match = /^(EUR|USD|GBP|CHF|CAD|AUD|JPY|INR|€|\$|£|¥)\s*([\d,]+(?:\.\d+)?)\s*([KMB])?$/i.exec(value.trim());
  if (!match) return null;
  const currency = ({ "€": "EUR", "$": "USD", "£": "GBP", "¥": "JPY" } as Record<string, string>)[match[1]] ?? match[1].toUpperCase();
  const multiplier = match[3]?.toUpperCase() === "K" ? 1_000
    : match[3]?.toUpperCase() === "M" ? 1_000_000
      : match[3]?.toUpperCase() === "B" ? 1_000_000_000 : 1;
  const amount = Number(match[2].replaceAll(",", "")) * multiplier;
  return Number.isFinite(amount) && amount >= 0 ? { amount, currency } : null;
}

interface ValueStreamCard {
  id: string;
  name: string;
  type: string;
  owner: string | null;
  description: string | null;
  valueProposition: string | null;
  health: "green" | "amber" | "red";
  stats: {
    projectCount: number;
    budgetSummary?: ReturnType<typeof aggregateProjectBudgets>;
    themeBudgetSummary?: ReturnType<typeof aggregateProjectBudgets>;
    burnPct: number | null;
    avgPredictability: number | null;
    themeAvgPredictability?: number | null;
    avgFlow: number | null;
    atRiskCount: number;
    onTrackCount: number;
  };
  impactedMetrics: { vro: ImpactedMetric[]; pmo: ImpactedMetric[] };
  projects?: { division: StreamProject[]; theme: StreamProject[] };
}

interface DashboardResponse {
  valueStreams: ValueStreamCard[];
  timestamp: string;
  source: string;
}

const HEALTH_STYLES: Record<ValueStreamCard["health"], { dot: string; chip: string; ring: string; label: string; icon: JSX.Element }> = {
  green: {
    dot: "bg-emerald-500",
    chip: "bg-emerald-50 text-emerald-700 border-emerald-200",
    ring: "border-emerald-200",
    label: "On Track",
    icon: <CheckCircle2 className="h-3 w-3" />,
  },
  amber: {
    dot: "bg-amber-500",
    chip: "bg-amber-50 text-amber-700 border-amber-200",
    ring: "border-amber-300",
    label: "At Risk",
    icon: <AlertTriangle className="h-3 w-3" />,
  },
  red: {
    dot: "bg-red-500",
    chip: "bg-red-50 text-red-700 border-red-200",
    ring: "border-red-300",
    label: "Critical",
    icon: <XCircle className="h-3 w-3" />,
  },
};

function fmtMetric(m: ImpactedMetric): string {
  if (m.value === null) return "—";
  const unit = m.unit?.trim();
  if (!unit) return String(m.value);
  const compactUnits = new Set(["%", "€", "$", "x", "×"]);
  return `${m.value}${compactUnits.has(unit) ? "" : " "}${unit}`;
}

function metricHealth(m: ImpactedMetric, lowerIsBetter = false): "good" | "warn" | "bad" {
  if (m.value === null || m.target === null || m.target === 0) return "warn";
  const ratio = m.value / m.target;
  if (lowerIsBetter) {
    if (ratio <= 1) return "good";
    if (ratio <= 1.25) return "warn";
    return "bad";
  }
  if (ratio >= 0.95) return "good";
  if (ratio >= 0.80) return "warn";
  return "bad";
}

const LOWER_IS_BETTER_KEYS = new Set(["dash-cycle-time", "dash-wip-items"]);

function MetricChip({ m }: { m: ImpactedMetric }) {
  const lower = LOWER_IS_BETTER_KEYS.has(m.id);
  const h = metricHealth(m, lower);
  const colorClass = h === "good"
    ? "text-emerald-700 bg-emerald-50 border-emerald-200"
    : h === "warn"
      ? "text-amber-700 bg-amber-50 border-amber-200"
      : "text-red-700 bg-red-50 border-red-200";
  return (
    <div
      className={cn("flex items-center justify-between gap-2 px-2 py-1 rounded border text-[11px]", colorClass)}
      data-testid={`vs-metric-${m.id}`}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <span className={cn(
          "w-1.5 h-1.5 rounded-full shrink-0",
          m.domain === "VRO" ? "bg-blue-500" : "bg-purple-500"
        )} />
        <span className="truncate font-medium">{m.name}</span>
      </div>
      <span className="font-mono font-semibold shrink-0">{fmtMetric(m)}</span>
    </div>
  );
}

function StreamProjectList({ streamId, projects, emptyText = "No projects in this grouping" }: { streamId: string; projects: StreamProject[]; emptyText?: string }) {
  if (projects.length === 0) {
    return (
      <p className="text-[11px] text-muted-foreground italic px-1 py-1.5" data-testid={`vs-projects-empty-${streamId}`}>
        {emptyText}
      </p>
    );
  }
  return (
    <div className="space-y-1 pt-1.5 border-t border-slate-100" data-testid={`vs-projects-${streamId}`}>
      {projects.map(p => (
        <Link
          key={p.id}
          href={`/project/${p.id}`}
          onClick={(e) => e.stopPropagation()}
          className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-slate-50 group"
          data-testid={`vs-project-link-${p.id}`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] text-slate-700 truncate group-hover:text-slate-900">{p.name}</span>
            {p.aiRelated && <span className="shrink-0 rounded border border-blue-200 bg-blue-50 px-1.5 py-0 text-[9px] font-semibold text-blue-800" data-testid={`vs-project-ai-related-${p.id}`}>AI-related</span>}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <ProjectStatusBadge
              status={p.status}
              showLabel={false}
              className="px-1.5 py-0 text-[9px]"
              data-testid={`vs-project-status-${p.id}`}
            />
            <ExternalLink className="h-2.5 w-2.5 text-slate-300 group-hover:text-slate-500" />
          </div>
        </Link>
      ))}
    </div>
  );
}

function StreamCaseList({ streamId, cases, loading, error, onRetry }: {
  streamId: string;
  cases: LinkedValueCase[];
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
}) {
  return <section className="mt-2 border-t border-slate-100 pt-2" data-testid={`vs-linked-cases-${streamId}`}>
    <div className="flex items-center justify-between gap-2">
      <h5 className="text-[11px] font-semibold text-slate-700">Linked opportunities &amp; Business Cases</h5>
      <span className="text-[10px] text-slate-500">{cases.length}</span>
    </div>
    {loading ? <p className="px-1 py-2 text-[11px] text-slate-500">Loading linked cases…</p> :
      error ? <p role="alert" className="px-1 py-2 text-[11px] text-red-700">Linked cases could not be loaded. <button type="button" className="underline" onClick={event => { event.stopPropagation(); onRetry(); }}>Retry</button></p> :
        cases.length ? <div className="mt-1 space-y-1">
          {cases.map(item => <Link key={item.id} href={item.href} onClick={event => event.stopPropagation()}
            className="flex items-center justify-between gap-2 rounded px-2 py-1.5 hover:bg-slate-50"
            data-testid={`vs-case-link-${item.id}`}>
            <span className="min-w-0"><span className="block truncate text-xs text-slate-700">{item.name}</span><span className="text-[11px] text-slate-500">{item.kind} · {item.stage}</span></span>
            <ExternalLink className="h-2.5 w-2.5 shrink-0 text-slate-400" />
          </Link>)}
        </div> : <p className="px-1 py-2 text-[11px] text-slate-500">No opportunity or Business Case is explicitly linked to this stream’s projects yet.</p>}
  </section>;
}

export function StreamCard({ vs, grouping, widgets = null, emphasizeValue = false, linkedCases = [], valueLinkedProjectIds = [], caseInvestmentsByProjectId, showBusinessCases = false, casesLoading = false, casesError = null, retryCases = () => {} }: {
  vs: ValueStreamCard;
  grouping: Grouping;
  widgets?: string[] | null;
  emphasizeValue?: boolean;
  linkedCases?: LinkedValueCase[];
  valueLinkedProjectIds?: string[];
  caseInvestmentsByProjectId?: ReadonlyMap<string, CaseInvestment>;
  showBusinessCases?: boolean;
  casesLoading?: boolean;
  casesError?: Error | null;
  retryCases?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const company = useCompanyConfig();
  const valueProposition = displayValueProposition(
    vs.name,
    vs.valueProposition,
    vs.description,
    company.id === ALLIANZ_VRO_CONFIG_ID,
  );
  const h = HEALTH_STYLES[vs.health];
  const allMetrics = [...vs.impactedMetrics.vro, ...vs.impactedMetrics.pmo];
  const primaryMetrics = allMetrics.filter(m => m.role === "primary");
  const supportingMetrics = allMetrics.filter(m => m.role === "supporting");
  const groupedProjects = vs.projects?.[grouping] ?? [];
  const valueLinkedIds = new Set(valueLinkedProjectIds);
  const valueLinkedProjects = groupedProjects.filter(project => valueLinkedIds.has(project.id));
  const budgetProjects = showBusinessCases
    ? valueLinkedProjects.map(project => {
      const caseInvestment = caseInvestmentsByProjectId?.get(project.id);
      if (!caseInvestment || normalizeProjectBudget(project).total !== null) return project;
      return { ...project, budgetTotal: caseInvestment.amount, budgetUnit: `${caseInvestment.currency} units` };
    })
    : groupedProjects;
  const showAllDuringLinkLoad = casesLoading || !!casesError;
  const projectsForDisplay = showBusinessCases
    ? showAllDuringLinkLoad ? groupedProjects : valueLinkedProjects
    : groupedProjects;
  const displayedProjectCount = showBusinessCases
    ? showAllDuringLinkLoad ? "—" : valueLinkedProjects.length
    : groupedProjects.length;
  const hiddenProjectCount = showBusinessCases && !showAllDuringLinkLoad
    ? Math.max(0, groupedProjects.length - valueLinkedProjects.length)
    : 0;
  const divisionLabel = valueStreamDivisionLabel(groupedProjects);
  const budgetSummary = showBusinessCases
    ? showAllDuringLinkLoad ? null : aggregateProjectBudgets(budgetProjects, "total")
    : grouping === "theme" ? vs.stats.themeBudgetSummary : vs.stats.budgetSummary;
  const budgetText = showBusinessCases
    ? showAllDuringLinkLoad
      ? "—"
      : valueLinkedProjects.length === 0
        ? `${company.currencySymbol}0`
        : budgetSummary
          ? formatBudgetAggregate(budgetSummary, "total", { compactCurrency: true })
          : "—"
    : budgetSummary
      ? formatBudgetAggregate(budgetSummary, "total", { compactCurrency: true })
      : "Awaiting entry";
  const predictability = grouping === "theme" ? vs.stats.themeAvgPredictability ?? null : vs.stats.avgPredictability;

  const summary = <div className="grid grid-cols-3 gap-1.5 text-center" key="stream-summary" data-testid={`vs-summary-${vs.id}`}>
        <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wide text-slate-500">
            <FolderKanban className="h-2.5 w-2.5" />
            {showBusinessCases ? "Value projects" : "Projects"}
          </div>
          <p className="text-sm font-bold text-slate-800" data-testid={`vs-project-count-${vs.id}`}>{displayedProjectCount}</p>
        </div>
        <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wide text-slate-500">
            <Coins className="h-2.5 w-2.5" />
            {showBusinessCases ? "Value budget" : "Budget"}
          </div>
          <p className="text-xs leading-snug break-words font-semibold text-slate-800" data-testid={`vs-budget-${vs.id}`}>
            {budgetText}
          </p>
        </div>
        <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wide text-slate-500">
            <Activity className="h-2.5 w-2.5" />
            {showBusinessCases ? "Stream pred." : "Pred."}
          </div>
          <p className="text-sm font-bold text-slate-800" data-testid={`vs-predictability-${vs.id}`}>
            {typeof predictability === "number" && Number.isFinite(predictability) ? `${predictability.toFixed(1)}%` : "—"}
          </p>
        </div>
      </div>;
  const drivers = <div className="space-y-1" key="stream-drivers" data-testid={`vs-drivers-${vs.id}`}>
        <p className="text-[10px] uppercase tracking-wide font-semibold text-slate-500 flex items-center gap-1">
          {showBusinessCases ? "Stream signals" : "Key Drivers"}
          <span className="text-slate-400 normal-case font-normal">— computed across assigned project records</span>
        </p>
        <div className="space-y-1">
          {primaryMetrics.map(m => <MetricChip key={m.id} m={m} />)}
        </div>
        {supportingMetrics.length > 0 && (
          <div className="grid grid-cols-2 gap-1 mt-1">
            {supportingMetrics.map(m => <MetricChip key={m.id} m={m} />)}
          </div>
        )}
      </div>;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "p-3 rounded-lg border-2 bg-white space-y-2.5 cursor-pointer transition-shadow hover:shadow-md",
        h.ring
      )}
      onClick={() => setExpanded(v => !v)}
      role="button"
      tabIndex={0}
      onKeyDown={event => {
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          setExpanded(value => !value);
        }
      }}
      aria-expanded={expanded}
      data-testid={`value-stream-${vs.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className={cn("w-2 h-2 rounded-full shrink-0", h.dot)} />
            <h4 className="text-sm font-semibold truncate">{displayValueStreamName(vs.name)}</h4>
            <ChevronDown className={cn("h-3.5 w-3.5 text-slate-400 shrink-0 transition-transform", expanded && "rotate-180")} />
          </div>
          {divisionLabel && (
            <p className="text-[11px] font-medium text-slate-600 break-words" data-testid={`vs-division-scope-${vs.id}`}>
              {divisionLabel}
            </p>
          )}
          {vs.owner && (
            <p className="text-[10px] text-muted-foreground flex items-center gap-1">
              <User className="h-2.5 w-2.5" />
              {vs.owner}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
            <OpsHealthChip valueStreamId={vs.id} name={displayValueStreamName(vs.name)} />
          <Badge variant="outline" className={cn("text-[10px] capitalize gap-1", h.chip)}>
            {h.icon}
            {h.label}
          </Badge>
        </div>
      </div>

      {emphasizeValue && valueProposition && <p className="text-sm leading-relaxed text-slate-600"><strong className="mb-1 block text-xs uppercase tracking-wide text-[#183a56]">Value proposition</strong>{valueProposition}</p>}
      {(widgets ?? ["stream-summary", "stream-drivers"]).map(id => id === "stream-summary" ? summary : id === "stream-drivers" ? drivers : null)}

      <AnimatePresence initial={false}>
        {expanded && vs.projects && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            {showBusinessCases && <StreamCaseList streamId={vs.id} cases={linkedCases} loading={casesLoading} error={casesError} onRetry={retryCases} />}
            <StreamProjectList streamId={vs.id} projects={projectsForDisplay}
              emptyText={showBusinessCases ? "No Business Case-linked projects in this stream yet" : "No projects in this grouping"} />
            {hiddenProjectCount > 0 && <p className="px-2 text-[10px] text-slate-500">{hiddenProjectCount} projects without a Business Case link remain available in Segments and PMO.</p>}
            {showBusinessCases && <Link href={`/dashboard/vro?stream=${encodeURIComponent(vs.id)}`}
              onClick={event => event.stopPropagation()}
              data-testid={`vs-open-agent-${vs.id}`}
              className="mt-2 inline-flex items-center gap-1.5 rounded px-2 py-1.5 text-xs font-semibold text-[#234b66] hover:bg-slate-50">
              Open this stream in VRO Agent <ExternalLink className="h-3 w-3" />
            </Link>}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function ValueStreamsColumn({ layout = "column", showBusinessCases = false }: { layout?: "column" | "grid"; showBusinessCases?: boolean } = {}) {
  const config = useCompanyConfig();
  const resolved = useCompanyConfigResolved();
  const { widgets } = useSectionLayout("value-streams");
  const [selectedGrouping, setGrouping] = useState<Grouping | null>(null);
  const { data, isLoading, isError, error, refetch } = useQuery<DashboardResponse>({
    queryKey: valueStreamsDashboardQueryKey(config.id),
    enabled: resolved,
    queryFn: () => fetchValueStreamsDashboard<DashboardResponse>(config.id),
    staleTime: 30_000,
    refetchInterval: 30000,
  });
  // Some established tenants store stream membership through themes rather
  // than direct assignments. Show the saved links initially, not empty cards.
  const streams = data?.valueStreams ?? [];
  const grouping: Grouping = selectedGrouping ?? (
    streams.some(stream => stream.projects?.division?.length)
      ? "division"
      : streams.some(stream => stream.projects?.theme?.length) ? "theme" : "division"
  );
  const includeBusinessCases = showBusinessCases && config.id === ALLIANZ_VRO_CONFIG_ID;
  const businessCasesQuery = useQuery<{ businessCases: LegacyCaseRef[] }>({
    queryKey: ["value-command-catalog", config.id],
    enabled: resolved && includeBusinessCases,
    queryFn: async () => {
      const response = await tenantFetch("/api/business-cases", { headers: { "x-config-id": config.id } });
      if (!response.ok) throw new Error(`Business Cases request failed (${response.status})`);
      return response.json();
    },
    staleTime: 30000,
  });
  const lifecycleQuery = useQuery<{ cases: LifecycleCaseRef[] }>({
    queryKey: ["value-command-cases", config.id],
    enabled: resolved && includeBusinessCases,
    queryFn: async () => {
      const response = await tenantFetch("/api/business-case-lifecycle", { headers: { "x-config-id": config.id } });
      if (!response.ok) throw new Error(`Opportunity pipeline request failed (${response.status})`);
      return response.json();
    },
    staleTime: 30000,
  });
  const linkedCasesByStream = useMemo(() => {
    const streams = data?.valueStreams ?? [];
    const legacyCases = businessCasesQuery.data?.businessCases ?? [];
    const lifecycleCases = lifecycleQuery.data?.cases ?? [];
    const lifecycleById = new Map(lifecycleCases.map(item => [item.lifecycle.caseId, item.lifecycle]));
    const allProjects = streams.flatMap(stream => [
      ...(stream.projects?.division ?? []),
      ...(stream.projects?.theme ?? []),
    ]).reduce<StreamProject[]>((unique, project) => {
      if (!unique.some(item => item.id === project.id)) unique.push(project);
      return unique;
    }, []);
    const projectIdsByName = new Map<string, string[]>();
    for (const project of allProjects) {
      projectIdsByName.set(project.name, [...(projectIdsByName.get(project.name) ?? []), project.id]);
    }
    const result = new Map<string, LinkedValueCase[]>();
    for (const stream of streams) {
      const streamProjects = stream.projects?.[grouping] ?? [];
      const streamProjectIds = new Set(streamProjects.map(project => project.id));
      const linked = new Map<string, LinkedValueCase>();
      for (const businessCase of legacyCases) {
        const hasExactLink = (businessCase.linkedProjects ?? []).some(reference => {
          if (streamProjectIds.has(reference)) return true;
          const matchingIds = projectIdsByName.get(reference) ?? [];
          return matchingIds.length === 1 && streamProjectIds.has(matchingIds[0]);
        });
        if (!hasExactLink) continue;
        const lifecycle = lifecycleById.get(businessCase.id);
        const opportunity = lifecycle ? isOpportunityRecord(lifecycle) : false;
        linked.set(businessCase.id, {
          id: businessCase.id,
          name: businessCase.name,
          kind: opportunity ? "Opportunity" : "Business Case",
          stage: lifecycle?.stage.replaceAll("-", " ") || businessCase.status || "Saved",
          href: lifecycle
            ? opportunity
              ? `/dashboard?tab=opportunities&case=${encodeURIComponent(businessCase.id)}`
              : `/dashboard?tab=business-cases&view=value-pipeline&case=${encodeURIComponent(businessCase.id)}`
            : `/dashboard?tab=business-cases&case=${encodeURIComponent(businessCase.id)}`,
        });
      }
      for (const item of lifecycleCases) {
        const lifecycle = item.lifecycle;
        const directLink = lifecycle.intake.valueStreamId === stream.id ||
          (!!lifecycle.projectId && streamProjectIds.has(lifecycle.projectId)) ||
          (!!lifecycle.intake.existingProjectId && streamProjectIds.has(lifecycle.intake.existingProjectId));
        if (!directLink || linked.has(lifecycle.caseId)) continue;
        const opportunity = isOpportunityRecord(lifecycle);
        linked.set(lifecycle.caseId, {
          id: lifecycle.caseId,
          name: item.businessCase.name,
          kind: opportunity ? "Opportunity" : "Business Case",
          stage: lifecycle.stage.replaceAll("-", " "),
          href: opportunity
            ? `/dashboard?tab=opportunities&case=${encodeURIComponent(lifecycle.caseId)}`
            : `/dashboard?tab=business-cases&view=value-pipeline&case=${encodeURIComponent(lifecycle.caseId)}`,
        });
      }
      result.set(stream.id, [...linked.values()]);
    }
    return result;
  }, [businessCasesQuery.data, data?.valueStreams, grouping, lifecycleQuery.data]);
  const valueLinkedProjectIdsByStream = useMemo(() => {
    const streams = data?.valueStreams ?? [];
    const legacyCases = businessCasesQuery.data?.businessCases ?? [];
    const lifecycleCases = lifecycleQuery.data?.cases ?? [];
    const result = new Map<string, string[]>();
    for (const stream of streams) {
      const streamProjects = stream.projects?.[grouping] ?? [];
      const streamIds = new Set(streamProjects.map(project => project.id));
      const linkedIds = exactValueTrackedProjectIds(streamProjects, legacyCases);
      for (const item of lifecycleCases) {
        const lifecycle = item.lifecycle;
        for (const projectId of [lifecycle.projectId, lifecycle.intake.existingProjectId]) {
          if (projectId && streamIds.has(projectId)) linkedIds.add(projectId);
        }
      }
      result.set(stream.id, [...linkedIds]);
    }
    return result;
  }, [businessCasesQuery.data, data?.valueStreams, grouping, lifecycleQuery.data]);
  const caseInvestmentsByProjectId = useMemo(() => {
    const streams = data?.valueStreams ?? [];
    const allProjects = streams.flatMap(stream => [
      ...(stream.projects?.division ?? []),
      ...(stream.projects?.theme ?? []),
    ]).reduce<StreamProject[]>((unique, project) => {
      if (!unique.some(item => item.id === project.id)) unique.push(project);
      return unique;
    }, []);
    const projectIds = new Set(allProjects.map(project => project.id));
    const projectIdsByName = new Map<string, string[]>();
    for (const project of allProjects) {
      projectIdsByName.set(project.name, [...(projectIdsByName.get(project.name) ?? []), project.id]);
    }
    const lifecycleCases = lifecycleQuery.data?.cases ?? [];
    const lifecycleById = new Map(lifecycleCases.map(item => [item.businessCase.id, item.lifecycle]));
    const caseRecords = new Map<string, LegacyCaseRef>();
    for (const businessCase of businessCasesQuery.data?.businessCases ?? []) caseRecords.set(businessCase.id, businessCase);
    for (const item of lifecycleCases) caseRecords.set(item.businessCase.id, item.businessCase);
    const candidates = new Map<string, Map<string, CaseInvestment>>();
    for (const [caseId, businessCase] of caseRecords) {
      const lifecycle = lifecycleById.get(caseId);
      if (lifecycle && isOpportunityRecord(lifecycle)) continue;
      const stage = `${businessCase.status ?? ""} ${lifecycle?.stage ?? ""}`;
      if (!/approved|converted/i.test(stage)) continue;
      const investment = parseCaseInvestment(businessCase.investment);
      if (!investment) continue;
      const linkedProjectIds = new Set<string>();
      const references = [
        ...(businessCase.linkedProjects ?? []),
        lifecycle?.projectId ?? "",
        lifecycle?.intake.existingProjectId ?? "",
      ].filter(Boolean);
      for (const reference of references) {
        if (projectIds.has(reference)) linkedProjectIds.add(reference);
        const matchingIds = projectIdsByName.get(reference) ?? [];
        if (matchingIds.length === 1) linkedProjectIds.add(matchingIds[0]);
      }
      if (linkedProjectIds.size !== 1) continue;
      const projectId = [...linkedProjectIds][0];
      const projectCandidates = candidates.get(projectId) ?? new Map<string, CaseInvestment>();
      projectCandidates.set(caseId, investment);
      candidates.set(projectId, projectCandidates);
    }
    return new Map([...candidates]
      .filter(([, projectCases]) => projectCases.size === 1)
      .map(([projectId, projectCases]) => [projectId, [...projectCases.values()][0]]));
  }, [businessCasesQuery.data, data?.valueStreams, lifecycleQuery.data]);
  const casesError = businessCasesQuery.error || lifecycleQuery.error;
  const retryCases = () => { void businessCasesQuery.refetch(); void lifecycleQuery.refetch(); };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 pb-2 border-b border-emerald-200">
        <Layers className="h-4 w-4 text-emerald-600" />
        <h3 className="text-sm font-semibold text-emerald-800">Value Streams</h3>
        <div className="ml-auto flex items-center rounded-md border border-emerald-200 overflow-hidden">
          {(["division", "theme"] as Grouping[]).map(g => (
            <button
              key={g}
              onClick={() => setGrouping(g)}
              className={cn(
                "px-2 py-0.5 text-[10px] font-medium transition-colors",
                grouping === g
                  ? "bg-emerald-600 text-white"
                  : "bg-white text-emerald-700 hover:bg-emerald-50"
              )}
              data-testid={`button-vs-grouping-${g}`}
            >
               {g === "division" ? "By assignment" : "By theme"}
            </button>
          ))}
        </div>
        <SectionLayoutControls section="value-streams" />
      </div>

      {isLoading && (
        <div className="py-8 text-center">
          <Loader2 className="h-5 w-5 mx-auto text-emerald-600 animate-spin mb-2" />
          <p className="text-xs text-muted-foreground">Loading value streams…</p>
        </div>
      )}

      {isError && (
        <div className="p-3 rounded border border-red-200 bg-red-50 text-xs text-red-800">
          <AlertCircle className="h-4 w-4 inline mr-1" />
          {(error as Error)?.message || "Failed to load"}
          <button onClick={() => refetch()} className="ml-2 underline">Retry</button>
        </div>
      )}

      {data && data.valueStreams.length > 0 && (
        <div className={layout === "grid" ? "av-stream-grid" : "space-y-2.5"}>
          {data.valueStreams.map(vs => <StreamCard key={vs.id} vs={vs} grouping={grouping} widgets={widgets} emphasizeValue={layout === "grid"}
            showBusinessCases={includeBusinessCases}
            linkedCases={linkedCasesByStream.get(vs.id) ?? []}
            valueLinkedProjectIds={valueLinkedProjectIdsByStream.get(vs.id) ?? []}
            caseInvestmentsByProjectId={caseInvestmentsByProjectId}
            casesLoading={includeBusinessCases && (businessCasesQuery.isLoading || lifecycleQuery.isLoading)}
            casesError={includeBusinessCases && casesError ? casesError as Error : null}
            retryCases={retryCases} />)}
        </div>
      )}

      {data && data.valueStreams.length === 0 && (
        <div className="p-3 rounded border border-slate-200 bg-slate-50 text-xs text-slate-600 text-center">
          No value streams configured
        </div>
      )}
    </div>
  );
}
