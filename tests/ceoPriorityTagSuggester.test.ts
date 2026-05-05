// Locks the CEO Priority tag-suggester contract: when the LLM is unavailable
// (no API key in the test env) the suggester must fall back to the keyword
// heuristic and still return one suggestion per input priority. This is what
// keeps the editor pre-fills useful for self-hosted / offline tenants.

import { test } from 'node:test';
import assert from 'node:assert/strict';

// Ensure no Anthropic key is visible to the suggester for this test file —
// we want to exercise the fallback path deterministically.
delete process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY;
delete process.env.ANTHROPIC_API_KEY;

import { suggestCeoPriorityTags } from '../server/ceoPriorityTagSuggester.ts';

const PILLARS = [
  { name: 'Grow', description: 'expand market presence and accelerate growth' },
  { name: 'Simplify', description: 'operational efficiency and process optimization' },
  { name: 'Transform', description: 'technology modernization, digital transformation' },
];

const OKRS = [
  { id: 'ki-1', objective: 'Advanced Analytics — Leverage data analytics' },
  { id: 'ki-2', objective: 'Digital Transformation — Modernize processes with technology' },
  { id: 'ki-6', objective: 'Sustainability and ESG Integration' },
  { id: 'ki-8', objective: 'Training and Development' },
];

test('suggestCeoPriorityTags: returns one suggestion per priority via heuristic fallback when no API key', async () => {
  const out = await suggestCeoPriorityTags({
    priorities: [
      { text: 'Digital Transformation' },
      { text: 'Talent Development' },
      { text: 'Stakeholder Engagement' },
    ],
    pillars: PILLARS,
    okrs: OKRS,
  });
  assert.equal(out.provider, 'heuristic');
  assert.equal(out.suggestions.length, 3);
  assert.ok(out.fallbackReason, 'should explain why the heuristic was used');
  for (let i = 0; i < out.suggestions.length; i++) {
    assert.equal(out.suggestions[i].priorityIndex, i, 'priorityIndex must match input order');
    assert.equal(out.suggestions[i].source, 'heuristic');
  }
});

test('suggestCeoPriorityTags: heuristic links Digital Transformation to Transform pillar + KI 2', async () => {
  const out = await suggestCeoPriorityTags({
    priorities: [{ text: 'Digital Transformation' }],
    pillars: PILLARS,
    okrs: OKRS,
  });
  const s = out.suggestions[0];
  assert.equal(s.pillarName, 'Transform');
  assert.ok(s.linkedOkrIds.includes('ki-2'), `expected ki-2 in linkedOkrIds, got ${s.linkedOkrIds.join(',')}`);
});

test('suggestCeoPriorityTags: empty priorities returns empty suggestions and never throws', async () => {
  const out = await suggestCeoPriorityTags({
    priorities: [],
    pillars: PILLARS,
    okrs: OKRS,
  });
  assert.deepEqual(out.suggestions, []);
});

test('suggestCeoPriorityTags: priority with no overlap returns empty pillar/okr but still a suggestion row', async () => {
  // "Stakeholder Engagement" has no token overlap with any pillar/OKR in
  // this fixture — the suggester must still emit a row so the editor doesn't
  // skip it.
  const out = await suggestCeoPriorityTags({
    priorities: [{ text: 'Stakeholder Engagement' }],
    pillars: PILLARS,
    okrs: OKRS,
  });
  assert.equal(out.suggestions.length, 1);
  assert.equal(out.suggestions[0].pillarName, null);
  assert.deepEqual(out.suggestions[0].linkedOkrIds, []);
});

test('suggestCeoPriorityTags: missing pillars triggers heuristic + fallback reason (no LLM call)', async () => {
  const out = await suggestCeoPriorityTags({
    priorities: [{ text: 'Anything' }],
    pillars: [],
    okrs: OKRS,
  });
  assert.equal(out.provider, 'heuristic');
  assert.match(out.fallbackReason || '', /pillars|API key/i);
  assert.equal(out.suggestions.length, 1);
});
