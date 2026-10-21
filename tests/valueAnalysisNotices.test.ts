import assert from "node:assert/strict";
import test from "node:test";
import { createValueOperations } from "../shared/valueOperations";
import { publishFinancialAnalysisNotices } from "../shared/valueFinancialNarrative";

function fixture() {
  const state = createValueOperations("tenant");
  state.events.push({ id: "change", caseId: "case", projectId: "project", at: "2026-10-21T09:00:00Z",
    type: "review_decision", actor: "reviewer", summary: "Approved amendment", snapshot: {},
    material: true, skillVersionIds: [], aiStatus: "completed" });
  state.analyses.push({ id: "analysis", eventId: "change", at: "2026-10-21T09:01:00Z", text: "Review the revised forecast.", error: null });
  return state;
}

test("validated analysis notifies its scoped owner once, with a usable case link", () => {
  const state = fixture();
  assert.equal(publishFinancialAnalysisNotices(state, {}, "2026-10-21T09:02:00Z"), false);
  assert.equal(publishFinancialAnalysisNotices(state, { case: "owner" }, "2026-10-21T09:02:00Z"), true);
  assert.equal(state.notifications.length, 1);
  assert.equal(state.notifications[0].recipient, "owner");
  assert.equal(state.notifications[0].eventId, "change");
  assert.equal(state.notifications[0].status, "information");
  assert.equal(state.notifications[0].href, "/value-operations?case=case");
  assert.equal(publishFinancialAnalysisNotices(state, { case: "owner" }, "2026-10-21T09:03:00Z"), false);
});

test("failed or superseded responses never send an insights-ready notice", () => {
  const state = fixture();
  state.analyses.unshift({ ...state.analyses[0], id: "newer", error: "Failed validation" });
  assert.equal(publishFinancialAnalysisNotices(state, { case: "owner" }, "2026-10-21T09:02:00Z"), false);
  assert.equal(state.notifications.length, 0);
  state.analyses.shift();
  state.events[0].aiStatus = "failed";
  assert.equal(publishFinancialAnalysisNotices(state, { case: "owner" }, "2026-10-21T09:02:00Z"), false);
});
