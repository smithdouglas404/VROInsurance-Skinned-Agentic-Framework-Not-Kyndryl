// End-to-end REST regression for the per-request tenant resolver. Spins up
// the real Express app, seeds two white-label tenants with one project each,
// and proves that `GET /api/projects` returns ONLY the tenant whose id is
// supplied in the `x-config-id` request header — i.e. the resolver actually
// runs at the HTTP boundary, not just inside storage.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { createServer, type Server as HttpServer } from 'http';
import type { AddressInfo } from 'net';
import { inArray } from 'drizzle-orm';

import { db } from '../server/db.ts';
import { whiteLabelConfigs, projects, okrs } from '../shared/schema.ts';
import { invalidateConfigCache } from '../server/storage.ts';
import { registerRoutes } from '../server/routes.ts';

const dbAvailable = Boolean(process.env.DATABASE_URL);

const tag = randomUUID().slice(0, 8);
const cfgIdA = `rest-tenant-a-${tag}`;
const cfgIdB = `rest-tenant-b-${tag}`;
const projectAId = `rest-proj-a-${tag}`;
const projectBId = `rest-proj-b-${tag}`;
const okrAId = `rest-okr-a-${tag}`;
const okrBId = `rest-okr-b-${tag}`;

let httpServer: HttpServer | undefined;
let baseUrl = '';

before(async () => {
  if (!dbAvailable) return;
  await db.insert(whiteLabelConfigs).values([
    { id: cfgIdA, companyName: `REST Tenant A ${tag}`, status: 'draft' },
    { id: cfgIdB, companyName: `REST Tenant B ${tag}`, status: 'draft' },
  ]);
  await db.insert(projects).values([
    { id: projectAId, name: `REST A ${tag}`, configId: cfgIdA },
    { id: projectBId, name: `REST B ${tag}`, configId: cfgIdB },
  ]);
  await db.insert(okrs).values([
    { id: okrAId, objective: `KI: REST A objective ${tag}`, configId: cfgIdA },
    { id: okrBId, objective: `KI: REST B objective ${tag}`, configId: cfgIdB },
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
  await db.delete(okrs).where(inArray(okrs.id, [okrAId, okrBId]));
  await db.delete(projects).where(inArray(projects.id, [projectAId, projectBId]));
  await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, [cfgIdA, cfgIdB]));
  invalidateConfigCache();
});

async function getProjectsWithHeader(headerValue?: string): Promise<any[]> {
  const headers: Record<string, string> = {};
  if (headerValue !== undefined) headers['x-config-id'] = headerValue;
  const res = await fetch(`${baseUrl}/api/projects`, { headers });
  assert.equal(res.status, 200, `GET /api/projects with header=${headerValue} should be 200`);
  return res.json();
}

async function getOkrsWithHeader(headerValue?: string): Promise<any[]> {
  const headers: Record<string, string> = {};
  if (headerValue !== undefined) headers['x-config-id'] = headerValue;
  const res = await fetch(`${baseUrl}/api/okrs`, { headers });
  assert.equal(res.status, 200, `GET /api/okrs with header=${headerValue} should be 200`);
  const body = await res.json();
  return body.okrs || [];
}

test('GET /api/projects with x-config-id header returns ONLY that tenant\'s projects', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set; skipping REST resolver test');
    return;
  }

  const seenByA = await getProjectsWithHeader(cfgIdA);
  const seenByB = await getProjectsWithHeader(cfgIdB);

  // Tenant A request sees A's project but never B's.
  assert.ok(seenByA.some((p: any) => p.id === projectAId), 'Tenant A REST call should see its project');
  assert.ok(!seenByA.some((p: any) => p.id === projectBId), 'Tenant A REST call must NOT see Tenant B project');

  // Tenant B request sees B's project but never A's.
  assert.ok(seenByB.some((p: any) => p.id === projectBId), 'Tenant B REST call should see its project');
  assert.ok(!seenByB.some((p: any) => p.id === projectAId), 'Tenant B REST call must NOT see Tenant A project');
});

test('GET /api/projects with a spoofed/invalid x-config-id header cannot return either private tenant\'s rows', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set');
    return;
  }
  const spoofed = `not-a-real-tenant-${tag}`;
  const result = await getProjectsWithHeader(spoofed);
  // The unknown header must be rejected and the resolver must fall back to
  // the global active tenant. Since the global tenant is neither A nor B
  // (they were just seeded with synthetic ids that are NOT the active config),
  // neither of the private projects must appear in the response.
  assert.ok(Array.isArray(result), 'response must still be a JSON array');
  assert.ok(!result.some((p: any) => p.id === projectAId),
    'spoofed header must not return Tenant A\'s private project');
  assert.ok(!result.some((p: any) => p.id === projectBId),
    'spoofed header must not return Tenant B\'s private project');
});

test('GET /api/projects with an injection-style x-config-id payload is rejected (no leak)', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set');
    return;
  }
  // SQL-injection / quote-injection style payloads must fail the regex
  // gate inside getRequestConfigId before the whitelist lookup runs.
  const payload = `${cfgIdA}' OR '1'='1`;
  const result = await getProjectsWithHeader(payload);
  assert.ok(Array.isArray(result));
  assert.ok(!result.some((p: any) => p.id === projectAId),
    'injection payload must not unlock Tenant A\'s rows');
  assert.ok(!result.some((p: any) => p.id === projectBId),
    'injection payload must not unlock Tenant B\'s rows');
});

// Regression for the CEO Priorities panel data path. The widget consumes
// /api/okrs to render priority↔Key Initiative linkage; without per-request
// scoping it would mix in OKRs from other tenants, producing incorrect
// linkage on multi-tenant setups. This locks the route to x-config-id.
test('GET /api/okrs with x-config-id header returns ONLY that tenant\'s OKRs (CEO Priorities linkage source)', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set');
    return;
  }

  const seenByA = await getOkrsWithHeader(cfgIdA);
  const seenByB = await getOkrsWithHeader(cfgIdB);

  assert.ok(seenByA.some((o: any) => o.id === okrAId), 'Tenant A should see its own OKR');
  assert.ok(!seenByA.some((o: any) => o.id === okrBId), 'Tenant A must NOT see Tenant B OKR');

  assert.ok(seenByB.some((o: any) => o.id === okrBId), 'Tenant B should see its own OKR');
  assert.ok(!seenByB.some((o: any) => o.id === okrAId), 'Tenant B must NOT see Tenant A OKR');
});

test('GET /api/okrs with a spoofed x-config-id cannot leak either private tenant\'s OKRs', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set');
    return;
  }
  const spoofed = `not-a-real-tenant-${tag}`;
  const result = await getOkrsWithHeader(spoofed);
  assert.ok(Array.isArray(result));
  assert.ok(!result.some((o: any) => o.id === okrAId),
    'spoofed header must not return Tenant A\'s private OKR');
  assert.ok(!result.some((o: any) => o.id === okrBId),
    'spoofed header must not return Tenant B\'s private OKR');
});
