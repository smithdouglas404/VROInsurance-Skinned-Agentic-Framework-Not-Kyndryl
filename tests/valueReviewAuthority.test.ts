import test from "node:test";
import assert from "node:assert/strict";
import { canDecideValueReview, eligibleValueGateReviewers } from "../shared/valueReviewInbox";
import type { ValueReview } from "../shared/valueOperations";
import type { BusinessCaseLifecycle } from "../shared/businessCaseLifecycle";

const record = { caseId: "case-a", ownerActorId: "requester", version: 7 } as BusinessCaseLifecycle;
const review = { caseId: "case-a", kind: "amendment", status: "pending", recipient: null,
  recipientRole: "admin", sender: "requester", caseVersion: 7 } as ValueReview;
test("unassigned oversight is usable by an independent administrator, never its requester", () => {
  assert.equal(canDecideValueReview(review, record, { actorId: "reviewer", role: "admin" }), true);
  assert.equal(canDecideValueReview(review, record, { actorId: "requester", role: "admin" }), false);
  for (const role of ["editor", "cfo", "viewer"])
    assert.equal(canDecideValueReview(review, record, { actorId: "reviewer", role }), false);
});
test("oversight cannot bypass a named assignee and funding still requires explicit assignment", () => {
  assert.equal(canDecideValueReview({ ...review, recipient: "another-admin" }, record, { actorId: "reviewer", role: "admin" }), false);
  assert.equal(canDecideValueReview({ ...review, status: "approved" }, record, { actorId: "reviewer", role: "admin" }), false);
  for (const kind of ["sponsor", "investment"] as const)
    assert.equal(canDecideValueReview({ ...review, kind }, record, { actorId: "reviewer", role: "admin" }), false);
  assert.equal(canDecideValueReview({ ...review, recipientRole: "owner" }, record, { actorId: "reviewer", role: "admin" }), false);
});
test("project activation review is an independent Admin-only Action Inbox decision", () => {
  const projectReview: ValueReview = { ...review, kind: "project-approval", recipientRole: "admin" };
  assert.equal(canDecideValueReview(projectReview, record, { actorId: "reviewer", role: "admin" }), true);
  assert.equal(canDecideValueReview(projectReview, record, { actorId: "requester", role: "admin" }), false);
  for (const role of ["editor", "cfo", "viewer"])
    assert.equal(canDecideValueReview(projectReview, record, { actorId: "reviewer", role }), false);
});
test("executive approval is a separate Admin-only gate and respects named assignment", () => {
  const executive: ValueReview = { ...review, kind: "executive", caseVersion: 7 };
  const people = [
    { id: "admin", role: "admin", name: "Admin" },
    { id: "cfo", role: "cfo", name: "CFO" },
    { id: "editor", role: "editor", name: "Editor" },
  ];
  assert.equal(canDecideValueReview(executive, record, { actorId: "admin", role: "admin" }), true);
  assert.equal(canDecideValueReview({ ...executive, recipient: "other-admin" }, record, { actorId: "admin", role: "admin" }), false);
  assert.equal(canDecideValueReview(executive, record, { actorId: "cfo", role: "cfo" }), false);
  assert.equal(canDecideValueReview(executive, record, { actorId: "editor", role: "editor" }), false);
  assert.deepEqual(eligibleValueGateReviewers(executive, { ...record, decisions: [] }, people).map(person => person.id), ["admin"]);
});
