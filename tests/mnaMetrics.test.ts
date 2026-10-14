import assert from "node:assert/strict";
import test from "node:test";
import { calculateMnaDealMetrics, normalizeMnaVendorName } from "../shared/mnaMetrics";

test("M&A realized totals count only approved ledger entries", () => {
  const result = calculateMnaDealMetrics({
    synergyTarget: "15000000",
    opportunities: [
      { targetRunRate: "1800000", forecastRunRate: "1500000", oneTimeCost: "0", status: "under_review" },
      { targetRunRate: "600000", forecastRunRate: "500000", oneTimeCost: "100000", status: "rejected" },
    ],
    valueEntries: [
      { amount: "700000", entryType: "realized_savings", verificationStatus: "approved" },
      { amount: "100000", entryType: "integration_cost", verificationStatus: "approved" },
      { amount: "50000", entryType: "dissynergy", verificationStatus: "approved" },
      { amount: "900000", entryType: "realized_savings", verificationStatus: "pending" },
      { amount: "400000", entryType: "realized_savings", verificationStatus: "rejected" },
    ],
    risks: [
      { valueAtRisk: "420000", status: "open" },
      { valueAtRisk: "80000", status: "closed" },
    ],
  });

  assert.deepEqual(result, {
    targetRunRate: 15000000,
    forecastRunRate: 1500000,
    approvedRealizedSavings: 700000,
    approvedIntegrationCosts: 100000,
    approvedDissynergies: 50000,
    netRealizedValue: 550000,
    openValueAtRisk: 420000,
    opportunityCount: 1,
    overdueRiskCount: 1,
  });
});

test("M&A vendor normalization is stable across punctuation and legal suffixes", () => {
  assert.equal(normalizeMnaVendorName("North-Star Services, LLC"), "north star services");
  assert.equal(normalizeMnaVendorName("North Star Services Inc."), "north star services");
});

test("invalid and missing money values do not produce non-finite totals", () => {
  const result = calculateMnaDealMetrics({
    synergyTarget: null,
    opportunities: [{ targetRunRate: "not-a-number", forecastRunRate: null, oneTimeCost: null, status: "identified" }],
    valueEntries: [{ amount: "NaN", entryType: "realized_savings", verificationStatus: "approved" }],
    risks: [{ valueAtRisk: "invalid", status: "open" }],
  });
  assert.equal(result.targetRunRate, null);
  assert.equal(result.forecastRunRate, 0);
  assert.equal(result.approvedRealizedSavings, 0);
  assert.equal(result.openValueAtRisk, 0);
});
