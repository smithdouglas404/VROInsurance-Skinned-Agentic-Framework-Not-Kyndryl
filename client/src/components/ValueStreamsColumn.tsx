import { type JSX, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import { Layers, Loader2, AlertCircle, CheckCircle2, AlertTriangle, XCircle, User, FolderKanban, Coins, Activity, ChevronDown, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatBudgetAggregate, type aggregateProjectBudgets } from "@shared/projectBudget";
import { valueStreamDivisionLabel } from "@shared/valueStreamScope";
import { OpsHealthChip } from "@/components/aiops/AiopsCrossPageCards";
import { ProjectStatusBadge } from "@/components/ProjectStatusBadge";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { useSectionLayout } from "@/hooks/useSectionLayout";
import { SectionLayoutControls } from "@/components/SectionLayoutControls";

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
  evidenceStatus?: "modeled" | "unverified";
  evidenceLabel?: string;
  isModeledPlanningExample?: boolean;
  streamAssociationEvidence?: "verified" | "modeled" | "unverified";
}

type Grouping = "division" | "theme";

interface ValueStreamCard {
  id: string;
  name: string;
  type: string;
  owner: string | null;
  description: string | null;
  valueProposition: string | null;
  health: "green" | "amber" | "red";
  signalEvidenceStatus?: "modeled" | "unverified" | "mixed" | "not_assessed";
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
  return `${m.value}${m.unit || ""}`;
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

function StreamProjectList({ streamId, projects }: { streamId: string; projects: StreamProject[] }) {
  if (projects.length === 0) {
    return (
      <p className="text-[11px] text-muted-foreground italic px-1 py-1.5" data-testid={`vs-projects-empty-${streamId}`}>
        No projects in this grouping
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
            <span
              className={cn(
                "text-[9px] font-semibold uppercase tracking-wide rounded px-1 py-0.5 shrink-0 border",
                (p.evidenceStatus === "modeled" || p.isModeledPlanningExample)
                  ? "text-amber-800 bg-amber-50 border-amber-200"
                  : "text-slate-700 bg-slate-50 border-slate-300",
              )}
              title={(p.evidenceStatus === "modeled" || p.isModeledPlanningExample)
                ? "Explicitly marked as a modeled planning example; not a company-reported project."
                : "No reviewed source evidence is attached to this project record."}
            >
              {p.evidenceLabel ?? ((p.evidenceStatus === "modeled" || p.isModeledPlanningExample) ? "Modeled" : "Unverified")}
            </span>
            <span
              className={cn(
                "text-[9px] font-semibold uppercase tracking-wide rounded px-1 py-0.5 shrink-0 border",
                p.streamAssociationEvidence === "verified"
                  ? "text-emerald-800 bg-emerald-50 border-emerald-200"
                  : p.streamAssociationEvidence === "modeled"
                    ? "text-indigo-800 bg-indigo-50 border-indigo-200"
                    : "text-slate-700 bg-slate-50 border-slate-300",
              )}
              title={p.streamAssociationEvidence === "verified"
                ? "A source-backed project-to-value-stream association is recorded."
                : p.streamAssociationEvidence === "modeled"
                  ? "This project appears through a modeled thematic match, not a reported value-stream association."
                  : "No source evidence confirms this project-to-value-stream association."}
            >
              {p.streamAssociationEvidence === "verified"
                ? "Link verified"
                : p.streamAssociationEvidence === "modeled"
                  ? "Modeled match"
                  : "Link unverified"}
            </span>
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

export function StreamCard({ vs, grouping, widgets = null }: { vs: ValueStreamCard; grouping: Grouping; widgets?: string[] | null }) {
  const [expanded, setExpanded] = useState(false);
  const h = HEALTH_STYLES[vs.health];
  const allMetrics = [...vs.impactedMetrics.vro, ...vs.impactedMetrics.pmo];
  const primaryMetrics = allMetrics.filter(m => m.role === "primary");
  const supportingMetrics = allMetrics.filter(m => m.role === "supporting");
  const groupedProjects = vs.projects?.[grouping] ?? [];
  const divisionLabel = valueStreamDivisionLabel(groupedProjects);
  const modeledProjectCount = groupedProjects.filter(project =>
    project.evidenceStatus === "modeled" || project.isModeledPlanningExample).length;
  const unverifiedProjectCount = groupedProjects.filter(project =>
    project.evidenceStatus !== "modeled" && !project.isModeledPlanningExample).length;
  const verifiedAssociationCount = groupedProjects.filter(project =>
    project.streamAssociationEvidence === "verified").length;
  const modeledAssociationCount = groupedProjects.filter(project =>
    project.streamAssociationEvidence === "modeled").length;
  const unverifiedAssociationCount = groupedProjects.filter(project =>
    project.streamAssociationEvidence !== "verified" && project.streamAssociationEvidence !== "modeled").length;
  const budgetSummary = grouping === "theme" ? vs.stats.themeBudgetSummary : vs.stats.budgetSummary;
  const predictability = grouping === "theme" ? vs.stats.themeAvgPredictability ?? null : vs.stats.avgPredictability;

  const summary = <div className="grid grid-cols-3 gap-1.5 text-center" key="stream-summary" data-testid={`vs-summary-${vs.id}`}>
        <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wide text-slate-500">
            <FolderKanban className="h-2.5 w-2.5" />
            Verified links
          </div>
          <p className="text-sm font-bold text-slate-800" data-testid={`vs-project-count-${vs.id}`}>{verifiedAssociationCount}</p>
        </div>
        <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wide text-slate-500">
            <Coins className="h-2.5 w-2.5" />
            Budget
          </div>
          <p className="text-xs leading-snug break-words font-semibold text-slate-800" data-testid={`vs-budget-${vs.id}`}>
            {budgetSummary ? formatBudgetAggregate(budgetSummary, "total", { compactCurrency: true }) : "Not recorded"}
          </p>
        </div>
        <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wide text-slate-500">
            <Activity className="h-2.5 w-2.5" />
            Pred.
          </div>
          <p className="text-sm font-bold text-slate-800" data-testid={`vs-predictability-${vs.id}`}>
            {typeof predictability === "number" && Number.isFinite(predictability) ? `${predictability.toFixed(1)}%` : "—"}
          </p>
        </div>
      </div>;
  const drivers = <div className="space-y-1" key="stream-drivers" data-testid={`vs-drivers-${vs.id}`}>
        <p className="text-[10px] uppercase tracking-wide font-semibold text-slate-500 flex items-center gap-1">
          Key Drivers
          <span className="text-slate-400 normal-case font-normal">— computed from linked project records</span>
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
      aria-expanded={expanded}
      data-testid={`value-stream-${vs.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className={cn("w-2 h-2 rounded-full shrink-0", h.dot)} />
            <h4 className="text-sm font-semibold truncate">{vs.name}</h4>
            <ChevronDown className={cn("h-3.5 w-3.5 text-slate-400 shrink-0 transition-transform", expanded && "rotate-180")} />
          </div>
          {divisionLabel && (
            <p className="text-[11px] font-medium text-slate-600 break-words" data-testid={`vs-division-scope-${vs.id}`}>
              {divisionLabel}
            </p>
          )}
          {modeledProjectCount > 0 && (
            <p className="text-[10px] text-amber-800" data-testid={`vs-modeled-projects-${vs.id}`}>
              {modeledProjectCount} of {groupedProjects.length} linked projects are modeled planning examples, not reported actuals.
            </p>
          )}
          {unverifiedProjectCount > 0 && (
            <p className="text-[10px] text-slate-600" data-testid={`vs-unverified-projects-${vs.id}`}>
              {unverifiedProjectCount} linked projects have no reviewed source evidence attached.
            </p>
          )}
          {modeledAssociationCount > 0 && (
            <p className="text-[10px] text-indigo-800" data-testid={`vs-modeled-associations-${vs.id}`}>
              {modeledAssociationCount} projects appear here through modeled theme matching, not reported stream associations.
            </p>
          )}
          {unverifiedAssociationCount > 0 && (
            <p className="text-[10px] text-slate-700" data-testid={`vs-unverified-associations-${vs.id}`}>
              {unverifiedAssociationCount} linked project {unverifiedAssociationCount === 1 ? "row has" : "rows have"} no source evidence for this value-stream association.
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
          <OpsHealthChip valueStreamId={vs.id} name={vs.name} />
          <Badge variant="outline" className={cn("text-[10px] capitalize gap-1", h.chip)}>
            {h.icon}
            {vs.signalEvidenceStatus === "modeled"
              ? `Modeled signal · ${h.label}`
              : vs.signalEvidenceStatus === "mixed"
                ? `Mixed evidence · ${h.label}`
                : vs.signalEvidenceStatus === "not_assessed"
                  ? "Unassessed"
                  : `Unverified signal · ${h.label}`}
          </Badge>
        </div>
      </div>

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
            <StreamProjectList streamId={vs.id} projects={groupedProjects} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function ValueStreamsColumn() {
  const config = useCompanyConfig();
  const resolved = useCompanyConfigResolved();
  const { widgets } = useSectionLayout("value-streams");
  const [grouping, setGrouping] = useState<Grouping>("division");
  const { data, isLoading, isError, error, refetch } = useQuery<DashboardResponse>({
    queryKey: ["value-streams-dashboard", config.id, "group-predictability-v3-scopes"],
    enabled: resolved,
    queryFn: async () => {
      const r = await tenantFetch("/api/value-streams/dashboard", { headers: { "x-config-id": config.id } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    },
    refetchInterval: 30000,
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 pb-2 border-b border-emerald-200">
        <Layers className="h-4 w-4 text-emerald-600" />
        <h3 className="text-sm font-semibold text-emerald-800">Value Streams</h3>
        <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-700 border-slate-300">
          Stored project links
        </Badge>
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
              {g === "division" ? "By division" : "By theme"}
            </button>
          ))}
        </div>
        <SectionLayoutControls section="value-streams" />
      </div>
      <p className="text-[10px] leading-snug text-slate-600" data-testid="value-stream-evidence-note">
        Verified links count only source-supported project-to-stream associations. Modeled and unverified rows remain visible with separate project and association labels.
        {grouping === "theme" && " Theme grouping is a modeled keyword match."}
      </p>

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
        <>
          <div className="space-y-2.5">
            {data.valueStreams.map(vs => <StreamCard key={vs.id} vs={vs} grouping={grouping} widgets={widgets} />)}
          </div>
          <p className="text-[9px] text-muted-foreground italic pt-1">
            Source: {data.source}
          </p>
        </>
      )}

      {data && data.valueStreams.length === 0 && (
        <div className="p-3 rounded border border-slate-200 bg-slate-50 text-xs text-slate-600 text-center">
          No value streams configured
        </div>
      )}
    </div>
  );
}
