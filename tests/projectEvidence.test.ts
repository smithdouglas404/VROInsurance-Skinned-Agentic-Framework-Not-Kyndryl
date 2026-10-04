import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProjectEvidence } from "../shared/dataProvenance";

test("explicit modeled portfolio markers are labeled modeled", () => {
  assert.equal(classifyProjectEvidence({
    description: "Modeled portfolio initiative; not reported actuals.",
  }), "modeled");
  assert.equal(classifyProjectEvidence({
    description: "Proposed planning assumption, not a company-reported initiative.",
  }), "modeled");
  assert.equal(classifyProjectEvidence({
    aiInsight: "Modeled simulation — not reported actuals. Planning assumptions only.",
  }), "modeled");
  assert.equal(classifyProjectEvidence({
    aiInsight: "AI-generated project for Allianz transformation",
  }), "modeled");
  assert.equal(classifyProjectEvidence({
    aiInsight: "Modeled delivery insight: validate the next increment.",
  }), "modeled");
});

test("projects without an explicit provenance marker remain unverified, not hidden", () => {
  assert.equal(classifyProjectEvidence({
    description: "A project description without a reviewed source marker.",
  }), "unverified");
});