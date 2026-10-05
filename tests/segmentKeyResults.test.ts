import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSegmentKeyResults } from '../client/src/lib/segmentKeyResults.ts';

test('strategy key results without a reported value do not receive synthetic progress', () => {
  const source = 'Prudential Strategy Update, August 2026, slide 11';
  const parsed = parseSegmentKeyResults(JSON.stringify([
    {
      result: 'Expand private-market channels',
      progress: 0,
      target: '',
      unit: '',
      progressReported: false,
      source,
    },
    'Plain-text strategic priority',
  ]));

  assert.equal(parsed[0].progress, null);
  assert.equal(parsed[0].target, null);
  assert.equal(parsed[0].source, source);
  assert.equal(parsed[1].progress, null);
  assert.equal(parsed[1].target, null);
});

test('reported zero progress is retained and year-like targets are not treated as numeric goals', () => {
  const parsed = parseSegmentKeyResults(JSON.stringify([
    { result: 'Measured percentage', progress: 0, target: 100, unit: '%', progressReported: true },
    { result: 'Long-term strategy', progress: 40, target: '2030F', unit: '', progressReported: true },
  ]));

  assert.equal(parsed[0].progress, 0);
  assert.equal(parsed[0].target, 100);
  assert.equal(parsed[1].progress, 40);
  assert.equal(parsed[1].target, null);
});

test('source-backed actuals without a target stay available as reported results and preserve KPI links', () => {
  const parsed = parseSegmentKeyResults(JSON.stringify([
    {
      result: 'Third-party net inflows of €139.3bn were excellent',
      progress: 139.3,
      target: null,
      unit: 'EUR bn',
      progressReported: true,
      source: 'Allianz Group Annual Report 2025',
      sourceUrl: 'https://www.allianz.com/annual-report-2025.pdf',
      period: 'FY2025',
      kpiId: 'allianz-net-inflows',
    },
  ]));

  assert.equal(parsed[0].progress, 139.3);
  assert.equal(parsed[0].target, null);
  assert.equal(parsed[0].unit, 'EUR bn');
  assert.equal(parsed[0].period, 'FY2025');
  assert.equal(parsed[0].source, 'Allianz Group Annual Report 2025');
  assert.equal(parsed[0].sourceUrl, 'https://www.allianz.com/annual-report-2025.pdf');
  assert.equal(parsed[0].kpiId, 'allianz-net-inflows');
});