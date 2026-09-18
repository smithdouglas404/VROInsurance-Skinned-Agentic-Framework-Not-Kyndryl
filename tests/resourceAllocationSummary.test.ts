import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AiopsResourceAllocation } from '../shared/schema';
import { ResourceAllocationSummary, formatAllocationUsd } from '../client/src/components/aiops/ResourceAllocationSummary';

function scenario(overrides: Partial<AiopsResourceAllocation['totals']> = {}): AiopsResourceAllocation {
  return {
    provenance: { kind: 'simulated', scope: 'production', currency: 'USD', description: 'Deterministic service-catalog scenario, not measured usage.' },
    empty: false,
    utilization: [],
    callouts: [],
    teamEfficiency: { toilPct: 30, projectWorkPct: 70, trend: [], summary: 'Illustrative team effort.' },
    totals: {
      optimal: 9, underProvisioned: 4, overProvisioned: 0,
      estimatedMonthlySavingsUsd: 0, additionalMonthlyCostUsd: 9410, netMonthlySavingsUsd: -9410,
      ...overrides,
    },
  };
}

test('scale-up-only scenario explains zero savings and shows added and net costs', () => {
  const html = renderToStaticMarkup(React.createElement(ResourceAllocationSummary, { data: scenario() }));
  assert.match(html, /Simulated capacity scenario — not live telemetry/);
  assert.match(html, /13 services/);
  assert.match(html, /production scenario only/);
  assert.match(html, /No downsizing candidates in this scenario/);
  assert.match(html, /Additional capacity cost/);
  assert.match(html, /Net added cost/);
  assert.match(html, /\$9,410/);
  assert.match(html, /USD/);
  assert.doesNotMatch(html, /Projected savings|Optimal \(prod\)|\$-9/);
});

test('net savings and balanced scenarios have unambiguous labels', () => {
  const positive = renderToStaticMarkup(React.createElement(ResourceAllocationSummary, {
    data: scenario({ estimatedMonthlySavingsUsd: 5000, additionalMonthlyCostUsd: 2000, netMonthlySavingsUsd: 3000, overProvisioned: 2 }),
  }));
  assert.match(positive, /Net savings/);
  assert.match(positive, /\$3,000/);
  assert.doesNotMatch(positive, /No downsizing candidates/);
  const balanced = renderToStaticMarkup(React.createElement(ResourceAllocationSummary, {
    data: scenario({ netMonthlySavingsUsd: 0 }),
  }));
  assert.match(balanced, /Net cost change/);
  assert.doesNotMatch(balanced, /Net added cost|Net savings/);
});

test('empty catalog does not display misleading zero-valued financial metrics', () => {
  const html = renderToStaticMarkup(React.createElement(ResourceAllocationSummary, {
    data: { ...scenario(), empty: true },
  }));
  assert.match(html, /not live telemetry/);
  assert.doesNotMatch(html, /Additional capacity cost|Net added cost|\$0/);
});

test('missing cost fields are unavailable, not fabricated zero dollars', () => {
  const data = scenario();
  delete (data.totals as Partial<typeof data.totals>).additionalMonthlyCostUsd;
  delete (data.totals as Partial<typeof data.totals>).netMonthlySavingsUsd;
  const html = renderToStaticMarkup(React.createElement(ResourceAllocationSummary, { data }));
  assert.match(html, /Unavailable/);
  assert.equal(formatAllocationUsd(NaN), 'Unavailable');
  assert.equal(formatAllocationUsd(9410), '$9,410');
});