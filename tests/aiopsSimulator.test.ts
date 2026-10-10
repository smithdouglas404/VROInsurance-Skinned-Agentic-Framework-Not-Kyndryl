// Task #27 — AIOps simulator regression: determinism + cross-tenant isolation.
//
// Verifies that:
//   1. The simulator is deterministic per (configId) — running it twice for
//      the same tenant returns byte-identical JSON.
//   2. Identical operational inputs use identical assumptions; record IDs and
//      source links stay isolated to each tenant, without artificial RNG variation.
//   3. Each section of the payload validates against its Zod schema.

import { test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';

import { db } from '../server/db.ts';
import {
  whiteLabelConfigs,
  projects,
  services as servicesTable,
  incidents as incidentsTable,
  aiopsResourceAllocationSchema,
  aiopsAutomationSchema,
  aiopsValueManagementSchema,
  aiopsGovernanceSchema,
  aiopsCrossPageSummarySchema,
  type Service,
  type Project,
} from '../shared/schema.ts';
import { invalidateConfigCache, storage } from '../server/storage.ts';
import { aiopsSimulator } from '../server/aiopsSimulator.ts';

const dbAvailable = Boolean(process.env.DATABASE_URL);
const tag = randomUUID().slice(0, 8);
const cfgIdA = `aiops-sim-a-${tag}`;
const cfgIdB = `aiops-sim-b-${tag}`;
const projectAId = `aiops-sim-proj-a-${tag}`;
const projectBId = `aiops-sim-proj-b-${tag}`;
const serviceAId = `aiops-sim-svc-a-${tag}`;
const serviceBId = `aiops-sim-svc-b-${tag}`;
const incidentAId = `aiops-sim-inc-a-${tag}`;
const incidentBId = `aiops-sim-inc-b-${tag}`;

before(async () => {
  if (!dbAvailable) return;
  await db.insert(whiteLabelConfigs).values([
    { id: cfgIdA, companyName: `AIOps Sim A ${tag}`, status: 'draft' },
    { id: cfgIdB, companyName: `AIOps Sim B ${tag}`, status: 'draft' },
  ]);
  await db.insert(projects).values([
    { id: projectAId, name: `Sim Proj A ${tag}`, configId: cfgIdA, status: 'critical' },
    { id: projectBId, name: `Sim Proj B ${tag}`, configId: cfgIdB, status: 'critical' },
  ]);
  // Both tenants get IDENTICAL service shapes — the only differentiator is configId.
  await db.insert(servicesTable).values([
    { id: serviceAId, configId: cfgIdA, name: `svc-${tag}`, slug: `svc-a-${tag}`, tier: 'tier-1', projectId: projectAId, status: 'degraded', slo: { availability: 0.999, latencyMs: 300, errorRate: 0.01 } },
    { id: serviceBId, configId: cfgIdB, name: `svc-${tag}`, slug: `svc-b-${tag}`, tier: 'tier-1', projectId: projectBId, status: 'degraded', slo: { availability: 0.999, latencyMs: 300, errorRate: 0.01 } },
  ]);
  await db.insert(incidentsTable).values([
    { id: incidentAId, configId: cfgIdA, serviceId: serviceAId, severity: 'sev1', status: 'open', title: `inc A ${tag}` },
    { id: incidentBId, configId: cfgIdB, serviceId: serviceBId, severity: 'sev1', status: 'open', title: `inc B ${tag}` },
  ]);
  invalidateConfigCache();
});

after(async () => {
  if (!dbAvailable) return;
  await db.delete(incidentsTable).where(inArray(incidentsTable.id, [incidentAId, incidentBId]));
  await db.delete(servicesTable).where(inArray(servicesTable.id, [serviceAId, serviceBId]));
  await db.delete(projects).where(inArray(projects.id, [projectAId, projectBId]));
  await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, [cfgIdA, cfgIdB]));
  invalidateConfigCache();
});

test('aiopsSimulator: resource-allocation is deterministic per tenant', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const r1 = await aiopsSimulator.getResourceAllocation(cfgIdA);
  const r2 = await aiopsSimulator.getResourceAllocation(cfgIdA);
  assert.deepEqual(r1, r2, 'two calls for the same tenant must return byte-identical payloads');
  // and validates against the shared schema.
  aiopsResourceAllocationSchema.parse(r1);
  assert.equal(r1.provenance.kind, 'simulated');
  assert.equal(r1.provenance.scope, 'production');
  assert.equal(r1.provenance.currency, 'USD');
  assert.equal(
    r1.totals.netMonthlySavingsUsd,
    r1.totals.estimatedMonthlySavingsUsd - r1.totals.additionalMonthlyCostUsd,
  );
});

test('aiopsSimulator: production callouts fully reconcile gross savings, added cost, and net', async () => {
  // A large tier-0/down fleet deterministically produces only scale-up or hold
  // scenarios. It also ensures there are more than twelve recommendations,
  // guarding against the former presentation cap silently excluding costs.
  const services = Array.from({ length: 80 }, (_, index) => ({
    id: `cost-only-service-${index}`,
    configId: 'cost-only-tenant',
    name: `Cost-only service ${index}`,
    slug: `cost-only-service-${index}`,
    tier: 'tier-0',
    status: 'down',
    projectId: `project-${index}`,
    slo: {},
  })) as Service[];
  const projectRows = services.map((service, index) => ({
    id: service.projectId!,
    configId: 'cost-only-tenant',
    name: `Cost-only project ${index}`,
  }) as unknown as Project);
  const getProjects = mock.method(storage, 'getProjects', async () => projectRows);
  const getServices = mock.method(storage, 'getServices', async () => services);
  const getIncidents = mock.method(storage, 'getIncidents', async () => []);
  try {
    const result = await aiopsSimulator.getResourceAllocation('cost-only-tenant');
    aiopsResourceAllocationSchema.parse(result);

    assert.ok(result.callouts.length > 12, 'all recommendations must be returned, not capped at twelve');
    assert.ok(result.callouts.every(callout => callout.recommendation === 'scale-up'));
    const gross = result.callouts.reduce((sum, callout) =>
      sum + Math.max(0, callout.estimatedMonthlySavingsUsd), 0);
    const addedCost = result.callouts.reduce((sum, callout) =>
      sum + Math.max(0, -callout.estimatedMonthlySavingsUsd), 0);
    assert.equal(result.totals.estimatedMonthlySavingsUsd, gross);
    assert.equal(result.totals.additionalMonthlyCostUsd, addedCost);
    assert.equal(result.totals.netMonthlySavingsUsd, gross - addedCost);
    assert.equal(gross, 0, 'scale-up-only scenarios have no downsizing savings');
    assert.ok(addedCost > 0, 'scale-up-only scenarios still disclose additional cost');

    const modeledText = [
      ...result.callouts.map(callout => callout.rationale),
      result.teamEfficiency.summary,
    ].join(' ');
    assert.match(modeledText, /modeled/i);
    assert.doesNotMatch(modeledText, /\bsustained\b|14-day|measured utilization/i);
    assert.match(result.provenance.description, /not live or historical telemetry/i);
    assert.match(result.provenance.description, /tier-0 \$4,200/i);
    assert.match(result.provenance.description, /not real billing rates/i);
  } finally {
    getProjects.mock.restore();
    getServices.mock.restore();
    getIncidents.mock.restore();
  }
});

test('aiopsSimulator: stubbed inputs remain deterministic and tenant-scoped', async () => {
  const services = [{
    id: 'shared-service',
    configId: 'stubbed',
    name: 'Shared service',
    slug: 'shared-service',
    tier: 'tier-1',
    status: 'degraded',
    projectId: 'shared-project',
    slo: {},
  }] as Service[];
  const getServices = mock.method(storage, 'getServices', async () => services);
  const getIncidents = mock.method(storage, 'getIncidents', async () => []);
  try {
    const first = await aiopsSimulator.getResourceAllocation('stub-tenant-a');
    const repeat = await aiopsSimulator.getResourceAllocation('stub-tenant-a');
    const otherTenant = await aiopsSimulator.getResourceAllocation('stub-tenant-b');
    assert.deepEqual(first, repeat);
    // Foreign ownership is rejected, not made to look different with a tenant RNG.
    assert.deepEqual(first.utilization, []);
    assert.deepEqual(otherTenant.utilization, []);
  } finally {
    getServices.mock.restore();
    getIncidents.mock.restore();
  }
});

test('aiopsSimulator: empty simulated response discloses provenance and zero costs', async () => {
  const getServices = mock.method(storage, 'getServices', async () => []);
  const getIncidents = mock.method(storage, 'getIncidents', async () => []);
  try {
    const result = await aiopsSimulator.getResourceAllocation('stub-empty-tenant');
    aiopsResourceAllocationSchema.parse(result);
    assert.equal(result.empty, true);
    assert.equal(result.provenance.kind, 'simulated');
    assert.equal(result.provenance.scope, 'production');
    assert.equal(result.provenance.currency, 'USD');
    assert.match(result.provenance.description, /explicitly empty/i);
    assert.deepEqual(result.totals, {
      underProvisioned: 0,
      overProvisioned: 0,
      optimal: 0,
      estimatedMonthlySavingsUsd: 0,
      additionalMonthlyCostUsd: 0,
      netMonthlySavingsUsd: 0,
    });
  } finally {
    getServices.mock.restore();
    getIncidents.mock.restore();
  }
});

test('aiopsSimulator: automation is deterministic per tenant', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const r1 = await aiopsSimulator.getAutomation(cfgIdA);
  const r2 = await aiopsSimulator.getAutomation(cfgIdA);
  // `lastRunAt` is computed off Date.now() — strip before comparing.
  const stripDates = (x: typeof r1) => ({ ...x, tasks: x.tasks.map(t => ({ ...t, lastRunAt: 'X' })) });
  assert.deepEqual(stripDates(r1), stripDates(r2));
  aiopsAutomationSchema.parse(r1);
});

test('aiopsSimulator: value-management and governance validate against schemas', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const vm = await aiopsSimulator.getValueManagement(cfgIdA);
  aiopsValueManagementSchema.parse(vm);
  const gov = await aiopsSimulator.getGovernance(cfgIdA);
  aiopsGovernanceSchema.parse(gov);
  assert.equal(gov.tiles.length, 4, 'must always emit all 4 governance tiles');
  const keys = gov.tiles.map(t => t.key).sort();
  assert.deepEqual(keys, ['cultural-shift', 'data-quality', 'skill-gap', 'tool-sprawl']);
});

test('aiopsSimulator: cross-page summary validates and contains shared payload', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const summary = await aiopsSimulator.getCrossPageSummary(cfgIdA);
  aiopsCrossPageSummarySchema.parse(summary);
  // Cross-check vs full resource allocation: same callouts must appear.
  const ra = await aiopsSimulator.getResourceAllocation(cfgIdA);
  assert.deepEqual(summary.infrastructureOptimization.callouts, ra.callouts);
});

test('aiopsSimulator: identical inputs use the same assumptions but isolated record IDs', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const a = await aiopsSimulator.getResourceAllocation(cfgIdA);
  const b = await aiopsSimulator.getResourceAllocation(cfgIdB);
  // A tenant ID must not arbitrarily alter a utilization assumption.
  const cellsA = a.utilization.map(c => `${c.environment}:${c.cpuPct}/${c.memoryPct}`).join(',');
  const cellsB = b.utilization.map(c => `${c.environment}:${c.cpuPct}/${c.memoryPct}`).join(',');
  assert.equal(cellsA, cellsB);
  assert.ok(a.utilization.every(c => c.serviceId === serviceAId));
  assert.ok(b.utilization.every(c => c.serviceId === serviceBId));
});

test('aiopsSimulator: empty tenant returns empty:true and a non-throwing payload', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const ghostId = `aiops-ghost-${tag}`;
  await db.insert(whiteLabelConfigs).values({ id: ghostId, companyName: 'Ghost', status: 'draft' });
  invalidateConfigCache();
  try {
    const ra = await aiopsSimulator.getResourceAllocation(ghostId);
    assert.equal(ra.empty, true);
    assert.equal(ra.utilization.length, 0);
    assert.equal(ra.provenance.kind, 'simulated');
    assert.match(ra.provenance.description, /explicitly empty/i);
    assert.deepEqual(ra.totals, {
      underProvisioned: 0,
      overProvisioned: 0,
      optimal: 0,
      estimatedMonthlySavingsUsd: 0,
      additionalMonthlyCostUsd: 0,
      netMonthlySavingsUsd: 0,
    });
    aiopsResourceAllocationSchema.parse(ra);
  } finally {
    await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, [ghostId]));
    invalidateConfigCache();
  }
});
