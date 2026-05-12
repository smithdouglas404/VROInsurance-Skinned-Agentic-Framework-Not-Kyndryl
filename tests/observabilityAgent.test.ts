// Task #20 — Unit tests for the observability simulator.
//
// Confirms the deterministic core of the AIOps demo:
//   - Telemetry generation is stable for a given service slug.
//   - Blast-radius BFS reaches the right downstream services with the right
//     hop counts, ordered by impact score.
//   - Pre-deployment gate produces consistent decisions for the same input
//     and weights tier-0 services more aggressively than tier-3.
//   - War-room composer emits the expected agent sequence with the right
//     observe → propose → ack → resolve intents.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateTelemetry,
  computeBlastRadius,
  runPreDeployGate,
  composeWarRoom,
} from '../server/observabilityAgent.ts';
import type { Service, ServiceDependency, Incident } from '../shared/schema.ts';

function svc(id: string, opts: Partial<Service> = {}): Service {
  return {
    id,
    configId: 'test',
    name: opts.name || id,
    slug: opts.slug || id,
    tier: (opts.tier as any) || 'tier-1',
    domain: opts.domain || 'core',
    owner: opts.owner || 'team',
    region: opts.region || 'tokyo',
    status: (opts.status as any) || 'healthy',
    description: opts.description ?? null,
    slo: opts.slo ?? { latencyMs: 200, errorRate: 0.01, availability: 0.999 },
    metadata: (opts.metadata as any) ?? null,
    createdAt: new Date(),
  } as Service;
}
function dep(up: string, down: string, crit: 'critical'|'high'|'medium'|'low' = 'high'): ServiceDependency {
  return {
    id: `${up}->${down}`,
    configId: 'test',
    upstreamId: up,
    downstreamId: down,
    callType: 'sync',
    criticality: crit,
    metadata: null as any,
    createdAt: new Date(),
  } as ServiceDependency;
}

test('generateTelemetry is deterministic per service slug', () => {
  const s = svc('iam', { slug: 'identity-iam', tier: 'tier-1' });
  const a = generateTelemetry(s, 6);
  const b = generateTelemetry(s, 6);
  assert.equal(a.baseline.latencyMs, b.baseline.latencyMs);
  assert.equal(a.baseline.errorRate, b.baseline.errorRate);
  assert.equal(a.baseline.rps, b.baseline.rps);
  assert.equal(a.points.length, b.points.length);
});

test('generateTelemetry inflates latency and error for degraded/down', () => {
  const healthy = svc('h', { slug: 'svc-h', status: 'healthy' });
  const down = svc('d', { slug: 'svc-h', status: 'down' }); // same slug → same baseline, status mul differs
  const ah = generateTelemetry(healthy, 1);
  const ad = generateTelemetry(down, 1);
  // last point of "down" should have much higher latency than healthy's last point.
  const lastH = ah.points[ah.points.length - 1];
  const lastD = ad.points[ad.points.length - 1];
  assert.ok(lastD.latencyMs > lastH.latencyMs * 2, `down latency ${lastD.latencyMs} should be >2x healthy ${lastH.latencyMs}`);
  assert.ok(lastD.errorRate > lastH.errorRate * 5, `down error ${lastD.errorRate} should be >5x healthy ${lastH.errorRate}`);
});

test('computeBlastRadius walks downstream BFS with hop counts', () => {
  // iam -> portal (critical), portal -> bff (high), iam -> mobile (critical), unrelated standalone.
  const services = [
    svc('iam', { tier: 'tier-1' }),
    svc('portal', { tier: 'tier-0' }),
    svc('bff', { tier: 'tier-0' }),
    svc('mobile', { tier: 'tier-0' }),
    svc('lonely', { tier: 'tier-3' }),
  ];
  const deps = [
    dep('iam', 'portal', 'critical'),
    dep('portal', 'bff', 'high'),
    dep('iam', 'mobile', 'critical'),
  ];
  const blast = computeBlastRadius('iam', services, deps);
  assert.equal(blast.totals.services, 3, 'should reach portal, bff, mobile');
  const ids = blast.affected.map(a => a.id).sort();
  assert.deepEqual(ids, ['bff', 'mobile', 'portal']);
  const portal = blast.affected.find(a => a.id === 'portal')!;
  const bff = blast.affected.find(a => a.id === 'bff')!;
  const lonely = blast.affected.find(a => a.id === 'lonely');
  assert.equal(portal.hops, 1);
  assert.equal(bff.hops, 2);
  assert.equal(lonely, undefined);
  assert.ok(portal.impactScore >= bff.impactScore, 'direct dep should outrank 2nd-hop');
  assert.ok(blast.totals.users > 0);
});

test('runPreDeployGate is deterministic for same input window and weights tier-0 higher', () => {
  const tier0 = svc('p', { tier: 'tier-0' });
  const tier3 = svc('q', { tier: 'tier-3' });
  const a = runPreDeployGate({ projectId: 'proj-1', service: tier0, changeRef: 'X', recentIncidentCount: 1 });
  const b = runPreDeployGate({ projectId: 'proj-1', service: tier0, changeRef: 'X', recentIncidentCount: 1 });
  assert.equal(a.decision, b.decision);
  assert.equal(a.riskScore, b.riskScore);
  assert.ok(['proceed', 'hold', 'block'].includes(a.decision));
  assert.equal(a.signals.length, 5);
  // Same input shape but tier-3 should not exceed tier-0 risk score.
  const t0 = runPreDeployGate({ projectId: 'proj-2', service: tier0, changeRef: 'Y', recentIncidentCount: 2 });
  const t3 = runPreDeployGate({ projectId: 'proj-2', service: tier3, changeRef: 'Y', recentIncidentCount: 2 });
  assert.ok(t0.riskScore >= t3.riskScore, `tier-0 risk (${t0.riskScore}) should be >= tier-3 risk (${t3.riskScore})`);
});

test('composeWarRoom emits a 6-turn observability/finops/governance dialogue', () => {
  const services = [svc('iam', { tier: 'tier-1' }), svc('portal', { tier: 'tier-0' })];
  const blast = computeBlastRadius('iam', services, [dep('iam', 'portal', 'critical')]);
  const incident = {
    id: 'i1', serviceName: 'IAM', title: 'IAM down', severity: 'sev1', status: 'mitigating',
    symptom: 'OIDC errors', startedAt: new Date(),
  } as Incident;
  const turns = composeWarRoom({ incident, blast });
  assert.equal(turns.length, 6);
  assert.deepEqual(turns.map(t => t.fromAgent), ['observability', 'observability', 'finops', 'observability', 'governance', 'observability']);
  assert.equal(turns[0].intent, 'observe');
  assert.equal(turns[turns.length - 1].intent, 'resolve');
  // Tier-0 sev1 should mention DORA in the governance turn.
  assert.match(turns[4].content, /DORA/);
});
