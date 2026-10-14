import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MnaFinanceReconciliation } from "../client/src/pages/MnaFinanceReconciliation";

test("finance workbench renders differences, original currencies, source records and approval boundaries safely", () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  client.setQueryData(["/api/mna/deals", "tenant", "deal", "reconciliation"], {
    dealCurrency: "USD", opportunities: [{ id: "opp", title: "Cloud saving", status: "approved" }],
    rows: [{
      id: "row", filename: "<script>finance.csv</script>", sourceRow: 3, sourceId: "source", entryType: "realized_savings",
      amount: "100.00", currency: "EUR", periodStart: "2026-01-01", periodEnd: "2026-01-31", ledgerReference: "GL-1", opportunityId: "opp",
      fxRate: "1.10", fxSource: "ECB", fxEffectiveDate: "2026-01-31", note: null, postedEntryId: null,
      convertedAmount: "110.00", difference: "5.00", matchedLedgerEntryId: "ledger", matchedLedgerAmount: "105.00",
      ledgerVerificationStatus: "pending", status: "difference", issues: [], canPost: false,
    }],
  });
  try {
    const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(MnaFinanceReconciliation, { tenantId: "tenant", dealId: "deal" })));
    assert.match(html, /Source-to-ledger reconciliation/);
    assert.match(html, /EUR 100\.00/); assert.match(html, /USD 110\.00/); assert.match(html, /USD 5\.00/);
    assert.match(html, /GL-1/); assert.match(html, /&lt;script&gt;finance.csv&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>finance.csv/);
    assert.match(html, /not finance approval/); assert.match(html, /CSV template/);
  } finally { client.clear(); }
});
