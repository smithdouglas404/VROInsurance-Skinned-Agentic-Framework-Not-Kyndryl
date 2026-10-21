import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLIANZ_VRO_CONFIG_ID, applyVroCommand, calculateVroValue, createVroWorkspace,
  defaultVroRequestFields, parseVroWorkspace, vroAreas, vroInputsSchema,
  VroConflictError, VroInputError, type VroCommand,
} from "../shared/vroAgent";

const now = "2026-10-19T12:00:00.000Z";
const fresh = () => createVroWorkspace(ALLIANZ_VRO_CONFIG_ID, now);
const closeTo = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.001, `${a} != ${b}`);

test("all four annual presets reproduce the supplied capacity and cash formulas", () => {
  const expected = [
    [3_330_000, 360_000, 2_970_000, 1_782_000],
    [3_024_000, 157_500, 2_866_500, 1_719_900],
    [2_839_680, 324_000, 2_515_680, 1_509_408],
    [2_338_560, 158_400, 2_180_160, 1_308_096],
  ];
  vroAreas.forEach((area, index) => {
    const result = calculateVroValue(area.defaults);
    [result.grossCapacity, result.aiRunCosts, result.netCapacity, result.annualCashValue]
      .forEach((value, part) => closeTo(value, expected[index][part]));
    assert.equal(result.paybackMonths, null);
  });
});
test("additional levers use residual pools and cannot duplicate the baseline cost", () => {
  const inputs = { ...vroAreas[0].defaults, containmentPct: 20, ahtCutPct: 50, afterCallReductionPct: 50, qualityAvoidancePct: 50 };
  const value = calculateVroValue(inputs);
  assert.throws(() => calculateVroValue({ ...inputs, afterCallReductionPct: undefined as unknown as number }));
  assert.throws(() => calculateVroValue({ ...inputs, qualityAvoidancePct: undefined as unknown as number }));
  closeTo(value.selfService, 2_400_000);
  closeTo(value.agentAssist, 4_800_000);
  closeTo(value.afterCall, 2_400_000);
  closeTo(value.quality, 1_200_000);
  assert.ok(value.grossCapacity <= inputs.volume * inputs.baselineCost);
  const full = calculateVroValue({ ...inputs, ahtCutPct: 100, afterCallReductionPct: 100, qualityAvoidancePct: 100 });
  closeTo(full.afterCall, 0);
  closeTo(full.quality, 0);
  closeTo(full.grossCapacity, inputs.volume * inputs.baselineCost);
});
test("cash endpoints, payback, zero volumes and negative value stay numerically correct", () => {
  const input = vroAreas[0].defaults;
  closeTo(calculateVroValue({ ...input, cashConversionPct: 0 }).annualCashValue, 0);
  const full = calculateVroValue({ ...input, cashConversionPct: 100, implementationCost: 2_970_000 });
  closeTo(full.paybackMonths!, 12);
  closeTo(full.yearOneRoiPct!, 0);
  closeTo(calculateVroValue({ ...input, volume: 0 }).annualCashValue, 0);
  const negative = calculateVroValue({ ...input, aiRunCost: 100, implementationCost: 500_000 });
  assert.ok(negative.annualCashValue < 0);
  assert.equal(negative.paybackMonths, null);
  assert.equal(vroInputsSchema.safeParse({ ...input, containmentPct: 101 }).success, false);
  assert.equal(vroInputsSchema.safeParse({ ...input, volume: NaN }).success, false);
});
test("starter runs populate every business area with truthful engine-only attribution", () => {
  const workspace = fresh();
  assert.equal(workspace.runs.length, 8);
  for (const area of vroAreas) {
    const runs = workspace.runs.filter(r => r.area === area.id);
    assert.equal(runs.find(r => r.risk === "low")!.status, "completed");
    assert.equal(runs.find(r => r.risk === "high")!.status, "awaiting_review");
    assert.ok(runs.every(r => r.steps.length === 5 && r.events[0].actor === "Workflow engine"));
    assert.equal(workspace.scenarios[area.id].inputs.cashConversionPct, 60);
  }
});
test("domain-specific request edits trigger high-risk review even from a low-risk selection", () => {
  for (const area of vroAreas) {
    const result = applyVroCommand(fresh(), {
      type: "create_run", id: `risk-test-${area.id}`, area: area.id, risk: "low",
      fields: defaultVroRequestFields(area.id, "high"),
    }, "reviewer", now);
    assert.equal(result.runs[0].status, "awaiting_review");
    assert.equal(result.runs[0].steps[2].status, "paused");
    assert.ok(result.runs[0].steps.slice(3).every(step => step.status === "queued"));
  }
});
test("scenario changes remain isolated per area and do not rewrite a saved run snapshot", () => {
  const original = fresh();
  const command: VroCommand = {
    type: "save_scenario", area: "retail", expectedVersion: 1,
    inputs: { ...original.scenarios.retail.inputs, volume: 17, cashConversionPct: 95 },
    actions: [true, false, true],
  };
  const changed = applyVroCommand(original, command, "owner", now);
  assert.equal(changed.scenarios.retail.inputs.volume, 17);
  assert.equal(changed.scenarios.retail.updatedBy, "owner");
  assert.deepEqual(changed.scenarios.commercial, original.scenarios.commercial);
  assert.deepEqual(changed.runs, original.runs);
  assert.equal(original.scenarios.retail.version, 1);
  assert.throws(() => applyVroCommand(changed, command, "owner"), VroConflictError);
  assert.deepEqual(parseVroWorkspace(JSON.parse(JSON.stringify(changed)), ALLIANZ_VRO_CONFIG_ID), changed);
});
test("supporting-data requests pause until submission and a fresh explicit approval", () => {
  let state = fresh();
  const runId = "starter-health-high";
  const decide = (action: "request_data" | "submit_data" | "approve", decisionId: string, notes: string, surchargePct?: number) => {
    const run = state.runs.find(r => r.id === runId)!;
    return applyVroCommand(state, {
      type: "decide", runId, expectedVersion: run.version, decisionId, action, notes,
      ...(surchargePct === undefined ? {} : { surchargePct }),
    }, "underwriter", now);
  };
  state = decide("request_data", "decision-request-1", "Please supply the rider eligibility details.");
  assert.equal(state.runs.find(r => r.id === runId)!.status, "awaiting_data");
  assert.throws(() => decide("approve", "decision-invalid-1", "", 10), VroConflictError);
  state = decide("submit_data", "decision-submit-1", "Eligibility documentation and rider scope supplied.");
  assert.equal(state.runs.find(r => r.id === runId)!.status, "awaiting_review");
  assert.throws(() => decide("approve", "decision-invalid-2", ""), VroInputError);
  state = decide("approve", "decision-approve-1", "Reviewed supporting documents.", 12);
  const completed = state.runs.find(r => r.id === runId)!;
  assert.equal(completed.status, "completed");
  assert.ok(completed.steps.every(step => step.status === "completed"));
  assert.equal(completed.events.at(-1)!.surchargePct, 12);
  assert.equal(completed.events.at(-1)!.actor, "underwriter");
});
test("decline cancels the downstream policy update and a closed run cannot be reopened", () => {
  const command: VroCommand = {
    type: "decide", runId: "starter-life-high", expectedVersion: 1,
    decisionId: "decline-event-01", action: "decline", notes: "Exposure outside acceptance.",
  };
  const next = applyVroCommand(fresh(), command, "reviewer", now);
  const declined = next.runs.find(r => r.id === command.runId)!;
  assert.equal(declined.status, "declined");
  assert.ok(declined.steps.slice(2).every(step => step.status === "cancelled"));
  assert.throws(() => applyVroCommand(next, { ...command, decisionId: "new-event-01", expectedVersion: 2 }, "reviewer"), VroConflictError);
});
test("duplicate creates and human actions replay exactly once; conflicting reuse fails", () => {
  const command: VroCommand = {
    type: "create_run", id: "create-replay-01", area: "retail", risk: "low",
    fields: defaultVroRequestFields("retail", "high"),
  };
  const once = applyVroCommand(fresh(), command, "editor", now);
  assert.deepEqual(applyVroCommand(once, command, "editor", now), once);
  assert.throws(() => applyVroCommand(once, { ...command, risk: "high" }, "editor"), VroConflictError);
  const approve: VroCommand = {
    type: "decide", runId: command.id, decisionId: "approve-replay-01",
    expectedVersion: 1, action: "approve", notes: "", surchargePct: 7.5,
  };
  const approved = applyVroCommand(once, approve, "reviewer", now);
  assert.deepEqual(applyVroCommand(approved, approve, "reviewer", now), approved);
  assert.throws(() => applyVroCommand(approved, { ...approve, surchargePct: 9 }, "reviewer"), VroConflictError);
});
test("invalid request fields, foreign workspace storage and corrupted history are rejected", () => {
  assert.throws(() => applyVroCommand(fresh(), {
    type: "create_run", area: "retail", risk: "low", id: "invalid-fields-01", fields: {},
  }, "editor"), VroInputError);
  assert.throws(() => parseVroWorkspace(fresh(), "other-company"), VroInputError);
  const bad = fresh();
  bad.runs[0].steps = [];
  assert.throws(() => parseVroWorkspace(bad, ALLIANZ_VRO_CONFIG_ID));
});
