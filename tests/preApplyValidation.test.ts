// White-label config purge & pre-apply validation regression tests.
//
// `validateResearchDataPreApply` is the gatekeeper that runs BEFORE
// `applyWhiteLabel` purges the dashboard tables and re-populates them from
// research output. If the validator silently lets garbage data through,
// `applyWhiteLabel` will purge a working tenant's data and replace it with
// "TBD" / "$0" / empty divisions — every dashboard widget breaks at once.
//
// We lock in:
//   1. Broken core structure blocks apply; undisclosed leadership/financial
//      facts are warnings so operators are not pressured to invent them.
//   2. Warnings DO NOT block apply but DO surface to the operator.
//   3. Score reflects severity (more critical → lower score).
//   4. Garbage-pattern detection catches every variant we've seen in
//      production (TBD, N/A, "not available", "$0", "0.00", empty, etc.).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  validateResearchDataPreApply,
  isGarbageValue,
  isZeroRevenue,
  type ResearchResult,
} from '../server/whiteLabelWizard.ts';

// Minimal valid research result — every test below derives from this.
function baseResearch(overrides: Partial<ResearchResult> = {}): ResearchResult {
  return {
    companyName: 'Acme Corp',
    industry: 'Insurance',
    headquarters: 'London',
    ceo: 'Jane Smith',
    cfo: 'John Doe',
    cro: 'Rita Risk',
    employees: 5000,
    revenue: '€2.5B',
    currency: 'EUR',
    locale: 'en-GB',
    fiscalYear: 'FY2024',
    brandColors: { primary: '#000', secondary: '#111', accent: '#222' },
    divisions: [
      {
        id: 'd1', name: 'Property & Casualty', head: 'Anna Lead',
        revenue: '€1.5B', description: 'P&C insurance', color: '#333',
        kpis: [{ name: 'Combined Ratio', value2024: '95', value2023: '97', unit: '%', trend: 'down', status: 'on-track' }],
        okrs: [{ objective: 'Improve loss ratio by 2pp', keyResults: ['Reduce claims cycle by 15%'], owner: 'Anna Lead' }],
        risks: [],
      },
      {
        id: 'd2', name: 'Life & Health', head: 'Bob Lead',
        revenue: '€1.0B', description: 'Life', color: '#444',
        kpis: [{ name: 'Persistency', value2024: '85', unit: '%', trend: 'stable', status: 'on-track' }],
        okrs: [],
        risks: [],
      },
    ],
    strategicPlan: { name: 'Plan 2026', period: '2024-2026', pillars: [], financialTargets: {} },
    sustainabilityData: {},
    projects: [
      { id: 'p1', name: 'Project Alpha', description: '', divisionId: 'd1', status: 'active',
        priority: 'high', budgetTotal: '10', budgetUnit: '€M', startDate: '', endDate: '',
        dependsOn: [], features: [] },
      { id: 'p2', name: 'Project Beta', description: '', divisionId: 'd2', status: 'active',
        priority: 'high', budgetTotal: '5', budgetUnit: '€M', startDate: '', endDate: '',
        dependsOn: [], features: [] },
      { id: 'p3', name: 'Project Gamma', description: '', divisionId: 'd1', status: 'active',
        priority: 'medium', budgetTotal: '3', budgetUnit: '€M', startDate: '', endDate: '',
        dependsOn: [], features: [] },
    ],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// 1. Happy path — clean research passes with no critical issues
// ---------------------------------------------------------------------------

test('validateResearchDataPreApply: clean research → canApply === true', () => {
  const result = validateResearchDataPreApply(baseResearch());
  assert.equal(result.canApply, true, `expected canApply, got: ${result.summary}`);
  assert.equal(result.criticalIssues.length, 0);
  assert.ok(result.score > 0 && result.score <= 100, `score out of range: ${result.score}`);
});

// ---------------------------------------------------------------------------
// 2. Critical-issue blockers — these MUST flip canApply to false
// ---------------------------------------------------------------------------

test('validateResearchDataPreApply: missing CEO is a warning, not a blocker', () => {
  for (const ceo of ['', 'TBD', 'N/A', 'unknown', 'placeholder', null as any, undefined as any]) {
    const result = validateResearchDataPreApply(baseResearch({ ceo }));
    assert.equal(result.canApply, true, `ceo=${JSON.stringify(ceo)} should not block safe activation`);
    assert.ok(result.warnings.some(i => i.field === 'ceo'),
      `ceo=${JSON.stringify(ceo)}: expected ceo warning`);
    assert.equal(result.criticalIssues.some(i => i.field === 'ceo'), false);
  }
});

test('validateResearchDataPreApply: missing/zero revenue is a warning, not a blocker', () => {
  // Note: the zero-detection regex matches whichever currency symbol is
  // currently active server-side ($/£/¥ are always covered). EUR-only
  // tenants exercise that path through `getServerCurrencySymbol()`.
  for (const revenue of ['', '0', '$0', '£0', '0.00', 'N/A', 'TBD', '<UNKNOWN>']) {
    const result = validateResearchDataPreApply(baseResearch({ revenue }));
    assert.equal(result.canApply, true, `revenue=${revenue} should not block safe activation`);
    assert.ok(result.warnings.some(i => i.field === 'revenue'),
      `revenue=${revenue}: expected revenue warning`);
    assert.equal(result.criticalIssues.some(i => i.field === 'revenue'), false);
  }
});

test('validateResearchDataPreApply: zero divisions blocks apply', () => {
  const result = validateResearchDataPreApply(baseResearch({ divisions: [] }));
  assert.equal(result.canApply, false);
  assert.ok(result.criticalIssues.some(i => i.field === 'divisions'));
});

test('validateResearchDataPreApply: <50% divisions with revenue is a warning', () => {
  // 4 divisions, only 1 has real revenue (25% < 50%)
  const result = validateResearchDataPreApply(baseResearch({
    divisions: [
      { id: 'd1', name: 'A', head: 'X', revenue: '€500M', description: '', color: '#000',
        kpis: [{ name: 'k', value2024: '1', unit: '%', trend: 'up', status: 'on-track' }], okrs: [], risks: [] },
      { id: 'd2', name: 'B', head: 'X', revenue: 'TBD', description: '', color: '#000',
        kpis: [], okrs: [], risks: [] },
      { id: 'd3', name: 'C', head: 'X', revenue: '$0', description: '', color: '#000',
        kpis: [], okrs: [], risks: [] },
      { id: 'd4', name: 'D', head: 'X', revenue: '', description: '', color: '#000',
        kpis: [], okrs: [], risks: [] },
    ],
  }));
  assert.equal(result.canApply, true);
  assert.ok(
    result.warnings.some(i => i.field === 'division.revenue'),
    `expected division.revenue warning, got: ${JSON.stringify(result.warnings)}`,
  );
});

test('validateResearchDataPreApply: zero divisions with KPIs blocks apply', () => {
  const result = validateResearchDataPreApply(baseResearch({
    divisions: [
      { id: 'd1', name: 'A', head: 'X', revenue: '€500M', description: '', color: '#000',
        kpis: [], okrs: [], risks: [] },
      { id: 'd2', name: 'B', head: 'X', revenue: '€400M', description: '', color: '#000',
        kpis: [], okrs: [], risks: [] },
    ],
  }));
  assert.equal(result.canApply, false);
  assert.ok(result.criticalIssues.some(i => i.field === 'division.kpis'));
});

// ---------------------------------------------------------------------------
// 3. Warnings — surface issues but do NOT block apply
// ---------------------------------------------------------------------------

test('validateResearchDataPreApply: missing CFO is a warning (not critical)', () => {
  const result = validateResearchDataPreApply(baseResearch({ cfo: 'TBD' }));
  assert.equal(result.canApply, true, 'CFO missing must NOT block apply');
  assert.ok(result.warnings.some(w => w.field === 'cfo'));
  assert.equal(result.criticalIssues.length, 0);
});

test('validateResearchDataPreApply: <3 projects produces a warning', () => {
  const r = baseResearch();
  r.projects = r.projects.slice(0, 1);
  const result = validateResearchDataPreApply(r);
  assert.equal(result.canApply, true);
  assert.ok(result.warnings.some(w => w.field === 'projects'));
});

test('validateResearchDataPreApply: TBD key results produce warnings', () => {
  const r = baseResearch();
  r.divisions[0].okrs = [
    { objective: 'Win the market', keyResults: ['Grow revenue 10%', 'Hit target TBD'], owner: 'X' },
  ];
  const result = validateResearchDataPreApply(r);
  assert.ok(result.warnings.some(w => w.field === 'okr.keyResult'));
});

// ---------------------------------------------------------------------------
// 4. Score reflects severity — more critical issues → lower score
// ---------------------------------------------------------------------------

test('validateResearchDataPreApply: score decreases as disclosure warnings accumulate', () => {
  const clean = validateResearchDataPreApply(baseResearch());
  const oneCritical = validateResearchDataPreApply(baseResearch({ ceo: 'TBD' }));
  const twoCritical = validateResearchDataPreApply(baseResearch({ ceo: 'TBD', revenue: '$0' }));
  assert.ok(clean.score > oneCritical.score, `clean (${clean.score}) should beat 1-critical (${oneCritical.score})`);
  assert.ok(oneCritical.score > twoCritical.score, `one disclosure warning (${oneCritical.score}) should beat two (${twoCritical.score})`);
  assert.ok(twoCritical.score >= 0, 'score must never go negative');
});

// ---------------------------------------------------------------------------
// 5. Garbage-detection helpers — used by the data-quality audit AND by
//    the pre-apply validator. Lock in the catch-list directly.
// ---------------------------------------------------------------------------

const GARBAGE_INPUTS = [
  null, undefined, '', '   ', 'TBD', 'tbd', 'T.B.D.', 'N/A', 'n/a',
  'NA', 'not available', 'Not Available', 'Not Found', 'unknown',
  'pending', 'to be determined', 'placeholder', 'XXX', 'tbc',
  'not disclosed', 'undisclosed', 'null', 'none', 'not reported',
  'data not available', '0', '0.0', '00', '$0', '$0.00',
  'not found in records', 'not specified yet', 0,
];

const GENUINE_VALUES = [
  'Jane Smith', 42, '$2.5B', 'London', 'Insurance', '€500M',
  '€0.1B', 'Combined Ratio', 'Plan 2026', '2024-2026',
];

test('isGarbageValue: catches every known placeholder pattern', () => {
  for (const v of GARBAGE_INPUTS) {
    assert.equal(isGarbageValue(v), true, `expected garbage: ${JSON.stringify(v)}`);
  }
});

test('isGarbageValue: passes through genuine, non-garbage values', () => {
  for (const v of GENUINE_VALUES) {
    assert.equal(isGarbageValue(v), false, `expected genuine: ${JSON.stringify(v)}`);
  }
});

test('isZeroRevenue: detects every zero-amount variant', () => {
  // The regex permits an optional $/£/¥ prefix (the EUR symbol is only
  // matched when the active tenant currency is EUR — covered separately by
  // the active-currency injection path, not unit tests).
  for (const v of [null, undefined, '', 0, '0', '$0', '£0', '¥0', '0.0', '0.00',
                   '$0M', '£0 M', '0 billion', '0 million', '$0.0B']) {
    assert.equal(isZeroRevenue(v), true, `expected zero revenue: ${JSON.stringify(v)}`);
  }
});

test('isZeroRevenue: real revenue strings are not flagged', () => {
  for (const v of ['€2.5B', '$1.6B', '€500M', '£10M', '1.5 billion', '500 million']) {
    assert.equal(isZeroRevenue(v), false, `expected real revenue: ${JSON.stringify(v)}`);
  }
});
