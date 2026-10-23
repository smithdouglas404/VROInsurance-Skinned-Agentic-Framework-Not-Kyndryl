import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "../server/db";
import { ALLIANZ_VRO_CONFIG_ID, businessCaseVroInputs, getVroArea } from "../shared/vroAgent";
import { businessCaseIntakeSchema, calculateCaseFinancials, newBusinessCaseLifecycle } from "../shared/businessCaseLifecycle";
import { createVroPortfolio, parseVroPortfolio } from "../shared/vroPortfolio";
import { applyValueOperation } from "../shared/valueOperationsEngine";
import { reconcileValueCaseTx, synchronizeValueCaseTx, updateMeasuredViews } from "../server/valueOperationsRoutes";
import { businessCaseLifecycles, businessCases, projects, kpis, keyResults, okrs, projectMetrics, valueOperationsWorkspaces, vroPortfolioWorkspaces } from "../shared/schema";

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
