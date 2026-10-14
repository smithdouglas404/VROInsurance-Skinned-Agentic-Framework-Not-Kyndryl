import test from "node:test";
import assert from "node:assert/strict";
import { moneyCents, centsText, convertFinanceCents, reconcileFinanceRow, validFinanceDate } from "../shared/mnaReconciliation";
import { parseMnaCsv } from "../shared/mnaCsv";

const row = { amount: "1050.00", currency: "USD", entryType: "realized_savings", periodStart: "2026-01-01", periodEnd: "2026-01-31", ledgerReference: "GL-1", opportunityId: "opp", fxRate: null, fxSource: null, fxEffectiveDate: null, postedEntryId: null };
const opportunities = [{ id: "opp" }];
const ledger = [{ id: "ledger", opportunityId: "opp", entryType: "realized_savings", amount: "1000.00", currency: "USD", ledgerReference: "GL-1", periodStart: new Date("2026-01-01"), periodEnd: new Date("2026-01-31"), verificationStatus: "approved" }];
test("reconciliation compares amount only after opportunity, period, reference and type agree", () => {
  const result = reconcileFinanceRow(row, opportunities, ledger, "USD");
  assert.equal(result.status, "difference"); assert.equal(result.difference, "50.00"); assert.equal(result.canPost, false);
  assert.equal(reconcileFinanceRow({ ...row, amount: "1000.00" }, opportunities, ledger, "USD").status, "matched");
  assert.equal(reconcileFinanceRow({ ...row, opportunityId: "other" }, opportunities, ledger, "USD").status, "unmatched");
  const periodMismatch = reconcileFinanceRow({ ...row, periodEnd: "2026-02-28" }, opportunities, ledger, "USD");
  assert.equal(periodMismatch.status, "unmatched"); assert.equal(periodMismatch.canPost, false);
  assert.equal(reconcileFinanceRow(row, opportunities, [...ledger, { ...ledger[0], id: "duplicate" }], "USD").status, "unmatched");
});
test("FX requires a positive explicit rate, source and valid effective date", () => {
  const fxRow = { ...row, currency: "EUR", amount: "100.00", ledgerReference: "NEW" };
  assert.equal(reconcileFinanceRow(fxRow, opportunities, [], "USD").convertedAmount, null);
  for (const patch of [{ fxRate: "0" }, { fxRate: "-1" }, { fxSource: "" }, { fxEffectiveDate: "2026-02-30" }]) {
    const invalid = reconcileFinanceRow({ ...fxRow, fxRate: "1.10", fxSource: "ECB", fxEffectiveDate: "2026-01-31", ...patch }, opportunities, [], "USD");
    assert.equal(invalid.status, "needs_fx"); assert.equal(invalid.canPost, false);
  }
  const valid = reconcileFinanceRow({ ...fxRow, fxRate: "1.10", fxSource: "ECB", fxEffectiveDate: "2026-01-31" }, opportunities, [], "USD");
  assert.equal(valid.convertedAmount, "110.00"); assert.equal(valid.canPost, true);
});
test("money and FX use exact decimal rounding, including negatives and large cents", () => {
  assert.equal(centsText(moneyCents("999999999999999.99")!), "999999999999999.99");
  assert.equal(moneyCents("1,000.01"), 100001n);
  assert.equal(moneyCents("1e3"), null); assert.equal(moneyCents(""), null);
  assert.equal(moneyCents("1.001"), null);
  assert.equal(centsText(convertFinanceCents(1n, "0.5")!), "0.01");
  assert.equal(centsText(convertFinanceCents(-1n, "0.5")!), "-0.01");
  assert.equal(convertFinanceCents(99999999999999999n, "100"), null);
  assert.equal(validFinanceDate("2026-02-30"), false);
});
test("CSV preserves quoted commas and multiline content in a single logical record", () => {
  assert.deepEqual(parseMnaCsv('amount,note\r\n"1,000.00","line one\nline two"\r\n'), [["amount", "note"], ["1,000.00", "line one\nline two"]]);
});
