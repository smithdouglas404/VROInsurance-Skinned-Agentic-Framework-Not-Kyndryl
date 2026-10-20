import type { ReactNode } from "react";
import { Activity, BarChart3, Brain, Briefcase, Building2, Clock, DollarSign, Shield, TrendingUp, Users } from "lucide-react";
import "./_source-case-widgets.css";

// Presentation extracted from client/src/components/BusinessCaseAssessment.tsx:
// business-case grid/card and selected-case panel. API/company contexts are
// replaced with explicit parent props; all decisions remain in the parent flow.
export type SourceCaseCardData = {
  id: string; name: string; description: string; status: string; division: string;
  score: number | null; scoreLabel: string; investment: string; roi: string;
  npv: string; payback: string; irr: string; risk: string;
  weightedScore: number | null; metCount: number; totalCount: number;
  votes: { approvals: number; defers: number; rejects: number; pending: number };
  operationalRisk?: { verdict: "redesign" | "re-evaluate" | "proceed"; score: number };
};
const statusColor = (status: string) => {
  switch (status.toLowerCase()) {
    case "approved": return "bg-green-500 text-white";
    case "review": case "executive review": case "funding review": return "bg-amber-500 text-white";
    case "draft": return "bg-blue-500 text-white";
    case "rejected": case "funding rejected": return "bg-red-500 text-white";
    case "deferred": case "funding returned": return "bg-purple-500 text-white";
    default: return "bg-gray-500 text-white";
  }
};
const riskColor = (risk: string) => ({ low: "text-green-600 bg-green-50", medium: "text-amber-600 bg-amber-50", high: "text-red-600 bg-red-50", critical: "text-red-700 bg-red-100" }[risk.toLowerCase()] ?? "text-gray-600 bg-gray-50");
const scoreColor = (score: number) => score >= 80 ? "var(--color-brand-secondary)" : score >= 60 ? "var(--color-semantic-warning-amber)" : "var(--color-brand-accent)";
const Badge = ({ className = "", children }: { className?: string; children: ReactNode }) => <span className={`source-case-badge ${className}`}>{children}</span>;

export function SourceCaseWidget({ item: bc, selected, onOpen, children }: {
  item: SourceCaseCardData; selected?: boolean; onOpen: () => void; children?: ReactNode;
}) {
  const gng = bc, stk = bc.votes;
  return <article className="source-case-widget" data-testid={`card-business-case-${bc.id}`}>
    <button type="button" className={`source-case-widget-button border-2 transition-all h-full ${selected ? "border-[var(--color-brand-primary)] shadow-lg" : "border-transparent hover:border-gray-200"}`} onClick={onOpen} aria-label={`Open Business Case: ${bc.name}`}>
      <div className="p-4">
        <div className="flex items-start justify-between mb-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 mb-1 flex-wrap">
              <Badge className={`${statusColor(bc.status)} text-xs`}>{bc.status.toUpperCase()}</Badge>
              <Badge className="source-case-outline text-xs">{bc.division}</Badge>
            </div>
            <h3 className="font-semibold text-sm leading-tight">{bc.name}</h3>
          </div>
          {bc.score !== null && <div className="text-right ml-2">
            <div className="text-2xl font-bold" style={{ color: scoreColor(bc.score) }}>{bc.score}</div>
            <div className="text-[10px] text-muted-foreground">{bc.scoreLabel}</div>
          </div>}
        </div>
        <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{bc.description}</p>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 mb-3 text-xs">
          <div className="flex items-center gap-1"><DollarSign size={12} className="text-muted-foreground shrink-0" /><span className="font-medium">{bc.investment}</span></div>
          <div className="flex items-center gap-1"><TrendingUp size={12} className="text-green-600 shrink-0" /><span>ROI: {bc.roi}</span></div>
          <div className="flex items-center gap-1"><BarChart3 size={12} className="text-blue-600 shrink-0" /><span>NPV {bc.npv}</span></div>
          <div className="flex items-center gap-1"><Clock size={12} className="text-muted-foreground shrink-0" /><span>Payback: {bc.payback}</span></div>
        </div>
        <div className="flex items-center justify-between mb-2 flex-wrap gap-1">
          <div className="flex items-center gap-1 flex-wrap">
            <Badge className={`${riskColor(bc.risk)} text-xs`}><Shield size={10} className="mr-1" />{bc.risk} risk</Badge>
            {bc.operationalRisk && <Badge className={`text-xs ${bc.operationalRisk.verdict === "redesign" ? "bg-red-100 text-red-700" : bc.operationalRisk.verdict === "re-evaluate" ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"}`}><Activity size={10} className="mr-1" />OpRisk: {bc.operationalRisk.verdict} · {bc.operationalRisk.score}</Badge>}
          </div><div className="text-[10px] text-muted-foreground">IRR: {bc.irr}</div>
        </div>
        <div className="flex items-center justify-between pt-2 border-t text-[10px]">
          <span className={`font-medium ${gng.weightedScore === null ? "text-muted-foreground" : gng.weightedScore >= 75 ? "text-green-600" : gng.weightedScore >= 50 ? "text-amber-600" : "text-red-600"}`}>Go/No-Go: {gng.metCount}/{gng.totalCount}</span>
          <div className="flex items-center gap-1.5"><span className="text-green-600">{stk.approvals}</span><span className="text-amber-600">{stk.defers}</span><span className="text-red-600">{stk.rejects}</span><span className="text-gray-400">{stk.pending}</span><Users size={10} className="text-muted-foreground" /></div>
        </div>
      </div>
    </button>
    {children && <div className="source-case-widget-links">{children}</div>}
  </article>;
}

export function SourceCasePanel({ name, description, sponsor, division, strategicAlignment, onClose, children }: {
  name: string; description: string; sponsor: string; division: string;
  strategicAlignment?: string; onClose?: () => void; children: ReactNode;
}) {
  return <section className="source-case-panel border-[var(--color-brand-primary)] border-2">
    <header className="source-case-panel-header pb-2">
      <div className="flex items-center justify-between gap-3"><div>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Brain className="text-[var(--color-brand-primary)]" size={24} />{name}</h2>
        <p className="text-sm text-muted-foreground mt-1">{description}</p>
        <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground flex-wrap">
          <Briefcase size={12} />Sponsor: {sponsor}<span className="mx-1">|</span><Building2 size={12} />{division}
          {strategicAlignment && <><span className="mx-1">|</span>Strategic Alignment: <span className="font-medium text-foreground">{strategicAlignment}</span></>}
        </div>
      </div>{onClose && <button type="button" className="source-case-close" onClick={onClose} aria-label="Close Business Case detail">x</button>}</div>
    </header>
    <div className="source-case-panel-content">{children}</div>
  </section>;
}
