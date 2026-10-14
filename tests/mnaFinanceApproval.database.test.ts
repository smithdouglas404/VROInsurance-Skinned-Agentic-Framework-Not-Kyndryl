import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import express from "express";
import { and, eq, sql } from "drizzle-orm";
import { db, pool } from "../server/db";
import { registerMnaFinanceApprovalRoutes } from "../server/mnaFinanceApprovalRoutes";
import { mnaRouter } from "../server/mnaRoutes";
import { saveFinancePolicy } from "../client/src/pages/MnaFinanceApprovals";
import { users, tenantUserRoles, whiteLabelConfigs, mnaDeals, mnaEvidenceSources, mnaValueEntries, mnaFinancePolicies, mnaFinanceReviewers, mnaValueDecisions, mnaAuditEvents } from "../shared/schema";

test("named finance governance, immutable evidence, tenant boundaries and atomic sign-off", { skip: !process.env.DATABASE_URL }, async t => {
  const configId = randomUUID(), foreignConfig = randomUUID(), dealId = randomUUID(), foreignDeal = randomUUID(), sourceId = randomUUID();
  const ids = { admin: randomUUID(), submitter: randomUUID(), reviewer: randomUUID(), lead: randomUUID(), outsider: randomUUID() };
  const suffix = randomUUID().replaceAll("-", ""), trigger = `approval_test_${suffix}`, fn = `approval_fail_${suffix}`;
  const app = express(), router = express.Router(); app.use(express.json());
  // Isolated test harness only: emulate the production Passport session shape.
  // The production routes never read this header or accept caller-supplied identity.
  app.use((req, _res, next) => {
    const actor = req.header("x-test-user");
    if (actor && Object.values(ids).includes(actor)) {
      req.user = { claims: { sub: actor }, expires_at: Date.now() / 1000 + 3600 } as any;
      req.isAuthenticated = (() => true) as any;
    } else req.isAuthenticated = (() => false) as any;
    next();
  });
  registerMnaFinanceApprovalRoutes(router, async () => { throw new Error("forced insight refresh failure"); }); app.use(router);
  app.use(mnaRouter);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/mna/deals/${dealId}`;
  async function request(path: string, method = "GET", body?: unknown, actor?: string, config = configId) {
    const response = await fetch(base + path, { method, headers: { "content-type": "application/json", "x-config-id": config, ...(actor ? { "x-test-user": actor } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, body: await response.json().catch(() => ({})) };
  }
  async function value(amount = "100.00", submitter: string | null = ids.submitter) {
    const [row] = await db.insert(mnaValueEntries).values({ configId, dealId, amount, currency: "USD", entryType: "realized_savings", submittedBy: submitter,
      evidenceSourceId: sourceId, evidenceNote: "Exact submitted evidence, unchanged by review.", ledgerReference: "GL-FIXTURE", verificationStatus: "pending" }).returning();
    return row;
  }
  const note = { decision: "approve", note: "Independent finance verification complete." };
  const roster = [{ userId: ids.submitter, role: "finance_reviewer", maxApprovalAmount: "500" }, { userId: ids.reviewer, role: "finance_reviewer", maxApprovalAmount: "500" }, { userId: ids.lead, role: "finance_lead", maxApprovalAmount: "10000" }];
  try {
    await db.insert(whiteLabelConfigs).values([{ id: configId, companyName: "Approval fixture" }, { id: foreignConfig, companyName: "Foreign approval fixture" }]);
    await db.insert(users).values(Object.entries(ids).map(([name, id]) => ({ id, firstName: "Fixture", lastName: name })));
    await db.insert(tenantUserRoles).values(Object.entries(ids).map(([name, userId]) => ({ configId: name === "outsider" ? foreignConfig : configId, userId, role: name === "admin" ? "admin" : name === "submitter" ? "editor" : "viewer" })));
    await db.insert(mnaDeals).values([{ id: dealId, configId, name: "Approval test", acquirer: "Buyer", target: "Seller", currency: "USD" }, { id: foreignDeal, configId: foreignConfig, name: "Other approval test", acquirer: "Buyer", target: "Seller", currency: "USD" }]);
    await db.insert(mnaEvidenceSources).values({ id: sourceId, configId, dealId, filename: "finance-evidence.csv", mimeType: "text/csv", extractedText: "reference,amount\nGL-FIXTURE,100.00", dataClassification: "modeled_demo" });
    await t.test("anonymous users cannot configure or sign; tenant admins assign only registered scoped reviewers with optimistic versions", async () => {
      const row = await value();
      assert.equal((await request(`/value-entries/${row.id}/decision`, "POST", note)).status, 401);
      assert.equal((await request("/finance-policy", "PUT", {})).status, 401);
      assert.equal((await request("/finance-policy", "PUT", {}, ids.reviewer)).status, 403);
      const setup = { version: 0, requireSeparation: true, leadThreshold: "1,000.00", reviewers: roster };
      assert.equal((await request("/finance-policy", "PUT", { ...setup, reviewers: [{ userId: ids.outsider, role: "finance_lead", maxApprovalAmount: null }] }, ids.admin)).status, 400);
      // Exercise the exact request function used by the shipped Save button,
      // not a separately reconstructed server URL.
      const saved = await saveFinancePolicy(dealId, setup, (path, init) => fetch(new URL(String(path), new URL(base).origin), {
        ...init, headers: { ...init?.headers, "x-config-id": configId, "x-test-user": ids.admin },
      }));
      assert.equal(saved.version, 1); assert.equal(saved.leadThreshold, "1000.00");
      const assignedEntry = await value();
      assert.equal((await request(`/value-entries/${assignedEntry.id}/decision`, "POST", note, ids.reviewer)).status, 200);
      assert.equal((await request("/finance-policy", "PUT", setup, ids.admin)).status, 409);
      const guest = (await request("/finance-approvals")).body;
      assert.deepEqual(guest.reviewers, []); assert.deepEqual(guest.decisions, []); assert.equal(guest.currentUserName, null);
      const foreign = (await request("/finance-approvals", "GET", undefined, ids.outsider)).body;
      assert.deepEqual(foreign.decisions, []); assert.equal(foreign.canReview, false);
      assert.equal((await request(`/value-entries/${row.id}/decision`, "POST", note, ids.outsider)).status, 403);
      assert.equal((await request(`/value-entries/${row.id}/decision`, "POST", note, ids.reviewer, foreignConfig)).status, 404);
    });
    await t.test("separation, reviewer limits, lead thresholds and server-owned identity are enforced", async () => {
      const small = await value(), limited = await value("750"), large = await value("1000"), overLead = await value("20000");
      assert.equal((await request(`/value-entries/${small.id}/decision`, "POST", note, ids.submitter)).status, 403);
      assert.equal((await request(`/value-entries/${limited.id}/decision`, "POST", note, ids.reviewer)).status, 403);
      assert.equal((await request(`/value-entries/${large.id}/decision`, "POST", note, ids.reviewer)).status, 403);
      assert.equal((await request(`/value-entries/${overLead.id}/decision`, "POST", note, ids.lead)).status, 403);
      assert.equal((await request(`/value-entries/${small.id}/decision`, "POST", { ...note, reviewerName: "Forged approver" }, ids.reviewer)).status, 400);
      assert.equal((await request(`/value-entries/${large.id}/decision`, "POST", note, ids.lead)).status, 200);
      assert.equal((await request(`/value-entries/${small.id}/decision`, "POST", note, ids.admin)).status, 403);
    });
    await t.test("concurrent decisions preserve one immutable named snapshot and never overwrite submitted evidence", async () => {
      const row = await value();
      const results = await Promise.all([request(`/value-entries/${row.id}/decision`, "POST", note, ids.reviewer), request(`/value-entries/${row.id}/decision`, "POST", note, ids.lead)]);
      assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
      const [decision] = await db.select().from(mnaValueDecisions).where(eq(mnaValueDecisions.entryId, row.id));
      const [saved] = await db.select().from(mnaValueEntries).where(eq(mnaValueEntries.id, row.id));
      assert.equal(saved.approvedBy, decision.reviewerUserId); assert.equal(saved.approvedAt!.toISOString(), decision.decidedAt.toISOString());
      assert.match(decision.reviewerName, /^Fixture (reviewer|lead)$/);
      assert.equal(decision.evidenceSnapshot.evidenceNote, row.evidenceNote); assert.equal(saved.evidenceNote, row.evidenceNote);
      assert.equal((decision.evidenceSnapshot.source as any).sha256, createHash("sha256").update("reference,amount\nGL-FIXTURE,100.00").digest("hex"));
      assert.equal(decision.policySnapshot.version, 1);
      await db.update(users).set({ firstName: "Changed fixture name" }).where(eq(users.id, decision.reviewerUserId));
      const history = (await request("/finance-approvals", "GET", undefined, ids.admin)).body.decisions.find((d: any) => d.entryId === row.id);
      assert.equal(history.reviewerName, decision.reviewerName);
      const publicDetail = (await request("")).body;
      assert.equal(publicDetail.valueEntries.find((e: any) => e.id === row.id).approvedBy, null);
      assert.equal(publicDetail.auditEvents.find((e: any) => e.entityId === row.id && e.action === "approved").details.restricted, true);
      assert.ok(!JSON.stringify(publicDetail).includes(decision.reviewerName));
      const privateDetail = (await request("", "GET", undefined, ids.lead)).body;
      assert.equal(privateDetail.auditEvents.find((e: any) => e.entityId === row.id && e.action === "approved").details.reviewerName, decision.reviewerName);
      assert.equal((await request(`/value-entries/${row.id}/decision`, "POST", { decision: "reject", note: "Cannot overwrite sign-off" }, ids.lead)).status, 409);
      assert.equal((await request(`/value-entries/${row.id}/decision`, "PATCH", { reviewerName: "Tamper" }, ids.admin)).status, 404);
    });
    await t.test("adopting an anonymous submission is explicit and still cannot permit self-approval", async () => {
      const row = await value("100", null);
      assert.equal((await request(`/value-entries/${row.id}/decision`, "POST", note, ids.reviewer)).status, 403);
      assert.equal((await request(`/value-entries/${row.id}/claim`, "POST", { note: "I take responsibility for this submission." }, ids.submitter)).status, 200);
      assert.equal((await request(`/value-entries/${row.id}/decision`, "POST", note, ids.submitter)).status, 403);
      assert.equal((await request(`/value-entries/${row.id}/decision`, "POST", { decision: "reject", note: "Evidence needs correction." }, ids.reviewer)).status, 200);
      const [decision] = await db.select().from(mnaValueDecisions).where(eq(mnaValueDecisions.entryId, row.id));
      assert.equal(decision.outcome, "reject"); assert.ok(decision.reviewerName);
    });
    await t.test("audit failure rolls back decision, approval and snapshot atomically", async () => {
      const row = await value();
      await db.execute(sql.raw(`CREATE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.config_id = '${configId}' AND NEW.action = 'approved' THEN RAISE EXCEPTION 'forced approval audit failure'; END IF; RETURN NEW; END $$`));
      await db.execute(sql.raw(`CREATE TRIGGER ${trigger} BEFORE INSERT ON mna_audit_events FOR EACH ROW EXECUTE FUNCTION ${fn}()`));
      assert.equal((await request(`/value-entries/${row.id}/decision`, "POST", note, ids.lead)).status, 500);
      const [saved] = await db.select().from(mnaValueEntries).where(eq(mnaValueEntries.id, row.id));
      assert.equal(saved.verificationStatus, "pending"); assert.equal(saved.approvedBy, null);
      assert.equal((await db.select().from(mnaValueDecisions).where(eq(mnaValueDecisions.entryId, row.id))).length, 0);
    });
  } finally {
    await db.execute(sql.raw(`DROP TRIGGER IF EXISTS ${trigger} ON mna_audit_events`)); await db.execute(sql.raw(`DROP FUNCTION IF EXISTS ${fn}()`));
    for (const config of [configId, foreignConfig]) {
      await db.delete(mnaValueDecisions).where(eq(mnaValueDecisions.configId, config));
      await db.delete(mnaFinanceReviewers).where(eq(mnaFinanceReviewers.configId, config));
      await db.delete(mnaFinancePolicies).where(eq(mnaFinancePolicies.configId, config));
      await db.delete(mnaAuditEvents).where(eq(mnaAuditEvents.configId, config));
      await db.delete(mnaValueEntries).where(eq(mnaValueEntries.configId, config));
      await db.delete(mnaEvidenceSources).where(eq(mnaEvidenceSources.configId, config));
      await db.delete(mnaDeals).where(eq(mnaDeals.configId, config));
      await db.delete(tenantUserRoles).where(eq(tenantUserRoles.configId, config));
      await db.delete(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, config));
    }
    for (const id of Object.values(ids)) await db.delete(users).where(eq(users.id, id));
    await new Promise<void>(resolve => server.close(() => resolve())); await pool.end();
  }
});
