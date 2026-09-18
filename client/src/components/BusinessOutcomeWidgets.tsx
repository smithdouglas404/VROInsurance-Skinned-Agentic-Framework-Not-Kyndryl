import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, TrendingUp, Target, Users } from "lucide-react";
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

function OutcomeDetail({ card, onClose }: { card: BusinessOutcomeCard | null; onClose: () => void }) {
  return (
    <Sheet open={card !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{card?.title}</SheetTitle>
          <SheetDescription>{card?.detail}</SheetDescription>
        </SheetHeader>
        <ul className="mt-5 space-y-2" data-testid="business-outcome-detail-list">
          {card?.rows.length === 0 && <li className="rounded-lg border border-dashed p-3 text-sm text-slate-500">No supporting items are available.</li>}
          {card?.rows.map((row) => (
            <li key={row.id}>
              {row.href ? (
                <Link href={row.href} className="block rounded-lg border p-3 text-sm hover:bg-slate-50">
                  <OutcomeRow row={row} />
                </Link>
              ) : (
                <div className="rounded-lg border p-3 text-sm"><OutcomeRow row={row} /></div>
              )}
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}

function OutcomeRow({ row }: { row: BusinessOutcomeRow }) {
  const status = row.status ?? "not-set";
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="min-w-0 font-medium text-slate-800">{row.title}</span>
      <div className="shrink-0 text-right">
        <p className="font-semibold text-slate-800">{row.value}</p>
        {row.target && <p className="text-[11px] text-slate-500">Target: {row.target}</p>}
        <p className={`text-[11px] ${STATUS_CLASS[status]}`}>{STATUS_LABEL[status]}</p>
      </div>
    </div>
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
            <p className="mt-2 text-[11px] text-slate-500">{card.detail}</p>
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