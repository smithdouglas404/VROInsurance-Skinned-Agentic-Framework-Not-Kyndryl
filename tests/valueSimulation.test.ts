import { test } from "node:test";
import assert from "node:assert/strict";
import { applyScenarioCommand, createValueSimulation, replayValueSimulation, scenarioMetrics, scenarioTotals, type ValueSimulation } from "../shared/valueSimulation";

const projects = [{ id: "p1", name: "Claims transformation", status: "active" }, { id: "p2", name: "Policy servicing", status: "at-risk" }];
const startedAt = "2026-10-20T12:00:00.000Z";
const initial = () => createValueSimulation("allianz", projects, 2026, startedAt);
function pendingRun() {
  let run = initial();
  for (let i = 0; i < 100; i++) {
    run = applyScenarioCommand(run, { type: "step" });
    const review = run.reviews.find(r => r.status === "pending");
    if (review) return { run, review };
  }
  throw new Error("Expected a seeded material decline.");
}

test("scenario starts with no invented activity and never changes source records", () => {
  const source = structuredClone(projects);
  const run = initial();
  assert.deepEqual(run.events, []); assert.deepEqual(run.notifications, []);
  assert.equal(scenarioTotals(run).pending, 0);
  const changed = applyScenarioCommand(run, { type: "step" });
  assert.notDeepEqual(changed.current, run.current);
  const event = changed.events[0];
  assert.equal(event.scenarioId, run.scenarioId);
  assert.equal(event.seed, run.seed);
  assert.equal(event.at, startedAt);
  assert.equal(event.before, run.current[event.projectId][event.metric]);
  assert.equal(event.after, changed.current[event.projectId][event.metric]);
  assert.equal(scenarioTotals(changed)[event.metric],
    changed.projects.reduce((sum, project) => sum + changed.current[project.id][event.metric], 0) / changed.projects.length);
  assert.deepEqual(run.current, run.baseline);
  assert.deepEqual(projects, source);
});
test("seeded random changes are repeatable, bounded and baseline-safe", () => {
  let first = initial(), second = initial();
  const baseline = structuredClone(first.baseline);
  for (let i = 0; i < 100; i++) {
    first = applyScenarioCommand(first, { type: "step" });
    second = applyScenarioCommand(second, { type: "step" });
    for (const values of Object.values(first.current)) for (const metric of Object.keys(scenarioMetrics) as (keyof typeof scenarioMetrics)[])
      assert.ok(values[metric] >= 0 && values[metric] <= scenarioMetrics[metric].max);
  }
  assert.deepEqual(first, second);
  assert.deepEqual(first.baseline, baseline);
  assert.deepEqual(first, replayValueSimulation(first));
});
test("small changes recalculate without an agent notification or review", () => {
  let run = initial(), found = false;
  for (let i = 0; i < 100; i++) {
    const next = applyScenarioCommand(run, { type: "step" });
    const event = next.events.at(-1)!;
    if (!event.material) {
      assert.equal(next.notifications.length, run.notifications.length);
      assert.equal(next.reviews.length, run.reviews.length);
      found = true; break;
    }
    run = next;
  }
  assert.ok(found);
});
test("materiality gates notifications and declines create a review for the exact changed measure", () => {
  let run = initial();
  for (let i = 0; i < 100; i++) {
    const next = applyScenarioCommand(run, { type: "step" });
    const event = next.events.at(-1)!;
    if (event.material) {
      assert.equal(next.notifications.length, run.notifications.length + 1);
      if (event.after < event.before) {
        const review = next.reviews.find(r => r.eventId === event.id)!;
        assert.equal(review.projectId, event.projectId);
        assert.equal(review.metric, event.metric);
        assert.equal(review.proposedValue, event.before);
        assert.equal(review.createdAt, event.at);
        assert.equal(review.rationale.includes(`${event.before} → ${event.after}`), true);
      }
      return;
    }
    assert.equal(next.notifications.length, run.notifications.length);
    run = next;
  }
  assert.fail("Expected at least one material scenario change.");
});
test("approval changes only the linked scenario metric and records its cause", () => {
  const { run, review } = pendingRun();
  const result = applyScenarioCommand(run, { type: "decision", reviewId: review.id, decision: "approve", reason: "Restore the prior scenario level" });
  const event = result.events.at(-1)!;
  assert.equal(result.current[review.projectId][review.metric], review.proposedValue);
  assert.equal(event.kind, "approved-action");
  assert.equal(event.causeId, review.eventId);
  assert.equal(event.scenarioId, run.scenarioId);
  assert.equal(event.seed, run.seed);
  assert.equal(event.at, result.reviews.find(r => r.id === review.id)?.decisionAt);
  assert.equal(result.reviews.find(r => r.id === review.id)?.status, "approved");
  assert.equal(result.reviews.find(r => r.id === review.id)?.actor, "Device reviewer");
  assert.equal(run.reviews.find(r => r.id === review.id)?.status, "pending");
  assert.deepEqual(result.baseline, run.baseline);
  assert.deepEqual(result, replayValueSimulation(result));
  assert.throws(() => applyScenarioCommand(result, { type: "decision", reviewId: review.id, decision: "approve", reason: "Duplicate" }));
});
for (const decision of ["reject", "return", "defer"] as const) test(`${decision} records a reason without changing a metric`, () => {
  const { run, review } = pendingRun();
  const result = applyScenarioCommand(run, { type: "decision", reviewId: review.id, decision, reason: "Need a revised plan" });
  assert.deepEqual(result.current, run.current);
  assert.equal(result.notifications.at(-1)?.message.includes("No metric change"), true);
  assert.deepEqual(result, replayValueSimulation(result));
});
test("new observations supersede stale reviews instead of allowing stale approval", () => {
  let { run, review } = pendingRun();
  for (let i = 0; i < 100; i++) {
    run = applyScenarioCommand(run, { type: "step" });
    if (run.reviews.find(r => r.id === review.id)?.status === "superseded") break;
  }
  assert.equal(run.reviews.find(r => r.id === review.id)?.status, "superseded");
  assert.throws(() => applyScenarioCommand(run, { type: "decision", reviewId: review.id, decision: "approve", reason: "Outdated" }));
});
test("invalid creation, missing reviews and missing reasons fail explicitly", () => {
  assert.throws(() => createValueSimulation("allianz", [], 1));
  assert.throws(() => createValueSimulation("", projects, 1));
  assert.throws(() => createValueSimulation("allianz", projects, -1));
  assert.throws(() => createValueSimulation("allianz", projects, 1, "invalid-time"));
  const { run, review } = pendingRun();
  assert.throws(() => applyScenarioCommand(run, { type: "decision", reviewId: review.id, decision: "approve", reason: "" }));
  assert.throws(() => applyScenarioCommand(run, { type: "decision", reviewId: "foreign-review", decision: "approve", reason: "Unknown" }));
});
test("different tenant runs remain distinct, and action limits are enforced", () => {
  assert.notEqual(initial().configId, createValueSimulation("nextera", projects, 2026).configId);
  const full: ValueSimulation = { ...initial(), commands: Array.from({ length: 500 }, () => ({ type: "step" as const })) };
  assert.throws(() => applyScenarioCommand(full, { type: "step" }), /500/);
});
