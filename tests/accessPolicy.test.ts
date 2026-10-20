import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import express, { type Request } from "express";
import { createAccessPolicy, routeAccessPolicy, type Role } from "../server/accessPolicy";

const future = () => Math.floor(Date.now() / 1000) + 3600;

async function fixture(t: TestContext) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const identity = req.header("x-test-identity") ?? "editor-a";
    req.isAuthenticated = () => identity !== "anonymous" && identity !== "passport-false";
    if (identity !== "anonymous") {
      const claims: Record<string, unknown> = { sub: identity, exp: future() };
      if (identity === "expired") claims.exp = Math.floor(Date.now() / 1000) - 1;
      if (identity === "missing-sub") delete claims.sub;
      if (identity === "string-exp") claims.exp = String(future());
      req.user = identity === "expires-at"
        ? { claims: { sub: identity }, expires_at: future() }
        : { claims };
    }
    next();
  });

  const roles: Record<string, Partial<Record<string, Role>>> = {
    "admin-a": { a: "admin" },
    "editor-a": { a: "editor" },
    "viewer-a": { a: "viewer" },
    "editor-b": { b: "editor" },
    "platform-admin": {},
    "expires-at": { a: "editor" },
  };
  const resolveTenant = async (req: Request) => {
    const tenant = req.header("x-config-id");
    if (tenant !== "a" && tenant !== "b") throw new Error("invalid explicit tenant");
    return tenant;
  };
  const policy = createAccessPolicy({
    resolveTenant,
    tenantRole: async (userId, configId) => roles[userId]?.[configId] ?? null,
    platformRole: async userId => userId === "platform-admin" ? "admin" : null,
  });

  app.use("/api", policy.writeBoundary);
  for (const path of ["/api/agent/widget", "/api/agent/insight", "/api/agent/ui"]) {
    app.post(path, policy.requireTenantContext, (_req, res) =>
      res.json({ configId: res.locals.composeConfigId }));
  }
  for (const action of ["approve", "dismiss"]) {
    app.post(`/api/interventions/${action}`, policy.requireRoles("admin", "editor"), (_req, res) =>
      res.json({ ok: true }));
  }
  app.get("/api/admin/legacy-role-guard", policy.requireRoles("admin"), (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.get("/api/white-label/admin-guard-probe", policy.requireRoles("admin"), (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.post("/api/white-label/platform-guard-probe", policy.requirePlatformAdmin, (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.get("/api/admin/role-guard-probe", policy.requirePlatformAdmin, (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.all("/api/*", (req, res) => res.status(200).json({
    ok: true, method: req.method, path: req.path,
  }));

  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function request(
    method: string,
    path: string,
    { identity = "editor-a", tenant = "a", body, callerRole }: {
      identity?: string;
      tenant?: string | null;
      body?: unknown;
      callerRole?: string;
    } = {},
  ) {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      "x-test-identity": identity,
    };
    if (tenant !== null) headers["x-config-id"] = tenant;
    if (callerRole) headers["x-role"] = callerRole;
    const response = await fetch(`${base}${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) as any : null };
  }
  return { request };
}

test("global /api boundary protects every mutation verb on otherwise unguarded routes", async t => {
  const { request } = await fixture(t);
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    assert.equal((await request(method, "/api/unguarded", { identity: "anonymous" })).status, 401, method);
    assert.equal((await request(method, "/api/unguarded", { identity: "viewer-a" })).status, 403, method);
    assert.equal((await request(method, "/api/unguarded", { identity: "editor-a" })).status, 200, method);
    assert.equal((await request(method, "/api/unguarded", { identity: "admin-a" })).status, 200, method);
  }
});

test("tenant writes reject absent, malformed, mismatched and inappropriate tenant access", async t => {
  const { request } = await fixture(t);
  assert.equal((await request("POST", "/api/unguarded", { tenant: null })).status, 400);
  assert.equal((await request("POST", "/api/unguarded", { tenant: "not-a-tenant" })).status, 400);
  assert.equal((await request("POST", "/api/unguarded", { identity: "no-membership" })).status, 403);
  assert.equal((await request("POST", "/api/unguarded", { identity: "editor-b", tenant: "a" })).status, 403);
  assert.equal((await request("POST", "/api/unguarded", {
    identity: "editor-a", tenant: "a", body: { configId: "b" },
  })).status, 403);
});

test("intervention approval and dismissal require an editor role in the selected tenant", async t => {
  const { request } = await fixture(t);
  for (const action of ["approve", "dismiss"]) {
    const path = `/api/interventions/${action}`;
    assert.equal((await request("POST", path, { identity: "anonymous" })).status, 401, action);
    assert.equal((await request("POST", path, { identity: "viewer-a" })).status, 403, action);
    assert.equal((await request("POST", path, { identity: "editor-b", tenant: "a" })).status, 403, action);
    assert.equal((await request("POST", path, { identity: "editor-a" })).status, 200, action);
    assert.equal((await request("POST", path, { identity: "admin-a" })).status, 200, action);
  }
});

test("Passport authentication, claims subject and numeric unexpired expiry are all required", async t => {
  const { request } = await fixture(t);
  for (const identity of ["anonymous", "passport-false", "expired", "missing-sub", "string-exp"]) {
    assert.equal((await request("POST", "/api/unguarded", { identity })).status, 401, identity);
  }
  assert.equal((await request("POST", "/api/unguarded", { identity: "expires-at" })).status, 200);
});

test("platform administration is separate from per-tenant administration", async t => {
  const { request } = await fixture(t);
  for (const path of [
    "/api/admin/jobs", "/api/internal/task", "/api/user-roles/someone",
    "/api/config/company", "/api/demo/reset", "/api/mcp/connection-status",
    "/api/integrations", "/api/jira/projects",
  ]) {
    for (const method of ["GET", "POST"]) {
      assert.equal((await request(method, path, { identity: "admin-a" })).status, 403, `${method} ${path}`);
      assert.equal((await request(method, path, {
        identity: "admin-a", callerRole: "platform-admin",
      })).status, 403, `untrusted role header ${method} ${path}`);
      assert.equal((await request(method, path, {
        identity: "platform-admin", tenant: null,
      })).status, 200, `${method} ${path}`);
    }
  }
  assert.equal((await request("GET", "/API/AdMiN/Jobs", { identity: "admin-a" })).status, 403);
  assert.equal((await request("GET", "/API/AdMiN/Jobs", {
    identity: "platform-admin", tenant: null,
  })).status, 200);
  assert.equal((await request("GET", "/api/admin/legacy-role-guard", {
    identity: "platform-admin", tenant: null,
  })).status, 200, "legacy tenant role guard must defer to the platform classification");
  assert.equal((await request("POST", "/api/unguarded", { identity: "platform-admin" })).status, 403,
    "platform status must not imply membership in the selected tenant");
});

test("all white-label management is public while unrelated platform administration stays protected", async t => {
  const { request } = await fixture(t);
  for (const path of [
    "/api/white-label/active",
    "/api/white-label/configs",
    "/api/white-label/favicon",
    "/api/white-label/research-queue",
    "/api/white-label/config/company-a",
    "/api/white-label/uploaded-files/company-a",
    "/api/white-label/admin-guard-probe",
  ]) {
    assert.equal((await request("GET", path, {
      identity: "anonymous", tenant: null,
    })).status, 200, path);
  }
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    assert.equal((await request(method, "/api/white-label/platform-guard-probe", {
      identity: "anonymous", tenant: null,
    })).status, 200, method);
  }

  assert.equal((await request("POST", "/api/admin/role-guard-probe", {
    identity: "anonymous", tenant: null,
  })).status, 401, "public white-label access must not expose MCP administration");
  assert.equal((await request("POST", "/api/admin/role-guard-probe", {
    identity: "platform-admin", tenant: null,
  })).status, 200);
});

test("route classifier is case-insensitive and ignores query strings, not caller headers", () => {
  const classify = (method: string, originalUrl: string) =>
    routeAccessPolicy({ method, originalUrl, path: originalUrl.split("?")[0] } as any);
  assert.equal(classify("GET", "/API/InTeGrAtIoNs?role=viewer"), "platform-admin");
  assert.equal(classify("GET", "/api/white-label/config/acme?role=admin"), "public-client-management");
  assert.equal(classify("GET", "/api/white-label/configs?role=admin"), "public-client-management");
  assert.equal(classify("POST", "/api/white-label/configs"), "public-client-management");
  assert.equal(classify("POST", "/api/ordinary?role=platform-admin"), "tenant-editor");
  assert.equal(classify("GET", "/API/KPIS/some-id/HISTORY?role=admin"), "tenant-member");
  assert.equal(classify("POST", "/mcp?role=platform-admin"), "platform-admin");
});

test("KPI history safe reads require membership in the selected tenant", async t => {
  const { request } = await fixture(t);
  for (const identity of ["viewer-a", "editor-a", "admin-a"]) {
    assert.equal((await request("GET", "/api/kpis/kpi-a/history", { identity })).status, 200, identity);
  }
  assert.equal((await request("GET", "/api/kpis/kpi-a/history", { identity: "anonymous" })).status, 401);
  assert.equal((await request("GET", "/api/kpis/kpi-a/history", { identity: "expired" })).status, 401);
  assert.equal((await request("GET", "/api/kpis/kpi-a/history", { identity: "no-membership" })).status, 403);
  assert.equal((await request("GET", "/api/kpis/kpi-a/history", { identity: "editor-b", tenant: "a" })).status, 403);
});

test("safe reads and the one stateless chat POST exception stay public", async t => {
  const { request } = await fixture(t);
  for (const method of ["GET", "HEAD", "OPTIONS"]) {
    assert.equal((await request(method, "/api/unguarded", {
      identity: "anonymous", tenant: null,
    })).status, 200, method);
  }
  assert.equal((await request("POST", "/api/ai/chat", {
    identity: "anonymous", tenant: null,
  })).status, 200);
  assert.equal((await request("POST", "/api/value-operations/ask", {
    identity: "anonymous", tenant: "a",
  })).status, 200, "read-only case questions remain available to company viewers");
  assert.equal((await request("PUT", "/api/ai/chat", {
    identity: "anonymous", tenant: null,
  })).status, 401);
  assert.equal((await request("POST", "/api/ai/chat/history", {
    identity: "anonymous", tenant: null,
  })).status, 401);
});

test("the selected company remains readable to guests while changes require a tenant editor", async t => {
  const { request } = await fixture(t);
  assert.equal((await request("GET", "/api/business-case-lifecycle", { identity: "anonymous" })).status, 200);
  assert.equal((await request("POST", "/api/business-case-lifecycle", { identity: "anonymous" })).status, 401);
  assert.equal((await request("POST", "/api/business-case-lifecycle", { identity: "viewer-a" })).status, 403);
  assert.equal((await request("POST", "/api/business-case-lifecycle", { identity: "editor-a" })).status, 200);
});

test("layout policy distinguishes personal membership from company administration", async t => {
  const { request } = await fixture(t);
  assert.equal((await request("PATCH", "/api/layouts/me", { identity: "viewer-a" })).status, 200);
  assert.equal((await request("PATCH", "/api/layouts/me", { identity: "no-membership" })).status, 403);
  assert.equal((await request("PATCH", "/api/layouts/sections/finance/company", {
    identity: "editor-a",
  })).status, 403);
  assert.equal((await request("PATCH", "/api/layouts/sections/finance/company", {
    identity: "admin-a",
  })).status, 200);
});

test("stateless demo composition accepts guests and viewers only with explicit matching tenant context", async t => {
  const { request } = await fixture(t);
  for (const path of ["/api/agent/widget", "/api/agent/insight", "/api/agent/ui"]) {
    for (const identity of ["anonymous", "viewer-a", "editor-a"]) {
      const response = await request("POST", path, { identity, tenant: "a", body: { context: { configId: "a" } } });
      assert.equal(response.status, 200);
      assert.equal(response.body.configId, "a");
    }
    assert.equal((await request("POST", path, { identity: "anonymous", tenant: null })).status, 400);
    assert.equal((await request("POST", path, { identity: "anonymous", tenant: "invalid" })).status, 400);
    assert.equal((await request("POST", path, { identity: "anonymous", body: { context: { configId: "b" } } })).status, 403);
    assert.equal((await request("POST", path, { identity: "anonymous", tenant: "b" })).body.configId, "b");
    assert.equal((await request("DELETE", path, { identity: "anonymous" })).status, 401);
    assert.equal((await request("POST", `${path}/save`, { identity: "anonymous" })).status, 401);
  }
});

test("public composition never opens private layout preferences, saves or tenant writes", async t => {
  const { request } = await fixture(t);
  for (const path of ["/api/agent/layout", "/api/layouts", "/api/projects"]) {
    assert.equal((await request("POST", path, { identity: "anonymous" })).status, 401);
  }
  assert.equal((await request("POST", "/api/projects", { identity: "viewer-a" })).status, 403);
  assert.equal((await request("POST", "/api/projects", { identity: "editor-a" })).status, 200);
});