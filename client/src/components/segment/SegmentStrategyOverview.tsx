import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, ExternalLink, FileText, Lightbulb, RefreshCw } from "lucide-react";
import { useLocation } from "wouter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import type { SegmentStrategyBrief } from "@shared/segmentStrategyBrief";

interface SegmentStrategyOverviewProps {
  divisionId: string;
  fallback: ReactNode | ((forStrategyDetail: boolean) => ReactNode);
}

export function SegmentStrategyOverview({ divisionId, fallback }: SegmentStrategyOverviewProps) {
  const config = useCompanyConfig();
  const resolved = useCompanyConfigResolved();
  const query = useQuery<{ brief: SegmentStrategyBrief | null }>({
    queryKey: ["segment-strategy-brief", config.id, divisionId],
    enabled: resolved && Boolean(config.id) && Boolean(divisionId),
    queryFn: async () => {
      const response = await tenantFetch(`/api/insights/segment-strategy/${encodeURIComponent(divisionId)}`, {
        headers: { "x-config-id": config.id },
      });
      if (!response.ok) throw new Error("Unable to load the source-backed strategy.");
      return response.json();
    },
    staleTime: 24 * 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const legacyOverview = (forStrategyDetail = false) => typeof fallback === "function" ? fallback(forStrategyDetail) : fallback;

  if (!resolved || query.isLoading) {
    return <>{legacyOverview()}<p className="text-xs text-muted-foreground" data-testid="segment-strategy-loading">Checking reviewed strategy sources…</p></>;
  }

  if (query.isError) {
    return (
      <>
        {legacyOverview()}
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950" data-testid="segment-strategy-error">
          <span>Source-backed strategy could not be loaded. Reported segment metrics remain available.</span>
          <Button variant="outline" size="sm" onClick={() => query.refetch()}><RefreshCw className="mr-1.5 h-3.5 w-3.5" />Retry</Button>
        </div>
      </>
    );
  }

  return query.data?.brief ? <SourceBackedStrategyPanel brief={query.data.brief} reportedDetails={legacyOverview(true)} /> : <>{legacyOverview()}</>;
}

export function SourceBackedStrategyPanel({ brief, reportedDetails }: { brief: SegmentStrategyBrief; reportedDetails?: ReactNode }) {
  const [, navigate] = useLocation();
  return (
    <section className="rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/60 p-4 sm:p-5" aria-labelledby="segment-strategy-title" data-testid="segment-strategy-brief">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Badge className="mb-2 border border-indigo-200 bg-indigo-100 text-indigo-800 hover:bg-indigo-100">Source-backed Strategy</Badge>
          <h2 id="segment-strategy-title" className="text-lg font-semibold text-slate-950">{brief.title || `${brief.segmentName} strategy`}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-700">{brief.summary}</p>
          <p className="mt-2 border-l-2 border-indigo-300 pl-3 text-sm leading-5 text-slate-700"><span className="font-semibold text-slate-950">Segment purpose: </span>{brief.purpose}</p>
        </div>
        <FileText className="hidden h-7 w-7 shrink-0 text-indigo-500 sm:block" aria-hidden="true" />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {brief.proofPoints.map((point, index) => (
          <article key={`${point.name}-${point.period}-${index}`} className="min-w-0 rounded-lg border border-slate-200 bg-white/90 p-3">
            <p className="text-lg font-bold leading-tight text-slate-950">{point.value}</p>
            <p className="mt-1 text-xs font-medium text-slate-700">{point.name}</p>
            <a href={point.source.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 text-[11px] text-indigo-700 hover:underline">
              <span className="truncate">{point.source.title} · {point.source.period || point.period}</span><ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          </article>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 xl:grid-cols-3">
        {brief.priorities.map((priority, index) => (
          <article key={priority.id} className="flex min-w-0 flex-col rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start gap-2"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800">{index + 1}</span><h3 className="text-sm font-semibold leading-5 text-slate-950">{priority.title}</h3></div>
            <div className="mt-3 space-y-3 text-xs leading-5">
              <div><p className="font-semibold uppercase tracking-wide text-slate-500">Reported evidence</p><p className="mt-0.5 text-slate-700">{priority.reportedFact}</p></div>
              <div className="rounded-md bg-indigo-50 p-2.5"><p className="font-semibold uppercase tracking-wide text-indigo-700">Proposed action</p><p className="mt-0.5 text-slate-800">{priority.proposedAction}</p></div>
              <div className="flex gap-2"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" /><div><p className="font-semibold uppercase tracking-wide text-sky-700">Discussion question</p><p className="mt-0.5 text-slate-700">{priority.discussionQuestion}</p></div></div>
            </div>
            <div className="mt-auto border-t border-slate-100 pt-3">
              <div className="flex flex-wrap gap-x-3 gap-y-1">{priority.sources.map((source, sourceIndex) => <a key={`${source.url}-${sourceIndex}`} href={source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline">{source.title} ({source.period})<ExternalLink className="h-3 w-3" aria-hidden="true" /></a>)}</div>
              {priority.linkedProjectId ? <button type="button" onClick={() => navigate(`/project/${priority.linkedProjectId}`)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">{priority.linkedProjectName || "Related planning workstream"}<ArrowUpRight className="h-3 w-3" aria-hidden="true" /></button> : <p className="mt-2 text-xs text-slate-500">Planning workstream not linked.</p>}
            </div>
          </article>
        ))}
      </div>
      <details className="mt-4 rounded-lg border border-slate-200 bg-white/70 p-3">
        <summary className="cursor-pointer text-sm font-semibold text-slate-800">Reported KPI detail &amp; disclosure</summary>
        <p className="mt-2 text-xs leading-5 text-slate-600">{brief.disclosure}</p>
        {reportedDetails && <div className="mt-4 border-t border-slate-200 pt-4">{reportedDetails}</div>}
      </details>
    </section>
  );
}