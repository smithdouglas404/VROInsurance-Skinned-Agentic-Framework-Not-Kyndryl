import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGroundedPlanningCompanyOkrs } from "../server/companyPlanningOkrs";

test("grounded planning OKRs keep source objectives and label every modeled measurement", () => {
  const result = buildGroundedPlanningCompanyOkrs(
    [
      { objective: "Improve customer experience", keyResult: "Resolve service issues earlier" },
      { objective: "Increase operational efficiency", metric: "Cost-to-serve" },
      { objective: "Strengthen resilience" },
      { objective: "Deliver responsible growth" },
      { objective: "Improve risk controls" },
      { objective: "An additional objective outside the planning floor" },
    ],
    "FY2026 planning",
  );

  assert.equal(result.length, 5);
  assert.equal(result[0].objective.includes("Improve customer experience"), true);
  assert.equal(result[0].objective.includes("Resolve service issues earlier"), true);
  assert.equal(result[0].owner, "Owner to confirm; not identified in source");
  assert.equal(result[0].fiscalYear, "FY2026 planning");
  assert.equal(result[0].keyResults.length, 3);
  for (const okr of result) {
    for (const keyResult of okr.keyResults) {
      assert.equal(keyResult.currentValue, "0");
      assert.equal(keyResult.targetValue, "100");
      assert.equal(keyResult.unit, "%");
      assert.match(keyResult.dataSource, /modeled planning controls, not Allianz-reported results or approved targets/i);
    }
  }
  assert.equal(result.some(okr => okr.objective.includes("An additional objective")), false);
});

test("planning OKR generation skips blank objectives instead of fabricating goals", () => {
  const result = buildGroundedPlanningCompanyOkrs([
    { objective: " " },
    { objective: "Continue business as usual" },
  ], "");

  assert.equal(result.length, 1);
  assert.equal(result[0].objective, "Proposed planning objective: Continue business as usual");
  assert.match(result[0].fiscalYear, /^FY\d{4} planning$/);
});