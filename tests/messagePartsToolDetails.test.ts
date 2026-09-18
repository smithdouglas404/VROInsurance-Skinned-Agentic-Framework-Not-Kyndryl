import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import type { UIMessage } from 'ai';
import { MessageParts, formatToolData } from '../client/src/components/agent-first/MessageParts';

const snapshot = {
  type: 'tool-fetchPortfolioSnapshot',
  toolCallId: 'snapshot-test',
  state: 'output-available',
  input: { limit: 8 },
  output: { totalProjects: 21, portfolioBudget: 922.8000000000001 },
} as UIMessage['parts'][number];
const answer = { type: 'text', text: 'Two projects are at risk.' } as const;

test('completed and hydrated results are hidden; the answer remains visible', () => {
  const html = renderToStaticMarkup(React.createElement(MessageParts, { parts: [snapshot, answer] }));
  assert.match(html, /Show data used/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /Two projects are at risk/);
  assert.doesNotMatch(html, /<pre|portfolioBudget|fetchPortfolioSnapshot\(\)/);
});

test('progress and errors stay visible without opening technical details', () => {
  const progress = renderToStaticMarkup(React.createElement(MessageParts, {
    parts: [{ ...snapshot, state: 'input-available', output: undefined } as typeof snapshot],
  }));
  assert.match(progress, /Checking data/);
  assert.doesNotMatch(progress, /<pre/);
  const error = renderToStaticMarkup(React.createElement(MessageParts, {
    parts: [{ ...snapshot, state: 'output-error', errorText: 'Data is unavailable' } as typeof snapshot],
  }));
  assert.match(error, /role="alert"/);
  assert.match(error, /Data is unavailable/);
  assert.doesNotMatch(error, /<pre|portfolioBudget/);
  const returnedError = renderToStaticMarkup(React.createElement(MessageParts, {
    parts: [{ ...snapshot, state: 'output-available', output: { error: 'Project not found in this tenant' } } as typeof snapshot],
  }));
  assert.match(returnedError, /role="alert"/);
  assert.match(returnedError, /Project not found in this tenant/);
  assert.doesNotMatch(returnedError, /Show data used|<pre/);
});

test('data can be opened and closed; stream completion does not auto-expand it', async () => {
  const dom = new JSDOM('<div id="root"></div>');
  const g = globalThis as unknown as Record<string, unknown>;
  const original = { window: g.window, document: g.document, IS_REACT_ACT_ENVIRONMENT: g.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(g, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const host = dom.window.document.getElementById('root')!;
  const root = createRoot(host);
  try {
    await act(async () => root.render(React.createElement(MessageParts, {
      parts: [{ ...snapshot, state: 'input-available', output: undefined } as typeof snapshot, answer],
    })));
    await act(async () => root.render(React.createElement(MessageParts, { parts: [snapshot, answer] })));
    assert.equal(host.querySelector('pre'), null);
    const button = host.querySelector('button')!;
    assert.equal(button.textContent, 'Show data used');
    await act(async () => button.click());
    assert.equal(button.getAttribute('aria-expanded'), 'true');
    assert.match(host.textContent!, /portfolioBudget/);
    assert.match(host.textContent!, /922\.8/);
    assert.doesNotMatch(host.textContent!, /922\.8000000000001/);
    await act(async () => button.click());
    assert.equal(button.getAttribute('aria-expanded'), 'false');
    assert.equal(host.querySelector('pre'), null);
    assert.match(host.textContent!, /Two projects are at risk/);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    Object.assign(g, original);
  }
});

test('display formatting removes decimal noise without mutating stored values', () => {
  const data = { amount: 922.8000000000001, small: 0.0000123456789, count: 21, name: 'Example' };
  assert.equal(formatToolData('already formatted'), 'already formatted');
  assert.deepEqual(JSON.parse(formatToolData(data)!), { ...data, amount: 922.8 });
  assert.equal(data.amount, 922.8000000000001);
});