import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight, BriefcaseBusiness, Building2, ChevronDown, CircleDot, Clock3, Coins,
  ExternalLink, Layers3, RefreshCw, ShieldAlert, Sparkles, Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { isOpportunityRecord } from "@shared/businessCaseLifecycle";
import { tenantFetch } from "@/lib/queryClient";
import { fetchValueStreamsDashboard, valueStreamsDashboardQueryKey } from "@/lib/value-streams-dashboard";
import { useVroPortfolio, type VroStreamSummary } from "@/hooks/useVroPortfolio";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { vroPortfolioTotals } from "@shared/vroPortfolio";
import type { BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import type { BusinessOutcomeRow } from "@shared/businessOutcomes";
import ValueSimulationPanel from "@/components/value/ValueSimulationPanel";
import { exactValueTrackedProjectIds } from "@/lib/valueTracking";

type CaseRecord = { businessCase: { id: string; name: string }; lifecycle: BusinessCaseLifecycle };
type CasesResponse = { cases: CaseRecord[] };
type StreamProject = { id: string; name: string; status: string };
type LegacyBusinessCase = {
  id: string; name: string; status?: string | null;
  linkedProjects?: string[] | null;
};
type StreamCaseLink = { id: string; name: string; type: "Opportunity" | "Business Case"; stage: string; href: string };

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}

function StageCount({ label, count, current }: { label: string; count: number; current: boolean }) {
  return (
    <div className={`min-w-[112px] rounded-xl border px-3 py-3 ${current ? "border-[#2b6257] bg-[#e8f1ec]" : "border-[#dce5df] bg-[#f7f8f4]"}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[.13em] text-[#63736d]">{label}</span>
        <span className={`font-mono text-lg font-semibold tabular-nums ${current ? "text-[#24574c]" : "text-[#43534d]"}`}>{count}</span>
      </div>
    </div>
  );
}

function StreamHealth({ health }: { health: string }) {
  const value = health.toLowerCase();
  const atRisk = /risk|red|blocked|critical|behind/.test(value);
  const tone = atRisk ? "text-[#a44d3c] bg-[#f8ece7]" : /amber|watch|caution/.test(value) ? "text-[#8a682b] bg-[#f5f0e2]" : "text-[#3d7566] bg-[#e8f1ec]";
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-semibold ${tone}`}><CircleDot className="h-3 w-3" />{health || "Health not reported"}</span>;
}

function SummaryBasisRow({ row, testId }: { row: BusinessOutcomeRow; testId: string }) {
  return <details className="av-summary-basis-row" data-testid={testId}>
    <summary><span>{row.title}</span><strong>{row.value}</strong></summary>
    {row.comparison && <section className="av-summary-basis-row-detail">
      <strong>Period: {row.comparison.period}</strong>
      <dl>
        <div><dt>Baseline</dt><dd>{row.comparison.baseline}</dd></div>
        <div><dt>Target</dt><dd>{row.comparison.target}</dd></div>
        <div><dt>Current</dt><dd>{row.comparison.current}</dd></div>
        <div><dt>Variance</dt><dd>{row.comparison.variance}</dd></div>
      </dl>
      {row.comparison.note && <p>{row.comparison.note}</p>}
    </section>}
    {row.source && (row.source.href
      ? <a className="av-summary-basis-source" href={row.source.href}>{row.source.label}</a>
      : <p className="av-summary-basis-source">{row.source.label}</p>)}
    {row.calculation && <section className="av-summary-basis-calculation">
      <strong>Calculation</strong>
      <p>{row.calculation.formula}</p>
      {row.calculation.substitution && <p>{row.calculation.substitution}</p>}
      {row.calculation.inputs.length > 0 && <dl>
        {row.calculation.inputs.map(input => <div key={`${input.label}-${input.value}`}>
          <dt>{input.label}</dt><dd>{input.value}</dd>
        </div>)}
      </dl>}
    </section>}
    {row.children?.map((child, index) => <SummaryBasisRow key={child.id} row={child} testId={`${testId}-child-${index}`} />)}
  </details>;
}

export function ValueCommandCenter({ compact = false, countsOnly = false }: { compact?: boolean; countsOnly?: boolean } = {}) {
  const company = useCompanyConfig();
  const configResolved = useCompanyConfigResolved();
  const isAllianz = company.id === ALLIANZ_VRO_CONFIG_ID;
  const vro = useVroPortfolio();
  const [simulationOpen, setSimulationOpen] = useState(false);
  const [expandedStreamId, setExpandedStreamId] = useState<string | null>(null);
  const streamsQuery = useQuery({
    queryKey: valueStreamsDashboardQueryKey(company.id),
    enabled: !!company.id,
    queryFn: () => fetchValueStreamsDashboard<{ valueStreams: VroStreamSummary[] }>(company.id),
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
  const casesQuery = useQuery({
    queryKey: ["value-command-cases", company.id],
    enabled: configResolved && isAllianz && !!company.id,
    queryFn: async () => readJson<CasesResponse>(
      await tenantFetch("/api/business-case-lifecycle", { headers: { "x-config-id": company.id } }),
    ),
    staleTime: 30_000,
  });
  const catalogQuery = useQuery<{ businessCases: LegacyBusinessCase[] }>({
    queryKey: ["value-command-catalog", company.id],
    enabled: configResolved && isAllianz && !!company.id,
    queryFn: async () => readJson(await tenantFetch("/api/business-cases", { headers: { "x-config-id": company.id } })),
    staleTime: 30_000,
  });

  const streams = streamsQuery.data?.valueStreams ?? (isAllianz ? vro.streams : []);
  const projects = useMemo<StreamProject[]>(() => {
    const source = isAllianz
      ? [...vro.projects.map(project => ({ id: project.id, name: project.name, status: project.status })),
        ...streams.flatMap(stream => [...stream.projects.division, ...stream.projects.theme])]
      : streams.flatMap(stream => [...stream.projects.division, ...stream.projects.theme]);
    const unique = new Map<string, StreamProject>();
    source.forEach(project => {
      if (project?.id && !unique.has(project.id)) unique.set(project.id, { id: project.id, name: project.name, status: project.status });
    });
    return [...unique.values()];
  }, [isAllianz, vro.projects, streams]);

  const cases = casesQuery.data?.cases ?? [];
  const legacyCases = catalogQuery.data?.businessCases ?? [];
  const lifecycleProjectReferences = cases.map(item => ({
    linkedProjects: [item.lifecycle.projectId, item.lifecycle.intake.existingProjectId],
  }));
  const valueTrackedProjectIds = useMemo(
    () => exactValueTrackedProjectIds(projects, [...legacyCases, ...lifecycleProjectReferences]),
    [cases, legacyCases, projects],
  );
  const casesByStream = useMemo(() => {
    const lifecycleById = new Map(cases.map(item => [item.lifecycle.caseId, item]));
    const allProjects = new Map(projects.map(project => [project.id, project]));
    const nameMatches = new Map<string, string[]>();
    for (const project of projects) {
      nameMatches.set(project.name, [...(nameMatches.get(project.name) ?? []), project.id]);
    }
    const linked = new Map<string, { projects: StreamProject[]; cases: StreamCaseLink[] }>();
    for (const stream of streams) {
      const streamProjects = [...stream.projects.division, ...stream.projects.theme]
        .reduce<StreamProject[]>((items, project) => {
          if (!items.some(item => item.id === project.id)) items.push(project);
          return items;
        }, []);
      const projectIds = new Set(streamProjects.map(project => project.id));
      const projectRefs = new Set<string>(projectIds);
      streamProjects.forEach(project => projectRefs.add(project.name));
      const streamCases = new Map<string, StreamCaseLink>();
      for (const item of legacyCases) {
        const hasExactProjectLink = (item.linkedProjects ?? []).some(reference => {
          if (projectIds.has(reference)) return true;
          const exactNameMatches = nameMatches.get(reference) ?? [];
          return exactNameMatches.length === 1 && projectIds.has(exactNameMatches[0]);
        });
        if (!hasExactProjectLink) continue;
        const lifecycle = lifecycleById.get(item.id)?.lifecycle;
        const opportunity = lifecycle ? isOpportunityRecord(lifecycle) : false;
        streamCases.set(item.id, {
          id: item.id,
          name: item.name,
          type: opportunity ? "Opportunity" : "Business Case",
          stage: lifecycle?.stage.replaceAll("-", " ") || item.status || "Saved",
          href: lifecycle
            ? opportunity
              ? `/dashboard?tab=opportunities&case=${encodeURIComponent(item.id)}`
              : `/dashboard?tab=business-cases&view=value-pipeline&case=${encodeURIComponent(item.id)}`
            : `/dashboard?tab=business-cases&case=${encodeURIComponent(item.id)}`,
        });
      }
      for (const item of cases) {
        const lifecycle = item.lifecycle;
        const linkedByStream = lifecycle.intake.valueStreamId === stream.id ||
          (!!lifecycle.projectId && projectIds.has(lifecycle.projectId)) ||
          (!!lifecycle.intake.existingProjectId && projectIds.has(lifecycle.intake.existingProjectId));
        if (!linkedByStream || streamCases.has(lifecycle.caseId)) continue;
        const opportunity = isOpportunityRecord(lifecycle);
        streamCases.set(lifecycle.caseId, {
          id: lifecycle.caseId,
          name: item.businessCase.name,
          type: opportunity ? "Opportunity" : "Business Case",
          stage: lifecycle.stage.replaceAll("-", " "),
          href: opportunity
            ? `/dashboard?tab=opportunities&case=${encodeURIComponent(lifecycle.caseId)}`
            : `/dashboard?tab=business-cases&view=value-pipeline&case=${encodeURIComponent(lifecycle.caseId)}`,
        });
      }
      linked.set(stream.id, {
        projects: streamProjects.map(project => allProjects.get(project.id) ?? project),
        cases: [...streamCases.values()],
      });
    }
    return linked;
  }, [cases, legacyCases, projects, streams]);
  const pipeline = useMemo(() => ({
    draft: cases.filter(item => item.lifecycle.stage === "draft" || item.lifecycle.stage === "returned").length,
    assessment: cases.filter(item => item.lifecycle.stage === "assessment-approved").length,
    executive: cases.filter(item => item.lifecycle.stage === "executive-review").length,
    ready: cases.filter(item => item.lifecycle.stage === "investment-ready").length,
    approved: cases.filter(item => item.lifecycle.stage === "approved" || item.lifecycle.stage === "converted").length,
    deferred: cases.filter(item => item.lifecycle.stage === "deferred" || item.lifecycle.stage === "rejected").length,
  }), [cases]);

  const loading = isAllianz ? vro.isLoading || casesQuery.isLoading || catalogQuery.isLoading || streamsQuery.isLoading : streamsQuery.isLoading;
  const error = isAllianz ? vro.error || casesQuery.error?.message || catalogQuery.error?.message || streamsQuery.error?.message : streamsQuery.error?.message;
  const retry = () => {
    if (isAllianz) {
      void vro.refresh();
      void casesQuery.refetch();
      void catalogQuery.refetch();
      void streamsQuery.refetch();
    } else void streamsQuery.refetch();
  };
  const totals = isAllianz && vro.state ? vroPortfolioTotals(vro.state) : null;
  const formatter = new Intl.NumberFormat(undefined, { style: "currency", currency: "EUR", notation: "compact", maximumFractionDigits: 1 });
  const outcomeValue = (id: string, fallback: string) => vro.outcomes.find(outcome => outcome.id === id)?.value ?? fallback;
  const metrics = isAllianz && totals ? [
    { id: "business-planning-scenario", label: "Planning scenario", value: outcomeValue("business-planning-scenario", formatter.format(totals.forecast)), note: "Portfolio outlook", icon: Coins },
    { id: "business-benefits", label: "Benefits realization", value: outcomeValue("business-benefits", "Not available"), note: "Current outcome measure", icon: Target },
    { id: "business-return", label: "Investment return", value: outcomeValue("business-return", "Not available"), note: "Portfolio return scenario", icon: ShieldAlert },
    { id: "finance-validated", label: "Finance validated", value: formatter.format(totals.delivered), note: "Approved benefit versions", icon: BriefcaseBusiness },
  ] : [];

  if (compact || countsOnly) {
    const opportunityIds = new Set(cases.filter(item => isOpportunityRecord(item.lifecycle)).map(item => item.lifecycle.caseId));
    const caseIds = new Set([...(catalogQuery.data?.businessCases.map(item => item.id) ?? []),
      ...cases.filter(item => !isOpportunityRecord(item.lifecycle)).map(item => item.lifecycle.caseId)]);
    opportunityIds.forEach(id => caseIds.delete(id));
    return <section aria-label="Portfolio value summary" className="av-summary" data-testid="value-command-summary">
      {loading ? <p role="status">Loading portfolio summary…</p> : error ? <div role="alert">Portfolio summary could not load. {error} <button className="av-button" onClick={retry}>Retry</button></div> : <>
        <div className="av-summary-counts">
          <Link href="/dashboard?tab=opportunities"><strong>{opportunityIds.size}</strong> Opportunities</Link>
          <Link href="/dashboard?tab=business-cases"><strong>{caseIds.size}</strong> Business Cases</Link>
          {isAllianz
            ? <span data-testid="value-tracked-project-count"><strong>{valueTrackedProjectIds.size}</strong> Value-linked projects</span>
            : <Link href="/dashboard?tab=projects"><strong>{projects.length}</strong> Portfolio projects</Link>}
        </div>
        {isAllianz && <p className="text-[12px] text-slate-500">{projects.length - valueTrackedProjectIds.size} projects without a Business Case link remain in Segments and PMO ({projects.length} total projects).</p>}
        {!countsOnly && <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">{metrics.map(metric => <div key={metric.label} className="av-summary-metric">
          <span>{metric.label}</span><strong>{metric.value}</strong><small>{metric.note}</small>
        </div>)}</div>}
        {!countsOnly && isAllianz && totals && <details className="av-summary-basis" data-testid="value-summary-basis">
          <summary>How these values are calculated</summary>
          <div className="av-summary-basis-grid">
            {metrics.map(metric => {
              const outcome = vro.outcomes.find(item => item.id === metric.id);
              return <article className="av-summary-basis-item" data-testid={`value-summary-basis-${metric.id}`} key={metric.id}>
                <h3>{metric.label}</h3>
                {metric.id === "finance-validated" ? <>
                  <p>Period: {totals.period}. Scope: {totals.adoptedBenefits} adopted benefit records for this period.</p>
                  <p>Value includes only the current benefit version with an approved Finance review. Forecast value without that approval is excluded.</p>
                </> : <>
                  {outcome?.valueLabel && <p className="av-summary-basis-period" data-testid={`value-summary-basis-period-${metric.id}`}>{outcome.valueLabel}</p>}
                  {outcome?.comparison && <p className="av-summary-basis-period">Period: {outcome.comparison.period}</p>}
                  {outcome?.detail && <p>{outcome.detail}</p>}
                  {outcome?.calculation && <div className="av-summary-basis-calculation">
                    <strong>Calculation</strong>
                    <p>{outcome.calculation.formula}</p>
                    {outcome.calculation.substitution && <p>{outcome.calculation.substitution}</p>}
                    {outcome.calculation.inputs.length > 0 && <dl>
                      {outcome.calculation.inputs.map(input => <div key={`${input.label}-${input.value}`}>
                        <dt>{input.label}</dt><dd>{input.value}</dd>
                      </div>)}
                    </dl>}
                  </div>}
                  {outcome?.rows.map((row, index) => <SummaryBasisRow
                    key={row.id}
                    row={row}
                    testId={`value-summary-basis-row-${metric.id}-${index}`}
                  />)}
                </>}
              </article>;
            })}
          </div>
        </details>}
      </>}
    </section>;
  }

  return (
    <section className={`relative overflow-hidden rounded-2xl border border-[#d6e0d9] shadow-sm ${compact ? "bg-white" : "bg-[#f3f5ef]"}`} data-testid="value-command-center">
      <div className="absolute inset-y-0 right-0 hidden w-[36%] bg-[radial-gradient(ellipse_at_top_right,_rgba(185,205,186,.45),_transparent_68%)] lg:block" />
      <div className="relative p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-[#52766a]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#52766a]" /> Executive value workspace
            </div>
            <h2 className="font-semibold tracking-tight text-[#1d342f] text-2xl sm:text-[28px]">From opportunity to outcome</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#64736c]">
              Follow investment from value case to segment outcomes and delivery. Keep the decision, owner and measure in view.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={loading || projects.length === 0} onClick={() => setSimulationOpen(true)} className="border-[#c8d6ce] bg-[#fbfcf8] text-[#31584e] hover:bg-[#e8f1ec]">
              <Sparkles className="mr-2 h-4 w-4" /> Run simulation
            </Button>
            <Link href="/dashboard?tab=business-cases" className="inline-flex h-9 items-center gap-2 rounded-md bg-[#27594f] px-3 text-xs font-semibold text-white transition hover:bg-[#1f4940]">
              Value cases <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            {isAllianz && <Link href="/value-operations" className="inline-flex h-9 items-center gap-2 rounded-md border border-[#c8d6ce] bg-[#fbfcf8] px-3 text-xs font-semibold text-[#31584e] transition hover:bg-[#e8f1ec]">
              Operations <ArrowRight className="h-3.5 w-3.5" />
            </Link>}
          </div>
        </div>

        {loading ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Loading value intelligence">
            {[0, 1, 2, 3].map(item => <div key={item} className="h-[88px] animate-pulse rounded-xl border border-[#dce5df] bg-[#e8ede6]" />)}
            <div className="h-32 animate-pulse rounded-xl bg-[#e8ede6] sm:col-span-2 lg:col-span-4" />
          </div>
        ) : error ? (
          <div role="alert" className="mt-6 flex flex-col gap-3 rounded-xl border border-[#e3c9bf] bg-[#fbf0eb] p-4 text-sm text-[#814b3d] sm:flex-row sm:items-center sm:justify-between">
            <span>Value intelligence could not be loaded. {error}</span>
            <Button variant="outline" size="sm" onClick={retry} className="w-fit border-[#d8b9ae] bg-transparent"><RefreshCw className="mr-2 h-3.5 w-3.5" /> Retry</Button>
          </div>
        ) : (
          <>
            {isAllianz && totals && (
              <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {metrics.map(metric => {
                  const Icon = metric.icon;
                  return <div key={metric.label} className="rounded-xl border border-[#dce5df] bg-[#fbfcf8] p-4">
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[.12em] text-[#718078]"><span>{metric.label}</span><Icon className="h-4 w-4 text-[#52766a]" /></div>
                    <div className="mt-3 font-mono text-[21px] font-semibold tracking-tight text-[#203a34] tabular-nums">{metric.value}</div>
                    <div className="mt-1 text-[11px] text-[#718078]">{metric.note}</div>
                  </div>;
                })}
              </div>
            )}

            <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(290px,.7fr)]">
              <div className="rounded-xl border border-[#dce5df] bg-[#fbfcf8] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.15em] text-[#718078]"><Layers3 className="h-3.5 w-3.5" /> Investment pathway</div>
                    <h3 className="mt-1 text-base font-semibold text-[#203a34]">Value case to realized outcome</h3>
                  </div>
                  <Link href="/dashboard?tab=business-cases" className="inline-flex items-center gap-1 text-xs font-semibold text-[#37685c] hover:underline">Open case pipeline <ExternalLink className="h-3 w-3" /></Link>
                </div>
                {isAllianz ? (
                  cases.length ? (
                    <>
                      <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                        <StageCount label="Assess" count={pipeline.draft} current={pipeline.draft > 0} />
                        <StageCount label="Sponsor approved" count={pipeline.assessment} current={pipeline.assessment > 0} />
                        <StageCount label="Executive review" count={pipeline.executive} current={pipeline.executive > 0} />
                        <StageCount label="Funding review" count={pipeline.ready} current={pipeline.ready > 0} />
                        <StageCount label="Approved / live" count={pipeline.approved} current={pipeline.approved > 0} />
                        <StageCount label="Deferred / closed" count={pipeline.deferred} current={false} />
                      </div>
                      <div className="mt-4 border-t border-[#e3e9e3] pt-3">
                        <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[.12em] text-[#718078]"><span>Recent value cases</span><span>{cases.length} records</span></div>
                        <div className="space-y-1">
                          {cases.slice(0, 3).map(item => <Link key={item.lifecycle.caseId} href="/dashboard?tab=business-cases" className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm text-[#344d45] hover:bg-[#f0f4ee]">
                            <span className="min-w-0 truncate font-medium">{item.businessCase.name}</span>
                            <span className="shrink-0 text-[10px] capitalize text-[#718078]">{item.lifecycle.stage.replaceAll("-", " ")}</span>
                          </Link>)}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="mt-4 rounded-lg border border-dashed border-[#cbd8cf] bg-[#f6f8f3] px-4 py-5">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#344d45]"><BriefcaseBusiness className="h-4 w-4 text-[#52766a]" /> No value cases yet</div>
                      <p className="mt-1 text-xs leading-5 text-[#718078]">Start with a strategic investment case; approved decisions continue into delivery and outcome tracking.</p>
                      <Link href="/dashboard?tab=business-cases" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#37685c] hover:underline">Go to value cases <ArrowRight className="h-3 w-3" /></Link>
                    </div>
                  )
                ) : (
                  <div className="mt-4 rounded-lg border border-[#e2e8e1] bg-[#f6f8f3] px-4 py-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#344d45]"><BriefcaseBusiness className="h-4 w-4 text-[#52766a]" /> Investment-case lifecycle is scoped to Allianz</div>
                    <p className="mt-1 text-xs leading-5 text-[#718078]">This tenant view stays focused on its own value streams and delivery context. No Allianz case pipeline values are shown.</p>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#e3e9e3] pt-3 text-[11px] text-[#718078]">
                  <Clock3 className="h-3.5 w-3.5" /> Traceable stages · counts reflect saved lifecycle records
                </div>
              </div>

              <div className="rounded-xl border border-[#dce5df] bg-[#fbfcf8] p-4 sm:p-5">
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.15em] text-[#718078]"><Layers3 className="h-3.5 w-3.5" /> Value streams</div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-[#203a34]">Value propositions &amp; contributing work</h3>
                  <span className="text-[10px] text-[#718078]">{streams.length} streams</span>
                </div>
                {streams.length ? (
                  <div className="mt-3 space-y-2">
                    {streams.slice(0, 4).map(stream => (
                      (() => {
                        const expanded = expandedStreamId === stream.id;
                        const linked = casesByStream.get(stream.id) ?? { projects: [], cases: [] };
                        const detailId = `value-stream-detail-${stream.id}`;
                        return <article key={stream.id} className="overflow-hidden rounded-lg border border-[#e4eae3] bg-[#f8faf6]">
                          <button
                            type="button"
                            aria-expanded={expanded}
                            aria-controls={detailId}
                            onClick={() => setExpandedStreamId(expanded ? null : stream.id)}
                            className="group flex w-full items-start justify-between gap-3 px-3 py-3 text-left transition hover:bg-[#f0f5ef]"
                          >
                            <span className="min-w-0">
                              <span className="flex items-center gap-2">
                                <span className="truncate text-sm font-semibold text-[#344d45] group-hover:text-[#27594f]">{stream.name}</span>
                                <ChevronDown className={`h-4 w-4 shrink-0 text-[#718078] transition-transform ${expanded ? "rotate-180" : ""}`} />
                              </span>
                              <span className="mt-1 block text-[11px] text-[#718078]">{linked.projects.length} linked projects · {linked.cases.length} opportunities/business cases{stream.owner ? ` · ${stream.owner}` : ""}</span>
                            </span>
                            <StreamHealth health={stream.health} />
                          </button>
                          {expanded && <div id={detailId} className="border-t border-[#e4eae3] bg-white px-3 py-3">
                            {stream.description && <p className="mb-3 text-xs leading-5 text-[#64736c]">{stream.description}</p>}
                            <div className="grid gap-4 sm:grid-cols-2">
                              <section aria-label={`${stream.name} linked projects`}>
                                <h4 className="text-[10px] font-bold uppercase tracking-[.12em] text-[#718078]">Contributing projects ({linked.projects.length})</h4>
                                {linked.projects.length ? <ul className="mt-2 space-y-1">
                                  {linked.projects.map(project => <li key={project.id}>
                                    <Link href={`/project/${encodeURIComponent(project.id)}`} className="flex items-center justify-between gap-2 rounded-md px-2 py-2 text-xs font-medium text-[#344d45] hover:bg-[#f0f5ef]">
                                      <span className="min-w-0 truncate">{project.name}</span>
                                      <span className="shrink-0 text-[10px] text-[#718078]">{project.status}</span>
                                    </Link>
                                  </li>)}
                                </ul> : <p className="mt-2 text-xs text-[#718078]">No linked projects are available for this stream.</p>}
                              </section>
                              <section aria-label={`${stream.name} linked business cases`}>
                                <h4 className="text-[10px] font-bold uppercase tracking-[.12em] text-[#718078]">Opportunities &amp; business cases ({linked.cases.length})</h4>
                                {linked.cases.length ? <ul className="mt-2 space-y-1">
                                  {linked.cases.map(item => <li key={item.id}>
                                    <Link href={item.href} className="flex items-center justify-between gap-2 rounded-md px-2 py-2 text-xs font-medium text-[#344d45] hover:bg-[#f0f5ef]">
                                      <span className="min-w-0 truncate">{item.name}</span>
                                      <span className="shrink-0 text-[10px] capitalize text-[#718078]">{item.type} · {item.stage}</span>
                                    </Link>
                                  </li>)}
                                </ul> : <p className="mt-2 text-xs text-[#718078]">No linked opportunities or business cases are available for this stream.</p>}
                              </section>
                            </div>
                            <Link href={isAllianz ? `/dashboard/vro?stream=${encodeURIComponent(stream.id)}` : "/dashboard?tab=portfolios"} className="mt-3 inline-flex items-center gap-1 border-t border-[#e4eae3] pt-3 text-xs font-semibold text-[#37685c] hover:underline">
                              Open this value stream <ArrowRight className="h-3 w-3" />
                            </Link>
                          </div>}
                        </article>;
                      })()
                    ))}
                    <Link href={isAllianz ? "/dashboard/vro" : "/dashboard?tab=portfolios"} className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-[#37685c] hover:underline">Explore all value streams <ArrowRight className="h-3 w-3" /></Link>
                  </div>
                ) : (
                  <div className="mt-3 rounded-lg border border-dashed border-[#cbd8cf] px-4 py-5 text-sm text-[#718078]">
                    {isAllianz ? "No value streams are available in this workspace." : "No value streams are available for this company yet."}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <Dialog open={simulationOpen} onOpenChange={setSimulationOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Value event simulation</DialogTitle>
            <DialogDescription>Explore a local scenario using current project context. Review choices stay on this device and do not change shared records.</DialogDescription>
          </DialogHeader>
          {projects.length > 0 ? <ValueSimulationPanel configId={company.id} projects={projects} onClose={() => setSimulationOpen(false)} /> : <p className="py-6 text-sm text-muted-foreground">Project context is not available yet.</p>}
        </DialogContent>
      </Dialog>
    </section>
  );
}
