import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregateProjectBudgets, normalizeProjectBudget, parseBudgetNumber, formatBudgetAggregate, formatRecordedBudget } from "../shared/projectBudget";
import { summarizeProjectStatuses } from "../shared/projectStatus";

test("mixed legacy USD and explicit $m never invent a common scale", () => {
  const summary = aggregateProjectBudgets([
    { id: "legacy", budgetTotal: "197.5", budgetSpent: "30", budgetUnit: "USD" },
    { id: "explicit", budgetTotal: "725.3", budgetSpent: "125.3", budgetUnit: "$m" },
  ]);
  assert.equal(summary.totalBudget, null);
  assert.equal(summary.totalSpent, null);
  assert.equal(summary.utilizationPct, null);
  assert.equal(summary.byCurrency.USD.total, 725_300_000);
  assert.deepEqual(summary.excluded.map(record => record.id), ["legacy"]);
  assert.match(formatBudgetAggregate(summary), /\$725\.3M.*1\/2.*1 records excluded/);
  assert.equal(formatRecordedBudget("197.5", "USD"), "197.5 USD");
  assert.equal(formatRecordedBudget("18", "USD millions"), "$18M");
});

test("explicit scales normalize; different currencies are grouped, never converted", () => {
  const summary = aggregateProjectBudgets([
    { budgetTotal: "1.25", budgetSpent: ".5", budgetUnit: "USD million" },
    { budgetTotal: "250", budgetSpent: "100", budgetUnit: "$k" },
    { budgetTotal: "2", budgetSpent: "1", budgetUnit: "million GBP" },
    { budgetTotal: "10", budgetSpent: "0", budgetUnit: "EUR units" },
  ]);
  assert.equal(summary.byCurrency.USD.total, 1_500_000);
  assert.equal(summary.byCurrency.USD.spent, 600_000);
  assert.equal(summary.byCurrency.USD.utilizationPct, 40);
  assert.equal(summary.byCurrency.GBP.total, 2_000_000);
  assert.equal(summary.byCurrency.EUR.spent, 0);
  assert.equal(summary.currency, null);
  assert.equal(summary.totalBudget, null);
});

test("budget labels omit presentation disclaimers without changing stored-unit aggregation", () => {
  const unit = "USD millions (illustrative; not company-reported)";
  assert.equal(formatRecordedBudget("18", unit), "$18M");
  assert.equal(formatRecordedBudget("18", "USD (currency or scale not established)"), "18 USD");
  assert.equal(normalizeProjectBudget({ budgetTotal: "18", budgetUnit: unit }).total, null);
  assert.equal(unit, "USD millions (illustrative; not company-reported)");
});

test("value-stream budget formatting compacts normalized USD without changing stored amounts or currency", () => {
  const summary = aggregateProjectBudgets([
    { budgetTotal: "434", budgetSpent: "120", budgetUnit: "USD millions" },
    { budgetTotal: "2", budgetSpent: "1", budgetUnit: "million EUR" },
  ]);

  assert.equal(formatBudgetAggregate(summary), "$434M (1/2 records); €2M (1/2 records)");
  assert.equal(
    formatBudgetAggregate(summary, "total", { compactCurrency: true }),
    "$434M (1/2 records); €2M (1/2 records)",
  );
  assert.equal(summary.byCurrency.USD.total, 434_000_000);
});

test("missing spending is not zero; zero and incomplete pair coverage are explicit", () => {
  const summary = aggregateProjectBudgets([
    { id: "missing", budgetTotal: "4", budgetSpent: null, budgetUnit: "$m" },
    { id: "zero", budgetTotal: "2", budgetSpent: "0", budgetUnit: "$m" },
  ]);
  assert.equal(summary.byCurrency.USD.totalCount, 2);
  assert.equal(summary.byCurrency.USD.spentCount, 1);
  assert.equal(summary.byCurrency.USD.pairedCount, 1);
  assert.equal(summary.totalSpent, null);
  assert.equal(summary.excluded.length, 1);
  assert.equal(normalizeProjectBudget({ budgetTotal: 2, budgetSpent: null }).utilizationPct, null);
  assert.equal(normalizeProjectBudget({ budgetTotal: 2, budgetSpent: 0 }).utilizationPct, 0);
});

test("strict finite numbers and explicit units only", () => {
  for (const value of [null, undefined, "", " ", "20junk", "Infinity", NaN, Infinity, -1]) {
    assert.equal(parseBudgetNumber(value), null);
  }
  for (const budgetUnit of ["USD", "$", "m", null, "¥m", "unknown"]) {
    assert.equal(normalizeProjectBudget({ budgetTotal: 10, budgetUnit }).total, null);
  }
  assert.equal(formatRecordedBudget(null, "$m"), "Awaiting entry");
  assert.equal(aggregateProjectBudgets([]).totalBudget, null);
  const overflow = aggregateProjectBudgets([
    { budgetTotal: Number.MAX_VALUE, budgetSpent: 1, budgetUnit: "USD units" },
    { budgetTotal: Number.MAX_VALUE, budgetSpent: 1, budgetUnit: "USD units" },
  ]);
  assert.equal(overflow.totalBudget, null);
  assert.ok(Number.isFinite(overflow.byCurrency.USD.total));
});

test("observed portfolio statuses normalize and planning is outside assessed denominator", () => {
  const summary = summarizeProjectStatuses([
    ...Array.from({ length: 12 }, () => ({ status: "active" })),
    ...Array.from({ length: 2 }, () => ({ status: "at_risk" })),
    ...Array.from({ length: 7 }, () => ({ status: "planning" })),
  ]);
  assert.equal(summary.total, 21);
  assert.equal(summary.green, 12);
  assert.equal(summary.amber, 2);
  assert.equal(summary.red, 0);
  assert.equal(summary.planning, 7);
  assert.equal(summary.assessed, 14);
  assert.equal(summary.healthDenominator, 14);
  assert.equal(summary.healthScore, 86);
});

test("status aliases, unknown and other neutral coverage are honest", () => {
  const summary = summarizeProjectStatuses([
    { status: " GREEN " }, { status: "Critical" }, { status: "Blocked" },
    { status: "delayed" }, { status: null }, { status: "not-real" }, { status: "on hold" },
  ]);
  assert.equal(summary.green, 1);
  assert.equal(summary.red, 2);
  assert.equal(summary.amber, 1);
  assert.equal(summary.unknown, 2);
  assert.equal(summary.other, 1);
  assert.equal(summary.neutral, 3);
  assert.equal(summary.healthScore, 25);
  assert.equal(summarizeProjectStatuses([{ status: "planning" }]).healthScore, null);
});