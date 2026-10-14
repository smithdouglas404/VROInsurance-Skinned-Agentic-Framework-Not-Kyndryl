// Money stays in integer cents; FX is a decimal rational, never a binary float.
export function moneyCents(value: string): bigint | null {
  const cleaned = /^-?\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(value.trim()) ? value.trim().replaceAll(",", "") : value.trim();
  if (!/^-?\d{1,15}(\.\d{1,2})?$/.test(cleaned)) return null;
  const negative = cleaned.startsWith("-"), [whole, fraction = ""] = cleaned.replace("-", "").split(".");
  return (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"))) * (negative ? -1n : 1n);
}
export function centsText(cents: bigint): string {
  const absolute = cents < 0n ? -cents : cents;
  return `${cents < 0n ? "-" : ""}${absolute / 100n}.${String(absolute % 100n).padStart(2, "0")}`;
}
export function validFinanceDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
export function convertFinanceCents(cents: bigint, rate: string): bigint | null {
  if (!/^\d{1,9}(\.\d{1,10})?$/.test(rate)) return null;
  const [whole, fraction = ""] = rate.split(".");
  const numerator = BigInt(whole + fraction), denominator = 10n ** BigInt(fraction.length);
  if (numerator === 0n) return null;
  const absolute = cents < 0n ? -cents : cents;
  const converted = (absolute * numerator + denominator / 2n) / denominator * (cents < 0n ? -1n : 1n);
  // Keep converted values within the same safe money parser bounds.
  return converted > 99999999999999999n || converted < -99999999999999999n ? null : converted;
}
type FinanceRow = {
  amount: string; currency: string; entryType: string; periodStart: string; periodEnd: string;
  ledgerReference: string; opportunityId: string | null; fxRate: string | null;
  fxSource: string | null; fxEffectiveDate: string | null; postedEntryId: string | null;
};
type LedgerRow = { id: string; opportunityId: string | null; entryType: string; amount: string; currency: string; ledgerReference: string | null; periodStart: Date | string | null; periodEnd: Date | string | null; verificationStatus: string };
const dateText = (date: Date | string | null) => date ? new Date(date).toISOString().slice(0, 10) : "";
export function reconcileFinanceRow(row: FinanceRow, opportunities: { id: string }[], ledger: LedgerRow[], dealCurrency: string) {
  const issues: string[] = [];
  const amount = moneyCents(row.amount);
  if (amount === null) issues.push("Amount must be a decimal with at most two fractional digits.");
  if (!/^[A-Z]{3}$/.test(row.currency)) issues.push("Choose a three-letter source currency.");
  if (!["realized_savings", "integration_cost", "dissynergy", "adjustment"].includes(row.entryType)) issues.push("Choose an actuals entry type, not a baseline or forecast.");
  if (!validFinanceDate(row.periodStart) || !validFinanceDate(row.periodEnd) || row.periodEnd < row.periodStart) issues.push("Provide a valid reporting period with end on or after start.");
  if (!row.ledgerReference.trim()) issues.push("A ledger reference is required.");
  if (!opportunities.some(o => o.id === row.opportunityId)) issues.push("Select a deal opportunity; unknown source identifiers remain unmatched.");
  let converted = amount, needsFx = false;
  if (row.currency !== dealCurrency) {
    converted = amount === null ? null : convertFinanceCents(amount, row.fxRate || "");
    needsFx = converted === null || !row.fxSource?.trim() || !validFinanceDate(row.fxEffectiveDate || "");
    if (needsFx) {
      converted = null;
      issues.push(`Explicit ${row.currency} → ${dealCurrency} rate, source and effective date are required.`);
    }
  }
  const result = {
    status: (needsFx ? "needs_fx" : "unmatched") as "needs_fx" | "unmatched" | "matched" | "difference",
    issues, convertedAmount: converted === null ? null : centsText(converted),
    difference: null as string | null, matchedLedgerEntryId: null as string | null,
    matchedLedgerAmount: null as string | null, ledgerVerificationStatus: null as string | null, canPost: false,
  };
  if (issues.length || converted === null) return result;
  const references = ledger.filter(entry => entry.ledgerReference?.trim() === row.ledgerReference.trim());
  if (!references.length) {
    result.issues.push("No matching transaction in the value ledger; a pending entry may be submitted.");
    result.canPost = !row.postedEntryId;
    return result;
  }
  const matches = references.filter(entry => entry.opportunityId === row.opportunityId && entry.entryType === row.entryType &&
    dateText(entry.periodStart) === row.periodStart && dateText(entry.periodEnd) === row.periodEnd);
  if (matches.length !== 1) {
    result.issues.push(matches.length > 1 ? "Multiple ledger transactions match. Resolve duplicate references before posting." : "Ledger reference exists, but opportunity, entry type or period differs. Review rather than duplicate it.");
    return result;
  }
  const match = matches[0], ledgerAmount = moneyCents(match.amount);
  if (match.currency !== dealCurrency || ledgerAmount === null) {
    result.issues.push("Existing ledger transaction has a different currency or invalid amount; no implicit conversion was applied.");
    return result;
  }
  result.matchedLedgerEntryId = match.id;
  result.matchedLedgerAmount = match.amount;
  result.ledgerVerificationStatus = match.verificationStatus;
  result.difference = centsText(converted - ledgerAmount);
  result.status = converted === ledgerAmount ? "matched" : "difference";
  return result;
}
