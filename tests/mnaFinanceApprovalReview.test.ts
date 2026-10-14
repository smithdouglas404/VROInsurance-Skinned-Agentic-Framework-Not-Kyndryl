import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MnaFinanceApprovals, MnaFinanceDecision } from "../client/src/pages/MnaFinanceApprovals";

function render(signedIn: boolean, history: boolean, status = "approved") {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(["/api/mna/deals", "tenant", "deal", "finance-approvals"], {
    policy: { version: 3, requireSeparation: true, leadThreshold: "1000.00", currency: "USD" },
    reviewers: [], eligibleReviewers: [], canManage: false, canReview: signedIn,
    currentUserId: signedIn ? "reviewer" : null, currentUserName: signedIn ? "Fixture Reviewer" : null,
    notice: signedIn ? null : "Sign in to view finance sign-offs.",
    entryPermissions: { entry: { canApprove: false, canReject: false, canClaim: false, reason: "Independent reviewer required" } },
    decisions: history ? [{
      id: "decision", entryId: "entry", outcome: "approve", reviewerUserId: "reviewer", reviewerName: "Fixture Reviewer",
      reviewerRole: "finance_lead", decidedAt: "2026-10-14T12:00:00Z", note: "Evidence verified.", amount: "100.00", currency: "USD",
      evidenceSnapshot: { evidenceNote: "Original evidence <script>unsafe</script>", ledgerReference: "GL-1", periodStart: "2026-01-01", periodEnd: "2026-01-31", opportunityId: "opp", source: { id: "source", filename: "finance.csv", sha256: "immutable-hash", excerpt: "Source row" } },
      policySnapshot: { version: 3, requireSeparation: true },
    }] : [],
  });
  try {
    return renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
      React.createElement(React.Fragment, null,
        React.createElement(MnaFinanceApprovals, { dealId: "deal", tenantId: "tenant" }),
        React.createElement(MnaFinanceDecision, { dealId: "deal", tenantId: "tenant", entryId: "entry", status }))));
  } finally { client.clear(); }
}
test("public finance view requests sign-in without falsely labeling hidden records legacy", () => {
  const html = render(false, false);
  assert.match(html, /\/api\/login/); assert.match(html, /Sign in as a tenant member/);
  assert.doesNotMatch(html, /Legacy approval/);
});
test("named finance decision renders immutable person, scope, evidence, policy and time", () => {
  const html = render(true, true);
  assert.match(html, /Fixture Reviewer/); assert.match(html, /finance lead/);
  assert.match(html, /finance.csv/); assert.match(html, /immutable-hash/); assert.match(html, /GL-1/);
  assert.match(html, /&lt;script&gt;unsafe&lt;\/script&gt;/); assert.doesNotMatch(html, /<script>unsafe/);
  assert.match(html, /Policy snapshot/); assert.match(html, /2026/);
});
test("legacy finance approvals remain explicitly unknown rather than assigning the current viewer", () => {
  const html = render(true, false);
  assert.match(html, /Legacy approval: named snapshot unavailable/);
  assert.match(html, /have not been reconstructed/);
});
