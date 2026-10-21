import test from "node:test";
import assert from "node:assert/strict";
import { financialNarrativeContext, financialNarrativeError, financialNarrativeFailure, reconcileFinancialNarratives } from "../shared/valueFinancialNarrative";
import { createValueOperations } from "../shared/valueOperations";
const inputs = { period: "FY2027", currency: "EUR", implementationCost: 1200000, operatingCost: 400000,
  volume: 480000, unitCost: 18, expectedBenefitPct: 18, cashConversionPct: 75,
  adoptionPct: 100, containmentPct: 100, handlingReductionPct: 18, aiRunCostPerUnit: 0, monthsToLaunch: 4 };
test("financial context freezes canonical net-capacity conversion and launch timing", () => {
  const source = { financials: inputs, previous: { approvedCaseFinancials: { ...inputs, cashConversionPct: 70 } } };
  const before = structuredClone(source), context = financialNarrativeContext(source);
  assert.equal(context.financialCalculations.length, 2);
  assert.equal(context.financialCalculations[0].calculated.grossAnnualBenefit, 1555200);
  assert.equal(context.financialCalculations[0].calculated.annualCashBenefit, 866400);
  assert.equal(context.financialCalculations[0].calculated.firstYearCashBenefit, 577600);
  assert.equal(context.financialChanges[0].annualCashBenefit, 57760);
  assert.deepEqual(source, before);
});
test("a conservative reduction can quote its magnitude and funding gap without replaying AI", () => {
  const state = createValueOperations("tenant"), at = "2026-10-21T10:00:00.000Z";
  state.events.push({ id: "approved", caseId: "case", projectId: null, at, type: "review_decision", actor: "reviewer",
    summary: "Conservative forecast approved", snapshot: { financials: { ...inputs, cashConversionPct: 70 },
      review: { sourceEventId: "proposed" } }, material: true, skillVersionIds: [], aiStatus: "failed" },
  { id: "proposed", caseId: "case", projectId: null, at, type: "amendment_requested", actor: "owner",
    summary: "Amend forecast", snapshot: { approvedCaseFinancials: inputs }, material: false,
    skillVersionIds: [], aiStatus: "not-required" });
  state.analyses.push({ id: "analysis", eventId: "approved", at,
    text: "Annual cash €808,640, a reduction of €57,760. First-year cash €539,093; funding gap €660,907.",
    error: financialNarrativeFailure });
  assert.equal(reconcileFinancialNarratives(state, at, () => "validation-receipt"), true);
  assert.equal(state.analyses[0].error, null);
  assert.equal(state.events.find(e => e.id === "approved")?.aiStatus, "completed");
  assert.equal(state.events[0].type, "analysis_revalidated");
  assert.equal((state.events[0].snapshot as { paidReplay: boolean }).paidReplay, false);
  assert.equal(reconcileFinancialNarratives(state, at, () => "duplicate"), false);
  state.analyses[0].text = "Gross annual benefit €76,800.";
  assert.equal(reconcileFinancialNarratives(state, at, () => "rejection-receipt"), true);
  assert.equal(state.events.find(e => e.id === "approved")?.aiStatus, "failed");
  assert.equal(state.events[0].type, "analysis_validation_rejected");
  assert.equal(state.analyses[0].text, "Gross annual benefit €76,800.", "Keep the original response for audit.");
});
test("valid currency formats and compact rounding reconcile, invented arithmetic does not", () => {
  const context = financialNarrativeContext({ financials: inputs, previous: { financials: { ...inputs, cashConversionPct: 70 } } });
  for (const text of ["€1,555,200 gross; €866,400 annual cash; €577,600 first year.",
    "€1.56M gross and EUR 866.4K annual cash.", "€57,760 change.", "€1.55 million gross."])
    assert.equal(financialNarrativeError(text, context), null, text);
  for (const text of ["€76,800 gross.", "€57,600 annual cash.", "€3,840 improvement.", "-€866,400 annual cash.",
    "Gross benefit €76,800.", "Unsupported $999M, with no source.", "Unsupported EUR 999 million."])
    assert.ok(financialNarrativeError(text, context), text);
  assert.equal(financialNarrativeError("75% is a forecast, not achieved cash.", context), null);
});
