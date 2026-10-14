import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MnaAgentConsole } from "../client/src/pages/MnaAgentConsole";

test("agent inbox shows exact owner and evidence proposals as human-only actions and escapes request text", () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(["/api/mna/agent/inbox", "tenant"], [
    { id: "owner", dealId: "deal", dealName: "Test deal", actionType: "assign_workstream_owner", status: "pending", executionMode: "hitl",
      title: "Assign operational owner", rationale: "Known owner for this deal", createdAt: "2026-10-14T10:00:00Z",
      payload: { targetId: "workstream", proposedOwner: "Integration Lead", expectedOwner: null, evidenceIds: ["owner-source"] } },
    { id: "request", dealId: "deal", dealName: "Test deal", actionType: "request_checklist_evidence", status: "pending", executionMode: "hitl",
      title: "Request supporting evidence", rationale: "Missing supporting records", createdAt: "2026-10-14T10:00:00Z",
      payload: { targetId: "checklist-source", requestText: "Provide records <script>unsafe</script>", expectedStatus: "not_started",
        expectedEvidenceNote: null, expectedEvidenceSourceId: null, evidenceIds: ["evidence-source"] } },
  ]);
  try {
    const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
      React.createElement(MnaAgentConsole, { tenantId: "tenant", dealId: "deal", view: "agent inbox" })));
    assert.match(html, /Integration Lead/); assert.match(html, /HITL/); assert.match(html, /owner-source/);
    assert.match(html, /checklist-source/); assert.match(html, /evidence-source/);
    assert.match(html, /&lt;script&gt;unsafe&lt;\/script&gt;/); assert.doesNotMatch(html, /<script>unsafe/);
    assert.match(html, /Approve and apply/); assert.match(html, /Reject/);
    assert.match(html, /new open/);
  } finally { client.clear(); }
});
