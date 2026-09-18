// End-to-end REST regression proving GET /api/portfolio/metrics resolves
// epics AND projects for the SAME request tenant. The "Budget at Risk" figure
// (financial.budgetAtRisk) is the total estimatedCost of at-risk/red epics; if
// epics were loaded via the globally active config instead of the x-config-id
// header, tenant A's request could return tenant B's at-risk budget. This
// seeds two tenants with different at-risk epic costs and locks each response
// to its own tenant's number.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { createServer, type Server as HttpServer } from 'http';
import type { AddressInfo } from 'net';
import { inArray } from 'drizzle-orm';

import { db } from '../server/db.ts';
import { whiteLabelConfigs, projects, epics } from '../shared/schema.ts';
import { invalidateConfigCache } from '../server/storage.ts';
import { registerRoutes } from '../server/routes.ts';

const dbAvailable = Boolean(process.env.DATABASE_URL);

const tag = randomUUID().slice(0, 8);
const cfgIdA = `metrics-tenant-a-${tag}`;
const cfgIdB = `metrics-tenant-b-${tag}`;
const projectAId = `metrics-proj-a-${tag}`;
const projectBId = `metrics-proj-b-${tag}`;
const epicAId = `metrics-epic-a-${tag}`;
const epicBId = `metrics-epic-b-${tag}`;

// Distinct, recognizable at-risk budgets per tenant.
const A_AT_RISK = 3_000_000;
const B_AT_RISK = 7_000_000;

let httpServer: HttpServer | undefined;
let baseUrl = '';

before(async () => {
  if (!dbAvailable) return;
  await db.insert(whiteLabelConfigs).values([
    { id: cfgIdA, companyName: `Metrics Tenant A ${tag}`, status: 'draft' },
    { id: cfgIdB, companyName: `Metrics Tenant B ${tag}`, status: 'draft' },
  ]);
  await db.insert(projects).values([
    { id: projectAId, name: `Metrics A ${tag}`, configId: cfgIdA },
    { id: projectBId, name: `Metrics B ${tag}`, configId: cfgIdB },
  ]);
  await db.insert(epics).values([
    { id: epicAId, name: `Epic A ${tag}`, status: 'red', estimatedCost: String(A_AT_RISK), budgetUnit: 'USD units', configId: cfgIdA },
    { id: epicBId, name: `Epic B ${tag}`, status: 'at-risk', estimatedCost: String(B_AT_RISK), budgetUnit: 'USD units', configId: cfgIdB },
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
  await db.delete(epics).where(inArray(epics.id, [epicAId, epicBId]));
  await db.delete(projects).where(inArray(projects.id, [projectAId, projectBId]));
  await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, [cfgIdA, cfgIdB]));
  invalidateConfigCache();
});

async function getMetrics(headerValue?: string): Promise<any> {
  const headers: Record<string, string> = {};
  if (headerValue !== undefined) headers['x-config-id'] = headerValue;
  const res = await fetch(`${baseUrl}/api/portfolio/metrics`, { headers });
  assert.equal(res.status, 200, `GET /api/portfolio/metrics header=${headerValue} should be 200`);
  return res.json();
}

test('GET /api/portfolio/metrics scopes budgetAtRisk (epics) to the SAME tenant as projects', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set; skipping REST metrics tenant test');
    return;
  }

  const seenByA = await getMetrics(cfgIdA);
  const seenByB = await getMetrics(cfgIdB);

  // Each tenant sees ONLY its own at-risk epic budget — never the other's.
  assert.equal(seenByA.financial.budgetAtRisk, A_AT_RISK, 'Tenant A must see its own at-risk epic budget');
  assert.equal(seenByA.financial.budgetAtRiskEpicCount, 1, 'Tenant A must count only its own at-risk epic');

  assert.equal(seenByB.financial.budgetAtRisk, B_AT_RISK, 'Tenant B must see its own at-risk epic budget');
  assert.equal(seenByB.financial.budgetAtRiskEpicCount, 1, 'Tenant B must count only its own at-risk epic');

  // Cross-contamination guard: neither request may surface the other's figure.
  assert.notEqual(seenByA.financial.budgetAtRisk, B_AT_RISK, 'Tenant A must NOT see Tenant B budget');
  assert.notEqual(seenByB.financial.budgetAtRisk, A_AT_RISK, 'Tenant B must NOT see Tenant A budget');
});
