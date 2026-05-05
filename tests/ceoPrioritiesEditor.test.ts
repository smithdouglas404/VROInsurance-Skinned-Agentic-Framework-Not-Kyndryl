/**
 * Regression test for the CEOPrioritiesPanel editor save flow.
 *
 * The editor reads the active config's `strategicPlan` field, spreads it
 * into the next PATCH payload, and overwrites only `ceoPriorities`. If the
 * existing strategic plan can't be parsed (corrupted JSON, wrong type) we
 * MUST refuse to save — otherwise we'd silently wipe `name`, `period`,
 * `pillars`, `financialTargets`, etc. on disk.
 *
 * This file pins that fail-fast contract on `readStrategicPlan`.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readStrategicPlan } from '../client/src/components/CEOPrioritiesPanel.tsx';

test('readStrategicPlan: well-formed JSON string round-trips into an object', () => {
  const active = {
    strategicPlan: JSON.stringify({
      name: 'Grow, Simplify and Transform',
      period: '2024-2026',
      pillars: [{ name: 'Grow' }],
      ceoPriorities: ['Stakeholder Engagement'],
    }),
  };
  const plan = readStrategicPlan(active);
  assert.equal(plan.name, 'Grow, Simplify and Transform');
  assert.equal(plan.period, '2024-2026');
  assert.deepEqual(plan.pillars, [{ name: 'Grow' }]);
  assert.deepEqual(plan.ceoPriorities, ['Stakeholder Engagement']);
});

test('readStrategicPlan: pre-parsed object is returned as-is (preserving every field)', () => {
  const active = {
    strategicPlan: {
      name: 'Plan',
      financialTargets: { revenueTarget: '10B' },
      ceoPriorities: [{ text: 'p', pillarName: 'Grow' }],
    },
  };
  const plan = readStrategicPlan(active);
  assert.deepEqual(plan, active.strategicPlan);
});

test('readStrategicPlan: missing/empty strategicPlan returns {} (first-time tagging is allowed)', () => {
  assert.deepEqual(readStrategicPlan({}), {});
  assert.deepEqual(readStrategicPlan({ strategicPlan: undefined }), {});
  assert.deepEqual(readStrategicPlan({ strategicPlan: null }), {});
  assert.deepEqual(readStrategicPlan({ strategicPlan: '' }), {});
  assert.deepEqual(readStrategicPlan(null), {});
  assert.deepEqual(readStrategicPlan(undefined), {});
  assert.deepEqual(readStrategicPlan('not-an-object'), {});
});

test('readStrategicPlan: malformed JSON throws (so save is refused, NOT silently overwritten)', () => {
  // The classic corruption case: a half-written JSON string. Defaulting to
  // {} here would clobber every other strategic plan field on the next
  // PATCH. We must throw.
  const active = { strategicPlan: '{"name": "Plan", "pillars": [' };
  assert.throws(() => readStrategicPlan(active), /corrupted|invalid JSON|refused/i);
});

test('readStrategicPlan: JSON that parses to an array is rejected (wrong shape)', () => {
  // Arrays parse fine but aren't a strategic plan record. Must throw to
  // protect existing fields.
  const active = { strategicPlan: '["a","b"]' };
  assert.throws(() => readStrategicPlan(active), /unexpected shape|refused/i);
});

test('readStrategicPlan: JSON that parses to a primitive is rejected (wrong shape)', () => {
  const active = { strategicPlan: '42' };
  assert.throws(() => readStrategicPlan(active), /unexpected shape|refused/i);
});

test('readStrategicPlan: pre-parsed array form is rejected (wrong shape)', () => {
  // Defensive: caller could hand us already-parsed garbage too.
  const active = { strategicPlan: [1, 2, 3] };
  assert.throws(() => readStrategicPlan(active), /unexpected shape|refused/i);
});

test('readStrategicPlan: regression — a corrupted plan does NOT silently zero-out other fields', () => {
  // End-to-end intent: simulate the editor save path. If we couldn't read
  // the existing plan we must NOT produce a payload that drops name/period.
  const active = { strategicPlan: '{not-json' };
  let payload: Record<string, unknown> | null = null;
  try {
    const plan = readStrategicPlan(active);
    payload = { ...plan, ceoPriorities: ['New'] };
  } catch {
    // expected — payload stays null and the mutation never PATCHes
  }
  assert.equal(payload, null, 'editor must NOT build a PATCH payload from a corrupted plan');
});
