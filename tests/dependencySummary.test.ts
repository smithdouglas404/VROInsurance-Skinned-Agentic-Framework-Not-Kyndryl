import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeProjectDependencies } from "../server/dependencySummary";

test("dependency counts separate project links, external factors, and unresolved targets", () => {
  const summary = summarizeProjectDependencies([
    { targetProjectId: "project-b" },
    { targetProjectId: null },
    { targetProjectId: "   " },
    { targetProjectId: "missing-project" },
  ], new Set(["project-a", "project-b"]));

  assert.deepEqual(summary, {
    dependencyCount: 1,
    projectDependencyCount: 1,
    externalFactorCount: 2,
    unresolvedDependencyCount: 1,
    dependencyRecordCount: 4,
  });
});