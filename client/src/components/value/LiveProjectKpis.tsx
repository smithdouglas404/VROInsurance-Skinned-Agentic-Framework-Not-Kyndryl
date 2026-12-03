import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ExternalLink, RefreshCw, Target } from "lucide-react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { KpiCoverage, KpiMeasurementStatus, KpiMetricCoverage } from "@shared/kpiCoverage";
import { tenantFetch } from "@/lib/queryClient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Link } from "wouter";
import { formatReportedMetricValue, hasReportedMetricValue, normalizeUnavailableMetricValue } from "@shared/reportedMetricValue";

interface LiveKpiRecord {
  id: string;
  name: string;
  projectId?: string | null;
  category?: string | null;
  description?: string | null;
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
  projectId: string;
  projectName: string;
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
  const records = new Map(response.kpis
    .filter((kpi) => typeof kpi.id === "string" && (
      hasReportedMetricValue(kpi.currentValue, kpi.unit) ||
      hasReportedMetricValue(kpi.targetValue, kpi.unit)
    ))
    .map((kpi) => [kpi.id, {
      ...kpi,
      currentValue: normalizeUnavailableMetricValue(kpi.currentValue),
      targetValue: normalizeUnavailableMetricValue(kpi.targetValue),
    }]));

  return response.coverage.metrics.flatMap((metric) => {
    const kpi = records.get(metric.metricId);
    if (!kpi || !Array.isArray(metric.projectLinks)) return [];
    const link = metric.projectLinks.find((item) =>
      item.projectId === projectId &&
      (item.basis === "direct" || item.basis === "related") &&
      typeof item.reason === "string" && item.reason.trim().length > 0,
    );
    return link ? [{
      kpi, coverage: metric, basis: link.basis, projectId: link.projectId,
      projectName: link.projectName, reason: link.reason,
    }] : [];
  });
}

function present(value: string | null | undefined): string {
  const normalized = normalizeUnavailableMetricValue(value);
  return normalized == null || normalized.trim() === "" ? "Not recorded" : normalized;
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

const statusPresentation: Record<KpiMeasurementStatus, { label: string; badge: string; border: string }> = {
  "on-track": { label: "On Track", badge: "border-emerald-200 bg-emerald-50 text-emerald-800", border: "border-l-emerald-500" },
  "at-risk": { label: "At Risk", badge: "border-amber-200 bg-amber-50 text-amber-800", border: "border-l-amber-500" },
  "off-track": { label: "Off Track", badge: "border-rose-200 bg-rose-50 text-rose-800", border: "border-l-rose-500" },
  "not-measured": { label: "Not Measured", badge: "border-slate-200 bg-slate-50 text-slate-700", border: "border-l-slate-400" },
};

function KpiReference({ item }: { item: LinkedProjectKpi }) {
  const [expanded, setExpanded] = useState(false);
  const sourceUrl = safeHttpUrl(item.kpi.dataSourceUrl);
  const presentation = statusPresentation[item.coverage.status];
  const current = item.kpi.currentValue == null
    ? "Not recorded"
    : formatReportedMetricValue(item.kpi.currentValue, item.kpi.unit);
  const target = item.kpi.targetValue == null
    ? null
    : formatReportedMetricValue(item.kpi.targetValue, item.kpi.unit);

  return (
    <Card className={`border-l-4 ${presentation.border}`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <Badge variant="outline">{item.kpi.category || "Uncategorized"}</Badge>
          <Badge variant="outline" className={presentation.badge}>{presentation.label}</Badge>
        </div>
        <h3 className="mt-3 font-semibold">{item.kpi.name}</h3>
        <div className="mt-2 flex flex-wrap items-baseline gap-2">
          <span className="text-2xl font-bold">{current}</span>
          {target && <span className="text-xs text-muted-foreground">target {target}</span>}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{item.coverage.statusReason}</p>
        <div className="mt-3 rounded-md bg-slate-50 p-2 text-xs">
          <span className="font-medium">{item.coverage.scope.type === "company" ? "Organization" : item.coverage.scope.type === "division" ? "Business segment" : item.coverage.scope.type === "project" ? "Project" : "Unresolved"} scope:</span> {item.coverage.scope.name}
        </div>
        <div className="mt-3 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Period/source:</span>{" "}
          {[item.kpi.reportingPeriod || item.kpi.dataSourceDate || item.kpi.lastMeasuredDate || "Period pending", item.kpi.dataSource || "Source pending"].join(" · ")}
        </div>
        {item.kpi.improvementDirection && (
          <p className="mt-2 text-xs text-muted-foreground">
            Improvement direction: {item.kpi.improvementDirection} is better
          </p>
        )}
        <div className="mt-3 rounded-md border bg-white p-2">
          <Link
            href={`/project/${item.projectId}`}
            className="flex items-center justify-between gap-2 text-sm font-medium text-[var(--color-brand-primary)] hover:underline"
          >
            <span className="min-w-0 break-words">{item.projectName}</span>
            <Badge variant="outline" className="shrink-0 capitalize">{item.basis}</Badge>
          </Link>
          <p className="mt-1 text-xs text-muted-foreground">{item.reason}</p>
        </div>
        <button
          type="button"
          className="mt-3 flex w-full justify-center text-muted-foreground"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          aria-label={`${expanded ? "Hide" : "Show"} details for ${item.kpi.name}`}
        >
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
        {expanded && (
          <div className="mt-2 space-y-2 border-t pt-3 text-xs text-muted-foreground">
            {item.kpi.description && <p>{item.kpi.description}</p>}
            <p>Measurement frequency: {present(item.kpi.measurementFrequency)}</p>
            <p>Last measured: {present(item.kpi.lastMeasuredDate)}</p>
            {item.kpi.dataSourceDate && <p>Source date: {item.kpi.dataSourceDate}</p>}
            {sourceUrl && (
              <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[var(--color-brand-primary)] underline">
                View evidence source <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}
      </CardContent>
    </Card>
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
