import assert from "node:assert/strict";
import test from "node:test";
import { isAiRelatedProject } from "../shared/aiRelatedProject";

test("AI-related project emphasis requires an explicit reference and does not label every project as AI-enabled", () => {
  assert.equal(isAiRelatedProject({ name: "AI-assisted claims triage" }), true);
  assert.equal(isAiRelatedProject({ name: "Claims workflow", description: "Uses machine learning to route claims." }), true);
  assert.equal(isAiRelatedProject({ name: "Service modernization", description: "Improve service turnaround and customer outcomes." }), false);
  assert.equal(isAiRelatedProject({ name: "Retail transformation" }), false);
});
