import assert from "node:assert/strict";
import test from "node:test";
import { exactValueTrackedProjectIds } from "../client/src/lib/valueTracking";

test("value tracking requires an exact project ID or unique exact project name", () => {
  const projects = [
    { id: "p1", name: "Climate Prevention" },
    { id: "p2", name: "Claims Review" },
  ];
  const linked = exactValueTrackedProjectIds(projects, [
    { linkedProjects: ["p1"] },
    { linkedProjects: [" claims review "] },
    { linkedProjects: ["Climate"] },
  ]);
  assert.deepEqual([...linked].sort(), ["p1", "p2"]);
});

test("ambiguous project names do not create an inferred value link", () => {
  const projects = [
    { id: "p1", name: "Claims Review" },
    { id: "p2", name: " claims review " },
  ];
  const linked = exactValueTrackedProjectIds(projects, [{ linkedProjects: ["Claims Review"] }]);
  assert.equal(linked.size, 0);
});
