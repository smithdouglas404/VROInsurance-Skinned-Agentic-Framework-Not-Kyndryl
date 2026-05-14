import { type JSX } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Layers, Loader2, AlertCircle, CheckCircle2, AlertTriangle, XCircle, User, FolderKanban, Coins, Activity } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/formatters";
import { OpsHealthChip } from "@/components/aiops/AiopsCrossPageCards";

interface ImpactedMetric {
  id: string;
  name: string;
  value: number | null;
  target: number | null;
  unit: string;
  role: "primary" | "supporting";
  domain: "VRO" | "PMO";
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
    totalBudgetMillions: number;
    burnPct: number;
    avgPredictability: number | null;
    avgFlow: number | null;
    atRiskCount: number;
    onTrackCount: number;
  };
  impactedMetrics: { vro: ImpactedMetric[]; pmo: ImpactedMetric[] };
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

function fmtBudget(m: number): string {
  return formatMoney(Number(m) || 0);
}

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

function StreamCard({ vs }: { vs: ValueStreamCard }) {
  const h = HEALTH_STYLES[vs.health];
  const allMetrics = [...vs.impactedMetrics.vro, ...vs.impactedMetrics.pmo];
  const primaryMetrics = allMetrics.filter(m => m.role === "primary");
  const supportingMetrics = allMetrics.filter(m => m.role === "supporting");

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "p-3 rounded-lg border-2 bg-white space-y-2.5",
        h.ring
      )}
      data-testid={`value-stream-${vs.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className={cn("w-2 h-2 rounded-full shrink-0", h.dot)} />
            <h4 className="text-sm font-semibold truncate">{vs.name}</h4>
          </div>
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
            {h.label}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5 text-center">
        <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wide text-slate-500">
            <FolderKanban className="h-2.5 w-2.5" />
            Projects
          </div>
          <p className="text-sm font-bold text-slate-800">{vs.stats.projectCount}</p>
        </div>
        <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wide text-slate-500">
            <Coins className="h-2.5 w-2.5" />
            Budget
          </div>
          <p className="text-sm font-bold text-slate-800">{fmtBudget(vs.stats.totalBudgetMillions)}</p>
        </div>
        <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wide text-slate-500">
            <Activity className="h-2.5 w-2.5" />
            Pred.
          </div>
          <p className="text-sm font-bold text-slate-800">
            {vs.stats.avgPredictability !== null ? `${vs.stats.avgPredictability}%` : "—"}
          </p>
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-[10px] uppercase tracking-wide font-semibold text-slate-500 flex items-center gap-1">
          Key Drivers
          <span className="text-slate-400 normal-case font-normal">— metrics impacting this stream</span>
        </p>
        <div className="space-y-1">
          {primaryMetrics.map(m => <MetricChip key={m.id} m={m} />)}
        </div>
        {supportingMetrics.length > 0 && (
          <div className="grid grid-cols-2 gap-1 mt-1">
            {supportingMetrics.map(m => <MetricChip key={m.id} m={m} />)}
          </div>
        )}
      </div>
    </motion.div>
  );
}

export function ValueStreamsColumn() {
  const { data, isLoading, isError, error, refetch } = useQuery<DashboardResponse>({
    queryKey: ["value-streams-dashboard"],
    queryFn: async () => {
      const r = await fetch("/api/value-streams/dashboard");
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
        <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200">
          Annual Report
        </Badge>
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
        <>
          <div className="space-y-2.5">
            {data.valueStreams.map(vs => <StreamCard key={vs.id} vs={vs} />)}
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
