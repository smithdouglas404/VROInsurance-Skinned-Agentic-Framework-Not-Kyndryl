import { businessCaseFinancialsSchema, calculateCaseFinancials } from "./businessCaseLifecycle";
import type { ValueOperationsState } from "./valueOperations";

const moneyFields = ["grossAnnualBenefit", "annualAiRunCosts", "netAnnualCapacity",
  "annualCashBenefit", "firstYearCashBenefit", "firstYearNetCash"] as const;
export const financialNarrativeFailure = "The analysis contained financial figures that did not reconcile with the saved inputs. Ask a question to recalculate them; no automatic paid retry was started.";

/** Calculate only from the supplied snapshot; never look up a newer case. */
export function financialNarrativeContext(source: unknown) {
  const found = new Map<string, { inputs: ReturnType<typeof businessCaseFinancialsSchema.parse>;
    calculated: ReturnType<typeof calculateCaseFinancials> }>();
  const visit = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      if (key === "financials" || key === "approvedCaseFinancials") {
        const parsed = businessCaseFinancialsSchema.safeParse(child);
        if (parsed.success) found.set(JSON.stringify(parsed.data),
          { inputs: parsed.data, calculated: calculateCaseFinancials(parsed.data) });
      }
      visit(child);
    }
  };
  visit(source);
  const financialCalculations = [...found.values()];
  const financialChanges = financialCalculations.slice(1).map((previous, i) =>
    Object.fromEntries(moneyFields.map(key =>
      [key, financialCalculations[i].calculated[key] - previous.calculated[key]])));
  const financialChangeMagnitudes = financialChanges.map(change =>
    Object.fromEntries(Object.entries(change).map(([key, amount]) => [key, Math.abs(amount)])));
  const financialShortfalls = financialCalculations.map(frame => ({
    firstYearFundingGap: Math.max(0, -frame.calculated.firstYearNetCash),
    annualCashShortfall: Math.max(0, -frame.calculated.annualCashBenefit),
  }));
  return { source, financialCalculations, financialChanges, financialChangeMagnitudes, financialShortfalls,
    cashConversionBasis: "Net operating capacity after operating and AI run costs, multiplied by cash-conversion percentage. First-year cash uses only the months after launch. These are forecasts, not Finance-validated actuals." };
}
function moneyTokens(text: string) {
  const pattern = /([-+]?)(?:€|\$|£|EUR\s*|USD\s*|GBP\s*)\s*([-+]?(?:\d[\d,]*(?:\.\d+)?|\.\d+))\s*(?:(thousand|million|billion|bn|mn|K|M|B)\b)?(?!\w|[.,]\d)/gi;
  return [...text.matchAll(pattern)].map(m => {
    const multiplier = ({ k: 1e3, m: 1e6, b: 1e9, mn: 1e6, bn: 1e9, thousand: 1e3, million: 1e6, billion: 1e9 } as Record<string, number>)[m[3]?.toLowerCase()] || 1;
    const raw = m[2].replaceAll(",", "");
    return { amount: Number(raw) * multiplier * (m[1] === "-" ? -1 : 1),
      increment: multiplier / 10 ** (raw.split(".")[1]?.length || 0) };
  });
}
/** Reject new monetary figures, allowing normal compact rounding/truncation. */
export function financialNarrativeError(text: string, supplied: unknown): string | null {
  const allowed = new Set<number>();
  const visit = (value: unknown) => {
    if (typeof value === "number" && Number.isFinite(value)) allowed.add(value);
    else if (typeof value === "string") moneyTokens(value).forEach(m => allowed.add(m.amount));
    else if (value && typeof value === "object") Object.values(value).forEach(visit);
  };
  visit(supplied);
  const supported = (amount: number, increment: number) => [...allowed].some(value =>
    [value, Math.round(value / increment) * increment, Math.trunc(value / increment) * increment]
      .some(candidate => Math.abs(candidate - amount) <= Math.max(1e-7, increment * 1e-9)));
  return moneyTokens(text).every(m => supported(m.amount, m.increment)) ? null : financialNarrativeFailure;
}

/** Revalidate saved outputs without making a provider request or altering business inputs. */
export function reconcileFinancialNarratives(state: ValueOperationsState, at: string, nextId: () => string) {
  let changed = false;
  const seen = new Set<string>();
  for (const analysis of state.analyses) {
    const latest = !seen.has(analysis.eventId);
    seen.add(analysis.eventId);
    if (!analysis.text.trim() || (analysis.error && analysis.error !== financialNarrativeFailure)) continue;
    const event = state.events.find(e => e.id === analysis.eventId);
    if (!event) continue;
    const relatedId = (event.snapshot as { review?: { sourceEventId?: string } })?.review?.sourceEventId;
    const context = financialNarrativeContext({ event, relatedChange: state.events.find(e => e.id === relatedId) });
    const error = financialNarrativeError(analysis.text, context);
    if ((analysis.error || null) === error) continue;
    const previousError = analysis.error;
    analysis.error = error;
    if (latest) event.aiStatus = error ? "failed" : "completed";
    state.events.unshift({ id: nextId(), caseId: event.caseId, projectId: event.projectId, at,
      type: error ? "analysis_validation_rejected" : "analysis_revalidated",
      actor: "Value calculation control", summary: error ? "Financial narrative rejected against its saved inputs."
        : "Saved financial narrative revalidated; no new AI request.",
      snapshot: { analysisId: analysis.id, sourceEventId: event.id, previousError, validation: "currency-v2", paidReplay: false },
      material: false, skillVersionIds: [...event.skillVersionIds], aiStatus: "not-required" });
    changed = true;
  }
  return changed;
}

/** Deliver once to the case owner, only after the latest response passes validation. */
export function publishFinancialAnalysisNotices(state: ValueOperationsState, owners: Readonly<Record<string, string>>, at: string) {
  let changed = false;
  const seen = new Set<string>();
  for (const analysis of state.analyses) {
    if (seen.has(analysis.eventId)) continue;
    seen.add(analysis.eventId);
    const event = state.events.find(e => e.id === analysis.eventId);
    if (!event || event.aiStatus !== "completed" || analysis.error || !analysis.text.trim() || !owners[event.caseId]) continue;
    const id = `analysis:${analysis.id}`;
    if (state.notifications.some(n => n.id === id)) continue;
    state.notifications.unshift({ id, caseId: event.caseId, reviewId: null, eventId: event.id,
      sender: "Value agent", recipient: owners[event.caseId], at, title: "Value insights ready",
      message: "Review the latest analysis, insights and recommendations.", status: "information", readBy: [],
      href: `/value-operations?case=${encodeURIComponent(event.caseId)}` });
    changed = true;
  }
  return changed;
}
