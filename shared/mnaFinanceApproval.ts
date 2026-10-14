import { moneyCents } from "./mnaReconciliation";
export type FinanceApprovalPolicy = { version: number; requireSeparation: boolean; leadThreshold: string; currency: string };
export type FinanceReviewer = { userId: string; role: string; maxApprovalAmount: string | null };
export const anonymousSubmission = (id: string | null) => !id || id === "anonymous" || id.startsWith("anon_");
export function financeApprovalIssue(input: {
  actorId: string | null; reviewer: FinanceReviewer | undefined; policy: FinanceApprovalPolicy;
  entry: { amount: string; currency: string; submittedBy: string | null; verificationStatus: string };
  submitterVerified: boolean;
}): string | null {
  const { actorId, reviewer, policy, entry } = input;
  if (!actorId) return "Sign in with a named account to make a finance decision.";
  if (!reviewer || reviewer.userId !== actorId || !["finance_reviewer", "finance_lead"].includes(reviewer.role)) return "A tenant administrator must assign your account as a finance reviewer for this deal.";
  if (entry.verificationStatus !== "pending") return "This value entry has already been decided.";
  if (entry.currency !== policy.currency) return "Reconcile the entry into the deal currency before approval.";
  const cents = moneyCents(entry.amount), threshold = moneyCents(policy.leadThreshold);
  if (cents === null || threshold === null) return "The amount or approval threshold is invalid.";
  const absolute = cents < 0n ? -cents : cents;
  if (policy.requireSeparation && (!input.submitterVerified || anonymousSubmission(entry.submittedBy))) return "A named submitter must adopt this submission before independent sign-off.";
  if (policy.requireSeparation && entry.submittedBy === actorId) return "The submitter cannot approve their own value entry under this policy.";
  if (absolute >= threshold && reviewer.role !== "finance_lead") return "A finance lead must approve amounts at or above the configured threshold.";
  if (reviewer.maxApprovalAmount !== null) {
    const limit = moneyCents(reviewer.maxApprovalAmount);
    if (limit === null || absolute > limit) return "This amount exceeds your assigned approval limit.";
  }
  return null;
}
