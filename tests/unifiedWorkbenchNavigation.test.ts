import assert from "node:assert/strict";
import test from "node:test";
import { unifiedWorkbenchRecordPath } from "../client/src/lib/unifiedWorkbenchNavigation";

test("V2 record deep links stay in the approved workbench", () => {
  assert.equal(unifiedWorkbenchRecordPath("project", "project 1"), "/value-office?tab=projects&project=project%201");
  assert.equal(unifiedWorkbenchRecordPath("case", "case/2"), "/value-office?tab=business-cases&case=case%2F2");
  assert.equal(unifiedWorkbenchRecordPath("opportunity", "opp-3"), "/value-office?tab=opportunities&opportunity=opp-3");
});

test("V2 record deep links reject empty identifiers", () => {
  assert.throws(() => unifiedWorkbenchRecordPath("project", "   "), /record ID is required/);
});
