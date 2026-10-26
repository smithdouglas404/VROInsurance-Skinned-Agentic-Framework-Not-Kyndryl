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
