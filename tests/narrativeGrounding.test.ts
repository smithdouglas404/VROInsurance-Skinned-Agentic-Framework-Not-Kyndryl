// Regression guard for Task #46 — locks the AI-narrative grounding contract
// established in Task #45.
//
// Two layers:
//
//   1. PROMPT-LINT — scan the source of the narrative generators
//      (`server/executiveInsights.ts`, `server/askPM.ts`) and assert that:
//        (a) they still carry the grounding instruction ("cite ONLY figures
//            that literally appear in the context" + "omitting a number is
//            better than inventing one"), and
//        (b) they contain NO hardcoded monetary example (a literal currency
//            symbol immediately followed by a digit, e.g. "$2.5M"). All money
//            in these prompts must flow through the `${currencySymbol}`/`cs()`
//            template, never a baked-in figure — a baked-in figure is exactly
//            the kind of leading example the model pattern-fills with invented
//            values (the old "$2.5M value leakage" trap).
//
//   2. FIGURE ORACLE — unit-test the pure helper in
//      `server/narrativeGrounding.ts` that, given a generated narrative and the
//      context it was built from, flags any figure the context does not
//      support. This is the runtime safety net; the fixtures below encode the
//      exact fabrication (fake percentages) that motivated Task #45.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import {
  extractFigures,
  numericCores,
  findUnsupportedFigures,
  isNarrativeGrounded,
} from '../server/narrativeGrounding.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.resolve(here, '..', 'server');

// Files that build AI prompts whose output is shown to users as narrative.
const PROMPT_FILES = [
  path.join(SERVER_DIR, 'executiveInsights.ts'),
  path.join(SERVER_DIR, 'askPM.ts'),
] as const;

// A literal currency symbol directly (optionally with one space) followed by a
// digit. This does NOT match `${currencySymbol}439M` (the `$` is followed by
// `{`) or `${cs()}` — only a genuinely hardcoded amount like "$2.5M" / "€10M".
const HARDCODED_MONEY_RE = /[$€£¥₹]\s?\d/;

// ---------------------------------------------------------------------------
// Layer 1 — prompt lint
// ---------------------------------------------------------------------------

test('executive-insights prompt carries the grounding instruction', () => {
  const src = readFileSync(
    path.join(SERVER_DIR, 'executiveInsights.ts'),
    'utf-8',
  );
  assert.match(
    src,
    /Cite ONLY figures that literally appear in the context/,
    'executiveInsights.ts lost its "cite ONLY figures" grounding instruction',
  );
  assert.match(
    src,
    /Omitting a number is always better than inventing one/,
    'executiveInsights.ts lost its "omit rather than invent" instruction',
  );
});

test('Ask-PM prompt carries the grounding instruction', () => {
  const src = readFileSync(path.join(SERVER_DIR, 'askPM.ts'), 'utf-8');
  assert.match(
    src,
    /Use ONLY the data provided/,
    'askPM.ts lost its "use ONLY the data provided" instruction',
  );
  assert.match(
    src,
    /Never fabricate a metric/,
    'askPM.ts lost its "never fabricate a metric" instruction',
  );
});

for (const filePath of PROMPT_FILES) {
  const relPath = path.relative(path.resolve(here, '..'), filePath);
  test(`${relPath} contains no hardcoded monetary example`, () => {
    const lines = readFileSync(filePath, 'utf-8').split('\n');
    const offenders: string[] = [];
    for (let i = 0; i < lines.length; i++) {
      if (HARDCODED_MONEY_RE.test(lines[i])) {
        offenders.push(`  ${relPath}:${i + 1}: ${lines[i].trim()}`);
      }
    }
    assert.equal(
      offenders.length,
      0,
      `Found ${offenders.length} hardcoded monetary example(s). Money in AI ` +
        `prompts must use the \${currencySymbol}/cs() template, never a baked-in ` +
        `figure the model can pattern-fill with an invented value:\n${offenders.join('\n')}`,
    );
  });
}

// The specific anti-pattern from Task #45: a "value leakage" example paired
// with a hardcoded number. The current prompts reference "value leakage" only
// to forbid it (with NO adjacent digit), so this must stay clean.
for (const filePath of PROMPT_FILES) {
  const relPath = path.relative(path.resolve(here, '..'), filePath);
  test(`${relPath} never pairs "leakage" with a hardcoded figure`, () => {
    const src = readFileSync(filePath, 'utf-8');
    const offending = /leakage[^\n]{0,40}[$€£¥₹]?\s?\d[\d,]*(?:\.\d+)?\s?[%KMB]/i;
    assert.ok(
      !offending.test(src),
      `${relPath} appears to pair a "leakage" example with a concrete number — ` +
        `express leakage as the real "budget at risk" figure, never a made-up stat`,
    );
  });
}

// ---------------------------------------------------------------------------
// Layer 2 — figure oracle (pure helper)
// ---------------------------------------------------------------------------

test('extractFigures picks up money and percentage tokens, ignores bare integers', () => {
  const figs = extractFigures('Budget at risk is $12.5M, ROI 8% across 3 projects (92 vs 95).');
  const raws = figs.map((f) => f.raw.trim());
  assert.deepEqual(raws, ['$12.5M', '8%']);
  assert.equal(figs[0].kind, 'money');
  assert.equal(figs[0].core, '12.5');
  assert.equal(figs[1].kind, 'percent');
  assert.equal(figs[1].core, '8');
});

test('numericCores strips thousands separators and captures all numbers', () => {
  const cores = numericCores('Total $1,250,000 over 14 days at 8.5%.');
  assert.ok(cores.has('1250000'));
  assert.ok(cores.has('14'));
  assert.ok(cores.has('8.5'));
});

test('findUnsupportedFigures flags fabricated percentages absent from context', () => {
  const context = [
    'PORTFOLIO FINANCIALS',
    'Realized ROI value: $12.5M',
    'Average expected ROI across projects: 8%',
    'Budget at risk: $30.0M across 4 epics',
  ].join('\n');
  // The exact fabrication that motivated Task #45.
  const narrative =
    'The portfolio shows 13.5% value leakage despite 12.1% ROI, risking $30.0M.';
  const flagged = findUnsupportedFigures(narrative, context);
  const cores = flagged.map((f) => f.core).sort();
  assert.deepEqual(cores, ['12.1', '13.5']);
  assert.equal(isNarrativeGrounded(narrative, context), false);
});

test('findUnsupportedFigures accepts equivalent formatting but rejects unsupported currency conversion', () => {
  const context = 'Budget at risk: $30.0M across 4 epics. Average expected ROI 8%.';
  const narrative = 'We flag €30.0m of budget at risk with an 8% expected ROI.';
  assert.equal(findUnsupportedFigures(narrative, context).length, 1);
  assert.equal(isNarrativeGrounded(narrative, context), false);
  assert.equal(isNarrativeGrounded('We flag $30,000,000 of budget at risk with 8% expected ROI.', context), true);
});

test('a figure whose value is nowhere in context is unsupported even with a supported one present', () => {
  const context = 'Budget at risk: $30.0M.';
  const narrative = 'Exposure is $30.0M, up from a fabricated 47%.';
  const flagged = findUnsupportedFigures(narrative, context);
  assert.equal(flagged.length, 1);
  assert.equal(flagged[0].core, '47');
  assert.equal(flagged[0].kind, 'percent');
});
