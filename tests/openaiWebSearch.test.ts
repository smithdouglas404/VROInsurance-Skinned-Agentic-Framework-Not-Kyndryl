import { test } from "node:test";
import assert from "node:assert/strict";
import {
  citedSourceUrls,
  hasManagedOpenAI,
  ManagedOpenAINotConfiguredError,
  openAIWebSearchFailureKind,
  searchWithManagedOpenAI,
} from "../server/openaiWebSearch";

const sourceUrl = "https://www.eba.europa.eu/news-press/news/example";

test("OpenAI web search uses Replit-managed credentials and returns its cited URLs", async () => {
  let requestUrl = "";
  let requestBody: any;
  const fetchMock: typeof fetch = async (input, init) => {
    requestUrl = new URL(input.toString()).toString();
    requestBody = JSON.parse(String(init?.body));
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer managed-test-key");

    const content = JSON.stringify({
      summary: "A cited policy change may affect the programme.",
      forces: [{
        category: "Regulatory",
        headline: "Example regulation — 2026-10-01",
        summary: "The regulator published a new update.",
        impact: "The programme should validate its requirements.",
        severity: "medium",
        horizon: "Active now",
        sources: [sourceUrl],
      }],
    });
    return new Response(JSON.stringify({
      id: "resp_test",
      object: "response",
      created_at: 1,
      status: "completed",
      model: "gpt-4.1-mini",
      output: [
        {
          id: "ws_test",
          type: "web_search_call",
          status: "completed",
          action: {
            type: "search",
            query: "example regulation",
            sources: [{ type: "url", url: sourceUrl }],
          },
        },
        {
          id: "msg_test",
          type: "message",
          status: "completed",
          role: "assistant",
          content: [{
            type: "output_text",
            text: content,
            annotations: [{
              type: "url_citation",
              start_index: 0,
              end_index: content.length,
              title: "Example regulator release",
              url: sourceUrl,
            }],
          }],
        },
      ],
      usage: {
        input_tokens: 1,
        input_tokens_details: { cached_tokens: 0 },
        output_tokens: 1,
        output_tokens_details: { reasoning_tokens: 0 },
        total_tokens: 2,
      },
    }), { status: 200, headers: { "content-type": "application/json" } });
  };

  const result = await searchWithManagedOpenAI(
    "Search for current regulatory events",
    "Return cited research.",
    {
      AI_INTEGRATIONS_OPENAI_API_KEY: "managed-test-key",
      AI_INTEGRATIONS_OPENAI_BASE_URL: "https://replit-gateway.example/v1",
      OPENAI_API_KEY: "personal-key-must-not-be-used",
    },
    fetchMock,
  );

  assert.equal(new URL(requestUrl).pathname, "/v1/responses");
  assert.equal(requestBody.model, "gpt-4.1-mini");
  assert.deepEqual(requestBody.tools, [{ type: "web_search", search_context_size: "high" }]);
  assert.equal(requestBody.store, false);
  assert.match(result.content, /Example regulation/);
  assert.deepEqual(result.citations, [sourceUrl]);
});

test("OpenAI web search never falls back to a personal API key", async () => {
  assert.equal(hasManagedOpenAI({ OPENAI_API_KEY: "personal-key" }), false);
  await assert.rejects(
    searchWithManagedOpenAI(
      "search",
      "instructions",
      { OPENAI_API_KEY: "personal-key" },
      async () => { throw new Error("fetch must not be called"); },
    ),
    ManagedOpenAINotConfiguredError,
  );
});

test("force-level sources must exactly match safe URLs returned by web search", () => {
  assert.deepEqual(citedSourceUrls(
    [sourceUrl, "Reuters 2026-10-01", "https://fabricated.example/", sourceUrl, "javascript:alert(1)"],
    [sourceUrl],
  ), [sourceUrl]);
  assert.deepEqual(citedSourceUrls(["Reuters 2026-10-01"], [sourceUrl]), []);
});

test("OpenAI auth and quota failures are distinguished from other failures", () => {
  assert.equal(openAIWebSearchFailureKind({ status: 401 }), "authentication");
  assert.equal(openAIWebSearchFailureKind({ status: 429, code: "insufficient_quota" }), "quota-exhausted");
  assert.equal(openAIWebSearchFailureKind({ status: 429, code: "rate_limit_exceeded" }), "unavailable");
  assert.equal(openAIWebSearchFailureKind(new Error("timeout")), "unavailable");
});