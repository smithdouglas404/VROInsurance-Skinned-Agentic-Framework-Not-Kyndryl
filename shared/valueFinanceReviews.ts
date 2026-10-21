import type { BusinessCaseLifecycle } from "./businessCaseLifecycle";
import type { VroPortfolioState } from "./vroPortfolio";
import { calculateVroValue } from "./vroAgent";
import { selectedValueSkills, type ValueOperationsState } from "./valueOperations";

/** Reconcile actual saved decisions; never synthesize an approver or replay paid work. */
export function publishValueFinanceReviews(state: ValueOperationsState, portfolio: VroPortfolioState, records: BusinessCaseLifecycle[]) {
  if (portfolio.configId !== state.configId) throw new Error("Finance review workspace mismatch.");
  let changed = false;
  for (const review of [...portfolio.reviews].reverse()) {
    if (review.kind !== "finance") continue;
    const record = records.find(r => r.configId === state.configId && review.benefitId === `business-case:${r.caseId}`);
    if (!record?.projectId || record.projectId !== review.snapshot.projectId) continue;
    const id = `finance:${review.id}`, title = review.decision === "approve" ? "Finance review approved" : "Finance review returned";
    if (!state.notifications.some(n => n.id === id)) {
      const amount = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR", notation: "compact", maximumFractionDigits: 1 }).format(review.amount);
      state.notifications.unshift({ id, caseId: record.caseId, reviewId: null, eventId: id,
        sender: review.actor, recipient: record.ownerActorId, at: review.at, title,
        message: `${review.snapshot.baselinePeriod} · benefit v${review.benefitVersion}${review.decision === "approve" ? ` · ${amount}` : ""}. ${review.notes}`,
        status: "information", readBy: [], href: `/value-operations?case=${encodeURIComponent(record.caseId)}` });
      changed = true;
    }
    if (state.events.some(e => e.id === id)) continue;
    const current = portfolio.benefits.find(b => b.id === review.benefitId);
    const latest = portfolio.reviews.find(r => r.kind === "finance" && r.benefitId === review.benefitId);
    const material = latest?.id === review.id && current?.version === review.benefitVersion && !state.closedCases[record.caseId];
    let skills: string[] = [], error: string | null = null;
    if (material) {
      try { skills = selectedValueSkills(state, record).map(s => s.id); }
      catch { error = "The pinned skill bundle is unavailable. Amend the bundle before requesting another analysis; no provider request was made."; }
    }
    state.events.unshift({ id, caseId: record.caseId, projectId: record.projectId, at: review.at,
      type: "finance_reviewed", actor: review.actor, summary: `${title}: ${review.notes}`, material,
      snapshot: { financeReview: structuredClone(review), benefitCalculations: calculateVroValue(review.snapshot.inputs),
        financeDecisionBasis: "Only an approved Finance decision carries validated cash. A returned review does not approve cash; operating forecasts remain separate.",
        case: {
        caseId: record.caseId, projectId: record.projectId, name: record.intake.name, configId: record.configId,
      } },
      skillVersionIds: skills, aiStatus: error ? "failed" : material && skills.length ? "queued" : "not-required" });
    if (error) state.analyses.unshift({ id: `${id}:error`, eventId: id, at: review.at, text: "", error });
    changed = true;
  }
  return changed;
}
