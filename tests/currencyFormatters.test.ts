// Currency unit handling regression tests for client/src/lib/formatters.ts.
//
// The dashboard renders thousands of money values. Subtle regressions in the
// formatter helpers (rounding crossover, K/M/B suffix selection, ROI string
// extraction, currency-with-magnitude unit handling) cause every executive
// number to look wrong simultaneously. This file locks in the cross-magnitude
// behaviour so future changes to the formatters are caught immediately.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  formatMoney,
  formatFinancial,
  formatPercent,
  hasFinancialData,
  formatValueInMillions,
  formatLargeNumber,
  formatPercentSimple,
  formatRoi,
  formatRoiCompact,
  formatValueWithUnit,
  formatFiniteFixed,
  formatFiniteNumber,
  formatFinitePercent,
} from '../client/src/lib/formatters.ts';

// ---------------------------------------------------------------------------
// formatMoney — input is "value in millions", output picks K/M/B with units.
// ---------------------------------------------------------------------------

test('formatMoney: null/undefined → "N/A"', () => {
  assert.equal(formatMoney(null), 'N/A');
  assert.equal(formatMoney(undefined), 'N/A');
});

test('formatMoney: zero renders with currency symbol, no suffix', () => {
  assert.equal(formatMoney(0), '$0');
});

test('formatMoney: sub-millions → K suffix', () => {
  assert.equal(formatMoney(0.5), '$500K');
});

test('formatMoney: trims unnecessary trailing zeroes from M suffix', () => {
  assert.equal(formatMoney(1), '$1M');
  assert.equal(formatMoney(42.7), '$42.7M');
});

test('formatMoney: 999.95M crossover promotes to B (no "1000.0M" bug)', () => {
  // Without the >=999.95 promotion, toFixed(1) would render "1000.0M" — the
  // entire dashboard's largest numbers would look wrong by one order of
  // magnitude. Lock in the promotion.
  assert.equal(formatMoney(999.95), '$1B');
  assert.equal(formatMoney(1000), '$1B');
  assert.equal(formatMoney(1500), '$1.5B');
  assert.equal(formatMoney(10058), '$10.06B');
});

test('formatMoney: handles negative values symmetrically', () => {
  assert.equal(formatMoney(-1500), '$-1.5B');
  assert.equal(formatMoney(-42.7), '$-42.7M');
});

test('financial formatters keep non-finite values out of KPI labels and data checks', () => {
  assert.equal(formatMoney(Number.NaN), '—');
  assert.equal(formatMoney(Number.POSITIVE_INFINITY), '—');
  assert.equal(formatFinancial(Number.NaN), '—');
  assert.equal(formatPercent(Number.NaN), '—');
  assert.equal(formatPercentSimple(Number.NaN), '—');
  assert.equal(formatLargeNumber(Number.NaN), '—');
  assert.equal(hasFinancialData(Number.NaN), false);
  assert.equal(formatRoi('<UNKNOWN>'), '—');
  assert.equal(formatRoiCompact('NaN% IRR'), '—');
});

test('generic widget number formatters reject placeholder strings and non-finite numbers', () => {
  assert.equal(formatFiniteFixed(Number.NaN), '—');
  assert.equal(formatFiniteFixed('<UNKNOWN>'), '—');
  assert.equal(formatFiniteFixed(12.345, 1), '12.3');
  assert.equal(formatFiniteNumber(Number.POSITIVE_INFINITY), '—');
  assert.equal(formatFiniteNumber('1,000'), '—');
  assert.equal(formatFiniteNumber(1000), '1,000');
  assert.equal(formatFinitePercent(Number.NaN), '—');
  assert.equal(formatFinitePercent(12.345, 1), '12.3%');
});

// ---------------------------------------------------------------------------
// formatFinancial — pending placeholder for null/undefined/zero
// ---------------------------------------------------------------------------

test('formatFinancial: pending placeholder for "no data" sentinels', () => {
  assert.equal(formatFinancial(null), '—');
  assert.equal(formatFinancial(undefined), '—');
  assert.equal(formatFinancial(0), '—');
  assert.equal(formatFinancial(null, 'pending'), 'pending');
});

test('formatFinancial: real values flow through formatMoney', () => {
  assert.equal(formatFinancial(42.7), '$42.7M');
  assert.equal(formatFinancial(2500), '$2.5B');
});

// ---------------------------------------------------------------------------
// formatPercent — must always render the sign and "%" suffix
// ---------------------------------------------------------------------------

test('formatPercent: positive values get explicit "+" sign', () => {
  assert.equal(formatPercent(5), '+5%');
  assert.equal(formatPercent(0), '+0%');
});

test('formatPercent: negative values keep the "-" sign (no double sign)', () => {
  assert.equal(formatPercent(-5), '-5%');
});

test('formatPercent: pending placeholder for null/undefined', () => {
  assert.equal(formatPercent(null), '—');
  assert.equal(formatPercent(undefined), '—');
});

// ---------------------------------------------------------------------------
// hasFinancialData — guards "render this column" decisions in the UI
// ---------------------------------------------------------------------------

test('hasFinancialData: zero counts as no data (would render as $0)', () => {
  assert.equal(hasFinancialData(0), false);
  assert.equal(hasFinancialData(null), false);
  assert.equal(hasFinancialData(undefined), false);
  assert.equal(hasFinancialData(0.001), true);
  assert.equal(hasFinancialData(-5), true);
});

// ---------------------------------------------------------------------------
// formatValueInMillions — like formatMoney but for non-nullable inputs.
// Critical: the same 999.5 crossover bug applies.
// ---------------------------------------------------------------------------

test('formatValueInMillions: 999.5 crossover promotes to B', () => {
  assert.equal(formatValueInMillions(999.5), '$1B');
  assert.equal(formatValueInMillions(1000), '$1B');
});

test('formatValueInMillions: hundreds rendered with no decimal', () => {
  assert.equal(formatValueInMillions(150), '$150M');
  assert.equal(formatValueInMillions(999), '$999M');
});

// ---------------------------------------------------------------------------
// formatLargeNumber — used for absolute counts (employees, transactions, etc).
// Must NOT confuse "millions" (the unit of formatMoney) with "raw numbers".
// ---------------------------------------------------------------------------

test('formatLargeNumber: K/M/B suffixes on raw numbers', () => {
  assert.equal(formatLargeNumber(950), '950');
  assert.equal(formatLargeNumber(1500), '1.5K');
  assert.equal(formatLargeNumber(2_500_000), '2.5M');
  assert.equal(formatLargeNumber(3_400_000_000), '3.40B');
});

test('formatLargeNumber: appends optional unit suffix', () => {
  assert.equal(formatLargeNumber(1500, ' employees'), '1.5K employees');
});

// ---------------------------------------------------------------------------
// formatPercentSimple — fixed-decimal percentage rendering
// ---------------------------------------------------------------------------

test('formatPercentSimple: respects decimals argument', () => {
  assert.equal(formatPercentSimple(12.345), '12.3%');
  assert.equal(formatPercentSimple(12.345, 2), '12.35%');
  assert.equal(formatPercentSimple(0), '0.0%');
});

// ---------------------------------------------------------------------------
// ROI helpers — used in the initiatives table
// ---------------------------------------------------------------------------

test('formatRoi: empty string falls back to "—"', () => {
  assert.equal(formatRoi(null), '—');
  assert.equal(formatRoi(undefined), '—');
  assert.equal(formatRoi(''), '—');
  assert.equal(formatRoi('   '), '—');
  assert.equal(formatRoi('28.7% IRR'), '28.7% IRR');
});

test('formatRoiCompact: extracts IRR from a substantive ROI string', () => {
  assert.equal(
    formatRoiCompact('€126m NPV · 28.7% IRR · 2.7-yr payback'),
    '28.7% IRR',
  );
  assert.equal(formatRoiCompact('15% IRR'), '15% IRR');
});

test('formatRoiCompact: falls back to first percentage when no IRR keyword', () => {
  assert.equal(formatRoiCompact('Margin uplift 12.5%'), '12.5%');
});

test('formatRoiCompact: truncates long no-percentage strings', () => {
  const out = formatRoiCompact('Significant qualitative strategic upside, plus board benefits');
  assert.ok(out.length <= 28, `expected <=28 chars, got ${out.length}`);
  assert.ok(out.endsWith('…'));
});

test('formatRoiCompact: blank input falls back to placeholder', () => {
  assert.equal(formatRoiCompact(null), '—');
  assert.equal(formatRoiCompact(''), '—');
  assert.equal(formatRoiCompact('   '), '—');
});

// ---------------------------------------------------------------------------
// formatValueWithUnit — currency-with-magnitude. THIS is the helper that has
// historically caused the "wrong currency units on every tenant's company
// overview row" regression: '€ M', '€ Bn', '€ K' must all promote/demote
// through the same scale formatter, preserving the recorded currency (no FX),
// so floating-point artifacts never reach the UI and suffixes remain correct.
// ---------------------------------------------------------------------------

test('formatValueWithUnit: currency M unit routes through formatMoney', () => {
  assert.equal(formatValueWithUnit(42.7, '€M'), '€42.7M');
  assert.equal(formatValueWithUnit(1405.89999999, '€M'), '€1.41B');
  assert.equal(formatValueWithUnit(10058, '€M'), '€10.06B');
});

test('formatValueWithUnit: currency Bn unit converts to millions then formats', () => {
  // 14.6 €Bn is 14_600 €M — must render as €14.6B, NOT €14.6M (the bug
  // would silently divide by 1000x and report tiny values for European
  // tenants whose KPIs are quoted in billions).
  assert.equal(formatValueWithUnit(14.6, '€Bn'), '€14.6B');
  assert.equal(formatValueWithUnit(2.5, '€B'), '€2.5B');
});

test('formatValueWithUnit: currency K unit converts down to millions', () => {
  // 5000 €K is 5 €M, should render as €5M without changing currency.
  assert.equal(formatValueWithUnit(5000, '€K'), '€5M');
});

test('formatValueWithUnit: bare currency unit (no magnitude) prefixes value', () => {
  assert.equal(formatValueWithUnit(123, '€'), '€123');
});

test('formatValueWithUnit: percentage units format inline (no extra space)', () => {
  assert.equal(formatValueWithUnit(15, '%'), '15%');
});

test('formatValueWithUnit: ratio units (x suffix) format inline', () => {
  assert.equal(formatValueWithUnit(2.5, 'x'), '2.5x');
});

test('formatValueWithUnit: free-text units get a separating space', () => {
  assert.equal(formatValueWithUnit(120, 'days'), '120 days');
  assert.equal(formatValueWithUnit(95, 'NPS'), '95 NPS');
});
