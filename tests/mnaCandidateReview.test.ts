import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MnaCandidateReview } from "../client/src/pages/MnaCandidateReview";

function render(status = "pending") {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(["/api/mna/deals", "tenant", "deal", "candidates"], {
    warnings: [], candidates: [{
      id: "candidate", kind: "vendor_overlap", title: "Possible vendor overlap",
      description: "Verify identity; not approved savings.", vendorNames: ["Acme", "Acme LLC"],
      references: [
        { sourceId: "pdf", filename: "contract.pdf", page: 7, quote: "Renewal requires notice. <script>unsafe</script>" },
        { sourceId: "csv", filename: "spend.csv", row: 3, quote: "vendor: Acme" },
      ],
      status, confirmedVendor: status === "pending" ? null : "Acme confirmed by reviewer",
      proposedAnnualSavings: null, currency: "USD", reviewNote: status === "pending" ? null : "Owner review complete", opportunityId: status === "accepted" ? "opportunity" : null,
    }],
  });
  try {
    return renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
      React.createElement(MnaCandidateReview, { dealId: "deal", tenantId: "tenant", onOpenOpportunities() {} })));
  } finally { client.clear(); }
}
test("candidate review renders exact source locations and escapes uploaded content", () => {
  const html = render();
  assert.match(html, /contract\.pdf/);
  assert.match(html, /Page 7/i);
  assert.match(html, /(?:CSV row|row) 3/i);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>unsafe/);
  assert.match(html, /Accept &amp; identify opportunity/);
  assert.match(html, /Save draft/);
  assert.match(html, /Reject/);
});
test("completed candidate review is read-only and exposes its opportunity", () => {
  const html = render("accepted");
  assert.doesNotMatch(html, /Accept &amp; identify opportunity/);
  assert.match(html, /Acme confirmed by reviewer/);
  assert.match(html, /Owner review complete/);
  assert.match(html, /opportunit/i);
});
