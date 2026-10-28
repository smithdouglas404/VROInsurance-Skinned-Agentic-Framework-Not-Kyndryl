import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";
import { developmentVroPersona, developmentVroRuntime, listDevelopmentVroPersonas } from "../server/developmentVroIdentity";
import { authenticatedUserId, createAccessPolicy } from "../server/accessPolicy";

const runtime = { nodeEnv: "development", deployment: undefined };
const request = (path = "/api/business-case-lifecycle", tenant = ALLIANZ_VRO_CONFIG_ID, persona?: string) => ({
  originalUrl: path, path,
  headers: { "x-config-id": tenant, ...(persona ? { "x-vro-demo-persona": persona } : {}) },
});

test("Asana intake persona access is limited to the exact approved read routes in development", () => {
  for (const path of ["/api/vro/asana/intake", "/api/vro/asana/intake/1234567890", "/api/vro/asana/intake/1234567890/evidence",
    "/api/vro/asana/sync", "/api/vro/asana/sync/settings", "/api/vro/asana/sync/refresh",
    "/api/vro/asana/sync/reviews/12345678-1234-1234-1234-123456789012/reject",
    "/api/vro/asana/sync/reviews/12345678-1234-1234-1234-123456789012/evidence"]) {
    assert.equal(developmentVroPersona(request(path) as any, ALLIANZ_VRO_CONFIG_ID, runtime)?.id, "admin");
    assert.equal(developmentVroPersona(request(path) as any, ALLIANZ_VRO_CONFIG_ID,
      { nodeEnv: "production", deployment: undefined }), null);
    assert.equal(developmentVroPersona(request(path, "other-company") as any, "other-company", runtime), null);
  }
  for (const path of ["/api/vro/asana/admin", "/api/vro/asana/intake/delete-all",
    "/api/vro/asana/intake/1234567890/approve", "/api/vro/asana/intake/1234567890/../admin",
    "/api/vro/asana/sync/settings/anything", "/api/vro/asana/sync/reviews/12345678-1234-1234-1234-123456789012/approve"]) {
    assert.equal(developmentVroPersona(request(path) as any, ALLIANZ_VRO_CONFIG_ID, runtime), null);
  }
});
test("Monday integration preview access is limited to exact tenant-scoped connector routes", () => {
  const reviewId = "12345678-1234-1234-1234-123456789012";
  const allowedPaths = [
    "/api/vro/import-center",
    "/api/vro/import-center/ontology",
    "/api/vro/import-center/safe-relational/preview",
    "/api/vro/import-center/safe-relational/apply",
    "/api/vro/import-center/uploads/inspect",
    "/api/vro/import-center/uploads",
    "/api/vro/import-center/mappings",
    "/api/vro/import-center/batches/import-batch-123",
    "/api/vro/import-center/batches/import-batch-123/preview",
    "/api/vro/import-center/batches/import-batch-123/apply",
    "/api/vro/import-center/mappings/mapping-123/approve",
    "/api/vro/monday-integration/setup",
    "/api/vro/monday-integration/verify-connection",
    "/api/vro/monday-integration/opportunity-reviews",
    "/api/vro/monday-integration/decision-syncs",
    "/api/vro/monday-integration/graph-reset-preview",
    "/api/vro/monday-integration/graph-reset",
    "/api/vro/monday-integration/workforms/setup",
    "/api/vro/monday-integration/preview",
    "/api/vro/monday-integration/webhooks/register",
    "/api/vro/monday-integration/boards/board-123/columns",
    `/api/vro/monday-integration/webhooks/${reviewId}`,
    `/api/vro/monday-integration/opportunity-reviews/${reviewId}/approve`,
    `/api/vro/monday-integration/opportunity-reviews/${reviewId}/reject`,
  ];
  for (const path of allowedPaths) {
    assert.equal(developmentVroPersona(request(path) as any, ALLIANZ_VRO_CONFIG_ID, runtime)?.id, "admin", path);
    assert.equal(developmentVroPersona(request(path, "other-company") as any, "other-company", runtime), null, path);
    assert.equal(developmentVroPersona(request(path) as any, ALLIANZ_VRO_CONFIG_ID,
      { nodeEnv: "production", deployment: undefined }), null, path);
  }
  assert.equal(developmentVroPersona(request(allowedPaths[1], ALLIANZ_VRO_CONFIG_ID, "cio") as any,
    ALLIANZ_VRO_CONFIG_ID, runtime)?.id, "cio");
  for (const path of [
    "/api/admin/monday-vro/setup",
    "/api/admin/import-center",
    "/api/vro/monday-integration/webhooks/register/anything",
    "/api/vro/monday-integration/boards/../columns",
    "/api/vro/import-center/batches/import-batch-123/delete",
    "/api/vro/import-center/uploads/inspect/anything",
  ]) {
    assert.equal(developmentVroPersona(request(path) as any, ALLIANZ_VRO_CONFIG_ID, runtime), null, path);
  }
});
test("Allianz development workflow defaults to Admin without login or session cookies", () => {
  const req = request();
  const actor = developmentVroPersona(req as any, ALLIANZ_VRO_CONFIG_ID, runtime);
  assert.equal(actor?.id, "admin");
  assert.equal(actor?.actorId, `demo:${ALLIANZ_VRO_CONFIG_ID}:admin`);
  for (const path of [
    "/api/kpis",
    "/api/projects/demo-project/status",
    "/api/value-streams/dashboard",
    "/api/portfolio/dora",
  ]) {
    assert.equal(developmentVroPersona(request(path) as any, ALLIANZ_VRO_CONFIG_ID, runtime)?.id, "admin", path);
  }
  for (const persona of listDevelopmentVroPersonas()) {
    assert.equal(developmentVroPersona(request("/api/value-operations", ALLIANZ_VRO_CONFIG_ID, persona.id) as any, ALLIANZ_VRO_CONFIG_ID, runtime)?.id, persona.id);
  }
});
test("development persona headers never authorize production, deployment, other tenants or platform administration", () => {
  const req = request();
  assert.equal(developmentVroPersona(req as any, ALLIANZ_VRO_CONFIG_ID, { nodeEnv: "production", deployment: undefined }), null);
  assert.equal(developmentVroPersona(req as any, ALLIANZ_VRO_CONFIG_ID, { nodeEnv: "development", deployment: "1" }), null);
  assert.equal(developmentVroPersona(request("/api/value-operations", "other-tenant") as any, "other-tenant", runtime), null);
  assert.equal(developmentVroPersona(req as any, "other-tenant", runtime), null);
  for (const path of ["/api/admin/users", "/api/config", "/api/white-label/apply", "/api/layouts/personal", "/api/auth/user",
    "/api/projects/another-project", "/api/kpis/another-metric", "/api/business-cases/legacy-case", "/mcp",
    "/api/business-case-lifecycle/../admin/users", "/api/business-case-lifecycle/%2e%2e/admin/users"]) {
    assert.equal(developmentVroPersona(request(path) as any, ALLIANZ_VRO_CONFIG_ID, runtime), null, path);
  }
  assert.equal(developmentVroPersona(request("/api/value-operations", ALLIANZ_VRO_CONFIG_ID, "unlisted") as any, ALLIANZ_VRO_CONFIG_ID, runtime), null);
});
test("real authorization middleware accepts preview writes without cookies and denies platform/cross-tenant writes",
  { skip: process.env.NODE_ENV !== "development" || process.env.REPLIT_DEPLOYMENT === "1" }, async t => {
    const app = express();
    app.use(express.json());
    const policy = createAccessPolicy({
      resolveTenant: async req => {
        const id = req.header("x-config-id");
        if (!id) throw new Error("explicit tenant required");
        return id;
      },
      tenantRole: async () => null,
      platformRole: async () => null,
    });
    app.use("/api", policy.writeBoundary);
    app.get("/api/auth/capabilities", async (req, res) => res.json(await policy.capabilities(req)));
    app.get("/api/kpis", async (req, res) => res.json({ canEdit: (await policy.capabilities(req)).canEdit }));
    app.post("/api/business-case-lifecycle", policy.requireRoles("admin", "editor"), (req, res) => res.json({ actorId: authenticatedUserId(req) }));
    app.patch("/api/projects/:id/status", policy.requireRoles("admin", "editor"), (req, res) =>
      res.json({ actorId: authenticatedUserId(req) }));
    app.post("/api/business-case-lifecycle/:id/decision", policy.requireRoles("admin", "editor"), (_req, res) => res.json({ acceptedByTransport: true }));
    app.post("/api/value-operations/commands", policy.requireRoles("admin", "editor"), (_req, res) => res.json({ acceptedByTransport: true }));
    app.post("/api/vro/demo-personas/active", policy.requireRoles("admin", "editor"), (_req, res) => res.json({ acceptedByTransport: true }));
    app.post("/api/vro-portfolio/commands", policy.requireRoles("admin", "editor"), (_req, res) => res.json({ acceptedByTransport: true }));
    app.post("/api/admin/users", (_req, res) => res.json({ unsafe: true }));
    const server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const headers = { "x-config-id": ALLIANZ_VRO_CONFIG_ID };
    const caps = await fetch(`${base}/api/auth/capabilities`, { headers }).then(r => r.json()) as any;
    assert.equal(caps.canEdit, true);
    assert.equal(caps.canAdmin, true);
    assert.equal(caps.canManagePlatform, false);
    assert.equal((await fetch(`${base}/api/kpis`, { headers }).then(r => r.json()) as any).canEdit, true);
    const statusPath = `/api/projects/demo-project/status`;
    const adminStatus = await fetch(`${base}${statusPath}`, { method: "PATCH", headers });
    assert.equal(adminStatus.status, 200);
    assert.equal((await adminStatus.json() as any).actorId, `demo:${ALLIANZ_VRO_CONFIG_ID}:admin`);
    const editorStatus = await fetch(`${base}${statusPath}`, {
      method: "PATCH", headers: { ...headers, "x-vro-demo-persona": "cio" },
    });
    assert.equal(editorStatus.status, 200);
    const cfoStatus = await fetch(`${base}${statusPath}`, {
      method: "PATCH", headers: { ...headers, "x-vro-demo-persona": "cfo" },
    });
    assert.equal(cfoStatus.status, 403);
    const admin = await fetch(`${base}/api/business-case-lifecycle`, { method: "POST", headers });
    assert.equal(admin.status, 200);
    assert.equal((await admin.json() as any).actorId, `demo:${ALLIANZ_VRO_CONFIG_ID}:admin`);
    const cfo = await fetch(`${base}/api/business-case-lifecycle`, {
      method: "POST", headers: { ...headers, "x-vro-demo-persona": "cfo" },
    });
    assert.equal(cfo.status, 403, "Finance review does not grant opportunity creation.");
    const cfoHeaders = { ...headers, "x-vro-demo-persona": "cfo", "content-type": "application/json" };
    const cfoCaps = await fetch(`${base}/api/auth/capabilities`, { headers: cfoHeaders }).then(r => r.json()) as any;
    assert.equal(cfoCaps.role, "viewer");
    assert.equal(cfoCaps.canEdit, false);
    assert.equal(cfoCaps.canApproveInvestment, true);
    assert.equal(cfoCaps.permissions.includes("edit_projects"), false);
    assert.equal(cfoCaps.permissions.includes("delete_projects"), false);
    const post = (path: string, body: unknown) => fetch(base + path, { method: "POST", headers: cfoHeaders, body: JSON.stringify(body) });
    assert.equal((await post("/api/business-case-lifecycle/case/decision", { gate: "investment" })).status, 200);
    assert.equal((await post("/api/business-case-lifecycle/case/decision", { gate: "sponsor" })).status, 403);
    assert.equal((await post("/api/value-operations/commands", { command: { type: "decide" } })).status, 403);
    assert.equal((await post("/api/value-operations/commands", { command: { type: "read" } })).status, 200);
    assert.equal((await post("/api/value-operations/commands", { command: { type: "actual" } })).status, 403);
    assert.equal((await post("/api/value-operations/commands", { command: { type: "assign" } })).status, 403);
    assert.equal((await post("/api/vro-portfolio/commands", { command: { type: "review", kind: "finance" } })).status, 200);
    assert.equal((await post("/api/vro-portfolio/commands", { command: { type: "review", kind: "baseline" } })).status, 403);
    assert.equal((await post("/api/vro-portfolio/commands", { command: { type: "save_benefit" } })).status, 403);
    assert.equal((await post("/api/vro/demo-personas/active", { personaId: "admin" })).status, 200);
    assert.equal((await fetch(`${base}/api/admin/users`, { method: "POST", headers })).status, 401);
    assert.equal((await fetch(`${base}/api/business-case-lifecycle`, { method: "POST", headers: { "x-config-id": "other-tenant" } })).status, 401);
  });
test("actual access policy stays read-only without an authenticated account outside development preview",
  { skip: developmentVroRuntime() }, async () => {
    const policy = createAccessPolicy({
      resolveTenant: async () => ALLIANZ_VRO_CONFIG_ID,
      tenantRole: async () => "admin",
      platformRole: async () => "admin",
    });
    const req = { ...request(), isAuthenticated: () => false };
    assert.equal(authenticatedUserId(req as any), null);
    const caps = await policy.capabilities(req as any);
    assert.equal(caps.canEdit, false);
    assert.equal(caps.canAdmin, false);
    assert.equal(caps.canManagePlatform, false);
  });
