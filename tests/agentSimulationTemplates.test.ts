// Agent simulation pattern matching regression tests.
//
// `generateMessage` is fed templates from `WORKFLOW_TEMPLATES` and is supposed
// to substitute every `{placeholder}` with a real value. If a refactor adds a
// new placeholder (say `{tenant}`) but forgets to add the `.replace()` call,
// the dashboard's "live agent ticker" suddenly displays raw `{tenant}`
// strings to executives. We have caught that regression in production
// before — these tests stop it from happening again.
//
// We also enforce that every `{target}` / `{source}` template pulls a
// secondary agent (so the inter-agent communication graph isn't broken),
// and that the chosen secondary agent is never the same as the primary.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  AGENTS,
  WORKFLOW_TEMPLATES,
  generateMessage,
} from '../server/agentSimulation.ts';

const PLACEHOLDER_RE = /\{[a-z]+\}/i;

test('AGENTS: every agent has the required fields', () => {
  assert.ok(AGENTS.length >= 2, 'must have ≥2 agents (so secondary≠primary is possible)');
  for (const a of AGENTS) {
    assert.ok(typeof a.id === 'string' && a.id.length > 0, `agent missing id: ${JSON.stringify(a)}`);
    assert.ok(typeof a.name === 'string' && a.name.length > 0, `agent missing name: ${JSON.stringify(a)}`);
  }
  // IDs must be unique — otherwise the `a.id !== primaryAgent.id` filter
  // produces collisions and secondary === primary.
  const ids = AGENTS.map(a => a.id);
  assert.equal(new Set(ids).size, ids.length, 'agent ids must be unique');
});

test('WORKFLOW_TEMPLATES: every template is a non-empty string', () => {
  const types = Object.keys(WORKFLOW_TEMPLATES) as (keyof typeof WORKFLOW_TEMPLATES)[];
  assert.ok(types.length > 0);
  for (const t of types) {
    assert.ok(Array.isArray(WORKFLOW_TEMPLATES[t]), `${t}: must be array`);
    assert.ok(WORKFLOW_TEMPLATES[t].length > 0, `${t}: must have at least one template`);
    for (const tpl of WORKFLOW_TEMPLATES[t]) {
      assert.ok(typeof tpl === 'string' && tpl.length > 0, `${t}: bad template ${tpl}`);
    }
  }
});

test('generateMessage: substitutes every placeholder for every template (1k iterations)', () => {
  // Loop many times: pickRandom() is non-deterministic, so we want strong
  // confidence that none of the random branches leaves a `{xyz}` leak.
  const types = Object.keys(WORKFLOW_TEMPLATES) as (keyof typeof WORKFLOW_TEMPLATES)[];
  for (let i = 0; i < 1000; i++) {
    const type = types[i % types.length];
    const templates = WORKFLOW_TEMPLATES[type];
    const tpl = templates[Math.floor(Math.random() * templates.length)];
    const { message, primaryAgent, secondaryAgent } = generateMessage(tpl);

    assert.ok(typeof message === 'string' && message.length > 0,
      `iteration ${i} (${type}): empty message`);
    assert.ok(!PLACEHOLDER_RE.test(message),
      `iteration ${i} (${type}): unsubstituted placeholder in: "${message}" (template: "${tpl}")`);

    assert.ok(primaryAgent && primaryAgent.id, `iteration ${i}: missing primaryAgent`);

    if (tpl.includes('{target}') || tpl.includes('{source}')) {
      assert.ok(secondaryAgent, `iteration ${i}: template needs secondary, got none for "${tpl}"`);
      assert.notEqual(secondaryAgent!.id, primaryAgent.id,
        `iteration ${i}: secondary must differ from primary`);
    }
  }
});

test('generateMessage: simple template with {agent} only', () => {
  const { message, primaryAgent, secondaryAgent } = generateMessage('{agent} did a thing');
  assert.equal(message, `${primaryAgent.name} did a thing`);
  assert.equal(secondaryAgent, undefined, 'no {target}/{source} → no secondary needed');
});

test('generateMessage: template with {target} pulls a distinct secondary', () => {
  const { message, primaryAgent, secondaryAgent } = generateMessage('{agent} → {target}');
  assert.ok(secondaryAgent);
  assert.notEqual(secondaryAgent!.id, primaryAgent.id);
  assert.equal(message, `${primaryAgent.name} → ${secondaryAgent!.name}`);
});

test('generateMessage: {count} substitutes a numeric value', () => {
  for (let i = 0; i < 20; i++) {
    const { message } = generateMessage('count is {count}');
    const m = message.match(/count is (\d+)/);
    assert.ok(m, `count placeholder not numeric: "${message}"`);
    const n = Number(m![1]);
    assert.ok(n >= 3 && n <= 22, `count out of expected [3,22] range: ${n}`);
  }
});
