import assert from "node:assert/strict";
import test from "node:test";
import { MondayClient } from "../server/mondayClient";

function jsonResponse(data: unknown): Response {
  return new Response(JSON.stringify({ data }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

test("Monday preview reads every cursor page and reports a complete board", async () => {
  const queries: string[] = [];
  const fetcher: typeof fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { query: string };
    queries.push(body.query);
    if (queries.length === 1) {
      return jsonResponse({
        boards: [{
          items_page: {
            cursor: "cursor-2",
            items: [{ id: "1", name: "First", state: "active", group: { id: "g", title: "Ready" }, column_values: [] }],
          },
        }],
      });
    }
    return jsonResponse({
      next_items_page: {
        cursor: null,
        items: [{ id: "2", name: "Second", state: "active", group: { id: "g", title: "Ready" }, column_values: [] }],
      },
    });
  };
  const result = await new MondayClient({ apiKey: "test-only", fetcher }).getItemsForPreview("board-1");
  assert.deepEqual(result.items.map(item => item.id), ["1", "2"]);
  assert.equal(result.limited, false);
  assert.equal(queries.length, 2);
  assert.match(queries[0], /items_page\(limit: 500\)/);
  assert.match(queries[1], /next_items_page\(limit: 500, cursor: \$cursor\)/);
});

test("Monday preview marks a board partial when the safety limit leaves a cursor", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async () => {
    calls += 1;
    return jsonResponse({
      boards: [{
        items_page: {
          cursor: "cursor-2",
          items: [
            { id: "1", name: "First", state: "active", group: { id: "g", title: "Ready" }, column_values: [] },
            { id: "2", name: "Second", state: "active", group: { id: "g", title: "Ready" }, column_values: [] },
          ],
        },
      }],
    });
  };
  const result = await new MondayClient({ apiKey: "test-only", fetcher }).getItemsForPreview("board-1", 1);
  assert.equal(result.items.length, 1);
  assert.equal(result.limited, true);
  assert.equal(calls, 1);
});

test("Monday preview rejects an invalid safety limit", async () => {
  const client = new MondayClient({ apiKey: "test-only", fetcher: async () => jsonResponse({}) });
  await assert.rejects(() => client.getItemsForPreview("board-1", 0), /limit must be between/);
});
