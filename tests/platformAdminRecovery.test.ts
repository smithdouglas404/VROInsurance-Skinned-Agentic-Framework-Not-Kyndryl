import assert from "node:assert/strict";
import { test } from "node:test";
import { resolvePlatformRole } from "../server/platformAdminRecovery";
import { createAccessPolicy } from "../server/accessPolicy";

test("recovery grants only the exact configured, registered account", () => {
  assert.equal(resolvePlatformRole("owner-1", undefined, "owner-1", "owner-1"), "admin");
  assert.equal(resolvePlatformRole("other", undefined, "other", "owner-1"), null);
  assert.equal(resolvePlatformRole("owner-1", undefined, null, "owner-1"), null);
  assert.equal(resolvePlatformRole("owner-1", undefined, "owner-1", undefined), null);
});

test("stored role, including demotion or invalid role, overrides recovery", () => {
  for (const role of ["admin", "editor", "viewer"] as const) {
    assert.equal(resolvePlatformRole("owner-1", { role }, "owner-1", "owner-1"), role);
  }
  assert.equal(resolvePlatformRole("owner-1", { role: "invalid" }, "owner-1", "owner-1"), null);
});

test("email, synthetic identities and malformed recovery configuration cannot authorize", () => {
  for (const id of ["", "anonymous", "anon_test", "owner@example.test", "owner-1,other", "*"]) {
    assert.equal(resolvePlatformRole(id, undefined, id, id), null);
  }
});

test("recovery opens platform administration only for an authenticated account, not tenant editing", async () => {
  const policy = createAccessPolicy({
    resolveTenant: async () => "company-a",
    tenantRole: async () => null,
    platformRole: async id => resolvePlatformRole(id, undefined, id, "owner-1"),
  });
  const request = (id: string, authenticated: boolean) => ({
    method: "GET",
    originalUrl: "/api/admin/access-test",
    path: "/api/admin/access-test",
    isAuthenticated: () => authenticated,
    user: { claims: { sub: id, exp: Math.floor(Date.now() / 1000) + 3600 } },
  } as any);
  const access = await policy.capabilities(request("owner-1", true));
  assert.equal(access.canManagePlatform, true);
  assert.equal(access.canEdit, false);
  assert.equal((await policy.capabilities(request("other", true))).canManagePlatform, false);
  assert.equal((await policy.capabilities(request("owner-1", false))).canManagePlatform, false);
  let allowed = false;
  await policy.requirePlatformAdmin(request("owner-1", true), {} as any, () => { allowed = true; });
  assert.equal(allowed, true);
  for (const req of [request("other", true), request("owner-1", false)]) {
    let status = 0;
    await policy.requirePlatformAdmin(req, {
      status(code: number) { status = code; return this; },
      json() {},
    } as any, () => assert.fail("Unauthorized access"));
    assert.ok(status === 401 || status === 403);
  }
});