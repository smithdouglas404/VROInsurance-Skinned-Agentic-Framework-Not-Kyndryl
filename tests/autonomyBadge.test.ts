import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyIntervention, explainRouting } from "../client/src/components/AutonomyBadge";

test("modeled prompts stay distinct from approvals, dismissals, and execution", () => {
  assert.equal(classifyIntervention({
    status: "modeled",
    selfApproved: "true",
  }), "modeled-planning");

  assert.equal(classifyIntervention({
    status: "pending",
    triggerSource: "modeled_planning",
  }), "modeled-planning");

  assert.equal(classifyIntervention({
    status: "approved",
    triggerSource: "modeled_planning",
    approvedBy: "Owner",
  }), "human-approved");

  assert.equal(classifyIntervention({
    status: "executing",
    triggerSource: "modeled_planning",
    approvedBy: "Owner",
  }), "human-executing");

  assert.equal(classifyIntervention({
    status: "executing",
    triggerSource: "modeled_planning",
    isAutonomous: "true",
  }), "agent-executing");
  assert.match(explainRouting(
    { status: "executing", approvedBy: "Owner" },
    "human-executing",
  ), /completion is not asserted/i);
});
