// Locks the keyword-overlap mapping that powers the CEO Priorities widget on
// the Strategy/Transformation page. The widget claims two visual links — to
// the strategy pillars and to the company Key Initiative OKRs — so a silent
// regression in either mapper would break the user-visible promise of the
// framework even though no error would surface.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  tokenize,
  priorityToPillarIndex,
  priorityToOkrIds,
  normalizeCeoPriority,
  hasExplicitPillar,
  hasExplicitOkrLinks,
  resolvePriorityPillarIndex,
  resolvePriorityOkrIds,
  prioritiesByPillar,
} from '../client/src/lib/ceoPriorityLinks.ts';

const WTW_PILLARS = [
  { name: 'Grow', description: 'Drive sustainable growth by expanding market presence, diversifying service offerings, and accelerating M&A activity in high-growth sectors' },
  { name: 'Simplify', description: 'Real estate rationalization, process optimization, and reducing reliance on low-margin assets to improve operational efficiency and margins' },
  { name: 'Transform', description: 'Technology modernization, AI integration into claims/HR services, digital transformation, and ESG/climate risk consulting capabilities' },
];

const WTW_OKRS = [
  { id: 'ki-1', objective: 'KI 1: Advanced Analytics — Leverage data analytics and modeling to provide insurers with risk assessment and underwriting insights, optimizing pricing strategies' },
  { id: 'ki-2', objective: 'KI 2: Digital Transformation — Invest in technology to modernize insurance processes' },
  { id: 'ki-3', objective: 'KI 3: Insurance Market Intelligence — Provide clients with comprehensive market analysis' },
  { id: 'ki-4', objective: 'KI 4: Product Development and Innovation — Collaborate with insurers to develop new products' },
  { id: 'ki-5', objective: 'KI 5: Risk Management Solutions — Deliver tailored risk management solutions' },
  { id: 'ki-6', objective: 'KI 6: Sustainability and ESG Integration — Support insurers in integrating ESG factors' },
  { id: 'ki-7', objective: 'KI 7: Partnerships and Collaborations — Engage in strategic partnerships with technology vendors' },
  { id: 'ki-8', objective: 'KI 8: Training and Development — Invest in insurance professionals' },
  { id: 'ki-9', objective: 'KI 9: Claims Optimization — Improve claims management processes' },
  { id: 'ki-10', objective: 'KI 10: Global Reach and Local Expertise — Combine global insights with local execution' },
];

// ---------- tokenize ----------

test('tokenize: drops short tokens and stop-words', () => {
  const toks = tokenize('The Digital Transformation of our Global Strategy');
  // "the", "of", "our" filtered as stop/short; "global" is in stop list.
  assert.deepEqual(toks.sort(), ['digital', 'strategy', 'transformation']);
});

test('tokenize: empty / falsy input returns []', () => {
  assert.deepEqual(tokenize(''), []);
  assert.deepEqual(tokenize('a an the of'), []);
});

// ---------- priorityToPillarIndex ----------

test('priorityToPillarIndex: maps "Digital Transformation" to the Transform pillar', () => {
  const idx = priorityToPillarIndex('Digital Transformation', WTW_PILLARS);
  assert.equal(idx, 2, 'expected Transform pillar (index 2)');
});

test('priorityToPillarIndex: maps "Operational Efficiency" to the Simplify pillar', () => {
  // "Simplify" description contains "operational efficiency".
  const idx = priorityToPillarIndex('Operational Efficiency', WTW_PILLARS);
  assert.equal(idx, 1, 'expected Simplify pillar (index 1)');
});

test('priorityToPillarIndex: maps "Growth and Market Expansion" to the Grow pillar', () => {
  // "Grow" description contains "growth" and "market".
  const idx = priorityToPillarIndex('Growth and Market Expansion', WTW_PILLARS);
  assert.equal(idx, 0, 'expected Grow pillar (index 0)');
});

test('priorityToPillarIndex: returns -1 when no pillar shares a token', () => {
  const idx = priorityToPillarIndex('Stakeholder Engagement', WTW_PILLARS);
  assert.equal(idx, -1, 'no pillar mentions stakeholders — should be unmatched');
});

test('priorityToPillarIndex: returns -1 with empty pillar list', () => {
  assert.equal(priorityToPillarIndex('Anything', []), -1);
});

// ---------- priorityToOkrIds ----------

test('priorityToOkrIds: "Digital Transformation" links to KI 2', () => {
  const ids = priorityToOkrIds('Digital Transformation', WTW_OKRS);
  assert.ok(ids.includes('ki-2'), `expected ki-2 in matches, got ${ids.join(',')}`);
});

test('priorityToOkrIds: "Sustainability and Corporate Responsibility" links to KI 6', () => {
  const ids = priorityToOkrIds('Sustainability and Corporate Responsibility', WTW_OKRS);
  assert.ok(ids.includes('ki-6'), `expected ki-6 in matches, got ${ids.join(',')}`);
});

test('priorityToOkrIds: "Strategic Partnerships" links to KI 7', () => {
  const ids = priorityToOkrIds('Strategic Partnerships', WTW_OKRS);
  assert.ok(ids.includes('ki-7'), `expected ki-7 in matches, got ${ids.join(',')}`);
});

test('priorityToOkrIds: "Talent Development" links to KI 8 (Training and Development)', () => {
  const ids = priorityToOkrIds('Talent Development', WTW_OKRS);
  assert.ok(ids.includes('ki-8'), `expected ki-8 in matches, got ${ids.join(',')}`);
});

test('priorityToOkrIds: returns [] when nothing matches', () => {
  // No OKR uses the word "philanthropy".
  const ids = priorityToOkrIds('Philanthropy', WTW_OKRS);
  assert.deepEqual(ids, []);
});

// ---------- normalizeCeoPriority ----------

test('normalizeCeoPriority: legacy plain string → tagged object with text only', () => {
  const n = normalizeCeoPriority('Stakeholder Engagement');
  assert.deepEqual(n, { text: 'Stakeholder Engagement' });
});

test('normalizeCeoPriority: object form preserves explicit pillar/OKR tags', () => {
  const n = normalizeCeoPriority({
    text: 'Stakeholder Engagement',
    pillarName: 'Grow',
    linkedOkrIds: ['ki-3', 'ki-7'],
  });
  assert.deepEqual(n, {
    text: 'Stakeholder Engagement',
    pillarName: 'Grow',
    linkedOkrIds: ['ki-3', 'ki-7'],
  });
});

test('normalizeCeoPriority: drops empty pillar/OKR fields so heuristic is restored', () => {
  const n = normalizeCeoPriority({ text: 'Foo', pillarName: '   ', linkedOkrIds: [] });
  assert.equal(n.pillarName, undefined);
  assert.equal(n.linkedOkrIds, undefined);
});

test('hasExplicitPillar / hasExplicitOkrLinks: report tag presence accurately', () => {
  assert.equal(hasExplicitPillar('plain'), false);
  assert.equal(hasExplicitPillar({ text: 'p' }), false);
  assert.equal(hasExplicitPillar({ text: 'p', pillarName: 'Grow' }), true);
  assert.equal(hasExplicitOkrLinks({ text: 'p' }), false);
  assert.equal(hasExplicitOkrLinks({ text: 'p', linkedOkrIds: [] }), false);
  assert.equal(hasExplicitOkrLinks({ text: 'p', linkedOkrIds: ['ki-1'] }), true);
});

// ---------- resolvePriorityPillarIndex ----------

test('resolvePriorityPillarIndex: legacy string falls back to keyword inference', () => {
  const r = resolvePriorityPillarIndex('Digital Transformation', WTW_PILLARS);
  assert.deepEqual(r, { index: 2, source: 'inferred' });
});

test('resolvePriorityPillarIndex: explicit pillarName overrides the heuristic', () => {
  // "Digital Transformation" would heuristically match the Transform pillar
  // (index 2). The CEO has explicitly tagged it as Grow (index 0) — explicit
  // wins.
  const r = resolvePriorityPillarIndex(
    { text: 'Digital Transformation', pillarName: 'Grow' },
    WTW_PILLARS,
  );
  assert.deepEqual(r, { index: 0, source: 'explicit' });
});

test('resolvePriorityPillarIndex: explicit pillar tag rescues unmatched priorities (Stakeholder Engagement)', () => {
  // Heuristic returns -1 for "Stakeholder Engagement" — it's exactly the case
  // that motivates this feature. With an explicit pillarName the widget gets
  // a real link.
  const heuristic = resolvePriorityPillarIndex('Stakeholder Engagement', WTW_PILLARS);
  assert.equal(heuristic.index, -1, 'precondition: heuristic cannot match Stakeholder Engagement');
  const explicit = resolvePriorityPillarIndex(
    { text: 'Stakeholder Engagement', pillarName: 'Grow' },
    WTW_PILLARS,
  );
  assert.deepEqual(explicit, { index: 0, source: 'explicit' });
});

test('resolvePriorityPillarIndex: explicit pillar that does not exist surfaces as explicit + index -1', () => {
  // Stale tag (pillar was renamed/removed). Source stays 'explicit' so the UI
  // can flag the broken tag instead of silently degrading to the heuristic.
  const r = resolvePriorityPillarIndex(
    { text: 'Digital Transformation', pillarName: 'Innovate' },
    WTW_PILLARS,
  );
  assert.deepEqual(r, { index: -1, source: 'explicit' });
});

test('resolvePriorityPillarIndex: pillar match is case-insensitive', () => {
  const r = resolvePriorityPillarIndex(
    { text: 'Anything', pillarName: 'grow' },
    WTW_PILLARS,
  );
  assert.deepEqual(r, { index: 0, source: 'explicit' });
});

// ---------- resolvePriorityOkrIds ----------

test('resolvePriorityOkrIds: legacy string falls back to heuristic', () => {
  const r = resolvePriorityOkrIds('Digital Transformation', WTW_OKRS);
  assert.equal(r.source, 'inferred');
  assert.ok(r.ids.includes('ki-2'));
});

test('resolvePriorityOkrIds: explicit linkedOkrIds override heuristic and are returned in declared order', () => {
  // Heuristic for "Digital Transformation" includes ki-2, but the CEO has
  // explicitly carried it via ki-1 and ki-9 — those win, and ki-2 is excluded.
  const r = resolvePriorityOkrIds(
    { text: 'Digital Transformation', linkedOkrIds: ['ki-1', 'ki-9'] },
    WTW_OKRS,
  );
  assert.deepEqual(r, { ids: ['ki-1', 'ki-9'], source: 'explicit' });
});

test('resolvePriorityOkrIds: explicit ids that no longer exist drop out silently', () => {
  // ki-99 doesn't exist; ki-3 does — only ki-3 is returned, but source stays
  // 'explicit' so the heuristic is NOT used as a fallback.
  const r = resolvePriorityOkrIds(
    { text: 'Stakeholder Engagement', linkedOkrIds: ['ki-99', 'ki-3'] },
    WTW_OKRS,
  );
  assert.deepEqual(r, { ids: ['ki-3'], source: 'explicit' });
});

test('resolvePriorityOkrIds: explicit-but-all-stale → empty ids with explicit source (UI prompts re-tag)', () => {
  const r = resolvePriorityOkrIds(
    { text: 'Stakeholder Engagement', linkedOkrIds: ['ki-99', 'ki-100'] },
    WTW_OKRS,
  );
  assert.deepEqual(r, { ids: [], source: 'explicit' });
});

test('resolvePriorityOkrIds: explicit OKR tag rescues Stakeholder Engagement (the motivating case)', () => {
  // Heuristic returns [] for Stakeholder Engagement — exactly the unlinked
  // priority called out in the task brief. Explicit tagging restores it.
  const heuristic = resolvePriorityOkrIds('Stakeholder Engagement', WTW_OKRS);
  assert.deepEqual(heuristic.ids, [], 'precondition: heuristic cannot match Stakeholder Engagement');
  const explicit = resolvePriorityOkrIds(
    { text: 'Stakeholder Engagement', linkedOkrIds: ['ki-7'] },
    WTW_OKRS,
  );
  assert.deepEqual(explicit, { ids: ['ki-7'], source: 'explicit' });
});

// ---------- prioritiesByPillar ----------

test('prioritiesByPillar: returns one bucket per pillar in the same order', () => {
  const result = prioritiesByPillar([], WTW_PILLARS);
  assert.equal(result.length, WTW_PILLARS.length);
  for (const bucket of result) assert.deepEqual(bucket, []);
});

test('prioritiesByPillar: buckets heuristic matches into the right pillar', () => {
  const priorities = [
    'Digital Transformation',     // → Transform (idx 2)
    'Operational Efficiency',     // → Simplify (idx 1)
    'Growth and Market Expansion',// → Grow (idx 0)
  ];
  const buckets = prioritiesByPillar(priorities, WTW_PILLARS);
  assert.equal(buckets[0].length, 1);
  assert.equal(buckets[0][0].originalIndex, 2);
  assert.equal(buckets[0][0].source, 'inferred');
  assert.equal(buckets[1].length, 1);
  assert.equal(buckets[1][0].originalIndex, 1);
  assert.equal(buckets[2].length, 1);
  assert.equal(buckets[2][0].originalIndex, 0);
});

test('prioritiesByPillar: explicit tag overrides heuristic and is reported as explicit', () => {
  // "Digital Transformation" heuristically maps to Transform (2); the CEO has
  // tagged it as Grow (0). The Grow bucket should win and source = explicit.
  const buckets = prioritiesByPillar(
    [{ text: 'Digital Transformation', pillarName: 'Grow' }],
    WTW_PILLARS,
  );
  assert.equal(buckets[0].length, 1);
  assert.equal(buckets[0][0].source, 'explicit');
  assert.equal(buckets[0][0].originalIndex, 0);
  assert.equal(buckets[2].length, 0, 'Transform bucket should NOT receive the priority');
});

test('prioritiesByPillar: priorities with no pillar match are dropped', () => {
  // "Stakeholder Engagement" has no heuristic pillar and no explicit tag, so
  // no bucket receives it (the CEO Priorities panel surfaces it separately as
  // "Cross-cutting").
  const buckets = prioritiesByPillar(['Stakeholder Engagement'], WTW_PILLARS);
  for (const bucket of buckets) assert.deepEqual(bucket, []);
});

test('prioritiesByPillar: stale explicit pillar tag (pillar deleted/renamed) is dropped, not surfaced under another pillar', () => {
  const buckets = prioritiesByPillar(
    [{ text: 'Digital Transformation', pillarName: 'Innovate' }],
    WTW_PILLARS,
  );
  for (const bucket of buckets) assert.deepEqual(bucket, []);
});

test('prioritiesByPillar: originalIndex preserves the position in the input array (the CEO Priorities panel keys rows by it)', () => {
  const priorities = [
    'Stakeholder Engagement',     // unmatched → dropped
    'Digital Transformation',     // → Transform (idx 2)
    'Operational Efficiency',     // → Simplify (idx 1)
  ];
  const buckets = prioritiesByPillar(priorities, WTW_PILLARS);
  assert.equal(buckets[2][0].originalIndex, 1, 'Digital Transformation lives at index 1 in the input');
  assert.equal(buckets[1][0].originalIndex, 2, 'Operational Efficiency lives at index 2 in the input');
});

test('prioritiesByPillar: mixed legacy strings and tagged objects co-exist in the same input', () => {
  const buckets = prioritiesByPillar(
    [
      'Digital Transformation',                                            // inferred → Transform
      { text: 'Stakeholder Engagement', pillarName: 'Grow' },             // explicit → Grow
      { text: 'Operational Efficiency' },                                  // tagged-no-tag → inferred → Simplify
    ],
    WTW_PILLARS,
  );
  assert.equal(buckets[0].length, 1);
  assert.equal(buckets[0][0].source, 'explicit');
  assert.equal(buckets[1].length, 1);
  assert.equal(buckets[1][0].source, 'inferred');
  assert.equal(buckets[2].length, 1);
  assert.equal(buckets[2][0].source, 'inferred');
});

test('prioritiesByPillar: empty pillars list returns an empty array (no buckets to populate)', () => {
  assert.deepEqual(prioritiesByPillar(['Digital Transformation'], []), []);
});

test('priorityToOkrIds: most WTW priorities link to at least one pillar or Key Initiative', () => {
  // Acceptance check on the documented WTW dataset. The widget is designed to
  // tolerate unlinked priorities (it surfaces them as "candidates for new
  // OKRs") so we don't require 100% coverage — but if linkage drops below the
  // majority of priorities the framework value collapses and the regression
  // should fail loudly.
  const wtwPriorities = [
    'Client-Centric Innovation',
    'Growth and Market Expansion',
    'Digital Transformation',
    'Talent Development',
    'Sustainability and Corporate Responsibility',
    'Operational Efficiency',
    'Risk Management Leadership',
    'Strategic Partnerships',
    'Adaptability to Market Change',
    'Stakeholder Engagement',
  ];
  let linked = 0;
  for (const p of wtwPriorities) {
    const okrLinks = priorityToOkrIds(p, WTW_OKRS);
    const pillarLink = priorityToPillarIndex(p, WTW_PILLARS);
    if (okrLinks.length > 0 || pillarLink >= 0) linked++;
  }
  assert.ok(
    linked >= Math.ceil(wtwPriorities.length * 0.7),
    `expected at least 70% of priorities to link to a pillar or OKR, got ${linked}/${wtwPriorities.length}`,
  );
});
