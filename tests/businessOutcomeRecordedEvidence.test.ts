import assert from "node:assert/strict";
import test from "node:test";
import { applyRecordedOutcomeEvidence, recordedOutcomePeriods } from "../shared/businessOutcomeRecordedEvidence";
import { outcomeRecordInputSchema, type OutcomeRecord } from "../shared/businessOutcomeRecords";
import type { BusinessOutcomesResponse } from "../shared/businessOutcomes";

const base: BusinessOutcomesResponse = {
  configId: "tenant-a", asOf: "2026-09-18",
  cards: ["business-benefits", "business-return", "business-goals", "business-customer-impact"].map((id) => ({
    id: id as BusinessOutcomesResponse["cards"][number]["id"],
    title: id, value: "Reference", valueLabel: "original", detail: "Preserve reference", actionLabel: "Details", breakdown: [],
    rows: id === "business-goals" ? [{ id: "objective", title: "Objective", value: "0%", children: [
      { id: "kr-a", title: "Processing days", value: "0%" }, { id: "kr-b", title: "Automation", value: "0%" },
    ] }] : [{ id: "project-a", title: "Project A", value: "15%", calculation: { formula: "Original model", inputs: [] } }],
  })),
};
function record(patch: Partial<OutcomeRecord> = {}): OutcomeRecord {
  return {
    id: "record-a", configId: "tenant-a", kind: "benefits", subjectId: "project-a",
    periodStart: "2026-01-01", periodEnd: "2026-03-31",
    baseline: 50, target: 100, actual: 80, unit: "USD", direction: "higher",
    evidence: "Quarterly operating ledger", evidenceUrl: null,
    createdBy: "editor", createdAt: "2026-04-01", updatedAt: "2026-04-01",
    ...patch,
  };
}
test("all four recorded outcomes show same-period negative variances with original references retained", () => {
  const records = [
    record(),
    record({ kind: "customer", unit: "interactions", actual: 75 }),
    record({ kind: "roi", subjectId: "portfolio", unit: "%", baseline: 0, target: 10, targetApproved: true, targetApprovalReference: "Investment committee minutes 14", actual: 6 }),
    record({ kind: "goal", subjectId: "kr-a", unit: "days", direction: "lower", baseline: 10, target: 5, actual: 12 }),
  ];
  const snapshot = JSON.stringify(base);
  const result = applyRecordedOutcomeEvidence(base, records);
  assert.deepEqual(result.cards.map((c) => c.value), ["$80", "6%", "-40%", "75 interactions"]);
  assert.ok(result.cards.every((c) => c.comparison?.varianceTone === "negative"));
  assert.match(result.cards[0].comparison!.variance, /-\$20/);
  assert.match(result.cards[1].comparison!.target, /10% approved required return/);
  assert.match(result.cards[2].rows[0].comparison!.variance, /-7 days/);
  assert.match(result.cards[0].rows[0].children![0].title, /original reference/);
  assert.equal(JSON.stringify(base), snapshot);
});
test("null actual is excluded but a recorded zero remains a real negative result", () => {
  const result = applyRecordedOutcomeEvidence(base, [
    record({ actual: 0 }),
    record({ id: "b", subjectId: "project-b", actual: null, target: 500 }),
  ]).cards[0];
  assert.equal(result.value, "$0");
  assert.equal(result.comparison!.target, "$100");
  assert.match(result.comparison!.variance, /-\$100/);
  assert.match(result.comparison!.note!, /1 of 2/);
  assert.equal(result.rows[1].value, "Awaiting entry");
});
test("tenants and date ranges never mix, latest chooses end date, and missing selected kinds stay missing", () => {
  const older = record({ periodStart: "2026-02-01", periodEnd: "2026-02-28", actual: 999 });
  const latest = record({ periodStart: "2026-01-01", periodEnd: "2026-12-31", actual: 80 });
  const foreign = record({ configId: "tenant-b", actual: 123456 });
  const cards = applyRecordedOutcomeEvidence(base, [older, latest, foreign]).cards;
  assert.equal(cards[0].value, "$80");
  assert.equal(cards[1].value, "Awaiting entry");
  assert.equal(recordedOutcomePeriods([older, latest])[0].periodEnd, "2026-12-31");
  assert.equal(applyRecordedOutcomeEvidence(base, [latest], null), base);
  assert.equal(applyRecordedOutcomeEvidence(base, [latest], { periodStart: "2027-01-01", periodEnd: "2027-03-31" }).cards[0].value, "Awaiting entry");
});
test("project ROI percentages are compared with hurdles but never averaged", () => {
  const result = applyRecordedOutcomeEvidence(base, [
    record({ kind: "roi", unit: "%", actual: 6, target: 10, targetApproved: true, targetApprovalReference: "Board approval 1" }),
    record({ kind: "roi", unit: "%", subjectId: "project-b", actual: 30, target: 20, targetApproved: true, targetApprovalReference: "Board approval 2" }),
  ]).cards[1];
  assert.equal(result.value, "2");
  assert.equal(result.valueLabel, "project return records");
  assert.equal(result.comparison!.current, "Portfolio actual is awaiting entry");
  assert.match(result.comparison!.variance, /1 of 2 project returns below/);
});
test("ROI targets need explicit approval and a reference; break-even is not a required return", () => {
  const unapproved = record({ kind: "roi", unit: "%", target: 0, actual: 4 });
  const { id, configId, createdBy, createdAt, updatedAt, subjectName, ...input } = unapproved;
  const card = applyRecordedOutcomeEvidence(base, [unapproved]).cards[1];
  assert.equal(card.rows[0].comparison?.target, "0% entered; not approved");
  assert.match(card.rows[0].comparison!.variance, /hurdle not approved/);
  assert.equal(card.rows[0].calculation?.substitution, "No approved required-return hurdle; no target variance is calculated");
  assert.match(card.comparison?.variance ?? "", /no actual \/ approved required-return pairs are available/);
  assert.equal(outcomeRecordInputSchema.safeParse({
    ...input, targetApproved: true, targetApprovalReference: "Approval minutes",
  }).success, false);
  assert.equal(outcomeRecordInputSchema.safeParse({
    ...input, target: 12, targetApproved: true, targetApprovalReference: "Investment committee minutes",
  }).success, true);
  assert.equal(outcomeRecordInputSchema.safeParse({
    ...input, target: 12, targetApproved: true,
  }).success, false);
});
test("actual-only period totals remain visible and distinguish missing actuals from zero", () => {
  const actualOnly = record({ target: null, actual: 0 });
  const missing = record({ subjectId: "project-b", target: 100, actual: null });
  const card = applyRecordedOutcomeEvidence(base, [actualOnly, missing]).cards[0];
  assert.equal(card.value, "$0");
  assert.equal(card.rows[0].value, "$0");
  assert.equal(card.rows[1].value, "Awaiting entry");
  assert.equal(card.comparison?.variance, "Not calculable — comparable actual and target entries are required");
  assert.match(card.comparison?.note ?? "", /1 of 2 records have an actual/);
});
test("same-period actuals show positive and negative variance without cross-period plans", () => {
  const positive = record({ actual: 125, target: 100 });
  const negative = record({ id: "record-b", subjectId: "project-b", actual: 75, target: 100 });
  const positiveCard = applyRecordedOutcomeEvidence(base, [positive]).cards[0];
  const negativeCard = applyRecordedOutcomeEvidence(base, [negative]).cards[0];
  assert.equal(positiveCard.rows[0].comparison?.varianceTone, "positive");
  assert.match(positiveCard.rows[0].comparison!.variance, /\+\$25 favorable/);
  assert.equal(negativeCard.rows[0].comparison?.varianceTone, "negative");
  assert.match(negativeCard.rows[0].comparison!.variance, /-\$25 unfavorable/);
});
test("goals preserve lower-better overachievement, use objective weighting, and exclude invalid baseline spans", () => {
  const result = applyRecordedOutcomeEvidence(base, [
    record({ kind: "goal", subjectId: "kr-a", unit: "days", direction: "lower", baseline: 10, target: 5, actual: 4 }),
    record({ kind: "goal", subjectId: "kr-b", unit: "%", baseline: 0, target: 100, actual: 80 }),
    record({ kind: "goal", subjectId: "kr-c", unit: "%", baseline: 50, target: 50, actual: 80 }),
  ]).cards[2];
  assert.equal(result.value, "100%");
  assert.equal(result.rows[0].comparison!.varianceTone, "positive");
  assert.match(result.comparison!.note!, /2 of 3/);
});
test("schema rejects invalid dates, units, non-finite values, fractional counts and unsafe source links", () => {
  const { id, configId, createdBy, createdAt, updatedAt, ...input } = record();
  assert.equal(outcomeRecordInputSchema.safeParse({ ...input, actual: 0 }).success, true);
  for (const patch of [
    { periodEnd: "2026-02-30" }, { periodEnd: "2025-01-01" }, { unit: "EUR" },
    { actual: Infinity }, { actual: NaN }, { evidenceUrl: "javascript:alert(1)" },
    { kind: "customer", unit: "interactions", actual: 1.5 },
  ]) assert.equal(outcomeRecordInputSchema.safeParse({ ...input, ...patch }).success, false);
});