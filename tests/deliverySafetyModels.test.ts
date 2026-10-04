import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildModeledProjectPredictabilityMetric,
  buildPendingProjectRisk,
  labelInterventionScopeGap,
  scopedDivisionDeliveryIds,
} from "../server/deliverySafetyModels";

test("parent-division delivery-chain IDs stay scoped to the exact division", () => {
  const ids = scopedDivisionDeliveryIds("tenant-a", "tenant-a-DIV-PC");
  assert.deepEqual(ids, {
    valueStreamId: "tenant-a-vs-DIV-PC",
    artId: "tenant-a-art-DIV-PC-delivery-scope",
    teamId: "tenant-a-team-DIV-PC-delivery-scope",
  });
  assert.throws(() => scopedDivisionDeliveryIds("tenant-a", "tenant-b-DIV-PC"), /tenant-scoped delivery chain/);
});

test("a missing project risk is represented as an unassessed marker, not fabricated severity", () => {
  const risk = buildPendingProjectRisk("tenant-a", "tenant-a-project-1", "Climate adaptation");
  assert.equal(risk.configId, "tenant-a");
  assert.equal(risk.projectId, "tenant-a-project-1");
  assert.equal(risk.probability, "Not assessed");
  assert.equal(risk.impact, "Not assessed");
  assert.equal(risk.status, "review-required");
  assert.match(risk.name, /Model-only review marker/);
  assert.match(risk.mitigation, /not a finding of a realized or company-reported risk/);
  assert.equal(risk.owner, "Project owner to confirm");
});

test("a generated project metric carries modeled provenance and stays within percentage bounds", () => {
  const metric = buildModeledProjectPredictabilityMetric(
    "tenant-a",
    "tenant-a-project-1",
    "Regional claims modernization",
    127.4,
  );
  assert.equal(metric.metricKey, "delivery_predictability");
  assert.equal(metric.metricName, "Delivery predictability (modeled planning)");
  assert.equal(metric.currentValue, "100");
  assert.equal(metric.unit, "percentage");
  assert.equal(metric.configId, "tenant-a");
  assert.equal(metric.projectId, "tenant-a-project-1");
});

test("an unlinked recommendation discloses its missing scope without assigning it", () => {
  assert.equal(
    labelInterventionScopeGap("Review the recommendation"),
    "[scope:unassigned; reason:insufficient-context] Review the recommendation",
  );
  assert.equal(
    labelInterventionScopeGap("[scope:company] Review the recommendation"),
    "[scope:company] Review the recommendation",
  );
});