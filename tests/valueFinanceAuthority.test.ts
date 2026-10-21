import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { registerVroPortfolioRoutes } from "../server/vroPortfolioRoutes";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";
import { createVroPortfolio, applyVroPortfolio } from "../shared/vroPortfolio";

test("Finance authority is separate from general editing and approved cases cannot bypass baseline amendment", async t => {
  let state = createVroPortfolio(), writes = 0;
  const app = express(); app.use(express.json());
  registerVroPortfolioRoutes(app, {
    resolveTenant: async () => ALLIANZ_VRO_CONFIG_ID, companyAllowed: async () => true,
    actorId: req => req.get("x-actor") || null,
    capabilities: async req => ({ configId: ALLIANZ_VRO_CONFIG_ID,
      role: req.get("x-actor") === "admin" ? "admin" : req.get("x-actor") === "editor" ? "editor" : "viewer",
      canEdit: ["admin", "editor"].includes(req.get("x-actor") || ""),
      canApproveInvestment: ["admin", "finance"].includes(req.get("x-actor") || "") }),
    writeGuard: (_req, _res, next) => next(), projects: async () => [],
    store: { load: async () => structuredClone(state),
      command: async (_id, envelope, actor) => { const next = applyVroPortfolio(state, envelope, actor); state = next; writes++; return structuredClone(next); },
      recordRun: async () => { throw new Error("No skill or provider call belongs in this authority test."); } },
  });
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const base = `http://127.0.0.1:${(server.address() as any).port}/api/vro-portfolio`;
  const post = (actor: string, command: any) => fetch(base + "/commands", { method: "POST",
    headers: { "content-type": "application/json", "x-actor": actor }, body: JSON.stringify({ id: randomUUID(), expectedVersion: state.version, command }) });
  const finance = { type: "review", benefitId: "policy-amendment", kind: "finance", decision: "return", amount: 12345, notes: "Provide the conversion records for review." };
  assert.equal((await post("editor", finance)).status, 403); assert.equal(writes, 0);
  assert.equal((await post("viewer", finance)).status, 403);
  const response = await post("finance", finance);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.canPersist, false); assert.equal(data.canReviewFinance, true);
  assert.equal(data.state.reviews[0].actor, "finance"); assert.equal(data.state.reviews[0].amount, 0);
  const save = { type: "save_benefit", benefit: { ...state.benefits[0], version: undefined, adopted: undefined } };
  assert.equal((await post("finance", save)).status, 403);
  state.benefits[0].id = "business-case:protected-case";
  assert.equal((await post("admin", { ...save, benefit: { ...save.benefit, id: state.benefits[0].id } })).status, 403);
  assert.equal((await post("admin", { ...finance, benefitId: state.benefits[0].id, kind: "baseline" })).status, 403);
  assert.equal(writes, 1, "Rejected attempts must not write or fabricate approval.");
});
