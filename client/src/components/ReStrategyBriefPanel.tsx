import { ArrowUpRight, Building2, ExternalLink, MessageCircleQuestion } from "lucide-react";
import type { ReStrategyBrief } from "@shared/reStrategyBrief";
import { Badge } from "@/components/ui/badge";

interface ReStrategyBriefPanelProps {
  brief: ReStrategyBrief;
  onRelatedProjectClick?: (projectId: string) => void;
}

export function ReStrategyBriefPanel({
  brief,
  onRelatedProjectClick,
}: ReStrategyBriefPanelProps) {
  return (
    <section
      className="rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/60 p-4 sm:p-5"
      aria-labelledby="re-strategy-brief-title"
      data-testid="re-strategy-brief"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Badge className="mb-2 border border-indigo-200 bg-indigo-100 text-indigo-800 hover:bg-indigo-100">
            Source-backed strategy
          </Badge>
          <h3 id="re-strategy-brief-title" className="text-lg font-semibold text-slate-950">
            {brief.title}
          </h3>
          <p className="mt-1 max-w-4xl text-sm leading-6 text-slate-700">{brief.summary}</p>
        </div>
        <Building2 className="hidden h-7 w-7 shrink-0 text-indigo-500 sm:block" aria-hidden="true" />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {brief.proofPoints.map((proofPoint, proofPointIndex) => (
          <div
            key={`${proofPoint.name}-${proofPoint.period}-${proofPoint.source.title}-${proofPointIndex}`}
            className="min-w-0 rounded-lg border border-slate-200 bg-white/90 p-3"
          >
            <p className="text-lg font-bold leading-tight text-slate-950">{proofPoint.value}</p>
            <p className="mt-1 text-xs font-medium text-slate-700">{proofPoint.name}</p>
            <a
              href={proofPoint.source.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex max-w-full items-center gap-1 text-[11px] text-indigo-700 hover:underline"
              title={proofPoint.source.title}
            >
              <span className="truncate">
                {proofPoint.source.title} · {proofPoint.source.period}
              </span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 xl:grid-cols-3">
        {brief.priorities.map((priority, index) => (
          <article
            key={priority.id}
            className="flex min-w-0 flex-col rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-start gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800">
                {index + 1}
              </span>
              <h4 className="text-sm font-semibold leading-5 text-slate-950">{priority.title}</h4>
            </div>

            <div className="mt-3 space-y-3 text-xs leading-5">
              <div>
                <p className="font-semibold uppercase tracking-wide text-slate-500">Reported fact</p>
                <p className="mt-0.5 text-slate-700">{priority.reportedFact}</p>
              </div>
              <div className="rounded-md bg-indigo-50 p-2.5">
                <p className="font-semibold uppercase tracking-wide text-indigo-700">Proposed action</p>
                <p className="mt-0.5 text-slate-800">{priority.proposedAction}</p>
              </div>
              <div className="flex items-start gap-2">
                <MessageCircleQuestion className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
                <div>
                  <p className="font-semibold uppercase tracking-wide text-sky-700">Discussion question</p>
                  <p className="mt-0.5 text-slate-700">{priority.discussionQuestion}</p>
                </div>
              </div>
            </div>

            <div className="mt-auto border-t border-slate-100 pt-3">
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {priority.sources.map((source, sourceIndex) => (
                  <a
                    key={`${priority.id}-${source.title}-${source.url}-${source.period}-${sourceIndex}`}
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"
                    title={source.title}
                  >
                    {source.title} ({source.period})
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                ))}
              </div>
              {priority.linkedProjectId && (
                <a
                  href={`/project/${encodeURIComponent(priority.linkedProjectId)}`}
                  onClick={(event) => {
                    if (onRelatedProjectClick) {
                      event.preventDefault();
                      onRelatedProjectClick(priority.linkedProjectId);
                    }
                  }}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                >
                  Related planning workstream
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
          </article>
        ))}
      </div>

      <p className="mt-3 text-xs leading-5 text-slate-500">{brief.disclosure}</p>
    </section>
  );
}