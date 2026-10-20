import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { registerAllianzReportUpdateRoutes } from "../server/allianzReportUpdateRoutes";
import { ALLIANZ_REPORT_CONFIG_ID, buildAllianzReportOkrRows } from "../server/allianzReportOkrs";
import { buildReportUpdatePreview } from "../server/allianzReportUpdateStore";

test("disclosure routes protect tenant writes, require a preview hash and capture explicit review decisions", async t => {
  let previews = 0, submissions = 0, decisions = 0;
  const row = buildAllianzReportOkrRows()[0], source = row.results[0];
  const draft = { sourceKeyResultId: source.id, year: 2026, quarter: 1, kind: "actual", current: 4.2, target: 4,
    baseline: null, baselinePeriod: "", asOfDate: "2026-03-31", sourceUrls: ["https://example.test/q1.pdf"], notes: "Reviewed results disclosure" };
  const preview = buildReportUpdatePreview(draft, source, row.objective, null);
  const app = express(); app.use(express.json());
  const state: any = { id: randomUUID(), configId: ALLIANZ_REPORT_CONFIG_ID, status: "pending", submittedBy: "owner", submittedAt: new Date().toISOString(), preview, decision: null };
  registerAllianzReportUpdateRoutes(app, {
    identity: async req => ({ configId: req.get("x-config-id") || "missing", actor: req.get("x-test-actor") || null,
      canEdit: req.get("x-test-actor") === "owner" }),
    store: {
      list: async () => ({ records: [], sources: [] }),
      preview: async () => { previews++; return preview; },
      submit: async (_id, _draft, hash, actor) => { submissions++; assert.equal(hash, preview.hash); assert.equal(actor, "owner"); return state; },
      decide: async (_id, decision, notes, actor) => { decisions++; return { ...state, status: decision === "approve" ? "approved" : "rejected", decision: { actor, notes, at: new Date().toISOString() } }; },
    },
  });
  const server = createServer(app);
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  t.after(() => new Promise<void>((r, j) => server.close(e => e ? j(e) : r())));
  const base = `http://127.0.0.1:${(server.address() as import("node:net").AddressInfo).port}/api/allianz/report-okr-updates`;
  const post = (path: string, body: unknown, actor = "owner", tenant = ALLIANZ_REPORT_CONFIG_ID) => fetch(base + path, {
    method: "POST", headers: { "Content-Type": "application/json", "x-config-id": tenant, "x-test-actor": actor }, body: JSON.stringify(body),
  });
  assert.equal((await post("/preview", draft, "")).status, 403);
  assert.equal((await post("/preview", draft, "viewer")).status, 403);
  assert.equal((await post("/preview", draft, "owner", "foreign")).status, 403);
  assert.equal(previews, 0);
  assert.equal((await post("/preview", draft)).status, 200);
  assert.equal((await post("", { id: state.id, draft })).status, 400);
  assert.equal((await post("", { id: state.id, draft, expectedHash: preview.hash })).status, 200);
  assert.equal(submissions, 1);
  assert.equal((await post(`/${state.id}/decision`, { decision: "approve", notes: "" })).status, 400);
  const decision = await post(`/${state.id}/decision`, { decision: "approve", notes: "Owner confirms this disclosure" });
  assert.equal(decision.status, 200);
  assert.equal((await decision.json()).decision.actor, "owner");
  assert.equal(decisions, 1);
});
