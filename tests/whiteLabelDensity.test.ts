import { test } from "node:test";
import assert from "node:assert/strict";
import {
  completeProjectMetrics,
  densityTopUp,
  DENSITY_TARGETS,
  INTERVENTION_KINDS,
  modeledDensityInterventionDecision,
} from "../server/whiteLabelDensity";

test("densityTopUp: returns 0 when already at or above the floor", () => {
  assert.equal(densityTopUp(6, 6, 7), 0); // exactly at floor
  assert.equal(densityTopUp(7, 6, 7), 0); // above floor
  assert.equal(densityTopUp(20, 6, 7), 0); // well above
});

test("densityTopUp: tops up to target when below the floor", () => {
  assert.equal(densityTopUp(0, 6, 7), 7); // empty → target
  assert.equal(densityTopUp(5, 6, 7), 2); // one short of floor → reach target
  assert.equal(densityTopUp(3, 6, 7), 4);
});

test("densityTopUp: never returns a negative top-up", () => {
  assert.equal(densityTopUp(10, 3, 4), 0);
  assert.ok(densityTopUp(2, 3, 4) >= 0);
});

test("densityTopUp: reaching the floor always lands at >= target rows", () => {
  for (const { min, target } of [
    DENSITY_TARGETS.features,
    DENSITY_TARGETS.resources,
    DENSITY_TARGETS.milestones,
    DENSITY_TARGETS.dependencies,
    DENSITY_TARGETS.interventions,
  ]) {
    for (let have = 0; have < min; have++) {
      const total = have + densityTopUp(have, min, target);
      assert.ok(total >= target, `have=${have} min=${min} target=${target} → total=${total}`);
    }
  }
});

test("modeled density prompts do not claim observed events or realized outcomes", () => {
  const context = {
    shortName: "Proposed — member support",
    team: "Member Team",
    feature: "claims status",
    discipline: "data engineering",
  };
  for (const kind of INTERVENTION_KINDS) {
    const prompt = kind.build(context);
    assert.match(prompt.description, /Modeled planning prompt/i);
    assert.match(prompt.description, /No .* asserted/i);
    assert.match(prompt.impact, /Potential .* only/i);
    assert.doesNotMatch(
      `${prompt.title} ${prompt.description} ${prompt.action} ${prompt.impact}`,
      /approved baseline|trending above|is amber|restores .* velocity/i,
    );
  }
});

test("density reconciliation clears only generated decisions and preserves later human decisions", () => {
  const generatedStates = [
    { status: "pending", isAutonomous: "false", selfApproved: "false" },
    { status: "approved", approvedBy: "Portfolio Lead", approvedAt: new Date() },
    { status: "dismissed", dismissedBy: "Portfolio Lead", dismissedAt: new Date() },
    { status: "executing", isAutonomous: "false", selfApproved: "false" },
  ];
  for (const state of generatedStates) {
    assert.equal(modeledDensityInterventionDecision(state)?.status, "modeled");
  }
  assert.equal(
    modeledDensityInterventionDecision({ status: "approved", approvedBy: "user", approvedAt: new Date() }),
    null,
  );
  assert.equal(
    modeledDensityInterventionDecision({ status: "dismissed", dismissedBy: "editor", dismissedAt: new Date() }),
    null,
  );
  assert.equal(
    modeledDensityInterventionDecision({
      status: "executing",
      approvedBy: "user",
      approvedAt: new Date(),
      isAutonomous: "false",
      selfApproved: "false",
    }),
    null,
  );
});

test("story floor: existing features below storiesPerFeature are topped up, those at/above are left alone", () => {
  const sf = DENSITY_TARGETS.storiesPerFeature;
  // A feature with 0 stories needs the full floor.
  assert.equal(densityTopUp(0, sf, sf), sf);
  // A feature one story short reaches exactly the floor.
  assert.equal(densityTopUp(sf - 1, sf, sf), 1);
  // A feature already at or above the floor is untouched (idempotent re-run).
  assert.equal(densityTopUp(sf, sf, sf), 0);
  assert.equal(densityTopUp(sf + 2, sf, sf), 0);
});

test("completeProjectMetrics completes planning metrics without inventing realized returns", () => {
  const result = completeProjectMetrics({
    id: "tenant-project-a",
    status: "active",
    budgetTotal: "0",
    budgetSpent: null,
    expectedRoi: "0%",
    roiValue: null,
    scopeTotal: 0,
    scopeDelivered: 0,
    deliverablesTotal: 0,
    deliverablesDone: 0,
    velocity: "0",
    predictability: null,
    flowEfficiency: "0%",
  });

  for (const [key, value] of Object.entries(result)) {
    if (key === "expectedRoi" || key === "realizedRoi" || key === "npv") continue;
    assert.ok(value > 0, `${key} must be positive`);
  }
  assert.equal(result.expectedRoi, 0);
  assert.equal(result.realizedRoi, 0);
  assert.ok(result.budgetSpent <= result.budgetTotal);
  assert.ok(result.scopeDelivered <= result.scopeTotal);
  assert.ok(result.deliverablesDone <= result.deliverablesTotal);
  assert.ok(result.realizedRoi <= result.expectedRoi);
});

test("completeProjectMetrics is stable but varied across project rows", () => {
  const first = completeProjectMetrics({ id: "tenant-project-a", status: "active" });
  const replay = completeProjectMetrics({ id: "tenant-project-a", status: "active" });
  const second = completeProjectMetrics({ id: "tenant-project-b", status: "active" });

  assert.deepEqual(first, replay);
  assert.notDeepEqual(first, second);
});

test("completeProjectMetrics respects planning and completed lifecycle stages", () => {
  const planning = completeProjectMetrics({ id: "planning-demo-project", status: "planning" });
  assert.equal(planning.budgetSpent, 0);
  assert.equal(planning.realizedRoi, 0);
  assert.equal(planning.scopeDelivered, 0);
  assert.equal(planning.deliverablesDone, 0);

  const completed = completeProjectMetrics({ id: "completed-demo-project", status: "completed" });
  assert.equal(completed.scopeDelivered, completed.scopeTotal);
  assert.equal(completed.deliverablesDone, completed.deliverablesTotal);
});

test("completeProjectMetrics repairs positive but implausible values", () => {
  const result = completeProjectMetrics({
    id: "tenant-project-extreme",
    status: "active",
    budgetTotal: "99999",
    budgetSpent: "88888",
    expectedRoi: "999%",
    roiValue: "500%",
    scopeTotal: 999999,
    scopeDelivered: 888888,
    deliverablesTotal: 9999,
    deliverablesDone: 8888,
    velocity: "9999",
    predictability: "300%",
    flowEfficiency: "900%",
  });

  assert.ok(result.budgetTotal <= 500);
  assert.ok(result.budgetSpent <= result.budgetTotal);
  assert.equal(result.expectedRoi, 999);
  assert.equal(result.realizedRoi, 500);
  assert.ok(result.scopeTotal <= 5000);
  assert.ok(result.scopeDelivered <= result.scopeTotal);
  assert.ok(result.deliverablesTotal <= 200);
  assert.ok(result.deliverablesDone <= result.deliverablesTotal);
  assert.ok(result.velocity <= 200);
  assert.ok(result.predictability <= 100);
  assert.ok(result.flowEfficiency <= 85);
});

test("completeProjectMetrics preserves plausible curated project values", () => {
  const result = completeProjectMetrics({
    id: "tenant-project-curated",
    status: "active",
    budgetTotal: "42.5",
    budgetSpent: "18.4",
    expectedRoi: "24%",
    roiValue: "8.5%",
    scopeTotal: 240,
    scopeDelivered: 98,
    deliverablesTotal: 18,
    deliverablesDone: 7,
    velocity: "41",
    predictability: "79%",
    flowEfficiency: "48%",
  });

  assert.equal(result.budgetTotal, 42.5);
  assert.equal(result.budgetSpent, 18.4);
  assert.equal(result.expectedRoi, 24);
  assert.equal(result.realizedRoi, 8.5);
  assert.equal(result.scopeTotal, 240);
  assert.equal(result.scopeDelivered, 98);
  assert.equal(result.deliverablesTotal, 18);
  assert.equal(result.deliverablesDone, 7);
  assert.equal(result.velocity, 41);
  assert.equal(result.predictability, 79);
  assert.equal(result.flowEfficiency, 48);
});

test("DENSITY_TARGETS: every floor is <= its target and matches the §12 bar bands", () => {
  assert.ok(DENSITY_TARGETS.features.min <= DENSITY_TARGETS.features.target);
  assert.ok(DENSITY_TARGETS.resources.min <= DENSITY_TARGETS.resources.target);
  assert.ok(DENSITY_TARGETS.milestones.min <= DENSITY_TARGETS.milestones.target);
  assert.ok(DENSITY_TARGETS.dependencies.min <= DENSITY_TARGETS.dependencies.target);
  assert.ok(DENSITY_TARGETS.interventions.min <= DENSITY_TARGETS.interventions.target);
  // §12: 3–5 features, 6–8 resources, 3–6 milestones, 2–4 dependencies per project.
  assert.equal(DENSITY_TARGETS.features.min, 3);
  assert.equal(DENSITY_TARGETS.resources.min, 6);
  assert.equal(DENSITY_TARGETS.milestones.min, 3);
  assert.equal(DENSITY_TARGETS.dependencies.min, 2);
  assert.equal(DENSITY_TARGETS.storiesPerFeature, 3);
});

import { INTERVENTION_KINDS } from "../server/whiteLabelDensity";

type Ctx = { shortName: string; team: string; feature: string; discipline: string };
const ctxA: Ctx = { shortName: "Claims Acceleration", team: "Claims Team", feature: "Intake Automation", discipline: "data engineering" };
const ctxB: Ctx = { shortName: "Customer Experience", team: "Customer Team", feature: "Self-Serve Portal", discipline: "UX design" };

test("interventions: every kind references the project context (no static template strings)", () => {
  for (const kind of INTERVENTION_KINDS) {
    const c = kind.build(ctxA);
    const blob = `${c.title} ${c.description} ${c.action} ${c.impact}`;
    assert.ok(
      blob.includes(ctxA.shortName),
      `${kind.type} should mention the project short name`,
    );
  }
});

test("interventions: the SAME kind reads differently across two projects", () => {
  for (const kind of INTERVENTION_KINDS) {
    const a = kind.build(ctxA);
    const b = kind.build(ctxB);
    assert.notEqual(a.action, b.action, `${kind.type} action must differ across projects`);
    assert.notEqual(a.impact, b.impact, `${kind.type} impact must differ across projects`);
    assert.notEqual(a.title, b.title, `${kind.type} title must differ across projects`);
  }
});

test("interventions: within ONE project, no two kinds share an action string", () => {
  const actions = INTERVENTION_KINDS.map((k) => k.build(ctxA).action);
  assert.equal(new Set(actions).size, actions.length, "all kinds must produce distinct actions");
});

test("interventions: builder is deterministic for identical context", () => {
  for (const kind of INTERVENTION_KINDS) {
    const a = kind.build(ctxA);
    const b = kind.build({ ...ctxA });
    assert.deepEqual(a, b, `${kind.type} must be deterministic`);
  }
});

test("interventions: a distinct project name alone differentiates the text (no prefix collision)", () => {
  // Two projects that share team, feature, and discipline but have different
  // full names must still produce non-identical cards — the full project name
  // is the per-project discriminator the density pass uses for `shortName`.
  const shared = { team: "Platform Team", feature: "Core Modernization", discipline: "DevOps" };
  const p1: Ctx = { ...shared, shortName: "Platform Modernization Wave 1" };
  const p2: Ctx = { ...shared, shortName: "Platform Modernization Wave 2" };
  for (const kind of INTERVENTION_KINDS) {
    const a = kind.build(p1);
    const b = kind.build(p2);
    assert.notEqual(a.title, b.title, `${kind.type} title must differ`);
    assert.notEqual(a.action, b.action, `${kind.type} action must differ`);
    assert.notEqual(a.impact, b.impact, `${kind.type} impact must differ`);
  }
});
