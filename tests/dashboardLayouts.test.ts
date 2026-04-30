// Task #108 — schema regression for the agent-composed dashboard system.
//
// We exercise three things without booting the server / opening the DB:
//   1. The client/server mirrored `componentSpecSchema` accepts every new
//      component type (DataTable, Timeline, ComparisonGrid, FunnelChart,
//      ProjectCard) and still accepts the original ones.
//   2. The `layoutSpecSchema` round-trips the same multi-section LayoutSpec
//      that the agent endpoint returns and the LayoutSurface renders.
//   3. The Drizzle `insertDashboardLayoutSchema` accepts a valid row and
//      rejects shapes the REST endpoints would otherwise persist.
//
// These tests guard against silent shape-drift between the agent prompt
// (server/agentTools.ts), the client mirror (componentSpec.ts), and the
// persisted DB row — the three places the same JSON has to look the same.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  componentSpecSchema,
  layoutSpecSchema,
  COMPONENT_REGISTRY,
} from '../client/src/components/agent-first/componentSpec.ts';
import { insertDashboardLayoutSchema } from '../shared/schema.ts';

// ─── componentSpecSchema ────────────────────────────────────────────────────

test('componentSpecSchema accepts every block kind in the registry', () => {
  const parsed = componentSpecSchema.parse({
    intent: 'Demo every block',
    blocks: [
      { component: 'KpiTile', label: 'Spend', value: '€1M' },
      {
        component: 'BarChart',
        title: 'By portfolio',
        series: [
          { label: 'A', value: 10 },
          { label: 'B', value: 20 },
        ],
      },
      {
        component: 'LineChart',
        title: 'Burndown',
        series: [
          { label: 'Q1', value: 100 },
          { label: 'Q2', value: 80 },
        ],
      },
      { component: 'AlertList', title: 'Risks', items: [{ title: 'A', severity: 'high' }] },
      { component: 'CommentaryBlock', body: 'All good.' },
      {
        component: 'RecommendationList',
        title: 'Next',
        items: [{ title: 'Rebalance', rationale: 'Spend↑', priority: 'high' }],
      },
      {
        component: 'DataTable',
        title: 'Top NPV',
        columns: ['Project', 'NPV'],
        rows: [['Vie', '€12M']],
      },
      {
        component: 'Timeline',
        title: 'Milestones',
        items: [{ date: '2026-Q3', title: 'Pilot', status: 'in-progress' }],
      },
      {
        component: 'ComparisonGrid',
        title: 'Plan vs actual',
        leftLabel: 'Plan',
        rightLabel: 'Actual',
        rows: [{ left: '€1M', right: '€1.1M' }],
      },
      {
        component: 'FunnelChart',
        title: 'Pipeline',
        stages: [
          { label: 'Identified', value: 10 },
          { label: 'Realised', value: 3 },
        ],
      },
      {
        component: 'ProjectCard',
        name: 'Vie épargne',
        status: 'on-track',
        progressPct: 50,
      },
    ],
  });

  // Each registry entry must be represented at least once in the parsed blocks.
  const seen = new Set(parsed.blocks.map((b) => b.component));
  for (const kind of COMPONENT_REGISTRY) {
    assert.ok(seen.has(kind), `missing block kind in parse: ${kind}`);
  }
});

test('componentSpecSchema rejects unknown component kinds', () => {
  assert.throws(() =>
    componentSpecSchema.parse({
      intent: 'bad',
      blocks: [{ component: 'NotAComponent', whatever: 1 } as never],
    }),
  );
});

test('componentSpecSchema enforces 1..12 blocks', () => {
  // 0 blocks → fails
  assert.throws(() => componentSpecSchema.parse({ intent: 'demo', blocks: [] }));
  // 13 blocks → fails
  const tooMany = Array.from({ length: 13 }, () => ({
    component: 'KpiTile' as const,
    label: 'L',
    value: 'V',
  }));
  assert.throws(() => componentSpecSchema.parse({ intent: 'demo', blocks: tooMany }));
  // 12 blocks → ok
  const exactly12 = Array.from({ length: 12 }, () => ({
    component: 'KpiTile' as const,
    label: 'L',
    value: 'V',
  }));
  const ok = componentSpecSchema.parse({ intent: 'demo', blocks: exactly12 });
  assert.equal(ok.blocks.length, 12);
});

// ─── layoutSpecSchema ────────────────────────────────────────────────────────

const validLayoutSpec = {
  title: 'France L&S — quarterly review',
  intent: 'France L&S quarterly review',
  sections: [
    {
      id: 'overview',
      title: 'Overview',
      width: 'full' as const,
      blocks: [{ component: 'KpiTile' as const, label: 'Spend', value: '€19.8M' }],
    },
    {
      id: 'top',
      title: 'Top initiatives',
      width: 'half' as const,
      blocks: [
        {
          component: 'DataTable' as const,
          title: 'Top NPV',
          columns: ['Project', 'NPV'],
          rows: [['Vie', '€12M']],
        },
      ],
    },
    {
      id: 'milestones',
      title: 'Milestones',
      width: 'half' as const,
      blocks: [
        {
          component: 'Timeline' as const,
          title: 'Q3',
          items: [{ date: '2026-Q3', title: 'Pilot', status: 'in-progress' as const }],
        },
      ],
    },
  ],
};

test('layoutSpecSchema round-trips a multi-section LayoutSpec', () => {
  const parsed = layoutSpecSchema.parse(validLayoutSpec);
  assert.equal(parsed.title, validLayoutSpec.title);
  assert.equal(parsed.sections.length, 3);
  assert.equal(parsed.sections[0].width, 'full');
  assert.equal(parsed.sections[1].width, 'half');
  assert.equal(parsed.sections[1].blocks[0].component, 'DataTable');
});

test('layoutSpecSchema requires at least one section', () => {
  assert.throws(() => layoutSpecSchema.parse({ ...validLayoutSpec, sections: [] }));
});

test('layoutSpecSchema rejects sections without ids or blocks', () => {
  assert.throws(() =>
    layoutSpecSchema.parse({
      ...validLayoutSpec,
      sections: [{ id: '', title: 't', width: 'full', blocks: validLayoutSpec.sections[0].blocks }],
    }),
  );
  assert.throws(() =>
    layoutSpecSchema.parse({
      ...validLayoutSpec,
      sections: [{ id: 's', title: 't', width: 'full', blocks: [] }],
    }),
  );
});

test('layoutSpecSchema defaults width to full when omitted', () => {
  const parsed = layoutSpecSchema.parse({
    ...validLayoutSpec,
    sections: [
      {
        id: 'a',
        title: 'A',
        blocks: [{ component: 'KpiTile' as const, label: 'L', value: 'V' }],
        // width intentionally omitted
      },
    ],
  });
  assert.equal(parsed.sections[0].width, 'full');
});

// ─── insertDashboardLayoutSchema (Drizzle) ──────────────────────────────────

test('insertDashboardLayoutSchema accepts a valid row', () => {
  const parsed = insertDashboardLayoutSchema.parse({
    configId: 'cfg-axa',
    userId: 'user-123',
    name: 'My France L&S quarterly',
    spec: validLayoutSpec,
    pinned: true,
  });
  assert.equal(parsed.name, 'My France L&S quarterly');
  assert.equal(parsed.pinned, true);
});

test('insertDashboardLayoutSchema requires configId/userId/name/spec', () => {
  // missing configId
  assert.throws(() =>
    insertDashboardLayoutSchema.parse({
      userId: 'u',
      name: 'n',
      spec: validLayoutSpec,
    } as never),
  );
  // missing userId
  assert.throws(() =>
    insertDashboardLayoutSchema.parse({
      configId: 'c',
      name: 'n',
      spec: validLayoutSpec,
    } as never),
  );
  // missing name
  assert.throws(() =>
    insertDashboardLayoutSchema.parse({
      configId: 'c',
      userId: 'u',
      spec: validLayoutSpec,
    } as never),
  );
  // missing spec
  assert.throws(() =>
    insertDashboardLayoutSchema.parse({
      configId: 'c',
      userId: 'u',
      name: 'n',
    } as never),
  );
});
