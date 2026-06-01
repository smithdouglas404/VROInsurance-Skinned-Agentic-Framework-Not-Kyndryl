import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldReplayGrounding, companyNameMatches } from '../server/groundingRescanRunner';

test('shouldReplayGrounding: same filing, not forced → replay (zero AI spend)', () => {
  assert.equal(shouldReplayGrounding('0001234567-26-000123', '0001234567-26-000123', false), true);
});

test('shouldReplayGrounding: force always re-scans even when filing matches', () => {
  assert.equal(shouldReplayGrounding('0001234567-26-000123', '0001234567-26-000123', true), false);
});

test('shouldReplayGrounding: a newer filing accession triggers a fresh scan', () => {
  assert.equal(shouldReplayGrounding('0001234567-25-000099', '0001234567-26-000123', false), false);
});

test('shouldReplayGrounding: no prior scan (no cached accession) triggers a fresh scan', () => {
  assert.equal(shouldReplayGrounding(undefined, '0001234567-26-000123', false), false);
  assert.equal(shouldReplayGrounding(null, '0001234567-26-000123', false), false);
});

test('shouldReplayGrounding: missing latest accession never replays (cannot key the guard)', () => {
  assert.equal(shouldReplayGrounding('0001234567-26-000123', undefined, false), false);
  assert.equal(shouldReplayGrounding('0001234567-26-000123', null, false), false);
});

test('companyNameMatches: ignores corporate suffix/case/punctuation for the same company', () => {
  assert.equal(companyNameMatches('Aon', 'Aon plc'), true);
  assert.equal(companyNameMatches('aon plc', 'Aon plc'), true);
  assert.equal(companyNameMatches('Burns & McDonnell', 'Burns & McDonnell, Inc'), true);
  assert.equal(companyNameMatches('willis towers watson', 'Willis Towers Watson PLC'), true);
});

test('companyNameMatches: REFUSES a different company (the wrong-tenant guardrail)', () => {
  assert.equal(companyNameMatches('Aon', 'Chubb Limited'), false);
  assert.equal(companyNameMatches('Aon plc', 'AXA S.A.'), false);
  assert.equal(companyNameMatches('Chubb', 'Aon plc'), false);
});

test('companyNameMatches: empty/blank never matches (cannot key the guard)', () => {
  assert.equal(companyNameMatches('', 'Aon plc'), false);
  assert.equal(companyNameMatches('Aon', ''), false);
  assert.equal(companyNameMatches('  ', 'Aon plc'), false);
});
