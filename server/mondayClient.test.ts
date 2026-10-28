import assert from "node:assert/strict";
import test from "node:test";
import { getMondayApiToken, MondayClient } from "./mondayClient";

test("reads and trims the direct Monday API token from the environment", () => {
  assert.equal(getMondayApiToken({ MONDAY_API_TOKEN: "  monday-personal-token  " }), "monday-personal-token");
  assert.equal(getMondayApiToken({ MONDAY_API_TOKEN: "   " }), null);
  assert.equal(getMondayApiToken({}), null);
});

test("sends a Monday personal API token directly in the GraphQL Authorization header", async () => {
  let requestHeaders: HeadersInit | undefined;
  const client = new MondayClient({
    apiKey: "monday-personal-token",
    fetcher: async (_input, init) => {
      requestHeaders = init?.headers;
      return new Response(JSON.stringify({ data: { me: { id: "42", name: "Demo Owner" } } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });

  const result = await client.graphql<{ me: { id: string; name: string } }>("query { me { id name } }");

  assert.equal(new Headers(requestHeaders).get("Authorization"), "monday-personal-token");
  assert.equal(result.me.id, "42");
});

test("reads mapped column metadata from the requested Monday board", async () => {
  let requestBody: { query?: string; variables?: Record<string, unknown> } | undefined;
  const client = new MondayClient({
    apiKey: "test-token",
    fetcher: async (_input, init) => {
      requestBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ data: { boards: [{
        id: "123",
        columns: [{ id: "text_1", title: "VRO Human Review Outcome", type: "text" }],
      }] } }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  });

  const columns = await client.getBoardColumns("123");

  assert.deepEqual(columns, [{ id: "text_1", title: "VRO Human Review Outcome", type: "text" }]);
  assert.deepEqual(requestBody?.variables, { boardId: "123" });
  assert.match(requestBody?.query || "", /boards\(ids: \[\$boardId\]\)/);
});

test("getItem uses board column titles instead of long-text values as titles", async () => {
  let requestBody: { query?: string; variables?: Record<string, unknown> } | undefined;
  const longText = `{"summary":"${"synthetic evidence ".repeat(40)}"}`;
  const client = new MondayClient({
    apiKey: "test-token",
    fetcher: async (_input, init) => {
      requestBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ data: { items: [{
        id: "456",
        name: "Synthetic opportunity",
        state: "active",
        updated_at: "2026-10-28T05:18:43Z",
        board: {
          id: "123",
          columns: [{ id: "agent_output", title: "Agent Findings / Evidence", type: "long_text" }],
        },
        group: { id: "incoming", title: "Incoming responses" },
        column_values: [{
          id: "agent_output",
          text: longText,
          value: JSON.stringify({ text: longText }),
          type: "long_text",
        }],
      }] } }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  });

  const item = await client.getItem("123", "456");

  assert.equal(item.column_values[0]?.title, "Agent Findings / Evidence");
  assert.equal(item.column_values[0]?.text, longText);
  assert.match(requestBody?.query || "", /columns\s*\{\s*id\s*title\s*\}/);
  assert.doesNotMatch(requestBody?.query || "", /title\s*:\s*text/);
});

test("verifyConnection reads back the authorized Monday identity and account", async () => {
  let requestBody: { query?: string } | undefined;
  const client = new MondayClient({
    apiKey: "monday-personal-token",
    fetcher: async (_input, init) => {
      requestBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ data: { me: {
        id: 42227599,
        name: "Douglas Smith",
        is_admin: true,
        account: { id: 16549532, name: "Douglas Smith's Account", slug: "douglas-smiths-account" },
      } } }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  });

  const identity = await client.verifyConnection();

  // Identity read-back must not request email (privacy: IDs/names only).
  assert.match(requestBody?.query || "", /me \{ id name is_admin account/);
  assert.doesNotMatch(requestBody?.query || "", /email/);
  assert.deepEqual(identity, {
    userId: "42227599",
    userName: "Douglas Smith",
    isAdmin: true,
    account: { id: "16549532", name: "Douglas Smith's Account", slug: "douglas-smiths-account" },
  });
});

test("verifyConnection never surfaces email even if Monday returns one (regression: /connect must not expose email)", async () => {
  // The generic /connect route returns this identity object verbatim, so email
  // exposure there is governed entirely by verifyConnection's return shape.
  let requestBody: { query?: string } | undefined;
  const client = new MondayClient({
    apiKey: "monday-personal-token",
    fetcher: async (_input, init) => {
      requestBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ data: { me: {
        id: 42227599,
        name: "Douglas Smith",
        email: "dsmith@smithfamilyusa.com", // present in the provider payload...
        is_admin: true,
        account: { id: 16549532, name: "Douglas Smith's Account", slug: "douglas-smiths-account" },
      } } }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  });

  const identity = await client.verifyConnection();

  // ...but it must never be requested or returned.
  assert.doesNotMatch(requestBody?.query || "", /email/);
  assert.equal(Object.prototype.hasOwnProperty.call(identity, "email"), false);
  assert.equal((identity as Record<string, unknown>).email, undefined);
});

test("verifyConnection throws when the token does not authenticate (no identity)", async () => {
  const client = new MondayClient({
    apiKey: "bad-token",
    fetcher: async () =>
      new Response(JSON.stringify({ data: { me: null } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
  });

  await assert.rejects(() => client.verifyConnection(), /did not return an authenticated identity/);
});

test("verifyConnection surfaces provider auth errors instead of reporting connected", async () => {
  const client = new MondayClient({
    apiKey: "bad-token",
    fetcher: async () =>
      new Response("Unauthorized", { status: 401 }),
  });

  await assert.rejects(() => client.verifyConnection(), /Monday\.com API error \(401\)/);
});

test("updates only the requested Monday columns and validates the returned item", async () => {
  let requestBody: { query?: string; variables?: Record<string, unknown> } | undefined;
  const client = new MondayClient({
    apiKey: "test-token",
    fetcher: async (_input, init) => {
      requestBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ data: { change_multiple_column_values: { id: "456" } } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });

  await client.changeItemColumnValues("123", "456", { text_1: "Approved", long_text_2: "Reviewed by VRO." });

  assert.deepEqual(requestBody?.variables, {
    boardId: "123",
    itemId: "456",
    columnValues: JSON.stringify({ text_1: "Approved", long_text_2: "Reviewed by VRO." }),
  });
  assert.match(requestBody?.query || "", /change_multiple_column_values/);
  await assert.rejects(() => client.changeItemColumnValues("123", "456", {}), /At least one Monday column value/);
});
