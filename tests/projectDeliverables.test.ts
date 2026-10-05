import { test } from "node:test";
import assert from "node:assert/strict";
import { computeProjectDeliverables } from "../shared/projectDeliverables";

test("project deliverable totals win over a generic feature scaffold", () => {
  assert.deepEqual(
    computeProjectDeliverables({
      deliverablesDone: 12,
      deliverablesTotal: 20,
      featureCount: 4,
      featureDoneCount: 1,
    }),
    { completed: 12, total: 20 },
  );
});

test("proposed project totals retain their own zero-of-three plan", () => {
  assert.deepEqual(
    computeProjectDeliverables({
      deliverablesDone: 0,
      deliverablesTotal: 3,
      featureCount: 3,
      featureDoneCount: 0,
    }),
    { completed: 0, total: 3 },
  );
});

test("features are used when the project has no planned deliverable totals", () => {
  assert.deepEqual(
    computeProjectDeliverables({
      featureCount: 5,
      featureDoneCount: 2,
    }),
    { completed: 2, total: 5 },
  );
});

test("story/task and timeline data remain fallbacks", () => {
  assert.deepEqual(
    computeProjectDeliverables({ storyCount: 8, storyDoneCount: 3, taskCount: 4, taskDoneCount: 2 }),
    { completed: 5, total: 12 },
  );
  assert.deepEqual(
    computeProjectDeliverables({ timelineTotal: 10, timelineElapsed: 4 }),
    { completed: 4, total: 10 },
  );
});