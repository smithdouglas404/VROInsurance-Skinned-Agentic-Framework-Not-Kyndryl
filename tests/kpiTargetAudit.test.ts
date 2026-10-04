import { test } from "node:test";
import assert from "node:assert/strict";
import {
  hasExplicitUndisclosedOperatingProfitDisclosure,
} from "../shared/dataProvenance";
import { kpiTargetIsExpected } from "../server/whiteLabelWizard";

test("kpiTargetIsExpected: grounded-10k reported facts are NOT expected to have a target", () => {
  assert.equal(kpiTargetIsExpected({ source: "grounded-10k" }), false);
  assert.equal(kpiTargetIsExpected({ source: "GROUNDED-10K" }), false);
  assert.equal(kpiTargetIsExpected({ source: "  grounded-10k  " }), false);
});

test("kpiTargetIsExpected: Allianz FY2025 filing facts are reported results, not target-bearing KPIs", () => {
  assert.equal(kpiTargetIsExpected({
    source: "Allianz Group Annual Report 2025, printed p. 212",
  }), false);
  assert.equal(kpiTargetIsExpected({
    source: "Allianz FY2025 Financial Supplement, Property-Casualty by region 12M",
  }), false);
});

test("kpiTargetIsExpected: genuinely target-bearing KPIs still expect a target", () => {
  assert.equal(kpiTargetIsExpected({ source: "seed" }), true);
  assert.equal(kpiTargetIsExpected({ source: "Fallback-industry" }), true);
  assert.equal(kpiTargetIsExpected({ source: null }), true);
  assert.equal(kpiTargetIsExpected({ source: undefined }), true);
  assert.equal(kpiTargetIsExpected({}), true);
  assert.equal(kpiTargetIsExpected({ source: "" }), true);
});

test("explicitly undisclosed segment operating profit is not a missing-data failure", () => {
  assert.equal(hasExplicitUndisclosedOperatingProfitDisclosure({
    name: "Operating profit (loss)",
    status: "not-disclosed",
    value2023: "—",
    value2024: "—",
    source: "The source table has no separately attributed row for this division; dash is not zero.",
  }), true);
  assert.equal(hasExplicitUndisclosedOperatingProfitDisclosure({
    name: "Operating profit (loss)",
    status: "not-disclosed",
    value2023: "—",
    value2024: "—",
    source: "No separate target is stated in this source.",
  }), false);
});
