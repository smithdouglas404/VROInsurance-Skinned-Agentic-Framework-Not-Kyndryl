// Task #27 — Cross-page AIOps cards reused by FinOps, Planning, and the
// Value Streams column. All three render the same `/api/aiops/cross-page-summary`
// payload so we never duplicate compute logic on the client.

import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Activity, ArrowUpRight, Cpu, Sparkles, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { AiopsCrossPageSummary, AiopsValueStreamHealthChip } from "@shared/schema";
import { HandoffBadges } from "@/components/aiops/HandoffBadges";

function fmtUsd(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${Math.round(n / 1000)}k`;
  return `$${n}`;
}

function useAiopsCrossPage() {
  return useQuery<AiopsCrossPageSummary>({
    queryKey: ["aiops", "cross-page-summary"],
    queryFn: async () => {
      const r = await fetch("/api/aiops/cross-page-summary");
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    },
    staleTime: 30_000,
  });
}

// ── FinOps card ─────────────────────────────────────────────────────────────
export function InfrastructureOptimizationCard() {
  const { data, isLoading, isError } = useAiopsCrossPage();
  const callouts = data?.infrastructureOptimization.callouts ?? [];
  const savings = data?.infrastructureOptimization.estimatedMonthlySavingsUsd ?? 0;

  return (
    <Card className="border-2 border-[var(--color-brand-secondary)]/30" data-testid="card-aiops-infra-optimization">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[var(--color-brand-secondary)]" />
            Infrastructure Optimization
          </CardTitle>
          <Link
            href="/aiops-observability"
            className="text-[10px] text-muted-foreground hover:text-[var(--color-brand-primary)] flex items-center gap-1"
            data-testid="link-aiops-from-finops"
          >
            View all <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
        <p className="text-[11px] text-muted-foreground">
          AIOps-recommended scale changes — projected monthly savings{" "}
          <span className="font-mono font-semibold text-emerald-700" data-testid="text-aiops-finops-savings">
            {fmtUsd(savings)}
          </span>
        </p>
      </CardHeader>
      <CardContent className="space-y-1.5 pt-1">
        {isLoading && <div className="text-[11px] text-muted-foreground py-3">Loading…</div>}
        {isError && <div className="text-[11px] text-red-700 py-3">Failed to load</div>}
        {data && callouts.length === 0 && (
          <div className="text-[11px] text-muted-foreground py-3" data-testid="empty-aiops-finops">
            No optimization opportunities detected.{" "}
            <Link href="/operational-health" className="underline">Seed observability data</Link>
          </div>
        )}
        {callouts.slice(0, 5).map((c) => (
          <div
            key={c.serviceId}
            className="text-[11px] p-2 rounded border border-slate-200 bg-slate-50 action-highlight-target"
            data-testid={`row-aiops-callout-${c.serviceId}`}
            data-action-ids={c.triggeredAgentActions?.map(a => a.actionId).join(' ') || undefined}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-medium text-slate-800 truncate">{c.serviceName}</div>
                <div className="text-slate-500 truncate">{c.rationale}</div>
              </div>
              <div className="text-right shrink-0">
                <Badge variant="outline" className={cn(
                  "text-[9px] capitalize",
                  c.recommendation === "scale-down" && "bg-emerald-50 text-emerald-700 border-emerald-200",
                  c.recommendation === "scale-up" && "bg-amber-50 text-amber-700 border-amber-200",
                  c.recommendation === "hold" && "bg-slate-100 text-slate-600 border-slate-200",
                )}>
                  {c.recommendation}
                </Badge>
                <div className={cn(
                  "font-mono font-semibold mt-0.5",
                  c.estimatedMonthlySavingsUsd >= 0 ? "text-emerald-700" : "text-amber-700"
                )}>
                  {c.estimatedMonthlySavingsUsd >= 0 ? "+" : ""}{fmtUsd(c.estimatedMonthlySavingsUsd)}/mo
                </div>
              </div>
            </div>
            <HandoffBadges actions={c.triggeredAgentActions} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// ── Planning card ───────────────────────────────────────────────────────────
export function ProactiveAdjustmentsCard() {
  const { data, isLoading, isError } = useAiopsCrossPage();
  const adjustments = data?.proactiveAdjustments.adjustments ?? [];

  return (
    <Card className="border-2 border-[var(--color-util-purple)]/30" data-testid="card-aiops-proactive-adjustments">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--color-util-purple)]" />
            Proactive Adjustments
          </CardTitle>
          <Link
            href="/aiops-observability"
            className="text-[10px] text-muted-foreground hover:text-[var(--color-brand-primary)] flex items-center gap-1"
            data-testid="link-aiops-from-planning"
          >
            View all <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
        <p className="text-[11px] text-muted-foreground">
          AIOps-recommended scope/resource/schedule changes for in-flight work
        </p>
      </CardHeader>
      <CardContent className="space-y-1.5 pt-1">
        {isLoading && <div className="text-[11px] text-muted-foreground py-3">Loading…</div>}
        {isError && <div className="text-[11px] text-red-700 py-3">Failed to load</div>}
        {data && adjustments.length === 0 && (
          <div className="text-[11px] text-muted-foreground py-3" data-testid="empty-aiops-planning">
            No proactive adjustments queued.
          </div>
        )}
        {adjustments.slice(0, 5).map((a) => (
          <div
            key={a.id}
            className="text-[11px] p-2 rounded border border-slate-200 bg-slate-50 action-highlight-target"
            data-testid={`row-aiops-adjustment-${a.id}`}
            data-action-ids={a.triggeredAgentActions?.map(x => x.actionId).join(' ') || undefined}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="font-medium text-slate-800 truncate flex-1">{a.title}</div>
              <Badge variant="outline" className="text-[9px] capitalize bg-purple-50 text-purple-700 border-purple-200 shrink-0">
                {a.kind.replace("-", " ")}
              </Badge>
            </div>
            <div className="text-slate-500 mt-0.5">{a.rationale}</div>
            <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
              <AlertTriangle className="h-3 w-3" />
              {a.triggeringSignal}
            </div>
            <HandoffBadges actions={a.triggeredAgentActions} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// ── Ops Health chip used inside ValueStreamsColumn ──────────────────────────
const CHIP_STYLES: Record<AiopsValueStreamHealthChip["health"], string> = {
  green: "bg-emerald-50 text-emerald-700 border-emerald-200",
  amber: "bg-amber-50 text-amber-700 border-amber-200",
  red:   "bg-red-50 text-red-700 border-red-200",
};

export function OpsHealthChip({ valueStreamId, name }: { valueStreamId: string; name: string }) {
  const { data } = useAiopsCrossPage();
  // Match by id first, fall back to a name match so the chip works even when
  // the dashboard uses synthetic value-stream ids that don't match the catalog.
  const chip = data?.valueStreamHealth.find(c =>
    c.valueStreamId === valueStreamId || c.name.toLowerCase() === name.toLowerCase()
  );
  if (!chip) return null;
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            href="/aiops-observability"
            className={cn(
              "inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-medium",
              CHIP_STYLES[chip.health],
            )}
            data-testid={`chip-ops-health-${valueStreamId}`}
          >
            <Activity className="h-2.5 w-2.5" />
            Ops {chip.health.toUpperCase()}
          </Link>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs">
          <p className="text-xs">{chip.signal}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
