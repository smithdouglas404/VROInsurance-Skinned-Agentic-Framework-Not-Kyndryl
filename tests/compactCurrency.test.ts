import { test } from "node:test";
import assert from "node:assert/strict";
import { formatCompactCurrency } from "../shared/compactCurrency.ts";

test("large currency values use concise M and B suffixes", () => {
  assert.equal(formatCompactCurrency(18_000_000, "USD", "en-US"), "$18M");
  assert.equal(formatCompactCurrency(1_250_000, "USD", "en-US"), "$1.3M");
  assert.equal(formatCompactCurrency(1_200_000_000, "USD", "en-US"), "$1.2B");
});

test("small amounts retain grouping and currency-specific symbols", () => {
  assert.equal(formatCompactCurrency(18_000, "USD", "en-US"), "$18,000");
  assert.equal(formatCompactCurrency(18_000_000, "EUR", "en-US"), "€18M");
  assert.equal(formatCompactCurrency(5.5, "USD", "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), "$5.50");
});

test("negative values remain signed and non-finite values are explicit", () => {
  assert.equal(formatCompactCurrency(-18_000_000, "USD", "en-US"), "-$18M");
  assert.equal(formatCompactCurrency(Number.NaN, "USD", "en-US"), "—");
});
