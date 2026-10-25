import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "../server/db";
import { ALLIANZ_VRO_CONFIG_ID, businessCaseVroInputs, calculateVroValue, getVroArea } from "../shared/vroAgent";
import { businessCaseIntakeSchema, calculateCaseFinancials, newBusinessCaseLifecycle } from "../shared/businessCaseLifecycle";
import { applyVroPortfolio, createVroPortfolio, parseVroPortfolio, vroPortfolioTotals } from "../shared/vroPortfolio";
import { applyValueOperation, synchronizeValueCase } from "../shared/valueOperationsEngine";
import { createValueOperations } from "../shared/valueOperations";
import { processQueuedValueAnalysis, reconcileValueCaseTx, synchronizeValueCaseTx, updateMeasuredViews } from "../server/valueOperationsRoutes";
import { financialNarrativeContext, financialNarrativeError, publishFinancialAnalysisNotices } from "../shared/valueFinancialNarrative";
import { publishValueFinanceReviews } from "../shared/valueFinanceReviews";
import { businessCaseLifecycles, businessCases, projects, kpis, keyResults, okrs, projectMetrics, valueOperationsWorkspaces,
  vroPortfolioWorkspaces } from "../shared/schema";

test("shared measurements and approved amendments reconcile KPI, KR, OKR and VRO atomically without persistent fixture data",
  { skip: process.env.RUN_DB_INTEGRATION !== "1" }, async () => {
    const marker = randomUUID(), rollback = new Error("intentional fixture rollback");
    try {
      await db.transaction(async tx => {
        const configId = ALLIANZ_VRO_CONFIG_ID;
        const intake = businessCaseIntakeSchema.parse({
          name: "Transactional value validation " + marker, problem: "Validate the shared value measurement transaction.",
          intendedOutcome: "Reconcile all existing value views", sponsor: "Test sponsor", businessOwner: "Test owner",
          divisionId: "validation-segment", portfolioId: null, valueStreamId: null, scope: "Temporary transaction only",
          alternatives: "Do not create a persistent fixture", dependencies: "", risksAndMitigations: "Always roll this transaction back.",
          accountingType: "opex", investment: 100000, currency: "EUR", documents: [],
          criteria: [{ id: "fit", name: "Fit", weight: 50, score: 80, evidence: "Test only" }, { id: "value", name: "Value", weight: 50, score: 80, evidence: "Test only" }],
          measures: [{ id: "effort", objective: "Reduce work", keyResult: "Reduce handling effort", kpi: "Handling effort",
            category: "capacity", improvementDirection: "lower", baseline: 100, current: 20, target: 0, unit: "minutes",
            period: "FY2026", targetDate: "2026-12-31", owner: "Test owner", cadence: "monthly", formula: "Mean minutes per unit" }],
          financials: { volume: 10000, unitCost: 10, expectedBenefitPct: 25, operatingCost: 1000, cashConversionPct: 50,
            implementationCost: 10000, currency: "EUR", period: "FY2026" },
          skillBundle: [{ skillId: "benefit-assurance", version: "1", trigger: "measurement", dependsOn: [], responsibility: "Assurance" }],
          existingProjectId: null, existingBenefitId: null,
        });
        const [project] = await tx.insert(projects).values({ configId, name: intake.name, status: "completed" }).returning();
        const [businessCase] = await tx.insert(businessCases).values({ configId, name: intake.name, description: intake.problem,
          category: "Strategic value assessment", divisionName: "Transactional validation", status: "approved", riskLevel: "medium",
          investment: "EUR 100000", linkedProjects: [], goNoGoCriteria: [], stakeholderFeedback: [], pipelineSchedule: [], aiRecommendations: [] }).returning();
        const record = newBusinessCaseLifecycle({ caseId: businessCase.id, configId, actorId: "validation-owner", intake });
        record.stage = "converted"; record.projectId = project.id; record.vroBenefitId = marker;
        record.decisions.push({ id: marker, gate: "investment", decision: "approve", actorId: "validation-finance", actorRole: "admin",
          notes: "Transaction-local test approval", at: new Date().toISOString(), revision: 1, snapshot: structuredClone(intake) });
        await synchronizeValueCaseTx(tx, record);
        const [workspace] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
        await tx.insert(kpis).values({ id: `business-case:${record.caseId}:kpi:1`, configId, projectId: project.id,
          name: "Handling effort", currentValue: "20", targetValue: "0", baselineValue: "100", unit: "minutes", dataSource: "Approved strategic business case" });
        await tx.insert(okrs).values({ id: `business-case:${record.caseId}:objective:1`, configId, objective: "Reduce work" });
        await tx.insert(keyResults).values({ id: `business-case:${record.caseId}:key-result:1`, configId,
          okrId: `business-case:${record.caseId}:objective:1`, description: "Reduce handling effort", currentValue: "20",
          targetValue: "0", baselineValue: "100", unit: "minutes" });
        await tx.insert(projectMetrics).values({ projectId: project.id, configId, projectName: project.name,
          metricKey: `business-case-${record.caseId}-1`, metricName: "Handling effort", currentValue: "20", threshold: "0", unit: "minutes",
          direction: "lower_is_better", agentOwner: "okr" });
        await tx.insert(vroPortfolioWorkspaces).values({ configId, state: createVroPortfolio() }).onConflictDoNothing();
        const [vroRow] = await tx.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId)).for("update");
        const vro = parseVroPortfolio(vroRow.state, configId);
        vro.benefits.unshift({ id: marker, name: intake.name, projectId: project.id, owner: "Test owner", route: "Validation",
          phase: 0, baselinePeriod: "FY2026", version: 1, inputs: getVroArea("retail").defaults, adopted: true,
          metric: "Handling effort", baseline: 100, target: 0, current: 20, unit: "minutes", baselineReference: "Transactional validation baseline" });
        await tx.update(vroPortfolioWorkspaces).set({ state: vro }).where(eq(vroPortfolioWorkspaces.configId, configId));
        let state = applyValueOperation(workspace.state, { id: randomUUID(), expectedVersion: workspace.state.version,
          command: { type: "actual", caseId: record.caseId, measureId: "effort", value: 50,
            observedAt: new Date().toISOString(), evidence: "", note: "Transactional observation" } },
          { id: "validation-owner", role: "editor" }, { record }).state;
        await updateMeasuredViews(tx, record, state, false, "effort");
        const measureFinding = state.reviews.find(review => review.caseId === record.caseId && review.kind === "recommendation");
        assert.ok(measureFinding);
        assert.equal(measureFinding.status, "pending");
        assert.equal(measureFinding.sourceEventId, state.events.find(event => event.caseId === record.caseId && event.type === "measurement")?.id);
        const financialBridge = calculateCaseFinancials(intake.financials!);
        assert.equal(financialBridge.netAnnualCapacity, 24000);
        assert.equal(financialBridge.annualCashBenefit, 12000);
        const [measuredVroRow] = await tx.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId));
        const measuredVro = parseVroPortfolio(measuredVroRow.state, configId);
        const measuredBenefit = measuredVro.benefits.find(b => b.id === marker)!;
        assert.deepEqual(measuredBenefit.inputs, businessCaseVroInputs(intake.financials!));
        assert.deepEqual(measuredVro.actions.filter(action => action.benefitId === marker).map(action => action.title).sort(),
          ["Reconcile cash conversion", "Reconcile released capacity", "Validate service-quality guardrails"].sort());
        const ownerResponse = applyValueOperation(state, { id: randomUUID(), expectedVersion: state.version,
          command: { type: "decide", reviewId: measureFinding.id, decision: "approve", note: "Owner accepted the recovery plan and will validate the next measure." } },
          { id: "validation-owner", role: "editor" }, { record, now: new Date().toISOString() });
        state = ownerResponse.state;
        const respondedFinding = state.reviews.find(review => review.id === measureFinding.id)!;
        assert.equal(respondedFinding.status, "approved");
        assert.equal(respondedFinding.decisions.at(-1)?.actor, "validation-owner");
        assert.equal(state.notifications.find(notice => notice.reviewId === measureFinding.id)?.status, "completed");
        assert.ok(state.events.some(event => event.caseId === record.caseId && event.type === "review_decision" && event.aiStatus === "queued"));
        const [metric] = await tx.select().from(kpis).where(and(eq(kpis.configId, configId), eq(kpis.projectId, project.id)));
        const [kr] = await tx.select().from(keyResults).where(eq(keyResults.id, `business-case:${record.caseId}:key-result:1`));
        const [objective] = await tx.select().from(okrs).where(eq(okrs.id, `business-case:${record.caseId}:objective:1`));
        assert.equal(Number(metric.currentValue), 50); assert.equal(Number(metric.baselineValue), 100);
        assert.equal(Number(kr.progress), 50); assert.equal(Number(objective.overallProgress), 50);
        const requestId = randomUUID();
        state = applyValueOperation(state, { id: requestId, expectedVersion: state.version, command: { type: "amendment",
          caseId: record.caseId, investment: 120000, financials: intake.financials,
          measures: [{ ...intake.measures[0], target: -20 }], note: "Amend the planning target" } },
          { id: "validation-owner", role: "editor" }, { record }).state;
        const approved = applyValueOperation(state, { id: randomUUID(), expectedVersion: state.version,
          command: { type: "decide", reviewId: requestId, decision: "approve", note: "Independent test approval" } },
          { id: "validation-finance", role: "admin" }, { record });
        await updateMeasuredViews(tx, approved.record!, approved.state, true);
        const [updated] = await tx.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId));
        const benefit = updated.state.benefits.find(b => b.id === marker)!;
        // First measurement reconciles the case inputs (version 2); the approved
        // amendment records a distinct baseline revision (version 3).
        assert.equal(benefit.current, 50); assert.equal(benefit.target, -20); assert.equal(benefit.version, 3);
        const approvedBaseline = updated.state.reviews.find(r => r.benefitId === marker && r.benefitVersion === 3 && r.kind === "baseline");
        assert.ok(approvedBaseline);
        assert.equal(approvedBaseline.decision, "approve");
        assert.equal(approvedBaseline.actor, "validation-finance");
        assert.match(approvedBaseline.notes, /Independent test approval/);
        assert.equal(approvedBaseline.snapshot.target, -20);
        assert.equal(approved.state.baselines.find(b => b.caseId === record.caseId)!.intake.measures[0].target, 0);
         await tx.insert(businessCaseLifecycles).values({ configId, businessCaseId: record.caseId, state: approved.record! });
         await tx.update(valueOperationsWorkspaces).set({ state: approved.state }).where(eq(valueOperationsWorkspaces.configId, configId));
          // Establish fingerprints after delivery is complete. Outcome measurement
          // remains available after completion, stop, and rejection of delivery.
         await reconcileValueCaseTx(tx, configId, record.caseId);
          await tx.execute("SAVEPOINT stopped_delivery");
          await tx.update(projects).set({ status: "stopped" }).where(eq(projects.id, project.id));
         await tx.update(kpis).set({ currentValue: "90", dataSource: "Finance warehouse", dataSourceUrl: "https://example.test/finance",
           lastMeasuredDate: new Date().toISOString().slice(0, 10) }).where(eq(kpis.id, metric.id));
         await reconcileValueCaseTx(tx, configId, record.caseId);
         const [observed] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
         const observation = observed.state.observations.find(o => o.caseId === record.caseId)!;
         assert.equal(observation.value, 90); assert.equal(observation.source, "source");
         assert.equal(observed.state.closedCases[record.caseId], undefined);
         assert.ok(observed.state.reviews.some(r => r.caseId === record.caseId && r.status === "pending" && r.sourceEventId === observation.id));
          const stopEvent = observed.state.events.find(event => event.caseId === record.caseId && event.type === "delivery");
          assert.ok(stopEvent?.material);
          assert.match(stopEvent!.summary, /stopped/i);
         const [sourceKr] = await tx.select().from(keyResults).where(eq(keyResults.id, kr.id));
         assert.equal(Number(sourceKr.currentValue), 90);
         const [sourceVro] = await tx.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId));
         assert.equal(sourceVro.state.benefits.find(b => b.id === marker)!.current, 90);
          const [savedCase] = await tx.select().from(businessCaseLifecycles).where(eq(businessCaseLifecycles.businessCaseId, record.caseId));
          assert.equal(savedCase.state.decisions.find(decision => decision.id === marker)?.decision, "approve");
          assert.equal(savedCase.state.decisions.find(decision => decision.id === marker)?.actorId, "validation-finance");
          // Rollback removes the delivery event, fingerprint, measurement, and derived views.
          await tx.execute("ROLLBACK TO SAVEPOINT stopped_delivery");
         const [rolledKr] = await tx.select().from(keyResults).where(eq(keyResults.id, kr.id));
         assert.equal(Number(rolledKr.currentValue), 50);
         const [rolledWorkspace] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
         assert.ok(!rolledWorkspace.state.observations.some(o => o.id === observation.id));
         await reconcileValueCaseTx(tx, configId, record.caseId);
         const [once] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
         await reconcileValueCaseTx(tx, configId, record.caseId);
         const [twice] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
         assert.deepEqual(twice.state, once.state);
         // A mismatched tenant must not update either measurement or its fingerprint.
         await reconcileValueCaseTx(tx, "another-tenant", record.caseId);
         const [scoped] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
         assert.deepEqual(scoped.state, twice.state);
          await tx.execute("SAVEPOINT rejected_delivery");
          await tx.update(projects).set({ status: "rejected" }).where(eq(projects.id, project.id));
          await tx.update(kpis).set({ currentValue: "80", lastMeasuredDate: new Date().toISOString().slice(0, 10) }).where(eq(kpis.id, metric.id));
          await reconcileValueCaseTx(tx, configId, record.caseId);
          const [rejectedDelivery] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
          assert.equal(rejectedDelivery.state.observations.find(o => o.caseId === record.caseId)?.value, 80);
          assert.ok(rejectedDelivery.state.events.some(event => event.caseId === record.caseId && event.type === "delivery" && event.material && /rejected/i.test(event.summary)));
          await tx.execute("ROLLBACK TO SAVEPOINT rejected_delivery");
        throw rollback;
      });
    } catch (error) { if (error !== rollback) throw error; }
    const leaked = await db.select({ id: projects.id }).from(projects).where(eq(projects.name, "Transactional value validation " + marker));
    assert.equal(leaked.length, 0);
  });

test("Y05 dated approved-case measurement reconciles every linked value view and rolls back",
  { skip: process.env.RUN_DB_INTEGRATION !== "1" }, async () => {
    const marker = randomUUID(), rollback = new Error("intentional Y05 fixture rollback");
    const configId = ALLIANZ_VRO_CONFIG_ID;
    const caseId = `y05-case-${marker}`, projectId = `y05-project-${marker}`;
    const foreignConfigId = `unauthorized-${marker}`;
    const kpiId = `business-case:${caseId}:kpi:1`;
    const krId = `business-case:${caseId}:key-result:1`;
    const objectiveId = `business-case:${caseId}:objective:1`;
    const metricKey = `business-case-${caseId}-1`;
    try {
      await db.transaction(async tx => {
        const [project] = await tx.insert(projects).values({
          id: projectId, configId, name: `Y05 rollback project ${marker}`, status: "active",
        }).returning();
        const [businessCase] = await tx.insert(businessCases).values({
          id: caseId, configId, name: `Y05 rollback case ${marker}`, description: "Test-only approved measurement",
          category: "Strategic value assessment", divisionName: "Y05 test segment", status: "approved", riskLevel: "low",
          investment: "EUR 1000", linkedProjects: [], goNoGoCriteria: [], stakeholderFeedback: [], pipelineSchedule: [], aiRecommendations: [],
        }).returning();
        const intake = businessCaseIntakeSchema.parse({
          name: businessCase.name, problem: "Validate dated outcome reconciliation.", intendedOutcome: "One measure reconciles to all views.",
          sponsor: "Test sponsor", businessOwner: "Y05 owner", divisionId: "y05-test-segment", portfolioId: null,
          valueStreamId: null, scope: "Temporary transaction only", alternatives: "No persistent fixture",
          dependencies: "", risksAndMitigations: "Always roll the transaction back.", accountingType: "opex",
          investment: 1000, currency: "EUR", documents: [],
          criteria: [{ id: "fit", name: "Fit", weight: 50, score: 80, evidence: "Test only" },
            { id: "value", name: "Value", weight: 50, score: 80, evidence: "Test only" }],
          measures: [{ id: "outcome", objective: "Improve service", keyResult: "Reduce handling time", kpi: "Handling time",
            category: "capacity", improvementDirection: "lower", baseline: 100, current: 20, target: 0, unit: "minutes",
            period: "FY2026", targetDate: "2026-12-31", owner: "Y05 owner", cadence: "monthly", formula: "Mean minutes per case" }],
          financials: { volume: 100, unitCost: 10, expectedBenefitPct: 25, operatingCost: 100, cashConversionPct: 50,
            implementationCost: 1000, currency: "EUR", period: "FY2026" },
          skillBundle: [{ skillId: "benefit-assurance", version: "1", trigger: "measurement", dependsOn: [], responsibility: "Assurance" }],
          existingProjectId: project.id, existingBenefitId: null,
        });
        const record = newBusinessCaseLifecycle({ caseId: businessCase.id, configId, actorId: "y05-owner", intake });
        record.stage = "approved";
        record.projectId = project.id;
        record.vroBenefitId = marker;
        record.decisions.push({ id: marker, gate: "investment", decision: "approve", actorId: "y05-finance", actorRole: "admin",
          notes: "Test-only approval", at: "2026-05-20T12:00:00.000Z", revision: 1, snapshot: structuredClone(intake) });

        await tx.insert(kpis).values({
          id: kpiId, configId, projectId: project.id, name: "Handling time", currentValue: "20", targetValue: "0",
          baselineValue: "100", unit: "minutes", dataSource: "Approved strategic business case",
        });
        await tx.insert(okrs).values({ id: objectiveId, configId, businessUnitId: "y05-test-segment",
          objective: "Improve service", overallProgress: "20" });
        await tx.insert(keyResults).values({ id: krId, configId, okrId: objectiveId, description: "Reduce handling time",
          currentValue: "20", targetValue: "0", baselineValue: "100", progress: "20", unit: "minutes" });
        await tx.insert(projectMetrics).values({ configId, projectId: project.id, projectName: project.name,
          metricKey, metricName: "Handling time", currentValue: "20", threshold: "0", unit: "minutes",
          direction: "lower_is_better", agentOwner: "okr" });

        // Near-match and foreign-scope rows must not be affected by this case's reconciliation.
        const unrelatedKpi = { id: `unrelated-${marker}`, configId, projectId: project.id, name: "Unrelated KPI",
          currentValue: "7", targetValue: "5", baselineValue: "10", unit: "count", dataSource: "Unrelated source" };
        const foreignKpi = { id: `foreign-${marker}`, configId: foreignConfigId, projectId: project.id, name: "Foreign KPI",
          currentValue: "8", targetValue: "5", baselineValue: "10", unit: "count", dataSource: "Foreign source" };
        await tx.insert(kpis).values([unrelatedKpi, foreignKpi]);
        const unrelatedObjectiveId = `unrelated-objective-${marker}`, foreignObjectiveId = `foreign-objective-${marker}`;
        await tx.insert(okrs).values([
          { id: unrelatedObjectiveId, configId, objective: "Unrelated objective", overallProgress: "13" },
          { id: foreignObjectiveId, configId: foreignConfigId, objective: "Foreign objective", overallProgress: "17" },
        ]);
        await tx.insert(keyResults).values([
          { id: `unrelated-kr-${marker}`, configId, okrId: unrelatedObjectiveId, description: "Unrelated KR", currentValue: "3", progress: "13" },
          { id: `foreign-kr-${marker}`, configId: foreignConfigId, okrId: foreignObjectiveId, description: "Foreign KR", currentValue: "4", progress: "17" },
        ]);
        await tx.insert(projectMetrics).values([
          { configId, projectId: project.id, projectName: project.name, metricKey: `unrelated-${marker}`,
            metricName: "Unrelated metric", currentValue: "11", threshold: "9", unit: "count", agentOwner: "okr" },
          { configId: foreignConfigId, projectId: project.id, projectName: project.name, metricKey,
            metricName: "Foreign metric", currentValue: "12", threshold: "9", unit: "count", agentOwner: "okr" },
        ]);
        const unrelatedBefore = {
          kpis: await tx.select().from(kpis).where(eq(kpis.id, unrelatedKpi.id)),
          foreignKpis: await tx.select().from(kpis).where(eq(kpis.id, foreignKpi.id)),
          okrs: await tx.select().from(okrs).where(eq(okrs.id, unrelatedObjectiveId)),
          foreignOkrs: await tx.select().from(okrs).where(eq(okrs.id, foreignObjectiveId)),
          keyResults: await tx.select().from(keyResults).where(eq(keyResults.id, `unrelated-kr-${marker}`)),
          foreignKeyResults: await tx.select().from(keyResults).where(eq(keyResults.id, `foreign-kr-${marker}`)),
          metrics: await tx.select().from(projectMetrics).where(eq(projectMetrics.metricKey, `unrelated-${marker}`)),
          foreignMetrics: await tx.select().from(projectMetrics).where(eq(projectMetrics.configId, foreignConfigId)),
        };

        const [existingVro] = await tx.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId));
        if (!existingVro) await tx.insert(vroPortfolioWorkspaces).values({ configId, state: createVroPortfolio() });
        const [vroRow] = await tx.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId)).for("update");
        const vro = parseVroPortfolio(vroRow.state, configId);
        vro.benefits.unshift({ id: marker, name: businessCase.name, projectId: project.id, owner: "Y05 owner", route: "Test-only",
          phase: 0, baselinePeriod: "FY2026", version: 1, inputs: businessCaseVroInputs(intake.financials!),
          adopted: true, metric: "Handling time", baseline: 100, target: 0, current: 20, unit: "minutes",
          baselineReference: "Y05 temporary test baseline" });
        await tx.update(vroPortfolioWorkspaces).set({ state: vro }).where(eq(vroPortfolioWorkspaces.configId, configId));

        const observedAt = "2026-05-21T00:00:00.000Z";
        const initial = createValueOperations(configId);
        const unauthorizedEnvelope = { id: randomUUID(), expectedVersion: initial.version,
          command: { type: "actual" as const, caseId, measureId: "outcome", value: 40, observedAt, evidence: "",
            note: "Record dated Y05 measurement." } };
        const initialSnapshot = structuredClone(initial);
        assert.throws(() => applyValueOperation(initial, unauthorizedEnvelope, { id: "y05-viewer", role: "viewer" }, { record, now: "2026-05-22T00:00:00.000Z" }),
          /authorized company editor/i);
        assert.deepEqual(initial, initialSnapshot, "an unauthorized command must leave the operation state unchanged");

        const state = applyValueOperation(initial, { ...unauthorizedEnvelope, id: randomUUID() },
          { id: "y05-owner", role: "editor" }, { record, now: "2026-05-22T00:00:00.000Z" }).state;
        await updateMeasuredViews(tx, record, state, false, "outcome");

        const [measuredKpi] = await tx.select().from(kpis).where(eq(kpis.id, kpiId));
        const [measuredKr] = await tx.select().from(keyResults).where(eq(keyResults.id, krId));
        const [measuredObjective] = await tx.select().from(okrs).where(eq(okrs.id, objectiveId));
        const [measuredMetric] = await tx.select().from(projectMetrics).where(and(
          eq(projectMetrics.metricKey, metricKey), eq(projectMetrics.configId, configId)));
        const [measuredVroRow] = await tx.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId));
        const measuredBenefit = parseVroPortfolio(measuredVroRow.state, configId).benefits.find(benefit => benefit.id === marker)!;
        assert.equal(measuredKpi.currentValue, "40");
        assert.equal(measuredKpi.lastMeasuredDate, "2026-05-21");
        assert.equal(measuredKpi.dataSource, "Owner measurement");
        assert.equal(measuredKr.currentValue, "40");
        assert.equal(measuredKr.progress, "60");
        assert.equal(measuredKr.lastMeasuredDate, "2026-05-21");
        assert.equal(measuredObjective.overallProgress, "60");
        assert.equal(measuredMetric.currentValue, "40");
        assert.equal(measuredBenefit.current, 40);
        assert.deepEqual({
          kpis: await tx.select().from(kpis).where(eq(kpis.id, unrelatedKpi.id)),
          foreignKpis: await tx.select().from(kpis).where(eq(kpis.id, foreignKpi.id)),
          okrs: await tx.select().from(okrs).where(eq(okrs.id, unrelatedObjectiveId)),
          foreignOkrs: await tx.select().from(okrs).where(eq(okrs.id, foreignObjectiveId)),
          keyResults: await tx.select().from(keyResults).where(eq(keyResults.id, `unrelated-kr-${marker}`)),
          foreignKeyResults: await tx.select().from(keyResults).where(eq(keyResults.id, `foreign-kr-${marker}`)),
          metrics: await tx.select().from(projectMetrics).where(eq(projectMetrics.metricKey, `unrelated-${marker}`)),
          foreignMetrics: await tx.select().from(projectMetrics).where(eq(projectMetrics.configId, foreignConfigId)),
        }, unrelatedBefore);
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
    assert.equal((await db.select().from(projects).where(eq(projects.id, projectId))).length, 0,
      "the temporary project must not survive the test transaction");
    assert.equal((await db.select().from(businessCases).where(eq(businessCases.id, caseId))).length, 0,
      "the temporary approved case must not survive the test transaction");
  });

test("Y06 persisted material measurement analysis routes to a human review in a rollback-only Allianz transaction",
  { skip: process.env.RUN_DB_INTEGRATION !== "1" }, async () => {
    const marker = randomUUID(), configId = ALLIANZ_VRO_CONFIG_ID, rollback = new Error("intentional Y06 fixture rollback");
    const caseId = `y06-case-${marker}`, projectId = `y06-project-${marker}`;
    const benefitId = `business-case:${caseId}`;
    const kpiId = `business-case:${caseId}:kpi:1`, objectiveId = `business-case:${caseId}:objective:1`;
    const keyResultId = `business-case:${caseId}:key-result:1`, metricKey = `business-case-${caseId}-1`;
    try {
      await db.transaction(async tx => {
        const [workspaceBefore] = await tx.select().from(valueOperationsWorkspaces)
          .where(eq(valueOperationsWorkspaces.configId, configId)).for("update");
        const isolatedWorkspace = createValueOperations(configId, true);
        if (workspaceBefore) await tx.update(valueOperationsWorkspaces).set({ state: isolatedWorkspace })
          .where(eq(valueOperationsWorkspaces.configId, configId));
        else await tx.insert(valueOperationsWorkspaces).values({ configId, state: isolatedWorkspace });
        const [portfolioBefore] = await tx.select().from(vroPortfolioWorkspaces)
          .where(eq(vroPortfolioWorkspaces.configId, configId)).for("update");
        const portfolio = portfolioBefore ? parseVroPortfolio(portfolioBefore.state, configId) : createVroPortfolio();
        await tx.insert(vroPortfolioWorkspaces).values({ configId, state: portfolio }).onConflictDoNothing();
        const [project] = await tx.insert(projects).values({
          id: projectId, configId, name: `Y06 disposable project ${marker}`, status: "active",
        }).returning();
        const [businessCase] = await tx.insert(businessCases).values({
          id: caseId, configId, name: `Y06 disposable case ${marker}`, description: "Synthetic persistence verification",
          category: "Strategic value assessment", status: "approved", riskLevel: "low", investment: "EUR 1000",
          linkedProjects: [], goNoGoCriteria: [], stakeholderFeedback: [], pipelineSchedule: [], aiRecommendations: [],
        }).returning();
        const intake = businessCaseIntakeSchema.parse({
          name: businessCase.name, problem: "Verify a committed material outcome change.", intendedOutcome: "Persist an accountable review.",
          sponsor: "Synthetic sponsor", businessOwner: "Synthetic owner", divisionId: "y06-test-segment",
          portfolioId: null, valueStreamId: null, scope: "Transaction-local synthetic data",
          alternatives: "No persistent fixture", dependencies: "", risksAndMitigations: "Rollback the test transaction.",
          accountingType: "opex", investment: 1000, currency: "EUR", documents: [],
          criteria: [{ id: "fit", name: "Fit", weight: 50, score: 80, evidence: "Synthetic test" },
            { id: "value", name: "Value", weight: 50, score: 80, evidence: "Synthetic test" }],
          measures: [{ id: "outcome", objective: "Improve service", keyResult: "Reduce handling time", kpi: "Handling time",
            category: "capacity", improvementDirection: "lower", baseline: 100, current: 20, target: 0, unit: "minutes",
            period: "FY2026", targetDate: "2026-12-31", owner: "Synthetic owner", cadence: "monthly",
            formula: "Mean minutes per case" }],
          financials: { volume: 100, unitCost: 10, expectedBenefitPct: 25, operatingCost: 100, cashConversionPct: 50,
            implementationCost: 1000, currency: "EUR", period: "FY2026" },
          skillBundle: [{ skillId: "benefit-assurance", version: "1", trigger: "measurement", dependsOn: [], responsibility: "Assurance" }],
          existingProjectId: project.id, existingBenefitId: null,
        });
        const record = newBusinessCaseLifecycle({ caseId: businessCase.id, configId, actorId: "y06-synthetic-owner", intake });
        record.stage = "converted";
        record.projectId = project.id;
        record.vroBenefitId = benefitId;
        record.decisions.push({ id: `y06-approval-${marker}`, gate: "investment", decision: "approve",
          actorId: "y06-synthetic-finance", actorRole: "admin", notes: "Synthetic test approval",
          at: new Date().toISOString(), revision: 1, snapshot: structuredClone(intake) });
        const state = isolatedWorkspace;
        synchronizeValueCase(state, record, new Date().toISOString());
        await tx.insert(businessCaseLifecycles).values({ configId, businessCaseId: caseId, state: record });
        portfolio.benefits.unshift({ id: benefitId, name: intake.name, projectId: project.id,
          owner: "Synthetic owner", route: "Rollback-only validation", phase: 0, baselinePeriod: "FY2026", version: 1,
          inputs: businessCaseVroInputs(intake.financials!), adopted: true, metric: "Handling time",
          baseline: 100, target: 0, current: 20, unit: "minutes", baselineReference: "Synthetic rollback-only baseline" });
        await tx.update(vroPortfolioWorkspaces).set({ state: portfolio })
          .where(eq(vroPortfolioWorkspaces.configId, configId));
        await tx.insert(kpis).values({ id: kpiId, configId, projectId: project.id, name: "Handling time",
          currentValue: "20", targetValue: "0", baselineValue: "100", unit: "minutes",
          dataSource: "Approved strategic business case" });
        await tx.insert(okrs).values({ id: objectiveId, configId, objective: "Improve service" });
        await tx.insert(keyResults).values({ id: keyResultId, configId, okrId: objectiveId, description: "Reduce handling time",
          currentValue: "20", targetValue: "0", baselineValue: "100", unit: "minutes" });
        await tx.insert(projectMetrics).values({ configId, projectId: project.id, projectName: project.name,
          metricKey, metricName: "Handling time", currentValue: "20", threshold: "0", unit: "minutes",
          direction: "lower_is_better", agentOwner: "okr" });

        const at = new Date().toISOString();
        const changed = applyValueOperation(state, { id: randomUUID(), expectedVersion: state.version,
          command: { type: "actual", caseId, measureId: "outcome", value: 50, observedAt: at, evidence: "",
            note: "Synthetic material measurement for persistence verification." } },
          { id: "y06-synthetic-owner", role: "editor" }, { record, now: at }).state;
        assert.equal(changed.events[0].material, true);
        assert.equal(changed.events[0].aiStatus, "queued");
        assert.equal(changed.reviews[0].status, "pending");
        assert.equal(changed.notifications[0].status, "waiting");
        await updateMeasuredViews(tx, record, changed, false, "outcome");
        await tx.update(valueOperationsWorkspaces).set({ state: changed }).where(eq(valueOperationsWorkspaces.configId, configId));

        const [saved] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
        const savedEvent = saved.state.events.find(event => event.id === changed.events[0].id)!;
        const savedReview = saved.state.reviews.find(review => review.caseId === caseId && review.kind === "recommendation")!;
        assert.equal(savedEvent.aiStatus, "queued", "a material saved change is durably queued without calling a provider");
        assert.equal(savedReview.status, "pending");
        assert.equal(saved.state.notifications.find(notice => notice.reviewId === savedReview.id)?.status, "waiting");
        const [savedKpi] = await tx.select().from(kpis).where(eq(kpis.id, kpiId));
        const [savedKr] = await tx.select().from(keyResults).where(eq(keyResults.id, keyResultId));
        const [savedMetric] = await tx.select().from(projectMetrics).where(eq(projectMetrics.metricKey, metricKey));
        assert.equal(savedKpi.currentValue, "50");
        assert.equal(savedKr.currentValue, "50");
        assert.equal(savedMetric.currentValue, "50");
        const [measuredPortfolioRow] = await tx.select().from(vroPortfolioWorkspaces)
          .where(eq(vroPortfolioWorkspaces.configId, configId));
        const measuredBenefit = parseVroPortfolio(measuredPortfolioRow.state, configId).benefits.find(item => item.id === benefitId)!;
        assert.equal(measuredBenefit.adopted, true);
        assert.equal(measuredBenefit.current, 50);
        if (process.env.RUN_LIVE_VALUE_AI === "1") {
          // Keep both worker persistence transactions on this transaction's connection so the
          // synthetic Allianz rows and VRO benefit can never commit or overlap with live records.
          const originalTransaction = (db as any).transaction;
          (db as any).transaction = (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx);
          try { await processQueuedValueAnalysis(configId); }
          finally { (db as any).transaction = originalTransaction; }
        } else {
          // Default DB integration coverage validates persistence without an AI SDK call.
          const mockedAnalysis = "Synthetic mocked analysis: the saved outcome is materially at risk; the owner should record a recovery plan.";
          savedEvent.aiStatus = "completed";
          const analysisError = financialNarrativeError(mockedAnalysis, financialNarrativeContext({ event: savedEvent }));
          assert.equal(analysisError, null);
          saved.state.analyses.unshift({ id: `y06-analysis-${marker}`, eventId: savedEvent.id, at,
            text: mockedAnalysis, error: analysisError });
          assert.equal(publishFinancialAnalysisNotices(saved.state, { [caseId]: "y06-synthetic-owner" }, at), true);
          saved.state.version++;
          await tx.update(valueOperationsWorkspaces).set({ state: saved.state }).where(eq(valueOperationsWorkspaces.configId, configId));
        }
        const [analyzedRow] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
        const analyzed = analyzedRow.state;
        const analyzedEvent = analyzed.events.find(event => event.id === savedEvent.id)!;
        const analysis = analyzed.analyses.find(item => item.eventId === savedEvent.id)!;
        assert.equal(analyzedEvent.aiStatus, "completed");
        assert.equal(analysis.error, null);
        assert.ok(analysis.text.length > 0);
        const analysisNotice = analyzed.notifications.find(notice => notice.id === `analysis:${analysis.id}`);
        assert.equal(analysisNotice?.recipient, "y06-synthetic-owner");
        assert.equal(analysisNotice?.status, "information");
        assert.equal(analyzed.reviews.find(review => review.id === savedReview.id)?.status, "pending");

        const reviewed = applyValueOperation(analyzed, { id: randomUUID(), expectedVersion: analyzed.version,
          command: { type: "decide", reviewId: savedReview.id, decision: "approve",
            note: "Synthetic owner recorded and accepted the recovery plan." } },
          { id: "y06-synthetic-owner", role: "editor" }, { record, now: at }).state;
        await updateMeasuredViews(tx, record, reviewed, false, "outcome");
        await tx.update(valueOperationsWorkspaces).set({ state: reviewed }).where(eq(valueOperationsWorkspaces.configId, configId));
        const [finalWorkspace] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
        assert.equal(finalWorkspace.state.reviews.find(review => review.id === savedReview.id)?.status, "approved");
        assert.equal(finalWorkspace.state.reviews.find(review => review.id === savedReview.id)?.decisions.at(-1)?.actor,
          "y06-synthetic-owner");
        assert.equal(finalWorkspace.state.notifications.find(notice => notice.reviewId === savedReview.id)?.status, "completed");
        const [finalPortfolioRow] = await tx.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId));
        const finalBenefit = parseVroPortfolio(finalPortfolioRow.state, configId).benefits.find(item => item.id === benefitId)!;
        assert.equal(finalBenefit.adopted, true);
        assert.equal(finalBenefit.current, 50);
        const bridge = calculateCaseFinancials(intake.financials!);
        assert.ok(Number.isFinite(bridge.netAnnualCapacity) && Number.isFinite(bridge.annualCashBenefit));

         // Y08: exercise the distinct Finance cash decision in an isolated,
         // rollback-only synthetic case. The pre-existing returned €0 review is
         // deliberately untouched.
         const financeActorId = "y08-synthetic-finance";
         const financeReviewId = `y08-finance-${marker}`;
         let financePortfolio = parseVroPortfolio(finalPortfolioRow.state, configId);
         const forecastBeforeFinance = vroPortfolioTotals(financePortfolio).forecast;
         financePortfolio = applyVroPortfolio(financePortfolio, {
           id: randomUUID(), expectedVersion: financePortfolio.version,
           command: { type: "review", benefitId, kind: "baseline", decision: "approve", amount: 0,
             notes: "Rollback-only Y08 synthetic baseline review." },
         }, "y08-synthetic-baseline-reviewer");
         const benefitActions = financePortfolio.actions.filter(action => action.benefitId === benefitId && action.cadence !== "quarterly");
         assert.equal(benefitActions.length, 3, "Finance sign-off requires all three conversion actions.");
         for (const action of benefitActions) {
           financePortfolio = applyVroPortfolio(financePortfolio, {
             id: randomUUID(), expectedVersion: financePortfolio.version,
             command: { type: "save_action", action: { ...action, status: "done",
               evidence: "Rollback-only synthetic evidence reconciled for this test." } },
           }, "y06-synthetic-owner");
         }
         const financeBenefit = financePortfolio.benefits.find(item => item.id === benefitId)!;
         const modeledAnnualCash = calculateVroValue(financeBenefit.inputs).annualCashValue;
         assert.ok(modeledAnnualCash > 0, "The synthetic case must have positive modeled cash before testing approval.");
         const approvedCash = Math.min(modeledAnnualCash, Math.max(0.01, Math.round(modeledAnnualCash * 50) / 100));
         const financeNotes = "Synthetic Finance approval for the isolated Y08 persistence rehearsal.";
         financePortfolio = applyVroPortfolio(financePortfolio, {
           id: financeReviewId, expectedVersion: financePortfolio.version,
           command: { type: "review", benefitId, kind: "finance", decision: "approve", amount: approvedCash, notes: financeNotes },
         }, financeActorId);
         const financeReview = financePortfolio.reviews.find(review => review.id === financeReviewId)!;
         assert.equal(financeReview.actor, financeActorId);
         assert.equal(financeReview.notes, financeNotes);
         assert.equal(financeReview.amount, approvedCash);
         assert.equal(vroPortfolioTotals(financePortfolio).delivered, approvedCash);
         assert.equal(vroPortfolioTotals(financePortfolio).forecast, forecastBeforeFinance,
           "Finance-validated cash remains separate from forecast value.");
         await tx.update(vroPortfolioWorkspaces).set({ state: financePortfolio })
           .where(eq(vroPortfolioWorkspaces.configId, configId));

         const [workspaceBeforeFinanceNotice] = await tx.select().from(valueOperationsWorkspaces)
           .where(eq(valueOperationsWorkspaces.configId, configId));
         assert.equal(publishValueFinanceReviews(workspaceBeforeFinanceNotice.state, financePortfolio, [record]), true);
         await tx.update(valueOperationsWorkspaces).set({ state: workspaceBeforeFinanceNotice.state })
           .where(eq(valueOperationsWorkspaces.configId, configId));
         const [publishedFinanceWorkspace] = await tx.select().from(valueOperationsWorkspaces)
           .where(eq(valueOperationsWorkspaces.configId, configId));
         const financeNoticeId = `finance:${financeReviewId}`;
         const financeNotice = publishedFinanceWorkspace.state.notifications.find((notice: any) => notice.id === financeNoticeId)!;
         assert.equal(financeNotice.recipient, record.ownerActorId);
         assert.equal(financeNotice.status, "information");
         assert.deepEqual(financeNotice.readBy, []);
         const financeEvent = publishedFinanceWorkspace.state.events.find((event: any) => event.id === financeNoticeId)!;
         assert.equal(financeEvent.actor, financeActorId);
         assert.equal((financeEvent.snapshot as any).financeReview.notes, financeNotes);

         const financeReceiptRead = applyValueOperation(publishedFinanceWorkspace.state, {
           id: randomUUID(), expectedVersion: publishedFinanceWorkspace.state.version,
           command: { type: "read", notificationId: financeNoticeId },
         }, { id: record.ownerActorId, role: "editor" }, { record, now: at }).state;
         await tx.update(valueOperationsWorkspaces).set({ state: financeReceiptRead })
           .where(eq(valueOperationsWorkspaces.configId, configId));
         const [refreshedFinanceWorkspace] = await tx.select().from(valueOperationsWorkspaces)
           .where(eq(valueOperationsWorkspaces.configId, configId));
         const refreshedFinanceNotice = refreshedFinanceWorkspace.state.notifications.find((notice: any) => notice.id === financeNoticeId)!;
         assert.deepEqual(refreshedFinanceNotice.readBy, [record.ownerActorId],
           "The owner receipt is persisted and visible after refreshing the shared workspace.");
         assert.equal(publishValueFinanceReviews(refreshedFinanceWorkspace.state, financePortfolio, [record]), false,
           "Refresh must not duplicate the Finance notice or replay the decision.");
         const [refreshedPortfolio] = await tx.select().from(vroPortfolioWorkspaces)
           .where(eq(vroPortfolioWorkspaces.configId, configId));
         const refreshedTotals = vroPortfolioTotals(parseVroPortfolio(refreshedPortfolio.state, configId));
         assert.equal(refreshedTotals.delivered, approvedCash);
         assert.equal(refreshedTotals.forecast, forecastBeforeFinance);
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
    assert.equal((await db.select().from(projects).where(eq(projects.id, projectId))).length, 0,
      "the rollback-only project must not survive the test transaction");
    assert.equal((await db.select().from(businessCases).where(eq(businessCases.id, caseId))).length, 0,
      "the rollback-only case must not survive the test transaction");
    const [workspaceAfter] = await db.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
    assert.equal(workspaceAfter?.state.events.some(event => event.caseId === caseId), false,
      "the rollback-only material event must not survive in the shared Allianz workspace");
    assert.equal(workspaceAfter?.state.reviews.some(review => review.caseId === caseId), false,
      "the rollback-only human review must not survive in the shared Allianz workspace");
    const [portfolioAfter] = await db.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId));
    assert.equal(parseVroPortfolio(portfolioAfter.state, configId).benefits.some(benefit => benefit.id === benefitId), false,
      "the rollback-only adopted benefit must not survive in the shared Allianz VRO portfolio");
  });
