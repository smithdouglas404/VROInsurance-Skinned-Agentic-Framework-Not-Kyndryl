// Task #27 — Regression for the AIOps value-stream cross-page chip.
//
// Proves that:
//   • valueStreamHealth in /api/aiops/cross-page-summary contains ONLY the
//     calling tenant's value streams (no cross-tenant leak via the global
//     value_streams catalog),
//   • a value stream attached to a tenant whose deploy_gates have a high
//     hold/block rate downgrades to amber/red even when incident volume is
//     low (i.e. deploy_gates feed the chip computation, not just incidents).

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
  valueStreams as valueStreamsTable,
  deployGates as deployGatesTable,
} from '../shared/schema.ts';
import { invalidateConfigCache } from '../server/storage.ts';
import { registerRoutes } from '../server/routes.ts';

const dbAvailable = Boolean(process.env.DATABASE_URL);
const tag = randomUUID().slice(0, 8);

// Tenant A: clean — proceed gates, no incidents → should be green.
// Tenant B: stressed — many hold/block gates → amber/red regardless of
// incident pressure, and chip must NOT contain tenant-A's stream.
const cfgIdA = `aiops-vs-a-${tag}`;
const cfgIdB = `aiops-vs-b-${tag}`;
const projectAId = `aiops-vs-proj-a-${tag}`;
const projectBId = `aiops-vs-proj-b-${tag}`;
const serviceAId = `aiops-vs-svc-a-${tag}`;
const serviceBId = `aiops-vs-svc-b-${tag}`;
const vsAId = `aiops-vs-stream-a-${tag}`;
const vsBId = `aiops-vs-stream-b-${tag}`;

let httpServer: HttpServer | undefined;
let baseUrl = '';

before(async () => {
  if (!dbAvailable) return;
  await db.insert(whiteLabelConfigs).values([
    { id: cfgIdA, companyName: `AIOps VS A ${tag}`, status: 'draft' },
    { id: cfgIdB, companyName: `AIOps VS B ${tag}`, status: 'draft' },
  ]);
  await db.insert(projects).values([
    { id: projectAId, name: `VS Proj A ${tag}`, configId: cfgIdA, status: 'active' },
    { id: projectBId, name: `VS Proj B ${tag}`, configId: cfgIdB, status: 'active' },
  ]);
  await db.insert(servicesTable).values([
    { id: serviceAId, configId: cfgIdA, name: `vs-svc-A-${tag}`, slug: `vs-a-${tag}`, tier: 'tier-2', projectId: projectAId, status: 'healthy', slo: { availability: 0.99, latencyMs: 400, errorRate: 0.01 } },
    { id: serviceBId, configId: cfgIdB, name: `vs-svc-B-${tag}`, slug: `vs-b-${tag}`, tier: 'tier-2', projectId: projectBId, status: 'healthy', slo: { availability: 0.99, latencyMs: 400, errorRate: 0.01 } },
  ]);
  await db.insert(valueStreamsTable).values([
    { id: vsAId, configId: cfgIdA, name: `Stream-A-${tag}`, type: 'operational' },
    { id: vsBId, configId: cfgIdB, name: `Stream-B-${tag}`, type: 'operational' },
  ]);
  // Tenant A — 5 clean proceed gates, low risk
  await db.insert(deployGatesTable).values([
    { configId: cfgIdA, projectId: projectAId, serviceId: serviceAId, decision: 'proceed', riskScore: 12, rationale: 'all-green' },
    { configId: cfgIdA, projectId: projectAId, serviceId: serviceAId, decision: 'proceed', riskScore: 18, rationale: 'all-green' },
    { configId: cfgIdA, projectId: projectAId, serviceId: serviceAId, decision: 'proceed', riskScore: 22, rationale: 'all-green' },
    { configId: cfgIdA, projectId: projectAId, serviceId: serviceAId, decision: 'proceed', riskScore: 14, rationale: 'all-green' },
    { configId: cfgIdA, projectId: projectAId, serviceId: serviceAId, decision: 'proceed', riskScore: 9,  rationale: 'all-green' },
    // Tenant B — 4 hold/block out of 5 (80% failure rate)
    { configId: cfgIdB, projectId: projectBId, serviceId: serviceBId, decision: 'block',   riskScore: 88, rationale: 'budget-burn' },
    { configId: cfgIdB, projectId: projectBId, serviceId: serviceBId, decision: 'hold',    riskScore: 74, rationale: 'error-budget' },
    { configId: cfgIdB, projectId: projectBId, serviceId: serviceBId, decision: 'hold',    riskScore: 71, rationale: 'flaky-tests' },
    { configId: cfgIdB, projectId: projectBId, serviceId: serviceBId, decision: 'block',   riskScore: 91, rationale: 'sec-finding' },
    { configId: cfgIdB, projectId: projectBId, serviceId: serviceBId, decision: 'proceed', riskScore: 30, rationale: 'ok' },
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
  await db.delete(deployGatesTable).where(inArray(deployGatesTable.configId, [cfgIdA, cfgIdB]));
  await db.delete(valueStreamsTable).where(inArray(valueStreamsTable.id, [vsAId, vsBId]));
  await db.delete(servicesTable).where(inArray(servicesTable.id, [serviceAId, serviceBId]));
  await db.delete(projects).where(inArray(projects.id, [projectAId, projectBId]));
  await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, [cfgIdA, cfgIdB]));
});

test(
  'cross-page-summary value-stream chips contain ONLY the calling tenant streams',
  { skip: !dbAvailable },
  async () => {
    const resA = await fetch(`${baseUrl}/api/aiops/cross-page-summary`, { headers: { 'x-config-id': cfgIdA } });
    assert.equal(resA.status, 200);
    const bodyA = await resA.json();
    const idsA = bodyA.valueStreamHealth.map((c: { valueStreamId: string }) => c.valueStreamId);
    assert.ok(idsA.includes(vsAId), 'tenant A should see its own stream');
    assert.ok(!idsA.includes(vsBId), `tenant A must NOT see tenant B's stream — leak: ${idsA.join(',')}`);

    const resB = await fetch(`${baseUrl}/api/aiops/cross-page-summary`, { headers: { 'x-config-id': cfgIdB } });
    assert.equal(resB.status, 200);
    const bodyB = await resB.json();
    const idsB = bodyB.valueStreamHealth.map((c: { valueStreamId: string }) => c.valueStreamId);
    assert.ok(idsB.includes(vsBId), 'tenant B should see its own stream');
    assert.ok(!idsB.includes(vsAId), `tenant B must NOT see tenant A's stream — leak: ${idsB.join(',')}`);
  },
);

test(
  'high deploy-gate hold/block rate downgrades the value-stream chip (deploy_gates feed the signal)',
  { skip: !dbAvailable },
  async () => {
    const resA = await fetch(`${baseUrl}/api/aiops/cross-page-summary`, { headers: { 'x-config-id': cfgIdA } });
    const resB = await fetch(`${baseUrl}/api/aiops/cross-page-summary`, { headers: { 'x-config-id': cfgIdB } });
    const chipA = (await resA.json()).valueStreamHealth.find((c: { valueStreamId: string }) => c.valueStreamId === vsAId);
    const chipB = (await resB.json()).valueStreamHealth.find((c: { valueStreamId: string }) => c.valueStreamId === vsBId);
    assert.ok(chipA, 'expected tenant A chip');
    assert.ok(chipB, 'expected tenant B chip');
    // Tenant B has 80% hold/block deploy_gates → must be amber or red even
    // though both tenants have identical (zero) incident pressure.
    assert.notEqual(chipB.health, 'green', `tenant B with 80% gate failures must NOT be green — got ${chipB.health}`);
    // And chip B should be at-least-as-bad as chip A (deploy_gates only push down).
    const order = { green: 0, amber: 1, red: 2 } as const;
    assert.ok(
      order[chipB.health as keyof typeof order] >= order[chipA.health as keyof typeof order],
      `tenant B (gates failing) should be >= tenant A in severity — A=${chipA.health} B=${chipB.health}`,
    );
  },
);
