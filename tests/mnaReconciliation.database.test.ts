import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { and, eq, sql } from "drizzle-orm";
import { db, pool } from "../server/db";
import { registerMnaReconciliationRoutes } from "../server/mnaReconciliationRoutes";
import { mnaRouter } from "../server/mnaRoutes";
import { parseMnaCsv } from "../shared/mnaCsv";
import { whiteLabelConfigs, mnaDeals, mnaOpportunities, mnaValueEntries, mnaEvidenceSources, mnaAuditEvents, mnaFinanceReconciliationRows as rows } from "../shared/schema";

test("durable finance import, matching, FX and pending-only posting against real PostgreSQL", { skip: !process.env.DATABASE_URL }, async t => {
  const configId = randomUUID(), foreignConfig = randomUUID(), dealId = randomUUID(), foreignDeal = randomUUID(), opportunityId = randomUUID(), foreignOpportunity = randomUUID();
  const suffix = randomUUID().replaceAll("-", ""), trigger = `finance_test_${suffix}`, fn = `finance_fail_${suffix}`;
  const app = express(), router = express.Router(); app.use(express.json());
  registerMnaReconciliationRoutes(router, parseMnaCsv, async () => { throw new Error("forced refresh failure"); });
  app.use(router);
  app.use(mnaRouter);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/mna/deals/${dealId}/reconciliation`;
  async function request(path = "", method = "GET", body?: unknown, config = configId) {
    const response = await fetch(base + path, { method, headers: { "content-type": "application/json", "x-config-id": config }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  try {
    await db.insert(whiteLabelConfigs).values([{ id: configId, companyName: "Finance reconciliation fixture" }, { id: foreignConfig, companyName: "Foreign finance fixture" }]);
    await db.insert(mnaDeals).values([{ id: dealId, configId, name: "Finance test", acquirer: "Buyer", target: "Seller", currency: "USD" }, { id: foreignDeal, configId: foreignConfig, name: "Other finance test", acquirer: "Other buyer", target: "Other seller", currency: "USD" }]);
    await db.insert(mnaOpportunities).values([{ id: opportunityId, configId, dealId, title: "Approved cloud saving", status: "approved", currency: "USD" }, { id: foreignOpportunity, configId: foreignConfig, dealId: foreignDeal, title: "Other saving", currency: "USD" }]);
    await db.insert(mnaValueEntries).values({ configId, dealId, opportunityId, entryType: "realized_savings", amount: "1000.00", currency: "USD", ledgerReference: "GL-1", periodStart: new Date("2026-01-01"), periodEnd: new Date("2026-01-31"), verificationStatus: "approved", evidenceNote: "Test fixture only." });
    const csvText = [
      "amount,currency,entry_type,period_start,period_end,ledger_reference,opportunity_id,fx_rate,fx_source,fx_effective_date,note",
      `1050.00,USD,realized_savings,2026-01-01,2026-01-31,GL-1,${opportunityId},,,,Difference`,
      `100.00,EUR,realized_savings,2026-01-01,2026-01-31,GL-2,${opportunityId},1.10,ECB,2026-01-31,Explicit FX`,
      `50.00,EUR,realized_savings,2026-01-01,2026-01-31,GL-3,${opportunityId},,,,Needs FX`,
      "200.00,USD,realized_savings,2026-01-01,2026-01-31,GL-4,unknown,,,,Unmatched",
      `not-money,USD,realized_savings,2026-01-01,2026-01-31,GL-5,${opportunityId},,,,Invalid retained`,
      `1000.00,USD,realized_savings,2026-02-01,2026-02-28,GL-1,${opportunityId},,,,Wrong period`,
    ].join("\n");
    let importedRows: any[] = [];
    await t.test("legacy Evidence finance uploads are rejected on every repeat without creating approvable entries", async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const form = new FormData();
        form.append("sourceSide", "finance");
        form.append("dataClassification", "modeled_demo");
        form.append("file", new Blob([csvText], { type: "text/csv" }), "finance.csv");
        const response = await fetch(base.replace("/reconciliation", "/sources"), { method: "POST", headers: { "x-config-id": configId }, body: form });
        assert.equal(response.status, 400);
        assert.match((await response.json()).error, /reconciliation/i);
      }
      assert.equal((await db.select().from(mnaValueEntries).where(eq(mnaValueEntries.configId, configId))).length, 1);
      assert.equal((await db.select().from(mnaEvidenceSources).where(eq(mnaEvidenceSources.configId, configId))).length, 0);
    });
    await t.test("simultaneous repeat imports persist one source and retain all unmatched or invalid rows", async () => {
      const results = await Promise.all([request("/import", "POST", { filename: "finance.csv", csvText, dataClassification: "modeled_demo" }), request("/import", "POST", { filename: "finance.csv", csvText, dataClassification: "modeled_demo" })]);
      assert.deepEqual(results.map(r => r.status), [200, 200]);
      assert.equal(results[0].body.sourceId, results[1].body.sourceId);
      assert.deepEqual(results.map(r => r.body.alreadyImported).sort(), [false, true]);
      const listed = await request(); assert.equal(listed.status, 200);
      importedRows = listed.body.rows;
      assert.equal(importedRows.length, 6);
      assert.equal(importedRows[0].difference, "50.00");
      assert.equal(importedRows[1].convertedAmount, "110.00");
      assert.equal(importedRows[2].status, "needs_fx"); assert.equal(importedRows[2].convertedAmount, null);
      assert.equal(importedRows[3].status, "unmatched");
      assert.equal(importedRows[4].amount, "not-money");
      assert.equal(importedRows[5].canPost, false);
      assert.equal((await db.select().from(mnaValueEntries).where(eq(mnaValueEntries.configId, configId))).length, 1);
      const [source] = await db.select().from(mnaEvidenceSources).where(eq(mnaEvidenceSources.id, results[0].body.sourceId));
      assert.equal(source.extractedText, csvText); assert.equal(source.dataClassification, "modeled_demo");
    });
    await t.test("scope, mismatched periods and missing FX block unsafe postings", async () => {
      assert.equal((await request("", "GET", undefined, foreignConfig)).status, 404);
      assert.equal((await request(`/${importedRows[0].id}/post`, "POST", {})).status, 409);
      assert.equal((await request(`/${importedRows[2].id}/post`, "POST", {})).status, 409);
      assert.equal((await request(`/${importedRows[5].id}/post`, "POST", {})).status, 409);
      assert.equal((await request(`/${importedRows[2].id}`, "PATCH", { opportunityId: foreignOpportunity })).status, 400);
      assert.equal((await request(`/${importedRows[2].id}`, "PATCH", { fxRate: "1.10", fxSource: "ECB", fxEffectiveDate: "2026-01-31" })).status, 200);
    });
    await t.test("concurrent posting creates one pending converted entry; failed insight refresh does not fail the saved response", async () => {
      const results = await Promise.all([request(`/${importedRows[1].id}/post`, "POST", {}), request(`/${importedRows[1].id}/post`, "POST", {})]);
      assert.deepEqual(results.map(r => r.status), [200, 200]); assert.equal(results[0].body.id, results[1].body.id);
      const entries = await db.select().from(mnaValueEntries).where(eq(mnaValueEntries.configId, configId));
      assert.equal(entries.length, 2);
      const pending = entries.find(e => e.id === results[0].body.id)!;
      assert.equal(pending.amount, "110.00"); assert.equal(pending.currency, "USD"); assert.equal(pending.verificationStatus, "pending");
      assert.match(pending.evidenceNote!, /ECB.*2026-01-31/); assert.match(pending.evidenceNote!, /Illustrative modeled/);
      assert.equal(entries.filter(e => e.verificationStatus === "approved").reduce((sum, e) => sum + Number(e.amount), 0), 1000);
      const refreshed = (await request()).body.rows.find((r: any) => r.id === importedRows[1].id);
      assert.equal(refreshed.status, "matched"); assert.equal(refreshed.ledgerVerificationStatus, "pending"); assert.equal(refreshed.canPost, false);
      assert.equal((await request(`/${importedRows[1].id}`, "PATCH", { amount: "999" })).status, 409);
    });
    await t.test("audit failure atomically rolls back reconciliation posting and ledger creation", async () => {
      await db.execute(sql.raw(`CREATE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.config_id = '${configId}' AND NEW.action = 'reconciliation_submitted' THEN RAISE EXCEPTION 'forced finance audit failure'; END IF; RETURN NEW; END $$`));
      await db.execute(sql.raw(`CREATE TRIGGER ${trigger} BEFORE INSERT ON mna_audit_events FOR EACH ROW EXECUTE FUNCTION ${fn}()`));
      assert.equal((await request(`/${importedRows[2].id}/post`, "POST", {})).status, 500);
      const [row] = await db.select().from(rows).where(eq(rows.id, importedRows[2].id));
      assert.equal(row.postedEntryId, null);
      assert.equal((await db.select().from(mnaValueEntries).where(eq(mnaValueEntries.configId, configId))).length, 2);
    });
  } finally {
    await db.execute(sql.raw(`DROP TRIGGER IF EXISTS ${trigger} ON mna_audit_events`));
    await db.execute(sql.raw(`DROP FUNCTION IF EXISTS ${fn}()`));
    for (const config of [configId, foreignConfig]) {
      await db.delete(mnaAuditEvents).where(eq(mnaAuditEvents.configId, config));
      await db.delete(rows).where(eq(rows.configId, config));
      await db.delete(mnaValueEntries).where(eq(mnaValueEntries.configId, config));
      await db.delete(mnaEvidenceSources).where(eq(mnaEvidenceSources.configId, config));
      await db.delete(mnaOpportunities).where(eq(mnaOpportunities.configId, config));
      await db.delete(mnaDeals).where(eq(mnaDeals.configId, config));
      await db.delete(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, config));
    }
    await new Promise<void>(resolve => server.close(() => resolve())); await pool.end();
  }
});
