import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MnaAgentConsole } from "../client/src/pages/MnaAgentConsole";
import { MNA_INTERRUPTED_MESSAGE } from "../server/mnaRunRecovery";

test("workspace displays the interruption reason and an available explicit retry", () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(["/api/mna/deals", "tenant", "deal", "agent"], {
    insights: [], questions: [], activeRules: [],
    runs: [{ id: "interrupted", status: "failed", error: MNA_INTERRUPTED_MESSAGE, createdAt: "2026-10-14T12:00:00Z" }],
  });
  try {
    const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
      React.createElement(MnaAgentConsole, { tenantId: "tenant", dealId: "deal", view: "ai insights" })));
    assert.match(html, /Analysis failed/); assert.match(html, /Analysis interrupted/);
    assert.match(html, /Nothing was retried automatically/); assert.match(html, /may already have been charged/);
    assert.match(html, /Run analysis<\/button>/);
  } finally { client.clear(); }
});
