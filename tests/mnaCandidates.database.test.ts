import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { and, eq, sql } from "drizzle-orm";
import { db, pool } from "../server/db";
import { registerMnaCandidateRoutes } from "../server/mnaCandidateRoutes";
import { whiteLabelConfigs, mnaDeals, mnaEvidenceSources, mnaSynergyCandidates, mnaOpportunities, mnaAuditEvents, mnaValueEntries } from "../shared/schema";

test("database-backed candidate review: concurrency, rollback, provenance and ledger invariants", { skip: !process.env.DATABASE_URL }, async t => {
  const configId = randomUUID(), otherConfigId = randomUUID(), dealId = randomUUID(), otherDealId = randomUUID(), sourceId = randomUUID();
  const suffix = randomUUID().replaceAll("-", "");
  const trigger = `mna_review_test_${suffix}`, fn = `mna_review_fail_${suffix}`;
  const app = express(), router = express.Router();
  let failInsightRefresh = false;
  app.use(express.json());
  registerMnaCandidateRoutes(router, async (_req, config, deal, entityType, entityId, action, details = {}) => {
    await db.insert(mnaAuditEvents).values({ configId: config, dealId: deal, entityType, entityId, action, details });
  }, () => [], async () => {
    if (failInsightRefresh) throw new Error("forced test refresh failure");
  });
  app.use(router);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}/api/mna/deals/${dealId}`;
  async function candidate(key: string) {
    const [row] = await db.insert(mnaSynergyCandidates).values({
      configId, dealId, candidateKey: key, kind: "vendor_overlap", title: "Possible shared vendor",
      description: "Illustrative source flag requiring human confirmation.", vendorNames: ["Acme", "Acme LLC"],
      references: [{ sourceId, filename: "demo.pdf", page: 2, quote: "Annual fee is $12,000." }], currency: "USD",
    }).returning();
    return row;
  }
  async function review(id: string, body: Record<string, unknown>, config = configId, deal = dealId) {
    const response = await fetch(base.replace(dealId, deal) + `/candidates/${id}/review`, {
      method: "POST", headers: { "content-type": "application/json", "x-config-id": config }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }
  const accept = { decision: "accept", confirmedVendor: "Acme identity confirmed in demo", proposedAnnualSavings: 1500, reviewNote: "Owner estimate only; no approval or realized savings." };
  try {
    await db.insert(whiteLabelConfigs).values([{ id: configId, companyName: "Candidate integration fixture" }, { id: otherConfigId, companyName: "Other candidate integration fixture" }]);
    await db.insert(mnaDeals).values([
      { id: dealId, configId, name: "Candidate test", acquirer: "Buyer", target: "Seller", currency: "USD", dataClassification: "owner_entered" },
      { id: otherDealId, configId: otherConfigId, name: "Other test", acquirer: "Other buyer", target: "Other seller", currency: "USD" },
    ]);
    await db.insert(mnaEvidenceSources).values({ id: sourceId, configId, dealId, filename: "demo.pdf", mimeType: "application/pdf", sourceKind: "pdf_document", dataClassification: "modeled_demo", extractedText: "Annual fee is $12,000.", sourceMetadata: { pages: [{ page: 2, text: "Annual fee is $12,000." }] } });
    const ledgerBefore = await db.select().from(mnaValueEntries).where(eq(mnaValueEntries.configId, configId));
    await t.test("vendor confirmation, notes, drafts, rejection and scope checks", async () => {
      const row = await candidate("draft");
      assert.equal((await review(row.id, { decision: "accept", reviewNote: "No vendor confirmation" })).status, 400);
      assert.equal((await review(row.id, { decision: "reject" })).status, 400);
      const edit = await review(row.id, { decision: "edit", title: "Updated review title", proposedAnnualSavings: 900 });
      assert.equal(edit.status, 200); assert.equal(edit.body.status, "pending");
      assert.equal(edit.body.opportunityId, null);
      assert.equal((await review(row.id, accept, otherConfigId, otherDealId)).status, 404);
      const rejected = await review(row.id, { decision: "reject", reviewNote: "Distinct services; not a saving." });
      assert.equal(rejected.status, 200); assert.equal(rejected.body.status, "rejected");
      assert.equal(rejected.body.opportunityId, null);
    });
    await t.test("simultaneous acceptance creates exactly one modeled, identified opportunity and no actuals", async () => {
      const row = await candidate("concurrent");
      const results = await Promise.all([review(row.id, accept), review(row.id, accept)]);
      assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
      const saved = results.find(r => r.status === 200)!.body;
      const opportunities = await db.select().from(mnaOpportunities).where(and(eq(mnaOpportunities.configId, configId), eq(mnaOpportunities.dealId, dealId)));
      assert.equal(opportunities.length, 1);
      assert.equal(opportunities[0].id, saved.opportunityId);
      assert.equal(opportunities[0].dataClassification, "modeled_demo");
      assert.equal(opportunities[0].status, "identified");
      assert.equal(opportunities[0].confidencePct, 0);
      const evidence = JSON.parse(opportunities[0].evidenceSummary!);
      assert.equal(evidence.references[0].page, 2);
      assert.equal(evidence.sourceClassifications[0].dataClassification, "modeled_demo");
      assert.deepEqual(await db.select().from(mnaValueEntries).where(eq(mnaValueEntries.configId, configId)), ledgerBefore);
      const events = await db.select().from(mnaAuditEvents).where(and(eq(mnaAuditEvents.configId, configId), eq(mnaAuditEvents.entityId, row.id), eq(mnaAuditEvents.action, "accept")));
      assert.equal(events.length, 1);
    });
    await t.test("either candidate or opportunity audit failure rolls back the entire acceptance", async () => {
      for (const action of ["accept", "candidate_accepted"]) {
        const row = await candidate(`rollback-${action}`);
        await db.execute(sql.raw(`CREATE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.config_id = '${configId}' AND NEW.action = '${action}' THEN RAISE EXCEPTION 'forced test audit failure'; END IF; RETURN NEW; END $$`));
        await db.execute(sql.raw(`CREATE TRIGGER ${trigger} BEFORE INSERT ON mna_audit_events FOR EACH ROW EXECUTE FUNCTION ${fn}()`));
        try {
          const before = await db.select().from(mnaOpportunities).where(eq(mnaOpportunities.configId, configId));
          const result = await review(row.id, accept);
          assert.equal(result.status, 500);
          const [unchanged] = await db.select().from(mnaSynergyCandidates).where(eq(mnaSynergyCandidates.id, row.id));
          assert.equal(unchanged.status, "pending"); assert.equal(unchanged.opportunityId, null);
          assert.deepEqual(await db.select().from(mnaOpportunities).where(eq(mnaOpportunities.configId, configId)), before);
          assert.deepEqual(await db.select().from(mnaValueEntries).where(eq(mnaValueEntries.configId, configId)), ledgerBefore);
          assert.equal((await db.select().from(mnaAuditEvents).where(and(eq(mnaAuditEvents.configId, configId), eq(mnaAuditEvents.entityId, row.id)))).length, 0);
        } finally {
          await db.execute(sql.raw(`DROP TRIGGER IF EXISTS ${trigger} ON mna_audit_events`));
          await db.execute(sql.raw(`DROP FUNCTION IF EXISTS ${fn}()`));
        }
      }
    });
    await t.test("failed insight refresh never turns a committed acceptance into a false error", async () => {
      failInsightRefresh = true;
      const row = await candidate("refresh-failure");
      const result = await review(row.id, accept);
      assert.equal(result.status, 200);
      assert.equal(result.body.status, "accepted");
      assert.ok(result.body.opportunityId);
      const events = await db.select().from(mnaAuditEvents).where(and(eq(mnaAuditEvents.configId, configId), eq(mnaAuditEvents.entityId, result.body.opportunityId), eq(mnaAuditEvents.action, "candidate_accepted")));
      assert.equal(events.length, 1);
      assert.deepEqual(await db.select().from(mnaValueEntries).where(eq(mnaValueEntries.configId, configId)), ledgerBefore);
    });
  } finally {
    await db.execute(sql.raw(`DROP TRIGGER IF EXISTS ${trigger} ON mna_audit_events`));
    await db.execute(sql.raw(`DROP FUNCTION IF EXISTS ${fn}()`));
    for (const config of [configId, otherConfigId]) {
      await db.delete(mnaAuditEvents).where(eq(mnaAuditEvents.configId, config));
      await db.delete(mnaValueEntries).where(eq(mnaValueEntries.configId, config));
      await db.delete(mnaOpportunities).where(eq(mnaOpportunities.configId, config));
      await db.delete(mnaSynergyCandidates).where(eq(mnaSynergyCandidates.configId, config));
      await db.delete(mnaEvidenceSources).where(eq(mnaEvidenceSources.configId, config));
      await db.delete(mnaDeals).where(eq(mnaDeals.configId, config));
      await db.delete(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, config));
    }
    await new Promise<void>(resolve => server.close(() => resolve()));
    await pool.end();
  }
});
