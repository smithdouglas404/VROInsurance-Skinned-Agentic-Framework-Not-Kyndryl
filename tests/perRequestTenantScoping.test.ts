import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { db } from '../server/db.ts';
import { whiteLabelConfigs, projects, interventions } from '../shared/schema.ts';
import {
  storage,
  getRequestConfigId,
  invalidateConfigCache,
} from '../server/storage.ts';
import { eq, inArray } from 'drizzle-orm';

const dbAvailable = Boolean(process.env.DATABASE_URL);
const tag = randomUUID().slice(0, 8);
const cfgIdA = `tenant-a-${tag}`;
const cfgIdB = `tenant-b-${tag}`;
const projectAId = `proj-a-${tag}`;
const projectBId = `proj-b-${tag}`;
let interventionAId = '';
let interventionBId = '';

before(async () => {
  if (!dbAvailable) return;
  // Two distinct white-label configs so the resolver's whitelist allows both.
  await db.insert(whiteLabelConfigs).values([
    { id: cfgIdA, companyName: `Tenant A ${tag}`, status: 'draft' },
    { id: cfgIdB, companyName: `Tenant B ${tag}`, status: 'draft' },
  ]);
  // One project owned by each tenant.
  await db.insert(projects).values([
    { id: projectAId, name: `A project ${tag}`, configId: cfgIdA },
    { id: projectBId, name: `B project ${tag}`, configId: cfgIdB },
  ]);
  // One pending intervention owned by each tenant — for the cross-tenant
  // mutation guard test.
  const inserted = await db
    .insert(interventions)
    .values([
      {
        type: 'budget',
        severity: 'high',
        title: `A intervention ${tag}`,
        description: 'A',
        suggestedAction: 'review',
        impact: 'low',
        agentSource: 'test',
        status: 'pending',
        configId: cfgIdA,
      },
      {
        type: 'budget',
        severity: 'high',
        title: `B intervention ${tag}`,
        description: 'B',
        suggestedAction: 'review',
        impact: 'low',
        agentSource: 'test',
        status: 'pending',
        configId: cfgIdB,
      },
    ])
    .returning({ id: interventions.id, configId: interventions.configId });
  interventionAId = inserted.find((r) => r.configId === cfgIdA)!.id;
  interventionBId = inserted.find((r) => r.configId === cfgIdB)!.id;
  // Drop any cached whitelist so the freshly-inserted configIds resolve.
  invalidateConfigCache();
});

after(async () => {
  if (!dbAvailable) return;
  await db
    .delete(interventions)
    .where(inArray(interventions.id, [interventionAId, interventionBId].filter(Boolean)));
  await db.delete(projects).where(inArray(projects.id, [projectAId, projectBId]));
  await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, [cfgIdA, cfgIdB]));
  invalidateConfigCache();
});

// Tiny stand-in for an Express request object — `getRequestConfigId` only
// reads the `headers` bag so we don't need a real Express server here.
function fakeReq(headers: Record<string, string | undefined> = {}) {
  return { headers } as { headers: Record<string, string | undefined> };
}

test('getRequestConfigId returns the validated header value when known', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set; skipping per-request tenant scoping tests');
    return;
  }
  const resolved = await getRequestConfigId(fakeReq({ 'x-config-id': cfgIdA }));
  assert.equal(resolved, cfgIdA);
});

test('getRequestConfigId is case-insensitive for the header name', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set');
    return;
  }
  const resolved = await getRequestConfigId(fakeReq({ 'X-Config-Id': cfgIdB }));
  assert.equal(resolved, cfgIdB);
});

test('getRequestConfigId rejects unknown configIds and falls back to the global active config', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set');
    return;
  }
  const spoofed = `not-a-real-tenant-${tag}`;
  const resolved = await getRequestConfigId(fakeReq({ 'x-config-id': spoofed }));
  assert.notEqual(resolved, spoofed, 'spoofed header must not be echoed back');
});

test('getRequestConfigId rejects header values containing illegal characters', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set');
    return;
  }
  // SQL-injection / quote-injection style payloads must never be returned —
  // they must fail the regex check before the whitelist lookup.
  const payload = `${cfgIdA}' OR '1'='1`;
  const resolved = await getRequestConfigId(fakeReq({ 'x-config-id': payload }));
  assert.notEqual(resolved, payload);
});

test('getRequestConfigId with no header returns the global active config (unchanged contract)', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set');
    return;
  }
  const resolved = await getRequestConfigId(fakeReq({}));
  assert.equal(typeof resolved, 'string');
  assert.notEqual(resolved.length, 0);
});

test('storage.getProjects(configId) returns only that tenant\'s rows (cross-tenant isolation)', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set');
    return;
  }

  const aOnly = await storage.getProjects(cfgIdA);
  const bOnly = await storage.getProjects(cfgIdB);

  // Tenant A sees the A-project but not the B-project, and vice versa.
  assert.ok(aOnly.some((p) => p.id === projectAId), 'Tenant A should see its own project');
  assert.ok(!aOnly.some((p) => p.id === projectBId), 'Tenant A must NOT see Tenant B\'s project');

  assert.ok(bOnly.some((p) => p.id === projectBId), 'Tenant B should see its own project');
  assert.ok(!bOnly.some((p) => p.id === projectAId), 'Tenant B must NOT see Tenant A\'s project');
});

test('storage.getProject(id, configId) refuses to return cross-tenant rows', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set');
    return;
  }

  // A project owned by tenant A is invisible when scoped to tenant B.
  const crossTenant = await storage.getProject(projectAId, cfgIdB);
  assert.equal(crossTenant, undefined, 'cross-tenant lookup must return undefined');

  // Same id, scoped to its real tenant, returns the row.
  const sameTenant = await storage.getProject(projectAId, cfgIdA);
  assert.ok(sameTenant, 'same-tenant lookup must return the row');
  assert.equal(sameTenant!.id, projectAId);
});

test('storage.updateInterventionStatus(id, status, _, configId) rejects cross-tenant mutations', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set');
    return;
  }

  // Tenant B tries to approve an intervention that belongs to tenant A.
  // The storage layer must throw rather than silently mutate the cross-tenant row.
  await assert.rejects(
    () => storage.updateInterventionStatus(interventionAId, 'approved', undefined, cfgIdB),
    /not found in active tenant/i,
    'cross-tenant mutation must throw',
  );

  // The intervention should still be pending in tenant A.
  const [stillPending] = await db
    .select()
    .from(interventions)
    .where(eq(interventions.id, interventionAId));
  assert.equal(stillPending.status, 'pending', 'cross-tenant mutation must not have leaked through');

  // Same-tenant update succeeds and flips status.
  const updated = await storage.updateInterventionStatus(interventionAId, 'approved', undefined, cfgIdA);
  assert.equal(updated.status, 'approved');
});

test('dashboard layouts and conversations are isolated across tenants', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set');
    return;
  }

  const userId = `user-${tag}`;

  // A layout owned by tenant A and a layout owned by tenant B, same userId.
  // The userId-scoped read for tenant B must NOT return tenant A's layout.
  const layoutA = await storage.createDashboardLayout(
    {
      userId,
      name: `A layout ${tag}`,
      spec: { sections: [], title: 'A', intent: 'a' } as any,
      pinned: true,
      isDefaultTemplate: false,
    },
    cfgIdA,
  );
  const layoutB = await storage.createDashboardLayout(
    {
      userId,
      name: `B layout ${tag}`,
      spec: { sections: [], title: 'B', intent: 'b' } as any,
      pinned: true,
      isDefaultTemplate: false,
    },
    cfgIdB,
  );

  try {
    const seenByA = await storage.listDashboardLayouts(userId, undefined, cfgIdA);
    const seenByB = await storage.listDashboardLayouts(userId, undefined, cfgIdB);
    assert.ok(seenByA.some((l) => l.id === layoutA.id), 'tenant A sees its own layout');
    assert.ok(!seenByA.some((l) => l.id === layoutB.id), 'tenant A must NOT see tenant B layout');
    assert.ok(seenByB.some((l) => l.id === layoutB.id), 'tenant B sees its own layout');
    assert.ok(!seenByB.some((l) => l.id === layoutA.id), 'tenant B must NOT see tenant A layout');

    // Direct fetch of A's layout id while scoped to B must return undefined.
    const cross = await storage.getDashboardLayout(layoutA.id, userId, cfgIdB);
    assert.equal(cross, undefined, 'cross-tenant layout fetch must return undefined');

    // Conversations: same shape — same userId, two tenants, no leakage.
    const convA = await storage.createConversation({ userId, title: `A conv ${tag}` }, cfgIdA);
    const convB = await storage.createConversation({ userId, title: `B conv ${tag}` }, cfgIdB);
    try {
      const convsByA = await storage.listConversations(userId, 50, cfgIdA);
      const convsByB = await storage.listConversations(userId, 50, cfgIdB);
      assert.ok(convsByA.some((c) => c.id === convA.id), 'tenant A sees its conv');
      assert.ok(!convsByA.some((c) => c.id === convB.id), 'tenant A must NOT see tenant B conv');
      assert.ok(convsByB.some((c) => c.id === convB.id), 'tenant B sees its conv');
      assert.ok(!convsByB.some((c) => c.id === convA.id), 'tenant B must NOT see tenant A conv');
    } finally {
      await storage.deleteConversation(convA.id, userId, cfgIdA).catch(() => {});
      await storage.deleteConversation(convB.id, userId, cfgIdB).catch(() => {});
    }
  } finally {
    await storage.deleteDashboardLayout(layoutA.id, userId, cfgIdA).catch(() => {});
    await storage.deleteDashboardLayout(layoutB.id, userId, cfgIdB).catch(() => {});
  }
});
