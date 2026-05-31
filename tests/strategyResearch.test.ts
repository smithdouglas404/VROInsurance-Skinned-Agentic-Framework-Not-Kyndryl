import { test } from 'node:test';
import assert from 'node:assert/strict';

import { shouldResearchStrategy } from '../server/whiteLabelEnrichment.ts';
import type { GroundedFacts } from '../server/whiteLabelEnrichment.ts';

function facts(overrides: Partial<GroundedFacts> = {}): GroundedFacts {
  return {
    source: 'test',
    extractedAt: new Date().toISOString(),
    documents: [],
    executives: [],
    companyFacts: {},
    financialKpis: [],
    climateMetrics: [],
    policies: [],
    capabilities: [],
    challenges: [],
    externalInfluences: [],
    enterpriseRisks: [],
    executiveQuotes: [],
    ...overrides,
  };
}

test('shouldResearchStrategy: null grounded facts → research (no docs at all)', () => {
  assert.equal(shouldResearchStrategy(null), true);
});

test('shouldResearchStrategy: empty strategy arrays + no prior attempt → research', () => {
  assert.equal(shouldResearchStrategy(facts()), true);
});

test('shouldResearchStrategy: existing policies → do NOT research (already grounded)', () => {
  assert.equal(shouldResearchStrategy(facts({ policies: [{ name: 'Solvency II' }] })), false);
});

test('shouldResearchStrategy: existing capabilities or challenges → do NOT research', () => {
  assert.equal(shouldResearchStrategy(facts({ capabilities: [{ name: 'Data platform' }] })), false);
  assert.equal(shouldResearchStrategy(facts({ challenges: [{ title: 'X', problem: 'p', solution: 's' }] })), false);
});

test('shouldResearchStrategy: empty result already attempted → do NOT re-query (credit guard)', () => {
  // The marker is set even when research returned nothing; a re-apply must not re-spend credits.
  assert.equal(shouldResearchStrategy(facts({ strategyResearchedAt: new Date().toISOString() })), false);
});

test('shouldResearchStrategy: attempt marker wins even if arrays somehow populated later', () => {
  assert.equal(
    shouldResearchStrategy(facts({ policies: [{ name: 'IFRS 17' }], strategyResearchedAt: new Date().toISOString() })),
    false,
  );
});
