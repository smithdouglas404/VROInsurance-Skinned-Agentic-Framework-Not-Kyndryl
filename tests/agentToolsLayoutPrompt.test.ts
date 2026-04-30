import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import {
  buildUserLayoutPreferencesContext,
  summarizeLayoutSpecForPrompt,
} from '../server/agentTools.ts';
import { db } from '../server/db.ts';
import { getActiveConfigId } from '../server/storage.ts';
import { dashboardLayouts } from '../shared/schema.ts';
import { inArray } from 'drizzle-orm';

const dbAvailable = Boolean(process.env.DATABASE_URL);
const tag = `test-${randomUUID()}`;
const callerUserId = `caller-${tag}`;
const otherUserId = `other-${tag}`;
const seededUserIds = [callerUserId, otherUserId];

// IDs of the rows seeded by the before() hook — populated once and shared
// across the DB-backed tests so they don't depend on test order.
let newestId = '';

// Build a tiny but realistic LayoutSpec-shaped payload. We don't bother
// validating against layoutSpecSchema here because the prompt builder only
// reads structural fields and storage stores spec as opaque JSON.
function makeSpec(intent: string, sectionTitles: string[]) {
  return {
    title: intent,
    intent,
    sections: sectionTitles.map((t, i) => ({
      id: `sec-${i}`,
      title: t,
      width: 'full' as const,
      blocks: [{ component: 'KpiTile', label: t, value: String(i + 1) }],
    })),
  };
}

before(async () => {
  if (!dbAvailable) return;
  const cfgId = await getActiveConfigId();

  // Seed a deliberate mix:
  //   caller: 3 pinned (different updatedAt → ordering matters) + 1 unpinned
  //   other : 1 pinned (cross-user → must NOT leak)
  // updatedAt is set explicitly so storage's `desc(updatedAt)` ordering is
  // deterministic (no race on defaultNow()).
  const t0 = new Date('2026-01-01T00:00:00Z');
  const t1 = new Date('2026-01-02T00:00:00Z');
  const t2 = new Date('2026-01-03T00:00:00Z');

  const inserted = await db
    .insert(dashboardLayouts)
    .values([
      {
        configId: cfgId,
        userId: callerUserId,
        name: 'Pinned Oldest',
        spec: makeSpec('quarterly review', ['Overview', 'Initiatives']),
        pinned: true,
        createdAt: t0,
        updatedAt: t0,
      },
      {
        configId: cfgId,
        userId: callerUserId,
        name: 'Pinned Middle',
        spec: makeSpec('weekly standup', ['Top KPIs']),
        pinned: true,
        createdAt: t1,
        updatedAt: t1,
      },
      {
        configId: cfgId,
        userId: callerUserId,
        name: 'Pinned Newest',
        spec: makeSpec('monthly board pack', ['Spend', 'Risks']),
        pinned: true,
        createdAt: t2,
        updatedAt: t2,
      },
      {
        configId: cfgId,
        userId: callerUserId,
        name: 'Unpinned Sketch',
        spec: makeSpec('scratch', ['One-off']),
        pinned: false,
        createdAt: t2,
        updatedAt: t2,
      },
      {
        configId: cfgId,
        userId: otherUserId,
        name: 'Other User Pinned',
        spec: makeSpec('SECRET-other-user', ['Confidential']),
        pinned: true,
        createdAt: t2,
        updatedAt: t2,
      },
    ])
    .returning({ id: dashboardLayouts.id, name: dashboardLayouts.name });

  newestId = inserted.find((r) => r.name === 'Pinned Newest')!.id;
});

after(async () => {
  if (!dbAvailable) return;
  // Belt-and-suspenders cleanup: scope to just the synthetic users this file
  // seeded so we never touch real tenant data even if the test crashed.
  await db
    .delete(dashboardLayouts)
    .where(inArray(dashboardLayouts.userId, seededUserIds));
});

// ─── summarizeLayoutSpecForPrompt — pure function, no DB ───────────────────

test('summarizeLayoutSpecForPrompt returns empty string for null/undefined/non-object', () => {
  assert.equal(summarizeLayoutSpecForPrompt(null), '');
  assert.equal(summarizeLayoutSpecForPrompt(undefined), '');
  assert.equal(summarizeLayoutSpecForPrompt('not an object'), '');
  assert.equal(summarizeLayoutSpecForPrompt(42), '');
});

test('summarizeLayoutSpecForPrompt handles spec with no sections array', () => {
  // Spec object exists but has no sections — function should still emit a
  // header (intent + sections count) without throwing.
  const out = summarizeLayoutSpecForPrompt({ intent: 'just a thought' });
  assert.match(out, /intent: just a thought/);
  assert.match(out, /sections \(0\):/);
});

test('summarizeLayoutSpecForPrompt is defensive against malformed sections', () => {
  // sections is an array but each entry is malformed in a different way:
  //  - missing id      → falls back to '?'
  //  - missing title   → empty title quoted as ""
  //  - blocks not array → 0 blocks reported
  //  - blocks contain entries with no `component` key → filtered out
  const out = summarizeLayoutSpecForPrompt({
    intent: 'mixed',
    sections: [
      // missing id
      { title: 'No id', width: 'full', blocks: [{ component: 'KpiTile' }] },
      // missing title, blocks not an array
      { id: 's2', width: 'full', blocks: 'oops' },
      // blocks with non-string component
      {
        id: 's3',
        title: 'Bad blocks',
        width: 'full',
        blocks: [{ notAComponent: 'x' }, { component: 42 }, { component: 'BarChart' }],
      },
    ],
  });
  assert.match(out, /id=\?/, 'missing id renders as ?');
  assert.match(out, /id=s2, 0 blocks: —/, 'non-array blocks treated as zero');
  assert.match(out, /""/, 'missing title renders as empty string');
  // Only the valid `BarChart` component should survive the filter on s3.
  assert.match(out, /id=s3, 1 block: BarChart/);
});

test('summarizeLayoutSpecForPrompt caps at 12 sections and 6 blocks per section', () => {
  const sections = Array.from({ length: 20 }, (_, i) => ({
    id: `sec-${i}`,
    title: `Section ${i}`,
    width: 'full' as const,
    blocks: Array.from({ length: 10 }, (_, j) => ({ component: `Comp${j}` })),
  }));
  const out = summarizeLayoutSpecForPrompt({ intent: 'huge', sections });

  // Header should report the *real* count (20), not the truncated one.
  assert.match(out, /sections \(20\):/);

  // Only the first 12 section ids should be present in the body.
  for (let i = 0; i < 12; i++) {
    assert.ok(out.includes(`id=sec-${i},`), `missing sec-${i}`);
  }
  for (let i = 12; i < 20; i++) {
    assert.ok(!out.includes(`id=sec-${i},`), `unexpected sec-${i}`);
  }

  // Each rendered section must list at most 6 blocks (Comp0..Comp5) and never
  // Comp6+. We check the first section's body line.
  const firstSecLine = out.split('\n').find((l) => l.includes('id=sec-0,'));
  assert.ok(firstSecLine, 'first section line present');
  assert.match(firstSecLine!, /6 blocks: Comp0, Comp1, Comp2, Comp3, Comp4, Comp5/);
  assert.ok(!firstSecLine!.includes('Comp6'));
});

test('summarizeLayoutSpecForPrompt marks half-width sections', () => {
  const out = summarizeLayoutSpecForPrompt({
    intent: 'mixed widths',
    sections: [
      { id: 'a', title: 'A', width: 'full', blocks: [{ component: 'KpiTile' }] },
      { id: 'b', title: 'B', width: 'half', blocks: [{ component: 'KpiTile' }] },
    ],
  });
  // Half marker is appended after the closing paren; full-width gets nothing.
  const aLine = out.split('\n').find((l) => l.includes('id=a,'));
  const bLine = out.split('\n').find((l) => l.includes('id=b,'));
  assert.ok(aLine && !aLine.includes('[half]'));
  assert.ok(bLine && bLine.endsWith('[half]'));
});

// ─── buildUserLayoutPreferencesContext — DB-backed ────────────────────────
// Rows are seeded once in the before() hook above. Each test below is
// self-contained in the sense that it does not assume any other test ran
// first — it relies only on the before() fixture.

test('buildUserLayoutPreferencesContext: caller-only, pinned-first, excludeId, char budget', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set; skipping live preferences-context test');
    return;
  }

  // (a) Only the caller's layouts appear. Cross-user pinned layout must not
  //     leak through scoping.
  const out = await buildUserLayoutPreferencesContext(callerUserId);
  assert.ok(out.length > 0, 'context should be non-empty when caller has pinned layouts');
  assert.ok(!out.includes('SECRET-other-user'), 'other user content must not leak');
  assert.ok(!out.includes('Other User Pinned'));
  // Unpinned layouts of the caller must also be absent — pinning is the
  // explicit signal of taste the function relies on.
  assert.ok(!out.includes('Unpinned Sketch'));
  assert.ok(!out.includes('One-off'));

  // (b) Pinned-first ordering preserved. With pinnedOnly: true, storage
  //     returns rows ordered by `desc(updatedAt)` — so Newest, Middle, Oldest.
  //     We check the order by finding the index of each name in the output.
  const idxNewest = out.indexOf('"Pinned Newest"');
  const idxMiddle = out.indexOf('"Pinned Middle"');
  const idxOldest = out.indexOf('"Pinned Oldest"');
  assert.ok(idxNewest >= 0 && idxMiddle >= 0 && idxOldest >= 0, 'all pinned names appear');
  assert.ok(idxNewest < idxMiddle, 'newest comes before middle');
  assert.ok(idxMiddle < idxOldest, 'middle comes before oldest');

  // (c) excludeId arm filters out the active template. Re-run with the
  //     newest pinned layout's id excluded — it must vanish from the output
  //     while the other two remain.
  const outExcluded = await buildUserLayoutPreferencesContext(callerUserId, {
    excludeId: newestId,
  });
  assert.ok(!outExcluded.includes('"Pinned Newest"'), 'excluded layout removed');
  assert.ok(!outExcluded.includes('monthly board pack'), 'its intent removed too');
  assert.ok(outExcluded.includes('"Pinned Middle"'), 'sibling still present');
  assert.ok(outExcluded.includes('"Pinned Oldest"'), 'sibling still present');

  // (d) Character budget. With the default limit=5 and modest layouts, the
  //     prompt should comfortably fit under 4 KB. This is a regression
  //     guard: if someone starts dumping spec payloads (numbers, labels)
  //     into the prompt, this assertion will trip long before it bloats the
  //     real model context.
  assert.ok(out.length < 4000, `prompt budget exceeded: ${out.length} chars`);

  // Sanity check on the structural envelope — the prompt-injection guard
  // delimiters and reference-data framing must be present.
  assert.match(out, /USER DASHBOARD PREFERENCES/);
  assert.match(out, /<user_pinned_layouts>/);
  assert.match(out, /<\/user_pinned_layouts>/);
  assert.match(out, /REFERENCE DATA/);
});

test('buildUserLayoutPreferencesContext returns empty string when caller has no pinned layouts', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set; skipping live preferences-context test');
    return;
  }
  // A fresh user id with nothing seeded → empty context, never throws.
  const ghostUser = `ghost-${randomUUID()}`;
  const out = await buildUserLayoutPreferencesContext(ghostUser);
  assert.equal(out, '');
});

test('buildUserLayoutPreferencesContext respects custom limit', async (t) => {
  if (!dbAvailable) {
    t.skip('DATABASE_URL not set; skipping live preferences-context test');
    return;
  }
  // Uses the rows seeded in before(). With limit=1 only the most recently
  // updated pinned layout should appear.
  const out = await buildUserLayoutPreferencesContext(callerUserId, { limit: 1 });
  assert.ok(out.includes('"Pinned Newest"'));
  assert.ok(!out.includes('"Pinned Middle"'));
  assert.ok(!out.includes('"Pinned Oldest"'));
  assert.match(out, /1 of this user's PINNED layout\b/);
});
