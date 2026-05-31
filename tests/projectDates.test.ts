import { test } from 'node:test';
import assert from 'node:assert/strict';

import { projectDatesForStatus } from '../server/whiteLabelWizard.ts';

const MONTH = 30 * 24 * 60 * 60 * 1000;

function run(status: string) {
  const { startDate, endDate } = projectDatesForStatus(status);
  return { start: startDate.getTime(), end: endDate.getTime(), now: Date.now() };
}

test('projectDatesForStatus: dates are never anchored to a fixed past year (always relative to now)', () => {
  for (const status of ['active', 'at-risk', 'delayed', 'completed']) {
    for (let i = 0; i < 50; i++) {
      const { start, end } = run(status);
      assert.ok(end > start, `${status}: end must be after start`);
      // Start is at most ~3 years before now and never absurdly far in the past
      const yearsAgo = (Date.now() - start) / (365 * 24 * 60 * 60 * 1000);
      assert.ok(yearsAgo < 3.5, `${status}: start should be within ~3 years of now, got ${yearsAgo.toFixed(1)}y`);
    }
  }
});

test('projectDatesForStatus: completed projects end in the recent past', () => {
  for (let i = 0; i < 50; i++) {
    const { end, now } = run('completed');
    assert.ok(end < now, 'completed end date must be in the past');
  }
});

test('projectDatesForStatus: active projects span the present (started, not yet ended)', () => {
  for (let i = 0; i < 50; i++) {
    const { start, end, now } = run('active');
    assert.ok(start < now, 'active start must be in the past');
    assert.ok(end > now, 'active end must be in the future');
  }
});

test('projectDatesForStatus: delayed/at-risk projects end in the near future, not long past', () => {
  for (const status of ['delayed', 'at-risk']) {
    for (let i = 0; i < 50; i++) {
      const { end, now } = run(status);
      assert.ok(end > now, `${status} end should be after now (in-flight)`);
      assert.ok(end - now < 12 * MONTH, `${status} end should be within ~12 months of now`);
    }
  }
});

test('projectDatesForStatus: ISO date serialization lands on a real calendar day (no NaN/empty)', () => {
  const { startDate, endDate } = projectDatesForStatus('active');
  const s = startDate.toISOString().split('T')[0];
  const e = endDate.toISOString().split('T')[0];
  assert.match(s, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(e, /^\d{4}-\d{2}-\d{2}$/);
});
