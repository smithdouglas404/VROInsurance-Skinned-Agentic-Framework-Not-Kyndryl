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
