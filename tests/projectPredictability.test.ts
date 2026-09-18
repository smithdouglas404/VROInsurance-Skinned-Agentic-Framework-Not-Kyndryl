import { test } from "node:test";
import assert from "node:assert/strict";
import { averageProjectPredictability } from "../shared/projectPredictability";

const projects = (values: unknown[]) => values.map(predictability => ({ predictability }));

test("different portfolio averages no longer collapse to the same whole percentage", () => {
  assert.equal(averageProjectPredictability(projects(["71%", "85%", "58%"])), 71.3);
  assert.equal(averageProjectPredictability(projects(["69%", "85%", "58%"])), 70.7);
});

test("theme predictability is calculated from its own project membership", () => {
  assert.equal(averageProjectPredictability(projects(["62%", "68%"])), 65);
  assert.equal(averageProjectPredictability([]), null);
});

test("missing and invalid values do not become zero or affect the average", () => {
  assert.equal(averageProjectPredictability(projects([null, undefined, "", "unknown", "71% bad", -1, 101, Infinity, NaN, {}, true])), null);
  assert.equal(averageProjectPredictability(projects([" 80.5% ", 60, undefined])), 70.3);
  assert.equal(averageProjectPredictability(projects([0, "100%"])), 50);
});

test("equal saved percentages remain equal without artificial variation", () => {
  assert.equal(averageProjectPredictability(projects(["71%", "71%"])), 71);
  assert.equal(averageProjectPredictability(projects(["70%", "72%"])), 71);
});