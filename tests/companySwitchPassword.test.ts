import assert from "node:assert/strict";
import test from "node:test";
import {
  companySwitchPasswordMatches,
  companySwitchSessionGuard,
  createCompanySwitchPasswordGuard,
  grantCompanySwitchSessionAccess,
  hasCompanySwitchSessionAccess,
} from "../server/companySwitchPassword";
import type { Request, Response } from "express";

test("company switch password comparison matches the configured value", () => {
  assert.equal(companySwitchPasswordMatches("sample-passphrase", "sample-passphrase"), true);
});

test("company switch password comparison rejects wrong, missing, and non-string values", () => {
  assert.equal(companySwitchPasswordMatches("wrong", "sample-passphrase"), false);
  assert.equal(companySwitchPasswordMatches("sample-passphrase", undefined), false);
  assert.equal(companySwitchPasswordMatches(null, "sample-passphrase"), false);
});

test("company switch password comparison rejects oversized input", () => {
  assert.equal(companySwitchPasswordMatches("x".repeat(513), "sample-passphrase"), false);
});

function attempt(guard: ReturnType<typeof createCompanySwitchPasswordGuard>, password?: unknown, ip = "test-client") {
  let status = 200;
  let continued = false;
  let body: any;
  const headers: Record<string, string> = {};
  const res = {
    status(code: number) { status = code; return this; },
    json(value: unknown) { body = value; return this; },
    setHeader(key: string, value: string) { headers[key] = value; },
  };
  guard({ body: { password }, ip } as Request, res as unknown as Response, () => { continued = true; });
  return { status, continued, body, headers };
}

test("switch guard fails closed without configuration and blocks missing or wrong passwords", () => {
  assert.equal(attempt(createCompanySwitchPasswordGuard(() => undefined)).status, 503);
  const guard = createCompanySwitchPasswordGuard(() => "test-only-passphrase");
  assert.equal(attempt(guard).status, 401);
  assert.equal(attempt(guard, "wrong").continued, false);
  assert.equal(attempt(guard, "test-only-passphrase").continued, true);
});

test("five failed switch attempts lock out that client without blocking other clients", () => {
  const guard = createCompanySwitchPasswordGuard(() => "test-only-passphrase");
  for (let i = 0; i < 5; i++) assert.equal(attempt(guard, "wrong").status, 401);
  const locked = attempt(guard, "test-only-passphrase");
  assert.equal(locked.status, 429);
  assert.equal(locked.continued, false);
  assert.ok(Number(locked.headers["Retry-After"]) > 0);
  assert.equal(attempt(guard, "test-only-passphrase", "another-client").continued, true);
});

test("successful switch clears earlier failures", () => {
  const guard = createCompanySwitchPasswordGuard(() => "test-only-passphrase");
  for (let i = 0; i < 4; i++) attempt(guard, "wrong");
  assert.equal(attempt(guard, "test-only-passphrase").continued, true);
  for (let i = 0; i < 4; i++) assert.equal(attempt(guard, "wrong").status, 401);
  assert.equal(attempt(guard, "test-only-passphrase").continued, true);
});

test("manager access is saved in the browser session and expires", async () => {
  let saved = false;
  const req = {
    session: {
      save(callback: (error?: Error | null) => void) {
        saved = true;
        callback(null);
      },
    },
  } as unknown as Request;

  await grantCompanySwitchSessionAccess(req);
  assert.equal(saved, true);
  assert.equal(hasCompanySwitchSessionAccess(req), true);

  const expired = {
    session: { companySwitchAuthorizedUntil: Date.now() - 1 },
  } as unknown as Request;
  assert.equal(hasCompanySwitchSessionAccess(expired), false);

  let status = 200;
  let continued = false;
  const res = {
    status(code: number) { status = code; return this; },
    json() { return this; },
  } as unknown as Response;
  companySwitchSessionGuard(expired, res, () => { continued = true; });
  assert.equal(status, 401);
  assert.equal(continued, false);
});
