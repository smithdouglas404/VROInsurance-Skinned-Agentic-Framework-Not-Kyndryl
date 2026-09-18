import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import express, { type RequestHandler } from "express";
import {
  isAuthenticated,
  populateAuthentication,
} from "../server/replit_integrations/auth/replitAuth";
import { registerAuthRoutes } from "../server/replit_integrations/auth/routes";

type MiddlewareResult = {
  nextCalled: boolean;
  status?: number;
  body?: unknown;
  cookieCleared: boolean;
  sessionDestroyed: boolean;
};

async function runMiddleware(
  middleware: RequestHandler,
  request: Record<string, unknown>,
): Promise<MiddlewareResult> {
  const result: MiddlewareResult = {
    nextCalled: false,
    cookieCleared: false,
    sessionDestroyed: false,
  };
  const req = {
    ...request,
    logout(callback: (error?: Error) => void) {
      callback();
    },
    session: {
      destroy(callback: (error?: Error) => void) {
        result.sessionDestroyed = true;
        callback();
      },
      save(callback: (error?: Error) => void) {
        callback();
      },
    },
  } as any;
  const res = {
    clearCookie() {
      result.cookieCleared = true;
      return res;
    },
    status(status: number) {
      result.status = status;
      return res;
    },
    json(body: unknown) {
      result.body = body;
      return res;
    },
  } as any;

  await middleware(req, res, () => {
    result.nextCalled = true;
  });
  return result;
}

function authenticatedRequest(subject: string, expiresAt: number) {
  return {
    isAuthenticated: () => true,
    user: {
      claims: { sub: subject, exp: expiresAt },
      expires_at: expiresAt,
    },
  };
}

test("isAuthenticated accepts only a current Passport identity", async () => {
  const expiry = Math.floor(Date.now() / 1000) + 60;
  const result = await runMiddleware(
    isAuthenticated,
    authenticatedRequest("user-123", expiry),
  );
  assert.equal(result.nextCalled, true);
  assert.equal(result.status, undefined);
  assert.equal(result.sessionDestroyed, false);
});

test("isAuthenticated safely denies absent, synthetic, malformed, and stale identities", async () => {
  const now = Math.floor(Date.now() / 1000);
  const cases = [
    {},
    authenticatedRequest("anonymous", now + 60),
    authenticatedRequest("anon_demo", now + 60),
    authenticatedRequest("user-123", now - 1),
    {
      isAuthenticated: () => true,
      user: { claims: { sub: "user-123", exp: now + 60 }, expires_at: now + 61 },
    },
  ];

  for (const request of cases) {
    const result = await runMiddleware(isAuthenticated, request);
    assert.equal(result.nextCalled, false);
    assert.equal(result.status, 401);
    assert.deepEqual(result.body, { message: "Unauthorized" });
  }
});

test("optional auth population clears stale identity but preserves public reads", async () => {
  const expiry = Math.floor(Date.now() / 1000) - 1;
  const result = await runMiddleware(
    populateAuthentication,
    authenticatedRequest("user-123", expiry),
  );
  assert.equal(result.nextCalled, true);
  assert.equal(result.status, undefined);
  assert.equal(result.sessionDestroyed, true);
  assert.equal(result.cookieCleared, true);
});

test("/api/auth/user never returns a synthetic anonymous user", async (t: TestContext) => {
  const app = express();
  const expiry = Math.floor(Date.now() / 1000) + 60;
  app.use((req, _res, next) => {
    req.isAuthenticated = () => true;
    req.user = {
      claims: { sub: "anonymous", exp: expiry },
      expires_at: expiry,
    } as any;
    (req as any).logout = (callback: (error?: Error) => void) => callback();
    (req as any).session = {
      destroy: (callback: (error?: Error) => void) => callback(),
    };
    next();
  });
  registerAuthRoutes(app);

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const port = (server.address() as AddressInfo).port;
  const response = await fetch(`http://127.0.0.1:${port}/api/auth/user`);

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { message: "Unauthorized" });
});