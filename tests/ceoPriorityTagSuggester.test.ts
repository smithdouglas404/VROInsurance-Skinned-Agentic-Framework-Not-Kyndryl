// Locks the CEO Priority tag-suggester contract: when the LLM is unavailable
// (no API key in the test env) the suggester must fall back to the keyword
// heuristic and still return one suggestion per input priority. This is what
// keeps the editor pre-fills useful for self-hosted / offline tenants.

import { test } from 'node:test';
import assert from 'node:assert/strict';

// Ensure the suggester sees NO reachable AI model for the fallback tests in
// this file: clear the Anthropic keys AND force provider 'off'. Without the
// provider override, AI_PROVIDER=cli in the dev env would make the suggester
// shell out to the local `claude` CLI and return real AI output (the feature
// working) instead of the deterministic heuristic these tests assert.
delete process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY;
delete process.env.ANTHROPIC_API_KEY;
process.env.AI_PROVIDER = 'off';

import { suggestCeoPriorityTags, hasAiModelAccess } from '../server/ceoPriorityTagSuggester.ts';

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

// Regression for the CLI-routing change: the local Claude subscription
// (AI_PROVIDER=cli) is reachable with NO API key, so the suggester must use AI
// in that mode; the paid gateway path still requires an Anthropic key.
test('hasAiModelAccess: CLI subscription is reachable with no API key', () => {
  assert.equal(hasAiModelAccess({ AI_PROVIDER: 'cli' } as NodeJS.ProcessEnv), true);
  assert.equal(
    hasAiModelAccess({
      AI_PROVIDER: 'cli',
      AI_INTEGRATIONS_ANTHROPIC_API_KEY: undefined,
      ANTHROPIC_API_KEY: undefined,
    } as NodeJS.ProcessEnv),
    true,
  );
});

test('hasAiModelAccess: gateway path requires an Anthropic key', () => {
  assert.equal(hasAiModelAccess({ AI_PROVIDER: 'off' } as NodeJS.ProcessEnv), false);
  assert.equal(
    hasAiModelAccess({ AI_PROVIDER: 'off', AI_INTEGRATIONS_ANTHROPIC_API_KEY: 'x' } as NodeJS.ProcessEnv),
    true,
  );
  assert.equal(
    hasAiModelAccess({ AI_PROVIDER: 'off', ANTHROPIC_API_KEY: 'x' } as NodeJS.ProcessEnv),
    true,
  );
});
