import assert from "node:assert/strict";
import test from "node:test";
import { computeBusinessCaseAiops } from "../server/businessCaseAiops";

test("prospective planning projects without delivery signals are not scored as OpRisk Proceed 0", () => {
  const result = computeBusinessCaseAiops({
    businessCaseId: "case-proposed",
    linkedProjectNames: ["project-proposed"],
    projects: [{
      id: "project-proposed",
      name: "Proposed project",
      status: "planning",
      predictability: null,
      flowEfficiency: null,
      budgetSpent: null,
      scopeDelivered: 0,
      deliverablesDone: 0,
    } as any],
    services: [],
    incidents: [],
    deployGates: [],
  });

  assert.equal(result.source, "none");
  assert.equal(result.selection.operationalRiskScore, 0);
  assert.match(result.selection.drivers[0], /risk is not assessed/i);
  assert.match(result.resource.headroomRationale, /Not assessed/i);
  assert.equal(result.selection.citations[0]?.label, "Proposed project");
});
