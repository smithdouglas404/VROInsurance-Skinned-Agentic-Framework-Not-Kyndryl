// Integration tests for the white-label EXECUTOR (`applyWhiteLabel`).
//
// `validateResearchDataPreApply` is the gatekeeper (covered by
// preApplyValidation.test.ts). `applyWhiteLabel` is the executor: it
// physically purges every config-scoped dashboard table for a tenant and
// rebuilds them from the research blob. A regression here would empty a
// LIVE tenant's dashboard even though the gatekeeper said the input was
// clean — the worst-case data-loss path in the white-label flow.
//
// We exercise four invariants against a real Postgres instance, each
// scoped to a unique configId so the tests cannot collide with the dev
// tenant or with each other:
//
//   1. PURGE COVERAGE — for every config-scoped dashboard table, the
//      rows present after the FIRST apply are gone after the SECOND
//      apply (we snapshot every row id by table and assert none survive).
//   2. FIELD MAPPING — each research field lands on the correct DB row:
//      executive trio, headcount, division name/ceo/color/revenue,
//      KPIs/OKRs/risks per division, project status/budget/priority,
//      features per project, portfolios, strategic themes, alerts, vroMetrics.
//   3. ATOMIC ROLLBACK — a mid-flight insert failure rolls back the purge
//      so a half-empty dashboard cannot be left behind. We force the
//      failure with a NOT-NULL violation on `division_kpis.name` and
//      verify the original tenant data is still intact.
//   4. TENANT DELETION — `deleteWhiteLabelConfig` runs the same purge as
//      re-apply, so deleting a tenant leaves zero `business_cases` (and
//      every other config-scoped) rows behind for that configId.
//
// Cleanup: every config created here is recorded and torn down in `after`.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';

import { db, pool } from '../server/db.ts';
import {
  whiteLabelConfigs,
  companyOverview,
  divisions,
  divisionKpis,
  divisionOkrs,
  divisionRisks,
  projects as projectsTable,
  features,
  stories,
  tasks,
  milestones,
  resources,
  projectFinancials,
  projectMetrics as projectMetricsTable,
  portfolios as portfoliosTable,
  valueStreams,
  arts,
  teams,
  strategicThemes,
  alerts,
  benchmarks,
  notifications,
  vroMetrics,
  agentTaskQueue,
  agentActivityLog,
  agentMemory,
  climateMetrics,
  interventions,
  okrs as okrsTable,
  keyResults as keyResultsTable,
  businessCases,
  enterpriseRisks,
  enterpriseRiskCategories,
  risks,
  capabilities,
  dependencies,
  sprints,
  programIncrements,
  epics,
  uploadedDocumentFiles,
  services,
  serviceDependencies,
  incidents,
  deployGates,
  agentMessages,
} from '../shared/schema.ts';
import {
  applyWhiteLabel,
  deleteWhiteLabelConfig,
  type ResearchResult,
  type DivisionData,
} from '../server/whiteLabelWizard.ts';
import { ensureTenantDeliveryCompleteness } from '../server/tenantDeliveryCompleteness.ts';

// ---------------------------------------------------------------------------
// Typed helpers
// ---------------------------------------------------------------------------

// Every config-scoped table we look at in this file has the same minimum
// shape: a varchar `id` PK and a `config_id` text column. We constrain the
// generic so we can pass any of them to count/snapshot helpers without
// resorting to `any`.
type ConfigScopedTable = PgTable & {
  id: { name: string };
  configId: { name: string };
};

async function countRows(table: ConfigScopedTable, configId: string): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(table)
    .where(eq(table.configId, configId));
  return rows[0]?.n ?? 0;
}

async function snapshotIds(table: ConfigScopedTable, configId: string): Promise<string[]> {
  const rows = await db
    .select({ id: table.id })
    .from(table)
    .where(eq(table.configId, configId));
  return rows.map(r => r.id as string);
}

async function existingIds(
  table: ConfigScopedTable,
  configId: string,
  candidateIds: string[],
): Promise<string[]> {
  if (candidateIds.length === 0) return [];
  const rows = await db
    .select({ id: table.id })
    .from(table)
    .where(sql`${table.configId} = ${configId} AND ${table.id} IN ${candidateIds}`);
  return rows.map(r => r.id as string);
}

// `agentMemory` rows store configId inside the `metadata` JSON blob, not in
// a `configId` column, so they need a LIKE filter (matching the purge in
// `whiteLabelWizard.ts`). We expose helpers that mirror the ones above.
function agentMemoryLikePattern(configId: string): string {
  return `%"configId":"${configId}"%`;
}
async function snapshotAgentMemoryIds(configId: string): Promise<string[]> {
  const rows = await db
    .select({ id: agentMemory.id })
    .from(agentMemory)
    .where(sql`${agentMemory.metadata}::text LIKE ${agentMemoryLikePattern(configId)}`);
  return rows.map(r => r.id);
}

// Unique per-run namespace prefix — keeps tests isolated from each other
// AND from the dev tenant. Length > 15 chars so the wizard's "stale
// company-prefix" cleanup (LOWER(name) LIKE prefix%) cannot match unrelated
// configs.
const RUN_PREFIX = `wl-int-${randomUUID().slice(0, 8)}`;

const createdConfigIds: string[] = [];

function makeResearch(
  companyName: string,
  overrides: Partial<ResearchResult> = {},
): ResearchResult {
  return {
    companyName,
    industry: 'Insurance',
    headquarters: 'London',
    ceo: 'Jane Smith',
    cfo: 'John Doe',
    cro: 'Rita Risk',
    employees: 5000,
    revenue: '€2.5B',
    currency: 'EUR',
    locale: 'en-GB',
    fiscalYear: 'FY2024',
    brandColors: { primary: '#101010', secondary: '#202020', accent: '#303030' },
    divisions: [
      {
        id: 'd1', name: 'P&C', head: 'Anna Lead',
        revenue: '€1.5B', description: 'P&C', color: '#aaaaaa',
        kpis: [{ name: 'Combined Ratio', value2024: '95', value2023: '97', unit: '%', trend: 'down', status: 'on-track' }],
        okrs: [{ objective: 'Cut loss ratio', keyResults: ['Reduce claims cycle by 15%'], owner: 'Anna Lead' }],
        risks: [{ type: 'Regulatory', level: 'medium', description: 'Solvency II changes', mitigation: 'Quarterly review' }],
      },
      {
        id: 'd2', name: 'Life', head: 'Bob Lead',
        revenue: '€1.0B', description: 'Life', color: '#bbbbbb',
        kpis: [{ name: 'Persistency', value2024: '85', unit: '%', trend: 'stable', status: 'on-track' }],
        okrs: [],
        risks: [],
      },
    ],
    strategicPlan: {
      name: 'Plan 2026', period: '2024-2026',
      pillars: [{ name: 'Customer First', description: 'Focus on retention', targets: ['NPS 60'] }],
      financialTargets: { revenue: '€3.0B by 2026' },
    },
    sustainabilityData: {},
    portfolios: [
      { id: 'port1', name: 'Digital', description: 'Digital portfolio', vision: 'V', owner: 'CIO', divisionIds: ['d1', 'd2'] },
    ],
    projects: [
      {
        id: 'p1', name: 'Project Alpha', description: 'Desc A', divisionId: 'd1', status: 'active',
        priority: 'high', budgetTotal: '10', budgetUnit: '€M', startDate: '2025-01-01', endDate: '2026-06-30',
        dependsOn: [],
        features: [
          {
            name: 'F1', description: 'Feature 1', storyPoints: '13',
            stories: [{ name: 'S1', description: 'Story 1', storyPoints: '5' }],
          },
        ],
      },
      {
        id: 'p2', name: 'Project Beta', description: 'Desc B', divisionId: 'd2', status: 'active',
        priority: 'medium', budgetTotal: '5', budgetUnit: '€M', startDate: '2025-01-01', endDate: '2026-06-30',
        dependsOn: [], features: [],
      },
    ],
    questions: [],
    dataSources: ['integration-test'],
    confidence: 0.85,
    ...overrides,
  };
}

async function createConfig(
  suffix: string,
  research?: ResearchResult,
): Promise<{ configId: string; research: ResearchResult }> {
  const companyName = `${RUN_PREFIX}-${suffix}`;
  const r = research ?? makeResearch(companyName);
  // Ensure the research blob's companyName matches the config row.
  r.companyName = companyName;
  const [row] = await db
    .insert(whiteLabelConfigs)
    .values({
      companyName,
      industry: r.industry,
      ceo: r.ceo,
      cfo: r.cfo,
      cro: r.cro,
      employees: r.employees,
      revenue: r.revenue,
      currency: r.currency,
      locale: r.locale,
      headquarters: r.headquarters,
      fiscalYear: r.fiscalYear,
      aiResearchData: JSON.stringify(r),
      status: 'draft',
    })
    .returning({ id: whiteLabelConfigs.id });
  createdConfigIds.push(row.id);
  return { configId: row.id, research: r };
}

async function setResearch(configId: string, research: ResearchResult): Promise<void> {
  await db
    .update(whiteLabelConfigs)
    .set({ aiResearchData: JSON.stringify(research), updatedAt: new Date() })
    .where(eq(whiteLabelConfigs.id, configId));
}

// Same shape as ConfigScopedTable, but also exposes `createdAt` so we can
// detect purge-then-reinsert against tables whose row IDs are deterministic
// (e.g. `${configId}-theme-1`, `${configId}-rc-market`) — those tables would
// reuse the same id on re-apply, so a pure id-survival check can't tell
// "purged and reinserted" from "never purged". Comparing createdAt against a
// timestamp captured BETWEEN the two applies works for any insert pattern.
type TimestampedConfigTable = ConfigScopedTable & { createdAt: { name: string } };

// Tables that purgeConfigData is responsible for. If a new config-scoped
// dashboard table is added without being added to purgeConfigData, this
// list is the place to add it AND the purge tests below will catch the gap.
//
// Every table here has a `created_at` timestamp that we use to detect
// surviving rows after re-apply (see test 1). `projects` is intentionally
// EXCLUDED because its schema has no createdAt column — it gets a separate
// id-survival check (its ids are non-deterministic across re-apply).
const CONFIG_SCOPED_TABLES: Array<{ name: string; table: TimestampedConfigTable }> = [
  { name: 'companyOverview', table: companyOverview as TimestampedConfigTable },
  { name: 'divisions', table: divisions as TimestampedConfigTable },
  { name: 'divisionKpis', table: divisionKpis as TimestampedConfigTable },
  { name: 'divisionOkrs', table: divisionOkrs as TimestampedConfigTable },
  { name: 'divisionRisks', table: divisionRisks as TimestampedConfigTable },
  { name: 'features', table: features as TimestampedConfigTable },
  { name: 'stories', table: stories as TimestampedConfigTable },
  { name: 'tasks', table: tasks as TimestampedConfigTable },
  { name: 'milestones', table: milestones as TimestampedConfigTable },
  { name: 'resources', table: resources as TimestampedConfigTable },
  { name: 'projectFinancials', table: projectFinancials as TimestampedConfigTable },
  { name: 'projectMetrics', table: projectMetricsTable as TimestampedConfigTable },
  { name: 'portfolios', table: portfoliosTable as TimestampedConfigTable },
  { name: 'valueStreams', table: valueStreams as TimestampedConfigTable },
  { name: 'arts', table: arts as TimestampedConfigTable },
  { name: 'teams', table: teams as TimestampedConfigTable },
  { name: 'strategicThemes', table: strategicThemes as TimestampedConfigTable },
  { name: 'alerts', table: alerts as TimestampedConfigTable },
  { name: 'benchmarks', table: benchmarks as TimestampedConfigTable },
  { name: 'notifications', table: notifications as TimestampedConfigTable },
  { name: 'vroMetrics', table: vroMetrics as TimestampedConfigTable },
  { name: 'agentTaskQueue', table: agentTaskQueue as TimestampedConfigTable },
  { name: 'agentActivityLog', table: agentActivityLog as TimestampedConfigTable },
  // NOTE: agentMemory is NOT in this list — it is scoped via the
  // `metadata` JSON blob (configId is embedded, not on the configId column),
  // so the purge filters with a LIKE on metadata. We test it separately
  // with the `snapshotAgentMemoryIds` helper below.
  { name: 'climateMetrics', table: climateMetrics as TimestampedConfigTable },
  { name: 'interventions', table: interventions as TimestampedConfigTable },
  { name: 'services', table: services as TimestampedConfigTable },
  { name: 'serviceDependencies', table: serviceDependencies as TimestampedConfigTable },
  { name: 'incidents', table: incidents as TimestampedConfigTable },
  { name: 'deployGates', table: deployGates as TimestampedConfigTable },
  { name: 'agentMessages', table: agentMessages as TimestampedConfigTable },
  { name: 'okrs', table: okrsTable as TimestampedConfigTable },
  { name: 'keyResults', table: keyResultsTable as TimestampedConfigTable },
  { name: 'enterpriseRisks', table: enterpriseRisks as TimestampedConfigTable },
  { name: 'enterpriseRiskCategories', table: enterpriseRiskCategories as TimestampedConfigTable },
  { name: 'risks', table: risks as TimestampedConfigTable },
  { name: 'capabilities', table: capabilities as TimestampedConfigTable },
  { name: 'dependencies', table: dependencies as TimestampedConfigTable },
  { name: 'sprints', table: sprints as TimestampedConfigTable },
  { name: 'programIncrements', table: programIncrements as TimestampedConfigTable },
  { name: 'epics', table: epics as TimestampedConfigTable },
  { name: 'businessCases', table: businessCases as TimestampedConfigTable },
];

after(async () => {
  // Tear down every config we created — best-effort. `deleteWhiteLabelConfig`
  // now purges `business_cases` alongside every other config-scoped table
  // (see purgeConfigData), so no separate businessCases sweep is needed.
  for (const id of createdConfigIds) {
    try {
      await deleteWhiteLabelConfig(id);
    } catch { /* ignore — config may have already been removed */ }
  }
  // Close the pg pool so node:test exits without waiting for the idle timeout.
  try {
    await pool.end();
  } catch { /* ignore */ }
});

test('applyWhiteLabel: preserves uploaded sources through rebuilds until company deletion', async () => {
  const research = makeResearch('source-documents');
  // Supply explicit project epics so this source-lifecycle test does not rely
  // on the legacy fallback's positional epic IDs.
  research.epicsData = research.projects.map(project => ({
    id: `epic-${project.id}`, portfolioId: 'port1', valueStreamId: `vs-${project.divisionId}`,
    name: project.name, description: project.description, type: 'business', status: 'implementing',
    owner: 'CIO', hypothesis: 'Improve delivery', expectedOutcome: 'Reliable delivery',
    acceptanceCriteria: 'Project delivered', estimatedSize: 'L', wsjfScore: '25',
    mvp: 'Initial release', estimatedCost: '5', estimatedBenefit: '10', budgetUnit: '€M',
    targetPi: '', actualPi: '', progress: '20',
  }));
  const { configId } = await createConfig('source-documents', research);
  const { configId: otherConfigId } = await createConfig('other-source-documents');
  const sources = [
    { filename: 'annual-report.pdf', text: 'Annual report: revenue EUR 2.5 billion.', fileSize: 12000, pageCount: 20 },
    { filename: 'strategy.pdf', text: 'Strategic priority: customer retention.', fileSize: 6000, pageCount: 8 },
  ];
  await db.insert(uploadedDocumentFiles).values(sources.map(source => ({ ...source, configId })));
  await db.insert(uploadedDocumentFiles).values({ ...sources[0], configId: otherConfigId });

  const loadSources = (id: string) => db.select().from(uploadedDocumentFiles)
    .where(eq(uploadedDocumentFiles.configId, id)).orderBy(uploadedDocumentFiles.id);
  const original = await loadSources(configId);
  const otherOriginal = await loadSources(otherConfigId);

  for (const [index, phase] of ['first apply', 're-apply'].entries()) {
    await applyWhiteLabel(configId, {
      skipAi: true,
      ...(index > 0 ? { mode: "replace", confirmReset: true } : {}),
    });
    assert.equal(await countRows(companyOverview as ConfigScopedTable, configId), 1,
      `${phase} must have committed the dashboard rebuild before checking source retention`);
    const persistedFiles = await loadSources(configId);
    assert.deepEqual(persistedFiles, original, `${phase} must retain source text, IDs and metadata`);
    // This is the input loaded by POST /api/white-label/extract-grounded/:id.
    // Exercise source availability without a paid AI call or another upload.
    assert.deepEqual(
      persistedFiles.map(({ filename, text }) => ({ filename, text })),
      original.map(({ filename, text }) => ({ filename, text })),
      `${phase} must leave the original documents available for grounded extraction`,
    );
    assert.deepEqual(await loadSources(otherConfigId), otherOriginal, `${phase} must not alter another company's sources`);
  }

  await deleteWhiteLabelConfig(configId);
  createdConfigIds.splice(createdConfigIds.indexOf(configId), 1);
  assert.deepEqual(await loadSources(configId), [], 'company deletion must still remove its sources');
  assert.deepEqual(await loadSources(otherConfigId), otherOriginal, 'company deletion must not remove another company’s sources');
});

test('applyWhiteLabel: repairs missing, empty and stale SAFe hierarchies from current leaf divisions', async (t) => {
  const base = makeResearch('safe-fixture');
  const parent: DivisionData = { ...base.divisions[0], id: 'group', name: 'Group', level: 'division' };
  // More than eight leaves catches the old generator cap. Level labels are
  // intentionally inverted: only the parent/child graph determines a leaf.
  const leaves: DivisionData[] = Array.from({ length: 9 }, (_, i) => ({
    ...base.divisions[1], id: `leaf-${i}`, name: `Operating Unit ${i}`,
    parentId: parent.id, level: 'segment',
  }));
  const staleHierarchy: NonNullable<ResearchResult['safeHierarchy']> = {
    valueStreams: [{
      id: 'vs-old', portfolioId: 'port1', name: 'Old division',
      description: '', type: 'operational', owner: 'Old owner',
    }],
    arts: [], teams: [],
  };
  const cases = [
    { name: 'missing', hierarchy: undefined, divisions: base.divisions, portfolios: [] },
    { name: 'empty', hierarchy: { valueStreams: [], arts: [], teams: [] }, divisions: [parent, ...leaves], portfolios: base.portfolios },
    // Same count but different division ids must trigger regeneration too.
    { name: 'stale', hierarchy: staleHierarchy, divisions: [leaves[0]], portfolios: base.portfolios },
    // A formerly operating division becomes a parent when a child is added.
    { name: 'new-child', hierarchy: {
      ...staleHierarchy, valueStreams: [{ ...staleHierarchy.valueStreams[0], id: 'vs-group' }],
    }, divisions: [parent, leaves[0]], portfolios: base.portfolios },
    // Duplicate ids must not hide a missing operating division.
    { name: 'duplicate', hierarchy: {
      ...staleHierarchy, valueStreams: [0, 1].map(() => ({ ...staleHierarchy.valueStreams[0], id: 'vs-d1' })),
    }, divisions: base.divisions, portfolios: base.portfolios },
  ] satisfies Array<{
    name: string; hierarchy: ResearchResult['safeHierarchy'];
    divisions: DivisionData[]; portfolios: ResearchResult['portfolios'];
  }>;

  for (const scenario of cases) {
    await t.test(scenario.name, async () => {
      const r = makeResearch('safe-fixture', {
        divisions: scenario.divisions,
        portfolios: scenario.portfolios,
        safeHierarchy: scenario.hierarchy,
        projects: [{ ...base.projects[0], divisionId: scenario.divisions.at(-1)!.id }],
      });
      const { configId } = await createConfig(`safe-${scenario.name}`, r);
      const result = await applyWhiteLabel(configId, { skipAi: true });
      assert.equal(result.success, true);

      const parentIds = new Set(r.divisions.map(d => d.parentId).filter(Boolean));
      const expectedIds = r.divisions.filter(d => !parentIds.has(d.id)).map(d => `${configId}-vs-${d.id}`).sort();
      const vsRows = await db.select().from(valueStreams).where(eq(valueStreams.configId, configId));
      assert.deepEqual(vsRows.map(v => v.id).sort(), expectedIds);
      const artRows = await db.select().from(arts).where(eq(arts.configId, configId));
      const teamRows = await db.select().from(teams).where(eq(teams.configId, configId));
      for (const vs of vsRows) {
        assert.equal(vs.portfolioId, scenario.portfolios?.length ? `${configId}-port1` : null);
        assert.ok(artRows.some(a => a.valueStreamId === vs.id), 'each stream has an ART');
      }
      for (const art of artRows) {
        assert.ok(expectedIds.includes(art.valueStreamId!), 'ART points to a current stream');
        assert.ok(teamRows.some(team => team.artId === art.id), 'each ART has teams');
      }
      for (const team of teamRows) {
        assert.ok(artRows.some(a => a.id === team.artId), 'team points to a current ART');
      }
      const projectRows = await db.select().from(projectsTable).where(eq(projectsTable.configId, configId));
      assert.equal(projectRows.length, r.projects.length,
        'apply must not add projects solely to meet a per-division minimum');
      assert.ok(projectRows[0].artName, 'hierarchy exists before projects are seeded');
      assert.equal(projectRows[0].valueStreamId, null,
        'a modeled division delivery stream must not be materialized as a direct project stream link');
      assert.ok(projectRows[0].artId && projectRows[0].teamId,
        'modeled ART/team delivery mapping remains available without a project stream association');
      if (scenario.name === 'empty') {
        const explicitStreamId = `${configId}-vs-${projectRows[0].divisionId!.replace(`${configId}-`, '')}`;
        await db.update(projectsTable).set({ valueStreamId: explicitStreamId })
          .where(eq(projectsTable.id, projectRows[0].id));
        await ensureTenantDeliveryCompleteness(configId);
        const [reconciledProject] = await db.select().from(projectsTable)
          .where(eq(projectsTable.id, projectRows[0].id));
        assert.equal(reconciledProject.valueStreamId, explicitStreamId,
          'completeness must preserve an existing direct project-to-stream association');
      }
      const [stored] = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
      const saved: ResearchResult = JSON.parse(stored.aiResearchData!);
      assert.deepEqual(saved.safeHierarchy!.valueStreams.map(v => `${configId}-${v.id}`).sort(), expectedIds);

      if (scenario.name === 'empty') {
        // Matching saved hierarchies must be preserved, not randomly regenerated.
        saved.safeHierarchy!.valueStreams[0].name = 'Custom end-to-end flow';
        saved.safeHierarchy!.arts[0].velocity = '321';
        await setResearch(configId, saved);
        await applyWhiteLabel(configId, {
          skipAi: true,
          mode: "replace",
          confirmReset: true,
        });
        const replayVs = await db.select().from(valueStreams).where(eq(valueStreams.configId, configId));
        assert.deepEqual(replayVs.map(v => v.id).sort(), expectedIds);
        assert.equal(replayVs.find(v => v.id === `${configId}-vs-leaf-0`)?.name, 'Custom end-to-end flow');
        const replayArts = await db.select().from(arts).where(eq(arts.configId, configId));
        assert.equal(replayArts.find(a => a.id === `${configId}-${saved.safeHierarchy!.arts[0].id}`)?.velocity, '321');
        const [replayed] = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
        assert.deepEqual(JSON.parse(replayed.aiResearchData!).safeHierarchy, saved.safeHierarchy);
      }
    });
  }
});

// ---------------------------------------------------------------------------
// 1. PURGE COVERAGE — every dashboard table is purged on re-apply.
//
//    Strategy: snapshot the row ids for EVERY config-scoped table after
//    the first apply. After the second apply, none of those ids may still
//    exist for this configId. This proves the purge ran for each table
//    individually — a regression that skips even one table will surface
//    here as surviving rows.
// ---------------------------------------------------------------------------

test('applyWhiteLabel: purge clears every dashboard table on re-apply', async () => {
  const { configId } = await createConfig('purge-coverage');

  // First apply — fills the dashboard.
  await applyWhiteLabel(configId);

  // Snapshot row counts for every config-scoped table so we can assert
  // the first apply actually populated them (otherwise the survival
  // checks below would be vacuously true).
  const firstRunCounts = new Map<string, number>();
  for (const { name, table } of CONFIG_SCOPED_TABLES) {
    firstRunCounts.set(name, await countRows(table, configId));
  }
  const firstRunProjectIds = await snapshotIds(projectsTable as ConfigScopedTable, configId);
  const firstRunAgentMemoryIds = await snapshotAgentMemoryIds(configId);

  // Sanity: at least the core dashboard tables MUST have rows after a
  // successful apply — otherwise the "purge" assertions below would be
  // tautologically true (0 → 0 satisfies "no leftover rows").
  for (const name of ['companyOverview', 'divisions', 'divisionKpis', 'alerts', 'vroMetrics', 'notifications', 'agentTaskQueue', 'strategicThemes', 'enterpriseRiskCategories']) {
    assert.ok(
      (firstRunCounts.get(name) ?? 0) > 0,
      `core table ${name} should have rows after first apply (got 0)`,
    );
  }
  assert.ok(firstRunProjectIds.length > 0, 'projects should have rows after first apply');
  assert.ok(firstRunAgentMemoryIds.length > 0, 'agentMemory should have rows after first apply');

  // Capture a timestamp BETWEEN the two applies. Sleep briefly so the
  // second apply's `defaultNow()` createdAt values are strictly greater
  // than `purgeBoundary` (Postgres timestamp resolution is microseconds —
  // 50ms is plenty to avoid flakes from clock skew).
  await new Promise(r => setTimeout(r, 50));
  const purgeBoundary = new Date();
  await new Promise(r => setTimeout(r, 50));

  // Second apply — different research blob with fewer rows. Every
  // config-scoped table must reflect the second run only.
  const minimalResearch = makeResearch(`${RUN_PREFIX}-purge-coverage`, {
    divisions: [
      {
        id: 'only', name: 'Sole Division', head: 'Solo',
        revenue: '€500M', description: 'only', color: '#000',
        kpis: [{ name: 'Sole KPI', value2024: '50', unit: '%', trend: 'stable', status: 'on-track' }],
        okrs: [],
        risks: [],
      },
    ],
    portfolios: [],
    projects: [
      {
        id: 'sp1', name: 'Sole Project', description: '', divisionId: 'only', status: 'active',
        priority: 'high', budgetTotal: '1', budgetUnit: '€M', startDate: '', endDate: '',
        dependsOn: [], features: [],
      },
    ],
  });
  await setResearch(configId, minimalResearch);
  await applyWhiteLabel(configId, { mode: "replace", confirmReset: true });

  // Per-table assertion: NO row may still have a `createdAt < purgeBoundary`.
  // Any such row is a first-apply survivor — proves purge missed that table.
  // This works whether the table uses gen_random_uuid() ids OR deterministic
  // configId-derived ids (e.g. `${configId}-theme-1`) that get re-inserted
  // with the same id on second apply.
  const survivors: Array<{ table: string; staleCount: number }> = [];
  for (const { name, table } of CONFIG_SCOPED_TABLES) {
    const stale = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(table)
      .where(sql`${table.configId} = ${configId} AND ${table.createdAt} < ${purgeBoundary}`);
    const staleCount = stale[0]?.n ?? 0;
    if (staleCount > 0) survivors.push({ table: name, staleCount });
  }
  assert.deepEqual(
    survivors,
    [],
    `the following tables retained rows from the first apply (purge gap): ${JSON.stringify(survivors)}`,
  );

  // `projects` has no createdAt column — fall back to id-survival.
  const projectSurvivors = await existingIds(
    projectsTable as ConfigScopedTable,
    configId,
    firstRunProjectIds,
  );
  assert.deepEqual(
    projectSurvivors,
    [],
    `projects retained rows from the first apply (purge gap): ${JSON.stringify(projectSurvivors)}`,
  );

  // agentMemory is metadata-scoped — same invariant: none of the first-run
  // row ids may still exist after the second apply.
  const agentMemoryAfter = new Set(await snapshotAgentMemoryIds(configId));
  const agentMemorySurvivors = firstRunAgentMemoryIds.filter(id => agentMemoryAfter.has(id));
  assert.deepEqual(
    agentMemorySurvivors,
    [],
    `agentMemory retained rows from the first apply (purge gap): ${JSON.stringify(agentMemorySurvivors.slice(0, 5))}`,
  );

  // And the second-run counts on the spot-check tables match the new
  // (smaller) research blob exactly.
  assert.equal(await countRows(companyOverview as ConfigScopedTable, configId), 1, 'companyOverview must be exactly 1 row');
  assert.equal(await countRows(divisions as ConfigScopedTable, configId), 1, 'divisions: only 1 row (the new one)');
  assert.equal(await countRows(projectsTable as ConfigScopedTable, configId), 1, 'projects: only 1 row (the new one)');

  // Every remaining child row must point at the second-run parent — proves
  // we don't have orphaned rows pointing at deleted divisions/projects.
  const liveDivisionIds = new Set(
    (await db.select({ id: divisions.id }).from(divisions).where(eq(divisions.configId, configId))).map(r => r.id),
  );
  const kpiRows = await db.select({ divisionId: divisionKpis.divisionId })
    .from(divisionKpis).where(eq(divisionKpis.configId, configId));
  for (const k of kpiRows) {
    assert.ok(
      liveDivisionIds.has(k.divisionId),
      `divisionKpis.divisionId ${k.divisionId} is not in current divisions — purge missed it`,
    );
  }
});

// ---------------------------------------------------------------------------
// 2. FIELD MAPPING. The fields a CSM hand-edits on the research review
//    screen MUST land in the right column on the right row across every
//    major dashboard surface. A silent mapping shift here would corrupt
//    every dashboard widget even when the wizard reports success.
// ---------------------------------------------------------------------------

test('applyWhiteLabel: research fields map to the correct DB rows', async () => {
  const { configId, research } = await createConfig('field-mapping');
  await applyWhiteLabel(configId);

  // companyOverview — the executive trio + headcount
  const ovRows = await db.select().from(companyOverview).where(eq(companyOverview.configId, configId));
  assert.equal(ovRows.length, 1, 'exactly one companyOverview row per configId');
  const ov = ovRows[0];
  assert.equal(ov.companyName, research.companyName);
  assert.equal(ov.ceo, research.ceo);
  assert.equal(ov.cfo, research.cfo);
  assert.equal(ov.cro, research.cro);
  assert.equal(ov.employees, research.employees);

  // divisions — id is configId-scoped, name/ceo/color flow through, both divisions present
  const divRows = await db.select().from(divisions).where(eq(divisions.configId, configId));
  assert.equal(divRows.length, research.divisions.length, 'all divisions persisted');
  const pcDiv = divRows.find(d => d.name === 'P&C');
  const lifeDiv = divRows.find(d => d.name === 'Life');
  assert.ok(pcDiv && lifeDiv, 'both P&C and Life divisions must exist');
  assert.equal(pcDiv!.id, `${configId}-d1`, 'division id is prefixed with configId');
  assert.equal(pcDiv!.ceo, 'Anna Lead');
  assert.equal(pcDiv!.color, '#aaaaaa');
  assert.equal(pcDiv!.profit2024, null, 'revenue must not be inferred as profit');
  assert.equal(lifeDiv!.id, `${configId}-d2`);
  assert.equal(lifeDiv!.ceo, 'Bob Lead');
  assert.equal(lifeDiv!.color, '#bbbbbb');
  assert.equal(lifeDiv!.profit2024, null, 'revenue must not be inferred as profit');

  // divisionKpis — both KPIs scoped to the right division
  const kpiRows = await db.select().from(divisionKpis).where(eq(divisionKpis.configId, configId));
  const combined = kpiRows.find(k => k.name === 'Combined Ratio');
  const persistency = kpiRows.find(k => k.name === 'Persistency');
  assert.ok(combined, 'Combined Ratio KPI must be persisted');
  assert.equal(combined!.divisionId, `${configId}-d1`);
  assert.equal(combined!.value2024, '95');
  assert.equal(combined!.value2023, '97');
  assert.equal(combined!.unit, '%');
  assert.ok(persistency, 'Persistency KPI must be persisted');
  assert.equal(persistency!.divisionId, `${configId}-d2`);
  assert.equal(persistency!.value2024, '85');

  // divisionOkrs — persisted with FK back to the right division
  const okrRows = await db.select().from(divisionOkrs).where(eq(divisionOkrs.configId, configId));
  const lossRatio = okrRows.find(o => o.objective === 'Cut loss ratio');
  assert.ok(lossRatio, 'P&C OKR must be persisted');
  assert.equal(lossRatio!.divisionId, `${configId}-d1`);
  assert.equal(lossRatio!.owner, 'Anna Lead');

  // divisionRisks — persisted with FK back to the right division
  const riskRows = await db.select().from(divisionRisks).where(eq(divisionRisks.configId, configId));
  const reg = riskRows.find(r => r.type === 'Regulatory');
  assert.ok(reg, 'Regulatory risk must be persisted');
  assert.equal(reg!.divisionId, `${configId}-d1`);
  assert.equal(reg!.level, 'medium');

  // projects — id scoped, divisionId scoped, status/budget/priority flow through
  const projRows = await db.select().from(projectsTable).where(eq(projectsTable.configId, configId));
  assert.equal(projRows.length, research.projects.length);
  const alpha = projRows.find(p => p.name === 'Project Alpha');
  const beta = projRows.find(p => p.name === 'Project Beta');
  assert.ok(alpha && beta, 'both projects must be persisted');
  assert.equal(alpha!.id, `${configId}-p1`, 'project id is configId-scoped');
  assert.equal(alpha!.divisionId, `${configId}-d1`, 'project divisionId is configId-scoped');
  assert.equal(alpha!.status, 'active');
  assert.equal(alpha!.priority, 'high');
  assert.equal(alpha!.budgetTotal, '10');
  assert.equal(beta!.divisionId, `${configId}-d2`);
  assert.equal(beta!.priority, 'medium');
  assert.equal(beta!.budgetTotal, '5');

  // features — child rows of the project, FK lines up with the configId-scoped project id
  const featRows = await db.select().from(features).where(eq(features.configId, configId));
  const f1 = featRows.find(f => f.name === 'F1');
  assert.ok(f1, 'feature F1 must be persisted');
  assert.equal(f1!.projectId, `${configId}-p1`);

  // portfolios — research portfolio is scoped + named correctly
  const portRows = await db.select().from(portfoliosTable).where(eq(portfoliosTable.configId, configId));
  const digital = portRows.find(p => p.name === 'Digital');
  assert.ok(digital, 'Digital portfolio must be persisted');
  assert.equal(digital!.id, `${configId}-port1`);
  assert.equal(digital!.owner, 'CIO');

  // strategicThemes — pillars from the strategic plan
  const themeRows = await db.select().from(strategicThemes).where(eq(strategicThemes.configId, configId));
  assert.ok(
    themeRows.some(t => t.name === 'Customer First'),
    'strategic plan pillar must persist as a strategicThemes row',
  );

  // alerts — onboarding-complete alert is always emitted, scoped to configId
  const alertRows = await db.select().from(alerts).where(eq(alerts.configId, configId));
  assert.ok(
    alertRows.some(a => a.title === 'White-Label Onboarding Complete'),
    'onboarding-complete alert must be persisted',
  );

  // vroMetrics — onboarding emits VRO/PMO baseline metrics scoped to configId
  const vroRows = await db.select().from(vroMetrics).where(eq(vroMetrics.configId, configId));
  assert.ok(vroRows.length > 0, 'vroMetrics rows must be emitted');

  // agentTaskQueue — six baseline agent investigation tasks
  const taskRows = await db.select().from(agentTaskQueue).where(eq(agentTaskQueue.configId, configId));
  assert.ok(taskRows.length >= 6, `expected at least 6 agentTaskQueue rows, got ${taskRows.length}`);

  // agentMemory — initial company-scoped memory snapshots reference the
  // company name. Filtered via metadata LIKE because the apply path stores
  // configId inside the metadata JSON (not on the configId column).
  const memRows = await db
    .select()
    .from(agentMemory)
    .where(sql`${agentMemory.metadata}::text LIKE ${agentMemoryLikePattern(configId)}`);
  assert.ok(memRows.length > 0, 'agentMemory rows must be emitted');
  assert.ok(
    memRows.some(m => m.targetName === research.companyName),
    'agentMemory must reference the configured company name',
  );
  // And the four baseline agents (governance/ocm/okr/finops) all appear.
  const memAgents = new Set(memRows.map(m => m.agentId));
  for (const expected of ['governance', 'ocm', 'okr', 'finops']) {
    assert.ok(memAgents.has(expected), `agentMemory must include the ${expected} baseline entry`);
  }
});

// ---------------------------------------------------------------------------
// 3. ATOMIC ROLLBACK. The purge MUST happen in the same transaction as the
//    re-population — otherwise a single bad insert would leave a tenant's
//    dashboard half-empty. We force a NOT-NULL violation on the FIRST KPI
//    insert (after purge has already run inside the tx) and verify the
//    original data is still intact.
// ---------------------------------------------------------------------------

// Helper that builds research designed to break the FIRST KPI insert.
// Bypassing the `name: string` typing is intentional and isolated here:
// negative-path testing of a NOT-NULL DB constraint requires submitting a
// null. The cast is contained to one well-named function.
function makeBreakingResearch(companyName: string): ResearchResult {
  const breakingDivision: DivisionData = {
    id: 'breaker',
    name: 'Breaker Division',
    head: 'Boom',
    revenue: '€100M',
    description: 'will fail',
    color: '#000',
    kpis: [
      // Submitting a null KPI name violates NOT NULL on division_kpis.name
      // and aborts the transaction mid-flight. Type assertion is the
      // standard way to express "this is intentionally invalid input".
      { name: null as unknown as string, value2024: '1', unit: '%', trend: 'up', status: 'on-track' },
    ],
    okrs: [],
    risks: [],
  };
  return makeResearch(companyName, {
    divisions: [breakingDivision],
    projects: [
      {
        id: 'np1', name: 'New Project', description: '', divisionId: 'breaker', status: 'active',
        priority: 'high', budgetTotal: '1', budgetUnit: '€M', startDate: '', endDate: '',
        dependsOn: [], features: [],
      },
    ],
  });
}

test('applyWhiteLabel: mid-flight insert failure rolls back the purge', async () => {
  const { configId } = await createConfig('rollback');

  // Establish a known-good baseline.
  await applyWhiteLabel(configId);
  const baselineDivisions = await countRows(divisions as ConfigScopedTable, configId);
  const baselineProjects = await countRows(projectsTable as ConfigScopedTable, configId);
  const baselineKpis = await countRows(divisionKpis as ConfigScopedTable, configId);
  const baselineOverview = await countRows(companyOverview as ConfigScopedTable, configId);

  assert.ok(baselineDivisions > 0, 'baseline must have divisions');
  assert.ok(baselineProjects > 0, 'baseline must have projects');
  assert.ok(baselineKpis > 0, 'baseline must have division KPIs');
  assert.equal(baselineOverview, 1, 'baseline must have exactly one companyOverview row');

  // Snapshot the actual division IDs so we can verify they survive the
  // failed apply (proves the purge was rolled back, not just that the
  // counts happen to match).
  const baselineDivIds = (
    await db.select({ id: divisions.id }).from(divisions).where(eq(divisions.configId, configId))
  ).map(r => r.id).sort();

  // Now re-apply with research designed to fail mid-transaction.
  await setResearch(configId, makeBreakingResearch(`${RUN_PREFIX}-rollback`));

  await assert.rejects(
    () => applyWhiteLabel(configId, { mode: "replace", confirmReset: true }),
    /not.?null|null value|violates/i,
    'expected applyWhiteLabel to throw when a KPI insert violates NOT NULL',
  );

  // Original tenant data must still be intact — purge was rolled back.
  assert.equal(
    await countRows(divisions as ConfigScopedTable, configId),
    baselineDivisions,
    'divisions count must be unchanged after rollback',
  );
  assert.equal(
    await countRows(projectsTable as ConfigScopedTable, configId),
    baselineProjects,
    'projects count must be unchanged after rollback',
  );
  assert.equal(
    await countRows(divisionKpis as ConfigScopedTable, configId),
    baselineKpis,
    'divisionKpis count must be unchanged after rollback',
  );
  assert.equal(
    await countRows(companyOverview as ConfigScopedTable, configId),
    baselineOverview,
    'companyOverview count must be unchanged after rollback',
  );

  // The exact same division IDs must still be present — proves the
  // baseline rows survived (not just that the totals coincidentally match).
  const afterDivIds = (
    await db.select({ id: divisions.id }).from(divisions).where(eq(divisions.configId, configId))
  ).map(r => r.id).sort();
  assert.deepEqual(afterDivIds, baselineDivIds, 'baseline division ids must survive rollback');
});

// ---------------------------------------------------------------------------
// 4. TENANT DELETION — `deleteWhiteLabelConfig` must purge `business_cases`
//    alongside every other config-scoped dashboard table. Historically the
//    purge skipped this table, so deleting a tenant left its business cases
//    behind in the database forever, slowly polluting dev/prod (the same
//    class of orphan-data bug that the cross-config integrity check at the
//    end of `applyWhiteLabel` flags). This test guards against regression.
// ---------------------------------------------------------------------------
test('deleteWhiteLabelConfig: leaves zero business_cases rows for the deleted configId', async () => {
  const { configId } = await createConfig('delete-business-cases');

  // Apply once so the wizard auto-generates rich business cases for this
  // tenant (generateRichBusinessCases creates up to 6 from the top projects).
  await applyWhiteLabel(configId);

  const baselineBusinessCases = await countRows(businessCases as ConfigScopedTable, configId);
  assert.ok(
    baselineBusinessCases > 0,
    `baseline must have business_cases rows so the purge has something to clear (got ${baselineBusinessCases})`,
  );

  // Delete the tenant — purgeConfigData inside deleteWhiteLabelConfig must
  // now clear business_cases alongside every other config-scoped table.
  await deleteWhiteLabelConfig(configId);

  // Drop the id from createdConfigIds so the after() teardown doesn't try
  // to delete it a second time (deleteWhiteLabelConfig throws on missing).
  const idx = createdConfigIds.indexOf(configId);
  if (idx >= 0) createdConfigIds.splice(idx, 1);

  const remainingBusinessCases = await countRows(businessCases as ConfigScopedTable, configId);
  assert.equal(
    remainingBusinessCases,
    0,
    `business_cases must be empty after deleteWhiteLabelConfig (got ${remainingBusinessCases} orphans)`,
  );

  // And the config row itself is gone — sanity check that the delete ran.
  const remainingConfig = await db
    .select({ id: whiteLabelConfigs.id })
    .from(whiteLabelConfigs)
    .where(eq(whiteLabelConfigs.id, configId));
  assert.equal(remainingConfig.length, 0, 'whiteLabelConfigs row must be gone after delete');
});
