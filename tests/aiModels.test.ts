import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { getModel, getAnthropic, resolveWhiteLabelProvider } from '../server/aiModels';

let savedOverride: string | undefined;
beforeEach(() => {
  savedOverride = process.env.WHITELABEL_AI_PROVIDER;
  delete process.env.WHITELABEL_AI_PROVIDER;
});
afterEach(() => {
  if (savedOverride === undefined) delete process.env.WHITELABEL_AI_PROVIDER;
  else process.env.WHITELABEL_AI_PROVIDER = savedOverride;
});

test('direct Anthropic onboarding is explicit and does not silently alter the existing default', () => {
  assert.equal(resolveWhiteLabelProvider({ AI_PROVIDER: 'replit', WHITELABEL_AI_PROVIDER: 'anthropic' }), 'anthropic');
  assert.equal(resolveWhiteLabelProvider({ AI_PROVIDER: 'cli', WHITELABEL_AI_PROVIDER: 'anthropic' }), 'anthropic');
  assert.equal(resolveWhiteLabelProvider({ AI_PROVIDER: 'anthropic' }), 'replit');
  assert.equal(resolveWhiteLabelProvider({ AI_PROVIDER: 'cli' }), 'cli');
  assert.throws(() => resolveWhiteLabelProvider({ WHITELABEL_AI_PROVIDER: 'invalid' }), /must be/);
});

test('the onboarding override is not consulted by the live tenant surface', () => {
  process.env.WHITELABEL_AI_PROVIDER = 'invalid';
  assert.doesNotThrow(() => getModel('claude-sonnet-4-5', 'tenant'));
  assert.throws(() => getModel('claude-sonnet-4-5', 'whitelabel'), /must be/);
});

test('managed onboarding uses available Sonnet without changing live tenant model selection', () => {
  process.env.WHITELABEL_AI_PROVIDER = 'replit';
  assert.equal(getModel('claude-sonnet-4-5', 'whitelabel').modelId, 'claude-sonnet-4-6');
  assert.equal(getAnthropic('whitelabel')('claude-sonnet-4-5').modelId, 'claude-sonnet-4-6');
  assert.equal(getModel('claude-sonnet-4-6', 'whitelabel').modelId, 'claude-sonnet-4-6');
  assert.equal(getModel('claude-haiku-4-5', 'whitelabel').modelId, 'claude-haiku-4-5');
  assert.equal(getModel('claude-sonnet-4-5', 'tenant').modelId, 'claude-sonnet-4-5');
});

test('the gateway compatibility mapping does not override explicit CLI onboarding', () => {
  process.env.WHITELABEL_AI_PROVIDER = 'cli';
  const model = getModel('claude-sonnet-4-5', 'whitelabel');
  assert.equal(model.provider, 'cli-claude');
  assert.equal(model.modelId, 'claude-sonnet-4-5');
});

test("AI_PROVIDER=cli routes the 'whitelabel' surface to the CLI-backed model", () => {
  const prev = process.env.AI_PROVIDER;
  process.env.AI_PROVIDER = 'cli';
  try {
    const model = getModel('claude-haiku-4-5', 'whitelabel');
    assert.equal(model.specificationVersion, 'v3');
    assert.equal(model.provider, 'cli-claude');
    assert.equal(model.modelId, 'claude-haiku-4-5');
  } finally {
    if (prev === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = prev;
  }
});

test("the tenant surface NEVER uses the CLI, even when AI_PROVIDER=cli", () => {
  const prev = process.env.AI_PROVIDER;
  process.env.AI_PROVIDER = 'cli';
  try {
    // Default surface is 'tenant' — live dashboard AI must stay on the gateway.
    const fromDefault = getModel('claude-sonnet-4-5');
    assert.notEqual(fromDefault.provider, 'cli-claude');
    assert.equal(fromDefault.modelId, 'claude-sonnet-4-5');

    const fromExplicit = getModel('claude-sonnet-4-5', 'tenant');
    assert.notEqual(fromExplicit.provider, 'cli-claude');
  } finally {
    if (prev === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = prev;
  }
});

test('default provider routes to the Anthropic gateway (not the CLI model)', () => {
  const prev = process.env.AI_PROVIDER;
  delete process.env.AI_PROVIDER;
  try {
    const model = getModel('claude-sonnet-4-5');
    assert.equal(model.specificationVersion, 'v3');
    assert.notEqual(model.provider, 'cli-claude');
    assert.equal(model.modelId, 'claude-sonnet-4-5');
  } finally {
    if (prev !== undefined) process.env.AI_PROVIDER = prev;
  }
});

test('getAnthropic() is a drop-in factory; only the whitelabel surface honors CLI', () => {
  const prev = process.env.AI_PROVIDER;
  process.env.AI_PROVIDER = 'cli';
  try {
    const wl = getAnthropic('whitelabel')('claude-opus-4-1');
    assert.equal(wl.provider, 'cli-claude');
    assert.equal(wl.modelId, 'claude-opus-4-1');

    const tenant = getAnthropic()('claude-opus-4-1');
    assert.notEqual(tenant.provider, 'cli-claude');
    assert.equal(tenant.modelId, 'claude-opus-4-1');
  } finally {
    if (prev === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = prev;
  }
});
