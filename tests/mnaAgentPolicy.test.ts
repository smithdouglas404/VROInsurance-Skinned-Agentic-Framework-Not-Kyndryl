import assert from "node:assert/strict";
import test from "node:test";
import { canAutoExecuteMnaAction, isValidMnaRuleKey } from "../shared/mnaAgentPolicy";
import { unsupportedMnaNumbers, unsupportedMnaTemporalClaims } from "../shared/mnaAgentGrounding";

test("M&A rule keys use stable lowercase slugs", () => {
  assert.equal(isValidMnaRuleKey("regulatory-escalation"), true);
  assert.equal(isValidMnaRuleKey("a1"), true);
  assert.equal(isValidMnaRuleKey("Regulatory"), false);
  assert.equal(isValidMnaRuleKey("a"), false);
  assert.equal(isValidMnaRuleKey("rule with spaces"), false);
});

test("HOOTL can only apply a changed, reversible workstream or milestone status", () => {
  assert.equal(canAutoExecuteMnaAction({
    mode: "hootl", actionType: "update_workstream_status", proposedStatus: "blocked", currentStatus: "in_progress",
  }), true);
  assert.equal(canAutoExecuteMnaAction({
    mode: "hootl", actionType: "update_milestone_status", proposedStatus: "in_progress", currentStatus: "not_started",
  }), true);
  assert.equal(canAutoExecuteMnaAction({
    mode: "hootl", actionType: "update_workstream_status", proposedStatus: "complete", currentStatus: "in_progress",
  }), false);
  assert.equal(canAutoExecuteMnaAction({
    mode: "hootl", actionType: "update_workstream_status", proposedStatus: "blocked", currentStatus: "complete",
  }), false);
  assert.equal(canAutoExecuteMnaAction({
    mode: "hootl", actionType: "update_workstream_status", proposedStatus: "blocked", currentStatus: "blocked",
  }), false);
  assert.equal(canAutoExecuteMnaAction({
    mode: "hitl", actionType: "update_workstream_status", proposedStatus: "blocked", currentStatus: "in_progress",
  }), false);
  assert.equal(canAutoExecuteMnaAction({
    mode: "hootl", actionType: "approve_financial_entry", proposedStatus: "in_progress", currentStatus: "pending",
  }), false);
});

test("agent numeric claims must be present in deal context, not in record IDs", () => {
  const context = {
    deal: { id: "deal-9876", dealValue: "$8,000,000", announcedAt: "2026-05-18", expectedCloseAt: "2027-10-01" },
    counts: { workstreams: 4 },
  };
  assert.deepEqual(unsupportedMnaNumbers(["The disclosed value is $8 million and 4 workstreams."], context), []);
  assert.deepEqual(unsupportedMnaNumbers(["A 2027 milestone is still open."], context), []);
  assert.deepEqual(unsupportedMnaNumbers(["The $58M combined case is positive."], context), ["$58M"]);
  assert.deepEqual(unsupportedMnaNumbers(["The deal includes $9 million of value."], context), ["$9 million"]);
});

test("agent does not call a future-dated risk overdue when there are no overdue records", () => {
  const context = { dealContext: { asOfDate: "2026-10-13", overdueItems: [] } };
  assert.deepEqual(unsupportedMnaTemporalClaims(["The risk is overdue until 2027-12-31."], context), ["overdue"]);
  assert.deepEqual(unsupportedMnaTemporalClaims(["No M&A risks are overdue."], context), []);
  assert.deepEqual(unsupportedMnaTemporalClaims(["A risk is due on 2027-12-31."], context), []);
});
