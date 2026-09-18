import { test } from "node:test";
import assert from "node:assert/strict";
import { simulationProjectReference, isModeledSimulationSource } from "../server/agentSimulation";

test("simulation links retain the database ID across project renames", () => {
  assert.deepEqual(simulationProjectReference({ id: "tenant-div-re-project", name: "Re: Cedant & Treaty Operations" }), {
    projectId: "tenant-div-re-project", projectName: "Re: Cedant & Treaty Operations",
  });
});
test("annual report and CSR observations are never simulation drift candidates", () => {
  assert.equal(isModeledSimulationSource("2025 Annual Report p. 12"), false);
  assert.equal(isModeledSimulationSource("https://www.pacificlife.com/home/corporate-social-responsibility.html"), false);
  assert.equal(isModeledSimulationSource(null), false);
  assert.equal(isModeledSimulationSource("Modeled simulation: VRO Analytics"), true);
});