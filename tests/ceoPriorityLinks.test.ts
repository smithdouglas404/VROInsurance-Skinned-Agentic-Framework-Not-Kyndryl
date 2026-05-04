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
