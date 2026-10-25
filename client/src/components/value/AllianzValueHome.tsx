import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight, Bell, ChevronDown, ChevronRight, RefreshCw, Settings2,
} from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ValueStreamsColumn } from "@/components/ValueStreamsColumn";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { useVroPortfolio } from "@/hooks/useVroPortfolio";
import { vroPortfolioTotals, approvedVroBaseline, portfolioProjectHealth, type VroPortfolioState } from "@shared/vroPortfolio";
import { aggregateVroObjectives } from "@shared/vroObjectives";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { formatCompactCurrency } from "@shared/compactCurrency";
import type { BusinessOutcomeCard, BusinessOutcomeRow } from "@shared/businessOutcomes";
import type { ValueOperationsReply, ValueReview } from "@shared/valueOperations";
import { valueReviewHref } from "@shared/valueReviewInbox";
import { VroObjectivesPanel, loadObjectives, type VroObjectivesResponse } from "./VroObjectivesPanel";
import { ValueCommandCenter } from "./ValueCommandCenter";
import "./allianz-value-workspace.css";
import "./allianz-value-home.css";
import "./allianz-value-home-graduate.css";

type SectionId = "investment" | "targets" | "attention" | "streams" | "objectives" | "analysis";
type SectionSize = "wide" | "half" | "third";
type SectionSetting = { id: SectionId; visible: boolean; size: SectionSize };
type StoredLayout = { version: 1; sections: SectionSetting[] };

const DEFAULT_LAYOUT: SectionSetting[] = [
  { id: "streams", visible: true, size: "wide" },
  { id: "investment", visible: true, size: "wide" },
  { id: "targets", visible: true, size: "half" },
  { id: "attention", visible: true, size: "half" },
  { id: "objectives", visible: true, size: "wide" },
  { id: "analysis", visible: true, size: "wide" },
];
const SECTION_LABELS: Record<SectionId, string> = {
  investment: "Portfolio investment & returns",
  targets: "Target performance",
  attention: "Attention & decisions",
  streams: "Value streams",
  objectives: "Five VRO objectives",
  analysis: "Portfolio analytics & simulations",
};

function layoutKey(configId: string) { return `allianz-value-home-layout:v1:${configId}`; }

async function loadValueOperations(configId: string): Promise<ValueOperationsReply> {
  const response = await tenantFetch("/api/value-operations", { headers: { "x-config-id": configId } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  if (body.state?.configId !== configId || !Array.isArray(body.state?.reviews))
    throw new Error("The value review records belong to another company or are incomplete.");
  return body as ValueOperationsReply;
}

function validLayout(value: unknown): value is StoredLayout {
  if (!value || typeof value !== "object" || (value as StoredLayout).version !== 1 ||
      !Array.isArray((value as StoredLayout).sections) || (value as StoredLayout).sections.length !== DEFAULT_LAYOUT.length) return false;
  const sections = (value as StoredLayout).sections;
  return DEFAULT_LAYOUT.every(def => {
    const item = sections.find(row => row?.id === def.id);
    return !!item && typeof item.visible === "boolean" && ["wide", "half", "third"].includes(item.size);
  });
}

function readLayout(configId: string): { sections: SectionSetting[]; error: string } {
  try {
    const raw = window.localStorage.getItem(layoutKey(configId));
    if (!raw) return { sections: DEFAULT_LAYOUT.map(item => ({ ...item })), error: "" };
    const parsed: unknown = JSON.parse(raw);
    if (!validLayout(parsed)) return { sections: DEFAULT_LAYOUT.map(item => ({ ...item })), error: "The saved layout was not recognized; the default view is shown and the saved setting remains untouched." };
    return { sections: parsed.sections.map(item => ({ ...item })), error: "" };
  } catch {
    return { sections: DEFAULT_LAYOUT.map(item => ({ ...item })), error: "Browser storage is unavailable. Your layout is not saved." };
  }
}

function moveSection(sections: SectionSetting[], id: SectionId, direction: -1 | 1) {
  const from = sections.findIndex(item => item.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= sections.length) return sections;
  const next = [...sections];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

type TargetComparison = {
  period: string; scope: string; direction: string; target: string; current: string; variance: string;
  detail?: string; sourceLabel?: string; sourceHref?: string; baseline?: string;
  formula?: string; observed?: string;
};
type TargetRow = { id: string; title: string; comparison: TargetComparison };

function reportVariance(current: number, target: number, unit: string) {
  const difference = current - target;
  const formatted = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(Math.abs(difference));
  const sign = difference > 0 ? "+" : difference < 0 ? "−" : "";
  const percentageUnit = unit.trim() === "%" || /percent/i.test(unit);
  return `${sign}${formatted} ${percentageUnit ? "pp" : unit}`.trim();
}

function outcomeRows(outcomes: BusinessOutcomeCard[]): TargetRow[] {
  const result: TargetRow[] = [];
  const visit = (cardTitle: string, row: BusinessOutcomeRow) => {
    if (row.comparison) result.push({
      id: `outcome-${cardTitle}-${row.id}`,
      title: row.title,
      comparison: {
        period: row.comparison.period,
        scope: "Project portfolio",
        direction: row.comparison.varianceTone
          ? `${row.comparison.varianceTone === "positive" ? "Favourable" : row.comparison.varianceTone === "negative" ? "Unfavourable" : "Neutral"} variance`
          : "Not specified in source comparison",
        target: row.comparison.target,
        current: row.comparison.current,
        variance: row.comparison.variance,
        detail: row.comparison.note || row.calculation?.formula,
        sourceLabel: row.source?.label || cardTitle,
        sourceHref: row.source?.href || row.href,
        baseline: row.comparison.baseline,
        formula: row.calculation?.formula,
        observed: row.comparison.current,
      },
    });
    row.children?.forEach(child => visit(cardTitle, child));
  };
  for (const card of outcomes) {
    if (card.comparison) result.push({
      id: `outcome-${card.id}`,
      title: card.title,
      comparison: {
        period: card.comparison.period,
        scope: "Project portfolio",
        direction: card.comparison.varianceTone
          ? `${card.comparison.varianceTone === "positive" ? "Favourable" : card.comparison.varianceTone === "negative" ? "Unfavourable" : "Neutral"} variance`
          : "Not specified in source comparison",
        target: card.comparison.target,
        current: card.comparison.current,
        variance: card.comparison.variance,
        detail: card.comparison.note || card.detail,
        sourceLabel: card.title,
        baseline: card.comparison.baseline,
        formula: card.calculation?.formula,
        observed: card.comparison.current,
      },
    });
    card.rows.forEach(row => visit(card.title, row));
  }
  return result;
}

function reportTargetRows(data?: VroObjectivesResponse): TargetRow[] {
  return (data?.reportObjectives ?? []).flatMap(objective => objective.metrics.flatMap(metric => {
    if (metric.current == null && metric.target == null) return [];
    return [{
      id: `report-${objective.key}-${metric.key}`,
      title: metric.metric,
      comparison: {
        period: objective.fiscalYear,
        scope: `Group reported target · ${objective.division || "Group"}`,
        direction: metric.direction === "higher" ? "Higher is better"
          : metric.direction === "lower" ? "Lower is better" : "Direction not specified",
        target: metric.target == null ? "Not reported" : `${metric.target} ${metric.unit}`,
        current: metric.current == null ? "Not reported" : `${metric.current} ${metric.unit}`,
        variance: metric.current == null || metric.target == null
          ? "Not available" : reportVariance(metric.current, metric.target, metric.unit),
        detail: metric.description ? `${metric.description} · ${metric.basis}` : metric.basis,
        sourceLabel: metric.basis,
        sourceHref: metric.sourceUrl,
        baseline: metric.baseline == null ? undefined : `${metric.baseline} ${metric.unit}`,
        formula: metric.current == null || metric.target == null
          ? "Comparison formula unavailable because current or target is not reported."
          : "Current − target; percentage values are expressed in percentage points.",
        observed: metric.current == null ? undefined : `${metric.current} ${metric.unit}`,
      },
    }];
  }));
}

function decisionItems(state?: VroPortfolioState) {
  if (!state) return [];
  const items: { id: string; title: string; detail: string; kind: "action" | "review"; href: string }[] = [];
  for (const action of state.actions.filter(item => item.status !== "done")) {
    const benefit = state.benefits.find(item => item.id === action.benefitId);
    items.push({
      id: `action-${action.id}`,
      title: action.title,
      detail: `${action.owner} · due ${action.dueDate} · ${action.status.replaceAll("_", " ")}`,
      kind: "action",
      href: `/dashboard/vro?benefit=${encodeURIComponent(action.benefitId)}`,
    });
    if (!benefit) continue;
  }
  for (const benefit of state.benefits) {
    const baselineReviewed = approvedVroBaseline(state, benefit);
    const baselineDecision = state.reviews.find(review =>
      review.benefitId === benefit.id && review.benefitVersion === benefit.version && review.kind === "baseline",
    );
    if (!baselineReviewed) {
      items.push({
        id: `baseline-${benefit.id}`,
        title: baselineDecision?.decision === "return" ? "Baseline returned for evidence" : "Baseline review required",
        detail: `${benefit.name} · current version ${benefit.version}${baselineDecision?.notes ? ` · ${baselineDecision.notes}` : ""}`,
        kind: "review",
        href: `/dashboard/vro?benefit=${encodeURIComponent(benefit.id)}`,
      });
    }
    if (benefit.adopted && baselineReviewed) {
      const finance = state.reviews.find(review =>
        review.benefitId === benefit.id && review.benefitVersion === benefit.version && review.kind === "finance",
      );
      if (!finance || finance.decision === "return") {
        items.push({
          id: `finance-${benefit.id}`,
          title: finance?.decision === "return" ? "Finance review returned" : "Finance validation required",
          detail: `${benefit.name} · ${finance?.notes || "Current adopted benefit version has no Finance approval."}`,
          kind: "review",
          href: `/dashboard/vro?benefit=${encodeURIComponent(benefit.id)}`,
        });
      }
    }
  }
  return items;
}

function InvestmentOverview({
  data, isLoading, error, retry, portfolio, portfolioLoading, portfolioError,
}: {
  data?: VroObjectivesResponse;
  isLoading: boolean;
  error?: string;
  retry: () => void;
  portfolio?: VroPortfolioState;
  portfolioLoading: boolean;
  portfolioError?: string | null;
}) {
  const projects = data?.projects ?? [];
  const totals = useMemo(() => aggregateVroObjectives(projects), [projects]);
  const currency = data?.currency ?? "EUR";
  const money = (value: number | null | undefined) =>
    value == null ? "Not available" : formatCompactCurrency(value, currency);
  const portfolioTotals = portfolio ? vroPortfolioTotals(portfolio) : null;
  const financeValidatedCount = portfolio?.benefits.filter(benefit =>
    benefit.adopted && benefit.baselinePeriod.toLowerCase() === portfolioTotals?.period.toLowerCase() &&
    approvedVroBaseline(portfolio, benefit) &&
    portfolio.reviews.some(review => review.benefitId === benefit.id &&
      review.benefitVersion === benefit.version && review.kind === "finance" && review.decision === "approve"),
  ).length ?? 0;
  const financeValidatedValue = portfolioTotals
    ? money(portfolioTotals.delivered)
    : portfolioLoading ? "Loading…" : "Not available";
  const financeStatus = portfolioTotals
    ? `${financeValidatedCount} current approved benefit${financeValidatedCount === 1 ? "" : "s"} · ${portfolioTotals.period}`
    : portfolioError || (portfolioLoading ? "Loading portfolio records" : "Portfolio records unavailable");
  return <section className="av-overview" aria-labelledby="av-investment-heading">
    <header className="av-overview-head">
      <div><p className="av-section-kicker">Portfolio investment · {data?.period ?? "Project model basis"}</p>
        <h2 id="av-investment-heading">Portfolio investment &amp; returns</h2></div>
      <Link className="av-button" href="/dashboard?tab=projects">View projects <ArrowRight size={15} /></Link>
    </header>
    {isLoading ? <div className="av-home-loading" role="status" aria-label="Loading portfolio investment">
      <div className="av-home-skeleton" /><div className="av-home-skeleton" />
    </div> : error ? <div className="av-state av-state-error" role="alert">
      <p>Investment and return inputs could not be loaded. {error}</p>
      <button className="av-button" type="button" onClick={retry}><RefreshCw size={14} /> Retry</button>
    </div> : projects.length === 0 ? <div className="av-state av-state-empty">
      No project investment inputs are available for this tenant yet.
    </div> : <div className="av-investment-body">
      <div className="av-investment-grid">
        <Metric label="Portfolio investment" value={money(totals.investmentEuros)} note={`${totals.projectCount} project inputs`}
          explanation={portfolioExplanation(data, "Sum of investmentEuros across unique project inputs.", "Investment inputs are modeled project amounts; this is not a statement of approved or spent funds.")} />
        <Metric label="First-year cash forecast" value={money(totals.firstYearCashEuros)} note="Cash-converted project forecast"
          explanation={portfolioExplanation(data, "Sum of calculated firstYearCashEuros across unique project inputs, including launch timing and cash conversion.", "Uses project-model conversion, run cost and launch assumptions supplied with project inputs.")} />
        <Metric label="First-year ROI" value={totals.roiPercent == null ? "Not available" : `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(totals.roiPercent)}%`} note="Calculated from project inputs"
          explanation={portfolioExplanation(data, "(Total first-year cash forecast − total investment) ÷ total investment × 100.", "Calculated from project-model forecast inputs; not an observed or Finance-approved return.")} />
        <Metric label="Released capacity" value={`${money(totals.capacityValueEuros)} · ${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(totals.capacityFte)} FTE`} note="Capacity value is not cash"
          explanation={portfolioExplanation(data, "Sum of calculated capacity FTE and capacity value across unique project inputs; capacity value = capacity FTE × cost per FTE.", "Capacity remains distinct from cash; cash conversion assumptions do not turn this measure into realized cash.")} />
        {portfolioTotals && portfolioTotals.adoptedBenefits > 0 && <Metric label="Adopted-benefit forecast" value={money(portfolioTotals.forecast)} note={`${portfolioTotals.period} · current adopted benefits`}
          explanation={benefitExplanation(portfolio, portfolioTotals, "Forecast is the sum of annualCashValue calculated from current adopted benefit inputs for the reported period.")} />}
        <Metric label="Finance validated" value={financeValidatedValue} note={financeStatus}
          explanation={benefitExplanation(portfolio, portfolioTotals, "Sum of Finance-approved review amounts for current adopted benefits in the selected period. The adjacent count separately requires current approved baseline and Finance reviews.", "finance")} />
      </div>
      <details className="av-investment-basis">
        <summary>Basis &amp; definitions</summary>
        <div>
          <p>Portfolio investment is the sum of project investment inputs. It is not a statement of approved or spent funds.</p>
          <p>First-year cash forecast and ROI use project-model cash conversion and launch timing. Released capacity is shown separately and is not cash.</p>
          <p>{data?.period} · {totals.projectCount} project inputs.</p>
          {portfolioTotals && <p>Adopted-benefit forecast: {portfolioTotals.period}, {portfolioTotals.adoptedBenefits} adopted benefit records. Finance-validated value includes only current approved Finance reviews for that period.</p>}
        </div>
      </details>
    </div>}
    {(isLoading || error || projects.length === 0) && <div className="av-investment-body av-finance-validated">
      <Metric label="Finance validated" value={financeValidatedValue} note={financeStatus}
        explanation={benefitExplanation(portfolio, portfolioTotals, "Sum of Finance-approved review amounts for current adopted benefits in the selected period. The adjacent count separately requires current approved baseline and Finance reviews.", "finance")} />
    </div>}
  </section>;
}

type NumberExplanationField = { label: string; value: string; links?: { href: string; label: string }[] };
type NumberExplanationData = { fields: NumberExplanationField[] };
const unavailable = "Unavailable in the current API response.";

function portfolioExplanation(data: VroObjectivesResponse | undefined, formula: string, assumptions: string): NumberExplanationData {
  const projects = data?.projects ?? [];
  return { fields: [
    { label: "Formula", value: formula },
    { label: "Sources", value: projects.length ? `VRO objective project inputs (${projects.length} records) returned for the active tenant.` : unavailable },
    { label: "Refreshed", value: "The objectives query polls every 30 seconds; source-reported refresh timestamp is unavailable." },
    { label: "Baseline", value: data?.inputBasis?.financial
      ? `A common portfolio baseline is not supplied. Financial input basis: ${data.inputBasis.financial}.`
      : unavailable },
    { label: "Assumptions", value: `${assumptions}${data?.inputBasis?.operating ? ` ${data.inputBasis.operating}` : ""}` },
    { label: "Linked investments", value: projects.length ? `${projects.length} contributing project records` : unavailable,
      links: projects.map(project => ({ href: `/project/${encodeURIComponent(project.projectId)}`, label: project.name })) },
    { label: "Observed value", value: "This is a calculated project-input forecast, not a recorded actual." },
    { label: "Attributed value", value: "Not provided by the project-input calculation." },
    { label: "Confidence", value: unavailable },
    { label: "Validation", value: "Model-calculated from project inputs; this does not imply benefit baseline or Finance approval." },
    { label: "Validation history", value: "No validation history is supplied for the project-model measure." },
    { label: "Changes over time", value: "A historical value time series is unavailable in the current API response." },
  ] };
}

function benefitExplanation(
  portfolio: VroPortfolioState | undefined,
  totals: ReturnType<typeof vroPortfolioTotals> | null,
  formula: string,
  measure: "forecast" | "finance" = "forecast",
): NumberExplanationData {
  const benefits = portfolio?.benefits.filter(benefit =>
    benefit.adopted && !!benefit.projectId && benefit.baselinePeriod.toLowerCase() === totals?.period.toLowerCase(),
  ) ?? [];
  const reviews = portfolio?.reviews ?? [];
  const relevantReviews = reviews.filter(review => benefits.some(benefit =>
    benefit.id === review.benefitId && benefit.version === review.benefitVersion,
  ));
  return { fields: [
    { label: "Formula", value: formula },
    { label: "Sources", value: portfolio ? "Tenant VRO benefit records and their versioned baseline/Finance reviews." : unavailable },
    { label: "Refreshed", value: "The portfolio endpoint is refreshed by the VRO portfolio hook; source-reported refresh timestamp is unavailable." },
    { label: "Baseline", value: totals?.period || unavailable },
    { label: "Assumptions", value: "Uses the current adopted benefit inputs and current version review records; no additional assumptions are inferred." },
    { label: "Linked investments", value: benefits.length ? `${benefits.length} linked adopted benefit records` : "No linked adopted benefits in the selected period.",
      links: benefits.filter(benefit => !!benefit.projectId).map(benefit => ({ href: `/project/${encodeURIComponent(benefit.projectId!)}`, label: benefit.name })) },
    { label: "Observed value", value: measure === "finance"
      ? "Finance-approved review amounts are recorded for this measure; the response does not identify them as operating actuals."
      : "A forecast is available; an observed value is not supplied for this measure." },
    { label: "Attributed value", value: "No attribution method is supplied; Finance approval does not establish causal attribution." },
    { label: "Confidence", value: unavailable },
    { label: "Validation", value: relevantReviews.length ? relevantReviews.map(review => `${review.kind}: ${review.decision} · ${review.at}`).join("; ") : "No current version validation record is available." },
    { label: "Validation history", value: relevantReviews.length
      ? relevantReviews.map(review => `${review.kind}: ${review.decision} · ${review.at}`).join("; ")
      : "No current-version validation history is available." },
    { label: "Changes over time", value: "A historical value time series is unavailable in the current response." },
  ] };
}

function NumberExplanation({ label, data }: { label: string; data: NumberExplanationData }) {
  return <Sheet>
    <SheetTrigger asChild>
      <button className="av-number-explanation-trigger" type="button">Explain this number</button>
    </SheetTrigger>
    <SheetContent side="right" className="av-number-drawer">
      <SheetHeader className="av-number-drawer-header">
        <SheetTitle className="av-number-drawer-title">Explain this number</SheetTitle>
        <SheetDescription className="av-number-drawer-description">{label} · calculation basis and evidence</SheetDescription>
      </SheetHeader>
      <dl className="av-number-drawer-fields">
        {data.fields.map(field => <div key={field.label}><dt>{field.label}</dt><dd>{field.value}
          {field.links?.length ? <ul className="mt-2 space-y-2">{field.links.map((link, index) =>
            <li key={`${link.href}-${index}`}><Link href={link.href} className="text-blue-700 underline underline-offset-2">{link.label}</Link></li>)}</ul> : null}
        </dd></div>)}
      </dl>
    </SheetContent>
  </Sheet>;
}

function Metric({ label, value, note, explanation }: { label: string; value: string; note: string; explanation: NumberExplanationData }) {
  return <div className="av-investment-metric">
    <span>{label}</span><strong>{value}</strong><small>{note}</small>
    <NumberExplanation label={`${label}: ${value}`} data={explanation} />
  </div>;
}

function TargetPerformance({ data, outcomes, loading, error, retry }: {
  data?: VroObjectivesResponse;
  outcomes: BusinessOutcomeCard[];
  loading: boolean;
  error?: string;
  retry: () => void;
}) {
  const rows = useMemo(() => {
    const sourceRows = outcomeRows(outcomes);
    return sourceRows.length ? sourceRows : reportTargetRows(data);
  }, [data, outcomes]);
  return <section className="av-overview" aria-labelledby="av-target-heading">
    <header className="av-overview-head"><div>
      <p className="av-section-kicker">Performance evidence</p>
      <h2 id="av-target-heading">Target performance</h2>
    </div><span className="av-overview-note">{rows[0]?.comparison.scope || "Source-backed reporting"}</span></header>
    {loading ? <div className="av-home-loading" role="status" aria-label="Loading target performance"><div className="av-home-skeleton" /></div>
      : error ? <div className="av-state av-state-error" role="alert">Target comparisons could not be loaded. {error} <button className="av-button" onClick={retry} type="button">Retry</button></div>
        : rows.length ? <div className="av-target-list">
          {rows.slice(0, 5).map(row => <article className="av-target-row" key={row.id}>
            <div className="av-target-name"><strong>{row.title}</strong><small>{row.comparison.scope} · {row.comparison.period}</small></div>
            <TargetValue label="Current" value={row.comparison.current} />
            <TargetValue label="Target" value={row.comparison.target} />
            <TargetValue label="Variance" value={row.comparison.variance} />
            <TargetValue label="Improvement direction" value={row.comparison.direction} />
             <NumberExplanation label={row.title} data={{ fields: [
               { label: "Formula", value: row.comparison.formula || unavailable },
               { label: "Sources", value: row.comparison.sourceLabel
                 ? `${row.comparison.sourceLabel}${row.comparison.sourceHref ? ` · ${row.comparison.sourceHref}` : ""}`
                 : unavailable },
               { label: "Refreshed", value: "Source refresh timestamp is unavailable in the current response." },
               { label: "Baseline", value: row.comparison.baseline || unavailable },
               { label: "Assumptions", value: row.comparison.detail || unavailable },
               { label: "Linked investments", value: `${row.comparison.scope}; individual linked investments are not identified here.` },
               { label: "Observed value", value: row.comparison.observed || "Current value is not reported." },
               { label: "Attributed value", value: "Attribution is not specified in the source comparison." },
               { label: "Confidence", value: unavailable },
               { label: "Validation", value: "Validation status is unavailable in the source comparison." },
               { label: "Validation history", value: "No validation history is supplied for this source comparison." },
               { label: "Changes over time", value: row.comparison.period
                 ? `The comparison is for ${row.comparison.period}; a historical value series is unavailable.`
                 : unavailable },
             ] }} />
            <details className="av-target-detail">
              <summary>Source &amp; KPI detail</summary>
              {row.comparison.detail && <p>{row.comparison.detail}</p>}
              {row.comparison.sourceHref
                ? <a href={row.comparison.sourceHref} target="_blank" rel="noreferrer">{row.comparison.sourceLabel || "Open source"}</a>
                : <a href="#vro-objectives-heading">{row.comparison.sourceLabel || "Review objective and KPI detail"}</a>}
            </details>
          </article>)}
        </div> : <div className="av-state av-state-empty">No actual/current-to-target comparison is available in the objective report. No target performance is inferred.</div>}
  </section>;
}

function TargetValue({ label, value }: { label: string; value: string }) {
  return <div><span className="av-target-label">{label}</span><span className="av-target-value">{value}</span></div>;
}

function AttentionPanel({ state, vroLoading, vroError, retryVro, reviews, reviewLoading, reviewError, retryReviews }: {
  state?: VroPortfolioState;
  vroLoading: boolean;
  vroError?: string;
  retryVro: () => void;
  reviews: ValueReview[];
  reviewLoading: boolean;
  reviewError?: string;
  retryReviews: () => void;
}) {
  const items = useMemo(() => decisionItems(state), [state]);
  const reviewItems = reviews.filter(review => ["pending", "returned", "deferred"].includes(review.status));
  return <section className="av-overview" aria-labelledby="av-attention-heading">
    <header className="av-overview-head"><div>
      <p className="av-section-kicker">Portfolio and case records</p>
      <h2 id="av-attention-heading">Attention &amp; decisions</h2>
    </div><Link className="av-button" href="/value-operations?tab=inbox">Open case review inbox <ArrowRight size={15} /></Link></header>
    <div className="av-attention-groups">
      <section className="av-attention-group" aria-labelledby="av-vro-followup-heading">
        <header><h3 id="av-vro-followup-heading">VRO benefit follow-up <span>{items.length}</span></h3><Link href="/dashboard/vro">Open VRO workspace</Link></header>
        {vroLoading ? <div className="av-state" role="status">Loading VRO actions and reviews…</div>
          : vroError ? <div className="av-state av-state-error" role="alert">VRO portfolio records could not be loaded. {vroError} <button className="av-button" type="button" onClick={retryVro}>Retry</button></div>
            : items.length ? <div className="av-attention-list">{items.slice(0, 5).map(item => <div className="av-attention-item" key={item.id}>
              <span className={`av-attention-mark${item.kind === "review" ? " is-review" : ""}`} aria-hidden="true" />
              <div><Link href={item.href}>{item.title}</Link><p>{item.detail}</p></div>
            </div>)}
              {items.length > 5 && <p className="av-state">Showing 5 of {items.length} VRO records.</p>}
            </div> : <div className="av-state av-state-empty">No open VRO actions or benefit reviews are recorded.</div>}
      </section>
      <section className="av-attention-group" aria-labelledby="av-case-reviews-heading">
        <header><h3 id="av-case-reviews-heading">Business case reviews <span>{reviewItems.length}</span></h3><Link href="/value-operations?tab=inbox">Review inbox</Link></header>
        {reviewLoading ? <div className="av-state" role="status">Loading review records…</div>
          : reviewError ? <div className="av-state av-state-error" role="alert">Case review records could not be loaded. {reviewError} <button className="av-button" type="button" onClick={retryReviews}>Retry</button></div>
            : reviewItems.length ? <div className="av-attention-list">{reviewItems.slice(0, 5).map(review => {
              const caseName = review.snapshot.name;
              return <div className="av-attention-item" key={review.id}>
                <span className="av-attention-mark is-review" aria-hidden="true" />
                <div><Link href={valueReviewHref(review.caseId, review.id)}>{review.title}</Link>
                  <p>{caseName} · {review.kind.replaceAll("-", " ")} · {review.status}{review.dueAt ? ` · due ${review.dueAt.slice(0, 10)}` : ""}</p>
                </div>
              </div>;
            })}
              {reviewItems.length > 5 && <p className="av-state">Showing 5 of {reviewItems.length} review records.</p>}
            </div> : <div className="av-state av-state-empty">No pending, returned or deferred case reviews are recorded.</div>}
      </section>
    </div>
  </section>;
}

function CustomizePanel({
  sections, setSections, onSave, onReset, storageNotice,
}: {
  sections: SectionSetting[];
  setSections: (next: SectionSetting[]) => void;
  onSave: () => void;
  onReset: () => void;
  storageNotice: string;
}) {
  return <details className="av-customize">
    <summary className="av-button"><Settings2 size={15} /> Customize view <ChevronDown size={14} /></summary>
    <div className="av-customize-panel">
      <h2>Customize this workspace</h2>
      <p>Reorder, show or hide sections, and choose their width. Settings are saved in this browser for this tenant only.</p>
      {sections.map((section, index) => <div className="av-customize-row" key={section.id}>
        <label htmlFor={`av-show-${section.id}`}>{SECTION_LABELS[section.id]}</label>
        <button type="button" aria-label={`Move ${SECTION_LABELS[section.id]} up`} disabled={index === 0} onClick={() => setSections(moveSection(sections, section.id, -1))}>↑</button>
        <button type="button" aria-label={`Move ${SECTION_LABELS[section.id]} down`} disabled={index === sections.length - 1} onClick={() => setSections(moveSection(sections, section.id, 1))}>↓</button>
        <select aria-label={`${SECTION_LABELS[section.id]} width`} value={section.size} onChange={event => setSections(sections.map(item => item.id === section.id ? { ...item, size: event.target.value as SectionSize } : item))}>
          <option value="wide">Wide</option><option value="half">Half</option><option value="third">Third</option>
        </select>
        <span>
          <input id={`av-show-${section.id}`} type="checkbox" checked={section.visible} onChange={event => setSections(sections.map(item => item.id === section.id ? { ...item, visible: event.target.checked } : item))} />
          <label htmlFor={`av-show-${section.id}`} className="sr-only">{section.visible ? "Shown" : "Hidden"}: {SECTION_LABELS[section.id]}</label>
        </span>
      </div>)}
      <div className="av-customize-actions">
        <button className="av-button av-button-primary" type="button" onClick={onSave}>Save for this browser</button>
        <button className="av-button" type="button" onClick={onReset}>Reset default</button>
      </div>
      {storageNotice && <p className="av-customize-status" role="alert">{storageNotice}</p>}
    </div>
  </details>;
}

export function AllianzValueHome() {
  const company = useCompanyConfig();
  const [sections, setSections] = useState<SectionSetting[]>(() => readLayout(company.id).sections);
  const [storageNotice, setStorageNotice] = useState(() => readLayout(company.id).error);
  const currentTenant = useRef(company.id);
  const isAllianz = company.id === ALLIANZ_VRO_CONFIG_ID;
  const vro = useVroPortfolio();
  const objectivesQuery = useQuery({
    queryKey: ["vro-objectives", company.id],
    enabled: isAllianz && !!company.id,
    queryFn: () => loadObjectives(company.id),
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
  const operationsQuery = useQuery({
    queryKey: ["value-operations", company.id],
    enabled: isAllianz && !!company.id,
    queryFn: () => loadValueOperations(company.id),
    staleTime: 0,
    refetchInterval: 15_000,
  });

  useEffect(() => {
    if (currentTenant.current === company.id) return;
    currentTenant.current = company.id;
    const next = readLayout(company.id);
    setSections(next.sections);
    setStorageNotice(next.error);
  }, [company.id]);

  const saveLayout = () => {
    try {
      window.localStorage.setItem(layoutKey(company.id), JSON.stringify({ version: 1, sections } satisfies StoredLayout));
      setStorageNotice("Layout saved on this browser for the active tenant.");
    } catch {
      setStorageNotice("Browser storage is unavailable. The layout remains only for this session.");
    }
  };
  const resetLayout = () => {
    setSections(DEFAULT_LAYOUT.map(item => ({ ...item })));
    try {
      window.localStorage.removeItem(layoutKey(company.id));
      setStorageNotice("Default section order and visibility restored. No server settings were changed.");
    } catch {
      setStorageNotice("Defaults are active for this session, but browser storage could not be cleared.");
    }
  };
  const stateError = !vro.state ? vro.error || (!vro.isLoading ? "Portfolio records are unavailable." : "") : "";
  const portfolioHealth = portfolioProjectHealth(vro.projects, vro.isLoading);
  const investmentError = objectivesQuery.error instanceof Error ? objectivesQuery.error.message : "";
  const retryObjectives = () => void objectivesQuery.refetch();
  const retryVro = () => void vro.refresh();
  const sectionClass = (section: SectionSetting) => `av-home-size-${section.size}`;

  const sectionContent: Record<SectionId, ReactNode> = {
    investment: <InvestmentOverview
      data={objectivesQuery.data}
      isLoading={objectivesQuery.isLoading}
      error={investmentError}
      retry={retryObjectives}
      portfolio={vro.state}
      portfolioLoading={vro.isLoading}
      portfolioError={stateError}
    />,
    targets: <TargetPerformance
      data={objectivesQuery.data}
      outcomes={vro.outcomes}
      loading={objectivesQuery.isLoading || vro.isLoading}
      error={investmentError || stateError}
      retry={() => { retryObjectives(); retryVro(); }}
    />,
    attention: <AttentionPanel
      state={vro.state}
      vroLoading={vro.isLoading}
      vroError={stateError}
      retryVro={retryVro}
      reviews={operationsQuery.data?.state.reviews ?? []}
      reviewLoading={operationsQuery.isLoading}
      reviewError={operationsQuery.error instanceof Error ? operationsQuery.error.message : ""}
      retryReviews={() => void operationsQuery.refetch()}
    />,
    streams: <section className="av-overview" aria-label="Value streams and linked business cases">
      <header className="av-overview-head"><div><p className="av-section-kicker">Investment delivery map</p><h2 className="av-overview-title">Value streams &amp; linked work</h2></div>
        <Link href="/dashboard?tab=portfolios" className="av-button">Segments &amp; projects <ArrowRight size={15} /></Link></header>
      <div className="av-investment-body"><ValueStreamsColumn layout="grid" showBusinessCases /></div>
    </section>,
    objectives: <VroObjectivesPanel />,
    analysis: <details className="av-analysis"><summary>Full portfolio analytics, lifecycle and simulations</summary><ValueCommandCenter /></details>,
  };
  const orderedSections = sections.filter(item => item.visible);

  return <main className="allianz-value-workspace allianz-value-home" data-testid="allianz-value-home">
    <header className="av-heading">
      <div><p className="av-eyebrow">Allianz Group · Value office</p>
        <div className="av-title-line"><h1>Value Realization</h1>
          <span className={`av-portfolio-health is-${portfolioHealth.state}`} role="status" data-testid="portfolio-health-summary">
            <span aria-hidden="true" />
            <strong>{portfolioHealth.label}</strong>
            <small>{portfolioHealth.projectCount} projects</small>
          </span>
        </div>
        <p>Understand your investment portfolio, track returns against targets, and explore the projects delivering value.</p>
      </div>
      <div className="av-actions">
        <CustomizePanel sections={sections} setSections={setSections} onSave={saveLayout} onReset={resetLayout} storageNotice={storageNotice} />
      </div>
    </header>
    <nav className="av-journey" aria-label="Investment lifecycle">
      <Link href="/dashboard?tab=opportunities">Opportunities</Link><ChevronRight size={14} aria-hidden="true" />
      <Link href="/dashboard?tab=business-cases">Business Cases</Link><ChevronRight size={14} aria-hidden="true" />
      <Link href="/dashboard?tab=portfolios">Segments &amp; projects</Link><ChevronRight size={14} aria-hidden="true" />
      <Link href="/value-operations">Value monitoring</Link>
      <Link href="/value-operations?tab=inbox" className="av-inbox"><Bell size={15} />Action Inbox</Link>
    </nav>
    <ValueCommandCenter compact countsOnly />
    <div className="av-home-grid">
      {orderedSections.map(section => <div className={sectionClass(section)} key={section.id}>{sectionContent[section.id]}</div>)}
    </div>
  </main>;
}

export default AllianzValueHome;
