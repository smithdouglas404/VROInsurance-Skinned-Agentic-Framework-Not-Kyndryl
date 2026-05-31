import { test } from 'node:test';
import assert from 'node:assert/strict';

import { projectDatesForStatus, remapDateToWindow } from '../server/whiteLabelEnrichment.ts';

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

test('projectDatesForStatus: status matching is case/whitespace insensitive', () => {
  // "Completed" (capitalized) must behave like "completed", not fall through to active
  for (let i = 0; i < 50; i++) {
    const { endDate } = projectDatesForStatus('  Completed ');
    assert.ok(endDate.getTime() < Date.now(), 'normalized completed end date must be in the past');
  }
});

test('remapDateToWindow: re-projects a milestone into the new window, preserving relative position', () => {
  const oldStart = new Date('2024-01-01').getTime();
  const oldEnd = new Date('2024-12-31').getTime();
  const newStart = new Date('2026-01-01');
  const newEnd = new Date('2026-12-31');
  // milestone at ~50% of the old window
  const mid = new Date((oldStart + oldEnd) / 2);
  const out = remapDateToWindow(mid, new Date(oldStart), new Date(oldEnd), newStart, newEnd, 0.5).getTime();
  const frac = (out - newStart.getTime()) / (newEnd.getTime() - newStart.getTime());
  assert.ok(Math.abs(frac - 0.5) < 0.02, `expected ~0.5 of new window, got ${frac.toFixed(3)}`);
});

test('remapDateToWindow: result always lands within the new window', () => {
  const newStart = new Date('2026-01-01');
  const newEnd = new Date('2026-06-30');
  // target far outside the old window, and a null target — both must clamp inside
  for (const target of [new Date('2099-01-01'), new Date('2000-01-01'), null]) {
    const out = remapDateToWindow(target, new Date('2024-01-01'), new Date('2024-12-31'), newStart, newEnd, 0.5).getTime();
    assert.ok(out >= newStart.getTime() && out <= newEnd.getTime(), `out of range for target ${target}`);
  }
});

test('remapDateToWindow: degenerate old window falls back to fallbackFrac', () => {
  const newStart = new Date('2026-01-01');
  const newEnd = new Date('2026-12-31');
  const sameDay = new Date('2024-05-05');
  const out = remapDateToWindow(new Date('2024-05-05'), sameDay, sameDay, newStart, newEnd, 0.25).getTime();
  const frac = (out - newStart.getTime()) / (newEnd.getTime() - newStart.getTime());
  assert.ok(Math.abs(frac - 0.25) < 0.02, `expected fallback 0.25, got ${frac.toFixed(3)}`);
});
