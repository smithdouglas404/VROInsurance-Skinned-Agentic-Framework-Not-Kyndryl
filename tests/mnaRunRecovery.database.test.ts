import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db, pool } from "../server/db";
import { processAgentRun, queueMnaAgentRun } from "../server/mnaAgent";
import { recoverStaleMnaAgentRuns, MNA_INTERRUPTED_MESSAGE, MNA_RUN_TIMEOUT_MS } from "../server/mnaRunRecovery";
import { mnaDeals, mnaWorkstreams, mnaAgentRules, mnaAgentRuns, mnaAgentInsights, mnaAgentInbox, mnaAuditEvents, notifications } from "../shared/schema";

test("M&A interruption recovery is idempotent, fenced and atomic through provider and persistence", { skip: !process.env.DATABASE_URL }, async t => {
  const configId = randomUUID(), foreignConfig = randomUUID(), dealId = randomUUID(), workstream = randomUUID(), ruleId = randomUUID();
  const now = new Date(), old = new Date(now.getTime() - MNA_RUN_TIMEOUT_MS - 10_000);
  const output = { summary: "Review the current integration work.", insights: [{ kind: "insight", severity: "info", title: "Integration review", body: "Review the workstream.", evidenceIds: [workstream] }], recommendations: [] };
  const run = async (values: any = {}) => {
    const [row] = await db.insert(mnaAgentRuns).values({ configId, dealId, triggerType: "test", status: "running", startedAt: old, ...values }).returning();
    return row;
  };
  const rowsFor = (table: any, id: string) => db.select().from(table).where(and(eq(table.configId, configId), eq(table.sourceId ?? table.runId, id)));
  try {
    await db.insert(mnaDeals).values({ id: dealId, configId, name: "Recovery fixture", acquirer: "Buyer", target: "Seller" });
    await db.insert(mnaWorkstreams).values({ id: workstream, configId, dealId, name: "Integration", status: "not_started" });
    await db.insert(mnaAgentRules).values({ id: ruleId, configId, ruleKey: "recovery-test", version: 1, name: "Operational review", instructions: "Review integration work.", autonomyMode: "hootl", status: "active" });
    await t.test("claim interruption and legacy partial outputs recover once; queued and live workers are not falsely expired", async () => {
      const abandoned = await run();
      const legacy = await run({ startedAt: null, createdAt: old });
      const partial = await run();
      const fresh = await run({ createdAt: old, startedAt: now });
      const queued = await run({ status: "queued", createdAt: old, startedAt: null });
      const foreign = await run({ configId: foreignConfig });
      await db.insert(mnaAgentInsights).values({ configId, dealId, runId: partial.id, kind: "insight", title: "Retained finding", body: "Previously saved.", severity: "info" });
      await db.insert(mnaAgentInbox).values({ configId, dealId, runId: partial.id, actionType: "update_workstream_status", title: "Retained review", rationale: "Previously saved.", payload: { targetId: workstream, proposedStatus: "blocked" } });
      const recovery = await Promise.all([recoverStaleMnaAgentRuns(now, configId), recoverStaleMnaAgentRuns(now, configId)]);
      assert.equal(recovery.flat().length, 3);
      for (const id of [abandoned.id, legacy.id, partial.id]) {
        const [stored] = await db.select().from(mnaAgentRuns).where(eq(mnaAgentRuns.id, id));
        assert.equal(stored.status, "failed"); assert.equal(stored.error, MNA_INTERRUPTED_MESSAGE);
        assert.equal((await rowsFor(notifications, id)).length, 1);
        const audit = await db.select().from(mnaAuditEvents).where(eq(mnaAuditEvents.entityId, id));
        assert.equal(audit.length, 1); assert.equal((audit[0].details as any).automaticRetry, false);
      }
      assert.equal((await rowsFor(mnaAgentInsights, partial.id)).length, 1);
      assert.equal((await rowsFor(mnaAgentInbox, partial.id)).length, 1);
      for (const [id, status] of [[fresh.id, "running"], [queued.id, "queued"], [foreign.id, "running"]]) {
        assert.equal((await db.select().from(mnaAgentRuns).where(eq(mnaAgentRuns.id, id)))[0].status, status);
      }
      assert.equal((await recoverStaleMnaAgentRuns(now, configId)).length, 0);
    });
    await t.test("two workers cannot claim the same queued run or duplicate its output", async () => {
      const row = await run({ status: "queued", startedAt: null });
      let calls = 0;
      const generate = async () => { calls++; return output; };
      await Promise.all([processAgentRun(row.id, configId, dealId, generate), processAgentRun(row.id, configId, dealId, generate)]);
      assert.equal(calls, 1); assert.equal((await rowsFor(mnaAgentInsights, row.id)).length, 1);
      const [stored] = await db.select().from(mnaAgentRuns).where(eq(mnaAgentRuns.id, row.id));
      assert.equal(stored.status, "completed"); assert.ok(stored.startedAt);
    });
    await t.test("a late provider response cannot publish after its run was recovered", async () => {
      const row = await run({ status: "queued", startedAt: null });
      let calls = 0;
      await processAgentRun(row.id, configId, dealId, async () => {
        calls++;
        await db.update(mnaAgentRuns).set({ startedAt: old }).where(eq(mnaAgentRuns.id, row.id));
        await recoverStaleMnaAgentRuns(new Date(), configId);
        return output;
      });
      assert.equal(calls, 1); assert.equal((await rowsFor(mnaAgentInsights, row.id)).length, 0);
      const [stored] = await db.select().from(mnaAgentRuns).where(eq(mnaAgentRuns.id, row.id));
      assert.equal(stored.status, "failed"); assert.equal(stored.error, MNA_INTERRUPTED_MESSAGE);
      assert.equal((await rowsFor(notifications, row.id)).length, 1);
      await recoverStaleMnaAgentRuns(new Date(), configId);
      assert.equal((await rowsFor(notifications, row.id)).length, 1);
    });
    await t.test("interruption at final persistence rolls back findings, auto-actions, audit and notifications together", async () => {
      const row = await run({ status: "queued", startedAt: null });
      const name = `mna_recover_${configId.replaceAll("-", "")}`;
      try {
        await db.execute(sql.raw(`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id = '${row.id}' AND NEW.status = 'completed' THEN RAISE EXCEPTION 'forced persistence interruption'; END IF; RETURN NEW; END; $$; CREATE TRIGGER ${name} BEFORE UPDATE ON mna_agent_runs FOR EACH ROW EXECUTE FUNCTION ${name}();`));
        await processAgentRun(row.id, configId, dealId, async () => ({
          ...output,
          insights: [{ ...output.insights[0], kind: "alert", severity: "high" }],
          recommendations: [{ title: "Flag integration work", body: "Flag the workstream for review.", severity: "info", ruleKey: "recovery-test", actionType: "update_workstream_status", targetId: workstream, proposedStatus: "blocked", proposedOwner: "", requestText: "", evidenceIds: [workstream] }],
        }));
        const [stored] = await db.select().from(mnaAgentRuns).where(eq(mnaAgentRuns.id, row.id));
        assert.equal(stored.status, "failed");
        assert.equal((await rowsFor(mnaAgentInsights, row.id)).length, 0);
        assert.equal((await rowsFor(mnaAgentInbox, row.id)).length, 0);
        assert.equal((await db.select().from(mnaWorkstreams).where(eq(mnaWorkstreams.id, workstream)))[0].status, "not_started");
        const audit = await db.select().from(mnaAuditEvents).where(and(eq(mnaAuditEvents.configId, configId), eq(mnaAuditEvents.entityId, workstream)));
        assert.equal(audit.length, 0);
        const notices = await db.select().from(notifications).where(eq(notifications.configId, configId));
        assert.ok(!notices.some(n => n.title === "Integration review" || n.title === "M&A agent action applied"));
      } finally { await db.execute(sql.raw(`DROP TRIGGER IF EXISTS ${name} ON mna_agent_runs; DROP FUNCTION IF EXISTS ${name}();`)); }
    });
    await t.test("explicit retry creates a different queued run without replaying or changing the recovered run", async () => {
      const failed = await run({ status: "failed", error: MNA_INTERRUPTED_MESSAGE });
      const scheduled: string[] = [];
      const next = await queueMnaAgentRun({ configId, dealId, triggerType: "manual_refresh" }, id => { scheduled.push(id); });
      assert.notEqual(next.id, failed.id); assert.equal(next.status, "queued"); assert.deepEqual(scheduled, [next.id]);
      assert.equal((await db.select().from(mnaAgentRuns).where(eq(mnaAgentRuns.id, failed.id)))[0].status, "failed");
    });
  } finally {
    for (const cfg of [configId, foreignConfig]) for (const table of [notifications, mnaAuditEvents, mnaAgentInbox, mnaAgentInsights, mnaAgentRules, mnaAgentRuns, mnaWorkstreams, mnaDeals]) {
      await db.delete(table).where(eq(table.configId, cfg));
    }
    await pool.end();
  }
});
