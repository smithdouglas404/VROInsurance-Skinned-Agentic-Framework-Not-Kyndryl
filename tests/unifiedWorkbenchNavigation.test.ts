import assert from "node:assert/strict";
import test from "node:test";
import { unifiedWorkbenchRecordId, unifiedWorkbenchRecordPath } from "../client/src/lib/unifiedWorkbenchNavigation";

test("V2 record deep links stay in the approved workbench", () => {
  assert.equal(unifiedWorkbenchRecordPath("project", "project 1"), "/value-office?tab=projects&project=project%201");
  assert.equal(unifiedWorkbenchRecordPath("case", "case/2"), "/value-office?tab=business-cases&case=case%2F2");
  assert.equal(unifiedWorkbenchRecordPath("opportunity", "opp-3"), "/value-office?tab=opportunities&opportunity=opp-3");
});

test("V2 record deep links reject empty identifiers", () => {
  assert.throws(() => unifiedWorkbenchRecordPath("project", "   "), /record ID is required/);
});

test("V2 deep links restore selected opportunity, case, and project", () => {
  assert.equal(unifiedWorkbenchRecordId("?tab=opportunities&opportunity=opp-3"), "opp-3");
  assert.equal(unifiedWorkbenchRecordId("?tab=business-cases&case=case%2F2"), "case/2");
  assert.equal(unifiedWorkbenchRecordId("?tab=projects&project=project%201"), "project 1");
  assert.equal(unifiedWorkbenchRecordId("?tab=projects"), null);
});
