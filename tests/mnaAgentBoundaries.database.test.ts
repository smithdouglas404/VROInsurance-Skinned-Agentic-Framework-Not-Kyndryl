import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { and, eq, sql } from "drizzle-orm";
import { db, pool } from "../server/db";
import { mnaRouter } from "../server/mnaRoutes";
import { writeRecommendationAction, decideMnaAgentInbox, queueMnaAgentRun, processAgentRun, listMnaAgentWorkspace, listMnaAgentInbox } from "../server/mnaAgent";
import { whiteLabelConfigs, mnaDeals, mnaWorkstreams, mnaMilestones, mnaAgentRules, mnaAgentRuns, mnaAgentInsights, mnaAgentInbox, mnaAuditEvents, notifications } from "../shared/schema";

test("database-backed rule history, HITL decisions, HOOTL undo and tenant boundaries", { skip: !process.env.DATABASE_URL }, async t => {
  const configId = randomUUID(), foreignConfig = randomUUID();
  const dealId = randomUUID(), secondDeal = randomUUID(), foreignDeal = randomUUID();
  const stream = randomUUID(), secondStream = randomUUID(), foreignStream = randomUUID(), milestone = randomUUID();
  const runId = randomUUID(), insightId = randomUUID();
  const scheduled: string[] = [];
  const effects = { queueRun: (input: any) => queueMnaAgentRun(input, id => { scheduled.push(id); }) };
  const decide = (id: string, decision: "approve" | "reject" | "undo" | "acknowledge", cfg = configId) =>
    decideMnaAgentInbox({ configId: cfg, inboxId: id, decision, actorId: "fixture-reviewer", note: "Reviewed exact proposed activity." }, effects);
  const inbox = async (id: string) => (await db.select().from(mnaAgentInbox).where(eq(mnaAgentInbox.id, id)))[0];
  const target = async () => (await db.select().from(mnaWorkstreams).where(eq(mnaWorkstreams.id, stream)))[0];
  const reset = () => db.update(mnaWorkstreams).set({ status: "not_started", progress: 17, updatedAt: new Date() }).where(eq(mnaWorkstreams.id, stream));
  const propose = (actionType: string, targetId: string, proposedStatus: string, rule?: any, cfg = configId, deal = dealId) =>
    writeRecommendationAction(cfg, deal, runId, insightId, rule, {
      title: "Operational status review", body: "Review the proposed integration status.", severity: "info", ruleKey: rule?.ruleKey ?? "",
      actionType, targetId, proposedStatus, proposedOwner: "", requestText: "", evidenceIds: [targetId],
    } as any, new Set([targetId]));
  const app = express(); app.use(express.json()); app.use(mnaRouter);
  const server = app.listen(0, "127.0.0.1"); await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const request = async (path: string, method = "GET", body?: any, cfg = configId) => {
    const response = await fetch(base + path, { method, headers: { "content-type": "application/json", "x-config-id": cfg },
      body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, body: await response.json().catch(() => ({})) };
  };
  let autoRule: any;
  try {
    await db.insert(whiteLabelConfigs).values([
      { id: configId, companyName: "Boundary fixture", industry: "Testing", status: "draft" },
      { id: foreignConfig, companyName: "Foreign boundary fixture", industry: "Testing", status: "draft" },
    ]);
    // Policy activation happens before fixture deals exist: it cannot enqueue
    // paid AI work. Later follow-up runs use an injected no-provider scheduler.
    await t.test("HTTP rule versions preserve content, activate atomically and remain tenant-scoped", async () => {
      const data = { ruleKey: "boundary-review", name: "Boundary review", instructions: "Review integration blockers with supporting evidence.", changeNote: "Initial policy." };
      const v1 = await request("/api/mna/agent/rules", "POST", data);
      const v2 = await request("/api/mna/agent/rules", "POST", { ...data, instructions: "Flag reversible integration blockers for human oversight.", autonomyMode: "hootl", activate: false, changeNote: "Reviewed revision." });
      const v3 = await request("/api/mna/agent/rules", "POST", { ...data, instructions: "Retain evidence-first human review for integration." });
      assert.deepEqual([v1.status, v2.status, v3.status], [201, 201, 201]);
      assert.deepEqual([v1.body.version, v2.body.version, v3.body.version], [1, 2, 3]);
      const parallel = await Promise.all([request("/api/mna/agent/rules", "POST", { ...data, activate: false }), request("/api/mna/agent/rules", "POST", { ...data, activate: false })]);
      assert.ok(parallel.every(r => r.status === 201)); assert.deepEqual(parallel.map(r => r.body.version).sort(), [4, 5]);
      await Promise.all(parallel.map(row => request(`/api/mna/agent/rules/${row.body.id}/activate`, "POST")));
      let history = (await request("/api/mna/agent/rules")).body;
      assert.equal(history.filter((r: any) => r.status === "active").length, 1);
      const activated = await request(`/api/mna/agent/rules/${v2.body.id}/activate`, "POST");
      assert.equal(activated.status, 200); autoRule = activated.body;
      history = (await request("/api/mna/agent/rules")).body;
      assert.equal(history.length, 5); assert.equal(history.find((r: any) => r.id === v1.body.id).instructions, data.instructions);
      assert.equal(history.find((r: any) => r.id === v2.body.id).changeNote, "Reviewed revision.");
      assert.deepEqual(history.filter((r: any) => r.status === "active").map((r: any) => r.id), [v2.body.id]);
      const foreign = await request("/api/mna/agent/rules", "POST", data, foreignConfig);
      assert.equal(foreign.body.version, 1);
      assert.equal((await request(`/api/mna/agent/rules/${foreign.body.id}/activate`, "POST")).status, 404);
      assert.equal((await request("/api/mna/agent/rules", "GET", undefined, foreignConfig)).body.length, 1);
      assert.ok(history.every((r: any) => r.configId === configId));
    });
    await db.insert(mnaDeals).values([
      { id: dealId, configId, name: "Primary deal fixture", acquirer: "Buyer", target: "Seller" },
      { id: secondDeal, configId, name: "SECOND_DEAL_SENTINEL", acquirer: "Buyer", target: "Other" },
      { id: foreignDeal, configId: foreignConfig, name: "FOREIGN_DEAL_SENTINEL", acquirer: "Foreign", target: "Seller" },
    ]);
    await db.insert(mnaWorkstreams).values([
      { id: stream, configId, dealId, name: "Integration", progress: 17 },
      { id: secondStream, configId, dealId: secondDeal, name: "SECOND_STREAM_SENTINEL", progress: 33 },
      { id: foreignStream, configId: foreignConfig, dealId: foreignDeal, name: "FOREIGN_STREAM_SENTINEL", progress: 44 },
    ]);
    await db.insert(mnaMilestones).values({ id: milestone, configId, dealId, workstreamId: stream, name: "Integration readiness" });
    await db.insert(mnaAgentRuns).values({
      id: runId, configId, dealId, triggerType: "test", status: "completed",
      ruleSnapshot: [{ id: autoRule.id, ruleKey: autoRule.ruleKey, version: autoRule.version, name: autoRule.name, autonomyMode: autoRule.autonomyMode }],
    });
    await db.insert(mnaAgentInsights).values({ id: insightId, configId, dealId, runId, kind: "recommendation", severity: "info", title: "Status proposal", body: "Review integration work." });
    await t.test("HITL approval changes exactly its target and links audit, notifications and queued re-analysis once", async () => {
      const item = (await propose("update_workstream_status", stream, "complete", { ...autoRule, autonomyMode: "hitl" }))!;
      const inboxProvenance = (await listMnaAgentInbox(configId)).find((row) => row.id === item.id)!.ruleProvenance;
      assert.equal(inboxProvenance.status, "available");
      assert.equal(inboxProvenance.source.id, autoRule.id);
      assert.equal(inboxProvenance.source.version, autoRule.version);
      assert.equal((await target()).status, "not_started");
      const results = await Promise.allSettled([decide(item.id, "approve"), decide(item.id, "approve")]);
      assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
      assert.equal((await target()).status, "complete"); assert.equal((await target()).progress, 100);
      assert.equal((await inbox(item.id)).resolvedBy, "fixture-reviewer");
      for (const id of [secondStream, foreignStream]) assert.equal((await db.select().from(mnaWorkstreams).where(eq(mnaWorkstreams.id, id)))[0].status, "not_started");
      const audit = await db.select().from(mnaAuditEvents).where(and(eq(mnaAuditEvents.configId, configId), eq(mnaAuditEvents.entityId, stream)));
      assert.equal(audit.length, 1); assert.equal((audit[0].details as any).inboxId, item.id);
      const notices = await db.select().from(notifications).where(eq(notifications.sourceId, item.id));
      assert.equal(notices.length, 2); assert.ok(notices.every(n => n.configId === configId && n.actionUrl?.includes(dealId)));
      const followups = await db.select().from(mnaAgentRuns).where(eq(mnaAgentRuns.triggerEntityId, item.id));
      assert.equal(followups.length, 1); assert.equal(followups[0].status, "queued"); assert.equal(followups[0].dealId, dealId);
      await processAgentRun(followups[0].id, configId, dealId, async input => {
        assert.doesNotMatch(input.prompt, /SECOND_DEAL_SENTINEL|FOREIGN_DEAL_SENTINEL|SECOND_STREAM_SENTINEL|FOREIGN_STREAM_SENTINEL/);
        return {
          summary: "Integration status needs review.",
          insights: [{ kind: "insight", severity: "info", title: "Scoped status finding", body: "Review the current integration status.", evidenceIds: [stream] }],
          recommendations: [{
            title: "Review integration evidence", body: "Retain the policy-based human review.", severity: "info",
            ruleKey: autoRule.ruleKey, actionType: "none", targetId: "", proposedStatus: "none",
            proposedOwner: "", requestText: "", evidenceIds: [stream],
          }],
        };
      });
      const workspace = (await listMnaAgentWorkspace(configId, dealId))!;
      assert.ok(workspace.insights.some(i => i.title === "Scoped status finding"));
      const recommendation = workspace.insights.find(i => i.title === "Review integration evidence")!;
      assert.equal(recommendation.ruleId, autoRule.id);
      assert.equal(recommendation.ruleProvenance.status, "available");
      assert.equal(recommendation.ruleProvenance.source.id, autoRule.id);
      assert.equal(recommendation.ruleProvenance.source.version, autoRule.version);
      assert.equal(recommendation.ruleProvenance.activeState, "current");

      await db.update(mnaAgentRules).set({ status: "superseded" }).where(and(
        eq(mnaAgentRules.configId, configId), eq(mnaAgentRules.ruleKey, autoRule.ruleKey), eq(mnaAgentRules.status, "active"),
      ));
      const revisions = await db.select({ version: mnaAgentRules.version }).from(mnaAgentRules).where(and(
        eq(mnaAgentRules.configId, configId), eq(mnaAgentRules.ruleKey, autoRule.ruleKey),
      ));
      const nextVersion = Math.max(...revisions.map((row) => row.version)) + 1;
      await db.insert(mnaAgentRules).values({
        id: randomUUID(), configId, ruleKey: autoRule.ruleKey, version: nextVersion,
        name: "Boundary review next revision", instructions: "Retain exact source policy attribution for review.",
        autonomyMode: "hitl", status: "active", changeNote: "New active version.", activatedAt: new Date(),
      });
      const afterRevision = (await listMnaAgentWorkspace(configId, dealId))!.insights.find(i => i.title === "Review integration evidence")!;
      assert.equal(afterRevision.ruleProvenance.source.version, autoRule.version, "The historical source remains unchanged.");
      assert.equal(afterRevision.ruleProvenance.active.version, nextVersion);
      assert.equal(afterRevision.ruleProvenance.activeState, "different");
      const savedInboxItem = await inbox(item.id);
      const inboxAfterRevision = (await listMnaAgentInbox(configId)).find((row) => row.id === savedInboxItem.id)!;
      assert.equal(inboxAfterRevision.ruleProvenance.source.version, autoRule.version);
      assert.equal(inboxAfterRevision.ruleProvenance.activeState, "different");
      assert.equal((await listMnaAgentWorkspace(configId, secondDeal))!.insights.length, 0);
      assert.equal(await listMnaAgentWorkspace(configId, foreignDeal), null);
    });
    await t.test("foreign targets, inbox decisions and workspace reads cannot cross tenant or deal boundaries", async () => {
      assert.equal(await propose("update_workstream_status", secondStream, "blocked"), undefined);
      assert.equal(await propose("update_workstream_status", foreignStream, "blocked"), undefined);
      const foreignItem = (await propose("update_workstream_status", foreignStream, "blocked", undefined, foreignConfig, foreignDeal))!;
      await assert.rejects(decide(foreignItem.id, "approve"), /not found/);
      assert.ok((await listMnaAgentInbox(configId)).every(i => i.configId === configId && i.id !== foreignItem.id));
      assert.equal((await request(`/api/mna/deals/${foreignDeal}/agent`)).status, 404);
      await reset();
      const item = (await propose("update_workstream_status", stream, "in_progress"))!;
      await db.update(mnaAgentInbox).set({ payload: { targetId: secondStream, proposedStatus: "complete" } }).where(eq(mnaAgentInbox.id, item.id));
      await assert.rejects(decide(item.id, "approve"), /no longer exists/);
      assert.equal((await inbox(item.id)).status, "pending");
      assert.equal((await db.select().from(mnaWorkstreams).where(eq(mnaWorkstreams.id, secondStream)))[0].progress, 33);
    });
    await t.test("HITL rejection is inert and failed audit rolls back status and approval together", async () => {
      await reset();
      const item = (await propose("update_workstream_status", stream, "in_progress"))!;
      const name = `mna_boundary_${configId.replaceAll("-", "")}`;
      try {
        await db.execute(sql.raw(`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.config_id = '${configId}' AND NEW.action = 'mna_agent_action_approved' THEN RAISE EXCEPTION 'forced HITL audit failure'; END IF; RETURN NEW; END; $$; CREATE TRIGGER ${name} BEFORE INSERT ON mna_audit_events FOR EACH ROW EXECUTE FUNCTION ${name}();`));
        await assert.rejects(decide(item.id, "approve"), /forced HITL audit failure/);
        assert.equal((await target()).status, "not_started"); assert.equal((await inbox(item.id)).status, "pending");
        assert.equal((await db.select().from(mnaAgentRuns).where(eq(mnaAgentRuns.triggerEntityId, item.id))).length, 0);
      } finally { await db.execute(sql.raw(`DROP TRIGGER IF EXISTS ${name} ON mna_audit_events; DROP FUNCTION IF EXISTS ${name}();`)); }
      await decide(item.id, "reject"); assert.equal((await target()).status, "not_started"); assert.equal((await inbox(item.id)).status, "rejected");
    });
    await t.test("HOOTL workstream undo restores its unchanged snapshot but refuses later progress and ABA edits", async () => {
      await reset();
      const item = (await propose("update_workstream_status", stream, "blocked", autoRule))!;
      assert.equal((await inbox(item.id)).status, "auto_applied_pending_review");
      await decide(item.id, "undo"); assert.equal((await target()).status, "not_started"); assert.equal((await target()).progress, 17);
      assert.equal((await inbox(item.id)).status, "reverted"); await assert.rejects(decide(item.id, "undo"), /no longer awaiting/);
      const stale = (await propose("update_workstream_status", stream, "blocked", autoRule))!;
      await db.update(mnaWorkstreams).set({ progress: 18 }).where(eq(mnaWorkstreams.id, stream));
      await assert.rejects(decide(stale.id, "undo"), /changed after/);
      assert.equal((await target()).progress, 18);
      // Status/progress return to the agent values, but a human has edited the
      // record since the action. Undo must not override that re-affirmation.
      const after = (await inbox(stale.id)).afterState as any;
      await db.update(mnaWorkstreams).set({ progress: 17, updatedAt: new Date(new Date(after.updatedAt).getTime() + 1000) }).where(eq(mnaWorkstreams.id, stream));
      await assert.rejects(decide(stale.id, "undo"), /changed after/);
      assert.equal((await target()).status, "blocked"); assert.equal((await inbox(stale.id)).status, "auto_applied_pending_review");
      await decide(stale.id, "acknowledge"); assert.equal((await inbox(stale.id)).status, "acknowledged");
    });
    await t.test("milestone undo preserves completion evidence and rejects missing historical version evidence", async () => {
      const item = (await propose("update_milestone_status", milestone, "blocked", autoRule))!;
      await decide(item.id, "undo");
      let row = (await db.select().from(mnaMilestones).where(eq(mnaMilestones.id, milestone)))[0];
      assert.equal(row.status, "not_started"); assert.equal(row.completedAt, null);
      const stale = (await propose("update_milestone_status", milestone, "blocked", autoRule))!;
      const completed = new Date();
      await db.update(mnaMilestones).set({ completedAt: completed }).where(eq(mnaMilestones.id, milestone));
      await assert.rejects(decide(stale.id, "undo"), /changed after/);
      row = (await db.select().from(mnaMilestones).where(eq(mnaMilestones.id, milestone)))[0];
      assert.equal(row.completedAt!.getTime(), completed.getTime());
      const history = (await inbox(stale.id)).afterState as any; delete history.updatedAt;
      await db.update(mnaAgentInbox).set({ afterState: history }).where(eq(mnaAgentInbox.id, stale.id));
      await assert.rejects(decide(stale.id, "undo"), /no reliable change timestamp/);
    });
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    for (const cfg of [configId, foreignConfig]) {
      for (const table of [notifications, mnaAuditEvents, mnaAgentInbox, mnaAgentInsights, mnaAgentRuns, mnaAgentRules, mnaMilestones, mnaWorkstreams, mnaDeals]) await db.delete(table).where(eq(table.configId, cfg));
      await db.delete(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, cfg));
    }
    await pool.end();
  }
});
