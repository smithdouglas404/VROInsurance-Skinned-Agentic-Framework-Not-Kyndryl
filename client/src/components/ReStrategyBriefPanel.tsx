import { ArrowUpRight, Building2, ExternalLink, MessageCircleQuestion } from "lucide-react";
import type { ReStrategyBrief } from "@shared/reStrategyBrief";
import { Badge } from "@/components/ui/badge";
import { safeExternalHref } from "@/lib/externalLinks";

function SourceLink({
  source,
  className,
}: {
  source: ReStrategyBrief["priorities"][number]["sources"][number];
  className: string;
}) {
  const href = safeExternalHref(source.url);
  const label = `${source.title} (${source.period})`;
  return (
    <span className="inline-flex min-w-0 flex-col">
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={className}
          title={`${source.title} (opens in a new tab)`}
        >
          <span className="truncate">{label}</span>
          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : (
        <span className="text-xs text-slate-600">{label} — source link unavailable</span>
      )}
      {source.availabilityNote && (
        <span className="mt-0.5 text-[10px] leading-4 text-slate-500">{source.availabilityNote}</span>
      )}
    </span>
  );
}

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
            <SourceLink
              source={proofPoint.source}
              className="mt-1 inline-flex max-w-full items-center gap-1 text-[11px] text-indigo-700 hover:underline"
            />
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
                  <SourceLink
                    key={`${priority.id}-${source.title}-${source.url}-${source.period}-${sourceIndex}`}
                    source={source}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"
                  />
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