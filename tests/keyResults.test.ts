// Endpoint contract tests for the OKR mappers used by `/api/segments` and
// `/api/agent-dashboard-data`. These endpoints' route handlers are thin
// wrappers that do `okrs.map(mapOkrForSegment)` and `okrs.map(mapOkrForDashboard)`
// respectively, so locking in the mapper output IS the endpoint contract.
//
// The DB stores `key_results` in three shapes — JSON string arrays, JSON
// object arrays, and plain text — and each shape has historically caused at
// least one production regression (e.g. KRs rendering as "[object Object]"
// or as the literal "undefined"). These tests prevent any silent regression.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseKeyResults,
  formatKeyResult,
  mapOkrForSegment,
  mapOkrForDashboard,
  toCanonicalKeyResults,
  serializeKeyResults,
  buildModeledDivisionPlanningOkr,
  type OkrRow,
} from '../server/keyResults.ts';
import { parseSegmentKeyResults } from '../client/src/lib/segmentKeyResults.ts';

// ---------------------------------------------------------------------------
// parseKeyResults & formatKeyResult — building blocks
// ---------------------------------------------------------------------------

test('parseKeyResults: handles JSON string array stored as text', () => {
  const out = parseKeyResults('["KR1 text", "KR2 text"]');
  assert.deepEqual(out, ['KR1 text', 'KR2 text']);
});

test('parseKeyResults: handles JSON object array stored as text', () => {
  const raw = '[{"id":"a","result":"Increase NPS by 10","progress":40}]';
  const out = parseKeyResults(raw);
  assert.equal(out.length, 1);
  assert.equal(typeof out[0], 'object');
  assert.equal((out[0] as any).result, 'Increase NPS by 10');
});

test('parseKeyResults: handles plain-text rows (semicolon / newline split)', () => {
  assert.deepEqual(
    parseKeyResults('KR1: do X; KR2: do Y'),
    ['KR1: do X', 'KR2: do Y'],
  );
  assert.deepEqual(
    parseKeyResults('KR1\nKR2\nKR3'),
    ['KR1', 'KR2', 'KR3'],
  );
});

test('parseKeyResults: handles already-parsed arrays', () => {
  const out = parseKeyResults([
    'string KR',
    { id: 'x', result: 'object KR', progress: 75 },
  ]);
  assert.equal(out.length, 2);
  assert.equal(out[0], 'string KR');
  assert.equal((out[1] as any).result, 'object KR');
});

test('parseKeyResults: returns [] for null/empty inputs', () => {
  assert.deepEqual(parseKeyResults(null), []);
  assert.deepEqual(parseKeyResults(undefined), []);
  assert.deepEqual(parseKeyResults(''), []);
  assert.deepEqual(parseKeyResults('   '), []);
});

test('formatKeyResult: returns string KR unchanged', () => {
  assert.equal(formatKeyResult('plain text'), 'plain text');
});

test('formatKeyResult: extracts displayable text from object KR', () => {
  assert.equal(formatKeyResult({ result: 'R' }), 'R');
  assert.equal(formatKeyResult({ name: 'N' }), 'N');
  assert.equal(formatKeyResult({ description: 'D' }), 'D');
  assert.equal(formatKeyResult({ text: 'T' }), 'T');
  assert.equal(formatKeyResult({ title: 'TT' }), 'TT');
});

test('formatKeyResult: never returns "[object Object]" for unknown shapes', () => {
  const out = formatKeyResult({ foo: 'bar' });
  assert.notEqual(out, '[object Object]');
  assert.equal(out, '{"foo":"bar"}');
});

test('modeled division OKRs disclose unmeasured status in the dashboard and preserve proposed targets', () => {
  const plan = buildModeledDivisionPlanningOkr('Asia Pacific Property-Casualty');
  const roundTripped = parseSegmentKeyResults(serializeKeyResults(plan.keyResults));

  assert.match(plan.objective, /^Proposed planning objective:/);
  assert.equal(plan.owner, 'Division sponsor to confirm');
  assert.equal(plan.dueDate, null);
  assert.equal(roundTripped.length, 3);
  assert.deepEqual(roundTripped.map((kr) => kr.target), [3, 1, 4]);
  for (const kr of roundTripped) {
    assert.equal(kr.progress, null, 'an unmeasured modeled zero must not display as actual progress');
    assert.match(kr.result, /Modeled planning measure/);
    assert.match(kr.source || '', /not a reported business outcome/i);
    assert.match(kr.source || '', /require division-sponsor approval/i);
  }
  assert.ok(!roundTripped.some((kr) => /target\s+tbd/i.test(kr.result)));
});

// ---------------------------------------------------------------------------
// /api/segments endpoint contract — keyResults must be string[] for ALL shapes
// ---------------------------------------------------------------------------

const isStringArray = (v: unknown): boolean =>
  Array.isArray(v) && v.every((x) => typeof x === 'string');

test('mapOkrForSegment: plain-text row → keyResults: string[]', () => {
  const row: OkrRow = {
    id: 'okr-1',
    objective: 'Grow ARR by 30%',
    keyResults: 'KR1: ship feature X; KR2: improve activation 10%',
    owner: 'CRO',
    dueDate: '2026-12-31',
  };
  const mapped = mapOkrForSegment(row);
  assert.equal(mapped.objective, 'Grow ARR by 30%');
  assert.equal(mapped.owner, 'CRO');
  assert.equal(mapped.dueDate, '2026-12-31');
  assert.ok(isStringArray(mapped.keyResults), 'keyResults must be string[]');
  assert.deepEqual(mapped.keyResults, [
    'KR1: ship feature X',
    'KR2: improve activation 10%',
  ]);
});

test('mapOkrForSegment: JSON object-array row → keyResults: string[]', () => {
  const row: OkrRow = {
    id: 'okr-2',
    objective: 'Reduce churn',
    keyResults: JSON.stringify([
      { id: 'kr-a', result: 'Logo churn < 6%', progress: 40, target: '6', unit: '%' },
      { id: 'kr-b', result: 'GRR > 95%', progress: 70, target: '95', unit: '%' },
    ]),
    owner: 'CCO',
    dueDate: null,
  };
  const mapped = mapOkrForSegment(row);
  assert.ok(isStringArray(mapped.keyResults), 'keyResults must be string[]');
  assert.deepEqual(mapped.keyResults, ['Logo churn < 6%', 'GRR > 95%']);
});

test('mapOkrForSegment: in-memory object array (already parsed) → string[]', () => {
  const row: OkrRow = {
    id: 'okr-3',
    objective: 'Operational excellence',
    keyResults: [
      { id: '1', result: 'Cut MTTR by 50%' },
      { id: '2', result: 'Zero P1 incidents' },
    ],
    owner: 'CTO',
  };
  const mapped = mapOkrForSegment(row);
  assert.ok(isStringArray(mapped.keyResults));
  assert.deepEqual(mapped.keyResults, ['Cut MTTR by 50%', 'Zero P1 incidents']);
});

test('mapOkrForSegment: null/empty key_results → []', () => {
  const mapped = mapOkrForSegment({
    id: 'okr-4',
    objective: 'Empty',
    keyResults: null,
  });
  assert.deepEqual(mapped.keyResults, []);
});

// ---------------------------------------------------------------------------
// /api/agent-dashboard-data endpoint contract — KR objects must have `result`
// populated for BOTH storage shapes (otherwise the OKR dashboard renders
// "undefined" rows, which has caused production regressions before).
// ---------------------------------------------------------------------------

test('mapOkrForDashboard: plain-text row → each KR has populated `result`', () => {
  const row: OkrRow = {
    id: 'okr-5',
    objective: 'Improve security posture',
    keyResults: 'Patch all criticals; Pass SOC 2 audit',
  };
  const mapped = mapOkrForDashboard(row);
  assert.equal(mapped.id, 'okr-5');
  assert.equal(mapped.objective, 'Improve security posture');
  assert.equal(mapped.keyResults.length, 2);
  for (const kr of mapped.keyResults) {
    assert.equal(typeof kr.result, 'string');
    assert.ok(kr.result.length > 0, 'KR.result must be a non-empty string');
    assert.equal(typeof kr.id, 'string');
    assert.equal(typeof kr.progress, 'number');
  }
  assert.equal(mapped.keyResults[0].result, 'Patch all criticals');
  assert.equal(mapped.keyResults[1].result, 'Pass SOC 2 audit');
  // Plain-text rows have no progress metadata — must default to 0, not NaN.
  assert.equal(mapped.keyResults[0].progress, 0);
});

test('mapOkrForDashboard: JSON object-array row → preserves progress/target metadata', () => {
  const row: OkrRow = {
    id: 'okr-6',
    objective: 'Grow EU market',
    keyResults: JSON.stringify([
      { id: 'kr-eu-1', result: 'Sign 10 EU enterprise logos', progress: 55, target: '10', unit: 'logos' },
      { id: 'kr-eu-2', result: 'Open Berlin office', progress: 100, target: '1', unit: 'office' },
    ]),
  };
  const mapped = mapOkrForDashboard(row);
  assert.equal(mapped.keyResults.length, 2);
  for (const kr of mapped.keyResults) {
    assert.equal(typeof kr.result, 'string');
    assert.ok(kr.result.length > 0, 'KR.result must be a non-empty string');
  }
  assert.deepEqual(mapped.keyResults[0], {
    id: 'kr-eu-1',
    result: 'Sign 10 EU enterprise logos',
    progress: 55,
    target: '10',
    unit: 'logos',
  });
  assert.equal(mapped.keyResults[1].progress, 100);
});

// ---------------------------------------------------------------------------
// toCanonicalKeyResults & serializeKeyResults — write-side normalization that
// every seed/wizard writer must funnel through (task #46).
// ---------------------------------------------------------------------------

test('toCanonicalKeyResults: string[] → object[] with default progress/target/unit', () => {
  const out = toCanonicalKeyResults(['Ship feature X', 'Improve activation 10%']);
  assert.deepEqual(out, [
    { result: 'Ship feature X', progress: 0, target: '', unit: '' },
    { result: 'Improve activation 10%', progress: 0, target: '', unit: '' },
  ]);
});

test('toCanonicalKeyResults: object[] preserves progress and numeric target', () => {
  const out = toCanonicalKeyResults([
    { result: 'Reduce cycle time', progress: 10, target: 8, unit: 'days' },
  ]);
  assert.deepEqual(out, [
    { result: 'Reduce cycle time', progress: 10, target: 8, unit: 'days' },
  ]);
});

test('toCanonicalKeyResults: stringified JSON object array round-trips losslessly', () => {
  const json = '[{"result":"A","progress":50,"target":"100","unit":"%"}]';
  assert.deepEqual(toCanonicalKeyResults(json), [
    { result: 'A', progress: 50, target: '100', unit: '%' },
  ]);
});

test('toCanonicalKeyResults: preserves source and explicit unreported-progress metadata', () => {
  const source = 'Prudential Strategy Update, August 2026, slide 11';
  const sourceUrl = 'https://www.example.com/strategy-update.pdf';
  const out = toCanonicalKeyResults([{
    result: 'Expand private-market channels',
    progress: 0,
    target: '',
    unit: '',
    source,
    sourceUrl,
    period: 'FY2026',
    kpiId: 'private-market-channels',
    progressReported: false,
  }]);

  assert.deepEqual(out, [{
    result: 'Expand private-market channels',
    progress: 0,
    target: '',
    unit: '',
    source,
    sourceUrl,
    period: 'FY2026',
    kpiId: 'private-market-channels',
    progressReported: false,
  }]);
});

test('toCanonicalKeyResults: plain text → canonical objects with empty defaults', () => {
  const out = toCanonicalKeyResults('KR1; KR2');
  assert.deepEqual(out, [
    { result: 'KR1', progress: 0, target: '', unit: '' },
    { result: 'KR2', progress: 0, target: '', unit: '' },
  ]);
});

test('serializeKeyResults: produces JSON-stringified canonical object array', () => {
  const stored = serializeKeyResults(['One', 'Two']);
  // Must be JSON-parseable to an object array (the canonical storage shape).
  const parsed = JSON.parse(stored);
  assert.ok(Array.isArray(parsed));
  for (const kr of parsed) {
    assert.equal(typeof kr, 'object');
    assert.equal(typeof kr.result, 'string');
    assert.equal(typeof kr.progress, 'number');
    assert.ok(typeof kr.target === 'string' || typeof kr.target === 'number');
    assert.equal(typeof kr.unit, 'string');
  }
});

test('serializeKeyResults: idempotent across re-serialization', () => {
  const a = serializeKeyResults(['X', { result: 'Y', progress: 30, target: 100, unit: '%' }]);
  const b = serializeKeyResults(JSON.parse(a));
  assert.equal(a, b);
});

test('mapOkrForDashboard: never produces undefined `result` (regression guard)', () => {
  // Mix of every storage shape we have observed in production seeds.
  const samples: OkrRow[] = [
    { id: 'a', objective: 'A', keyResults: 'plain text only' },
    { id: 'b', objective: 'B', keyResults: '["json string array"]' },
    { id: 'c', objective: 'C', keyResults: '[{"result":"object kr"}]' },
    { id: 'd', objective: 'D', keyResults: [{ name: 'name-only kr' }] },
    { id: 'e', objective: 'E', keyResults: null },
  ];
  for (const row of samples) {
    const mapped = mapOkrForDashboard(row);
    for (const kr of mapped.keyResults) {
      assert.notEqual(kr.result, undefined, `row ${row.id}: KR.result is undefined`);
      assert.notEqual(kr.result, 'undefined', `row ${row.id}: KR.result is the literal string "undefined"`);
      assert.notEqual(kr.result, '[object Object]', `row ${row.id}: KR.result rendered as "[object Object]"`);
    }
  }
});
