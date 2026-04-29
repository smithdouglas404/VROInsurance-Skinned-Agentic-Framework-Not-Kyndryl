// Document grounding override regression tests for findExecutiveByRole.
//
// `findExecutiveByRole` is the matcher used by both
// `overrideConfigWithGroundedFacts` (pre-apply override) and
// `applyGroundedFactsToDashboard` (post-apply patch). If the regex drifts —
// e.g. a refactor that changes `chief\s+executive` to `chief executive`
// (loses the `\s+`, breaking double-space titles) — the dashboard's CEO/CFO
// names will silently revert to the Perplexity guess, even when a
// hand-uploaded annual report contains the verified executive list.
//
// We exercise the full set of title patterns we have seen in real annual
// reports (with prefixes, parentheticals, mixed casing, double whitespace)
// and confirm that ambiguous titles do NOT cross-match the wrong role.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { findExecutiveByRole } from '../server/documentGrounding.ts';

type Exec = { title: string; name: string };

const sampleExecs: Exec[] = [
  { title: 'Chief Executive Officer', name: 'Alice Anderson' },
  { title: 'Chief Financial Officer (Group)', name: 'Bob Bond' },
  { title: 'Group Chief Risk Officer', name: 'Carol Cross' },
  { title: 'Chief Operating Officer', name: 'Dan Drake' },
  { title: 'Chief Marketing Officer', name: 'Eve Edwards' },
  { title: 'Head of Strategy', name: 'Frank Fox' },
];

test('findExecutiveByRole: matches CEO via "Chief Executive Officer"', () => {
  const ceo = findExecutiveByRole(sampleExecs, 'ceo');
  assert.equal(ceo?.name, 'Alice Anderson');
});

test('findExecutiveByRole: matches CFO via parenthetical title', () => {
  const cfo = findExecutiveByRole(sampleExecs, 'cfo');
  assert.equal(cfo?.name, 'Bob Bond');
});

test('findExecutiveByRole: matches CRO via "Group Chief Risk Officer"', () => {
  const cro = findExecutiveByRole(sampleExecs, 'cro');
  assert.equal(cro?.name, 'Carol Cross');
});

test('findExecutiveByRole: short-form "CEO" / "CFO" / "CRO" titles', () => {
  const execs: Exec[] = [
    { title: 'CEO', name: 'A' },
    { title: 'CFO', name: 'B' },
    { title: 'CRO', name: 'C' },
  ];
  assert.equal(findExecutiveByRole(execs, 'ceo')?.name, 'A');
  assert.equal(findExecutiveByRole(execs, 'cfo')?.name, 'B');
  assert.equal(findExecutiveByRole(execs, 'cro')?.name, 'C');
});

test('findExecutiveByRole: lowercase "chief executive" still matches CEO', () => {
  const execs: Exec[] = [{ title: 'chief executive', name: 'X' }];
  assert.equal(findExecutiveByRole(execs, 'ceo')?.name, 'X');
});

test('findExecutiveByRole: tolerates double whitespace in title', () => {
  const execs: Exec[] = [{ title: 'Chief  Executive  Officer', name: 'X' }];
  assert.equal(findExecutiveByRole(execs, 'ceo')?.name, 'X');
});

test('findExecutiveByRole: COO/CMO do NOT cross-match into CEO/CFO/CRO', () => {
  const execs: Exec[] = [
    { title: 'Chief Operating Officer', name: 'COO' },
    { title: 'Chief Marketing Officer', name: 'CMO' },
    { title: 'Chief Compliance Officer', name: 'CCO' },
    { title: 'CTO', name: 'TechBoss' },
  ];
  assert.equal(findExecutiveByRole(execs, 'ceo'), undefined);
  assert.equal(findExecutiveByRole(execs, 'cfo'), undefined);
  assert.equal(findExecutiveByRole(execs, 'cro'), undefined);
});

test('findExecutiveByRole: returns first match when duplicates exist', () => {
  const execs: Exec[] = [
    { title: 'Chief Executive Officer', name: 'First' },
    { title: 'Chief Executive Officer (Designate)', name: 'Second' },
  ];
  assert.equal(findExecutiveByRole(execs, 'ceo')?.name, 'First');
});

test('findExecutiveByRole: undefined / null / empty list returns undefined', () => {
  assert.equal(findExecutiveByRole(undefined, 'ceo'), undefined);
  assert.equal(findExecutiveByRole(null, 'cfo'), undefined);
  assert.equal(findExecutiveByRole([], 'cro'), undefined);
});

test('findExecutiveByRole: missing role in list returns undefined (no fallback)', () => {
  // Critical: must NOT silently return the first executive — that would
  // populate CRO with the CEO's name on dashboards where the source PDF
  // simply doesn't list a CRO.
  const execs: Exec[] = [{ title: 'Chief Executive Officer', name: 'Alice' }];
  assert.equal(findExecutiveByRole(execs, 'cro'), undefined);
  assert.equal(findExecutiveByRole(execs, 'cfo'), undefined);
});

test('findExecutiveByRole: matcher is title-only (does not look at name)', () => {
  // Sanity: the matcher uses title regex only. A person literally named "CEO"
  // with a different title must not be picked up as CEO.
  const execs: Exec[] = [{ title: 'Head of Investor Relations', name: 'CEO Smith' }];
  assert.equal(findExecutiveByRole(execs, 'ceo'), undefined);
});

test('findExecutiveByRole: works with extra fields on executive entries', () => {
  // The function is generic over `T extends { title: string }`. Confirm a
  // caller passing the full GroundedFacts executive shape (with `since`,
  // `sourceQuote`) still gets the entry back unchanged.
  const execs = [
    { title: 'Chief Financial Officer', name: 'Bob', since: '2022', sourceQuote: 'page 14' },
  ];
  const cfo = findExecutiveByRole(execs, 'cfo');
  assert.deepEqual(cfo, execs[0], 'must return the full original entry');
});
