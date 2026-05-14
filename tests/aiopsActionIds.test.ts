// Task #34 — Lock the mapping from `(agent, projectId|serviceId|vsId|configId)`
// to AIOps handoff action-ids emitted by `server/aiopsSimulator.ts handoff()`.
//
// `useActionHighlight` finds destination rows via `data-action-ids="<list>"`,
// and that list is built from `actionIdsForRow()`. If either side drifts the
// deep-link lands on the top-of-page banner instead of the actual row.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  actionIdsForRow,
  actionIdsAttr,
  normalizeAgentKey,
} from '../client/src/lib/aiopsActionIds';

test('normalizeAgentKey accepts plain keys, label suffixes, and case variants', () => {
  assert.equal(normalizeAgentKey('FinOps'), 'finops');
  assert.equal(normalizeAgentKey('OKR Agent'), 'okr');
  assert.equal(normalizeAgentKey('Strategic Planning'), 'planning');
  assert.equal(normalizeAgentKey('Governance'), 'gov');
  assert.equal(normalizeAgentKey('Risk Agent'), 'risk');
  assert.equal(normalizeAgentKey('unknown'), null);
  assert.equal(normalizeAgentKey(null), null);
});

test('actionIdsForRow emits planning handoff ids for project + service contexts', () => {
  const ids = actionIdsForRow({ agent: 'Planning', projectId: 'p1', serviceId: 's1' });
  // Both project- and service-keyed planning handoffs are valid landing
  // targets on the planning dashboard.
  assert.ok(ids.includes('planning-scope-cut-p1'));
  assert.ok(ids.includes('planning-rebalance-p1'));
  assert.ok(ids.includes('planning-rightsize-s1'));
  assert.ok(ids.includes('planning-capacity-s1'));
});

test('actionIdsForRow emits okr-realign for OKR + projectId', () => {
  const ids = actionIdsForRow({ agent: 'OKR', projectId: 'proj-42' });
  assert.deepEqual(ids, ['okr-realign-proj-42']);
});

test('actionIdsForRow emits gov ids for governance + project + configId', () => {
  const ids = actionIdsForRow({ agent: 'Governance', projectId: 'p9', configId: 'cfg-x' });
  assert.ok(ids.includes('gov-release-gate-p9'));
  assert.ok(ids.includes('gov-dq-audit-cfg-x'));
  assert.ok(ids.includes('gov-postmortem-cfg-x'));
});

test('actionIdsForRow returns [] for unknown agent or no context', () => {
  assert.deepEqual(actionIdsForRow({ agent: 'Mystery', projectId: 'p1' }), []);
  assert.deepEqual(actionIdsForRow({ agent: 'OKR' }), []);
});

test('actionIdsAttr joins ids with spaces, undefined when empty', () => {
  assert.equal(actionIdsAttr({ agent: 'OKR' }), undefined);
  assert.equal(
    actionIdsAttr({ agent: 'Risk', projectId: 'pX', serviceId: 'sY' }),
    'risk-slo-breach-sY risk-incident-watch-sY risk-residual-pX',
  );
});

test('actionIdsForRow covers finops/planning service-keyed handoff families', () => {
  // Service-keyed AIOps handoffs (`finops-reserve-shortfall-<svc>`,
  // `planning-rightsize-<svc>`) target the row whose serviceId matches.
  assert.deepEqual(
    actionIdsForRow({ agent: 'FinOps', serviceId: 'svc-payments' }),
    ['finops-reserve-shortfall-svc-payments', 'finops-capacity-add-svc-payments'],
  );
  assert.deepEqual(
    actionIdsForRow({ agent: 'Planning', serviceId: 'svc-checkout' }),
    ['planning-rightsize-svc-checkout', 'planning-capacity-svc-checkout'],
  );
});

test('actionIdsForRow covers TMO/OCM/FinOps config-keyed handoff families', () => {
  // Config-keyed handoffs (`gov-dq-audit-<configId>`,
  // `tmo-staffing-plan-<configId>`, `ocm-skill-plan-<configId>`,
  // `finops-tool-spend-<configId>`) are tenant-scoped, not project-scoped,
  // so they only match when a configId is supplied.
  const tmoIds = actionIdsForRow({ agent: 'TMO', configId: 'cfg-1' });
  assert.ok(tmoIds.includes('tmo-staffing-plan-cfg-1'));
  assert.ok(tmoIds.includes('tmo-dq-remediation-cfg-1'));
  assert.ok(tmoIds.includes('tmo-tool-rationalize-cfg-1'));

  const ocmIds = actionIdsForRow({ agent: 'OCM', configId: 'cfg-1' });
  assert.ok(ocmIds.includes('ocm-skill-plan-cfg-1'));
  assert.ok(ocmIds.includes('ocm-culture-program-cfg-1'));

  const finopsIds = actionIdsForRow({ agent: 'FinOps', configId: 'cfg-1' });
  assert.ok(finopsIds.includes('finops-tool-spend-cfg-1'));
});

test('actionIdsForRow covers VRO value-stream handoff family', () => {
  assert.deepEqual(
    actionIdsForRow({ agent: 'VRO', valueStreamId: 'vs-claims' }),
    ['vro-stream-vs-claims'],
  );
});
