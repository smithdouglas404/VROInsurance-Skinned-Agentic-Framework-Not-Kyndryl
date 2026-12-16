import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pkg from "pg";
import type { db as AppDb } from "../server/db";
import {
  whiteLabelConfigs, divisions, portfolios, valueStreams, arts, teams, projects,
  epics, features, stories, tasks, resources, milestones, dependencies, risks,
  projectFinancials, kpis, businessCases, services, serviceDependencies,
  projectMetrics, incidents, deployGates,
} from "../shared/schema";
import { ALLIANZ_DEMO_CONFIG_ID } from "../server/allianzDemoReconciliation";
import { ALLIANZ_STREAMS, ALLIANZ_WORK_PACKAGES } from "../server/allianzPortfolioCatalog";
import { buildAllianzWorkPackageScenario, WORK_PACKAGE_SCENARIO_NOTICE } from "../server/allianzWorkPackageModel";
import { ALLIANZ_AIOPS_NOTICE } from "../server/allianzAiopsModel";
import { expandAllianzPortfolio } from "../server/allianzPortfolioExpansion";
import { reconcileAllianzWorkPackageVariation } from "../server/allianzWorkPackageVariation";
import { reconcileAllianzAiopsCoverage } from "../server/allianzAiopsCoverage";
import { reconcileAllianzWorkPackageRefresh } from "../server/whiteLabelEnrichment";
import { PROJECT_TELEMETRY_KEYS } from "../server/projectTelemetryModel";

const { Pool } = pkg;

const CLONED_TABLES = [
  "white_label_configs", "divisions", "portfolios", "value_streams", "arts", "teams",
  "projects", "epics", "features", "stories", "tasks", "resources", "milestones",
  "dependencies", "risks", "project_financials", "kpis", "business_cases",
  "services", "service_dependencies", "project_metrics", "incidents", "deploy_gates",
] as const;

const ALLIANZ_DIVISION_CODES = [...new Set(ALLIANZ_WORK_PACKAGES.map(p => p.division))];

const REPORT_ANCHORS = [...new Set(ALLIANZ_WORK_PACKAGES.map(p => p.anchor))];

const NON_ALLIANZ_CONFIG_ID = `non-allianz-${randomUUID()}`;
const SNAPSHOT_NOW = new Date("2026-10-05T12:00:00Z");
const LATER_NOW = new Date("2026-11-01T12:00:00Z");

async function withIsolatedSchema<T>(fn: (testDb: typeof AppDb) => Promise<T>): Promise<T> {
  const adminPool = new Pool({ connectionString: process.env.DATABASE_URL });
  const schemaName = `test_allianz_wp_${randomBytes(6).toString("hex")}`;
  let isolatedPool: InstanceType<typeof Pool> | null = null;
  try {
    await adminPool.query(`CREATE SCHEMA "${schemaName}"`);
    for (const table of CLONED_TABLES) {
      await adminPool.query(`CREATE TABLE "${schemaName}"."${table}" (LIKE public."${table}" INCLUDING ALL)`);
    }
    isolatedPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      options: `-c search_path=${schemaName}`,
    });
    const testDb = drizzle(isolatedPool) as unknown as typeof AppDb;
    return await fn(testDb);
  } finally {
    if (isolatedPool) await isolatedPool.end();
    await adminPool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    await adminPool.end();
  }
}

async function seedAllianzAndControlTenants(testDb: typeof AppDb) {
  const configId = ALLIANZ_DEMO_CONFIG_ID;
  const portfolioId = `${configId}-portfolio-main`;

  await testDb.insert(whiteLabelConfigs).values([
    {
      id: configId,
      companyName: "Allianz",
      industry: "Insurance & Asset Management",
      status: "active",
      groundedFacts: JSON.stringify({
        documentSnapshotHash: "test-allianz-snapshot-hash",
        strategicObjectives: REPORT_ANCHORS.map(title => ({ title })),
        capabilities: [{ name: "Business Master Platform" }],
        initiatives: [{ name: "AI Solutions" }],
      }),
    },
    {
      id: NON_ALLIANZ_CONFIG_ID,
      companyName: "Acme Insurance",
      industry: "Insurance",
      status: "active",
      groundedFacts: JSON.stringify({
        documentSnapshotHash: "test-acme-snapshot-hash",
        strategicObjectives: [{ title: "Operational efficiency" }],
      }),
    },
  ]);

  await testDb.insert(divisions).values([
    ...ALLIANZ_DIVISION_CODES.map(code => ({
      id: `${configId}-${code}`,
      configId,
      name: `Allianz ${code}`,
    })),
    {
      id: `${NON_ALLIANZ_CONFIG_ID}-DIV-CORE`,
      configId: NON_ALLIANZ_CONFIG_ID,
      name: "Acme Core Division",
    },
  ]);

  await testDb.insert(portfolios).values([
    { id: portfolioId, configId, name: "Allianz Group Portfolio" },
    { id: `${NON_ALLIANZ_CONFIG_ID}-portfolio`, configId: NON_ALLIANZ_CONFIG_ID, name: "Acme Portfolio" },
  ]);

  await testDb.insert(valueStreams).values([
    ...Object.entries(ALLIANZ_STREAMS).map(([key, name]) => ({
      id: `${configId}-stream-${key}`,
      configId,
      portfolioId,
      name,
    })),
    {
      id: `${NON_ALLIANZ_CONFIG_ID}-stream-core`,
      configId: NON_ALLIANZ_CONFIG_ID,
      portfolioId: `${NON_ALLIANZ_CONFIG_ID}-portfolio`,
      name: "Acme Core Delivery",
    },
  ]);

  // Pre-existing Allianz project to confirm original content is preserved and covered.
  const existingProjectId = `${configId}-existing-core-platform`;
  await testDb.insert(projects).values({
    id: existingProjectId,
    configId,
    name: "Allianz Core Platform Modernization",
    description: "Pre-existing owner-authored Allianz initiative.",
    divisionId: `${configId}-DIV-CO`,
    businessUnitId: `${configId}-DIV-CO`,
    portfolioId,
    valueStreamId: `${configId}-stream-operations`,
    status: "active",
    deliverablesDone: 4,
    deliverablesTotal: 8,
    budgetTotal: "24",
    budgetSpent: "11",
    budgetUnit: "€M",
    startDate: new Date("2026-01-15T00:00:00Z"),
    endDate: new Date("2027-01-15T00:00:00Z"),
  });

  // Pre-existing legacy catalog service mapped by ALLIANZ_CATALOG_PROJECTS + an open incident
  // on a healthy-bound package to confirm variation resolves synthetic incident history.
  const claimsServiceId = `${configId}-legacy-claims-pred-engine`;
  await testDb.insert(services).values({
    id: claimsServiceId,
    configId,
    projectId: null,
    name: "Claims Prediction Engine",
    slug: "claims-pred-engine",
    tier: "tier-1",
    domain: "claims",
    owner: "Claims SRE",
    region: "europe",
    status: "degraded",
    description: "Legacy synthetic catalog service.",
    slo: { latencyMs: 250, errorRate: 0.01, availability: 0.999 },
  });
  await testDb.insert(incidents).values({
    id: `${configId}-legacy-open-incident`,
    configId,
    serviceId: claimsServiceId,
    serviceName: "Claims Prediction Engine",
    title: "Latency spike on claims intake",
    severity: "sev2",
    status: "open",
    symptom: "Elevated p95 response time",
    startedAt: new Date(SNAPSHOT_NOW.getTime() - 4 * 3600_000),
    timeline: [{ ts: new Date(SNAPSHOT_NOW.getTime() - 4 * 3600_000).toISOString(), actor: "monitor", action: "detected", detail: "p95 > 400ms" }],
  });

  // Non-Allianz control tenant records across all affected tables.
  const otherProjId = `${NON_ALLIANZ_CONFIG_ID}-proj-1`;
  const otherEpicId = `${otherProjId}-epic`;
  const otherFeatureId = `${otherProjId}-feature-0`;
  const otherStoryId = `${otherFeatureId}-story-0`;
  const otherServiceId = `${NON_ALLIANZ_CONFIG_ID}-svc-1`;
  await testDb.insert(epics).values({
    id: otherEpicId,
    configId: NON_ALLIANZ_CONFIG_ID,
    portfolioId: `${NON_ALLIANZ_CONFIG_ID}-portfolio`,
    valueStreamId: `${NON_ALLIANZ_CONFIG_ID}-stream-core`,
    name: "Acme Core Epic",
    status: "funnel",
    progress: "0",
  });
  await testDb.insert(projects).values({
    id: otherProjId,
    configId: NON_ALLIANZ_CONFIG_ID,
    name: "Acme Policy Intake Planning",
    description: "Owner-maintained Acme planning project.",
    divisionId: `${NON_ALLIANZ_CONFIG_ID}-DIV-CORE`,
    businessUnitId: `${NON_ALLIANZ_CONFIG_ID}-DIV-CORE`,
    portfolioId: `${NON_ALLIANZ_CONFIG_ID}-portfolio`,
    valueStreamId: `${NON_ALLIANZ_CONFIG_ID}-stream-core`,
    epicId: otherEpicId,
    status: "planning",
    deliverablesDone: 0,
    deliverablesTotal: 3,
    budgetTotal: "5",
    budgetUnit: "$M",
    startDate: new Date("2026-11-01T00:00:00Z"),
    endDate: new Date("2027-06-01T00:00:00Z"),
  });
  await testDb.insert(features).values({
    id: otherFeatureId, configId: NON_ALLIANZ_CONFIG_ID, projectId: otherProjId,
    name: "Acme Intake Form", status: "backlog", storyPoints: "8", completedPoints: "0",
  });
  await testDb.insert(stories).values({
    id: otherStoryId, configId: NON_ALLIANZ_CONFIG_ID, featureId: otherFeatureId, projectId: otherProjId,
    name: "Acme Intake Validation", status: "backlog", storyPoints: "5",
  });
  await testDb.insert(tasks).values({
    id: `${otherStoryId}-task-0`, configId: NON_ALLIANZ_CONFIG_ID, storyId: otherStoryId,
    featureId: otherFeatureId, projectId: otherProjId, name: "Draft rules", status: "todo",
  });
  await testDb.insert(milestones).values({
    id: `${otherProjId}-milestone-0`, configId: NON_ALLIANZ_CONFIG_ID, projectId: otherProjId,
    name: "Acme Kickoff", status: "pending", targetDate: new Date("2027-01-15T00:00:00Z"),
  });
  await testDb.insert(kpis).values({
    id: `${otherProjId}-kpi`, configId: NON_ALLIANZ_CONFIG_ID, projectId: otherProjId,
    businessUnitId: `${NON_ALLIANZ_CONFIG_ID}-DIV-CORE`, name: "Acme Reported NPS",
    currentValue: "61", targetValue: "70", baselineValue: "55", unit: "pts",
    dataSource: "Acme Q3 customer survey (reported)",
  });
  await testDb.insert(businessCases).values({
    id: `${otherProjId}-case`, configId: NON_ALLIANZ_CONFIG_ID, name: "Acme Intake Case",
    status: "draft", divisionId: `${NON_ALLIANZ_CONFIG_ID}-DIV-CORE`, linkedProjects: [otherProjId],
    governanceStage: "funnel", riskLevel: "medium", goNoGoScore: "0/3",
    goNoGoCriteria: [
      { id: "sponsor", name: "Sponsor", met: false },
      { id: "budget", name: "Budget", met: false },
      { id: "baseline", name: "Baseline", met: false },
    ],
  });
  await testDb.insert(risks).values({
    id: `${otherProjId}-risk`, configId: NON_ALLIANZ_CONFIG_ID, projectId: otherProjId,
    name: "Acme vendor lead time", probability: "low", impact: "medium", status: "open",
  });
  await testDb.insert(services).values({
    id: otherServiceId, configId: NON_ALLIANZ_CONFIG_ID, projectId: otherProjId,
    name: "Acme Intake API", slug: "acme-intake-api", tier: "tier-1", domain: "digital",
    owner: "Acme SRE", region: "us", status: "healthy",
    slo: { latencyMs: 180, errorRate: 0.005, availability: 0.999 },
  });
  await testDb.insert(projectMetrics).values(
    PROJECT_TELEMETRY_KEYS.map(metricKey => ({
      id: `${otherProjId}-metric-${metricKey}`,
      configId: NON_ALLIANZ_CONFIG_ID,
      projectId: otherProjId,
      projectName: "Acme Policy Intake Planning",
      metricKey,
      metricName: `Acme ${metricKey}`,
      currentValue: "0.95",
      previousValue: "0.95",
      threshold: "0.90",
      criticalThreshold: "0.80",
      direction: "higher_is_better",
      unit: "decimal",
      agentOwner: "planning",
    })),
  );

  return { existingProjectId, claimsServiceId, otherProjId };
}

async function snapshotTenantState(testDb: typeof AppDb, configId: string) {
  const byId = <T extends { id: string }>(rows: T[]) =>
    [...rows].sort((a, b) => a.id.localeCompare(b.id));
  const [
    configRows, projectRows, epicRows, featureRows, storyRows, taskRows,
    milestoneRows, kpiRows, caseRows, riskRows, depRows, serviceRows,
    serviceDepRows, metricRows, incidentRows, gateRows,
  ] = await Promise.all([
    testDb.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId)),
    testDb.select().from(projects).where(eq(projects.configId, configId)),
    testDb.select().from(epics).where(eq(epics.configId, configId)),
    testDb.select().from(features).where(eq(features.configId, configId)),
    testDb.select().from(stories).where(eq(stories.configId, configId)),
    testDb.select().from(tasks).where(eq(tasks.configId, configId)),
    testDb.select().from(milestones).where(eq(milestones.configId, configId)),
    testDb.select().from(kpis).where(eq(kpis.configId, configId)),
    testDb.select().from(businessCases).where(eq(businessCases.configId, configId)),
    testDb.select().from(risks).where(eq(risks.configId, configId)),
    testDb.select().from(dependencies).where(eq(dependencies.configId, configId)),
    testDb.select().from(services).where(eq(services.configId, configId)),
    testDb.select().from(serviceDependencies).where(eq(serviceDependencies.configId, configId)),
    testDb.select().from(projectMetrics).where(eq(projectMetrics.configId, configId)),
    testDb.select().from(incidents).where(eq(incidents.configId, configId)),
    testDb.select().from(deployGates).where(eq(deployGates.configId, configId)),
  ]);
  return JSON.stringify({
    configRows: byId(configRows),
    projectRows: byId(projectRows),
    epicRows: byId(epicRows),
    featureRows: byId(featureRows),
    storyRows: byId(storyRows),
    taskRows: byId(taskRows),
    milestoneRows: byId(milestoneRows),
    kpiRows: byId(kpiRows),
    caseRows: byId(caseRows),
    riskRows: byId(riskRows),
    depRows: byId(depRows),
    serviceRows: byId(serviceRows),
    serviceDepRows: byId(serviceDepRows),
    metricRows: byId(metricRows),
    incidentRows: byId(incidentRows),
    gateRows: byId(gateRows),
  });
}

test(
  "initial Allianz expansion and enrichment persist varied work-package states, consistent children, synthetic provenance, and full service/telemetry coverage",
  { skip: !process.env.DATABASE_URL },
  async () => {
    await withIsolatedSchema(async testDb => {
      const { existingProjectId, claimsServiceId } = await seedAllianzAndControlTenants(testDb);
      const otherTenantBefore = await snapshotTenantState(testDb, NON_ALLIANZ_CONFIG_ID);

      // 1. Initial portfolio expansion (inserts 22 packages and applies variation once).
      const expansion = await expandAllianzPortfolio(ALLIANZ_DEMO_CONFIG_ID, SNAPSHOT_NOW, testDb);
      assert.equal(expansion.inserted, 22);
      assert.equal(expansion.workPackageScenariosUpdated, 22);
      assert.equal(expansion.otherTenantContentUnchanged, true);

      // 2. Enrichment refresh path (variation -> telemetry -> AIOps coverage).
      const refresh = await reconcileAllianzWorkPackageRefresh(ALLIANZ_DEMO_CONFIG_ID, {
        now: SNAPSHOT_NOW,
        database: testDb,
      });
      assert.equal(refresh.workPackageVariation.workPackageScenariosUpdated, 0);
      assert.equal(refresh.telemetryCompletion.projectsAudited, 23);
      assert.equal(refresh.telemetryCompletion.projectTelemetryInserted, 23 * PROJECT_TELEMETRY_KEYS.length);
      assert.equal(refresh.aiopsCoverage.aiopsProjectsCovered, 23);
      assert.ok(refresh.aiopsCoverage.aiopsDependencyEdgesInserted > 0);

      // Load persisted Allianz records.
      const [
        projectRows, epicRows, featureRows, storyRows, taskRows, milestoneRows,
        kpiRows, caseRows, riskRows, depRows, serviceRows, serviceDepRows,
        metricRows, incidentRows, gateRows,
      ] = await Promise.all([
        testDb.select().from(projects).where(eq(projects.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(epics).where(eq(epics.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(features).where(eq(features.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(stories).where(eq(stories.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(tasks).where(eq(tasks.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(milestones).where(eq(milestones.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(kpis).where(eq(kpis.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(businessCases).where(eq(businessCases.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(risks).where(eq(risks.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(dependencies).where(eq(dependencies.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(services).where(eq(services.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(serviceDependencies).where(eq(serviceDependencies.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(projectMetrics).where(eq(projectMetrics.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(incidents).where(eq(incidents.configId, ALLIANZ_DEMO_CONFIG_ID)),
        testDb.select().from(deployGates).where(eq(deployGates.configId, ALLIANZ_DEMO_CONFIG_ID)),
      ]);

      assert.equal(projectRows.length, 23);
      const existingProject = projectRows.find(p => p.id === existingProjectId);
      assert.ok(existingProject, "Pre-existing Allianz project must remain present");
      assert.equal(existingProject.description, "Pre-existing owner-authored Allianz initiative.");
      assert.equal(existingProject.budgetTotal, "24");

      const workPackageProjects = ALLIANZ_WORK_PACKAGES.map(spec => {
        const id = `${ALLIANZ_DEMO_CONFIG_ID}-modeled-work-${spec.slug}`;
        const row = projectRows.find(p => p.id === id);
        assert.ok(row, `Missing expanded project for ${spec.slug}`);
        return { spec, id, row };
      });

      // Varied statuses, completion ratios, and governance readiness (not all-Planning, 0/3).
      const statusCounts = Object.fromEntries(
        ["planning", "active", "at-risk", "delayed", "completed"].map(status => [
          status,
          workPackageProjects.filter(({ row }) => row.status === status).length,
        ]),
      );
      assert.deepEqual(statusCounts, { planning: 3, active: 10, "at-risk": 4, delayed: 2, completed: 3 });

      const completionRatios = new Set(
        workPackageProjects.map(({ row }) => `${row.deliverablesDone}/${row.deliverablesTotal}`),
      );
      assert.ok(completionRatios.size > 12, `Expected >12 varied completion ratios, got ${completionRatios.size}`);
      assert.equal(workPackageProjects.filter(({ row }) => row.deliverablesDone === 0).length, 3);

      const readinessScores = new Set(
        workPackageProjects.map(({ id }) => caseRows.find(c => c.id === `${id}-case`)?.goNoGoScore),
      );
      assert.deepEqual([...readinessScores].sort(), ["0/3", "1/3", "2/3", "3/3"]);

      // Child story/task/feature states, milestones, KPIs, business cases, risks, and dependencies agree.
      for (const { spec, id, row } of workPackageProjects) {
        const m = buildAllianzWorkPackageScenario(spec.slug, SNAPSHOT_NOW);
        assert.equal(row.status, m.status);
        assert.equal(row.deliverablesDone, m.done);
        assert.equal(row.deliverablesTotal, m.total);
        assert.equal(row.scopeTotal, 9);
        assert.equal(row.scopeDelivered, m.scopeDelivered);
        assert.equal(row.safeStage, m.safeStage);
        assert.equal(row.okrProgress, m.progress);
        assert.equal(row.epicProgress, `${m.progress}%`);
        assert.ok(row.description?.includes(WORK_PACKAGE_SCENARIO_NOTICE), `Project ${spec.slug} missing synthetic notice`);
        assert.ok(row.aiInsight?.includes(WORK_PACKAGE_SCENARIO_NOTICE), `Project ${spec.slug} aiInsight missing synthetic notice`);

        const epic = epicRows.find(e => e.id === row.epicId);
        assert.ok(epic, `Missing epic for ${spec.slug}`);
        assert.equal(epic.status, m.safeStage);
        assert.equal(epic.progress, String(m.progress));
        assert.ok(epic.description?.includes(WORK_PACKAGE_SCENARIO_NOTICE));

        // 3 features -> 9 stories -> 18 tasks.
        const pkgFeatures = featureRows.filter(f => f.projectId === id);
        assert.equal(pkgFeatures.length, 3);
        let doneStoryCount = 0;
        let inProgressStoryCount = 0;
        for (let fi = 0; fi < 3; fi++) {
          const featureId = `${id}-feature-${fi}`;
          const feature = pkgFeatures.find(f => f.id === featureId);
          assert.ok(feature);
          const expectedDoneStories = Math.max(0, Math.min(3, m.scopeDelivered - fi * 3));
          const expectedFeatureStatus = expectedDoneStories === 3
            ? "done"
            : fi * 3 <= m.scopeDelivered && m.status !== "planning" && m.status !== "completed"
              ? "in-progress"
              : "backlog";
          assert.equal(feature.status, expectedFeatureStatus);
          assert.equal(feature.storyPoints, "15");
          assert.equal(feature.completedPoints, String(expectedDoneStories * 5));
          assert.ok(feature.description?.includes(WORK_PACKAGE_SCENARIO_NOTICE));

          for (let si = 0; si < 3; si++) {
            const storyId = `${featureId}-story-${si}`;
            const story = storyRows.find(s => s.id === storyId);
            assert.ok(story);
            const isDone = fi * 3 + si < m.scopeDelivered;
            const isWorking = fi * 3 + si === m.scopeDelivered && !["planning", "completed"].includes(m.status);
            const expectedStoryStatus = isDone ? "done" : isWorking ? "in-progress" : "backlog";
            assert.equal(story.status, expectedStoryStatus);
            if (isDone) doneStoryCount++;
            if (isWorking) inProgressStoryCount++;

            const storyTasks = taskRows.filter(t => t.storyId === storyId);
            assert.equal(storyTasks.length, 2);
            const expectedTaskStatus = isDone ? "done" : isWorking ? "in-progress" : "todo";
            for (const task of storyTasks) {
              assert.equal(task.status, expectedTaskStatus);
              assert.equal(task.assignee, isDone || isWorking ? "Synthetic delivery team" : null);
            }
          }
        }
        assert.equal(doneStoryCount, m.scopeDelivered);
        if (m.status === "planning" || m.status === "completed") {
          assert.equal(inProgressStoryCount, 0);
        } else if (m.scopeDelivered < 9) {
          assert.equal(inProgressStoryCount, 1);
        }

        // 4 milestones within project window, statuses agree with scenario.
        const pkgMilestones = milestoneRows.filter(ms => ms.projectId === id);
        assert.equal(pkgMilestones.length, 4);
        let completedMilestones = 0;
        for (let i = 0; i < 4; i++) {
          const ms = pkgMilestones.find(item => item.id === `${id}-milestone-${i}`);
          assert.ok(ms);
          const expectedMsStatus = i < m.milestoneDone
            ? "completed"
            : m.status === "delayed" && i === m.milestoneDone
              ? "delayed"
              : "pending";
          assert.equal(ms.status, expectedMsStatus);
          if (ms.status === "completed") completedMilestones++;
          assert.ok(ms.targetDate && row.startDate && row.endDate);
          assert.ok(ms.targetDate >= row.startDate && ms.targetDate <= row.endDate);
          assert.ok(ms.deliverables?.includes(WORK_PACKAGE_SCENARIO_NOTICE));
        }
        assert.equal(completedMilestones, m.milestoneDone);

        // Primary KPI + modeled completion KPI agree with scenario and milestones.
        const primaryKpi = kpiRows.find(k => k.id === `${id}-kpi`);
        assert.ok(primaryKpi);
        assert.equal(primaryKpi.baselineValue, m.baseline);
        assert.equal(primaryKpi.targetValue, m.target);
        assert.equal(primaryKpi.currentValue, m.current);
        assert.equal(primaryKpi.improvementDirection, m.improvementDirection);
        assert.equal(primaryKpi.dataSource, WORK_PACKAGE_SCENARIO_NOTICE);

        const completionKpi = kpiRows.find(k => k.id === `${id}-kpi-modeled-completion`);
        assert.ok(completionKpi);
        assert.equal(completionKpi.currentValue, String(Math.round((completedMilestones / 4) * 1000) / 10));
        assert.match(completionKpi.dataSource ?? "", /^Modeled synthetic delivery planning records/i);

        // Business case readiness and risk agree.
        const bc = caseRows.find(c => c.id === `${id}-case`);
        assert.ok(bc);
        const expectedBcStatus = m.readiness === 3 ? "approved" : m.readiness === 0 ? "draft" : "in-review";
        const expectedRisk = m.status === "at-risk" || m.status === "delayed" ? "high" : m.status === "completed" ? "low" : "medium";
        assert.equal(bc.status, expectedBcStatus);
        assert.equal(bc.goNoGoScore, `${m.readiness}/3`);
        assert.equal(bc.governanceStage, m.safeStage);
        assert.equal(bc.riskLevel, expectedRisk);
        assert.ok(bc.source?.includes(WORK_PACKAGE_SCENARIO_NOTICE));

        const risk = riskRows.find(r => r.id === `${id}-risk`);
        assert.ok(risk);
        assert.equal(risk.status, m.status === "completed" ? "mitigated" : "open");
        assert.equal(risk.mitigation, WORK_PACKAGE_SCENARIO_NOTICE);

        // Dependencies agree with target package status.
        const pkgDeps = depRows.filter(d => d.projectId === id);
        assert.equal(pkgDeps.length, spec.dependsOn.length);
        for (const dep of pkgDeps) {
          const targetSlug = dep.targetProjectId!.split("-modeled-work-")[1];
          const target = buildAllianzWorkPackageScenario(targetSlug, SNAPSHOT_NOW);
          const expectedDepStatus = target.status === "completed"
            ? "green"
            : target.status === "planning"
              ? "pending"
              : target.status === "at-risk" || target.status === "delayed"
                ? "red"
                : "amber";
          assert.equal(dep.status, expectedDepStatus);
        }
      }

      // Every Allianz project (including the pre-existing one) has service + telemetry coverage.
      for (const project of projectRows) {
        const linkedServices = serviceRows.filter(s => s.projectId === project.id);
        assert.ok(linkedServices.length >= 1, `Project ${project.id} must have at least one linked service`);
        for (const svc of linkedServices) {
          assert.ok(svc.description?.includes(ALLIANZ_AIOPS_NOTICE), `Service ${svc.id} missing AIOps notice`);
          const slo = svc.slo as Record<string, unknown> | null;
          assert.equal(slo?.source, "simulated");
          assert.equal(slo?.observed, false);
        }
        const keys = new Set(metricRows.filter(mt => mt.projectId === project.id).map(mt => mt.metricKey));
        for (const requiredKey of PROJECT_TELEMETRY_KEYS) {
          assert.ok(keys.has(requiredKey), `Project ${project.id} missing telemetry metric ${requiredKey}`);
        }
      }

      // Service connectivity graph has no isolated services.
      const connectedServiceIds = new Set<string>();
      for (const edge of serviceDepRows) {
        connectedServiceIds.add(edge.upstreamId);
        connectedServiceIds.add(edge.downstreamId);
      }
      for (const svc of serviceRows) {
        assert.ok(connectedServiceIds.has(svc.id), `Service ${svc.id} should be connected in dependency graph`);
      }

      // Legacy claims-pred-engine service was linked to its catalog target and labeled simulated.
      const claimsService = serviceRows.find(s => s.id === claimsServiceId);
      assert.ok(claimsService);
      assert.equal(claimsService.projectId, `${ALLIANZ_DEMO_CONFIG_ID}-modeled-work-claims-document-triage`);
      const legacyIncident = incidentRows.find(i => i.id === `${ALLIANZ_DEMO_CONFIG_ID}-legacy-open-incident`);
      assert.ok(legacyIncident);
      assert.match(legacyIncident.title, /\[Simulated\]/i);

      // Deploy gates seeded for the 4-project non-planning cohort and labeled simulated.
      assert.equal(gateRows.length, 4);
      for (const gate of gateRows) {
        assert.match(gate.rationale ?? "", /\[Simulated\]/i);
      }

      // Non-Allianz tenant remained completely unchanged.
      assert.equal(await snapshotTenantState(testDb, NON_ALLIANZ_CONFIG_ID), otherTenantBefore);
    });
  },
);

test(
  "repeating expansion and enrichment reconciliation preserves later owner edits and remains idempotent",
  { skip: !process.env.DATABASE_URL },
  async () => {
    await withIsolatedSchema(async testDb => {
      await seedAllianzAndControlTenants(testDb);
      const otherTenantBefore = await snapshotTenantState(testDb, NON_ALLIANZ_CONFIG_ID);

      // Initial expansion + refresh.
      await expandAllianzPortfolio(ALLIANZ_DEMO_CONFIG_ID, SNAPSHOT_NOW, testDb);
      await reconcileAllianzWorkPackageRefresh(ALLIANZ_DEMO_CONFIG_ID, { now: SNAPSHOT_NOW, database: testDb });

      // Simulate owner edits on an at-risk package and a planning package.
      const editedId = `${ALLIANZ_DEMO_CONFIG_ID}-modeled-work-direct-policy-self-service`;
      const planningId = `${ALLIANZ_DEMO_CONFIG_ID}-modeled-work-partner-protection-handoff`;

      await testDb.update(projects).set({
        status: "active",
        deliverablesDone: 8,
        okrProgress: 89,
        epicProgress: "89%",
        aiInsight: "Owner-updated status after pilot sign-off.",
      }).where(eq(projects.id, editedId));

      await testDb.update(projects).set({
        status: "active",
        deliverablesDone: 2,
        okrProgress: 33,
      }).where(eq(projects.id, planningId));

      await testDb.update(features).set({ status: "done", completedPoints: "15" })
        .where(eq(features.id, `${editedId}-feature-2`));
      await testDb.update(stories).set({ status: "done" })
        .where(eq(stories.id, `${editedId}-feature-2-story-0`));
      await testDb.update(tasks).set({ status: "done", assignee: "Owner squad" })
        .where(eq(tasks.id, `${editedId}-feature-2-story-0-task-0`));
      await testDb.update(milestones).set({ status: "completed" })
        .where(eq(milestones.id, `${editedId}-milestone-2`));
      await testDb.update(kpis).set({
        currentValue: "88.5",
        dataSource: "Owner-recorded Q4 operational measurement",
      }).where(eq(kpis.id, `${editedId}-kpi`));
      await testDb.update(businessCases).set({
        status: "approved",
        goNoGoScore: "3/3",
      }).where(eq(businessCases.id, `${editedId}-case`));
      await testDb.update(risks).set({ status: "mitigated" })
        .where(eq(risks.id, `${editedId}-risk`));
      await testDb.update(services).set({ status: "healthy" })
        .where(eq(services.projectId, editedId));
      await testDb.update(projectMetrics).set({ currentValue: "1.04", previousValue: "0.99" })
        .where(eq(projectMetrics.id, `${editedId}-modeled-telemetry-spi`));

      const serviceCountBefore = (await testDb.select().from(services).where(eq(services.configId, ALLIANZ_DEMO_CONFIG_ID))).length;
      const metricCountBefore = (await testDb.select().from(projectMetrics).where(eq(projectMetrics.configId, ALLIANZ_DEMO_CONFIG_ID))).length;
      const gateCountBefore = (await testDb.select().from(deployGates).where(eq(deployGates.configId, ALLIANZ_DEMO_CONFIG_ID))).length;

      // Re-run expansion, standalone variation, and full enrichment refresh.
      const reExpansion = await expandAllianzPortfolio(ALLIANZ_DEMO_CONFIG_ID, LATER_NOW, testDb);
      assert.equal(reExpansion.inserted, 0);
      assert.equal(reExpansion.workPackageScenariosUpdated, 0);

      const reVariation = await reconcileAllianzWorkPackageVariation(ALLIANZ_DEMO_CONFIG_ID, LATER_NOW, testDb);
      assert.equal(reVariation.workPackageScenariosUpdated, 0);

      const reRefresh = await reconcileAllianzWorkPackageRefresh(ALLIANZ_DEMO_CONFIG_ID, {
        now: LATER_NOW,
        database: testDb,
      });
      assert.equal(reRefresh.workPackageVariation.workPackageScenariosUpdated, 0);
      assert.equal(reRefresh.telemetryCompletion.projectTelemetryInserted, 0);
      assert.equal(reRefresh.aiopsCoverage.aiopsServicesInserted, 0);
      assert.equal(reRefresh.aiopsCoverage.aiopsDependencyEdgesInserted, 0);

      // A second back-to-back refresh with no further edits is strictly idempotent.
      const secondRefresh = await reconcileAllianzWorkPackageRefresh(ALLIANZ_DEMO_CONFIG_ID, {
        now: LATER_NOW,
        database: testDb,
      });
      assert.equal(secondRefresh.workPackageVariation.workPackageScenariosUpdated, 0);
      assert.equal(secondRefresh.telemetryCompletion.projectTelemetryInserted, 0);
      assert.equal(secondRefresh.telemetryCompletion.modeledProjectKpisUpdated, 0);
      assert.equal(secondRefresh.telemetryCompletion.modeledProjectKpisInserted, 0);
      assert.equal(secondRefresh.aiopsCoverage.aiopsServicesInserted, 0);
      assert.equal(secondRefresh.aiopsCoverage.aiopsGatesInserted, 0);
      assert.equal(secondRefresh.aiopsCoverage.aiopsDependencyEdgesInserted, 0);

      // Owner edits remain intact.
      const [editedProject] = await testDb.select().from(projects).where(eq(projects.id, editedId));
      assert.equal(editedProject.status, "active");
      assert.equal(editedProject.deliverablesDone, 8);
      assert.equal(editedProject.okrProgress, 89);
      assert.equal(editedProject.aiInsight, "Owner-updated status after pilot sign-off.");

      const [editedPlanning] = await testDb.select().from(projects).where(eq(projects.id, planningId));
      assert.equal(editedPlanning.status, "active");
      assert.equal(editedPlanning.deliverablesDone, 2);
      assert.equal(editedPlanning.okrProgress, 33);

      const [editedFeature] = await testDb.select().from(features).where(eq(features.id, `${editedId}-feature-2`));
      assert.equal(editedFeature.status, "done");
      assert.equal(editedFeature.completedPoints, "15");

      const [editedStory] = await testDb.select().from(stories).where(eq(stories.id, `${editedId}-feature-2-story-0`));
      assert.equal(editedStory.status, "done");

      const [editedTask] = await testDb.select().from(tasks).where(eq(tasks.id, `${editedId}-feature-2-story-0-task-0`));
      assert.equal(editedTask.status, "done");
      assert.equal(editedTask.assignee, "Owner squad");

      const [editedMilestone] = await testDb.select().from(milestones).where(eq(milestones.id, `${editedId}-milestone-2`));
      assert.equal(editedMilestone.status, "completed");

      const [editedPrimaryKpi] = await testDb.select().from(kpis).where(eq(kpis.id, `${editedId}-kpi`));
      assert.equal(editedPrimaryKpi.currentValue, "88.5");
      assert.equal(editedPrimaryKpi.dataSource, "Owner-recorded Q4 operational measurement");

      // Modeled completion KPI reflects the owner's newly completed milestone (3 of 4 = 75%).
      const [completionKpi] = await testDb.select().from(kpis).where(eq(kpis.id, `${editedId}-kpi-modeled-completion`));
      assert.equal(completionKpi.currentValue, "75");

      const [editedCase] = await testDb.select().from(businessCases).where(eq(businessCases.id, `${editedId}-case`));
      assert.equal(editedCase.status, "approved");
      assert.equal(editedCase.goNoGoScore, "3/3");

      const [editedRisk] = await testDb.select().from(risks).where(eq(risks.id, `${editedId}-risk`));
      assert.equal(editedRisk.status, "mitigated");

      const [editedService] = await testDb.select().from(services).where(eq(services.projectId, editedId));
      assert.equal(editedService.status, "healthy");

      const [editedSpi] = await testDb.select().from(projectMetrics).where(eq(projectMetrics.id, `${editedId}-modeled-telemetry-spi`));
      assert.equal(editedSpi.currentValue, "1.04");
      assert.equal(editedSpi.previousValue, "0.99");

      // No duplicate services or metrics on replay (gates only grow if a newly-active project enters the cohort).
      assert.equal((await testDb.select().from(services).where(eq(services.configId, ALLIANZ_DEMO_CONFIG_ID))).length, serviceCountBefore);
      assert.equal((await testDb.select().from(projectMetrics).where(eq(projectMetrics.configId, ALLIANZ_DEMO_CONFIG_ID))).length, metricCountBefore);
      assert.ok((await testDb.select().from(deployGates).where(eq(deployGates.configId, ALLIANZ_DEMO_CONFIG_ID))).length >= gateCountBefore);

      // Non-Allianz tenant still completely unchanged.
      assert.equal(await snapshotTenantState(testDb, NON_ALLIANZ_CONFIG_ID), otherTenantBefore);
    });
  },
);

test(
  "non-Allianz tenants are rejected by Allianz reconcilers and remain untouched by shared enrichment refresh",
  { skip: !process.env.DATABASE_URL },
  async () => {
    await withIsolatedSchema(async testDb => {
      await seedAllianzAndControlTenants(testDb);
      const otherTenantBefore = await snapshotTenantState(testDb, NON_ALLIANZ_CONFIG_ID);

      // Allianz-only entry points must refuse non-Allianz tenants.
      await assert.rejects(
        () => expandAllianzPortfolio(NON_ALLIANZ_CONFIG_ID, SNAPSHOT_NOW, testDb),
        /Allianz/,
      );
      await assert.rejects(
        () => reconcileAllianzWorkPackageVariation(NON_ALLIANZ_CONFIG_ID, SNAPSHOT_NOW, testDb),
        /Allianz/,
      );
      await assert.rejects(
        () => reconcileAllianzAiopsCoverage(NON_ALLIANZ_CONFIG_ID, testDb),
        /Allianz/,
      );

      // Shared enrichment refresh for a non-Allianz tenant skips Allianz variation/AIOps
      // and preserves existing planning status, 0/3 business case, and authored KPIs.
      const nonAllianzRefresh = await reconcileAllianzWorkPackageRefresh(NON_ALLIANZ_CONFIG_ID, {
        now: SNAPSHOT_NOW,
        database: testDb,
      });
      assert.deepEqual(nonAllianzRefresh.workPackageVariation, {});
      assert.deepEqual(nonAllianzRefresh.aiopsCoverage, {});
      assert.equal(nonAllianzRefresh.telemetryCompletion.projectTelemetryInserted, 0);
      assert.equal(nonAllianzRefresh.telemetryCompletion.modeledProjectKpisUpdated, 0);
      assert.equal(nonAllianzRefresh.telemetryCompletion.modeledProjectKpisInserted, 0);

      assert.equal(await snapshotTenantState(testDb, NON_ALLIANZ_CONFIG_ID), otherTenantBefore);
    });
  },
);
