import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { storage } from '../server/storage.ts';
import { computeBlastRadius, composeWarRoom } from '../server/observabilityAgent.ts';

const dbAvailable = Boolean(process.env.DATABASE_URL);

test('simulateIncidentAtomic mirrors war-room turns to service:<id> channel for blast-radius panel', async (t) => {
  if (!dbAvailable) { t.skip('DATABASE_URL not set'); return; }
  const cfgId = `blast-dlg-${randomUUID()}`;
  const tenant = storage.scoped(cfgId);
  const svc = await tenant.createService({
    name: 'blast-dlg-svc', slug: `blast-dlg-${randomUUID()}`, tier: 'tier-0',
    domain: 'core', owner: 'sre', region: 'tokyo-az-1', status: 'healthy',
    slo: { latencyMs: 200, errorRate: 0.01, availability: 0.999 },
  });
  const blast = computeBlastRadius(svc.id, [svc], []);
  const turns = composeWarRoom({
    incident: { id: 'pending', serviceId: svc.id, serviceName: svc.name, severity: 'sev1', title: 'test' } as never,
    blast,
  });
  const messagePayloads = turns.map(t2 => ({
    channel: 'pending',
    fromAgent: t2.fromAgent, toAgent: t2.toAgent ?? null,
    intent: t2.intent, stance: t2.stance ?? null, confidence: t2.confidence ?? null,
    content: t2.content, refs: t2.refs || [],
  }));
  const result = await storage.simulateIncidentAtomic({
    configId: cfgId,
    incident: {
      serviceId: svc.id, serviceName: svc.name,
      title: 'SEV1: blast dialogue test', severity: 'sev1', status: 'mitigating',
      blastRadius: blast as unknown as Record<string, unknown>,
      timeline: [{ ts: Date.now(), actor: 'observability', action: 'declared' }],
      assignedAgents: ['observability'],
    },
    messages: messagePayloads,
    interventions: [],
    auditTrail: {
      confirmationCode: `TBD${randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase()}`,
      actionType: 'incident_declared', actionStatus: 'completed',
      entityType: 'incident', entityId: 'pending',
      entityTitle: 'SEV1: blast dialogue test', agentSource: 'observability',
      componentSource: 'test', metadata: '{}',
    },
  });
  assert.ok(result.incident.id);
  // Incident channel populated as before
  const incidentMsgs = await storage.getAgentMessages(`incident:${result.incident.id}`, cfgId);
  assert.ok(incidentMsgs.length >= 4, 'incident channel must carry war-room turns');
  // Service channel populated so blast-radius panel renders the same dialogue
  const serviceMsgs = await storage.getAgentMessages(`service:${svc.id}`, cfgId);
  assert.equal(serviceMsgs.length, incidentMsgs.length, 'service channel must mirror war-room turns 1:1');
  const fromAgents = new Set(serviceMsgs.map(m => m.fromAgent));
  assert.ok(fromAgents.has('observability'), 'observability agent narration must reach the blast-radius panel');
});
