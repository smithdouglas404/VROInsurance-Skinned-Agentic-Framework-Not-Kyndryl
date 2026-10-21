import test from "node:test";
import assert from "node:assert/strict";
import type { BusinessCaseLifecycle } from "../shared/businessCaseLifecycle";
import { createValueOperations } from "../shared/valueOperations";
import { synchronizeValueCase } from "../shared/valueOperationsEngine";

test("return closes the sponsor review without reopening it before the owner resubmits", () => {
  const state = createValueOperations("tenant");
  const record = {
    configId: "tenant", caseId: "case", ownerActorId: "cio", version: 1, revision: 1,
    stage: "draft", intake: { name: "Policy document review", skillBundle: [] }, decisions: [],
  } as unknown as BusinessCaseLifecycle;
  const at = "2026-10-21T12:00:00.000Z";
  synchronizeValueCase(state, record, at);
  const original = state.reviews[0];
  assert.equal(original.status, "pending");
  record.decisions.push({ id: "decision", reviewId: original.id, gate: "sponsor", decision: "return",
    actorId: "segment-lead", actorRole: "editor", notes: "Confirm the workload baseline.",
    at, revision: 1, snapshot: structuredClone(record.intake) });
  record.stage = "returned";
  record.version = 2;
  synchronizeValueCase(state, record, at);
  assert.equal(original.status, "returned");
  assert.equal(state.reviews.filter(row => row.status === "pending").length, 0);
  assert.equal(state.notifications.filter(row => row.status === "waiting").length, 0);
  assert.equal(state.notifications.find(row => row.id === "decision:decision")?.recipient, "cio");
  const saved = structuredClone(state);
  synchronizeValueCase(state, record, at);
  assert.deepEqual(state, saved, "Repeated reads do not recreate a review or repeat the decision notice.");

  record.stage = "draft";
  record.version = 3;
  record.revision = 2;
  synchronizeValueCase(state, record, at);
  assert.equal(state.reviews.filter(row => row.status === "pending").length, 1);
  assert.equal(state.reviews[0].caseVersion, 3);
  assert.deepEqual(state.reviews[0].decisions, []);
  assert.equal(state.notifications[0].recipient, "Business sponsors");
});

test("an obsolete pending review from a returned case is superseded without inventing an approval", () => {
  const state = createValueOperations("tenant");
  const record = {
    configId: "tenant", caseId: "case", ownerActorId: "cio", version: 2, revision: 1,
    stage: "draft", intake: { name: "Policy document review", skillBundle: [] }, decisions: [],
  } as unknown as BusinessCaseLifecycle;
  const at = "2026-10-21T12:00:00.000Z";
  synchronizeValueCase(state, record, at);
  record.stage = "returned";
  synchronizeValueCase(state, record, at);
  assert.equal(state.reviews[0].status, "superseded");
  assert.deepEqual(state.reviews[0].decisions, []);
  assert.equal(state.notifications[0].status, "completed");
  const saved = structuredClone(state);
  synchronizeValueCase(state, record, at);
  assert.deepEqual(state, saved);
});
