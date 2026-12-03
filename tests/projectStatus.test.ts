import { test } from "node:test";
import assert from "node:assert/strict";
import { displayStatusFromDeliveryIndicators, getProjectStatus } from "../shared/projectStatus";

test("delivery status is independent of priority", () => {
  const project = { status: "at-risk", priority: "medium" };
  assert.equal(getProjectStatus(project.status).label, "At Risk");
  assert.equal(getProjectStatus(project.status).tone, "amber");
  assert.equal(getProjectStatus({ status: "active", priority: "critical" }.status).label, "On Track");
});

test("legacy and API aliases have identical health labels and colors", () => {
  for (const value of ["active", "green", "on-track", "in-progress", "In Progress"]) {
    assert.deepEqual(getProjectStatus(value), { key: "on-track", label: "On Track", tone: "green" });
  }
  for (const value of ["amber", "at-risk", "AT RISK", "at_risk"]) {
    assert.deepEqual(getProjectStatus(value), { key: "at-risk", label: "At Risk", tone: "amber" });
  }
  assert.deepEqual(getProjectStatus("red"), getProjectStatus("critical"));
});

test("planning, completed and paused projects retain their actual lifecycle status", () => {
  assert.equal(getProjectStatus("planning").label, "Planning");
  assert.equal(getProjectStatus("planning").tone, "neutral");
  assert.equal(getProjectStatus("completed").label, "Completed");
  assert.equal(getProjectStatus("on-hold").label, "On Hold");
  assert.equal(getProjectStatus("cancelled").label, "Cancelled");
});

test("delayed and blocked projects are explicit, not silently on track", () => {
  assert.deepEqual(getProjectStatus("delayed"), { key: "delayed", label: "Delayed", tone: "amber" });
  assert.deepEqual(getProjectStatus("behind"), getProjectStatus("delayed"));
  assert.deepEqual(getProjectStatus("blocked"), { key: "blocked", label: "Blocked", tone: "red" });
});

test("missing or unrecognized status does not fabricate healthy or critical status", () => {
  for (const status of [null, undefined, "", "unknown", "medium", 1, {}, "new-status"]) {
    assert.deepEqual(getProjectStatus(status), { key: "unknown", label: "Not Assessed", tone: "neutral" });
  }
});

test("weak measured delivery indicators show active MetLife work as at risk without changing stored status", () => {
  assert.equal(displayStatusFromDeliveryIndicators("active", "62%", "44%"), "at-risk");
  assert.equal(displayStatusFromDeliveryIndicators("active", 54, 48), "at-risk");
  assert.equal(displayStatusFromDeliveryIndicators("active", "74%", "52%"), "on-track");
  assert.equal(displayStatusFromDeliveryIndicators("critical", "82%", "72%"), "critical");
  assert.equal(displayStatusFromDeliveryIndicators("completed", "30%", "20%"), "completed");
});