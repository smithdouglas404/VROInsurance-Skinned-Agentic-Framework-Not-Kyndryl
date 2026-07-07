export type BreachLevel = 'none' | 'warning' | 'critical';

export const RANK_BY_LEVEL: Record<BreachLevel, number> = {
  none: 0,
  warning: 1,
  critical: 2,
};

/**
 * De-dup / cooldown policy so a persistently-breached metric raises ONE active
 * alert per incident instead of a fresh alert on every simulation tick.
 *
 * An "incident" runs from the first breach until the metric recovers to a
 * healthy value. Within an open incident we alert only when:
 *   - the severity reaches a NEW high (none -> warning -> critical), or
 *   - the cooldown window has elapsed since the last alert.
 * A warning<->critical oscillation therefore does NOT re-fire once we've already
 * alerted at that (or a higher) level. Recovering to `none` closes the incident
 * (`incidentClosed`), re-arming the next genuine breach.
 *
 * Pure and dependency-free so it can be unit-tested in isolation.
 */
export function decideBreachAlert(params: {
  breachLevel: BreachLevel;
  incidentPeak: BreachLevel;
  lastAlertAt: number;
  now: number;
  cooldownMs: number;
}): { shouldAlert: boolean; nextPeak: BreachLevel; incidentClosed: boolean } {
  const { breachLevel, incidentPeak, lastAlertAt, now, cooldownMs } = params;

  if (breachLevel === 'none') {
    return { shouldAlert: false, nextPeak: 'none', incidentClosed: true };
  }

  const isNewHigh = RANK_BY_LEVEL[breachLevel] > RANK_BY_LEVEL[incidentPeak];
  const cooledDown = now - lastAlertAt > cooldownMs;
  const nextPeak = isNewHigh ? breachLevel : incidentPeak;

  return { shouldAlert: isNewHigh || cooledDown, nextPeak, incidentClosed: false };
}
