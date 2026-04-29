// TMO dashboard count-reconciliation invariant.
//
// The Active Initiatives card on dashboard-tmo.tsx shows `initiatives.length`
// as the headline number AND `complete + on-track + at-risk` as the breakdown
// beneath it. Those numbers MUST stay equal — otherwise the executive sees
// "64 active initiatives · 57 in the breakdown" and the dashboard loses
// credibility on every other number too.
//
// We assert the invariant in two places to catch the regression at the
// earliest possible layer:
//   1. countInitiativesByStatus — the helper the page now uses.
//   2. getInitiativesFromDivisions — the source-of-truth transformer that
//      maps raw API data into the on-track/at-risk/complete tri-state.
//      Anything that maps to a value outside that tri-state would silently
//      drop initiatives from the breakdown, so we verify the transformer
//      handles every status vocabulary the DB has emitted (legacy
//      green/amber/red, modern active/at-risk/delayed/completed, etc.).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  countInitiativesByStatus,
  type InitiativeStatus,
} from '../client/src/lib/initiativeCounts.ts';
import {
  getInitiativesFromDivisions,
  type AgentDashboardData,
} from '../client/src/lib/agentDataTransformers.ts';

// ---------------------------------------------------------------------------
// 1. Direct invariant on the counter helper (covers the page-level math).
// ---------------------------------------------------------------------------

test('countInitiativesByStatus: complete + onTrack + atRisk === total (empty)', () => {
  const c = countInitiativesByStatus([]);
  assert.equal(c.total, 0);
  assert.equal(c.complete + c.onTrack + c.atRisk, c.total);
});

test('countInitiativesByStatus: complete + onTrack + atRisk === total (mixed)', () => {
  const initiatives: { status: InitiativeStatus }[] = [
    { status: 'complete' },
    { status: 'on-track' },
    { status: 'on-track' },
    { status: 'at-risk' },
    { status: 'complete' },
    { status: 'at-risk' },
    { status: 'on-track' },
  ];
  const c = countInitiativesByStatus(initiatives);
  assert.equal(c.total, initiatives.length);
  assert.equal(c.complete, 2);
  assert.equal(c.onTrack, 3);
  assert.equal(c.atRisk, 2);
  assert.equal(c.complete + c.onTrack + c.atRisk, c.total);
});

// ---------------------------------------------------------------------------
// 2. Invariant on the transformer that produces the initiatives list.
//    If a future status vocabulary leaks through unmapped, the breakdown
//    would silently drop projects from the totals — this catches it.
// ---------------------------------------------------------------------------

function makeFixture(rawStatuses: string[]): AgentDashboardData {
  return {
    divisions: [
      {
        id: 'div-1',
        name: 'Test Division',
        profit2024: 100,
        color: '#000',
        ceo: 'Test CEO',
        kpis: [],
        okrs: [],
        risks: [],
        projectCount: rawStatuses.length,
      },
    ],
    projects: rawStatuses.map((status, i) => ({
      id: `p-${i}`,
      name: `Project ${i}`,
      status,
      priority: 'medium',
      description: '',
      division: 'Test Division',
      budget: { spent: 0, total: 0 },
      expectedROI: '20%',
      progress: 30,
    })),
    milestones: [],
    risks: [],
    financials: [],
    companyOverview: {
      companyName: 'Test Co',
      employees: 1000,
      ceo: 'C',
      cfo: 'F',
      cro: 'R',
      adjustedOperatingProfit: 0,
      assetsUnderManagement: 0,
    },
    projectMetrics: [],
    okrs: [],
  };
}

// Every status vocabulary the transformer's normalisation block knows about,
// plus a deliberately unknown one to prove the fallback still produces a
// tri-state value (not "unknown" / undefined).
const ALL_STATUS_VOCAB = [
  'active',
  'at-risk',
  'delayed',
  'completed',
  'green',
  'amber',
  'red',
  'on-track',
  'caution',
  'blocked',
  'complete',
  // Unknown vocabulary — must still fall through to a valid tri-state value.
  'something-the-transformer-has-never-seen',
];

for (const mode of ['VRO', 'PMO'] as const) {
  test(`getInitiativesFromDivisions (${mode}): every initiative has a tri-state status`, () => {
    const data = makeFixture(ALL_STATUS_VOCAB);
    const initiatives = getInitiativesFromDivisions(mode, data);
    assert.equal(initiatives.length, ALL_STATUS_VOCAB.length);
    for (const i of initiatives) {
      assert.ok(
        i.status === 'complete' || i.status === 'on-track' || i.status === 'at-risk',
        `initiative ${i.id} has out-of-tri-state status "${i.status}"`,
      );
    }
  });

  test(`getInitiativesFromDivisions (${mode}): complete + on-track + at-risk === initiatives.length`, () => {
    const data = makeFixture(ALL_STATUS_VOCAB);
    const initiatives = getInitiativesFromDivisions(mode, data);
    const c = countInitiativesByStatus(initiatives);
    assert.equal(
      c.complete + c.onTrack + c.atRisk,
      initiatives.length,
      `${mode}: breakdown ${c.complete}+${c.onTrack}+${c.atRisk}=${c.complete + c.onTrack + c.atRisk} ` +
        `does not match headline ${initiatives.length}`,
    );
  });
}

test('TMO count invariant holds across an empty initiatives list', () => {
  const data = makeFixture([]);
  const initiatives = getInitiativesFromDivisions('VRO', data);
  const c = countInitiativesByStatus(initiatives);
  assert.equal(c.total, 0);
  assert.equal(c.complete + c.onTrack + c.atRisk, c.total);
});
