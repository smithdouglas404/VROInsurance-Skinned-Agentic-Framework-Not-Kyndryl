import assert from "node:assert/strict";
import test from "node:test";
import { portfolioProjectHealth } from "../shared/vroPortfolio";

test("portfolio health is green only when all project statuses are on track", () => {
  const result = portfolioProjectHealth([
    { id: "p1", name: "Project 1", status: "On Track" },
    { id: "p2", name: "Project 2", status: "green" },
  ]);
  assert.equal(result.state, "green");
  assert.equal(result.projectCount, 2);
  assert.deepEqual(result.drivers, []);
});

test("critical and blocked projects drive red health; at-risk and unknown statuses remain visible", () => {
  const critical = portfolioProjectHealth([{ id: "p1", name: "Blocked project", status: "Blocked" }]);
  assert.equal(critical.state, "red");
  assert.deepEqual(critical.drivers.map(project => project.id), ["p1"]);

  const atRisk = portfolioProjectHealth([
    { id: "p2", name: "Late project", status: "Delayed" },
    { id: "p3", name: "Unclassified project", status: "Needs review" },
  ]);
  assert.equal(atRisk.state, "amber");
  assert.deepEqual(atRisk.drivers.map(project => project.id), ["p2", "p3"]);
});

test("empty and loading portfolios never receive an invented green rating", () => {
  assert.equal(portfolioProjectHealth(undefined, true).state, "loading");
  assert.equal(portfolioProjectHealth([]).state, "unknown");
});
