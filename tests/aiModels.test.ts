import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getModel, getAnthropic } from '../server/aiModels';

test('AI_PROVIDER=cli routes to the CLI-backed model', () => {
  const prev = process.env.AI_PROVIDER;
  process.env.AI_PROVIDER = 'cli';
  try {
    const model = getModel('claude-haiku-4-5');
    assert.equal(model.specificationVersion, 'v3');
    assert.equal(model.provider, 'cli-claude');
    assert.equal(model.modelId, 'claude-haiku-4-5');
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

test('getAnthropic() is a drop-in factory honoring the provider', () => {
  const prev = process.env.AI_PROVIDER;
  process.env.AI_PROVIDER = 'cli';
  try {
    const model = getAnthropic()('claude-opus-4-1');
    assert.equal(model.provider, 'cli-claude');
    assert.equal(model.modelId, 'claude-opus-4-1');
  } finally {
    if (prev === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = prev;
  }
});
