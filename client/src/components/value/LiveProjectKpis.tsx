import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ExternalLink, RefreshCw, Target } from "lucide-react";
import type { KpiCoverage, KpiMetricCoverage } from "@shared/kpiCoverage";
import { tenantFetch } from "@/lib/queryClient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface LiveKpiRecord {
  id: string;
  name: string;
  projectId?: string | null;
  businessUnitId?: string | null;
  currentValue?: string | null;
  targetValue?: string | null;
  unit?: string | null;
  reportingPeriod?: string | null;
  measurementFrequency?: string | null;
  dataSource?: string | null;
  dataSourceUrl?: string | null;
  dataSourceDate?: string | null;
  lastMeasuredDate?: string | null;
  improvementDirection?: "higher" | "lower" | null;
}

interface LiveKpiResponse {
  kpis: LiveKpiRecord[];
  coverage: KpiCoverage;
  canViewHistory?: boolean;
}

export interface LinkedProjectKpi {
  kpi: LiveKpiRecord;
  coverage: KpiMetricCoverage;
  basis: "direct" | "related";
  reason: string;
}

/** Resolve only coverage links that point to a known project and a returned KPI record. */
export function selectProjectKpis(
  response: LiveKpiResponse | undefined,
  projectId: string,
): LinkedProjectKpi[] {
  if (!response || !Array.isArray(response.kpis) || !Array.isArray(response.coverage?.metrics)) return [];

  const knownProject = response.coverage.projects?.some((project) => project.projectId === projectId);
  if (!knownProject) return [];
  const records = new Map(response.kpis.filter((kpi) => typeof kpi.id === "string").map((kpi) => [kpi.id, kpi]));

  return response.coverage.metrics.flatMap((metric) => {
    const kpi = records.get(metric.metricId);
    if (!kpi || !Array.isArray(metric.projectLinks)) return [];
    const link = metric.projectLinks.find((item) =>
      item.projectId === projectId &&
      (item.basis === "direct" || item.basis === "related") &&
      typeof item.reason === "string" && item.reason.trim().length > 0,
    );
    return link ? [{ kpi, coverage: metric, basis: link.basis, reason: link.reason }] : [];
  });
}

function present(value: string | null | undefined): string {
  return value == null || value.trim() === "" ? "Not recorded" : value;
}

function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function KpiReference({ item }: { item: LinkedProjectKpi }) {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sourceUrl = safeHttpUrl(item.kpi.dataSourceUrl);
  const stopClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  };
  const deferClose = () => {
    stopClose();
    closeTimer.current = setTimeout(() => setOpen(false), 140);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onMouseEnter={() => { stopClose(); setOpen(true); }}
          onMouseLeave={deferClose}
          onFocus={() => { stopClose(); setOpen(true); }}
          onBlur={(event) => {
            if (!event.currentTarget.parentElement?.contains(event.relatedTarget as Node | null)) deferClose();
          }}
          className="group flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-3 text-left transition-colors hover:border-[var(--color-brand-primary)] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)]"
          aria-label={`KPI details: ${item.kpi.name}`}
          aria-haspopup="dialog"
        >
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-slate-800">{item.kpi.name}</span>
            <span className="mt-1 flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" className="h-5 border-slate-200 px-1.5 text-[10px] font-medium capitalize text-slate-600">
                {item.basis}
              </Badge>
              <span className="text-xs text-slate-500">{item.coverage.scope.name} scope</span>
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block font-mono text-sm font-semibold text-slate-800">{present(item.kpi.currentValue)}{item.kpi.unit ? ` ${item.kpi.unit}` : ""}</span>
            <span className="text-xs text-slate-500">current</span>
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        className="w-[min(22rem,calc(100vw-2rem))] rounded-lg border-slate-200 bg-white p-4 text-slate-800 shadow-lg"
        onMouseEnter={stopClose}
        onMouseLeave={deferClose}
        onFocus={() => { stopClose(); setOpen(true); }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) deferClose();
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold leading-5">{item.kpi.name}</p>
            <p className="mt-1 text-xs text-slate-500">{item.coverage.scope.name} · {item.coverage.scope.type} KPI scope</p>
          </div>
          <Badge variant="outline" className="capitalize">{item.basis}</Badge>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-slate-100 py-3">
          <div><dt className="text-xs text-slate-500">Current</dt><dd className="mt-0.5 font-mono text-sm font-semibold">{present(item.kpi.currentValue)}{item.kpi.unit ? ` ${item.kpi.unit}` : ""}</dd></div>
          <div><dt className="text-xs text-slate-500">Target</dt><dd className="mt-0.5 font-mono text-sm font-semibold">{present(item.kpi.targetValue)}{item.kpi.unit ? ` ${item.kpi.unit}` : ""}</dd></div>
          <div><dt className="text-xs text-slate-500">Period</dt><dd className="mt-0.5 text-sm">{present(item.kpi.reportingPeriod)}</dd></div>
          <div><dt className="text-xs text-slate-500">Improvement</dt><dd className="mt-0.5 flex items-center gap-1 text-sm">
            {item.kpi.improvementDirection === "higher" ? <ArrowUp className="h-3.5 w-3.5 text-emerald-700" /> : item.kpi.improvementDirection === "lower" ? <ArrowDown className="h-3.5 w-3.5 text-emerald-700" /> : null}
            {item.kpi.improvementDirection === "higher" ? "Higher is better" : item.kpi.improvementDirection === "lower" ? "Lower is better" : "Not recorded"}
          </dd></div>
        </dl>
        <div className="mt-3 space-y-2 text-xs">
          <p><span className="font-medium text-slate-600">Association:</span> {item.reason}</p>
          <p><span className="font-medium text-slate-600">Evidence:</span> {present(item.kpi.dataSource)}</p>
          {(item.kpi.lastMeasuredDate || item.kpi.dataSourceDate) && (
            <p><span className="font-medium text-slate-600">Recorded:</span> {item.kpi.lastMeasuredDate || item.kpi.dataSourceDate}</p>
          )}
          {sourceUrl && (
            <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-[var(--color-brand-primary)] underline underline-offset-2">
              Open source <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function LiveProjectKpis({ configId, projectId }: { configId: string; projectId: string }) {
  const query = useQuery<LiveKpiResponse>({
    queryKey: ["/api/kpis", { configId }],
    queryFn: async () => {
      const response = await tenantFetch("/api/kpis", { headers: { "x-config-id": configId } });
      if (!response.ok) throw new Error(`Unable to load company KPIs (${response.status})`);
      return response.json() as Promise<LiveKpiResponse>;
    },
    enabled: Boolean(configId && projectId),
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
    retry: false,
  });
  const linkedKpis = useMemo(() => selectProjectKpis(query.data, projectId), [query.data, projectId]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-labelledby={`live-kpis-${projectId}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[var(--color-brand-primary)]">
            <Target className="h-4 w-4" />
          </span>
          <div>
            <h2 id={`live-kpis-${projectId}`} className="text-base font-semibold text-slate-900">Live KPI references</h2>
            <p className="mt-0.5 text-xs text-slate-500">Company measures validated against this project</p>
          </div>
        </div>
        <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 text-xs text-slate-600" onClick={() => query.refetch()} disabled={query.isFetching}>
          <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {query.isLoading ? (
        <div className="mt-4 space-y-2" aria-label="Loading KPI references" aria-live="polite">
          <div className="h-[62px] animate-pulse rounded-lg bg-slate-100" />
          <div className="h-[62px] animate-pulse rounded-lg bg-slate-100" />
        </div>
      ) : query.isError ? (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3" role="alert">
          <p className="text-sm font-medium text-rose-900">KPI references could not be loaded.</p>
          <p className="mt-1 text-xs text-rose-800">{query.error instanceof Error ? query.error.message : "Please try again."}</p>
          <Button type="button" variant="outline" size="sm" className="mt-3 h-8 border-rose-300 text-rose-900" onClick={() => query.refetch()}>Try again</Button>
        </div>
      ) : linkedKpis.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center">
          <p className="text-sm font-medium text-slate-700">No validated KPI links for this project</p>
          <p className="mt-1 text-xs text-slate-500">Direct and related measures will appear here when coverage identifies them.</p>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-2">
          {linkedKpis.map((item) => <KpiReference key={`${item.kpi.id}-${item.basis}`} item={item} />)}
        </div>
      )}
      {query.isFetching && !query.isLoading && !query.isError && (
        <p className="mt-2 text-right text-[11px] text-slate-400" aria-live="polite">Refreshing live references…</p>
      )}
    </section>
  );
}
