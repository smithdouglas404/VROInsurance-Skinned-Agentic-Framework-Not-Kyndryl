import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db, pool } from "../server/db";
import { decideMnaAgentInbox, writeRecommendationAction, processAgentRun } from "../server/mnaAgent";
import { prepareMnaOperationalAction } from "../server/mnaOperationalActions";
import { canAutoExecuteMnaAction } from "../shared/mnaAgentPolicy";
import { mnaDeals, mnaWorkstreams, mnaChecklistItems, mnaAgentInbox, mnaAgentRuns, mnaAuditEvents, mnaAgentRules, mnaAgentInsights, mnaValueEntries, notifications } from "../shared/schema";

test("operational actions require human approval and cannot automate finance or closing", () => {
  for (const actionType of ["assign_workstream_owner", "request_checklist_evidence", "approve_value_entry", "close_deal", "change_deal_value"]) {
    assert.equal(canAutoExecuteMnaAction({ mode: "hootl", actionType, currentStatus: "not_started", proposedStatus: "in_progress" }), false);
  }
});

test("M&A owner assignment and evidence requests: scoped, stale-safe, atomic and auditable", { skip: !process.env.DATABASE_URL }, async t => {
  const configId = randomUUID(), foreignConfig = randomUUID(), dealId = randomUUID(), otherDeal = randomUUID(), foreignDeal = randomUUID();
  const workstream = randomUUID(), ownerSource = randomUUID(), otherStream = randomUUID(), foreignStream = randomUUID();
  const checklist = randomUUID(), runId = randomUUID(), insightId = randomUUID(), ruleId = randomUUID(), valueId = randomUUID();
  const triggers: any[] = [], effects = { queueRun: async (input: any) => { triggers.push(input); } };
  const decide = (inboxId: string, decision: "approve" | "reject" = "approve", cfg = configId) =>
    decideMnaAgentInbox({ configId: cfg, inboxId, decision, actorId: "test-human", note: "Reviewed operational action." }, effects);
  const recommendation = (actionType: string, targetId: string, extra: any = {}) => ({
    title: "Review operational follow-up", body: "Review the exact proposed change.", severity: "info", ruleKey: "ops-review",
    actionType, targetId, proposedStatus: "none", proposedOwner: "", requestText: "", evidenceIds: [targetId], ...extra,
  } as any);
  const propose = async (actionType: string, targetId: string, extra: any = {}) => {
    const item = await writeRecommendationAction(configId, dealId, runId, insightId, { id: ruleId, autonomyMode: "hootl" } as any,
      recommendation(actionType, targetId, extra), new Set([targetId]));
    assert.ok(item); return item!;
  };
  const getStream = async () => (await db.select().from(mnaWorkstreams).where(eq(mnaWorkstreams.id, workstream)))[0];
  const getInbox = async (id: string) => (await db.select().from(mnaAgentInbox).where(eq(mnaAgentInbox.id, id)))[0];
  try {
    await db.insert(mnaDeals).values([
      { id: dealId, configId, name: "Operational fixture", acquirer: "Buyer", target: "Seller", dealValue: "5000000", synergyTarget: "500000", stage: "integration", status: "active" },
      { id: otherDeal, configId, name: "Other deal", acquirer: "Buyer", target: "Other" },
      { id: foreignDeal, configId: foreignConfig, name: "Foreign deal", acquirer: "Foreign", target: "Seller" },
    ]);
    await db.insert(mnaWorkstreams).values([
      { id: workstream, configId, dealId, name: "Technology", owner: null },
      { id: ownerSource, configId, dealId, name: "Security", owner: "Integration Lead" },
      { id: otherStream, configId, dealId: otherDeal, name: "Other deal stream", owner: "Other Deal Owner" },
      { id: foreignStream, configId: foreignConfig, dealId: foreignDeal, name: "Foreign stream", owner: "Foreign Owner" },
    ]);
    await db.insert(mnaChecklistItems).values({ id: checklist, configId, dealId, phase: "diligence", templateKey: "test-evidence", section: "Technology", title: "Confirm integration dependencies", owner: "Integration Lead" });
    await db.insert(mnaAgentRuns).values({ id: runId, configId, dealId, triggerType: "test", status: "completed" });
    await db.insert(mnaAgentRules).values({ id: ruleId, configId, ruleKey: "ops-review", version: 1, name: "Human oversight", instructions: "Require review.", autonomyMode: "hootl" });
    await db.insert(mnaAgentInsights).values({ id: insightId, configId, dealId, runId, kind: "recommendation", title: "Operational follow-up", body: "Review scope.", severity: "info" });
    await db.insert(mnaValueEntries).values({ id: valueId, configId, dealId, entryType: "cost_saving", amount: "100", currency: "USD", verificationStatus: "pending", evidenceNote: "Not approved" });
    await t.test("HOOTL rule still creates HITL owner proposal; approval, audit, notification and re-analysis stay linked", async () => {
      const item = await propose("assign_workstream_owner", workstream, { proposedOwner: "Integration Lead" });
      assert.equal(item.executionMode, "hitl"); assert.equal(item.status, "pending"); assert.equal((await getStream()).owner, null);
      const results = await Promise.allSettled([decide(item.id), decide(item.id)]);
      assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
      assert.equal((await getStream()).owner, "Integration Lead");
      const stored = await getInbox(item.id);
      assert.equal(stored.status, "approved"); assert.equal(stored.resolvedBy, "test-human");
      assert.deepEqual(stored.beforeState, { owner: null }); assert.deepEqual(stored.afterState, { owner: "Integration Lead" });
      const audit = await db.select().from(mnaAuditEvents).where(and(eq(mnaAuditEvents.configId, configId), eq(mnaAuditEvents.entityId, workstream)));
      assert.equal(audit.length, 1); assert.equal((audit[0].details as any).inboxId, item.id);
      const notices = await db.select().from(notifications).where(and(eq(notifications.configId, configId), eq(notifications.sourceId, item.id)));
      assert.equal(notices.length, 2); assert.ok(notices.every(n => n.actionUrl?.includes(dealId)));
      assert.equal(triggers.filter(r => r.triggerEntityId === item.id).length, 1);
    });
    await t.test("cross-tenant/deal owners and targets, stale proposals and extra financial fields are rejected", async () => {
      for (const proposedOwner of ["Foreign Owner", "Other Deal Owner", "Invented Owner"]) {
        await assert.rejects(propose("assign_workstream_owner", workstream, { proposedOwner }));
      }
      const payload = await prepareMnaOperationalAction({ configId, dealId, actionType: "assign_workstream_owner", targetId: workstream, proposedOwner: "Integration Lead", requestText: "", evidenceIds: [workstream] }).catch(() => null);
      assert.equal(payload, null); // unchanged owner is a no-op, not an action
      await db.update(mnaWorkstreams).set({ owner: null }).where(eq(mnaWorkstreams.id, workstream));
      const stale = await propose("assign_workstream_owner", workstream, { proposedOwner: "Integration Lead" });
      await assert.rejects(decide(stale.id, "approve", foreignConfig), /not found/);
      await db.update(mnaWorkstreams).set({ owner: "Human-selected owner" }).where(eq(mnaWorkstreams.id, workstream));
      await assert.rejects(decide(stale.id), /ownership changed/);
      assert.equal((await getStream()).owner, "Human-selected owner"); assert.equal((await getInbox(stale.id)).status, "pending");
      for (const targetId of [otherStream, foreignStream]) {
        await db.update(mnaAgentInbox).set({ payload: { ...(stale.payload as any), targetId } }).where(eq(mnaAgentInbox.id, stale.id));
        await assert.rejects(decide(stale.id), /ownership changed/);
      }
      await db.update(mnaAgentInbox).set({ payload: { ...(stale.payload as any), amount: "9000000" } }).where(eq(mnaAgentInbox.id, stale.id));
      await assert.rejects(decide(stale.id), /Unrecognized key/);
      await decide(stale.id, "reject"); assert.equal((await getInbox(stale.id)).status, "rejected");
    });
    await t.test("approved evidence requests become open IMO tasks, not proof or completed diligence; duplicates and nested requests are blocked", async () => {
      const item = await propose("request_checklist_evidence", checklist, { requestText: "Provide the dependency inventory with source references." });
      assert.equal(item.executionMode, "hitl");
      await decide(item.id);
      const history = (await getInbox(item.id)).afterState as any;
      const [created] = await db.select().from(mnaChecklistItems).where(eq(mnaChecklistItems.id, history.createdChecklistItemId));
      assert.equal(history.sourceChecklistItemId, checklist); assert.equal(created.configId, configId); assert.equal(created.dealId, dealId);
      assert.equal(created.status, "not_started"); assert.equal(created.evidenceNote, null); assert.equal(created.evidenceSourceId, null);
      const [original] = await db.select().from(mnaChecklistItems).where(eq(mnaChecklistItems.id, checklist));
      assert.equal(original.status, "not_started"); assert.equal(original.evidenceNote, null);
      const duplicate = await propose("request_checklist_evidence", checklist, { requestText: "Request the same missing supporting records." });
      await assert.rejects(decide(duplicate.id), /already exists/);
      await assert.rejects(propose("request_checklist_evidence", created.id, { requestText: "Request another request recursively." }), /non-request/);
      await db.update(mnaChecklistItems).set({ evidenceNote: "Human supplied evidence." }).where(eq(mnaChecklistItems.id, checklist));
      await assert.rejects(decide(duplicate.id), /evidence or status changed/);
    });
    await t.test("finance, value and closing actions are blocked even in a forged approved-action payload", async () => {
      for (const actionType of ["approve_value_entry", "change_deal_value", "close_deal", "approve_regulatory_status"]) {
        const id = randomUUID();
        await db.insert(mnaAgentInbox).values({ id, configId, dealId, runId, actionType, title: "Unsafe", rationale: "Must not run", payload: { targetId: valueId, proposedStatus: "complete" } });
        await assert.rejects(decide(id), /not an allowed/);
        assert.equal((await getInbox(id)).status, "pending");
      }
      const [ledger] = await db.select().from(mnaValueEntries).where(eq(mnaValueEntries.id, valueId));
      assert.equal(ledger.verificationStatus, "pending"); assert.equal(ledger.approvedBy, null);
      const [deal] = await db.select().from(mnaDeals).where(eq(mnaDeals.id, dealId));
      assert.equal(deal.dealValue, "5000000.00"); assert.equal(deal.synergyTarget, "500000.00"); assert.equal(deal.stage, "integration"); assert.equal(deal.status, "active");
    });
    await t.test("production generation policy permits human-only proposals and invalid individual proposals do not fail the run", async () => {
      const analysisRun = randomUUID(), source = randomUUID();
      await db.insert(mnaChecklistItems).values({ id: source, configId, dealId, phase: "pmi", templateKey: "production-path-source", section: "Technology", title: "Integration inventory" });
      await db.update(mnaAgentRules).set({ status: "active" }).where(eq(mnaAgentRules.id, ruleId));
      await db.insert(mnaAgentRuns).values({ id: analysisRun, configId, dealId, triggerType: "test", status: "queued" });
      let calls = 0;
      await processAgentRun(analysisRun, configId, dealId, async request => {
        calls++;
        assert.match(request.system, /assign_workstream_owner/); assert.match(request.system, /request_checklist_evidence/);
        assert.doesNotMatch(request.system, /recommend only a workstream or milestone status update/);
        assert.match(request.system, /ALWAYS require human approval/);
        assert.match(request.system, /Never recommend approving a financial entry/);
        assert.match(request.prompt, /eligibleOwners/); assert.match(request.prompt, /Integration Lead/);
        return {
          summary: "Operational follow-ups require review.",
          insights: [{ kind: "insight", severity: "info", title: "Evidence needs review", body: "Review the integration inventory.", evidenceIds: [source] }],
          recommendations: [
            recommendation("assign_workstream_owner", workstream, { proposedOwner: "Unknown Owner" }),
            recommendation("assign_workstream_owner", workstream, { proposedOwner: "Integration Lead" }),
            recommendation("request_checklist_evidence", source, { requestText: "Provide the reviewed integration inventory and source records." }),
          ],
        };
      });
      assert.equal(calls, 1);
      const [run] = await db.select().from(mnaAgentRuns).where(eq(mnaAgentRuns.id, analysisRun));
      assert.equal(run.status, "completed"); assert.equal(run.error, null); assert.match(run.summary!, /withheld/);
      const proposed = await db.select().from(mnaAgentInbox).where(eq(mnaAgentInbox.runId, analysisRun));
      assert.equal(proposed.length, 2); assert.ok(proposed.every(row => row.executionMode === "hitl" && row.status === "pending"));
      assert.deepEqual(proposed.map(row => row.actionType).sort(), ["assign_workstream_owner", "request_checklist_evidence"]);
      const retained = await db.select().from(mnaAgentInsights).where(eq(mnaAgentInsights.runId, analysisRun));
      assert.ok(retained.some(row => row.kind === "insight"));
      assert.ok(retained.some(row => row.title === "Action proposal needs revision"));
      assert.equal((await getStream()).owner, "Human-selected owner");
    });
    await t.test("failed audit insert rolls back new evidence task and inbox resolution", async () => {
      const id = randomUUID();
      await db.insert(mnaChecklistItems).values({ id, configId, dealId, phase: "pmi", templateKey: "test-rollback", section: "Legal", title: "Contract evidence" });
      const item = await propose("request_checklist_evidence", id, { requestText: "Provide the reviewed contract register and citations." });
      const name = `mna_ops_${configId.replaceAll("-", "")}`;
      try {
        await db.execute(sql.raw(`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.config_id = '${configId}' AND NEW.action = 'mna_agent_action_approved' THEN RAISE EXCEPTION 'forced operational audit failure'; END IF; RETURN NEW; END; $$; CREATE TRIGGER ${name} BEFORE INSERT ON mna_audit_events FOR EACH ROW EXECUTE FUNCTION ${name}();`));
        await assert.rejects(decide(item.id), /forced operational audit failure/);
        assert.equal((await getInbox(item.id)).status, "pending");
        const tasks = await db.select().from(mnaChecklistItems).where(eq(mnaChecklistItems.templateKey, `agent-evidence-${id}-${item.id}`));
        assert.equal(tasks.length, 0); assert.ok(!triggers.some(r => r.triggerEntityId === item.id));
      } finally { await db.execute(sql.raw(`DROP TRIGGER IF EXISTS ${name} ON mna_audit_events; DROP FUNCTION IF EXISTS ${name}();`)); }
    });
  } finally {
    for (const cfg of [configId, foreignConfig]) for (const table of [notifications, mnaAuditEvents, mnaAgentInbox, mnaAgentInsights, mnaAgentRules, mnaAgentRuns, mnaValueEntries, mnaChecklistItems, mnaWorkstreams, mnaDeals]) {
      await db.delete(table).where(eq(table.configId, cfg));
    }
    await pool.end();
  }
});
