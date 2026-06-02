import { test } from "node:test";
import assert from "node:assert/strict";
import { kpiTargetIsExpected } from "../server/whiteLabelWizard";

test("kpiTargetIsExpected: grounded-10k reported facts are NOT expected to have a target", () => {
  assert.equal(kpiTargetIsExpected({ source: "grounded-10k" }), false);
  assert.equal(kpiTargetIsExpected({ source: "GROUNDED-10K" }), false);
  assert.equal(kpiTargetIsExpected({ source: "  grounded-10k  " }), false);
});

test("kpiTargetIsExpected: genuinely target-bearing KPIs still expect a target", () => {
  assert.equal(kpiTargetIsExpected({ source: "seed" }), true);
  assert.equal(kpiTargetIsExpected({ source: "Fallback-industry" }), true);
  assert.equal(kpiTargetIsExpected({ source: null }), true);
  assert.equal(kpiTargetIsExpected({ source: undefined }), true);
  assert.equal(kpiTargetIsExpected({}), true);
  assert.equal(kpiTargetIsExpected({ source: "" }), true);
});
