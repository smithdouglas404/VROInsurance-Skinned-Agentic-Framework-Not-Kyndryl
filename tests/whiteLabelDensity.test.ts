import { test } from "node:test";
import assert from "node:assert/strict";
import { densityTopUp, DENSITY_TARGETS } from "../server/whiteLabelDensity";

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
