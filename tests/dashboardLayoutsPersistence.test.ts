import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { db } from '../server/db.ts';
import { dashboardLayouts } from '../shared/schema.ts';
import { storage } from '../server/storage.ts';
import { and, eq } from 'drizzle-orm';
import {
  layoutSpecSchema,
  type LayoutSpec,
} from '../client/src/components/agent-first/componentSpec.ts';
import {
  moveBlockInSpec,
  removeBlockInSpec,
  resizeBlockInSpec,
} from '../client/src/components/agent-first/layoutSpecMutations.ts';

const dbAvailable = Boolean(process.env.DATABASE_URL);
const tag = `test-${randomUUID()}`;
const testConfigId = `cfg-${tag}`;
const testUserId = `user-${tag}`;
const defaultInvariantUserId = `user-default-${randomUUID()}`;

const seedSpec: LayoutSpec = layoutSpecSchema.parse({
  title: 'Persistence round-trip',
  intent: 'Persist, fetch, mutate, fetch again',
  sections: [
    {
      id: 'main',
      title: 'Main',
      width: 'full',
      blocks: [
        { component: 'KpiTile', label: 'A', value: '1' },
        { component: 'KpiTile', label: 'B', value: '2' },
        { component: 'KpiTile', label: 'C', value: '3' },
      ],
    },
  ],
});

after(async () => {
  if (!dbAvailable) return;
  // Belt-and-suspenders cleanup in case the test failed mid-flight.
  await db.delete(dashboardLayouts).where(eq(dashboardLayouts.userId, testUserId));
  await db.delete(dashboardLayouts).where(eq(dashboardLayouts.userId, defaultInvariantUserId));
});

test('persistence round-trip: store → fetch → mutate → fetch → delete', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set; skipping live persistence test');
    return;
  }

  // 1. STORE
  const [created] = await db
    .insert(dashboardLayouts)
    .values({
      configId: testConfigId,
      userId: testUserId,
      name: 'Round-trip layout',
      spec: seedSpec,
      pinned: false,
    })
    .returning();
  assert.ok(created.id, 'created row should have an id');
  assert.equal(created.name, 'Round-trip layout');

  // 2. FETCH — confirms the spec JSON column round-trips losslessly.
  const [fetched] = await db
    .select()
    .from(dashboardLayouts)
    .where(
      and(
        eq(dashboardLayouts.id, created.id),
        eq(dashboardLayouts.userId, testUserId),
        eq(dashboardLayouts.configId, testConfigId),
      ),
    );
  assert.ok(fetched, 'fetched row exists');
  const fetchedSpec = layoutSpecSchema.parse(fetched.spec);
  assert.deepEqual(
    fetchedSpec.sections[0].blocks.map((b) => (b as any).label),
    ['A', 'B', 'C'],
    'spec persisted with original block order',
  );

  // 3. MUTATE — same helpers the UI uses: reorder, resize, remove.
  let next = moveBlockInSpec(fetchedSpec, 0, 0, 2); // A,B,C → B,C,A
  next = resizeBlockInSpec(next, 0, 0, { colSpan: 2 }); // B becomes wide
  next = removeBlockInSpec(next, 0, 2); // drop A → B,C
  // Validate the mutated spec — same schema the PATCH endpoint validates.
  const patchedSpec = layoutSpecSchema.parse(next);

  // 4. PERSIST PATCH — same SQL the storage.updateDashboardLayout method runs.
  const [updated] = await db
    .update(dashboardLayouts)
    .set({ spec: patchedSpec, pinned: true, updatedAt: new Date() })
    .where(
      and(
        eq(dashboardLayouts.id, created.id),
        eq(dashboardLayouts.userId, testUserId),
        eq(dashboardLayouts.configId, testConfigId),
      ),
    )
    .returning();
  assert.equal(updated.pinned, true);

  // 5. FETCH AGAIN — confirms the mutation was persisted, not just held in
  //    application memory. This is the round-trip guarantee the reviewer asked
  //    for: a mutation that survives a fresh DB read.
  const [refetched] = await db
    .select()
    .from(dashboardLayouts)
    .where(eq(dashboardLayouts.id, created.id));
  const refetchedSpec = layoutSpecSchema.parse(refetched.spec);
  assert.deepEqual(
    refetchedSpec.sections[0].blocks.map((b) => (b as any).label),
    ['B', 'C'],
    'reorder + remove survived round-trip through Postgres',
  );
  assert.equal(
    (refetchedSpec.sections[0].blocks[0] as any).layout?.colSpan,
    2,
    'resize survived round-trip — widget-level grid placement is persisted',
  );

  // 6. DELETE — confirms the saved-mode "Delete dashboard" button works at
  //    the SQL layer.
  const deleted = await db
    .delete(dashboardLayouts)
    .where(eq(dashboardLayouts.id, created.id))
    .returning({ id: dashboardLayouts.id });
  assert.equal(deleted.length, 1);

  // 7. FETCH ABSENT — confirms deletion is final.
  const [gone] = await db
    .select()
    .from(dashboardLayouts)
    .where(eq(dashboardLayouts.id, created.id));
  assert.equal(gone, undefined, 'deleted row should not be fetchable');
});

test('blockLayoutSchema accepts colSpan / rowSpan and round-trips through layoutSpecSchema', () => {
  const spec = layoutSpecSchema.parse({
    title: 'Layout with widget placement',
    intent: 'widget-level grid placement',
    sections: [
      {
        id: 'mix',
        title: 'Mix',
        width: 'full',
        blocks: [
          { component: 'KpiTile', label: 'Wide', value: 'X', layout: { colSpan: 2 } },
          { component: 'KpiTile', label: 'Tall', value: 'Y', layout: { rowSpan: 2 } },
          { component: 'KpiTile', label: 'Default', value: 'Z' },
        ],
      },
    ],
  });
  const block0 = spec.sections[0].blocks[0] as { layout?: { colSpan?: 1 | 2 } };
  const block1 = spec.sections[0].blocks[1] as { layout?: { rowSpan?: 1 | 2 } };
  assert.equal(block0.layout?.colSpan, 2);
  assert.equal(block1.layout?.rowSpan, 2);
});

test('storage enforces single-default-template invariant per (configId, userId)', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set; skipping live persistence test');
    return;
  }

  const a = await storage.createDashboardLayout({
    userId: defaultInvariantUserId,
    name: 'Layout A',
    spec: seedSpec,
    pinned: false,
    isDefaultTemplate: true,
  });
  const b = await storage.createDashboardLayout({
    userId: defaultInvariantUserId,
    name: 'Layout B',
    spec: seedSpec,
    pinned: false,
    isDefaultTemplate: true,
  });
  const c = await storage.createDashboardLayout({
    userId: defaultInvariantUserId,
    name: 'Layout C',
    spec: seedSpec,
    pinned: false,
    isDefaultTemplate: false,
  });

  const defaultRow = await storage.getDefaultDashboardLayout(defaultInvariantUserId);
  assert.equal(defaultRow?.id, b.id, 'most recent isDefaultTemplate=true wins');

  const aRefetched = await storage.getDashboardLayout(a.id, defaultInvariantUserId);
  const cRefetched = await storage.getDashboardLayout(c.id, defaultInvariantUserId);
  assert.equal(aRefetched?.isDefaultTemplate, false, 'A demoted when B claimed default');
  assert.equal(cRefetched?.isDefaultTemplate, false, 'C was never the default');

  await storage.updateDashboardLayout(c.id, defaultInvariantUserId, { isDefaultTemplate: true });
  const defaultAfterPromotion = await storage.getDefaultDashboardLayout(defaultInvariantUserId);
  assert.equal(defaultAfterPromotion?.id, c.id, 'C wins after promotion');
  const bRefetched = await storage.getDashboardLayout(b.id, defaultInvariantUserId);
  assert.equal(bRefetched?.isDefaultTemplate, false, 'B was demoted when C was promoted');

  await storage.updateDashboardLayout(c.id, defaultInvariantUserId, { isDefaultTemplate: false });
  const defaultCleared = await storage.getDefaultDashboardLayout(defaultInvariantUserId);
  assert.equal(defaultCleared, undefined, 'no default after explicit clear');

  const allRows = await db
    .select()
    .from(dashboardLayouts)
    .where(eq(dashboardLayouts.userId, defaultInvariantUserId));
  const defaults = allRows.filter((r) => r.isDefaultTemplate);
  assert.ok(defaults.length <= 1, `expected ≤1 default row, got ${defaults.length}`);
});

test('updateDashboardLayout: PATCH to a stale id does NOT demote the existing default', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set; skipping live persistence test');
    return;
  }
  const stalePatchUserId = `user-stale-${randomUUID()}`;
  try {
    const real = await storage.createDashboardLayout({
      userId: stalePatchUserId,
      name: 'Real default',
      spec: seedSpec,
      pinned: false,
      isDefaultTemplate: true,
    });
    assert.equal(
      (await storage.getDefaultDashboardLayout(stalePatchUserId))?.id,
      real.id,
      'precondition: real layout is the current default',
    );

    const result = await storage.updateDashboardLayout(
      randomUUID(),
      stalePatchUserId,
      { isDefaultTemplate: true },
    );
    assert.equal(result, undefined, 'stale id returns undefined (→ route 404)');

    const stillDefault = await storage.getDefaultDashboardLayout(stalePatchUserId);
    assert.equal(
      stillDefault?.id,
      real.id,
      'existing default survives a failed PATCH to a stale id',
    );

    const someoneElse = `user-other-${randomUUID()}`;
    const crossUserResult = await storage.updateDashboardLayout(
      real.id,
      someoneElse,
      { isDefaultTemplate: true },
    );
    assert.equal(crossUserResult, undefined, 'wrong-user PATCH returns undefined');
    const stillDefaultAfterCrossUser = await storage.getDefaultDashboardLayout(stalePatchUserId);
    assert.equal(
      stillDefaultAfterCrossUser?.id,
      real.id,
      'existing default survives a wrong-user PATCH',
    );
  } finally {
    await db.delete(dashboardLayouts).where(eq(dashboardLayouts.userId, stalePatchUserId));
  }
});

test('blockLayoutSchema rejects out-of-range spans', () => {
  assert.throws(() =>
    layoutSpecSchema.parse({
      title: 'Bad span',
      intent: 'rejects bad spans',
      sections: [
        {
          id: 's',
          title: 'S',
          width: 'full',
          blocks: [
            { component: 'KpiTile', label: 'L', value: 'V', layout: { colSpan: 3 as never } },
          ],
        },
      ],
    }),
  );
});
