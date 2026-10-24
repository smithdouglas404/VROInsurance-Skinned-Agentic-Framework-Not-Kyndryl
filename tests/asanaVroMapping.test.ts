import test from "node:test";
import assert from "node:assert/strict";
import { approvedVroProjectIdFromLifecycle, isAsanaGid } from "@shared/asanaVroMapping";

const approved = {
  caseId: "case-1",
  configId: "allianz",
  stage: "converted",
  projectId: "project-1",
  decisions: [
    { gate: "investment", decision: "approve" },
    { gate: "sponsor", decision: "approve-for-assessment" },
  ],
};

test("only a current investment-approved lifecycle can map an Asana task to a project", () => {
  assert.equal(approvedVroProjectIdFromLifecycle(approved, "case-1", "allianz"), "project-1");
  assert.equal(approvedVroProjectIdFromLifecycle({ ...approved, stage: "draft" }, "case-1", "allianz"), null);
  assert.equal(approvedVroProjectIdFromLifecycle({ ...approved, projectId: null }, "case-1", "allianz"), null);
  assert.equal(approvedVroProjectIdFromLifecycle({ ...approved, decisions: [{ gate: "investment", decision: "reject" }] }, "case-1", "allianz"), null);
  assert.equal(approvedVroProjectIdFromLifecycle(approved, "other-case", "allianz"), null);
  assert.equal(approvedVroProjectIdFromLifecycle(approved, "case-1", "another-tenant"), null);
});

test("Asana task IDs must be numeric GIDs", () => {
  assert.equal(isAsanaGid("1219844405350146"), true);
  assert.equal(isAsanaGid(""), false);
  assert.equal(isAsanaGid("../other-project"), false);
  assert.equal(isAsanaGid(1219844405350146), false);
});
