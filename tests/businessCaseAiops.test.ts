// Task #26 — unit tests for the AIOps Intelligence computation on business
// cases. Pure functions: no DB, no fixtures from the wider app. Each test
// constructs a focused input and asserts the verdict / feasibility / drivers.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeBusinessCaseAiops } from '../server/businessCaseAiops.ts';
import type { Project, Service, Incident, DeployGate } from '../shared/schema.ts';

function p(name: string, overrides: Partial<Project> = {}): Project {
  return {
    id: `prj-${name}`,
    name,
    description: null,
    status: 'active',
    businessUnitId: null,
    startDate: null,
    endDate: null,
    createdAt: new Date(),
    priority: 'medium',
    expectedRoi: null,
    roiValue: null,
    artName: null,
    portfolioTheme: null,
    safeStage: 'funnel',
    currentPi: null,
    totalPis: null,
    velocity: null,
    predictability: '70%',
    flowEfficiency: '70%',
    epicId: null,
    epicName: null,
    epicProgress: null,
    budgetSpent: null,
    budgetTotal: null,
    budgetUnit: '$m',
    divisionId: null,
    portfolioId: null,
    valueStreamId: null,
    artId: null,
    teamId: null,
    okrObjective: null,
    okrKeyResult: null,
    okrProgress: null,
    aiRecommendation: null,
    timelineElapsed: null,
    timelineTotal: null,
    aiSignals: null,
    proactiveActions: null,
    trendData: null,
    piTrend: null,
    deliverablesDone: null,
    deliverablesTotal: null,
    nextMilestone: null,
    valueStatus: null,
    strategicAlignment: null,
    aiInsight: null,
    prediction: null,
    keyOutcomes: null,
    collaborators: null,
    riskMitigation: null,
    scopeDelivered: null,
    scopeTotal: null,
    scopeUnit: null,
    configId: 'test',
    ...overrides,
  } as Project;
}

function svc(name: string, projectId: string | null, overrides: Partial<Service> = {}): Service {
  return {
    id: `svc-${name}`,
    configId: 'test',
    name,
    slug: name,
    tier: 'tier-1',
    domain: null,
    owner: null,
    region: null,
    projectId: projectId,
    status: 'healthy',
    slo: { availability: 0.999, latencyMs: 300, errorRate: 0.005 } as any,
    description: null,
    createdAt: new Date(),
    ...overrides,
  } as Service;
}

function inc(serviceId: string | null, severity: string, daysAgo = 10): Incident {
  return {
    id: `inc-${Math.random().toString(36).slice(2, 8)}`,
    configId: 'test',
    serviceId,
    serviceName: null,
    title: 'test incident',
    severity,
    status: 'resolved',
    symptom: null,
    rootCause: null,
    blastRadius: null,
    timeline: null,
    assignedAgents: null,
    startedAt: new Date(Date.now() - daysAgo * 86_400_000),
    resolvedAt: null,
    createdAt: new Date(),
  } as unknown as Incident;
}

function gate(projectId: string, decision: 'proceed' | 'hold' | 'block', serviceId: string | null = null): DeployGate {
  return {
    id: `gate-${Math.random().toString(36).slice(2, 8)}`,
    configId: 'test',
    projectId,
    serviceId,
    changeRef: null,
    decision,
    riskScore: 50,
    signals: null,
    rationale: null,
    evaluatedBy: 'observability',
    createdAt: new Date(),
  } as unknown as DeployGate;
}

test('returns source=none with empty everything when no projects match', () => {
  const out = computeBusinessCaseAiops({
    businessCaseId: 'bc-1',
    linkedProjectNames: ['Nonexistent Project'],
    projects: [p('Other Project')],
    services: [],
    incidents: [],
    deployGates: [],
  });
  assert.equal(out.source, 'none');
  assert.equal(out.hasLinkedServices, false);
  assert.equal(out.selection.verdict, 'proceed');
  assert.equal(out.selection.operationalRiskScore, 0);
  assert.equal(out.resource.affectedServices.length, 0);
  assert.match(out.selection.drivers[0], /No linked projects/i);
});

test('falls back to portfolio-modeled when projects match but no services', () => {
  const project = p('Critical Project', { status: 'critical', predictability: '20%', flowEfficiency: '30%' });
  const out = computeBusinessCaseAiops({
    businessCaseId: 'bc-1',
    linkedProjectNames: ['Critical Project'],
    projects: [project],
    services: [],
    incidents: [],
    deployGates: [],
  });
  assert.equal(out.source, 'portfolio-modeled');
  assert.equal(out.hasLinkedServices, false);
  assert.ok(out.selection.operationalRiskScore > 0, 'should have a non-zero score for critical project');
  assert.equal(out.resource.affectedServices.length, 0);
  assert.match(out.selection.drivers.join(' '), /critical/i);
});

test('telemetry path: verdict is proceed when no incidents and no gate failures', () => {
  const proj = p('Healthy App');
  const s = svc('healthy-svc', proj.id);
  const out = computeBusinessCaseAiops({
    businessCaseId: 'bc-1',
    linkedProjectNames: ['Healthy App'],
    projects: [proj],
    services: [s],
    incidents: [],
    deployGates: [gate(proj.id, 'proceed', s.id)],
  });
  assert.equal(out.source, 'telemetry');
  assert.equal(out.hasLinkedServices, true);
  assert.equal(out.selection.verdict, 'proceed');
  assert.ok(out.selection.operationalRiskScore < 30);
  assert.equal(out.resource.affectedServices.length, 1);
  assert.equal(out.resource.affectedServices[0].name, 'healthy-svc');
});

test('telemetry path: verdict is redesign when sev1s pile up', () => {
  const proj = p('Risky App');
  const s = svc('risky-svc', proj.id, { status: 'down' });
  const incidents = [inc(s.id, 'sev1', 5), inc(s.id, 'sev1', 20), inc(s.id, 'sev2', 30)];
  const gates = [gate(proj.id, 'block', s.id), gate(proj.id, 'block', s.id), gate(proj.id, 'proceed', s.id)];
  const out = computeBusinessCaseAiops({
    businessCaseId: 'bc-1',
    linkedProjectNames: ['Risky App'],
    projects: [proj],
    services: [s],
    incidents,
    deployGates: gates,
  });
  assert.equal(out.source, 'telemetry');
  assert.equal(out.selection.verdict, 'redesign');
  assert.equal(out.selection.sev1Count, 2);
  assert.equal(out.selection.sev2Count, 1);
  assert.ok(out.selection.blockedDeployRate > 0.5);
  assert.equal(out.resource.feasibility, 'infeasible');
});

test('incidents older than 90 days are excluded from the score', () => {
  const proj = p('Recent App');
  const s = svc('recent-svc', proj.id);
  const out = computeBusinessCaseAiops({
    businessCaseId: 'bc-1',
    linkedProjectNames: ['Recent App'],
    projects: [proj],
    services: [s],
    incidents: [inc(s.id, 'sev1', 200), inc(s.id, 'sev1', 365)],
    deployGates: [],
  });
  assert.equal(out.selection.sev1Count, 0);
  assert.equal(out.selection.verdict, 'proceed');
});

test('linked project name match is case-insensitive and trimmed', () => {
  const proj = p('My Project');
  const out = computeBusinessCaseAiops({
    businessCaseId: 'bc-1',
    linkedProjectNames: ['  MY PROJECT  '],
    projects: [proj],
    services: [svc('s1', proj.id)],
    incidents: [],
    deployGates: [],
  });
  assert.equal(out.source, 'telemetry');
  assert.equal(out.hasLinkedServices, true);
});

test('verdict thresholds boundary: 30 is re-evaluate, 65 is redesign', () => {
  // Score of exactly 30 → re-evaluate (>=30)
  const proj30 = p('P30');
  const s30 = svc('s30', proj30.id);
  const out30 = computeBusinessCaseAiops({
    businessCaseId: 'bc-30',
    linkedProjectNames: ['P30'],
    projects: [proj30],
    services: [s30],
    incidents: [inc(s30.id, 'sev1', 5)], // 30 points
    deployGates: [],
  });
  assert.equal(out30.selection.operationalRiskScore, 30);
  assert.equal(out30.selection.verdict, 're-evaluate');

  // Two sev1 + one sev2 → 75 → redesign
  const proj65 = p('P65');
  const s65 = svc('s65', proj65.id);
  const out65 = computeBusinessCaseAiops({
    businessCaseId: 'bc-65',
    linkedProjectNames: ['P65'],
    projects: [proj65],
    services: [s65],
    incidents: [inc(s65.id, 'sev1', 5), inc(s65.id, 'sev1', 6), inc(s65.id, 'sev2', 7)],
    deployGates: [],
  });
  assert.equal(out65.selection.verdict, 'redesign');
});

test('affected services list is sorted by ascending headroom and capped at 8', () => {
  const proj = p('Many Services');
  const services: Service[] = [];
  for (let i = 0; i < 12; i++) {
    services.push(svc(`s${i}`, proj.id, {
      status: i < 3 ? 'down' : i < 6 ? 'degraded' : 'healthy',
      slo: { availability: 0.99 + i * 0.001, latencyMs: 200, errorRate: 0.005 } as any,
    }));
  }
  const out = computeBusinessCaseAiops({
    businessCaseId: 'bc-many',
    linkedProjectNames: ['Many Services'],
    projects: [proj],
    services,
    incidents: [],
    deployGates: [],
  });
  assert.equal(out.resource.affectedServices.length, 8);
  // Sorted ascending by headroom
  for (let i = 1; i < out.resource.affectedServices.length; i++) {
    assert.ok(
      out.resource.affectedServices[i].headroom >= out.resource.affectedServices[i - 1].headroom,
      `services should be sorted ascending by headroom`,
    );
  }
});
