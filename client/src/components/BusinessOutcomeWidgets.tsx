import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, ChevronDown, ChevronRight, TrendingUp, Target, Users } from "lucide-react";
import { Link } from "wouter";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { BusinessOutcomeId, BusinessOutcomeRow, BusinessOutcomeCard, BusinessOutcomesResponse } from "@shared/businessOutcomes";
import type { OutcomePeriod, OutcomeRecord, OutcomeRecordInput, OutcomeRecordsResponse } from "@shared/businessOutcomeRecords";
import { outcomePeriodKey, outcomeRecordKey } from "@shared/businessOutcomeRecords";
import { applyRecordedOutcomeEvidence } from "@shared/businessOutcomeRecordedEvidence";
import { OutcomeRecordsEditor } from "@/components/OutcomeRecordsEditor";
import {
  LOCAL_OUTCOME_RECORDS_QUERY,
  OUTCOME_PERIOD_QUERY,
  makeLocalOutcomeRecord,
  mergeLocalOutcomeRecords,
  periodsFromRecords,
} from "@/lib/outcomeRecordClient";
export type { BusinessOutcomeId } from "@shared/businessOutcomes";

const OUTCOME_ICONS = {
  "business-benefits": BadgeCheck,
  "business-return": TrendingUp,
  "business-planning-scenario": TrendingUp,
  "business-goals": Target,
  "business-customer-impact": Users,
};

const TONE_CLASS = {
  positive: "text-emerald-700",
  negative: "text-red-700",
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
  "business-planning-scenario",
  "business-goals",
  "business-customer-impact",
];

const INTERNAL_MISSING_DATA_COPY = /\b(?:awaiting entry|not reported|not recorded|progress not reported|planning only|not aggregated|excluded\s*[-–—]\s*missing evidence|not scored|unavailable\s*[-–—])/i;

function displayableValue(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0 && !INTERNAL_MISSING_DATA_COPY.test(value);
}

function CalculationDetail({ calculation }: { calculation: NonNullable<BusinessOutcomeCard["calculation"]> }) {
  const formula = displayableValue(calculation.formula) ? calculation.formula : null;
  const substitution = displayableValue(calculation.substitution) ? calculation.substitution : null;
  const inputs = calculation.inputs.filter((input) => displayableValue(input.value));
  if (!formula && !substitution && inputs.length === 0) return null;

  return (
    <section className="rounded-xl border border-violet-100 bg-violet-50/55 p-4" data-testid="business-outcome-calculation">
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-violet-700">How this is calculated</p>
      {formula && <p className="mt-2 font-semibold leading-snug text-slate-800">{formula}</p>}
      {substitution && <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{substitution}</p>}
      {inputs.length > 0 && (
        <dl className="mt-3 grid gap-2 border-t border-violet-100 pt-3">
          {inputs.map((input) => (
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

function ComparisonDetail({ comparison }: { comparison: NonNullable<BusinessOutcomeCard["comparison"]> }) {
  const entries = [
    ["Baseline / reference", comparison.baseline],
    ["Target / plan", comparison.target],
    ["Current / forecast", comparison.current],
    ["Variance", comparison.variance],
  ].filter((entry): entry is [string, string] => displayableValue(entry[1]));
  const note = displayableValue(comparison.note) ? comparison.note : null;
  if (!entries.length && !note) return null;

  return (
    <section className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3" data-testid="business-outcome-comparison">
      <p className="text-xs font-semibold text-slate-700">{comparison.period}</p>
      <dl className="mt-2 space-y-2 text-xs">
        {entries.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-3 gap-y-1">
          <dt className="text-slate-500">{label}</dt>
          <dd className={`min-w-0 max-w-full break-words font-medium ${label === "Variance" ? TONE_CLASS[comparison.varianceTone ?? "neutral"] : "text-slate-800"}`}>{value}</dd>
        </div>)}
      </dl>
      {note && <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{note}</p>}
    </section>
  );
}

function SourceLink({ source }: { source: NonNullable<BusinessOutcomeRow["source"]> }) {
  const className = "mt-2 inline-flex text-xs font-medium text-violet-700 underline decoration-violet-300 underline-offset-2 hover:text-violet-900";
  const label = source.label
    .replace(/(?:^|[.;]\s*)No segment-level target is stated in this source\.?/gi, "")
    .replace(/;?\s*Demo operating target\b/gi, "")
    .replace(/[;,.]\s*$/, "")
    .trim();
  return source.href
    ? <a href={source.href} className={className} data-testid="business-outcome-source-link">{label}</a>
    : <p className="mt-2 text-xs text-slate-500">{label}</p>;
}

function OutcomeRow({ row, depth = 0 }: { row: BusinessOutcomeRow; depth?: number }) {
  const [expanded, setExpanded] = useState(false);
  const hasDetail = Boolean(row.calculation || row.children?.length);
  const hasChildren = Boolean(row.children?.length);
  const value = displayableValue(row.value) ? row.value : null;
  const target = displayableValue(row.target) ? row.target : null;
  const status = row.status === "not-set" ? null : row.status;
  const rowSummary = (
    <>
      <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
        <span className="min-w-0 font-medium text-slate-800">{row.title}</span>
        <div className="shrink-0 text-right">
          {value && <p className={`font-semibold ${row.valueTone ? TONE_CLASS[row.valueTone] : /^[−-]/.test(value) ? TONE_CLASS.negative : "text-slate-800"}`}>{value}</p>}
          {target && <p className="text-[11px] text-slate-500">Target: {target}</p>}
          {status && <p className={`text-[11px] ${STATUS_CLASS[status]}`}>{STATUS_LABEL[status]}</p>}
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
          {row.comparison && <ComparisonDetail comparison={row.comparison} />}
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
  const description = displayableValue(card?.detail) ? card.detail : null;
  return (
    <Sheet open={card !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent className="w-[min(100vw,760px)] max-w-[760px] overflow-y-auto sm:max-w-[760px]" data-testid="business-outcome-detail-sheet">
        <SheetHeader>
          <SheetTitle>{card?.title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        {card?.comparison && <ComparisonDetail comparison={card.comparison} />}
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
  const queryClient = useQueryClient();
  const [detailCard, setDetailCard] = useState<BusinessOutcomeCard | null>(null);
  const pendingWrite = useRef<AbortController | null>(null);
  const query = useQuery<BusinessOutcomesResponse>({
    queryKey: ["business-outcomes", config.id],
    enabled: resolved,
    queryFn: async () => {
      const response = await tenantFetch("/api/business-outcomes?recorded=false", { headers: { "x-config-id": config.id } });
      if (!response.ok) throw new Error("Unable to load business outcomes.");
      const data: BusinessOutcomesResponse = await response.json();
      if (data.configId !== config.id) throw new Error("Business outcomes belong to a different company.");
      return data;
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
  const recordsQuery = useQuery<OutcomeRecordsResponse>({
    queryKey: ["business-outcome-records", config.id],
    enabled: resolved,
    queryFn: async () => {
      const response = await tenantFetch("/api/business-outcome-records", { headers: { "x-config-id": config.id } });
      if (!response.ok) throw new Error("Unable to load recorded outcome evidence.");
      const data = await response.json() as OutcomeRecordsResponse;
      if (data.configId !== config.id) throw new Error("Outcome records belong to a different company.");
      if (!Array.isArray(data.subjects) || !Array.isArray(data.records) || typeof data.canEdit !== "boolean") {
        throw new Error("Recorded outcome evidence returned an invalid response.");
      }
      return data;
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
  const localQuery = useQuery<OutcomeRecord[]>({
    queryKey: [LOCAL_OUTCOME_RECORDS_QUERY, config.id],
    queryFn: async () => [],
    initialData: [],
    staleTime: Infinity,
  });
  const periodQuery = useQuery<string>({
    queryKey: [OUTCOME_PERIOD_QUERY, config.id],
    queryFn: async () => "latest",
    initialData: "latest",
    staleTime: Infinity,
  });

  useEffect(() => {
    pendingWrite.current?.abort();
    pendingWrite.current = null;
    setDetailCard(null);
    return () => pendingWrite.current?.abort();
  }, [config.id]);

  if (!resolved || query.isLoading || recordsQuery.isLoading) {
    return <div className="rounded-lg border p-3 text-xs text-slate-500" role="status" data-testid="business-outcomes-loading">Loading business outcomes…</div>;
  }
  if (query.isError || recordsQuery.isError) {
    return <div className="rounded-lg border p-3 text-xs" role="alert" data-testid="business-outcomes-error">
      {recordsQuery.isError ? "Recorded outcome evidence is unavailable; baseline values are hidden to avoid a misleading view." : "Business outcomes unavailable."}{" "}
      <button className="underline" onClick={() => { query.refetch(); recordsQuery.refetch(); }}>Retry</button>
    </div>;
  }

  const response = recordsQuery.data!;
  const localRecords = localQuery.data ?? [];
  const effectiveRecords = mergeLocalOutcomeRecords(response.records, localRecords);
  const periods = periodsFromRecords(effectiveRecords);
  const selection = periodQuery.data ?? "latest";
  const selectedPeriod: OutcomePeriod | null | undefined = selection === "latest"
    ? undefined
    : selection === "baseline"
      ? null
      : { periodStart: selection.split("/")[0], periodEnd: selection.split("/")[1] };
  const overlaid = applyRecordedOutcomeEvidence(query.data!, effectiveRecords, selectedPeriod);
  const cards = (overlaid.cards ?? [])
    .filter((card) => !widget || card.id === widget)
    .sort((a, b) => OUTCOME_ORDER.indexOf(a.id) - OUTCOME_ORDER.indexOf(b.id));
  if (cards.length === 0) {
    return <div className="rounded-lg border p-3 text-xs text-slate-500" data-testid="business-outcomes-empty">No business outcomes available yet.</div>;
  }

  return (
    <div className={widget ? "min-w-0" : "contents"}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2 rounded-lg border border-purple-100 bg-white p-3" data-testid="business-outcome-period-controls">
        <div>
          <label htmlFor={`business-outcome-period-${config.id}-${widget ?? "all"}`} className="block text-xs font-semibold text-slate-700">Outcome period</label>
          <select
            id={`business-outcome-period-${config.id}-${widget ?? "all"}`}
            value={selection}
             onChange={(event) => queryClient.setQueryData<string>([OUTCOME_PERIOD_QUERY, config.id], event.target.value)}
            className="mt-1 h-8 rounded-md border border-slate-200 bg-white px-2 text-xs"
          >
            <option value="latest">Latest recorded period</option>
            <option value="baseline">Model baseline only</option>
            {selection !== "latest" && selection !== "baseline" && !periods.some((period) => outcomePeriodKey(period) === selection) &&
              <option value={selection}>{selection.replace("/", " – ")} (no records)</option>}
            {periods.map((period) => <option key={outcomePeriodKey(period)} value={outcomePeriodKey(period)}>{period.periodStart} – {period.periodEnd}</option>)}
          </select>
        </div>
        <p className="text-[11px] text-slate-500">
          {selection === "baseline" ? "Reference values" : selection === "latest" ? (periods.length ? "Latest common reporting period" : "Current references") : `Actual vs target for ${selection.replace("/", " – ")}`}
        </p>
      </div>
      <div className={widget ? "contents" : "grid grid-cols-1 sm:grid-cols-2 gap-3"} data-testid="business-outcome-widgets">
        {cards.map((card) => {
          const Icon = OUTCOME_ICONS[card.id];
          const cardValue = displayableValue(card.value) ? card.value : null;
          const breakdown = card.breakdown.filter((item) => displayableValue(item.value));
          const detail = displayableValue(card.detail) ? card.detail : null;
          return (
          <div key={card.id} className="rounded-lg border border-purple-100 bg-white p-3" data-testid={`business-outcome-${card.id}`}>
            <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <Icon className="h-4 w-4 shrink-0 text-purple-600" />{card.title}
            </h4>
            {cardValue && <p className="mt-2 text-2xl font-bold text-slate-900">
              {cardValue}<span className="ml-2 text-xs font-normal text-slate-500">{card.valueLabel}</span>
            </p>}
            {breakdown.length > 0 && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {breakdown.map((item) => <span key={item.label} className={TONE_CLASS[item.tone ?? "neutral"]}>{item.value} {item.label}</span>)}
            </div>}
            {detail && <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{detail}</p>}
            {card.comparison && <ComparisonDetail comparison={card.comparison} />}
            <Button variant="link" size="sm" className="mt-1 h-auto px-0 text-xs text-purple-700" onClick={() => setDetailCard(card)} data-testid={`button-${card.id}-details`}>
              {card.actionLabel} <ArrowRight className="ml-1 h-3 w-3" />
            </Button>
          </div>
          );
        })}
      </div>
      <OutcomeRecordsEditor
        configId={config.id}
        canEdit={response.canEdit}
        subjects={response.subjects}
        savedRecords={response.records}
        localRecords={localRecords}
        onLocalRecordsChange={(records) => queryClient.setQueryData<OutcomeRecord[]>([LOCAL_OUTCOME_RECORDS_QUERY, config.id], records)}
        onPersist={async (input: OutcomeRecordInput, id?: string) => {
          if (!response.canEdit) {
            const prior = localRecords.find((record) => record.id === id);
            const next = makeLocalOutcomeRecord(config.id, input, prior);
            next.subjectName = response.subjects.find((subject) => subject.kind === input.kind && subject.id === input.subjectId)?.name;
            queryClient.setQueryData<OutcomeRecord[]>([LOCAL_OUTCOME_RECORDS_QUERY, config.id], (current = []) => [
              ...current.filter((record) => record.id !== prior?.id && outcomeRecordKey(record) !== outcomeRecordKey(next)),
              next,
            ]);
            return;
          }
          const controller = new AbortController();
          pendingWrite.current?.abort();
          pendingWrite.current = controller;
          const isUpdate = Boolean(id && !id.startsWith("local:"));
          const result = await tenantFetch(isUpdate ? `/api/business-outcome-records/${encodeURIComponent(id!)}` : "/api/business-outcome-records", {
            method: isUpdate ? "PUT" : "POST",
            headers: { "x-config-id": config.id, "content-type": "application/json" },
            body: JSON.stringify(input),
            signal: controller.signal,
          });
          if (!result.ok) {
            const detail = await result.text();
            throw new Error(detail || "Unable to save the outcome record.");
          }
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["business-outcome-records", config.id] }),
            queryClient.invalidateQueries({ queryKey: ["business-outcomes", config.id] }),
          ]);
        }}
        onDelete={async (id: string) => {
          if (!response.canEdit) throw new Error("You do not have permission to delete saved outcome records.");
          const controller = new AbortController();
          pendingWrite.current?.abort();
          pendingWrite.current = controller;
          const result = await tenantFetch(`/api/business-outcome-records/${encodeURIComponent(id)}`, {
            method: "DELETE",
            headers: { "x-config-id": config.id },
            signal: controller.signal,
          });
          if (!result.ok) {
            const detail = await result.text();
            throw new Error(detail || "Unable to delete the outcome record.");
          }
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["business-outcome-records", config.id] }),
            queryClient.invalidateQueries({ queryKey: ["business-outcomes", config.id] }),
          ]);
        }}
      />
      <OutcomeDetail card={detailCard} onClose={() => setDetailCard(null)} />
    </div>
  );
}