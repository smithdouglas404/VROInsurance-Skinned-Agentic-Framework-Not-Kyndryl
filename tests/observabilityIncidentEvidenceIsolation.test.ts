import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { createServer, type Server as HttpServer } from 'http';
import type { AddressInfo } from 'net';
import { inArray } from 'drizzle-orm';

import { db } from '../server/db.ts';
import {
  whiteLabelConfigs, projects, services as servicesTable,
  incidents, risks, policies, policyProjectLinks, sops,
} from '../shared/schema.ts';
import { invalidateConfigCache } from '../server/storage.ts';
import { registerRoutes } from '../server/routes.ts';

const dbAvailable = Boolean(process.env.DATABASE_URL);

const tag = randomUUID().slice(0, 8);
const cfgA = `inc-iso-a-${tag}`;
const cfgB = `inc-iso-b-${tag}`;
// Same project id used in BOTH tenants. The evidence-pack reads must filter
// by config_id, otherwise tenant B's risks/policies will leak into tenant A.
const sharedProjectId = `inc-iso-proj-${tag}`;
const svcA = `inc-iso-svc-a-${tag}`;
const svcB = `inc-iso-svc-b-${tag}`;
const incA = `inc-iso-inc-a-${tag}`;
const riskA = `inc-iso-risk-a-${tag}`;
const riskB = `inc-iso-risk-b-${tag}`;
const policyA = `inc-iso-policy-a-${tag}`;
const policyB = `inc-iso-policy-b-${tag}`;
const sopA = `inc-iso-sop-a-${tag}`;
const sopB = `inc-iso-sop-b-${tag}`;

let httpServer: HttpServer | undefined;
let baseUrl = '';

before(async () => {
  if (!dbAvailable) return;
  await db.insert(whiteLabelConfigs).values([
    { id: cfgA, companyName: `Iso A ${tag}`, status: 'draft' },
    { id: cfgB, companyName: `Iso B ${tag}`, status: 'draft' },
  ]);
  // Two distinct project rows (different ids per tenant — colliding ids would
  // violate the projects PK). To force a collision the test uses risks linked
  // by *projectId*: tenant B owns a risk pointing at tenant A's project id.
  await db.insert(projects).values([
    { id: sharedProjectId, name: `Shared P ${tag}`, configId: cfgA },
  ]);
  await db.insert(servicesTable).values([
    { id: svcA, slug: `svc-a-${tag}`, name: `Svc A ${tag}`, tier: 'tier-0', projectId: sharedProjectId, configId: cfgA },
    { id: svcB, slug: `svc-b-${tag}`, name: `Svc B ${tag}`, tier: 'tier-0', projectId: sharedProjectId, configId: cfgB },
  ]);
  await db.insert(incidents).values([
    { id: incA, serviceId: svcA, serviceName: `Svc A ${tag}`, title: `Iso A SEV1`, severity: 'sev1', status: 'mitigating', configId: cfgA },
  ]);
  // Tenant A's legitimate risk + policy
  await db.insert(risks).values([
    { id: riskA, projectId: sharedProjectId, name: `RISK-A-${tag}`, impact: 'high', status: 'open', configId: cfgA },
    // Tenant B risk references the SAME projectId — must NOT leak into A.
    { id: riskB, projectId: sharedProjectId, name: `RISK-B-${tag}`, impact: 'high', status: 'open', configId: cfgB },
  ]);
  await db.insert(policies).values([
    { id: policyA, name: `POL-A-${tag}`, kind: 'policy', configId: cfgA },
    { id: policyB, name: `POL-B-${tag}`, kind: 'policy', configId: cfgB },
  ]);
  await db.insert(policyProjectLinks).values([
    { policyId: policyA, projectId: sharedProjectId },
    { policyId: policyB, projectId: sharedProjectId },
  ]);
  await db.insert(sops).values([
    { id: sopA, code: `SOP-A-${tag}`, title: `Incident Management A ${tag}`, category: 'Incident Management', regulator: 'NAIC, SEC', summary: 'Test-only incident response guidance.', triggers: [], steps: [], configId: cfgA },
    { id: sopB, code: `SOP-B-${tag}`, title: `Incident Management B ${tag}`, category: 'incident-response', regulator: 'DORA', summary: 'Test-only cross-tenant SOP.', triggers: [], steps: [], configId: cfgB },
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
  await db.delete(policyProjectLinks).where(inArray(policyProjectLinks.policyId, [policyA, policyB]));
  await db.delete(policies).where(inArray(policies.id, [policyA, policyB]));
  await db.delete(sops).where(inArray(sops.id, [sopA, sopB]));
  await db.delete(risks).where(inArray(risks.id, [riskA, riskB]));
  await db.delete(incidents).where(inArray(incidents.id, [incA]));
  await db.delete(servicesTable).where(inArray(servicesTable.id, [svcA, svcB]));
  await db.delete(projects).where(inArray(projects.id, [sharedProjectId]));
  await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, [cfgA, cfgB]));
  invalidateConfigCache();
});

test('GET /api/observability/incidents/:id evidence pack does not leak risks/policies from other tenants', async (t) => {
  if (!dbAvailable) { t.skip('DATABASE_URL not set'); return; }
  const r = await fetch(`${baseUrl}/api/observability/incidents/${incA}`, {
    headers: { 'x-config-id': cfgA },
  });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.ok(body.evidence, 'evidence pack must be present');
  assert.equal(body.incident.blastRadius?.rootServiceId, svcA, 'missing stored blast radius must be computed from the tenant service graph');
  assert.equal(body.incident.blastRadius?.provenance?.kind, 'modeled', 'computed blast radius must remain labeled as modeled');
  assert.deepEqual(body.evidence.project, { id: sharedProjectId, name: `Shared P ${tag}` }, 'incident evidence must expose the project linked through its service');
  const riskIds = body.evidence.risks.map((x: { id: string }) => x.id);
  const policyIds = body.evidence.governance.policies.map((x: { id: string }) => x.id);
  const sopIds = body.evidence.governance.sops.map((x: { id: string }) => x.id);
  assert.ok(riskIds.includes(riskA), `tenant A risk ${riskA} must be included`);
  assert.ok(!riskIds.includes(riskB), `tenant B risk ${riskB} must NOT leak`);
  assert.ok(policyIds.includes(policyA), `tenant A policy ${policyA} must be included`);
  assert.ok(!policyIds.includes(policyB), `tenant B policy ${policyB} must NOT leak`);
  assert.ok(sopIds.includes(sopA), `Incident Management category SOP ${sopA} must be included`);
  assert.ok(!sopIds.includes(sopB), `tenant B SOP ${sopB} must NOT leak`);
});
