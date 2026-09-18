import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, ChevronDown, ChevronRight, TrendingUp, Target, Users } from "lucide-react";
import { Link } from "wouter";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { BusinessOutcomeId, BusinessOutcomeRow, BusinessOutcomeCard, BusinessOutcomesResponse } from "@shared/businessOutcomes";
export type { BusinessOutcomeId } from "@shared/businessOutcomes";

const OUTCOME_ICONS = {
  "business-benefits": BadgeCheck,
  "business-return": TrendingUp,
  "business-goals": Target,
  "business-customer-impact": Users,
};

const TONE_CLASS = {
  positive: "text-emerald-700",
  warning: "text-amber-700",
  neutral: "text-slate-600",
} as const;

const STATUS_CLASS = {
  "on-track": "text-emerald-700",
  "at-risk": "text-amber-700",
  "not-set": "text-slate-500",
} as const;

const STATUS_LABEL = {
  "on-track": "On track",
  "at-risk": "At risk",
  "not-set": "Not set",
} as const;

const OUTCOME_ORDER: BusinessOutcomeId[] = [
  "business-benefits",
  "business-return",
  "business-goals",
  "business-customer-impact",
];

function CalculationDetail({ calculation }: { calculation: NonNullable<BusinessOutcomeCard["calculation"]> }) {
  return (
    <section className="rounded-xl border border-violet-100 bg-violet-50/55 p-4" data-testid="business-outcome-calculation">
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-violet-700">How this is calculated</p>
      <p className="mt-2 font-semibold leading-snug text-slate-800">{calculation.formula}</p>
      {calculation.substitution && <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{calculation.substitution}</p>}
      {calculation.inputs.length > 0 && (
        <dl className="mt-3 grid gap-2 border-t border-violet-100 pt-3">
          {calculation.inputs.map((input) => (
            <div key={`${input.label}-${input.value}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
              <dt className="min-w-0 break-words text-slate-600">{input.label}</dt>
              <dd className="max-w-full break-words text-right font-semibold text-slate-800">{input.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function SourceLink({ source }: { source: NonNullable<BusinessOutcomeRow["source"]> }) {
  const className = "mt-2 inline-flex text-xs font-medium text-violet-700 underline decoration-violet-300 underline-offset-2 hover:text-violet-900";
  return source.href
    ? <a href={source.href} className={className} data-testid="business-outcome-source-link">{source.label}</a>
    : <p className="mt-2 text-xs text-slate-500">{source.label}</p>;
}

function OutcomeRow({ row, depth = 0 }: { row: BusinessOutcomeRow; depth?: number }) {
  const [expanded, setExpanded] = useState(false);
  const hasDetail = Boolean(row.calculation || row.children?.length);
  const hasChildren = Boolean(row.children?.length);
  const rowSummary = (
    <>
      <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
        <span className="min-w-0 font-medium text-slate-800">{row.title}</span>
        <div className="shrink-0 text-right">
          <p className="font-semibold text-slate-800">{row.value}</p>
          {row.target && <p className="text-[11px] text-slate-500">Target: {row.target}</p>}
          {row.status && <p className={`text-[11px] ${STATUS_CLASS[row.status]}`}>{STATUS_LABEL[row.status]}</p>}
        </div>
      </div>
    </>
  );
  return (
    <article className={`rounded-xl border border-slate-200 bg-white p-3.5 ${depth ? "bg-slate-50/50" : ""}`} data-testid={`business-outcome-row-${row.id}`}>
      <div className="flex items-start gap-2">
        {hasDetail && (
          <button
            type="button"
            className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-violet-50 hover:text-violet-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
            onClick={() => setExpanded((open) => !open)}
            aria-expanded={expanded}
            aria-controls={`business-outcome-row-detail-${row.id}`}
            aria-label={`${expanded ? "Collapse" : "Expand"} ${row.title} details`}
            data-testid={`button-expand-business-outcome-row-${row.id}`}
          >
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        )}
        {row.href ? <Link href={row.href} className="min-w-0 flex-1 rounded-sm hover:text-violet-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600">{rowSummary}</Link> : <div className="min-w-0 flex-1">{rowSummary}</div>}
      </div>
      {row.source && <div className="ml-8"><SourceLink source={row.source} /></div>}
      {expanded && (
        <div id={`business-outcome-row-detail-${row.id}`} className="ml-8 mt-3 space-y-3 border-l border-violet-200 pl-3" data-testid={`business-outcome-row-detail-${row.id}`}>
          {row.calculation && <CalculationDetail calculation={row.calculation} />}
          {hasChildren && (
            <div className="space-y-2" data-testid={`business-outcome-children-${row.id}`}>
              {row.children!.map((child) => <OutcomeRow key={child.id} row={child} depth={depth + 1} />)}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function OutcomeDetail({ card, onClose }: { card: BusinessOutcomeCard | null; onClose: () => void }) {
  return (
    <Sheet open={card !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent className="w-[min(100vw,760px)] max-w-[760px] overflow-y-auto sm:max-w-[760px]" data-testid="business-outcome-detail-sheet">
        <SheetHeader>
          <SheetTitle>{card?.title}</SheetTitle>
          <SheetDescription>{card?.detail}</SheetDescription>
        </SheetHeader>
        {card?.calculation && <div className="mt-5"><CalculationDetail calculation={card.calculation} /></div>}
        <ul className="mt-5 space-y-2" data-testid="business-outcome-detail-list">
          {card?.rows.length === 0 && <li className="rounded-lg border border-dashed p-3 text-sm text-slate-500">No supporting items are available.</li>}
          {card?.rows.map((row) => (
            <li key={row.id}><OutcomeRow row={row} /></li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}

export function BusinessOutcomeWidgets({ widget }: { widget?: BusinessOutcomeId } = {}) {
  const config = useCompanyConfig();
  const resolved = useCompanyConfigResolved();
  const [detailCard, setDetailCard] = useState<BusinessOutcomeCard | null>(null);
  const query = useQuery<BusinessOutcomesResponse>({
    queryKey: ["business-outcomes", config.id],
    enabled: resolved,
    queryFn: async () => {
      const response = await tenantFetch("/api/business-outcomes", { headers: { "x-config-id": config.id } });
      if (!response.ok) throw new Error("Unable to load business outcomes.");
      const data: BusinessOutcomesResponse = await response.json();
      if (data.configId !== config.id) throw new Error("Business outcomes belong to a different company.");
      return data;
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  if (!resolved || query.isLoading) {
    return <div className="rounded-lg border p-3 text-xs text-slate-500" role="status" data-testid="business-outcomes-loading">Loading business outcomes…</div>;
  }
  if (query.isError) {
    return <div className="rounded-lg border p-3 text-xs" role="alert" data-testid="business-outcomes-error">
      Business outcomes unavailable. <button className="underline" onClick={() => query.refetch()}>Retry</button>
    </div>;
  }

  const cards = (query.data?.cards ?? [])
    .filter((card) => !widget || card.id === widget)
    .sort((a, b) => OUTCOME_ORDER.indexOf(a.id) - OUTCOME_ORDER.indexOf(b.id));
  if (cards.length === 0) {
    return <div className="rounded-lg border p-3 text-xs text-slate-500" data-testid="business-outcomes-empty">No business outcomes available yet.</div>;
  }

  return (
    <>
      <div className={widget ? "contents" : "grid grid-cols-1 sm:grid-cols-2 gap-3"} data-testid="business-outcome-widgets">
        {cards.map((card) => {
          const Icon = OUTCOME_ICONS[card.id];
          return (
          <div key={card.id} className="rounded-lg border border-purple-100 bg-white p-3" data-testid={`business-outcome-${card.id}`}>
            <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <Icon className="h-4 w-4 shrink-0 text-purple-600" />{card.title}
            </h4>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {card.value}<span className="ml-2 text-xs font-normal text-slate-500">{card.valueLabel}</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {card.breakdown.map((item) => <span key={item.label} className={TONE_CLASS[item.tone ?? "neutral"]}>{item.value} {item.label}</span>)}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{card.detail}</p>
            <Button variant="link" size="sm" className="mt-1 h-auto px-0 text-xs text-purple-700" onClick={() => setDetailCard(card)} data-testid={`button-${card.id}-details`}>
              {card.actionLabel} <ArrowRight className="ml-1 h-3 w-3" />
            </Button>
          </div>
          );
        })}
      </div>
      <OutcomeDetail card={detailCard} onClose={() => setDetailCard(null)} />
    </>
  );
}