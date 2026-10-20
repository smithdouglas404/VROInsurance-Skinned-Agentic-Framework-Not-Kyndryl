import { useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, ChevronDown, Coins, ExternalLink, FolderKanban, User, XCircle } from "lucide-react";

// Extracted from client/src/components/ValueStreamsColumn.tsx.
// API/router dependencies are replaced with local records and callbacks.
export type SourceStreamMetric = {
  id: string; name: string; value: number | null; target: number | null;
  unit: string; role: "primary" | "supporting"; domain: "VRO" | "PMO";
};
export type SourceStreamProject = {
  id: string; name: string; status: string; divisionName?: string;
  budget?: number; predictability?: number; caseId?: string; caseName?: string;
  opportunityId?: string;
};
export type SourceStreamData = {
  id: string; name: string; owner?: string; health: "green" | "amber" | "red";
  projects: SourceStreamProject[]; metrics: SourceStreamMetric[];
  cases?: { id: string; name: string; status: string }[];
};
export const valuePropositionFor = (name: string) => ({
  "Climate & Resilience Risk Platform": "Reduce climate-related exposure and improve customer resilience through prevention, risk insight and connected servicing.",
  "Property-Casualty Claims-to-Settlement": "Move eligible claims from first notice to settlement with less avoidable effort, while preserving handling quality and decision controls.",
  "Policy servicing": "Resolve policy servicing needs with less customer and handler effort, converting measurable operating improvements into accountable value.",
  "Digital distribution": "Improve broker and partner journeys so distribution capacity translates into better onboarding and customer access.",
  "Resilient underwriting": "Improve risk selection and resilience while maintaining accountable underwriting decisions.",
  "Technology foundations": "Provide reliable, reusable technology capacity that enables business outcomes across the investment portfolio.",
}[name] ?? "Coordinate the linked investments around measurable business outcomes and accountable value delivery.");

const HEALTH_STYLES = {
  green: { dot: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700 border-emerald-200", ring: "border-emerald-300", label: "On Track", icon: <CheckCircle2 className="h-3 w-3" /> },
  amber: { dot: "bg-amber-500", chip: "bg-amber-50 text-amber-700 border-amber-200", ring: "border-amber-300", label: "At Risk", icon: <AlertTriangle className="h-3 w-3" /> },
  red: { dot: "bg-red-500", chip: "bg-red-50 text-red-700 border-red-200", ring: "border-red-300", label: "Critical", icon: <XCircle className="h-3 w-3" /> },
};
const cn = (...classes: (string | false | undefined)[]) => classes.filter(Boolean).join(" ");
const compactMoney = (value: number) => new Intl.NumberFormat("en", { style: "currency", currency: "EUR", notation: "compact", maximumFractionDigits: 1 }).format(value);
const LOWER_IS_BETTER_KEYS = new Set(["dash-cycle-time", "dash-wip-items"]);

function fmtMetric(m: SourceStreamMetric): string {
  if (m.value === null) return "—";
  return `${m.value}${m.unit || ""}`;
}
function metricHealth(m: SourceStreamMetric, lowerIsBetter = false): "good" | "warn" | "bad" {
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
function MetricChip({ m }: { m: SourceStreamMetric }) {
  const h = metricHealth(m, LOWER_IS_BETTER_KEYS.has(m.id));
  const colorClass = h === "good"
    ? "text-emerald-700 bg-emerald-50 border-emerald-200"
    : h === "warn" ? "text-amber-700 bg-amber-50 border-amber-200"
      : "text-red-700 bg-red-50 border-red-200";
  return <div className={cn("flex items-center justify-between gap-2 px-2 py-1 rounded border text-[11px]", colorClass)} data-testid={`vs-metric-${m.id}`}>
    <div className="flex items-center gap-1.5 min-w-0">
      <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", m.domain === "VRO" ? "bg-blue-500" : "bg-purple-500")} />
      <span className="truncate font-medium">{m.name}</span>
    </div>
    <span className="font-mono font-semibold shrink-0">{fmtMetric(m)}</span>
  </div>;
}

export function SourceStreamCard({ vs, openProject, openCase, openOpportunity, openStream }: {
  vs: SourceStreamData; openProject: (id: string) => void;
  openCase: (id: string) => void; openOpportunity?: (id: string) => void;
  openStream?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const h = HEALTH_STYLES[vs.health];
  const groupedProjects = vs.projects;
  const divisionNames = [...new Set(groupedProjects.map(p => p.divisionName).filter(Boolean))];
  const primaryMetrics = vs.metrics.filter(m => m.role === "primary");
  const supportingMetrics = vs.metrics.filter(m => m.role === "supporting");
  const budgets = groupedProjects.filter(p => typeof p.budget === "number" && Number.isFinite(p.budget));
  const totalBudget = budgets.reduce((sum, p) => sum + p.budget!, 0);
  const predictions = groupedProjects.flatMap(p => typeof p.predictability === "number" && Number.isFinite(p.predictability) ? [p.predictability] : []);
  const predictability = predictions.length ? predictions.reduce((a, b) => a + b, 0) / predictions.length : null;
  return <section className={cn("aj-source-stream p-3 rounded-lg border-2 bg-white space-y-2.5 transition-shadow hover:shadow-md", h.ring)} data-testid={`value-stream-${vs.id}`}>
    <div className="flex items-start justify-between gap-2">
      <div className="flex-1 min-w-0">
        <button type="button" className="flex items-center gap-1.5 mb-0.5 text-left" onClick={() => setExpanded(v => !v)} aria-expanded={expanded} aria-controls={`stream-projects-${vs.id}`}>
          <span className={cn("w-2 h-2 rounded-full shrink-0", h.dot)} />
          <h4 className="text-sm font-semibold">{vs.name}</h4>
          <ChevronDown className={cn("h-3.5 w-3.5 text-slate-400 shrink-0 transition-transform", expanded && "rotate-180")} />
        </button>
        {divisionNames.length > 0 && <p className="text-[11px] font-medium text-slate-600 break-words">Division: {divisionNames.join(", ")}</p>}
        {vs.owner && <p className="text-[10px] text-slate-500 flex items-center gap-1"><User className="h-2.5 w-2.5" />{vs.owner}</p>}
      </div>
      <span className={cn("inline-flex items-center rounded border px-2 py-1 text-[10px] gap-1", h.chip)}>{h.icon}{h.label}</span>
    </div>
    <p className="aj-stream-value-proposition"><strong>Value proposition</strong>{valuePropositionFor(vs.name)}</p>
    <div className="grid grid-cols-3 gap-1.5 text-center" data-testid={`vs-summary-${vs.id}`}>
      <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
        <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wide text-slate-500"><FolderKanban className="h-2.5 w-2.5" />Projects</div>
        <p className="text-sm font-bold text-slate-800">{groupedProjects.length}</p>
      </div>
      <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
        <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wide text-slate-500"><Coins className="h-2.5 w-2.5" />Budget</div>
        <p className="text-xs leading-snug break-words font-semibold text-slate-800">{budgets.length ? compactMoney(totalBudget) : "Budget review"}</p>
      </div>
      <div className="p-1.5 rounded bg-slate-50 border border-slate-200">
        <div className="flex items-center justify-center gap-1 text-[9px] uppercase tracking-wide text-slate-500"><Activity className="h-2.5 w-2.5" />Pred.</div>
        <p className="text-sm font-bold text-slate-800">{predictability !== null ? `${predictability.toFixed(1)}%` : "Planning"}</p>
      </div>
    </div>
    {vs.metrics.length > 0 && <div className="space-y-1">
      <p className="text-[10px] uppercase tracking-wide font-semibold text-slate-500">Key Drivers <span className="text-slate-400 normal-case font-normal">— computed from linked project records</span></p>
      <div className="space-y-1">{primaryMetrics.map(m => <MetricChip key={m.id} m={m} />)}</div>
      {supportingMetrics.length > 0 && <div className="grid grid-cols-2 gap-1 mt-1">{supportingMetrics.map(m => <MetricChip key={m.id} m={m} />)}</div>}
    </div>}
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="aj-link" onClick={() => setExpanded(v => !v)} aria-expanded={expanded}>{expanded ? "Hide contributing projects" : "Show contributing projects"}</button>
      <span className="text-xs text-slate-500">{vs.cases?.length ?? 0} business cases</span>
      {openStream && <button type="button" className="aj-link" onClick={openStream}>Explore value stream <ExternalLink size={12} /></button>}
    </div>
    {expanded && <div id={`stream-projects-${vs.id}`} className="space-y-1 pt-1.5 border-t border-slate-100">
      {groupedProjects.map(p => <div key={p.id} className="px-2 py-2 rounded hover:bg-slate-50">
        <button type="button" onClick={() => openProject(p.id)} className="flex w-full items-center justify-between gap-2 text-left">
          <span className="text-[11px] text-slate-700">{p.name}</span>
          <span className="flex items-center gap-1.5 shrink-0"><span className="aj-pill">{p.status}</span><ExternalLink className="h-2.5 w-2.5 text-slate-400" /></span>
        </button>
        {p.caseId && <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
          <button type="button" className="aj-link" onClick={() => openCase(p.caseId!)}>{p.caseName ?? "Business Case"}</button>
          {p.opportunityId && openOpportunity
            ? <button type="button" className="aj-link" onClick={() => openOpportunity(p.opportunityId!)}>Originating opportunity</button>
            : <span className="text-slate-500">Direct business case</span>}
        </div>}
      </div>)}
      {(vs.cases ?? []).map(c => <button key={c.id} type="button" className="flex w-full justify-between gap-2 px-2 py-1 text-left text-xs" onClick={() => openCase(c.id)}><span>{c.name}</span><span>{c.status}</span></button>)}
      {!groupedProjects.length && <p className="px-2 py-2 text-xs text-slate-500">Business cases in this stream are awaiting project authorization.</p>}
    </div>}
  </section>;
}
