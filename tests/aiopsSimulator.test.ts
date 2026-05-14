// Task #27 — AIOps simulator regression: determinism + cross-tenant isolation.
//
// Verifies that:
//   1. The simulator is deterministic per (configId) — running it twice for
//      the same tenant returns byte-identical JSON.
//   2. Two tenants with identical service+incident inputs still get DIFFERENT
//      outputs (the seed is keyed off configId, never global state).
//   3. Each section of the payload validates against its Zod schema.

import { test, before, after } from 'node:test';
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
} from '../shared/schema.ts';
import { invalidateConfigCache } from '../server/storage.ts';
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

test('aiopsSimulator: two tenants with identical input data get DIFFERENT outputs', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const a = await aiopsSimulator.getResourceAllocation(cfgIdA);
  const b = await aiopsSimulator.getResourceAllocation(cfgIdB);
  // The PRNG seed is keyed off configId, so the heatmap cells must diverge.
  const cellsA = a.utilization.map(c => `${c.environment}:${c.cpuPct}/${c.memoryPct}`).join(',');
  const cellsB = b.utilization.map(c => `${c.environment}:${c.cpuPct}/${c.memoryPct}`).join(',');
  assert.notEqual(cellsA, cellsB, 'tenants A and B must see different per-tenant heatmaps');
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
    aiopsResourceAllocationSchema.parse(ra);
  } finally {
    await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, [ghostId]));
    invalidateConfigCache();
  }
});
