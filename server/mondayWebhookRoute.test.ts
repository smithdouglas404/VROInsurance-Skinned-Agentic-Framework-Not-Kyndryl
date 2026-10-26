import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import express from "express";
import { createServer } from "node:http";
import type { Request } from "express";
import {
  createMondayWebhookJwtAuthenticator,
  registerMondayBoardWebhook,
  registerMondayWebhookRoutes,
  type MondayWebhookStore,
} from "./mondayWorkForms";

function signedMondayJwt(secret: string, audience: string, issuedAt: number, expiresAt: number) {
  const encodedHeader = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const encodedClaims = Buffer.from(JSON.stringify({ iat: issuedAt, exp: expiresAt, aud: audience })).toString("base64url");
  const signed = `${encodedHeader}.${encodedClaims}`;
  return `${signed}.${createHmac("sha256", secret).update(signed).digest("base64url")}`;
}

async function withServer<T>(handler: (app: express.Express) => void, run: (url: string) => Promise<T>): Promise<T> {
  const app = express();
  app.use(express.json());
  const server = createServer(app);
  handler(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  try { return await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}

function fakeStore(options: { failCapture?: boolean } = {}) {
  const saved: Array<Record<string, unknown>> = [];
  const store: MondayWebhookStore = {
    async getMcpAdapters() {
      return [{
        id: "monday-adapter",
        adapterType: "monday",
        configuration: JSON.stringify({
          workForm: { boardId: "123", columnIds: { value: "real_col", notes: "notes_col" } },
        }),
      }];
    },
    async createWebhookEvent(event) {
      if (options.failCapture) throw new Error("database unavailable");
      saved.push(event as unknown as Record<string, unknown>);
      return { id: "event-1" };
    },
  };
  return { store, saved };
}

test("registered Monday webhook route handles challenge separately and durably stages an authenticated event", async () => {
  const fixture = fakeStore();
  let authenticationCalls = 0;
  await withServer(app => {
    registerMondayWebhookRoutes(app, {
      store: fixture.store,
      authenticate: async () => { authenticationCalls++; return true; },
    });
  }, async baseUrl => {
    const challengeResponse = await fetch(`${baseUrl}/api/monday-webhook`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ challenge: "challenge-test" }),
    });
    assert.equal(challengeResponse.status, 200);
    assert.deepEqual(await challengeResponse.json(), { challenge: "challenge-test" });
    assert.equal(authenticationCalls, 0);
    assert.equal(fixture.saved.length, 0);

    const payload = {
      event: {
        boardId: 123,
        pulseId: 987,
        type: "change_column_value",
        columnId: "real_col",
        value: { number: 910000 },
        userId: 999,
      },
    };
    const eventResponse = await fetch(`${baseUrl}/api/monday-webhook`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
    });
    assert.equal(eventResponse.status, 202);
    const responseBody = await eventResponse.json() as Record<string, unknown>;
    assert.equal(responseBody.status, "received");
    assert.equal(responseBody.boardId, "123");
    assert.equal(responseBody.itemId, "987");
    assert.match(String(responseBody.eventId), /^[a-f0-9]{64}$/);
    assert.equal("realizedValue" in responseBody, false);
    assert.equal(fixture.saved.length, 1);
    assert.equal(fixture.saved[0].eventType, "monday:change_column_value");
    assert.equal(fixture.saved[0].status, "received");
    assert.equal(fixture.saved[0].signatureValid, "true");
    assert.deepEqual(JSON.parse(String(fixture.saved[0].payload)), payload);
    assert.equal(JSON.stringify(fixture.saved[0].headers).includes("authorization"), false);
    assert.equal(authenticationCalls, 1);

    const missingValuePayload = { event: { boardId: "123", pulseId: "988", type: "create_item" } };
    const missingValueResponse = await fetch(`${baseUrl}/api/monday-webhook`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(missingValuePayload),
    });
    assert.equal(missingValueResponse.status, 202);
    const missingValueReceipt = JSON.parse(String(fixture.saved[1].payload));
    assert.deepEqual(missingValueReceipt, missingValuePayload);
    assert.equal("value" in missingValueReceipt.event, false);
    assert.equal(authenticationCalls, 2);

    const createdItem = { event: { boardId: "123", itemId: "989", type: "create_item" } };
    const createResponse = await fetch(`${baseUrl}/api/monday-webhook`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(createdItem),
    });
    assert.equal(createResponse.status, 202);
    assert.equal((await createResponse.json() as Record<string, unknown>).itemId, "989");
    assert.equal(fixture.saved[2].eventType, "monday:create_item");
  });
});

test("registered route rejects unauthenticated, out-of-scope, unsupported, and undurable events", async () => {
  const fixture = fakeStore();
  await withServer(app => {
    registerMondayWebhookRoutes(app, { store: fixture.store, authenticate: async () => false });
  }, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/monday-webhook`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ event: { boardId: "123", pulseId: "987", type: "create_item" } }),
    });
    assert.equal(response.status, 401);
    assert.equal(fixture.saved.length, 0);
  });

  const authenticatedFixture = fakeStore();
  await withServer(app => {
    registerMondayWebhookRoutes(app, { store: authenticatedFixture.store, authenticate: async () => true });
  }, async baseUrl => {
    const wrongColumn = await fetch(`${baseUrl}/api/monday-webhook`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ event: { boardId: "123", pulseId: "987", type: "change_column_value", columnId: "not_mapped" } }),
    });
    assert.equal(wrongColumn.status, 403);
    const unsupported = await fetch(`${baseUrl}/api/monday-webhook`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ event: { boardId: "123", pulseId: "987", type: "delete_pulse" } }),
    });
    assert.equal(unsupported.status, 422);
    assert.equal(authenticatedFixture.saved.length, 0);
  });

  const failingStore = fakeStore({ failCapture: true });
  await withServer(app => {
    registerMondayWebhookRoutes(app, { store: failingStore.store, authenticate: async () => true });
  }, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/monday-webhook`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ event: { boardId: "123", pulseId: "987", type: "create_item" } }),
    });
    assert.equal(response.status, 503);
  });

  await withServer(app => {
    registerMondayWebhookRoutes(app, {
      store: fakeStore().store,
      authenticate: async () => false,
      authenticationConfigured: false,
    });
  }, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/monday-webhook`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ event: { boardId: "123", pulseId: "987", type: "create_item" } }),
    });
    assert.equal(response.status, 503);
    assert.match((await response.json() as { error: string }).error, /signing credentials or the endpoint audience are not configured/);
  });
});

test("uploaded GraphQL webhook registration shape uses runtime board ID and HTTPS callback", async () => {
  let mutation = "";
  let variables: Record<string, unknown> | undefined;
  const registered = await registerMondayBoardWebhook(async <T>(query: string, input?: Record<string, unknown>) => {
    mutation = query;
    variables = input;
    return { create_webhook: { id: "hook-1", board_id: "board-42" } } as T;
  }, { boardId: "board-42", url: "https://example.test/api/monday-webhook" });
  assert.deepEqual(registered, { id: "hook-1", boardId: "board-42" });
  assert.match(mutation, /create_webhook\(board_id: \$boardId, url: \$url, event: change_column_value\)/);
  assert.deepEqual(variables, { boardId: "board-42", url: "https://example.test/api/monday-webhook" });
  await assert.rejects(registerMondayBoardWebhook(async () => ({ create_webhook: null }), {
    boardId: "board-42", url: "http://example.test/webhook",
  }), /HTTPS/);
});

test("Monday JWT verifier checks its app audience, signature, expiry, and freshness", async () => {
  const secret = "local-only-test-secret";
  const now = Math.floor(Date.now() / 1000);
  const audience = "https://vro.example.test/api/monday-webhook";
  const token = signedMondayJwt(secret, audience, now, now + 120);
  const request = { get: (name: string) => name.toLowerCase() === "authorization" ? `Bearer ${token}` : undefined } as unknown as Request;
  const authenticate = createMondayWebhookJwtAuthenticator(secret, audience);
  assert.equal(await authenticate(request, { event: { boardId: "123", pulseId: "987", type: "create_item" } }), true);
  assert.equal(await createMondayWebhookJwtAuthenticator(secret, "https://other.example.test/api/monday-webhook")(request, {}), false);
  assert.equal(await createMondayWebhookJwtAuthenticator(undefined, audience)(request, {}), false);
  const badSignature = { get: () => `${token.slice(0, -1)}x` } as unknown as Request;
  assert.equal(await authenticate(badSignature, {}), false);

  const expired = signedMondayJwt(secret, audience, now - 500, now - 1);
  const expiredRequest = { get: () => expired } as unknown as Request;
  assert.equal(await authenticate(expiredRequest, {}), false);
});

