// Task #26 — REST regression for the AIOps Intelligence endpoints.
//
// Spins up the real Express app, seeds two white-label tenants each with one
// business case + one project + one service, and proves that the new AIOps
// endpoints honour `x-config-id` — i.e. tenant A can never see tenant B's
// AIOps payload (cross-tenant denial), spoofed/injection headers cannot leak
// either tenant's data, and a 404 is returned when the BC id belongs to the
// other tenant.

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
  businessCases,
  services as servicesTable,
  type BusinessCaseAiops,
} from '../shared/schema.ts';
import { invalidateConfigCache } from '../server/storage.ts';
import { registerRoutes } from '../server/routes.ts';

const dbAvailable = Boolean(process.env.DATABASE_URL);
const tag = randomUUID().slice(0, 8);
const cfgIdA = `aiops-tenant-a-${tag}`;
const cfgIdB = `aiops-tenant-b-${tag}`;
const projectAId = `aiops-proj-a-${tag}`;
const projectBId = `aiops-proj-b-${tag}`;
const serviceAId = `aiops-svc-a-${tag}`;
const serviceBId = `aiops-svc-b-${tag}`;
const bcAId = `aiops-bc-a-${tag}`;
const bcBId = `aiops-bc-b-${tag}`;

let httpServer: HttpServer | undefined;
let baseUrl = '';

before(async () => {
  if (!dbAvailable) return;
  await db.insert(whiteLabelConfigs).values([
    { id: cfgIdA, companyName: `AIOps Tenant A ${tag}`, status: 'draft' },
    { id: cfgIdB, companyName: `AIOps Tenant B ${tag}`, status: 'draft' },
  ]);
  await db.insert(projects).values([
    { id: projectAId, name: `Tenant A Project ${tag}`, configId: cfgIdA, status: 'critical', predictability: '20%', flowEfficiency: '30%' },
    { id: projectBId, name: `Tenant B Project ${tag}`, configId: cfgIdB, status: 'active' },
  ]);
  await db.insert(servicesTable).values([
    { id: serviceAId, configId: cfgIdA, name: `svc-a-${tag}`, slug: `svc-a-${tag}`, tier: 'tier-1', projectId: projectAId, status: 'down', slo: { availability: 0.99, latencyMs: 400, errorRate: 0.02 } },
    { id: serviceBId, configId: cfgIdB, name: `svc-b-${tag}`, slug: `svc-b-${tag}`, tier: 'tier-2', projectId: projectBId, status: 'healthy', slo: { availability: 0.999, latencyMs: 200, errorRate: 0.001 } },
  ]);
  await db.insert(businessCases).values([
    { id: bcAId, configId: cfgIdA, name: `BC A ${tag}`, sponsor: 'Test', status: 'active', linkedProjects: [`Tenant A Project ${tag}`] },
    { id: bcBId, configId: cfgIdB, name: `BC B ${tag}`, sponsor: 'Test', status: 'active', linkedProjects: [`Tenant B Project ${tag}`] },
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
  await db.delete(businessCases).where(inArray(businessCases.id, [bcAId, bcBId]));
  await db.delete(servicesTable).where(inArray(servicesTable.id, [serviceAId, serviceBId]));
  await db.delete(projects).where(inArray(projects.id, [projectAId, projectBId]));
  await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, [cfgIdA, cfgIdB]));
  invalidateConfigCache();
});

interface SummaryResponse { summary: BusinessCaseAiops[]; }

async function fetchSummary(headerValue?: string): Promise<SummaryResponse> {
  const headers: Record<string, string> = {};
  if (headerValue !== undefined) headers['x-config-id'] = headerValue;
  const res = await fetch(`${baseUrl}/api/business-cases/aiops/summary`, { headers });
  assert.equal(res.status, 200, `summary header=${headerValue} should be 200`);
  return res.json() as Promise<SummaryResponse>;
}

async function fetchDetail(bcId: string, headerValue?: string): Promise<{ status: number; body: BusinessCaseAiops | { error: string } }> {
  const headers: Record<string, string> = {};
  if (headerValue !== undefined) headers['x-config-id'] = headerValue;
  const res = await fetch(`${baseUrl}/api/business-cases/${bcId}/aiops`, { headers });
  return { status: res.status, body: await res.json() };
}

test('GET /api/business-cases/aiops/summary returns ONLY the requesting tenant\'s rows', async (t) => {
  if (!dbAvailable) { t.skip('DATABASE_URL not set'); return; }
  const seenByA = await fetchSummary(cfgIdA);
  const seenByB = await fetchSummary(cfgIdB);
  assert.ok(seenByA.summary.some(s => s.businessCaseId === bcAId), 'tenant A sees its own BC');
  assert.ok(!seenByA.summary.some(s => s.businessCaseId === bcBId), 'tenant A must NOT see tenant B BC');
  assert.ok(seenByB.summary.some(s => s.businessCaseId === bcBId), 'tenant B sees its own BC');
  assert.ok(!seenByB.summary.some(s => s.businessCaseId === bcAId), 'tenant B must NOT see tenant A BC');
});

test('GET /api/business-cases/:id/aiops cannot read across tenants (returns 404)', async (t) => {
  if (!dbAvailable) { t.skip('DATABASE_URL not set'); return; }
  // Tenant B header asking for tenant A's BC id → must 404, never leak.
  const cross = await fetchDetail(bcAId, cfgIdB);
  assert.equal(cross.status, 404, 'cross-tenant BC id must 404');
  // Same tenant's own id works.
  const own = await fetchDetail(bcAId, cfgIdA);
  assert.equal(own.status, 200);
  if ('businessCaseId' in own.body) {
    assert.equal(own.body.businessCaseId, bcAId);
  } else {
    assert.fail('own-tenant detail should not be an error body');
  }
});

test('GET /api/business-cases/aiops/summary with spoofed x-config-id cannot leak either tenant\'s data', async (t) => {
  if (!dbAvailable) { t.skip('DATABASE_URL not set'); return; }
  const spoofed = `not-a-real-tenant-${tag}`;
  const result = await fetchSummary(spoofed);
  assert.ok(!result.summary.some(s => s.businessCaseId === bcAId), 'spoofed header must not leak A');
  assert.ok(!result.summary.some(s => s.businessCaseId === bcBId), 'spoofed header must not leak B');
});

test('GET /api/business-cases/aiops/summary with injection-style x-config-id payload is rejected', async (t) => {
  if (!dbAvailable) { t.skip('DATABASE_URL not set'); return; }
  const payload = `${cfgIdA}' OR '1'='1`;
  const result = await fetchSummary(payload);
  assert.ok(!result.summary.some(s => s.businessCaseId === bcAId), 'injection must not unlock A');
  assert.ok(!result.summary.some(s => s.businessCaseId === bcBId), 'injection must not unlock B');
});
