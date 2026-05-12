import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { createServer, type Server as HttpServer } from 'http';
import type { AddressInfo } from 'net';
import { inArray } from 'drizzle-orm';

import { db } from '../server/db.ts';
import { whiteLabelConfigs, projects, services as servicesTable } from '../shared/schema.ts';
import { invalidateConfigCache } from '../server/storage.ts';
import { registerRoutes } from '../server/routes.ts';

const dbAvailable = Boolean(process.env.DATABASE_URL);

const tag = randomUUID().slice(0, 8);
const cfgId = `tel-cfg-${tag}`;
// Same id string used for both project and service to prove the routes do
// NOT cross-resolve (the round-5 polymorphic /telemetry/:id route did).
const sharedId = `tel-shared-${tag}`;

let httpServer: HttpServer | undefined;
let baseUrl = '';

before(async () => {
  if (!dbAvailable) return;
  await db.insert(whiteLabelConfigs).values([
    { id: cfgId, companyName: `Telemetry Routing ${tag}`, status: 'draft' },
  ]);
  await db.insert(projects).values([
    { id: sharedId, name: `Project ${tag}`, configId: cfgId },
  ]);
  await db.insert(servicesTable).values([
    { id: sharedId, slug: `svc-${tag}`, name: `Service ${tag}`, tier: 'tier-1', configId: cfgId },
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
  if (httpServer) await new Promise<void>((resolve) => httpServer!.close(() => resolve()));
  if (!dbAvailable) return;
  await db.delete(servicesTable).where(inArray(servicesTable.id, [sharedId]));
  await db.delete(projects).where(inArray(projects.id, [sharedId]));
  await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, [cfgId]));
  invalidateConfigCache();
});

test('GET /api/observability/telemetry/:projectId returns project DORA payload, never service telemetry', async (t) => {
  if (!dbAvailable) { t.skip('DATABASE_URL not set'); return; }
  const r = await fetch(`${baseUrl}/api/observability/telemetry/${sharedId}`, {
    headers: { 'x-config-id': cfgId },
  });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.ok('deploymentFrequencyPerWeek' in body, 'must return DORA shape');
  assert.ok('leadTimeForChangesHours' in body);
  assert.ok('changeFailureRatePct' in body);
  assert.ok('meanTimeToRestoreMinutes' in body);
  assert.ok(!('points' in body), 'must NOT return service telemetry shape');
  assert.ok(!('baseline' in body));
});

test('GET /api/observability/telemetry/service/:serviceId returns service telemetry shape', async (t) => {
  if (!dbAvailable) { t.skip('DATABASE_URL not set'); return; }
  const r = await fetch(`${baseUrl}/api/observability/telemetry/service/${sharedId}`, {
    headers: { 'x-config-id': cfgId },
  });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.ok('points' in body, 'must return service telemetry shape');
  assert.ok(Array.isArray(body.points));
  assert.ok('baseline' in body);
  assert.ok(!('deploymentFrequencyPerWeek' in body));
});

test('GET /api/observability/telemetry/:projectId 404s when id is not a project', async (t) => {
  if (!dbAvailable) { t.skip('DATABASE_URL not set'); return; }
  const r = await fetch(`${baseUrl}/api/observability/telemetry/does-not-exist-${tag}`, {
    headers: { 'x-config-id': cfgId },
  });
  assert.equal(r.status, 404);
});
