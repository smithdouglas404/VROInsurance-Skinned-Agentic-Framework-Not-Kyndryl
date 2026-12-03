import { useAllianzDemo } from "@/lib/useAllianzDemo";
import { SavedTenantRecords } from "@/components/SavedTenantRecords";
// Task #27 — AIOps & Observability hub.
//
// Four sections mapped 1:1 to the briefing:
//   1. Optimized Resource Allocation — utilization heatmap + scaling callouts
//      + Team Efficiency trend.
//   2. Automated Task Management & Real-Time Insights — automation list +
//      service health board.
//   3. Value Management — Efficiency / Decisions / Incident Resolution /
//      Strategic Alignment (VSM) sub-cards.
//   4. Challenges & Governance — Data Quality / Skill Gap / Cultural Shift /
//      Tool Sprawl tiles.
//
// All data via `/api/aiops/*` endpoints (tenant-scoped server-side via
// `getRequestConfigId`). Charts use Recharts; brand colors come from CSS
// custom properties on `:root` in `client/src/index.css`.

import { useEffect, useState } from "react";
import { useIsFetching, useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  Activity, Cpu, Bot, Layers, ShieldAlert, Gauge, Sparkles, ArrowUpRight, ArrowLeft,
  TrendingUp, TrendingDown, AlertCircle, Database, Users, RefreshCw, Wrench,
} from "lucide-react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip as RTooltip, CartesianGrid,
  AreaChart, Area, BarChart, Bar,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { AgentSidebar, MobileMenuButton } from "@/components/AgentSidebar";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { CompanyLogo } from "@/components/CompanyLogo";
import { cn } from "@/lib/utils";
import { tenantFetch } from "@/lib/queryClient";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import type { DataLineage, TenantDataAudit } from "@shared/dataLineage";
import type {
  AiopsResourceAllocation, AiopsAutomation, AiopsValueManagement, AiopsGovernance,
  AiopsUtilizationCell, AiopsGovernanceTile,
} from "@shared/schema";
import { HandoffBadges } from "@/components/aiops/HandoffBadges";
import { formatFinitePercent } from "@/lib/formatters";
import { ResourceAllocationSummary, formatAllocationUsd } from "@/components/aiops/ResourceAllocationSummary";
import { DataLineagePanel } from "@/components/aiops/DataLineagePanel";

function fmtUsd(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${Math.round(n / 1000)}k`;
  return `$${n}`;
}
function fmtPct(n: number, digits = 0): string {
  if (!Number.isFinite(n)) return "—";
  return `${n.toFixed(digits)}%`;
}

function useAiops<T>(path: string, key: string) {
  const config = useCompanyConfig();
  const resolved = useCompanyConfigResolved();
  return useQuery<T>({
    queryKey: ["aiops", config.id, key],
    enabled: resolved,
    queryFn: async () => {
      const r = await tenantFetch(`/api/aiops/${path}`, { headers: { "x-config-id": config.id } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    },
    staleTime: 30_000,
  });
}

// ──────────────────────────────────────────────────────────────────────────
// Agent attribution — every AIOps section feeds one or more specialized
// agents per the Agentic PPM solution brief. We surface those links right
// in the section header so users can see the value chain at a glance.
// ──────────────────────────────────────────────────────────────────────────
type SpecializedAgent =
  | { id: 'pmo';      label: 'PMO Agent';                href: '/dashboard/pmo' }
  | { id: 'tmo';      label: 'TMO Agent';                href: '/dashboard/tmo' }
  | { id: 'finops';   label: 'FinOps Agent';             href: '/dashboard/finops' }
  | { id: 'okr';      label: 'OKR Agent';                href: '/dashboard/okr' }
  | { id: 'vro';      label: 'VRO Agent';                href: '/vro-framework' }
  | { id: 'ocm';      label: 'OCM Agent';                href: '/dashboard/ocm' }
  | { id: 'gov';      label: 'Governance Agent';         href: '/dashboard/governance' }
  | { id: 'planning'; label: 'Strategic Planning Agent'; href: '/dashboard/planning' }
  | { id: 'risk';     label: 'Risk Agent';               href: '/dashboard/risk' };

const AGENT_REGISTRY: Record<string, SpecializedAgent> = {
  pmo:      { id: 'pmo',      label: 'PMO Agent',                href: '/dashboard/pmo' },
  tmo:      { id: 'tmo',      label: 'TMO Agent',                href: '/dashboard/tmo' },
  finops:   { id: 'finops',   label: 'FinOps Agent',             href: '/dashboard/finops' },
  okr:      { id: 'okr',      label: 'OKR Agent',                href: '/dashboard/okr' },
  vro:      { id: 'vro',      label: 'VRO Agent',                href: '/vro-framework' },
  ocm:      { id: 'ocm',      label: 'OCM Agent',                href: '/dashboard/ocm' },
  gov:      { id: 'gov',      label: 'Governance Agent',         href: '/dashboard/governance' },
  planning: { id: 'planning', label: 'Strategic Planning Agent', href: '/dashboard/planning' },
  risk:     { id: 'risk',     label: 'Risk Agent',               href: '/dashboard/risk' },
};

function AgentBadges({ agentIds, label = "Feeds" }: { agentIds: Array<keyof typeof AGENT_REGISTRY>; label?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1 mt-1">
      <span className="text-[10px] uppercase tracking-wide text-slate-400">{label}:</span>
      {agentIds.map(id => {
        const agent = AGENT_REGISTRY[id];
        if (!agent) return null;
        return (
          <Link
            key={id}
            href={agent.href}
            className="text-[10px] px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 hover:border-[var(--color-brand-primary)] hover:text-[var(--color-brand-primary)] text-slate-600"
            data-testid={`agent-badge-${id}`}
          >
            {agent.label}
          </Link>
        );
      })}
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  const seedNow = async () => {
    try {
      const res = await tenantFetch('/api/observability/seed', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      if (res.ok) window.location.reload();
    } catch {
      // user can still navigate to operational-health
    }
  };
  return (
    <div className="text-center py-8 text-sm text-muted-foreground" data-testid="empty-state">
      <p className="mb-2">{message}</p>
      <Button
        size="sm"
        variant="default"
        onClick={seedNow}
        className="mr-2"
        data-testid="button-seed-observability"
      >
        Seed observability data
      </Button>
      <Link href="/operational-health" className="text-[var(--color-brand-primary)] underline text-xs">
        Open Operational Health →
      </Link>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Section 1 — Optimized Resource Allocation
// ──────────────────────────────────────────────────────────────────────────
function utilizationColor(pct: number): string {
  if (pct >= 80) return "bg-red-500/80";
  if (pct >= 60) return "bg-amber-500/80";
  if (pct >= 30) return "bg-emerald-500/80";
  return "bg-slate-300";
}

function displayAIOpsMetric(
  value: number | null | undefined,
  allianzDemo: boolean,
  fallback: number,
  format: (value: number) => string,
) {
  if (value != null && Number.isFinite(value)) return format(value);
  return allianzDemo ? format(fallback) : "Not measured";
}

function HeatmapCell({ cell, allianzDemo = false }: { cell: AiopsUtilizationCell; allianzDemo?: boolean }) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            href={cell.projectHref ?? `/operational-health?service=${encodeURIComponent(cell.serviceId)}`}
            aria-label={`${cell.serviceName}, ${cell.environment}: ${allianzDemo ? "CPU" : "simulated CPU"} ${cell.cpuPct}%, memory ${cell.memoryPct}%, ${cell.status}`}
            className={cn(
              "flex h-7 items-center justify-center text-[11px] font-medium text-slate-950 rounded-sm border border-white/20 transition-transform hover:scale-110",
              utilizationColor(cell.cpuPct),
            )}
            data-testid={`heatmap-cell-${cell.serviceId}-${cell.environment}`}
          >{cell.cpuPct}%</Link>
        </TooltipTrigger>
        <TooltipContent side="top">
          <div className="text-xs space-y-0.5">
            <div className="font-semibold">{cell.serviceName}</div>
            <div className="text-muted-foreground">{cell.environment} · {cell.tier}</div>
            <div>{allianzDemo ? "CPU" : "Simulated CPU"} {cell.cpuPct}% · Mem {cell.memoryPct}% · Net {cell.networkPct}%</div>
            <div className="capitalize text-muted-foreground">{cell.status.replace("-", " ")}</div>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function ResourceAllocationSection() {
  const allianzDemo = useAllianzDemo();
  const { data, isLoading, isError, refetch } = useAiops<AiopsResourceAllocation>("resource-allocation", "resource-allocation");

  return (
    <Card id="section-resource-allocation" data-testid="section-resource-allocation">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Cpu className="h-5 w-5 text-[var(--color-brand-primary)]" />
          Optimized Resource Allocation
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          {allianzDemo ? "Explore capacity trade-offs for this company’s service catalog." : "Explore modeled capacity trade-offs for this company’s service catalog."}
        </p>
        <AgentBadges agentIds={['finops', 'pmo', 'planning']} />
      </CardHeader>
      <CardContent className="space-y-6">
        <DataLineagePanel lineage={data?.lineage as DataLineage | undefined} />
        {isLoading && <Skeleton className="h-48 w-full" />}
        {isError && (
          <div role="alert" className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            Resource allocation could not be loaded. No current scenario is available.
            <Button size="sm" variant="outline" className="ml-2" onClick={() => refetch()}>Retry</Button>
          </div>
        )}
        {data && !isError && <ResourceAllocationSummary data={data} />}
        {data?.empty && !isError && (
          <p className="text-sm text-muted-foreground" data-testid="resource-allocation-empty">
            No services are registered for this company, so capacity and cost estimates are unavailable.
            {' '}<Link href="/operational-health" className="underline">View service catalog</Link>
          </p>
        )}
        {data && !data.empty && !isError && (
          <>
            {/* Heatmap */}
            <div>
              <div className="flex flex-wrap gap-2 items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide">{allianzDemo ? "CPU utilization" : "Simulated CPU utilization"}</h3>
                <div className="flex items-center gap-2 text-[10px] text-slate-500">
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-slate-300" /> &lt;30%</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-emerald-500/80" /> 30–59%</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-amber-500/80" /> 60–79%</span>
                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-red-500/80" /> ≥80%</span>
                </div>
              </div>
              <div className="space-y-1">
                {Array.from(new Map(data.utilization.map(c => [c.serviceId, c.serviceName])).entries()).map(([sid, name]) => {
                  const row = data.utilization.filter(c => c.serviceId === sid);
                  return (
                    <div key={sid} className="grid grid-cols-[minmax(90px,120px)_minmax(0,1fr)] sm:grid-cols-[180px_minmax(0,1fr)] gap-2 items-center">
                      <Link
                        href={row[0]?.projectHref ?? `/operational-health?service=${encodeURIComponent(sid)}`}
                        className="text-[11px] text-slate-700 truncate hover:text-[var(--color-brand-primary)] hover:underline"
                        data-testid={`heatmap-label-${sid}`}
                      >
                        {name}
                      </Link>
                      <div className="grid grid-cols-3 gap-1">
                        {row.map(cell => <HeatmapCell key={cell.environment} cell={cell} allianzDemo={allianzDemo} />)}
                      </div>
                    </div>
                  );
                })}
                <div className="grid grid-cols-[minmax(90px,120px)_minmax(0,1fr)] sm:grid-cols-[180px_minmax(0,1fr)] gap-2 mt-1 text-[9px] text-slate-400 uppercase tracking-wider">
                  <span></span>
                  <div className="grid grid-cols-3 gap-1 text-center">
                    <span>prod</span><span>staging</span><span>dev</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Callouts + Team efficiency */}
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2">
                  {allianzDemo ? "Scaling candidates" : "Modeled scaling candidates"}
                </h3>
                <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                  {data.callouts.length === 0 && (
                    <p className="text-xs text-muted-foreground">No scaling candidates under the current scenario assumptions.</p>
                  )}
                  {data.callouts.map(c => (
                    <div
                      key={c.serviceId}
                      className="block p-2 rounded border border-slate-200 hover:border-[var(--color-brand-primary)] text-xs"
                      data-testid={`row-callout-${c.serviceId}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Link href={c.projectHref ?? `/operational-health?service=${encodeURIComponent(c.serviceId)}`} className="font-medium truncate hover:underline">
                          {c.serviceName}
                        </Link>
                        <Badge variant="outline" className={cn(
                          "text-[9px] capitalize",
                          c.recommendation === "scale-down" && "bg-emerald-50 text-emerald-700 border-emerald-200",
                          c.recommendation === "scale-up" && "bg-amber-50 text-amber-700 border-amber-200",
                        )}>{c.recommendation}</Badge>
                      </div>
                      <div className="text-muted-foreground mt-0.5">{c.rationale}</div>
                      <div className={cn(
                        "font-mono text-[11px] mt-1",
                        c.estimatedMonthlySavingsUsd >= 0 ? "text-emerald-700" : "text-amber-700"
                      )}>
                        {formatAllocationUsd(Math.abs(c.estimatedMonthlySavingsUsd))}/mo USD
                        {' '}{c.estimatedMonthlySavingsUsd < 0 ? 'additional cost' : 'potential savings'}{!allianzDemo && " · modeled"}
                      </div>
                      <HandoffBadges actions={c.triggeredAgentActions} />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2">
                  Illustrative team effort scenario
                </h3>
                <div className="text-xs space-y-2" data-testid="panel-team-efficiency">
                  <div className="grid grid-cols-2 gap-2">
                    <StatTile label="Toil" value={displayAIOpsMetric(data.teamEfficiency.toilPct, allianzDemo, 22, fmtPct)} tone={(data.teamEfficiency.toilPct ?? (allianzDemo ? 22 : null)) != null && (data.teamEfficiency.toilPct ?? 22) > 50 ? "amber" : "neutral"} />
                    <StatTile label="Project work" value={displayAIOpsMetric(data.teamEfficiency.projectWorkPct, allianzDemo, 64, fmtPct)} tone="neutral" />
                  </div>
                  <p className="text-[11px] text-muted-foreground">Weekly capacity profile</p>
                  {data.teamEfficiency.trend.length > 0 ? <div className="h-32" aria-label={allianzDemo ? "Team capacity profile" : "Simulated toil percentage profile, not measured history"}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.teamEfficiency.trend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="week" tick={{ fontSize: 9 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 9 }} />
                        <RTooltip formatter={(v: number) => `${v}%`} />
                        <Area type="monotone" dataKey="toilPct" stroke="var(--color-brand-accent)" fill="var(--color-brand-accent)" fillOpacity={0.18} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div> : <p className="rounded border border-dashed p-3 text-xs text-muted-foreground">No recorded trend</p>}
                  <p className="text-[11px] text-muted-foreground italic">{data.teamEfficiency.summary}</p>
                </div>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Section 2 — Automated Task Management & Real-Time Insights
// ──────────────────────────────────────────────────────────────────────────
function AutomationSection() {
  const allianzDemo = useAllianzDemo();
  const { data, isLoading } = useAiops<AiopsAutomation>("automation", "automation");

  return (
    <Card id="section-automation" data-testid="section-automation">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Bot className="h-5 w-5 text-[var(--color-brand-primary)]" />
          Automated Tasks & Real-Time Insights
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Automated ops tasks running on the agent fabric and live SLO posture per service.
        </p>
        <AgentBadges agentIds={['pmo', 'tmo', 'gov', 'risk']} />
      </CardHeader>
      <CardContent className="space-y-5">
        <DataLineagePanel lineage={data?.lineage as DataLineage | undefined} />
        {isLoading && <Skeleton className="h-48 w-full" />}
        {data?.empty && <EmptyState message="No services to monitor — seed observability to enable real-time insights." />}
        {data && !data.empty && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <StatTile label="Tasks running" value={`${data.totals.runningCount}`} tone={data.totals.runningCount > 0 ? "green" : "neutral"} />
              <StatTile label="Failed" value={`${data.totals.failedCount}`} tone={data.totals.failedCount > 0 ? "red" : "green"} />
              <StatTile label="Runs this month" value={data.totals.runsThisMonth == null ? "No run evidence" : `${data.totals.runsThisMonth}`} tone="neutral" />
              <StatTile label="Hours saved" value={data.totals.hoursSavedThisMonth == null ? "No run evidence" : `${data.totals.hoursSavedThisMonth}h`} tone="neutral" />
            </div>

            <div className="grid lg:grid-cols-2 gap-4">
              <div>
                <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2">Automated Tasks</h3>
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1" data-testid="list-automated-tasks">
                  {data.tasks.map(t => (
                    <div
                      key={t.id}
                      className="block p-2 rounded border border-slate-200 hover:border-[var(--color-brand-primary)] text-xs"
                      data-testid={`row-automation-${t.id}`}
                    >
                      <Link href={t.href} className="block">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium truncate">{t.title}</span>
                        <Badge variant="outline" className={cn(
                          "text-[9px] capitalize",
                          t.status === "running" && "bg-emerald-50 text-emerald-700 border-emerald-200",
                          (t.status === "paused" || t.status === "not-connected") && "bg-slate-100 text-slate-600 border-slate-200",
                          t.status === "failed" && "bg-red-50 text-red-700 border-red-200",
                        )}>
                          {t.status}
                        </Badge>
                      </div>
                      <div className="text-muted-foreground mt-0.5 flex items-center gap-2">
                          <span>{t.runsThisMonth == null ? "No run evidence" : `${t.runsThisMonth} runs`} · {t.hoursSavedThisMonth == null ? "No run evidence" : `${t.hoursSavedThisMonth}h saved`}</span>
                          <span>· Last run {t.lastRunAt ? new Date(t.lastRunAt).toLocaleDateString() : "No run evidence"}</span>
                        <span className="text-[9px] uppercase tracking-wide">· {t.agentSource}</span>
                      </div>
                      </Link>
                      <HandoffBadges actions={t.triggeredAgentActions} />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2">Service Health Board</h3>
                <div className="space-y-1 max-h-72 overflow-y-auto pr-1" data-testid="list-service-health">
                  {data.health.map(h => (
                    <Link
                      key={h.serviceId}
                      href={h.href}
                      className="grid grid-cols-[1fr_auto_auto] gap-2 items-center p-1.5 rounded border border-slate-200 text-[11px] hover:border-[var(--color-brand-primary)]"
                      data-testid={`row-service-health-${h.serviceId}`}
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate flex items-center gap-1.5">
                          {h.latencyMs != null && <span className={cn(
                            "h-1.5 w-1.5 rounded-full shrink-0",
                            h.status === "healthy" ? "bg-emerald-500" : h.status === "degraded" ? "bg-amber-500" : "bg-red-500",
                          )} />}
                          {h.serviceName}
                        </div>
                        {h.projectName && <div className="text-[10px] font-medium text-[var(--color-brand-primary)]">Project: {h.projectName}</div>}
                        <div className="text-muted-foreground text-[10px]">
                          {h.tier} · Latency {displayAIOpsMetric(h.latencyMs, allianzDemo, 182, value => `${value}ms`)}
                          · Target {displayAIOpsMetric(h.latencyTargetMs, allianzDemo, 200, value => `${value}ms`)}
                          · Errors {displayAIOpsMetric(h.errorRate, allianzDemo, 0.15, value => `${value}%`)}
                          · Target {displayAIOpsMetric(h.errorRateTarget, allianzDemo, 0.2, value => `${value}%`)}
                          · Availability target {displayAIOpsMetric(h.availabilityTarget, allianzDemo, 0.999, value => formatFinitePercent(value * 100, 2))}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-slate-500">{displayAIOpsMetric(h.availability, allianzDemo, 0.9995, value => formatFinitePercent(value * 100, 2))}</span>
                      {h.anomaly && (
                        <Badge variant="outline" className="text-[9px] bg-amber-50 text-amber-700 border-amber-200">
                          anomaly
                        </Badge>
                      )}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Section 3 — Value Management
// ──────────────────────────────────────────────────────────────────────────
function ValueManagementSection() {
  const allianzDemo = useAllianzDemo();
  const { data, isLoading } = useAiops<AiopsValueManagement>("value-management", "value-management");

  return (
    <Card id="section-value-management" data-testid="section-value-management">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Layers className="h-5 w-5 text-[var(--color-brand-secondary)]" />
          Value Management
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Efficiency, decision-making, incident-resolution, and strategic-alignment views.
        </p>
        <AgentBadges agentIds={['vro', 'okr', 'planning', 'pmo']} />
      </CardHeader>
      <CardContent>
        <DataLineagePanel lineage={data?.lineage as DataLineage | undefined} />
        {isLoading && <Skeleton className="h-48 w-full" />}
        {data?.empty && <EmptyState message="No portfolio or telemetry data to roll up yet." />}
        {data && !data.empty && (
          <div className="grid lg:grid-cols-2 gap-4">
            {/* Efficiency & Cost */}
            <Card className="border" data-testid="card-vm-efficiency">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Gauge className="h-4 w-4" />
                  Efficiency &amp; Cost
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex items-center gap-3">
                  <div>
                    <div className="text-[10px] uppercase text-muted-foreground">MTTR</div>
                    <div className="font-mono font-semibold text-base">{displayAIOpsMetric(data.efficiency.currentMttrMinutes, allianzDemo, 42, value => `${value}m`)}</div>
                  </div>
                  {data.efficiency.mttrDeltaPct != null && <div className={cn(
                    "flex items-center gap-1 text-xs font-semibold",
                    data.efficiency.mttrDeltaPct < 0 ? "text-emerald-700" : "text-red-700"
                  )} data-testid="text-mttr-delta">
                    {data.efficiency.mttrDeltaPct < 0
                      ? <TrendingDown className="h-3 w-3" />
                      : <TrendingUp className="h-3 w-3" />}
                    {data.efficiency.mttrDeltaPct >= 0 ? "+" : ""}{data.efficiency.mttrDeltaPct}% vs 90d ago
                  </div>}
                </div>
                {data.efficiency.mttrTrend.length > 0 ? <div className="h-24" aria-label={allianzDemo ? "Incident durations trend" : "Recorded incident durations trend (possibly modeled fixtures), not measured historical efficiency savings"}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.efficiency.mttrTrend}>
                      <Line type="monotone" dataKey="mttrMinutes" stroke="var(--color-brand-primary)" strokeWidth={1.5} dot={false} />
                      <RTooltip formatter={(v: number) => `${v}m`} />
                      <XAxis dataKey="day" hide />
                      <YAxis hide />
                    </LineChart>
                  </ResponsiveContainer>
                </div> : allianzDemo ? <p className="rounded border border-dashed p-3 text-xs text-muted-foreground">Incident trend</p> : <p className="rounded border border-dashed p-3 text-xs text-muted-foreground">No recorded trend</p>}
                <p className="text-[10px] text-muted-foreground">{allianzDemo ? "Incident resolution time trend." : "Recorded incident durations (possibly modeled fixtures); not measured historical efficiency savings."}</p>
                <div className="grid grid-cols-2 gap-2">
                  <StatTile label="Overhead saved" value={displayAIOpsMetric(data.efficiency.operationalOverheadSavedUsd, allianzDemo, 1_200_000, fmtUsd)} tone="neutral" />
                  <StatTile label="Utilization saved" value={displayAIOpsMetric(data.efficiency.optimizedUtilizationSavedUsd, allianzDemo, 850_000, fmtUsd)} tone="neutral" />
                </div>
              </CardContent>
            </Card>

            {/* Decision-making */}
            <Card className="border" data-testid="card-vm-decisions">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Sparkles className="h-4 w-4" />
                  Decision-Making
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs max-h-64 overflow-y-auto pr-1">
                {data.decisions.adjustments.length === 0 && (
                  <p className="text-muted-foreground">No data-driven adjustments queued.</p>
                )}
                {data.decisions.adjustments.map(a => (
                  <div
                    key={a.id}
                    className="p-2 rounded border border-slate-200"
                    data-testid={`row-decision-${a.id}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium truncate">{a.title}</span>
                      <Badge variant="outline" className="text-[9px] capitalize bg-purple-50 text-purple-700 border-purple-200 shrink-0">
                        {a.kind.replace("-", " ")}
                      </Badge>
                    </div>
                    <div className="text-muted-foreground mt-0.5">{a.rationale}</div>
                    <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                      <AlertCircle className="h-3 w-3" /> {a.triggeringSignal}
                    </div>
                    <HandoffBadges actions={a.triggeredAgentActions} />
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Incident resolution */}
            <Card className="border" data-testid="card-vm-incident-resolution">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4" />
                  Incident Resolution
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="grid grid-cols-3 gap-2">
                    <StatTile label="Proactive" value={displayAIOpsMetric(data.incidentResolution.proactiveCount, allianzDemo, 12, value => `${value}`)} tone="neutral" />
                    <StatTile label="Reactive" value={`${data.incidentResolution.reactiveCount}`} tone={data.incidentResolution.proactiveCount != null && data.incidentResolution.reactiveCount > data.incidentResolution.proactiveCount ? "amber" : "neutral"} />
                    <StatTile label="Min avoided" value={displayAIOpsMetric(data.incidentResolution.downtimeMinutesAvoided, allianzDemo, 240, value => `${value}`)} tone="neutral" />
                </div>
                {data.incidentResolution.topRiskServices.length > 0 ? <div className="h-24" aria-label="Top 5 services by predicted incident risk">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.incidentResolution.topRiskServices} layout="vertical">
                      <XAxis type="number" hide domain={[0, 100]} />
                      <YAxis type="category" dataKey="serviceName" width={120} tick={{ fontSize: 9 }} />
                      <RTooltip formatter={(v: number) => `${v}/100`} />
                      <Bar dataKey="riskScore" fill="var(--color-brand-accent)" radius={[0, 3, 3, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div> : <p className="rounded border border-dashed p-3 text-xs text-muted-foreground">No risk evidence recorded.</p>}
                <p className="text-[10px] text-muted-foreground">Top 5 services by predicted-incident risk</p>
                <div className="space-y-1.5 mt-1">
                  {data.incidentResolution.topRiskServices.slice(0, 3).map(rs => (
                    <div key={rs.serviceId} className="text-[10px] flex items-center justify-between gap-2" data-testid={`row-top-risk-${rs.serviceId}`}>
                      <Link href={rs.href} className="truncate text-slate-600 hover:text-[var(--color-brand-primary)]">{rs.serviceName} · {rs.riskScore}/100</Link>
                      <HandoffBadges actions={rs.triggeredAgentActions} />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Strategic alignment / VSM */}
            <Card className="border" data-testid="card-vm-vsm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Activity className="h-4 w-4" />
                  Strategic Alignment / VSM
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs max-h-64 overflow-y-auto pr-1">
                {data.strategicAlignment.valueStreams.length === 0 && (
                  <p className="text-muted-foreground">
                    No value streams configured.{" "}
                    <Link href="/vro-framework" className="underline">Configure value streams</Link>
                  </p>
                )}
                {data.strategicAlignment.valueStreams.map(vs => (
                  <div
                    key={vs.valueStreamId}
                    className="block p-2 rounded border border-slate-200 hover:border-[var(--color-brand-primary)]"
                    data-testid={`row-vsm-${vs.valueStreamId}`}
                  >
                    <Link href={vs.href} className="block">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium truncate">{vs.name}</span>
                      <Badge variant="outline" className={cn(
                        "text-[9px] capitalize",
                        vs.health === "green" && "bg-emerald-50 text-emerald-700 border-emerald-200",
                        vs.health === "amber" && "bg-amber-50 text-amber-700 border-amber-200",
                        vs.health === "red" && "bg-red-50 text-red-700 border-red-200",
                      )}>
                        {vs.health}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[10px] text-muted-foreground mt-1">
                  <span>Lead {displayAIOpsMetric(vs.leadTimeDays, allianzDemo, 4, value => `${value}d`)}</span>
                      <span>Tput {displayAIOpsMetric(vs.throughputPerWeek, allianzDemo, 12, value => `${value}/wk`)}</span>
                      <span className="font-mono text-slate-600">MBV {displayAIOpsMetric(vs.measurableBusinessValueUsd, allianzDemo, 18_000_000, fmtUsd)}</span>
                    </div>
                    </Link>
                    <HandoffBadges actions={vs.triggeredAgentActions} />
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Section 4 — Challenges & Governance
// ──────────────────────────────────────────────────────────────────────────
const TILE_ICON: Record<AiopsGovernanceTile["key"], React.ReactNode> = {
  "data-quality": <Database className="h-4 w-4" />,
  "skill-gap": <Users className="h-4 w-4" />,
  "cultural-shift": <RefreshCw className="h-4 w-4" />,
  "tool-sprawl": <Wrench className="h-4 w-4" />,
};

function GovernanceSection() {
  const { data, isLoading } = useAiops<AiopsGovernance>("governance", "governance");
  return (
    <Card id="section-governance" data-testid="section-governance">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldAlert className="h-5 w-5 text-[var(--color-brand-accent)]" />
          Challenges &amp; Governance
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          The four briefing-defined risks for AIOps adoption, scored per tenant.
        </p>
        <AgentBadges agentIds={['gov', 'ocm', 'tmo']} />
      </CardHeader>
      <CardContent>
        <DataLineagePanel lineage={data?.lineage as DataLineage | undefined} />
        {isLoading && <Skeleton className="h-32 w-full" />}
        {data && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.tiles.map(tile => (
              <div
                key={tile.key}
                className={cn(
                  "p-3 rounded-lg border-2",
                  tile.score == null && "border-slate-200 bg-slate-50/50",
                  tile.score != null && tile.status === "green" && "border-emerald-200 bg-emerald-50/40",
                  tile.score != null && tile.status === "amber" && "border-amber-200 bg-amber-50/40",
                  tile.score != null && tile.status === "red" && "border-red-200 bg-red-50/40",
                )}
                data-testid={`tile-governance-${tile.key}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    {TILE_ICON[tile.key]}
                    {tile.label}
                  </div>
                  {tile.score != null && <Badge variant="outline" className={cn(
                    "text-[9px] capitalize",
                    tile.status === "green" && "bg-emerald-100 text-emerald-700 border-emerald-200",
                    tile.status === "amber" && "bg-amber-100 text-amber-700 border-amber-200",
                    tile.status === "red" && "bg-red-100 text-red-700 border-red-200",
                  )}>
                    {tile.status}
                  </Badge>}
                </div>
                <div className="font-mono text-2xl font-semibold text-slate-800">{tile.score == null ? "Unassessed" : tile.score}</div>
                <p className="text-[11px] text-muted-foreground mt-1">{tile.summary}</p>
                {tile.evidence.length > 0 && (
                  <ul className="text-[10px] text-slate-500 mt-2 space-y-0.5 list-disc list-inside">
                    {tile.evidence.slice(0, 3).map((e, i) => <li key={i}>{e}</li>)}
                  </ul>
                )}
                <HandoffBadges actions={tile.triggeredAgentActions} />
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TenantDataAuditPanel() {
  const config = useCompanyConfig();
  const resolved = useCompanyConfigResolved();
  const [filter, setFilter] = useState("");
  const [severity, setSeverity] = useState("all");
  const audit = useQuery<TenantDataAudit>({
    queryKey: ["tenant-data-audit", config.id],
    enabled: resolved,
    queryFn: async () => {
      const response = await tenantFetch("/api/data-lineage/audit", { headers: { "x-config-id": config.id } });
      if (!response.ok) throw new Error(`Audit unavailable (HTTP ${response.status})`);
      return response.json();
    },
    staleTime: 30_000,
  });
  const findings = (audit.data?.findings ?? []).filter((item) =>
    (severity === "all" || item.severity === severity) &&
    `${item.table} ${item.id ?? ""} ${item.field} ${item.issue}`.toLowerCase().includes(filter.toLowerCase())
  );
  return <Card data-testid="tenant-data-audit">
    <CardHeader className="pb-3">
      <CardTitle className="flex items-center gap-2 text-base"><Database className="h-4 w-4 text-[var(--color-brand-primary)]" />Whole-tenant data audit</CardTitle>
      <p className="text-xs text-muted-foreground">Read-only evidence and data-quality review · {audit.data ? `assessed ${new Date(audit.data.assessedAt).toLocaleString()}` : "tenant scope"}</p>
    </CardHeader>
    <CardContent className="space-y-3">
      {audit.isLoading && <Skeleton className="h-16 w-full" />}
      {audit.isError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        Tenant audit could not be loaded. <Button size="sm" variant="outline" onClick={() => audit.refetch()}>Retry</Button>
      </div>}
      {audit.data && <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Rows checked", audit.data.rowsChecked], ["Fields checked", audit.data.fieldsChecked],
            ["Numeric fields", audit.data.numericFieldsChecked], ["Findings", audit.data.findings.length],
          ].map(([label, value]) => <div key={label} className="rounded border bg-slate-50 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div><div className="font-mono text-sm font-semibold">{value}</div>
          </div>)}
        </div>
        <div className="overflow-x-auto rounded border">
          <table className="w-full min-w-[620px] text-left text-xs">
            <caption className="px-3 py-2 text-left font-semibold text-slate-700">Every checked table and evidence coverage</caption>
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr>{["Table", "Rows", "Fields", "Numeric", "Unavailable", "Provenance"].map((label) => <th key={label} className="px-3 py-2 font-medium">{label}</th>)}</tr></thead>
            <tbody>{audit.data.tables.map((table) => <tr key={table.name} className="border-t">
              <th scope="row" className="px-3 py-2 font-medium">{table.name}</th><td className="px-3 py-2 tabular-nums">{table.rows}</td>
              <td className="px-3 py-2 tabular-nums">{table.fields}</td><td className="px-3 py-2 tabular-nums">{table.numericFields}</td>
              <td className="px-3 py-2 tabular-nums">{table.unavailableFields}</td><td className="px-3 py-2 text-slate-600">{table.provenance}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex-1 text-[11px] font-medium text-slate-600">Search findings
            <input value={filter} onChange={(event) => setFilter(event.target.value)} className="mt-1 h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-brand-primary)]" placeholder="Table, field, record or issue" />
          </label>
          <label className="text-[11px] font-medium text-slate-600">Severity
            <select value={severity} onChange={(event) => setSeverity(event.target.value)} className="mt-1 block h-8 rounded border border-slate-300 bg-white px-2 text-xs">
              <option value="all">All severities</option><option value="high">High</option><option value="medium">Medium</option><option value="info">Info</option>
            </select>
          </label>
        </div>
        <div className="max-h-72 space-y-1 overflow-y-auto" aria-live="polite">
          {findings.length ? findings.map((item, index) => <article key={`${item.table}-${item.id}-${item.field}-${index}`} className="flex flex-wrap items-start gap-2 rounded border border-slate-200 p-2 text-xs">
            <Badge variant="outline" className={cn("shrink-0 capitalize", item.severity === "high" && "border-red-200 bg-red-50 text-red-700", item.severity === "medium" && "border-amber-200 bg-amber-50 text-amber-700")}>{item.severity}</Badge>
            <p className="min-w-0 flex-1 text-slate-700"><span className="font-semibold">{item.table}{item.id ? ` · ${item.id}` : ""} · {item.field}:</span> {item.issue}</p>
            {item.href && <Link href={item.href} className="shrink-0 text-[var(--color-brand-primary)] underline">Open record</Link>}
          </article>) : <p className="rounded border border-dashed p-3 text-xs text-muted-foreground">{audit.data.findings.length ? "No findings match these filters." : "No findings returned for this audit."}</p>}
        </div>
        {audit.data.limitations.length > 0 && <div className="rounded border border-amber-200 bg-amber-50/60 p-3 text-xs">
          <h3 className="font-semibold text-amber-900">Audit limitations</h3><ul className="mt-1 list-disc space-y-1 pl-4 text-amber-900/80">{audit.data.limitations.map((limitation, index) => <li key={index}>{limitation}</li>)}</ul>
        </div>}
      </>}
      <p className="text-[10px] text-slate-500">Read-only audit. Counts and findings describe the checked tenant data; they are not a completeness certification.</p>
    </CardContent>
  </Card>;
}

// ──────────────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────────────
function StatTile({ label, value, tone }: { label: string; value: string; tone: "green" | "amber" | "red" | "neutral" }) {
  const toneClass =
    tone === "green" ? "border-emerald-200 bg-emerald-50/40 text-emerald-800" :
    tone === "amber" ? "border-amber-200 bg-amber-50/40 text-amber-800" :
    tone === "red"   ? "border-red-200 bg-red-50/40 text-red-800" :
                       "border-slate-200 bg-slate-50/40 text-slate-800";
  return (
    <div className={cn("p-2 rounded border", toneClass)}>
      <div className="text-[10px] uppercase tracking-wide opacity-70">{label}</div>
      <div className="font-mono text-base font-semibold">{value}</div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Page
// ──────────────────────────────────────────────────────────────────────────
function NavBar() {
  return (
    <header className="h-16 border-b border-border bg-white flex items-center px-4 md:px-8 justify-between sticky top-0 z-50">
      <div className="flex items-center gap-4 md:gap-8">
        <MobileMenuButton />
        <Link href="/">
          <CompanyLogo size="md" className="cursor-pointer whitespace-nowrap" />
        </Link>
        <nav className="hidden md:flex gap-6">
          <Link href="/dashboard" className="text-sm font-medium text-[var(--color-brand-primary)]">
            Dashboard
          </Link>
        </nav>
      </div>
    </header>
  );
}

export default function AiopsObservabilityPage() {
  const allianzDemo = useAllianzDemo();
  const loadingSections = useIsFetching({ queryKey: ["aiops"] });
  useEffect(() => {
    if (loadingSections) return;
    // SPA navigation updates the hash before this page's sections mount.
    const restoreSection = () => {
      const id = window.location.hash.slice(1);
      if (/^section-(resource-allocation|automation|value-management|governance)$/.test(id)) {
        const target = document.getElementById(id);
        if (target) {
          target.style.scrollMarginTop = "5rem";
          target.scrollIntoView({ block: "start" });
        }
      }
    };
    restoreSection();
    window.addEventListener("hashchange", restoreSection);
    return () => window.removeEventListener("hashchange", restoreSection);
  }, [loadingSections]);

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <NavBar />
      <RouteBreadcrumb />
      <div className="flex">
        <AgentSidebar />
        <main className="flex-1 px-4 md:px-8 py-6 min-w-0 space-y-6" data-testid="page-aiops-observability">
          <SavedTenantRecords module="aiops" />
          <header className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-3">
              <Link href="/dashboard">
                <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 mt-0.5" data-testid="button-back">
                  <ArrowLeft className="h-5 w-5" />
                </Button>
              </Link>
              <div>
                <h1 className="text-xl font-semibold flex items-center gap-2">
                  <Activity className="h-6 w-6 text-[var(--color-brand-primary)]" />
                  AIOps &amp; Observability
                </h1>
                <p className="text-sm text-muted-foreground mt-0.5 max-w-2xl">
                  Resource allocation, automation, value management, and governance using the service catalog,
                  recorded events, and {allianzDemo ? "operating scenarios." : "modeled scenarios."}
                </p>
              </div>
            </div>
            <Link href="/operational-health">
              <Button variant="outline" size="sm" data-testid="button-open-operational-health">
                Open Operational Health <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </Link>
          </header>

          {/* Agentic PPM Hub framing — one-line orientation for first-time users. */}
          <Card className="border-2 border-[var(--color-brand-primary)]/20 bg-gradient-to-r from-slate-50 to-white" data-testid="card-agentic-ppm-intro">
            <CardContent className="py-3">
              <div className="flex items-start gap-3">
                <Activity className="h-5 w-5 text-[var(--color-brand-primary)] mt-0.5 shrink-0" />
                <div className="text-xs text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-900">AIOps is the intelligence engine of the Agentic PPM Hub.</span>{" "}
                  {allianzDemo
                    ? "This hub combines the service catalog, operating profiles and agent recommendations."
                    : "This hub combines catalog-backed context with illustrative operational scenarios for specialized agents. Modeled utilization and financial estimates are planning examples, not verified live telemetry or measured savings. Validate recommendations against your monitoring and billing data before acting."}
                </div>
              </div>
            </CardContent>
          </Card>

          <ResourceAllocationSection />
          <AutomationSection />
          <ValueManagementSection />
          <GovernanceSection />
        </main>
      </div>
    </div>
  );
}
