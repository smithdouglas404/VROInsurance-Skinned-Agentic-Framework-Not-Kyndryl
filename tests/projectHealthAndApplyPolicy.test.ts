import assert from "node:assert/strict";
import test from "node:test";
import { projectHealth } from "../shared/projectHealth";
import { checkTenantApplyMode } from "../shared/tenantApplyPolicy";

const project = { id: "p", status: "active" };
const service = { id: "s", projectId: "p", status: "healthy" };
const gate = { id: "g", projectId: "p", decision: "block", riskScore: 81, createdAt: "2026-10-06" };
test("project health traces a red gate without changing recorded delivery", () => {
  const health = projectHealth(project, [service], [], [gate]);
  assert.equal(health.status, "critical");
  assert.equal(health.recordedDeliveryStatus, "active");
  assert.equal(health.healthTrace.reasons[0].id, "g");
});
test("resolved incidents and superseded gates cannot keep health red", () => {
  const health = projectHealth(project, [service], [{ id: "i", serviceId: "s", status: "resolved", severity: "sev1" }],
    [gate, { ...gate, id: "g2", createdAt: "2026-10-07", decision: "proceed", riskScore: 5 }]);
  assert.equal(health.status, "active");
});
test("signals cannot cross project links or conceal recorded critical delivery", () => {
  assert.equal(projectHealth(project, [{ ...service, projectId: "other", status: "down" }], [], [{ ...gate, projectId: "other" }]).status, "active");
  assert.equal(projectHealth({ ...project, status: "critical" }, [service], [], []).status, "critical");
  assert.equal(projectHealth(project, [{ ...service, status: "degraded" }], [], []).status, "at-risk");
  const completed = projectHealth({ ...project, status: "completed" }, [service], [], [gate]);
  assert.equal(completed.status, "critical");
  assert.equal(completed.recordedDeliveryStatus, "completed");
  assert.equal(completed.safeStage, "done");
});
test("all tenant reapply callers must choose overlay or explicitly confirm a reset", () => {
  assert.throws(() => checkTenantApplyMode(true), /Choose overlay/);
  assert.throws(() => checkTenantApplyMode(true, { mode: "replace" }), /explicit confirmation/);
  assert.equal(checkTenantApplyMode(true, { mode: "overlay" }), "overlay");
  assert.equal(checkTenantApplyMode(true, { mode: "replace", confirmReset: true }), "create-or-replace");
  assert.equal(checkTenantApplyMode(false), "create-or-replace");
});
