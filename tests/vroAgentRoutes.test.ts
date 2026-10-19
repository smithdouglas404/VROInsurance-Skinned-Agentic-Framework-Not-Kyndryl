import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { createAccessPolicy } from "../server/accessPolicy";
import { registerVroAgentRoutes } from "../server/vroAgentRoutes";
import {
  ALLIANZ_VRO_CONFIG_ID as tenant, applyVroCommand, createVroWorkspace,
  defaultVroRequestFields, type VroWorkspace,
} from "../shared/vroAgent";

test("VRO API enforces identity, membership and company isolation, with durable command semantics", async t => {
  let state: VroWorkspace = createVroWorkspace();
  let mutations = 0;
  let reads = 0;
  const resolveTenant = async (req: express.Request) => {
    const header = req.get("x-config-id");
    if (!header) throw new Error("A valid x-config-id tenant header is required");
    return header;
  };
  const policy = createAccessPolicy({
    resolveTenant,
    platformRole: async () => null,
    tenantRole: async (id, configId) => configId === tenant && id === "editor" ? "editor"
      : configId === tenant && id === "viewer" ? "viewer" : null,
  });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const id = req.get("x-test-user");
    if (id) {
      (req as any).user = { claims: { sub: id }, expires_at: Date.now() / 1000 + 3600 };
      (req as any).isAuthenticated = () => true;
    }
    next();
  });
  registerVroAgentRoutes(app, {
    resolveTenant, companyAllowed: async id => id === tenant,
    capabilities: req => policy.capabilities(req),
    writeGuard: policy.requireRoles("admin", "editor"),
    store: {
      load: async () => { reads++; return structuredClone(state); },
      mutate: async (_id, command, actor) => {
        mutations++;
        state = applyVroCommand(state, command, actor);
        return structuredClone(state);
      },
    },
  });
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const address = server.address() as import("node:net").AddressInfo;
  const base = `http://127.0.0.1:${address.port}/api/vro-agent`;
  const headers = (user?: string, company = tenant) => ({
    "Content-Type": "application/json", "x-config-id": company,
    ...(user ? { "x-test-user": user } : {}),
  });
  const command = {
    type: "create_run", id: "api-create-request-01", area: "retail", risk: "high",
    fields: { ...defaultVroRequestFields("retail", "high"), policy: "TEAM-POLICY-572" },
  };
  await t.test("missing and foreign tenant requests cannot load Allianz data", async () => {
    assert.equal((await fetch(base)).status, 400);
    assert.equal((await fetch(base, { headers: headers(undefined, "nextera") })).status, 403);
    assert.equal(reads, 0);
  });
  await t.test("public read enables device exploration without reading team state", async () => {
    const response = await fetch(base, { headers: headers() });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.canPersist, false);
    assert.equal(body.workspace.runs.length, 8);
    assert.equal(reads, 0);
  });
  await t.test("anonymous, viewer and nonmember writes are rejected", async () => {
    for (const [user, expected] of [[undefined, 401], ["viewer", 403], ["outsider", 403]] as const) {
      const response = await fetch(`${base}/commands`, { method: "POST", headers: headers(user), body: JSON.stringify(command) });
      assert.equal(response.status, expected);
    }
    assert.equal(mutations, 0);
  });
  await t.test("editor run survives a second GET with the authenticated actor", async () => {
    const response = await fetch(`${base}/commands`, { method: "POST", headers: headers("editor"), body: JSON.stringify(command) });
    assert.equal(response.status, 200);
    const created = (await response.json()).workspace.runs.find((r: any) => r.id === command.id);
    assert.equal(created.status, "awaiting_review");
    assert.equal(created.events[0].actor, "editor");
    const reloaded = await (await fetch(base, { headers: headers("editor") })).json();
    assert.equal(reloaded.canPersist, true);
    assert.equal(reloaded.workspace.runs.find((r: any) => r.id === command.id).fields.policy, "TEAM-POLICY-572");
  });
  await t.test("public reads never reveal saved policy fields or decision history", async () => {
    const body = await (await fetch(base, { headers: headers() })).text();
    assert.ok(!body.includes("TEAM-POLICY-572"));
    const viewer = await (await fetch(base, { headers: headers("viewer") })).json();
    assert.equal(viewer.canPersist, false);
    assert.equal(viewer.workspace.runs.length, 9);
  });
  await t.test("duplicate actions do not duplicate runs and stale updates return conflict", async () => {
    const response = await fetch(`${base}/commands`, { method: "POST", headers: headers("editor"), body: JSON.stringify(command) });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).workspace.runs.length, 9);
    const decide = { type: "decide", runId: command.id, decisionId: "api-approve-id-1", expectedVersion: 1, action: "approve", notes: "", surchargePct: 10 };
    const approve = await fetch(`${base}/commands`, { method: "POST", headers: headers("editor"), body: JSON.stringify(decide) });
    assert.equal(approve.status, 200);
    const stale = await fetch(`${base}/commands`, { method: "POST", headers: headers("editor"), body: JSON.stringify({ ...decide, decisionId: "api-approve-id-2" }) });
    assert.equal(stale.status, 409);
    assert.equal(state.runs.find(r => r.id === command.id)!.events.length, 2);
  });
  await t.test("invalid commands fail validation without touching storage", async () => {
    const before = mutations;
    const response = await fetch(`${base}/commands`, { method: "POST", headers: headers("editor"), body: JSON.stringify({ type: "save_scenario", area: "retail" }) });
    assert.equal(response.status, 400);
    assert.equal(mutations, before);
  });
});
