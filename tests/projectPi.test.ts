import assert from "node:assert/strict";
import test from "node:test";
import { formatCurrentPi, formatProjectPi, parsePlannedPis } from "../shared/projectPi";
import { generateProjectInsights } from "../client/src/lib/projectAIInsights";

test("PI identifiers are preserved rather than treated as a progress count", () => {
  assert.equal(formatProjectPi("2026.3", "5"), "PI 2026.3 · 5 planned PIs");
  assert.equal(formatProjectPi("PI 2026.10", 1), "PI 2026.10 · 1 planned PI");
  assert.equal(formatCurrentPi("FY26-Q3"), "PI FY26-Q3");
});

test("missing identifiers and invalid plan counts have no invented defaults", () => {
  assert.equal(formatProjectPi(null, null), "PI not recorded · planned PI count not recorded");
  for (const value of [null, undefined, "", "5abc", "0", -1, 2.5]) {
    assert.equal(parsePlannedPis(value), null);
  }
});

test("project insights preserve expected ROI decimals and do not invent IRR or NPV", () => {
  const insights = generateProjectInsights({
    id: "test", name: "Test", expectedROI: "38.2%", currentPI: "2026.3",
    totalPIs: 5, budgetTotal: 18.5, budgetSpent: 5.4, budgetUnit: "$m",
  });
  assert.ok(insights.executiveSummary.includes("38.2%"));
  assert.equal(insights.pmoSignals.find(s => s.title === "PI execution")?.metric, "PI 2026.3 · 5 planned PIs");
  assert.ok(insights.vroValue.some(s => s.metric === "38.2%"));
  assert.ok(!JSON.stringify(insights).includes("NPV"));
  assert.ok(!insights.executiveSummary.includes("IRR"));
  assert.ok(!insights.recommendations.some(s => s.detail.includes("portfolio hurdle")));
});

test("project insights do not misread an IRR narrative as expected ROI", () => {
  const insights = generateProjectInsights({ id: "test", name: "Test", expectedROI: "$10m NPV · 28.7% IRR" });
  assert.ok(!insights.vroValue.some(s => s.title === "Expected ROI · planning estimate"));
  assert.ok(!insights.executiveSummary.includes("28.7%"));
});