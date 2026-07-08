import { test } from "node:test";
import assert from "node:assert/strict";
import {
  toTrackedFields,
  diffWorkPackages,
  buildSnapshot,
  formatReviewComment,
  type Snapshot,
  type WorkPackageReview,
} from "../server/openProjectReviewAgent";
import type { OpenProjectWorkPackage } from "../server/openProjectClient";

function wp(overrides: Partial<OpenProjectWorkPackage> = {}): OpenProjectWorkPackage {
  return {
    id: 101,
    subject: "Migrate policy admin system",
    type: "Task",
    status: "In progress",
    percentageDone: 40,
    startDate: "2026-06-01",
    dueDate: "2026-09-30",
    priority: "High",
    assignee: "A. Rivera",
    description: "",
    lockVersion: 1,
    ...overrides,
  } as OpenProjectWorkPackage;
}

test("toTrackedFields normalizes null/undefined to empty defaults", () => {
  const fields = toTrackedFields(wp({ priority: undefined, assignee: undefined, percentageDone: undefined, dueDate: undefined, startDate: undefined } as any));
  assert.equal(fields.priority, "");
  assert.equal(fields.assignee, "");
  assert.equal(fields.percentageDone, 0);
  assert.equal(fields.dueDate, "");
  assert.equal(fields.startDate, "");
  assert.equal(fields.subject, "Migrate policy admin system");
});

test("buildSnapshot keys entries by string work-package id", () => {
  const snap = buildSnapshot([wp({ id: 7 }), wp({ id: 8, subject: "Other" })]);
  assert.deepEqual(Object.keys(snap).sort(), ["7", "8"]);
  assert.equal(snap["8"].subject, "Other");
});

test("diffWorkPackages: unchanged work packages produce no entries", () => {
  const current = [wp()];
  const prev = buildSnapshot(current);
  assert.deepEqual(diffWorkPackages(prev, current), []);
});

test("diffWorkPackages: new work package flagged isNew with no field changes", () => {
  const prev: Snapshot = {};
  const changed = diffWorkPackages(prev, [wp({ id: 55 })]);
  assert.equal(changed.length, 1);
  assert.equal(changed[0].isNew, true);
  assert.deepEqual(changed[0].changes, []);
});

test("diffWorkPackages: reports each tracked field change with from/to", () => {
  const before = [wp()];
  const prev = buildSnapshot(before);
  const now = [wp({ status: "Closed", percentageDone: 100 })];
  const changed = diffWorkPackages(prev, now);
  assert.equal(changed.length, 1);
  assert.equal(changed[0].isNew, false);
  const byField = Object.fromEntries(changed[0].changes.map(c => [c.field, c]));
  assert.deepEqual(byField.status, { field: "status", from: "In progress", to: "Closed" });
  assert.deepEqual(byField.percentageDone, { field: "percentageDone", from: 40, to: 100 });
  assert.equal(changed[0].changes.length, 2);
});

test("diffWorkPackages: ignores untracked fields like description", () => {
  const before = [wp()];
  const prev = buildSnapshot(before);
  const now = [wp({ description: "totally new text" } as any)];
  assert.deepEqual(diffWorkPackages(prev, now), []);
});

const review: WorkPackageReview = {
  insight: "Progress jumped from 40% to 100% while status closed.",
  recommendation: "Confirm acceptance criteria were verified before closure.",
  methodologyRecommendations: ["Run a team retro on estimation accuracy."],
};

test("formatReviewComment lists detected changes and all three review sections", () => {
  const comment = formatReviewComment(review, [
    { field: "status", from: "In progress", to: "Closed" },
    { field: "assignee", from: "", to: "A. Rivera" },
  ], false);
  assert.match(comment, /AI Delivery Review/);
  assert.match(comment, /changes detected during sync/);
  assert.match(comment, /- status: In progress → Closed/);
  assert.match(comment, /- assignee: \(empty\) → A\. Rivera/);
  assert.match(comment, /\*\*Insight:\*\* Progress jumped/);
  assert.match(comment, /\*\*Recommendation:\*\* Confirm acceptance/);
  assert.match(comment, /\*\*Methodology recommendations:\*\*/);
  assert.match(comment, /- Run a team retro/);
});

test("formatReviewComment marks new work packages instead of listing changes", () => {
  const comment = formatReviewComment(review, [], true);
  assert.match(comment, /new work package detected/);
  assert.doesNotMatch(comment, /changes detected/);
});

test("formatReviewComment omits methodology section when list is empty", () => {
  const comment = formatReviewComment({ ...review, methodologyRecommendations: [] }, [], true);
  assert.doesNotMatch(comment, /Methodology recommendations/);
});
