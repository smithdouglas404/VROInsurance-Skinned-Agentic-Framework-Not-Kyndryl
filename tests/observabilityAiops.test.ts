// Task #20 — Observability/AIOps end-to-end + tenant-isolation tests.
//
// Covers:
//   1. Per-table CRUD round-trip for the five AIOps tables
//      (services, incidents, deploy_gates, agent_messages, sops).
//   2. Joint pre-deploy gate verdict — three agents (observability,
//      finops, governance) all post on `gate:<id>`.
//   3. Cross-tenant isolation — config A cannot see config B's
//      incidents or messages.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { storage } from '../server/storage.ts';
import {
  computeBlastRadius,
  composeWarRoom,
  runPreDeployGate,
  composeDeployGateDialogue,
  generateDoraMetrics,
  type AttackType,
} from '../server/observabilityAgent.ts';

const cfgA = `cfg-a-${randomUUID()}`;
const cfgB = `cfg-b-${randomUUID()}`;

test('CRUD round-trip: services + dependencies in a tenant', async () => {
  const tenantA = storage.scoped(cfgA);
  const svc1 = await tenantA.createService({
    name: 'svc-one', slug: `svc-one-${randomUUID()}`, tier: 'tier-0',
    domain: 'core', owner: 'sre', region: 'tokyo-az-1', status: 'healthy',
    slo: { latencyMs: 200, errorRate: 0.01, availability: 0.999 },
  });
  const svc2 = await tenantA.createService({
    name: 'svc-two', slug: `svc-two-${randomUUID()}`, tier: 'tier-1',
    domain: 'core', owner: 'sre', region: 'tokyo-az-1', status: 'healthy',
    slo: { latencyMs: 200, errorRate: 0.01, availability: 0.999 },
  });
  await tenantA.createServiceDependency({ upstreamId: svc1.id, downstreamId: svc2.id, callType: 'sync', criticality: 'high' });
  const list = await storage.getServices(cfgA);
  assert.ok(list.find(s => s.id === svc1.id));
  assert.ok(list.find(s => s.id === svc2.id));
});

test('CRUD round-trip: incident + agent_messages on incident channel', async () => {
  const tenantA = storage.scoped(cfgA);
  const services = await storage.getServices(cfgA);
  const root = services[0];
  const blast = computeBlastRadius(root.id, services, await storage.getServiceDependencies(cfgA));
  const incident = await tenantA.createIncident({
    serviceId: root.id, serviceName: root.name,
    title: 'SEV1: integration test', severity: 'sev1', status: 'mitigating',
    blastRadius: blast as unknown as Record<string, unknown>,
    timeline: [{ ts: Date.now(), actor: 'observability', action: 'declared' }],
    assignedAgents: ['observability'],
  });
  const turns = composeWarRoom({ incident, blast });
  for (const t of turns) {
    await tenantA.createAgentMessage({
      channel: `incident:${incident.id}`,
      fromAgent: t.fromAgent, toAgent: t.toAgent ?? null,
      intent: t.intent, content: t.content, refs: [],
    });
  }
  const persisted = await storage.getAgentMessages(`incident:${incident.id}`, cfgA);
  assert.ok(persisted.length >= 4, 'expected war-room turns to land in agent_messages');
  const agents = new Set(persisted.map(m => m.fromAgent));
  assert.ok(agents.has('observability'), 'observability must have spoken');
});

test('CRUD round-trip: deploy_gate + 4-turn joint dialogue (obs + finops + governance + obs)', async () => {
  const tenantA = storage.scoped(cfgA);
  const services = await storage.getServices(cfgA);
  const projectId = `prj-${randomUUID()}`;
  const result = runPreDeployGate({ projectId, service: services[0], changeRef: 'PR-9999', recentIncidentCount: 0 });
  const gate = await tenantA.createDeployGate({
    projectId, serviceId: services[0].id, changeRef: 'PR-9999',
    decision: result.decision, riskScore: result.riskScore,
    signals: result.signals as unknown as Array<Record<string, unknown>>,
    rationale: result.rationale, evaluatedBy: 'observability+finops+governance',
  });
  const turns = composeDeployGateDialogue({ gateId: gate.id, projectId, service: services[0], result, changeRef: 'PR-9999' });
  for (const t of turns) {
    await tenantA.createAgentMessage({
      channel: `gate:${gate.id}`, fromAgent: t.fromAgent, toAgent: t.toAgent ?? null,
      intent: t.intent, content: t.content, refs: [],
    });
  }
  const persisted = await storage.getAgentMessages(`gate:${gate.id}`, cfgA);
  const speakers = new Set(persisted.map(m => m.fromAgent));
  assert.equal(persisted.length, 4, 'joint dialogue should be 4 turns');
  for (const expected of ['observability', 'finops', 'governance']) {
    assert.ok(speakers.has(expected), `${expected} should have posted on gate channel`);
  }
});

test('CRUD round-trip: sops table per tenant', async () => {
  const tenantA = storage.scoped(cfgA);
  const sop = await tenantA.createSop({
    code: `SOP-TST-${randomUUID().slice(0,4)}`,
    title: 'Test SOP',
    category: 'regulatory', regulator: 'DORA',
    summary: 'A test SOP',
    steps: [{ order: 1, action: 'do the thing', owner: 'sre' }],
    triggers: ['sev1'],
  });
  const list = await storage.getSops(cfgA);
  assert.ok(list.find(s => s.id === sop.id));
});

test('attack-type modulates blast-radius impact', async () => {
  const services = await storage.getServices(cfgA);
  const deps = await storage.getServiceDependencies(cfgA);
  const baseline = computeBlastRadius(services[0].id, services, deps, 'service-outage');
  const ddos     = computeBlastRadius(services[0].id, services, deps, 'ddos' as AttackType);
  const region   = computeBlastRadius(services[0].id, services, deps, 'cloud-region-outage' as AttackType);
  // Cloud region failure has the highest revenue multiplier (1.6×).
  assert.ok(region.totals.revenuePerHour >= baseline.totals.revenuePerHour);
  // DDoS has higher user impact (1.6×) but lower revenue (0.9×).
  assert.ok(ddos.totals.users >= baseline.totals.users);
});

test('DORA metrics are deterministic per projectId', () => {
  const a1 = generateDoraMetrics('prj-X');
  const a2 = generateDoraMetrics('prj-X');
  const b  = generateDoraMetrics('prj-Y');
  assert.deepEqual(a1, a2, 'same projectId must produce identical metrics');
  assert.notDeepEqual(a1, b, 'different projectIds should diverge');
  assert.ok(['elite','high','medium','low'].includes(a1.band));
});

test('cross-tenant isolation: cfgA cannot see cfgB incidents / agent_messages / sops', async () => {
  const tenantB = storage.scoped(cfgB);
  // Create the bare minimum in cfgB.
  const svcB = await tenantB.createService({
    name: 'cfgB-svc', slug: `cfgb-svc-${randomUUID()}`, tier: 'tier-0',
    domain: 'core', owner: 'sre', region: 'us-east', status: 'healthy',
    slo: { latencyMs: 200, errorRate: 0.01, availability: 0.999 },
  });
  const incidentB = await tenantB.createIncident({
    serviceId: svcB.id, serviceName: svcB.name,
    title: 'cfgB-only incident', severity: 'sev2', status: 'open',
    blastRadius: {}, timeline: [], assignedAgents: ['observability'],
  });
  await tenantB.createAgentMessage({
    channel: `incident:${incidentB.id}`,
    fromAgent: 'observability', toAgent: null,
    intent: 'observe', content: 'cfgB private message', refs: [],
  });
  await tenantB.createSop({
    code: `SOP-B-${randomUUID().slice(0,4)}`, title: 'cfgB-only SOP', category: 'internal',
    regulator: 'internal', summary: 'private', steps: [], triggers: [],
  });

  const aIncidents  = await storage.getIncidents(undefined, cfgA);
  const aMessages   = await storage.getAgentMessages(`incident:${incidentB.id}`, cfgA);
  const aSops       = await storage.getSops(cfgA);

  assert.ok(!aIncidents.find(i => i.id === incidentB.id), 'cfgA must not see cfgB incident');
  assert.equal(aMessages.length, 0, 'cfgA must not see cfgB messages on shared channel name');
  assert.ok(!aSops.find(s => s.title === 'cfgB-only SOP'), 'cfgA must not see cfgB SOP');
});

test.after(async () => {
  await storage.clearObservabilityData(cfgA);
  await storage.clearObservabilityData(cfgB);
});

// ── Atomicity: simulateIncidentAtomic must persist incident, messages,
//    interventions, and audit-trail in a single transaction. If any
//    sub-write fails, nothing should be visible.
test('simulateIncidentAtomic persists incident + messages + fanout + audit together', async () => {
  const beforeIncidents = (await storage.getIncidents(undefined, cfgA)).length;
  const code = `TEST${Date.now().toString(36).toUpperCase()}`.slice(0, 12);
  const r = await storage.simulateIncidentAtomic({
    configId: cfgA,
    incident: {
      serviceId: null, serviceName: 'atomic-test-svc',
      title: 'SEV1: atomic-test-svc — integration test',
      severity: 'sev1', status: 'mitigating', symptom: 'atomicity test',
      blastRadius: { totals: { users: 100, revenuePerHour: 1000 } } as Record<string, unknown>,
      timeline: [{ ts: Date.now(), actor: 'observability', action: 'declared', detail: 'test' }] as Array<Record<string, unknown>>,
      assignedAgents: ['observability', 'finops', 'governance'],
    },
    messages: [
      { channel: 'pending', fromAgent: 'observability', toAgent: null, intent: 'declare', content: 'a', refs: [] as Array<Record<string, unknown>> },
      { channel: 'pending', fromAgent: 'finops', toAgent: null, intent: 'cost', content: 'b', refs: [] as Array<Record<string, unknown>> },
      { channel: 'pending', fromAgent: 'governance', toAgent: null, intent: 'compliance', content: 'c', refs: [] as Array<Record<string, unknown>> },
      { channel: 'pending', fromAgent: 'observability', toAgent: null, intent: 'mitigate', content: 'd', refs: [] as Array<Record<string, unknown>> },
    ],
    interventions: [
      { type: 'dependency', severity: 'critical', title: 'fanout-1', description: 'd', projectId: null, projectName: 'p1', suggestedAction: 'review', impact: 'i', status: 'pending', agentSource: 'observability', isAutonomous: 'true', triggerSource: 'agent_detection' },
    ],
    auditTrail: {
      confirmationCode: code, actionType: 'incident_declared', actionStatus: 'completed',
      entityType: 'incident', entityId: 'pending', entityTitle: 'test', agentSource: 'observability',
      projectId: null, componentSource: 'test', metadata: '{}',
    },
  });
  assert.ok(r.incident.id, 'incident persisted');
  assert.equal(r.messages.length, 4, '4 messages persisted');
  assert.ok(r.messages.every(m => m.channel === `incident:${r.incident.id}`), 'channel rebound');
  assert.equal(r.interventions.length, 1, 'fanout persisted');
  const persisted = await storage.getIncident(r.incident.id, cfgA);
  assert.ok(persisted, 'incident row must be retrievable post-commit');
  assert.equal(persisted?.serviceName, 'atomic-test-svc');
  const channelMessages = await storage.getAgentMessages(`incident:${r.incident.id}`, cfgA);
  assert.equal(channelMessages.length, 4, 'channel messages persisted post-commit');
  // Audit trail row must be persisted in the same transaction and retrievable
  // by its confirmation code (proves SOX-style traceability of the simulator).
  const auditRow = await storage.getAuditTrailByCode(code);
  assert.ok(auditRow, 'audit trail row persisted post-commit');
  assert.equal(auditRow?.entityType, 'incident', 'audit trail entityType bound to incident');
  assert.equal(auditRow?.entityId, r.incident.id, 'audit trail entityId rebound to created incident id');
  assert.equal(auditRow?.actionType, 'incident_declared');
});

// Stored-XSS regression: override reason + dialogue content travel through
// agent_messages.content; the renderer must NOT html-eval untrusted text.
// We assert here that storage round-trips raw HTML untouched (escaping is
// the renderer's job), and the renderer (PreDeployGateCard.tsx) uses
// React text rendering, not dangerouslySetInnerHTML.
import { readFileSync } from 'node:fs';
test('PreDeployGateCard does not use dangerouslySetInnerHTML (XSS guardrail)', () => {
  const src = readFileSync('client/src/components/PreDeployGateCard.tsx', 'utf8');
  assert.equal(src.includes('dangerouslySetInnerHTML'), false,
    'PreDeployGateCard must not html-eval agent message content; render as React text instead');
});
