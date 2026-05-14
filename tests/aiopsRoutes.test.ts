// Task #27 — REST regression for /api/aiops/* endpoints.
//
// Boots the real Express app, seeds two white-label tenants each with a
// project + service + incident, and proves that:
//   • each endpoint resolves the correct tenant from x-config-id,
//   • cross-tenant data NEVER leaks (tenant-A header cannot return tenant-B's
//     scaling callouts or heatmap cells),
//   • a spoofed/unknown header falls back to the global active config (does
//     not return either private tenant's services).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { createServer, type Server as HttpServer } from 'http';
import type { AddressInfo } from 'net';
import { inArray } from 'drizzle-orm';

import { db } from '../server/db.ts';
import {
  whiteLabelConfigs,
  projects,
  services as servicesTable,
  incidents as incidentsTable,
} from '../shared/schema.ts';
import { invalidateConfigCache } from '../server/storage.ts';
import { registerRoutes } from '../server/routes.ts';

const dbAvailable = Boolean(process.env.DATABASE_URL);
const tag = randomUUID().slice(0, 8);
const cfgIdA = `aiops-rt-a-${tag}`;
const cfgIdB = `aiops-rt-b-${tag}`;
const projectAId = `aiops-rt-proj-a-${tag}`;
const projectBId = `aiops-rt-proj-b-${tag}`;
const serviceAId = `aiops-rt-svc-a-${tag}`;
const serviceBId = `aiops-rt-svc-b-${tag}`;
const incidentAId = `aiops-rt-inc-a-${tag}`;
const incidentBId = `aiops-rt-inc-b-${tag}`;

let httpServer: HttpServer | undefined;
let baseUrl = '';

before(async () => {
  if (!dbAvailable) return;
  await db.insert(whiteLabelConfigs).values([
    { id: cfgIdA, companyName: `AIOps RT A ${tag}`, status: 'draft' },
    { id: cfgIdB, companyName: `AIOps RT B ${tag}`, status: 'draft' },
  ]);
  await db.insert(projects).values([
    { id: projectAId, name: `RT Proj A ${tag}`, configId: cfgIdA, status: 'at-risk' },
    { id: projectBId, name: `RT Proj B ${tag}`, configId: cfgIdB, status: 'active' },
  ]);
  await db.insert(servicesTable).values([
    { id: serviceAId, configId: cfgIdA, name: `svc-tenantA-${tag}`, slug: `svc-a-${tag}`, tier: 'tier-0', projectId: projectAId, status: 'down', slo: { availability: 0.999, latencyMs: 200, errorRate: 0.005 } },
    { id: serviceBId, configId: cfgIdB, name: `svc-tenantB-${tag}`, slug: `svc-b-${tag}`, tier: 'tier-2', projectId: projectBId, status: 'healthy', slo: { availability: 0.99, latencyMs: 500, errorRate: 0.02 } },
  ]);
  await db.insert(incidentsTable).values([
    { id: incidentAId, configId: cfgIdA, serviceId: serviceAId, severity: 'sev1', status: 'open', title: `RT inc A ${tag}` },
    { id: incidentBId, configId: cfgIdB, serviceId: serviceBId, severity: 'sev3', status: 'open', title: `RT inc B ${tag}` },
  ]);
  invalidateConfigCache();

  const app = express();
  app.use(express.json());
  const server = createServer(app);
  await registerRoutes(server, app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  httpServer = server;
});

after(async () => {
  if (httpServer) {
    await new Promise<void>((resolve) => httpServer!.close(() => resolve()));
    httpServer = undefined;
  }
  if (!dbAvailable) return;
  await db.delete(incidentsTable).where(inArray(incidentsTable.id, [incidentAId, incidentBId]));
  await db.delete(servicesTable).where(inArray(servicesTable.id, [serviceAId, serviceBId]));
  await db.delete(projects).where(inArray(projects.id, [projectAId, projectBId]));
  await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, [cfgIdA, cfgIdB]));
  invalidateConfigCache();
});

async function get(path: string, configId?: string) {
  const headers: Record<string, string> = {};
  if (configId !== undefined) headers['x-config-id'] = configId;
  const res = await fetch(`${baseUrl}${path}`, { headers });
  return { status: res.status, json: (await res.json()) as any };
}

test('GET /api/aiops/resource-allocation honours x-config-id (tenant A)', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const { status, json } = await get('/api/aiops/resource-allocation', cfgIdA);
  assert.equal(status, 200);
  const ids = new Set(json.utilization.map((c: any) => c.serviceId));
  assert.ok(ids.has(serviceAId), 'tenant A payload must include its own service');
  assert.ok(!ids.has(serviceBId), 'tenant A payload must NOT contain tenant B services');
});

test('GET /api/aiops/resource-allocation for tenant B does NOT leak tenant A', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const { status, json } = await get('/api/aiops/resource-allocation', cfgIdB);
  assert.equal(status, 200);
  const ids = new Set(json.utilization.map((c: any) => c.serviceId));
  assert.ok(ids.has(serviceBId));
  assert.ok(!ids.has(serviceAId));
});

test('GET /api/aiops/automation honours tenant scoping', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const { status, json } = await get('/api/aiops/automation', cfgIdA);
  assert.equal(status, 200);
  const ids = new Set(json.health.map((h: any) => h.serviceId));
  assert.ok(ids.has(serviceAId));
  assert.ok(!ids.has(serviceBId));
});

test('GET /api/aiops/value-management returns adjustments tied to the right tenant', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const { status, json } = await get('/api/aiops/value-management', cfgIdA);
  assert.equal(status, 200);
  const projectIds = json.decisions.adjustments.map((a: any) => a.projectId).filter(Boolean);
  assert.ok(projectIds.includes(projectAId), 'tenant A adjustments must cite tenant A project');
  assert.ok(!projectIds.includes(projectBId), 'tenant B project must not appear in tenant A response');
});

test('GET /api/aiops/governance returns 4 tiles for any valid tenant', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const { status, json } = await get('/api/aiops/governance', cfgIdA);
  assert.equal(status, 200);
  assert.equal(json.tiles.length, 4);
});

test('GET /api/aiops/cross-page-summary aggregates without cross-tenant leak', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const { status, json } = await get('/api/aiops/cross-page-summary', cfgIdA);
  assert.equal(status, 200);
  const calloutSvcIds = json.infrastructureOptimization.callouts.map((c: any) => c.serviceId);
  assert.ok(!calloutSvcIds.includes(serviceBId), 'no tenant B services in tenant A callouts');
  const adjProjects = json.proactiveAdjustments.adjustments.map((a: any) => a.projectId).filter(Boolean);
  assert.ok(!adjProjects.includes(projectBId), 'no tenant B projects in tenant A adjustments');
});

test('GET /api/aiops/* with a spoofed/unknown x-config-id never returns tenant A or B private data', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const { status, json } = await get('/api/aiops/resource-allocation', `bogus-tenant-${tag}`);
  assert.equal(status, 200);
  const ids = new Set(json.utilization.map((c: any) => c.serviceId));
  assert.ok(!ids.has(serviceAId), 'spoofed header cannot leak tenant A');
  assert.ok(!ids.has(serviceBId), 'spoofed header cannot leak tenant B');
});
