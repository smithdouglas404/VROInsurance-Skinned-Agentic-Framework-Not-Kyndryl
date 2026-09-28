import assert from "node:assert/strict";
import { test } from "node:test";
import * as client from "openid-client";
import {
  createAuthenticationMiddleware,
  verifiedLoginSessionExpiresAt,
} from "../server/replit_integrations/auth/replitAuth";

const now = 2_000_000_000;
const originalUser = () => ({
  claims: { sub: "verified-user", exp: now - 10 },
  expires_at: now - 10,
  access_token: "old-access",
  refresh_token: "old-refresh",
});
function tokens(options: { claims?: Record<string, unknown>; expires_in?: number; refresh_token?: string } = {}) {
  return {
    access_token: "new-access", token_type: "bearer",
    expires_in: 600, refresh_token: "rotated-refresh",
    ...options,
    claims: () => options.claims,
    expiresIn: () => options.expires_in ?? 600,
  } as client.TokenEndpointResponse & client.TokenEndpointResponseHelpers;
}
function harness() {
  let stored: any = originalUser();
  let failSave = false;
  let failReload = false;
  let saves = 0;
  let destroyed = 0;
  function request(id = "session-a") {
    const req: any = {
      sessionID: id,
      user: structuredClone(stored),
      isAuthenticated() { return !!this.user; },
      logout(cb: Function) { this.user = undefined; cb(); },
      session: {
        passport: { user: structuredClone(stored) },
        reload(cb: Function) {
          if (failReload) return cb(new Error("store unavailable"));
          this.passport = { user: structuredClone(stored) };
          cb();
        },
        save(cb: Function) {
          saves++;
          if (failSave) return cb(new Error("save unavailable"));
          stored = structuredClone(this.passport.user);
          cb();
        },
        destroy(cb: Function) { destroyed++; cb(); },
      },
    };
    const result = { status: 0, next: 0, cleared: false, headers: {} as Record<string, string> };
    const res: any = {
      setHeader(k: string, v: string) { result.headers[k] = v; },
      status(n: number) { result.status = n; return this; },
      json() { return this; },
      clearCookie() { result.cleared = true; },
    };
    return { req, res, result, next: () => { result.next++; } };
  }
  return {
    request,
    get stored() { return stored; },
    get saves() { return saves; },
    get destroyed() { return destroyed; },
    failSave(value: boolean) { failSave = value; },
    failReload(value: boolean) { failReload = value; },
    setStored(user: any) { stored = structuredClone(user); },
  };
}

test("verified login stays authenticated for the server session lifetime after its access token expires", async t => {
  let currentMs = now * 1000;
  t.mock.method(Date, "now", () => currentMs);
  const h = harness();
  h.setStored({
    claims: { sub: "verified-user", exp: now + 5 },
    expires_at: verifiedLoginSessionExpiresAt(currentMs),
    access_token: "short-lived-access",
    refresh_token: "refresh-token",
    token_expiry_verified: true,
  });
  currentMs += 60_000;

  let refreshCalls = 0;
  const auth = createAuthenticationMiddleware({
    refresh: async () => {
      refreshCalls++;
      throw new Error("The app does not need the expired bearer token");
    },
  });
  const request = h.request();
  await auth.isAuthenticated(request.req, request.res, request.next);

  assert.equal(request.result.next, 1);
  assert.equal(request.result.status, 0);
  assert.equal(refreshCalls, 0);
  assert.equal(h.destroyed, 0);
});

test("refresh accepts absent ID token, preserves verified subject, and rotates once for concurrent/late stale polls", async t => {
  t.mock.method(Date, "now", () => now * 1000);
  const h = harness();
  let calls = 0;
  const auth = createAuthenticationMiddleware({ refresh: async token => {
    calls++;
    assert.equal(token, "old-refresh");
    return tokens();
  } });
  const requests = Array.from({ length: 10 }, () => h.request());
  const stale = h.request();
  await Promise.all(requests.map(r => auth.isAuthenticated(r.req, r.res, r.next)));
  await auth.isAuthenticated(stale.req, stale.res, stale.next);
  assert.equal(calls, 1);
  assert.equal(h.saves, 1);
  assert.equal(h.stored.refresh_token, "rotated-refresh");
  assert.equal(h.stored.expires_at, verifiedLoginSessionExpiresAt(now * 1000));
  assert.equal(h.stored.claims.exp, now - 10);
  assert.equal(h.stored.claims.sub, "verified-user");
  for (const r of [...requests, stale]) {
    assert.equal(r.result.next, 1);
    assert.equal(r.req.session.passport.user.refresh_token, "rotated-refresh");
  }
  const fresh = h.request();
  await auth.isAuthenticated(fresh.req, fresh.res, fresh.next);
  assert.equal(fresh.result.next, 1);
  assert.equal(calls, 1);
});

test("refresh with ID token validates access lifetime and keeps omitted refresh token", async t => {
  t.mock.method(Date, "now", () => now * 1000);
  const h = harness();
  const auth = createAuthenticationMiddleware({ refresh: async () =>
    tokens({ claims: { sub: "verified-user", exp: now + 60 }, refresh_token: undefined }) });
  const r = h.request();
  await auth.isAuthenticated(r.req, r.res, r.next);
  assert.equal(r.result.next, 1);
  assert.equal(h.stored.refresh_token, "old-refresh");
  assert.equal(h.stored.expires_at, verifiedLoginSessionExpiresAt(now * 1000));
});

test("only fresh verified ID claims can supply a fallback access-token lifetime", async t => {
  t.mock.method(Date, "now", () => now * 1000);
  const h = harness();
  const auth = createAuthenticationMiddleware({ refresh: async () =>
    tokens({ claims: { sub: "verified-user", exp: now + 90 }, expires_in: undefined }) });
  const r = h.request();
  await auth.isAuthenticated(r.req, r.res, r.next);
  assert.equal(r.result.next, 1);
  assert.equal(h.stored.expires_at, verifiedLoginSessionExpiresAt(now * 1000));
});

test("a failed rotated-token save is retried by concurrent polls without a second grant", async t => {
  t.mock.method(Date, "now", () => now * 1000);
  const h = harness();
  h.failSave(true);
  let calls = 0;
  const auth = createAuthenticationMiddleware({ refresh: async () => { calls++; return tokens(); } });
  const requests = Array.from({ length: 4 }, () => h.request());
  await Promise.all(requests.map(r => auth.isAuthenticated(r.req, r.res, r.next)));
  assert.equal(calls, 1);
  assert.equal(h.destroyed, 0);
  assert.ok(requests.every(r => r.result.status === 503 && r.result.next === 0));
  h.failSave(false);
  const retry = h.request();
  await auth.isAuthenticated(retry.req, retry.res, retry.next);
  assert.equal(retry.result.next, 1);
  assert.equal(calls, 1);
  assert.equal(h.stored.refresh_token, "rotated-refresh");
});

test("transient provider/store failures preserve renewable session but deny writes, then recover", async t => {
  t.mock.method(Date, "now", () => now * 1000);
  for (const kind of ["provider", "reload", "save"]) {
    const h = harness();
    let failing = true;
    let calls = 0;
    const auth = createAuthenticationMiddleware({ refresh: async () => {
      calls++;
      if (kind === "provider" && failing) throw new TypeError("network unavailable");
      return tokens();
    } });
    h.failSave(kind === "save");
    h.failReload(kind === "reload");
    const r = h.request();
    await auth.populateAuthentication(r.req, r.res, r.next);
    assert.equal(r.result.next, 1);
    assert.equal(r.req.user, undefined);
    assert.equal(r.req.isAuthenticated(), false);
    await auth.isAuthenticated(r.req, r.res, r.next);
    assert.equal(r.result.status, 503);
    assert.equal(r.result.next, 1);
    assert.equal(h.destroyed, 0);
    assert.equal(r.result.cleared, false);
    assert.equal(h.stored.refresh_token, "old-refresh");
    assert.equal(r.req.session.passport.user.refresh_token, "old-refresh");
    failing = false;
    h.failSave(false);
    h.failReload(false);
    const retry = h.request();
    await auth.isAuthenticated(retry.req, retry.res, retry.next);
    assert.equal(retry.result.next, 1);
    assert.equal(h.stored.refresh_token, "rotated-refresh");
    if (kind === "save") assert.equal(calls, 1, "retry persistence, not rotated credentials");
  }
});

test("invalid_grant and changed subject are terminal and never authorize or save", async t => {
  t.mock.method(Date, "now", () => now * 1000);
  for (const kind of ["invalid_grant", "subject", "missing-lifetime"]) {
    const h = harness();
    let calls = 0;
    const auth = createAuthenticationMiddleware({ refresh: async () => {
      calls++;
      if (kind === "invalid_grant") {
        throw new client.ResponseBodyError("rejected", {
          cause: { error: "invalid_grant" },
          response: new Response(null, { status: 400 }),
        });
      }
      return kind === "subject"
        ? tokens({ claims: { sub: "other-user", exp: now + 600 } })
        : tokens({ expires_in: undefined });
    } });
    const a = h.request();
    const b = h.request();
    await Promise.all([a, b].map(r => auth.isAuthenticated(r.req, r.res, r.next)));
    assert.equal(calls, 1);
    assert.equal(h.saves, 0);
    for (const r of [a, b]) {
      assert.equal(r.result.status, 401);
      assert.equal(r.result.next, 0);
      assert.equal(r.result.cleared, true);
    }
  }
});

test("refresh locks are session-scoped, and anonymous identity cannot refresh", async t => {
  t.mock.method(Date, "now", () => now * 1000);
  const h = harness();
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const auth = createAuthenticationMiddleware({ refresh: async () => {
    calls++;
    if (calls === 2) release();
    await gate;
    return tokens();
  } });
  const a = h.request("a");
  const b = h.request("b");
  await Promise.all([a, b].map(r => auth.isAuthenticated(r.req, r.res, r.next)));
  assert.equal(calls, 2);
  const anonymous = h.request();
  anonymous.req.user.claims.sub = "anonymous";
  await auth.isAuthenticated(anonymous.req, anonymous.res, anonymous.next);
  assert.equal(anonymous.result.status, 401);
  assert.equal(calls, 2);
});