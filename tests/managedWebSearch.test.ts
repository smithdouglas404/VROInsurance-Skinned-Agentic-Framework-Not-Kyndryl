import test from "node:test";
import assert from "node:assert/strict";
import { openAIWebSearchFailureKind } from "../server/openaiWebSearch";
import {
  anthropicSearchCitations, hasManagedWebSearch, managedWebSearchProvider,
  ManagedWebSearchNotConfiguredError, searchWithManagedWebSearch,
} from "../server/managedWebSearch";

test("research selects a configured Replit-managed provider and ignores personal credentials", async () => {
  assert.equal(hasManagedWebSearch({ ANTHROPIC_API_KEY: "personal", OPENAI_API_KEY: "personal" }), false);
  assert.equal(managedWebSearchProvider({
    AI_INTEGRATIONS_ANTHROPIC_API_KEY: "managed",
    AI_INTEGRATIONS_ANTHROPIC_BASE_URL: "https://managed.example/anthropic",
  }), "anthropic");
  assert.equal(managedWebSearchProvider({
    AI_INTEGRATIONS_OPENAI_API_KEY: "managed",
    AI_INTEGRATIONS_OPENAI_BASE_URL: "https://managed.example/openai",
    AI_INTEGRATIONS_ANTHROPIC_API_KEY: "managed",
    AI_INTEGRATIONS_ANTHROPIC_BASE_URL: "https://managed.example/anthropic",
  }), "openai");
  await assert.rejects(searchWithManagedWebSearch("search", "instructions", { ANTHROPIC_API_KEY: "personal" }),
    ManagedWebSearchNotConfiguredError);
});

test("research accepts search-tool citations, not generated URL claims", () => {
  assert.deepEqual(anthropicSearchCitations({ content: [
    { type: "text", text: "https://invented.example", citations: [
      { type: "web_search_result_location", url: "https://regulator.example/update" },
    ] },
    { type: "web_search_tool_result", content: [
      { type: "web_search_result", url: "https://regulator.example/update" },
      { type: "web_search_result", url: "javascript:bad" },
    ] },
  ] }), ["https://regulator.example/update"]);
});

test("managed provider authentication failures are recognized without retry or personal-key fallback", async () => {
  let calls = 0;
  await assert.rejects(searchWithManagedWebSearch("search", "instructions", {
    AI_INTEGRATIONS_ANTHROPIC_API_KEY: "rejected-managed",
    AI_INTEGRATIONS_ANTHROPIC_BASE_URL: "https://managed.example/anthropic",
    ANTHROPIC_API_KEY: "personal",
  }, async () => {
    calls++;
    return new Response(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "Rejected" } }),
      { status: 401, headers: { "content-type": "application/json" } });
  }), error => openAIWebSearchFailureKind(error) === "authentication");
  assert.equal(calls, 1);
});

test("managed Anthropic performs native web search through the configured gateway", async () => {
  const source = "https://regulator.example/update";
  let calls = 0;
  const result = await searchWithManagedWebSearch("Research current rules.", "Return JSON.",
    {
      AI_INTEGRATIONS_ANTHROPIC_API_KEY: "managed-test",
      AI_INTEGRATIONS_ANTHROPIC_BASE_URL: "https://managed.example/anthropic",
      ANTHROPIC_API_KEY: "personal-must-not-be-used",
    }, async (input, init) => {
      calls++;
      assert.equal(new URL(String(input)).pathname, "/anthropic/messages");
      assert.equal(new Headers(init?.headers).get("x-api-key"), "managed-test");
      const request = JSON.parse(String(init?.body));
      assert.equal(request.tools[0].type, "web_search_20250305");
      return new Response(JSON.stringify({
        id: "msg_test", type: "message", role: "assistant", model: "claude-sonnet-4-5",
        content: [
          { type: "server_tool_use", id: "srvtoolu_test", name: "web_search", input: { query: "rules" } },
          { type: "web_search_tool_result", tool_use_id: "srvtoolu_test", content: [
            { type: "web_search_result", url: source, title: "Regulation update", encrypted_content: "test", page_age: null },
          ] },
          { type: "text", text: JSON.stringify({ summary: "Update", forces: [{ sources: [source] }] }) },
        ],
        stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
      }), { status: 200, headers: { "content-type": "application/json" } });
    });
  assert.equal(calls, 1);
  assert.deepEqual(result.citations, [source]);
});
