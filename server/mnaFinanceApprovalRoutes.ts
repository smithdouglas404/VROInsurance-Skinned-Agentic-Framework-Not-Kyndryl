import type { Request, Router, Response } from "express";
import { createHash } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { getExplicitRequestConfigId } from "./storage";
import { authenticatedUserId, getUserRole } from "./roleMiddleware";
import { users, tenantUserRoles, mnaDeals, mnaValueEntries, mnaEvidenceSources, mnaOpportunities, mnaFinancePolicies, mnaFinanceReviewers, mnaValueDecisions, mnaAuditEvents } from "@shared/schema";
import { financeApprovalIssue, anonymousSubmission, type FinanceApprovalPolicy } from "@shared/mnaFinanceApproval";
import { moneyCents, centsText } from "@shared/mnaReconciliation";

const money = z.string().refine(value => { const cents = moneyCents(value); return cents !== null && cents >= 0n; }, "Use a nonnegative decimal amount.");
const policySchema = z.object({
  version: z.number().int().min(0), requireSeparation: z.boolean(), leadThreshold: money,
  reviewers: z.array(z.object({ userId: z.string().min(1).max(200), role: z.enum(["finance_reviewer", "finance_lead"]), maxApprovalAmount: money.nullable() }).strict()).max(100),
}).strict();
const decisionSchema = z.object({ decision: z.enum(["approve", "reject"]), note: z.string().trim().min(4).max(4000) }).strict();
const claimSchema = z.object({ note: z.string().trim().min(4).max(4000) }).strict();
const nameOf = (user: { firstName: string | null; lastName: string | null; email: string | null } | undefined) => user ? [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.email?.trim() || null : null;
class FinanceError extends Error { constructor(public status: number, message: string) { super(message); } }
const fail = (status: number, message: string): never => { throw new FinanceError(status, message); };
const handle = (res: Response, error: unknown) => {
  if (error instanceof FinanceError) return res.status(error.status).json({ error: error.message });
  console.error("[M&A] Finance approval operation failed", error);
  return res.status(500).json({ error: "Finance operation was not committed." });
};
type Refresh = (input: { configId: string; dealId: string; triggerType: string; triggerEntityType: string; triggerEntityId: string; triggeredBy: string | null }) => Promise<unknown>;

export function registerMnaFinanceApprovalRoutes(router: Router, refresh?: Refresh) {
  async function context(req: Request) {
    let configId: string;
    try { configId = await getExplicitRequestConfigId(req); } catch { return fail(400, "Select an explicit valid company before reviewing finance."); }
    const dealId = req.params.dealId;
    const [deal] = await db.select().from(mnaDeals).where(and(eq(mnaDeals.configId, configId), eq(mnaDeals.id, dealId)));
    if (!deal) return fail(404, "Deal not found.");
    const actorId = authenticatedUserId(req);
    const [account] = actorId ? await db.select().from(users).where(eq(users.id, actorId)) : [];
    const [membership] = actorId ? await db.select().from(tenantUserRoles).where(and(eq(tenantUserRoles.configId, configId), eq(tenantUserRoles.userId, actorId))) : [];
    const platformAdmin = !!actorId && (await getUserRole(actorId)).role === "admin";
    const memberRole = ["admin", "editor", "viewer"].includes(membership?.role || "") ? membership?.role : null;
    const name = nameOf(account), canRead = !!actorId && !!name && (!!memberRole || platformAdmin);
    return { configId, dealId, deal, actorId, name, account, canRead,
      canManage: canRead && (memberRole === "admin" || platformAdmin),
      canClaim: canRead && (memberRole === "admin" || memberRole === "editor" || platformAdmin) };
  }
  const policyWhere = (configId: string, dealId: string) => and(eq(mnaFinancePolicies.configId, configId), eq(mnaFinancePolicies.dealId, dealId));
  const reviewerWhere = (configId: string, dealId: string) => and(eq(mnaFinanceReviewers.configId, configId), eq(mnaFinanceReviewers.dealId, dealId), eq(mnaFinanceReviewers.active, true));
  const entryWhere = (configId: string, dealId: string, entryId: string) => and(eq(mnaValueEntries.configId, configId), eq(mnaValueEntries.dealId, dealId), eq(mnaValueEntries.id, entryId));
  const lock = (tx: Parameters<Parameters<typeof db.transaction>[0]>[0], configId: string, dealId: string) => tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`finance-approval:${configId}:${dealId}`}))`);
  async function eligible(configId: string, actor: Awaited<ReturnType<typeof context>>) {
    const members = await db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email, role: tenantUserRoles.role }).from(tenantUserRoles)
      .innerJoin(users, eq(users.id, tenantUserRoles.userId)).where(eq(tenantUserRoles.configId, configId));
    const candidates = members.filter(u => ["admin", "editor", "viewer"].includes(u.role)).map(u => ({ id: u.id, name: nameOf(u) }));
    if (actor.canManage && actor.account && !candidates.some(u => u.id === actor.actorId)) candidates.push({ id: actor.account.id, name: actor.name });
    return candidates.filter((u): u is { id: string; name: string } => !!u.name);
  }
  const policyValue = (stored: typeof mnaFinancePolicies.$inferSelect | undefined, currency: string): FinanceApprovalPolicy => ({
    version: stored?.version || 0, requireSeparation: stored?.requireSeparation ?? true, leadThreshold: stored?.leadThreshold || "1000000.00", currency,
  });
  router.get("/api/mna/deals/:dealId/finance-approvals", async (req, res) => {
    try {
      res.set("Cache-Control", "private, no-store");
      const actor = await context(req), { configId, dealId, deal } = actor;
      const [stored] = await db.select().from(mnaFinancePolicies).where(policyWhere(configId, dealId));
      const policy = policyValue(stored, deal.currency);
      if (!actor.canRead) return res.json({ policy, reviewers: [], eligibleReviewers: [], decisions: [], entryPermissions: {}, canManage: false, canReview: false, currentUserId: null, currentUserName: null, notice: actor.actorId ? "Named tenant membership is required to view finance sign-offs." : "Sign in to view named finance sign-offs and reviewer assignments." });
      const [roster, decisions, entries, accounts] = await Promise.all([
        db.select().from(mnaFinanceReviewers).where(reviewerWhere(configId, dealId)),
        db.select().from(mnaValueDecisions).where(and(eq(mnaValueDecisions.configId, configId), eq(mnaValueDecisions.dealId, dealId))).orderBy(asc(mnaValueDecisions.decidedAt)),
        db.select().from(mnaValueEntries).where(and(eq(mnaValueEntries.configId, configId), eq(mnaValueEntries.dealId, dealId))),
        eligible(configId, actor),
      ]);
      const reviewer = roster.find(r => r.userId === actor.actorId);
      const submitterIds = [...new Set(entries.map(e => e.submittedBy).filter((id): id is string => !!id))];
      const submitters = submitterIds.length ? await db.select({ id: users.id }).from(users).where(inArray(users.id, submitterIds)) : [];
      const entryPermissions = Object.fromEntries(entries.map(entry => {
        const reason = financeApprovalIssue({ actorId: actor.actorId, reviewer, policy, entry, submitterVerified: submitters.some(s => s.id === entry.submittedBy) });
        const hasEvidence = !!(entry.evidenceSourceId || entry.evidenceNote?.trim() || entry.ledgerReference?.trim());
        return [entry.id, { canApprove: !reason && hasEvidence, canReject: !!reviewer && entry.verificationStatus === "pending",
          canClaim: actor.canClaim && entry.verificationStatus === "pending" && anonymousSubmission(entry.submittedBy), reason: reason || (!hasEvidence ? "Evidence is required." : null) }];
      }));
      res.json({ policy, reviewers: roster.map(r => ({ ...r, name: accounts.find(a => a.id === r.userId)?.name || "Registered reviewer" })), eligibleReviewers: actor.canManage ? accounts : [],
        decisions, entryPermissions, canManage: actor.canManage, canReview: !!reviewer, currentUserId: actor.actorId, currentUserName: actor.name, notice: null });
    } catch (error) { handle(res, error); }
  });
  router.put("/api/mna/deals/:dealId/finance-policy", async (req, res) => {
    try {
      const actor = await context(req), { configId, dealId } = actor;
      if (!actor.actorId) return fail(401, "Sign in to manage finance policy.");
      if (!actor.canManage) return fail(403, "Tenant or platform administrator access is required.");
      const parsed = policySchema.safeParse(req.body);
      if (!parsed.success) return fail(400, "Provide a valid policy version, nonnegative limits, and registered reviewer assignments.");
      const input = parsed.data, candidates = await eligible(configId, actor);
      if (new Set(input.reviewers.map(r => r.userId)).size !== input.reviewers.length || input.reviewers.some(r => !candidates.some(c => c.id === r.userId))) return fail(400, "Assign each registered tenant reviewer only once.");
      const saved = await db.transaction(async tx => {
        await lock(tx, configId, dealId);
        const [before] = await tx.select().from(mnaFinancePolicies).where(policyWhere(configId, dealId));
        if ((before?.version || 0) !== input.version) return fail(409, "Finance policy changed. Refresh before saving.");
        const previousReviewers = await tx.select().from(mnaFinanceReviewers).where(reviewerWhere(configId, dealId));
        const values = { version: input.version + 1, requireSeparation: input.requireSeparation, leadThreshold: centsText(moneyCents(input.leadThreshold)!), updatedBy: actor.actorId!, updatedAt: new Date() };
        const [after] = before ? await tx.update(mnaFinancePolicies).set(values).where(policyWhere(configId, dealId)).returning() : await tx.insert(mnaFinancePolicies).values({ configId, dealId, ...values }).returning();
        await tx.update(mnaFinanceReviewers).set({ active: false, updatedAt: new Date() }).where(and(eq(mnaFinanceReviewers.configId, configId), eq(mnaFinanceReviewers.dealId, dealId)));
        for (const reviewer of input.reviewers) {
          const assignment = { ...reviewer, maxApprovalAmount: reviewer.maxApprovalAmount === null ? null : centsText(moneyCents(reviewer.maxApprovalAmount)!) };
          await tx.insert(mnaFinanceReviewers).values({ configId, dealId, ...assignment }).onConflictDoUpdate({ target: [mnaFinanceReviewers.configId, mnaFinanceReviewers.dealId, mnaFinanceReviewers.userId], set: { ...assignment, active: true, updatedAt: new Date() } });
        }
        await tx.insert(mnaAuditEvents).values({ configId, dealId, entityType: "finance_policy", entityId: after.id, action: "updated", actorId: actor.actorId,
          details: { before, after, previousReviewers, reviewers: input.reviewers } });
        return after;
      });
      res.json(policyValue(saved, actor.deal.currency));
    } catch (error) { handle(res, error); }
  });
  router.post("/api/mna/deals/:dealId/value-entries/:entryId/claim", async (req, res) => {
    try {
      const actor = await context(req), { configId, dealId } = actor;
      if (!actor.actorId) return fail(401, "Sign in to adopt a submission.");
      if (!actor.canClaim) return fail(403, "Named tenant editor or administrator access is required.");
      const parsed = claimSchema.safeParse(req.body);
      if (!parsed.success) return fail(400, "Explain why you are adopting this submission (at least four characters).");
      const entry = await db.transaction(async tx => {
        await lock(tx, configId, dealId);
        const [before] = await tx.select().from(mnaValueEntries).where(entryWhere(configId, dealId, req.params.entryId)).for("update");
        if (!before) return fail(404, "Value entry not found.");
        if (before.verificationStatus !== "pending" || !anonymousSubmission(before.submittedBy)) return fail(409, "Only anonymous pending submissions may be adopted.");
        const [after] = await tx.update(mnaValueEntries).set({ submittedBy: actor.actorId }).where(entryWhere(configId, dealId, before.id)).returning();
        await tx.insert(mnaAuditEvents).values({ configId, dealId, entityType: "value_entry", entityId: before.id, action: "submission_adopted", actorId: actor.actorId,
          details: { originalSubmitter: before.submittedBy, adoptedBy: actor.actorId, adopterName: actor.name, note: parsed.data.note, historicalActorReconstructed: false } });
        return after;
      });
      res.json(entry);
    } catch (error) { handle(res, error); }
  });
  router.post("/api/mna/deals/:dealId/value-entries/:entryId/decision", async (req, res) => {
    try {
      const actor = await context(req), { configId, dealId } = actor;
      if (!actor.actorId) return fail(401, "Sign in with a named finance reviewer account.");
      if (!actor.canRead) return fail(403, "Named tenant membership is required.");
      const parsed = decisionSchema.safeParse(req.body);
      if (!parsed.success) return fail(400, "Choose approve or reject and provide a review note (at least four characters).");
      const entry = await db.transaction(async tx => {
        await lock(tx, configId, dealId);
        const [current] = await tx.select().from(mnaValueEntries).where(entryWhere(configId, dealId, req.params.entryId)).for("update");
        if (!current) return fail(404, "Value entry not found.");
        if (current.verificationStatus !== "pending") return fail(409, "This value entry has already been decided.");
        const [stored] = await tx.select().from(mnaFinancePolicies).where(policyWhere(configId, dealId));
        const [reviewer] = await tx.select().from(mnaFinanceReviewers).where(and(reviewerWhere(configId, dealId), eq(mnaFinanceReviewers.userId, actor.actorId!)));
        if (!reviewer) return fail(403, "Your account is not assigned as a finance reviewer for this deal.");
        const [lockedDeal] = await tx.select().from(mnaDeals).where(and(eq(mnaDeals.configId, configId), eq(mnaDeals.id, dealId))).for("update");
        if (!lockedDeal) return fail(404, "Deal not found.");
        const policy = policyValue(stored, lockedDeal.currency), approved = parsed.data.decision === "approve";
        const [submitter] = current.submittedBy ? await tx.select({ id: users.id }).from(users).where(eq(users.id, current.submittedBy)) : [];
        if (approved) {
          const issue = financeApprovalIssue({ actorId: actor.actorId, reviewer, policy, entry: current, submitterVerified: !!submitter });
          if (issue) return fail(403, issue);
          if (!current.evidenceSourceId && !current.evidenceNote?.trim() && !current.ledgerReference?.trim()) return fail(400, "Evidence is required for approval.");
        }
        const [source] = current.evidenceSourceId ? await tx.select().from(mnaEvidenceSources).where(and(eq(mnaEvidenceSources.id, current.evidenceSourceId), eq(mnaEvidenceSources.configId, configId), eq(mnaEvidenceSources.dealId, dealId))) : [];
        if (current.evidenceSourceId && !source) return fail(409, "Linked source is unavailable or outside this deal.");
        if (current.opportunityId) {
          const [opportunity] = await tx.select({ id: mnaOpportunities.id }).from(mnaOpportunities).where(and(eq(mnaOpportunities.id, current.opportunityId), eq(mnaOpportunities.configId, configId), eq(mnaOpportunities.dealId, dealId)));
          if (!opportunity) return fail(409, "Linked opportunity is unavailable or outside this deal.");
        }
        const now = new Date(), evidenceSnapshot = {
          evidenceNote: current.evidenceNote, ledgerReference: current.ledgerReference, periodStart: current.periodStart, periodEnd: current.periodEnd,
          opportunityId: current.opportunityId, submittedBy: current.submittedBy, entryType: current.entryType,
          source: source ? { id: source.id, filename: source.filename, dataClassification: source.dataClassification,
            sha256: createHash("sha256").update(source.extractedText).digest("hex"), excerpt: source.extractedText.slice(0, 4000), excerptTruncated: source.extractedText.length > 4000,
            metadata: { pageCount: source.pageCount, rowCount: source.rowCount, sourceKind: source.sourceKind, sourceSide: source.sourceSide } } : null,
        };
        await tx.insert(mnaValueDecisions).values({
          configId, dealId, entryId: current.id, outcome: parsed.data.decision, reviewerUserId: actor.actorId!, reviewerName: actor.name!,
          reviewerRole: reviewer.role, decidedAt: now, note: parsed.data.note, amount: current.amount, currency: current.currency,
          evidenceSnapshot, policySnapshot: { ...policy, reviewerRole: reviewer.role, reviewerLimit: reviewer.maxApprovalAmount, reviewerUserId: actor.actorId },
        });
        const [updated] = await tx.update(mnaValueEntries).set({ verificationStatus: approved ? "approved" : "rejected", approvedBy: approved ? actor.actorId : null, approvedAt: approved ? now : null }).where(entryWhere(configId, dealId, current.id)).returning();
        await tx.insert(mnaAuditEvents).values({ configId, dealId, entityType: "value_entry", entityId: current.id, action: approved ? "approved" : "rejected", actorId: actor.actorId,
          details: { reviewerName: actor.name, reviewerRole: reviewer.role, note: parsed.data.note, amount: current.amount, currency: current.currency, policy, evidenceSnapshot } });
        return updated;
      });
      if (refresh) void Promise.resolve().then(() => refresh({ configId, dealId, triggerType: `value_entry:${parsed.data.decision}`, triggerEntityType: "value_entry", triggerEntityId: entry.id, triggeredBy: actor.actorId })).catch(error => console.error("[M&A] Decision saved; insight refresh unavailable", error instanceof Error ? error.message : error));
      res.json(entry);
    } catch (error) { handle(res, error); }
  });
}
