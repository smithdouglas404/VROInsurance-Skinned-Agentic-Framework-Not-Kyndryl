import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getModel, getAnthropic } from '../server/aiModels';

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
