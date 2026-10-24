import type { BusinessCaseLifecycle } from "./businessCaseLifecycle";
import type { ValueReview } from "./valueOperations";

export const valueReviewHref = (caseId: string, reviewId?: string | null) =>
  `/value-operations?tab=inbox&case=${encodeURIComponent(caseId)}${reviewId ? `&review=${encodeURIComponent(reviewId)}` : ""}`;
type Reviewer = { actorId: string | null; role: string };
export function sponsorApprovalActorId(record: BusinessCaseLifecycle) {
  return record.decisions.find(decision =>
    decision.gate === "sponsor" && decision.decision === "approve-for-assessment" &&
    decision.revision === record.revision)?.actorId ?? null;
}
export function canDecideValueReview(review: ValueReview, record: BusinessCaseLifecycle | undefined, actor: Reviewer) {
  if (!record || record.caseId !== review.caseId || !actor.actorId || !["admin", "cfo", "editor"].includes(actor.role) ||
    review.status !== "pending") return false;
  const isGateReview = ["sponsor", "executive", "investment"].includes(review.kind);
  const independentOversight = review.kind === "executive" ? actor.role === "admin" :
    !isGateReview && review.recipientRole === "admin" && actor.role === "admin" && actor.actorId !== review.sender;
  if (review.recipient ? review.recipient !== actor.actorId : !independentOversight) return false;
  if (isGateReview && review.caseVersion !== record.version) return false;
  if (review.kind === "sponsor") return actor.role === "admin" || actor.role === "editor";
  if (review.kind === "executive") return actor.role === "admin";
  if (review.kind === "investment") return actor.role === "admin" ||
    (actor.role === "cfo" && actor.actorId !== sponsorApprovalActorId(record));
  if (review.kind === "project-approval") return actor.role === "admin" && actor.actorId !== review.sender;
  if (review.recipientRole === "admin") return actor.role === "admin" && actor.actorId !== review.sender;
  if (review.recipientRole === "owner") return actor.actorId === record.ownerActorId || actor.role === "admin";
  return true;
}
export function canAssignValueReview(review: ValueReview, record: BusinessCaseLifecycle | undefined, actor: Reviewer) {
  return !!record && !!actor.actorId && ["admin", "editor"].includes(actor.role) &&
    (actor.actorId === record.ownerActorId || actor.role === "admin") &&
    ["sponsor", "executive", "investment"].includes(review.kind) && review.status === "pending" && review.caseVersion === record.version;
}
export function canResumeValueReview(review: ValueReview, record: BusinessCaseLifecycle | undefined, actor: Reviewer) {
  return !!record && !!actor.actorId && ["admin", "editor"].includes(actor.role) &&
    (actor.actorId === record.ownerActorId || actor.role === "admin") &&
    review.kind !== "project-approval" &&
    ["returned", "deferred"].includes(review.status) &&
    (!["sponsor", "executive", "investment"].includes(review.kind) || (record.revision === review.revision && ["returned", "deferred"].includes(record.stage)));
}
export function eligibleValueGateReviewers(review: ValueReview, record: BusinessCaseLifecycle | undefined,
  people: { id: string; role: string; name: string }[]) {
  if (!record) return [];
  const sponsorId = sponsorApprovalActorId(record);
  return people.filter(p => review.kind === "sponsor" ? ["admin", "editor"].includes(p.role) :
    review.kind === "executive" ? p.role === "admin" :
    review.kind === "investment" ? p.role === "admin" || (p.role === "cfo" && p.id !== sponsorId) : false);
}
