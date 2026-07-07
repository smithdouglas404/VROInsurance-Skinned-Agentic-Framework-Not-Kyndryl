import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideBreachAlert, type BreachLevel } from '../client/src/lib/breachAlertPolicy';

const COOLDOWN = 10 * 60 * 1000;

/**
 * Drives a sequence of breach levels through the policy the way the reactive
 * monitor does: carrying incidentPeak + lastAlertAt forward, resetting on a
 * closed incident. Returns the number of alerts that fired.
 */
function runSequence(levels: BreachLevel[], nows: number[]): { alerts: number; peaks: BreachLevel[] } {
  let incidentPeak: BreachLevel = 'none';
  let lastAlertAt = 0;
  let alerts = 0;
  const peaks: BreachLevel[] = [];
  levels.forEach((breachLevel, i) => {
    const now = nows[i];
    const d = decideBreachAlert({ breachLevel, incidentPeak, lastAlertAt, now, cooldownMs: COOLDOWN });
    if (d.incidentClosed) {
      incidentPeak = 'none';
    } else if (d.shouldAlert) {
      alerts += 1;
      incidentPeak = d.nextPeak;
      lastAlertAt = now;
    }
    peaks.push(incidentPeak);
  });
  return { alerts, peaks };
}

test('healthy value never alerts and reports the incident closed', () => {
  const d = decideBreachAlert({ breachLevel: 'none', incidentPeak: 'critical', lastAlertAt: 0, now: 1000, cooldownMs: COOLDOWN });
  assert.equal(d.shouldAlert, false);
  assert.equal(d.incidentClosed, true);
  assert.equal(d.nextPeak, 'none');
});

test('first breach alerts (none -> warning)', () => {
  const { alerts } = runSequence(['warning'], [0]);
  assert.equal(alerts, 1);
});

test('escalation warning -> critical fires a second alert', () => {
  const { alerts, peaks } = runSequence(['warning', 'critical'], [0, 1000]);
  assert.equal(alerts, 2);
  assert.equal(peaks[1], 'critical');
});

test('warning<->critical oscillation does NOT re-alert within cooldown', () => {
  // none->warning(alert)->critical(alert)->warning->critical->warning->critical
  const t = [0, 1000, 2000, 3000, 4000, 5000];
  const { alerts } = runSequence(['warning', 'critical', 'warning', 'critical', 'warning', 'critical'], t.concat([6000]).slice(0, 6));
  // Only the initial warning + the escalation to critical should fire: exactly 2.
  assert.equal(alerts, 2);
});

test('same-level breach is suppressed until the cooldown elapses', () => {
  // critical at t=0 (alert), critical again just before cooldown (suppress),
  // critical again after cooldown (alert).
  const { alerts } = runSequence(['critical', 'critical', 'critical'], [0, COOLDOWN, COOLDOWN + 1]);
  assert.equal(alerts, 2);
});

test('recovery re-arms: breach -> healthy -> breach alerts again', () => {
  const { alerts } = runSequence(['critical', 'none', 'critical'], [0, 1000, 2000]);
  assert.equal(alerts, 2);
});

test('sustained same-level breach does not flood every tick', () => {
  // 20 consecutive warning ticks 30s apart (< cooldown) => a single alert.
  const levels: BreachLevel[] = Array.from({ length: 20 }, () => 'warning');
  const nows = levels.map((_, i) => i * 30 * 1000);
  const { alerts } = runSequence(levels, nows);
  assert.equal(alerts, 1);
});
