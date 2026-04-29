// Helper for the TMO dashboard's headline-vs-breakdown reconciliation.
//
// The Active Initiatives card shows `initiatives.length` and the line beneath
// it shows `complete + on-track + at-risk`. Those two numbers must always be
// equal — otherwise an executive sees "64 active initiatives · 57 in the
// breakdown" and loses trust in every number on the page.
//
// Centralising the counting here lets us:
//   1. Lock the invariant in tests (tests/initiativeCounts.test.ts), and
//   2. Re-use the same counts in dashboard-tmo.tsx.

export type InitiativeStatus = 'on-track' | 'at-risk' | 'complete';

export interface InitiativeCountInput {
  status: InitiativeStatus;
}

export interface InitiativeCounts {
  total: number;
  complete: number;
  onTrack: number;
  atRisk: number;
}

export function countInitiativesByStatus<T extends InitiativeCountInput>(
  initiatives: readonly T[],
): InitiativeCounts {
  let complete = 0;
  let onTrack = 0;
  let atRisk = 0;
  for (const i of initiatives) {
    if (i.status === 'complete') complete++;
    else if (i.status === 'on-track') onTrack++;
    else if (i.status === 'at-risk') atRisk++;
  }
  return { total: initiatives.length, complete, onTrack, atRisk };
}
