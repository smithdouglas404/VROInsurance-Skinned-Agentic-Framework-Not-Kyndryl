import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq, isNotNull } from "drizzle-orm";
import { db } from "../server/db";
import { accessPolicy } from "../server/roleMiddleware";
import { ensureBusinessCaseLifecycleSchema, registerBusinessCaseLifecycleRoutes } from "../server/businessCaseLifecycleRoutes";
import { synchronizeValueCaseTx, updateMeasuredViews } from "../server/valueOperationsRoutes";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";
import {
  businessCaseIntakeSchema, canCreateBusinessCaseFromOpportunity, canPrepareInvestment, newBusinessCaseLifecycle,
} from "../shared/businessCaseLifecycle";
import { VALUE_PROJECT_PLAN_TEMPLATES } from "../shared/valueProjectPlanTemplates";
import { activeSkillPins } from "../shared/valueSkillLibrary";
import { applyValueOperation } from "../shared/valueOperationsEngine";
import {
  businessCases, businessCaseLifecycles, businessCaseDocuments, businessCaseDocumentUploads, divisions, valueStreams, projects, milestones, features, stories, tasks,
  resources, risks, kpis, keyResults, okrs, projectMetrics, valueOperationsWorkspaces, vroPortfolioWorkspaces,
} from "../shared/schema";

/**
 * Real route handler + real PostgreSQL savepoints. Only identity/capability resolution
 * is a test fixture; public authentication and middleware are not changed.
 * All case/project/approval records created here disappear when the outer tx rolls back.
 */
test("funding decisions create one complete project, reject/defer safely, and roll back partial conversions",
  { skip: process.env.RUN_DB_INTEGRATION !== "1", timeout: 120000 }, async () => {
    const configId = ALLIANZ_VRO_CONFIG_ID;
    const actorId = `conversion-test-${randomUUID()}`;
    const marker = randomUUID();
    const rollback = new Error("intentional conversion fixture rollback");
    const database = db as any;
    const originalTransaction = database.transaction;
    const originalCapabilities = accessPolicy.capabilities;
    const handlers = new Map<string, Function>();
    const app = {
      get(path: string, ...callbacks: Function[]) { handlers.set(path, callbacks.at(-1)!); },
      post(path: string, ...callbacks: Function[]) { handlers.set(path, callbacks.at(-1)!); },
      delete(path: string, ...callbacks: Function[]) { handlers.set(path, callbacks.at(-1)!); },
    };
    registerBusinessCaseLifecycleRoutes(app as any);
    const decide = handlers.get("/api/business-case-lifecycle/:id/decision")!;
    const createdIds: string[] = [];
    let assertions = 0;
    try {
      await ensureBusinessCaseLifecycleSchema();
      await originalTransaction.call(db, async (tx: any) => {
        // The production handler still starts a transaction; the test supplies a
        // savepoint on the uncommitted fixture transaction rather than a new connection.
        let failAfterProjectWrites = false;
        database.transaction = (callback: Function) => tx.transaction((nested: any) => callback(new Proxy(nested, {
          get(target, property) {
            if (property === "insert") return (table: unknown) => {
              if (failAfterProjectWrites && table === vroPortfolioWorkspaces)
                throw new Error("Injected failure after project, plan and KPI writes");
              return target.insert(table);
            };
            const value = target[property];
            return typeof value === "function" ? value.bind(target) : value;
          },
        })));
        let actorRole = "admin";
        accessPolicy.capabilities = async () => ({
          configId, role: actorRole, canEdit: true, canAdmin: actorRole === "admin",
          isAuthenticated: true, canManagePlatform: false, permissions: [],
        }) as any;
        const [anchor] = await tx.select().from(projects).where(eq(projects.configId, configId)).limit(1);
        assert.ok(anchor?.divisionId, "use an existing Allianz segment without changing it");
        const [library] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
        const pins = activeSkillPins(library.state.skills, library.state.activeSkills, ["opportunity-discovery", "benefit-assurance"]);
        assert.ok(pins.length >= 2, "the conversion should exercise multiple compatible pinned skills");
        const template = VALUE_PROJECT_PLAN_TEMPLATES.find(t => /AI/i.test(t.name)) || VALUE_PROJECT_PLAN_TEMPLATES[0];

        async function fixture(stage = "investment-ready", extra: Record<string, unknown> = {}) {
          const intake = businessCaseIntakeSchema.parse({
            name: `Rollback conversion ${marker} ${createdIds.length}`,
            problem: "Manual service work increases handling effort and operating costs.",
          opportunityType: "efficiency",
            intendedOutcome: "Reduce handling effort while preserving service quality.",
            sponsor: "Transaction-local sponsor", businessOwner: "Transaction-local owner",
            divisionId: anchor.divisionId, portfolioId: anchor.portfolioId,
            valueStreamId: anchor.valueStreamId, scope: "Service automation and adoption",
            alternatives: "Continue the current manual workflow.",
            dependencies: "Service platform access",
            risksAndMitigations: "Protect service quality through phased rollout and checks.",
            accountingType: "mixed", investment: 100000, currency: "EUR", documents: [],
            projectTemplateId: template.id, primarySkillId: "opportunity-discovery",
            criteria: [
              { id: "fit", name: "Strategic fit", weight: 50, score: 80, evidence: "Transaction-local test assessment" },
              { id: "value", name: "Value", weight: 50, score: 80, evidence: "Transaction-local cost model" },
            ],
            measures: [{
              id: "effort", objective: "Reduce effort", keyResult: "Reduce handling minutes",
              kpi: "Handling minutes", category: "capacity", improvementDirection: "lower",
              baseline: 100, current: 90, target: 70, unit: "minutes",
              baselinePeriod: `Baseline ${marker}`, baselineReference: "Transaction-local fixture only",
              period: "FY2027", targetDate: "2027-12-31", owner: "Transaction-local owner",
              cadence: "monthly", formula: "Mean handling minutes per work unit",
            }],
            financials: {
              volume: 10000, unitCost: 10, expectedBenefitPct: 25, operatingCost: 1000,
              cashConversionPct: 50, implementationCost: 100000, currency: "EUR", period: "FY2027",
            },
            skillBundle: pins, primarySkillId: "opportunity-discovery",
            existingProjectId: null, existingBenefitId: null, ...extra,
          });
          const [row] = await tx.insert(businessCases).values({
            configId, name: intake.name, status: "draft", divisionId: intake.divisionId, linkedProjects: [],
          }).returning();
          createdIds.push(row.id);
          const state = newBusinessCaseLifecycle({ caseId: row.id, configId, actorId, intake });
          state.stage = stage as typeof state.stage;
          if (stage !== "draft") {
            state.decisions.push({
              id: randomUUID(), gate: "sponsor", decision: "approve-for-assessment", actorId,
              actorRole: "admin", notes: "Transaction-local assessment decision",
              at: state.classification.at, revision: state.revision, snapshot: structuredClone(intake),
            });
            state.skillRuns.push({
              id: randomUUID(), skillId: "opportunity-discovery", skillVersion: "1.0",
              inputRevision: state.revision, status: "completed", at: state.classification.at,
              actorId, summary: "Transaction-local discovery completed", findings: [], questionIds: [],
            });
            state.events.push({
              id: randomUUID(), type: "discovery_completed", actorId, at: state.classification.at,
              revision: state.revision, summary: "Transaction-local discovery completed",
            });
            assert.deepEqual(canPrepareInvestment(state), []);
          }
          await tx.insert(businessCaseLifecycles).values({ configId, businessCaseId: row.id, state });
          await synchronizeValueCaseTx(tx, state);
          const [workspace] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
          const workspaceState = structuredClone(workspace.state);
          const review = workspaceState.reviews.find((r: any) => r.caseId === row.id && r.status === "pending");
          assert.ok(review);
          review.recipient = actorId;
          await tx.update(valueOperationsWorkspaces).set({ state: workspaceState }).where(eq(valueOperationsWorkspaces.configId, configId));
          return state;
        }

        async function invoke(state: any, decision: string, decisionId = randomUUID(), signedIn = true) {
          let code = 200, body: any;
          const response = {
            status(value: number) { code = value; return response; },
            json(value: any) { body = value; },
          };
          await decide({
            params: { id: state.caseId }, headers: { "x-config-id": configId },
            user: { claims: { sub: actorId, exp: Math.floor(Date.now() / 1000) + 3600 } },
            isAuthenticated: () => signedIn,
            body: { expectedVersion: state.version, gate: "investment", decision, decisionId, notes: "Transaction-local funding decision" },
          }, response);
          return { code, body, decisionId };
        }
        async function invokeAction(path: string, body: unknown, id?: string, userId = actorId) {
          let code = 200, output: any;
          const response = {
            status(value: number) { code = value; return response; },
            json(value: any) { output = value; },
          };
          await handlers.get(path)!({
            params: { id }, headers: { "x-config-id": configId },
             user: { claims: { sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 } },
            isAuthenticated: () => true, body,
          }, response);
          return { code, body: output };
        }
        async function prepareProjectPlan(funded: any) {
          const configured = await invokeAction("/api/business-case-lifecycle/:id/project-planning", {
            action: "configure", expectedVersion: funded.version, projectType: "traditional",
            notes: "Choose a traditional project for the integration fixture.",
          }, funded.caseId);
          assert.equal(configured.code, 200, JSON.stringify(configured.body));
          const configuredLifecycle = configured.body.lifecycle;
          const question = "Who owns the operating workflow after handover?";
          const draft = structuredClone(configuredLifecycle);
          draft.projectApproval.bmadDraft = {
            brd: "# Business requirements\n\nThis transaction-local draft describes the problem, users, in-scope workflow, measurable outcome and acceptance criteria from the accepted fixture case.",
            trd: "# Technical requirements\n\nThis transaction-local draft records the proposed system boundaries, integration needs, data controls, security, operational constraints and test plan for reviewer verification.",
            openQuestions: [question], questionAnswers: [{ question, answer: "Unknown in this fixture; the project owner must confirm before implementation." }],
            assumptions: ["No architecture choice is approved by this fixture."],
            sources: ["Transaction-local accepted Business Case"], version: 1,
            sourceVersion: configuredLifecycle.revision, status: "generated",
            generatedAt: new Date().toISOString(), generatedBy: actorId,
          };
          draft.version++;
          await tx.update(businessCaseLifecycles).set({ state: draft }).where(and(
            eq(businessCaseLifecycles.configId, configId), eq(businessCaseLifecycles.businessCaseId, funded.caseId),
          ));
          const saved = await invokeAction("/api/business-case-lifecycle/:id/project-planning", {
            action: "save-bmad", expectedVersion: draft.version,
            bmad: {
              brd: draft.projectApproval.bmadDraft.brd, trd: draft.projectApproval.bmadDraft.trd,
              openQuestions: draft.projectApproval.bmadDraft.openQuestions,
              questionAnswers: draft.projectApproval.bmadDraft.questionAnswers,
              assumptions: draft.projectApproval.bmadDraft.assumptions, sources: draft.projectApproval.bmadDraft.sources,
            },
            notes: "Review the BRD and TRD fixture before project submission.",
          }, funded.caseId);
          assert.equal(saved.code, 200, JSON.stringify(saved.body));
          assert.equal(saved.body.lifecycle.projectApproval.bmadDraft.status, "reviewed");
          return saved.body.lifecycle;
        }
        async function downloadOriginal(caseId: string, documentId: string) {
          let code = 200, output: Buffer | undefined;
          const responseHeaders: Record<string, string> = {};
          const originalSelect = database.select;
          database.select = (...args: unknown[]) => tx.select(...args);
          const response = {
            status(value: number) { code = value; return response; },
            json(value: any) { output = value; },
            setHeader(name: string, value: string) { responseHeaders[name.toLowerCase()] = value; return response; },
            send(value: Buffer) { output = value; return response; },
          };
          const routePath = `/api/business-case-lifecycle/${caseId}/documents/${documentId}/original`;
          try {
            await handlers.get("/api/business-case-lifecycle/:id/documents/:documentId/original")!({
              params: { id: caseId, documentId }, headers: { "x-config-id": configId },
              originalUrl: routePath, path: routePath,
              user: { claims: { sub: actorId, exp: Math.floor(Date.now() / 1000) + 3600 } },
              isAuthenticated: () => true,
            }, response);
          } finally {
            database.select = originalSelect;
          }
          return { code, body: output, headers: responseHeaders };
        }

        for (const decision of ["reject", "defer", "return"]) {
          const state = await fixture();
          const result = await invoke(state, decision);
          assert.equal(result.code, 200, JSON.stringify(result.body));
          assert.equal(result.body.lifecycle.projectId, null);
          assert.equal(result.body.lifecycle.stage, decision === "reject" ? "rejected" : decision === "defer" ? "deferred" : "returned");
          assert.equal((await tx.select().from(projects).where(eq(projects.name, state.intake.name))).length, 0);
          assertions++;
        }
        const draft = await fixture("draft");
        assert.notEqual((await invoke(draft, "approve")).code, 200);
        assert.equal((await tx.select().from(projects).where(eq(projects.name, draft.intake.name))).length, 0);
        assertions++;

        const state = await fixture();
        assert.equal((await invoke(state, "approve", randomUUID(), false)).code, 401);
        actorRole = "editor";
        assert.equal((await invoke(state, "approve")).code, 403);
        assert.equal((await tx.select().from(projects).where(eq(projects.name, state.intake.name))).length, 0,
          "an unauthorized funding attempt must leave the same case unconverted");
        actorRole = "admin";
        assertions++;
        const promotionDocuments = [
          { filename: "supporting-photo.jpg", mimeType: "image/jpeg", fileSize: 1024, pageCount: 1, fileData: Buffer.from("original JPEG bytes") },
          { filename: "baseline.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileSize: 2048, pageCount: null, fileData: Buffer.from("original XLSX bytes") },
          { filename: "business-brief.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", fileSize: 3072, pageCount: null, fileData: Buffer.from("original DOCX bytes") },
          { filename: "proposal.pptx", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", fileSize: 4096, pageCount: 3, fileData: Buffer.from("original PPTX bytes") },
        ];
        await tx.insert(businessCaseDocuments).values(promotionDocuments.map(document => ({
          configId, businessCaseId: state.caseId, ...document,
          extractedText: `Transaction-local extracted content for ${document.filename}; retained with the opportunity after promotion.`,
          uploadedBy: actorId,
        })));
        const approved = await invoke(state, "approve");
        assert.equal(approved.code, 200, JSON.stringify(approved.body));
        const funded = approved.body.lifecycle;
        assert.equal(funded.stage, "converted");
        assert.ok(funded.projectId);
        assert.equal(funded.projectApproval.status, "draft");
        const retainedDocuments = await tx.select().from(businessCaseDocuments)
          .where(eq(businessCaseDocuments.businessCaseId, funded.caseId));
        assert.deepEqual(retainedDocuments.map(document => document.filename).sort(),
          promotionDocuments.map(document => document.filename).sort(),
          "promotion retains all image, Excel, Word and PowerPoint source documents on the same case");
        assert.ok(retainedDocuments.every(document => document.configId === configId && document.businessCaseId === funded.caseId));
        assert.deepEqual(retainedDocuments.map(document => document.fileData?.toString()).sort(),
          promotionDocuments.map(document => document.fileData.toString()).sort(), "promotion preserves original file bytes");
        const originalDownload = await downloadOriginal(funded.caseId, retainedDocuments[0].id);
        assert.equal(originalDownload.code, 200, JSON.stringify(originalDownload.body));
        assert.equal(originalDownload.headers["x-content-type-options"], "nosniff");
        assert.match(originalDownload.headers["content-disposition"], /^attachment;/);
        assert.ok(Buffer.isBuffer(originalDownload.body), "the original remains downloadable after promotion");
        const [draftProject] = await tx.select().from(projects).where(eq(projects.id, funded.projectId));
        assert.equal(draftProject.status, "draft");
        assert.equal(draftProject.divisionId, null, "newly funded project stays outside its segment until human approval");
        assert.equal(draftProject.portfolioId, null, "the draft must not roll up into a portfolio before approval");
        assert.equal(draftProject.valueStreamId, null, "the draft must not appear as a live value-stream project before approval");
        const blockedSubmission = await invokeAction("/api/business-case-lifecycle/:id/project-approval", {
          expectedVersion: funded.version, action: "submit", notes: "Attempt submission without project planning.",
        }, funded.caseId);
        assert.equal(blockedSubmission.code, 400, "the project approval gate must require type selection and a reviewed plan");
        const planned = await prepareProjectPlan(funded);
        const [plannedProject] = await tx.select().from(projects).where(eq(projects.id, funded.projectId));
        assert.equal(plannedProject.projectType, "traditional", "the plan type belongs to the existing project row");
        assert.equal(plannedProject.projectBmad.status, "reviewed", "the BRD/TRD is persisted on the same project record");
        const submitted = await invokeAction("/api/business-case-lifecycle/:id/project-approval", {
          expectedVersion: planned.version, action: "submit", notes: "Submit the completed plan for separate approval.",
        }, funded.caseId);
        assert.equal(submitted.code, 200, JSON.stringify(submitted.body));
        assert.equal(submitted.body.lifecycle.projectApproval.status, "pending-approval");
        const [pendingProject] = await tx.select().from(projects).where(eq(projects.id, funded.projectId));
        assert.equal(pendingProject.status, "pending approval");
        assert.equal(pendingProject.divisionId, null);
        assert.equal(pendingProject.portfolioId, null);
        assert.equal(pendingProject.valueStreamId, null);
        const [inboxRow] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
        const projectReview = inboxRow.state.reviews.find((review: any) =>
          review.caseId === funded.caseId && review.kind === "project-approval" && review.status === "pending");
        assert.ok(projectReview, "submitting separately creates an Action Inbox approval request");
        assert.equal(projectReview.payload.projectType, "traditional");
        assert.equal(projectReview.payload.bmadDraft.status, "reviewed", "the approver receives the same saved project plan");
        actorRole = "admin";
        const productApproved = await invokeAction("/api/business-case-lifecycle/:id/project-approval", {
          expectedVersion: submitted.body.lifecycle.version, action: "approve", reviewId: projectReview.id,
          notes: "Admin approves the project plan for segment activation.",
        }, funded.caseId, `${actorId}-independent-admin`);
        assert.equal(productApproved.code, 200, JSON.stringify(productApproved.body));
        const converted = productApproved.body.lifecycle;
        assert.equal(converted.projectApproval.status, "approved");
        const [activatedProject] = await tx.select().from(projects).where(eq(projects.id, converted.projectId));
        assert.equal(activatedProject.divisionId, state.intake.divisionId);
        assert.equal(activatedProject.portfolioId, state.intake.portfolioId);
        assert.equal(activatedProject.valueStreamId, state.intake.valueStreamId);
        for (const decision of ["return", "defer", "reject"] as const) {
          const separateCase = await fixture();
          const fundedCase = await invoke(separateCase, "approve");
          assert.equal(fundedCase.code, 200, JSON.stringify(fundedCase.body));
          const plannedCase = await prepareProjectPlan(fundedCase.body.lifecycle);
          const submittedCase = await invokeAction("/api/business-case-lifecycle/:id/project-approval", {
            expectedVersion: plannedCase.version, action: "submit",
            notes: "Submit this independent draft for Product Management review.",
          }, separateCase.caseId);
          assert.equal(submittedCase.code, 200, JSON.stringify(submittedCase.body));
          const [currentInbox] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
          const review = currentInbox.state.reviews.find((item: any) =>
            item.caseId === separateCase.caseId && item.kind === "project-approval" && item.status === "pending");
          assert.ok(review);
          const recorded = await invokeAction("/api/business-case-lifecycle/:id/project-approval", {
            expectedVersion: submittedCase.body.lifecycle.version, action: decision, reviewId: review.id,
            notes: `Admin records the project decision to ${decision}.`,
          }, separateCase.caseId, `${actorId}-${decision}-reviewer`);
          assert.equal(recorded.code, 200, JSON.stringify(recorded.body));
          assert.equal(recorded.body.lifecycle.projectApproval.status, decision === "return" ? "returned" : decision === "defer" ? "deferred" : "rejected");
          const [inactiveProject] = await tx.select().from(projects).where(eq(projects.id, recorded.body.lifecycle.projectId));
          assert.equal(inactiveProject.status, "draft");
          assert.equal(inactiveProject.divisionId, null, `${decision} leaves the project out of the active segment`);
          const [updatedInbox] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
          assert.equal(updatedInbox.state.reviews.find((item: any) => item.id === review.id)?.status, decision === "return" ? "returned" : decision === "defer" ? "deferred" : "rejected");
        }
        assertions++;
        const [project] = await tx.select().from(projects).where(eq(projects.id, converted.projectId));
        assert.equal(project.divisionId, state.intake.divisionId);
        assert.equal(project.valueStreamId, state.intake.valueStreamId);
        assert.equal(project.portfolioId, state.intake.portfolioId);
        assert.equal(project.budgetTotal, String(state.intake.investment));
        assert.equal(project.budgetUnit, "EUR");
        assert.ok(project.startDate < project.endDate);
        assert.equal(project.okrObjective, state.intake.measures[0].objective);
        const [initialKpi] = await tx.select().from(kpis)
          .where(eq(kpis.id, `business-case:${state.caseId}:kpi:1`));
        assert.equal(initialKpi?.projectId, project.id);
        assert.equal(initialKpi?.businessUnitId, state.intake.divisionId);
        assert.equal(initialKpi?.name, "Handling minutes");
        assert.equal(initialKpi?.currentValue, "90");
        assert.equal(initialKpi?.baselineValue, "100");
        assert.equal(initialKpi?.targetValue, "70");
        assert.equal(initialKpi?.unit, "minutes");
        assert.equal(initialKpi?.reportingPeriod, "FY2027");
        assert.equal(initialKpi?.improvementDirection, "lower");
        assert.equal(initialKpi?.measurementFrequency, "monthly");
        assert.equal(initialKpi?.entryOrigin, "owner_entered");
        assert.match(initialKpi?.dataSource ?? "", /Transaction-local fixture only/);
        const [initialResult] = await tx.select().from(keyResults)
          .where(eq(keyResults.id, `business-case:${state.caseId}:key-result:1`));
        assert.equal(initialResult?.metricName, "Handling minutes");
        assert.equal(initialResult?.description, "Reduce handling minutes");
        assert.equal(initialResult?.currentValue, "90");
        assert.equal(initialResult?.baselineValue, "100");
        assert.equal(initialResult?.targetValue, "70");
        assert.equal(initialResult?.unit, "minutes");
        assert.match(initialResult?.dataSource ?? "", /Transaction-local fixture only/);
        const [linkedObjective] = await tx.select().from(okrs)
          .where(eq(okrs.id, `business-case:${state.caseId}:objective:1`));
        assert.equal(initialResult?.okrId, linkedObjective?.id);
        assert.equal(linkedObjective?.objective, "Reduce effort");
        const [initialProjectMetric] = await tx.select().from(projectMetrics)
          .where(eq(projectMetrics.metricKey, `business-case-${state.caseId}-1`));
        assert.equal(initialProjectMetric?.projectId, project.id);
        assert.equal(initialProjectMetric?.metricName, "Handling minutes");
        assert.equal(initialProjectMetric?.currentValue, "90");
        assert.equal(initialProjectMetric?.previousValue, "100");
        assert.equal(initialProjectMetric?.threshold, "70");
        assert.equal(initialProjectMetric?.direction, "lower_is_better");
        assert.match(project.description, /Accountable business owner: Transaction-local owner/);
        for (const table of [milestones, features, stories, tasks, resources, risks, kpis]) {
          assert.ok((await tx.select().from(table).where(eq(table.projectId, project.id))).length > 0, `template populated ${table[Symbol.for("drizzle:Name")]}`);
        }
        assert.equal((await tx.select().from(keyResults).where(eq(keyResults.id, `business-case:${state.caseId}:key-result:1`))).length, 1);
        const ownerResources = await tx.select().from(resources).where(and(eq(resources.projectId, project.id), eq(resources.role, "Business owner")));
        assert.equal(ownerResources.length, 1);
        assert.equal(ownerResources[0].name, state.intake.businessOwner);
        const [portfolio] = await tx.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId));
        assert.equal(portfolio.state.benefits.filter((b: any) => b.projectId === project.id).length, 1);
        const convertedBenefit = portfolio.state.benefits.find((b: any) => b.projectId === project.id);
        assert.equal(convertedBenefit.baselineReference, "Transaction-local fixture only");
        assert.equal(convertedBenefit.inputs.adoptionPct, 100);
        assert.equal(convertedBenefit.inputs.expectedBenefitPct, 25);
        assert.equal(convertedBenefit.inputs.annualOperatingCost, 1_000);
        assert.equal(convertedBenefit.inputs.aiRunCost, 0);
        const convertedBenefitId = `business-case:${state.caseId}`;
        const conversionActions = portfolio.state.actions.filter((a: any) => a.benefitId === convertedBenefitId);
        assert.deepEqual(conversionActions.map((a: any) => a.title).sort(), [
          "Reconcile cash conversion", "Reconcile released capacity", "Validate service-quality guardrails",
        ].sort());
        assert.ok(conversionActions.every((a: any) => a.owner === "Transaction-local owner" &&
          a.dueDate === "2027-12-31" && a.status === "open" && !a.evidence));
        const [valueWorkspaceRow] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, configId));
        assert.ok(valueWorkspaceRow, "project conversion should create the shared value operations workspace");
        let valueState = structuredClone(valueWorkspaceRow.state);
        const observedAt = new Date().toISOString();
        const measured = applyValueOperation(valueState, { id: randomUUID(), expectedVersion: valueState.version,
          command: { type: "actual", caseId: converted.caseId, measureId: "effort", value: 100,
            observedAt, evidence: "transaction-local measure", note: "Record material operating measure for the same approved case" } },
          { id: actorId, role: "admin" }, { record: converted, now: observedAt });
        valueState = measured.state;
        const recommendation = valueState.reviews.find((review: any) => review.caseId === converted.caseId && review.kind === "recommendation");
        assert.ok(recommendation && recommendation.status === "pending", "material outcome movement should create a human-reviewable finding");
        const measurementEvent = valueState.events.find((event: any) =>
          event.caseId === converted.caseId && event.type === "measurement" && event.aiStatus === "queued");
        assert.ok(measurementEvent);
        assert.equal(measurementEvent.projectId, project.id, "agent event must point to the converted project");
        assert.ok(measurementEvent.skillVersionIds.length > 0, "agent event must capture the exact skill versions used");
        assert.equal(recommendation.sourceEventId, measurementEvent.id, "finding must point back to its originating event");
        assert.ok((recommendation.payload as any).evaluations.some((evaluation: any) =>
          measurementEvent.skillVersionIds.includes(evaluation.skillVersionId)), "finding must preserve the skill evaluation");
        const findingNotice = valueState.notifications.find((notice: any) => notice.reviewId === recommendation.id);
        assert.ok(findingNotice);
        assert.equal(findingNotice.eventId, measurementEvent.id);
        await updateMeasuredViews(tx, converted, valueState, false, "effort");
        const [measuredKpi] = await tx.select().from(kpis)
          .where(eq(kpis.id, `business-case:${state.caseId}:kpi:1`));
        assert.equal(measuredKpi?.currentValue, "100");
        assert.equal(measuredKpi?.dataSource, "Owner measurement");
        const [measuredProjectMetric] = await tx.select().from(projectMetrics)
          .where(eq(projectMetrics.metricKey, `business-case-${state.caseId}-1`));
        assert.equal(measuredProjectMetric?.currentValue, "100");
        const ownerAction = applyValueOperation(valueState, { id: randomUUID(), expectedVersion: valueState.version,
          command: { type: "decide", reviewId: recommendation.id, decision: "approve",
            note: "Owner accepts the recovery plan and will measure the next reporting period." } },
          { id: actorId, role: "admin" }, { record: converted, now: new Date().toISOString() });
        valueState = ownerAction.state;
        assert.equal(valueState.reviews.find((review: any) => review.id === recommendation.id)?.status, "approved");
        assert.equal(valueState.reviews.find((review: any) => review.id === recommendation.id)?.decisions.at(-1)?.actor, actorId);
        assert.equal(valueState.notifications.find((notice: any) => notice.reviewId === recommendation.id)?.status, "completed");
        const amendmentId = randomUUID();
        const amended = applyValueOperation(valueState, { id: amendmentId, expectedVersion: valueState.version,
          command: { type: "amendment", caseId: converted.caseId, investment: state.intake.investment + 10000,
            financials: converted.intake.financials,
            measures: converted.intake.measures.map((measure: any) => ({ ...measure, target: 65 })),
            note: "Revise the outcome baseline after reviewing the operating measure." } },
          { id: actorId, role: "admin" }, { record: converted, now: new Date().toISOString() });
        const financeDecisionId = randomUUID();
        const financeApproved = applyValueOperation(amended.state, { id: financeDecisionId, expectedVersion: amended.state.version,
          command: { type: "decide", reviewId: amendmentId, decision: "approve",
            note: "Finance approves the updated investment and target baseline." } },
          { id: `${actorId}-finance`, role: "admin" }, { record: converted, now: new Date().toISOString() });
        await updateMeasuredViews(tx, financeApproved.record!, financeApproved.state, true);
        await tx.update(businessCaseLifecycles).set({ state: financeApproved.record! })
          .where(eq(businessCaseLifecycles.businessCaseId, converted.caseId));
        await tx.update(valueOperationsWorkspaces).set({ state: financeApproved.state })
          .where(eq(valueOperationsWorkspaces.configId, configId));
        const [financeReviewedPortfolio] = await tx.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId));
        const financeBaseline = financeReviewedPortfolio.state.reviews.find((review: any) =>
          review.benefitId === converted.vroBenefitId && review.id === `${financeDecisionId}:baseline`);
        assert.ok(financeBaseline, "the linked VRO benefit should retain Finance approval for the amended baseline");
        assert.equal(financeBaseline.decision, "approve");
        assert.equal(financeBaseline.actor, `${actorId}-finance`);
        assert.equal(financeApproved.record!.decisions.find((decision: any) => decision.gate === "investment")?.actorId, actorId,
          "the original investment approval must remain in the case history");
        assert.equal(financeApproved.record!.projectId, project.id, "baseline amendment must retain the converted project link");
        assert.equal(financeApproved.record!.intake.divisionId, state.intake.divisionId,
          "baseline amendment must retain the owning business segment");
        assertions++;

        const legacyPortfolio = structuredClone(portfolio.state);
        const legacyBenefit = legacyPortfolio.benefits.find((b: any) => b.id === convertedBenefitId);
        assert.ok(legacyBenefit);
        legacyBenefit.inputs = { ...legacyBenefit.inputs, expectedBenefitPct: 100, containmentPct: 18,
          ahtCutPct: 0, aiRunCost: 0.8333333333333334, annualOperatingCost: 0 };
        legacyPortfolio.actions = legacyPortfolio.actions.filter((a: any) => a.benefitId !== convertedBenefitId);
        const reviewIdsBeforeSync = legacyPortfolio.reviews.map((review: any) => review.id);
        await tx.update(vroPortfolioWorkspaces).set({ state: legacyPortfolio })
          .where(eq(vroPortfolioWorkspaces.configId, configId));
        await updateMeasuredViews(tx, converted, { observations: [] } as any, false, undefined, true);
        const [synchronizedPortfolio] = await tx.select().from(vroPortfolioWorkspaces)
          .where(eq(vroPortfolioWorkspaces.configId, configId));
        const synchronizedBenefit = synchronizedPortfolio.state.benefits.find((b: any) => b.id === convertedBenefitId);
        assert.equal(synchronizedBenefit.inputs.expectedBenefitPct, 25);
        assert.equal(synchronizedBenefit.inputs.annualOperatingCost, 1_000);
        assert.equal(synchronizedBenefit.inputs.aiRunCost, 0);
        assert.equal(synchronizedPortfolio.state.actions.filter((a: any) => a.benefitId === convertedBenefitId).length, 3);
        assert.deepEqual(synchronizedPortfolio.state.reviews.map((review: any) => review.id), reviewIdsBeforeSync,
          "model reconciliation must not invent a human baseline approval");
        assertions++;

        const retried = await invoke(state, "approve", approved.decisionId);
        assert.equal(retried.code, 200, JSON.stringify(retried.body));
        assert.equal(retried.body.duplicate, true);
        assert.equal(retried.body.lifecycle.projectId, project.id);
        assert.equal((await tx.select().from(projects).where(eq(projects.name, state.intake.name))).length, 1);
        const [finalKpi] = await tx.select().from(kpis)
          .where(eq(kpis.id, `business-case:${state.caseId}:kpi:1`));
        assert.equal(finalKpi?.currentValue, "100");
        assert.equal(finalKpi?.baselineValue, "100");
        assert.equal(finalKpi?.targetValue, "65");
        assert.equal(finalKpi?.dataSource, "Owner measurement");
        assert.equal(finalKpi?.entryOrigin, "owner_entered");
        const [finalResult] = await tx.select().from(keyResults)
          .where(eq(keyResults.id, `business-case:${state.caseId}:key-result:1`));
        assert.equal(finalResult?.currentValue, "100");
        assert.equal(finalResult?.baselineValue, "100");
        assert.equal(finalResult?.targetValue, "65");
        const [finalProjectMetric] = await tx.select().from(projectMetrics)
          .where(eq(projectMetrics.metricKey, `business-case-${state.caseId}-1`));
        assert.equal(finalProjectMetric?.currentValue, "100");
        assert.equal(finalProjectMetric?.threshold, "65");
        assert.equal((await invoke(state, "approve")).code, 409, "a second stale decision cannot create another project");
        assertions++;

        const planBefore = await tx.select().from(milestones).where(eq(milestones.projectId, project.id));
        const existingLink = await fixture("investment-ready", {
          existingProjectId: project.id, existingBenefitId: converted.vroBenefitId, investment: 200000,
        });
        const linked = await invoke(existingLink, "approve");
        assert.equal(linked.code, 200, JSON.stringify(linked.body));
        assert.equal(linked.body.lifecycle.projectId, project.id);
        assert.equal(linked.body.lifecycle.vroBenefitId, converted.vroBenefitId);
        assert.equal((await tx.select().from(projects).where(eq(projects.name, existingLink.intake.name))).length, 0);
        const [preserved] = await tx.select().from(projects).where(eq(projects.id, project.id));
        assert.equal(preserved.status, project.status, "linking another approved case cannot change the active project status");
        assert.equal(preserved.divisionId, project.divisionId, "linking another approved case cannot move the project between segments");
        assert.equal(preserved.budgetTotal, project.budgetTotal);
        assert.equal(preserved.description, project.description);
        assert.equal((await tx.select().from(milestones).where(eq(milestones.projectId, project.id))).length, planBefore.length);
        const [reusedPortfolio] = await tx.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId));
        assert.equal(reusedPortfolio.state.benefits.filter((b: any) => b.projectId === project.id).length, 1);
        assert.equal(reusedPortfolio.state.actions.filter((a: any) => a.benefitId === convertedBenefitId).length, 3);

        const broken = await fixture();
        failAfterProjectWrites = true;
        const failed = await invoke(broken, "approve");
        failAfterProjectWrites = false;
        assert.equal(failed.code, 500, JSON.stringify(failed.body));
        assert.match(failed.body.error, /Existing records have not been replaced/);
        assert.equal((await tx.select().from(projects).where(eq(projects.name, broken.intake.name))).length, 0);
        assert.equal((await tx.select().from(kpis).where(eq(kpis.id, `business-case:${broken.caseId}:kpi:1`))).length, 0);
        const [unchanged] = await tx.select().from(businessCaseLifecycles).where(eq(businessCaseLifecycles.businessCaseId, broken.caseId));
        assert.equal(unchanged.state.stage, "investment-ready");
        assert.equal(unchanged.state.projectId, null);
        assertions++;

        // Exercise progressive intake through the actual create/update handlers,
        // including real source-document persistence and multiple pinned skills.
        const intakeDraft = {
          ...state.intake, name: `Progressive intake ${marker}`,
          problem: "Initial opportunity to improve service work",
          opportunityType: "efficiency",
          intendedOutcome: "", scope: "", financials: null,
          skillBundle: pins, primarySkillId: "opportunity-discovery",
        };
        const sourceText = "Transaction-local discovery notes: assess service automation, handling effort, quality, ownership and investment. This is test input only.";
        const additionalSources = [
          { filename: "opportunity-photo.jpg", mimeType: "image/jpeg", fileSize: 1024, pageCount: 1, extractedText: "Transaction-local photo OCR context for the opportunity and its initial service workflow." },
          { filename: "baseline.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileSize: 2048, pageCount: null, extractedText: "Transaction-local workbook extraction with a baseline measure and one reporting period." },
          { filename: "business-brief.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", fileSize: 3072, pageCount: null, extractedText: "Transaction-local Word brief extraction with scope, operating context and supporting rationale." },
          { filename: "proposal.pptx", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", fileSize: 4096, pageCount: 3, extractedText: "Transaction-local presentation extraction with proposed outcomes, risks and delivery assumptions." },
        ];
        const sourceUploads = [
          { uploadId: randomUUID(), filename: "opportunity-notes.md", mimeType: "text/markdown",
            fileSize: sourceText.length, pageCount: null, extractedText: sourceText },
          ...additionalSources.map(source => ({ uploadId: randomUUID(), ...source })),
        ].map(upload => ({ ...upload, fileData: Buffer.from(`Original upload bytes for ${upload.filename}`) }));
        await tx.insert(businessCaseDocumentUploads).values(sourceUploads.map(upload => ({
          id: upload.uploadId, configId, uploadedBy: actorId, filename: upload.filename, mimeType: upload.mimeType,
          fileSize: upload.fileSize, pageCount: upload.pageCount, extractedText: upload.extractedText, fileData: upload.fileData,
        })));
        const packet = {
          intake: intakeDraft, skillBundleConfirmed: true, classificationConfirmed: true,
          sourceDocuments: sourceUploads.map(upload => ({ uploadId: upload.uploadId })),
        };
        actorRole = "editor";
        const unconfirmed = await invokeAction("/api/business-case-lifecycle", { ...packet, classificationConfirmed: false });
        assert.equal(unconfirmed.code, 400, "strategic classification cannot be silently inferred");
        const created = await invokeAction("/api/business-case-lifecycle", packet);
        assert.equal(created.code, 201, JSON.stringify(created.body));
        const progressive = created.body.lifecycle;
        createdIds.push(progressive.caseId);
        assert.equal(progressive.stage, "draft");
        assert.equal(progressive.projectId, null);
        assert.deepEqual(progressive.intake.skillBundle, pins);
        assert.equal(progressive.intake.divisionId, anchor.divisionId);
        const sources = await tx.select().from(businessCaseDocuments).where(eq(businessCaseDocuments.businessCaseId, progressive.caseId));
        assert.equal(sources.length, 5, "multiple source files are saved on the Project Opportunity");
        assert.deepEqual(sources.map(source => source.filename).sort(),
          sourceUploads.map(source => source.filename).sort());
        assert.equal(sources.find(source => source.filename === "opportunity-notes.md")?.extractedText, sourceText);
        assert.ok(sources.every(source => source.uploadedBy === actorId));
        assert.equal(sources.find(source => source.filename === "baseline.xlsx")?.fileData?.toString(),
          sourceUploads.find(source => source.filename === "baseline.xlsx")?.fileData.toString());
        assert.equal((await tx.select().from(businessCaseDocumentUploads)
          .where(eq(businessCaseDocumentUploads.configId, configId))).some(upload => sourceUploads.some(saved => saved.uploadId === upload.id)), false,
        "claimed source uploads are removed from the temporary owner-scoped staging area");
        assert.ok(canPrepareInvestment(progressive).length > 0);
        const updated = await invokeAction("/api/business-case-lifecycle/:id/update", {
          expectedVersion: progressive.version,
          intake: {
            ...progressive.intake, problem: state.intake.problem, intendedOutcome: state.intake.intendedOutcome,
            scope: state.intake.scope, financials: state.intake.financials,
          },
          sourceDocuments: [], skillBundleConfirmed: true, classificationConfirmed: true,
        }, progressive.caseId);
        assert.equal(updated.code, 200, JSON.stringify(updated.body));
        assert.equal(updated.body.lifecycle.caseId, progressive.caseId);
        assert.equal(updated.body.lifecycle.revision, progressive.revision + 1);
        assert.equal(updated.body.lifecycle.projectId, null);
        assert.equal((await tx.select().from(businessCaseDocuments).where(eq(businessCaseDocuments.businessCaseId, progressive.caseId))).length, 5);
        assertions++;

        // Generated question persistence is set up as an explicit fixture; no AI
        // execution is claimed. The real answer API must preserve corrections.
        const withQuestion = updated.body.lifecycle;
        const questionId = randomUUID();
        withQuestion.questions.push({
          id: questionId, question: "What service scope will be automated?", required: true,
          suggestedBy: "Transaction-local discovery fixture", answered: "", answeredBy: "", answeredAt: "",
          evidence: "", sourceDetails: "",
        });
        await tx.update(businessCaseLifecycles).set({ state: withQuestion }).where(eq(businessCaseLifecycles.businessCaseId, progressive.caseId));
        const firstAnswer = await invokeAction("/api/business-case-lifecycle/:id/answer", {
          expectedVersion: withQuestion.version, questionId, answer: "First service scope",
          evidence: "Initial source notes", sourceDetails: "opportunity-notes.md",
        }, progressive.caseId);
        assert.equal(firstAnswer.code, 200, JSON.stringify(firstAnswer.body));
        const correction = await invokeAction("/api/business-case-lifecycle/:id/answer", {
          expectedVersion: firstAnswer.body.lifecycle.version, questionId, answer: "Corrected service scope",
          evidence: "Corrected source notes", sourceDetails: "opportunity-notes.md, corrected paragraph",
        }, progressive.caseId);
        assert.equal(correction.code, 200, JSON.stringify(correction.body));
        const [resumed] = await tx.select().from(businessCaseLifecycles).where(eq(businessCaseLifecycles.businessCaseId, progressive.caseId));
        assert.equal(resumed.state.caseId, progressive.caseId);
        assert.equal(resumed.state.questions.length, 1);
        assert.equal(resumed.state.questions[0].answered, "Corrected service scope");
        assert.equal(resumed.state.questions[0].sourceDetails, "opportunity-notes.md, corrected paragraph");
        const answerHistory = resumed.state.events.filter((event: any) => event.type === "discovery_answered");
        assert.equal(answerHistory.length, 2);
        actorRole = "admin";
        assert.match(JSON.stringify(answerHistory), /First service scope/);
        assert.match(JSON.stringify(answerHistory), /Corrected service scope/);
        assertions++;
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      database.transaction = originalTransaction;
      accessPolicy.capabilities = originalCapabilities;
    }
    assert.equal(assertions, 12);
    for (const id of createdIds) {
      assert.equal((await db.select().from(businessCases).where(and(eq(businessCases.id, id), eq(businessCases.configId, configId)))).length, 0);
    }
    assert.equal((await db.select().from(projects).where(eq(projects.name, `Rollback conversion ${marker} 4`))).length, 0);
  });

test("Y03 rollback-only CIO Editor Opportunity → linked Business Case → Admin approvals create one project and preserve its source",
  { skip: process.env.RUN_DB_INTEGRATION !== "1", timeout: 120000 }, async () => {
    const configId = ALLIANZ_VRO_CONFIG_ID;
    const actorId = `y03-rollback-${randomUUID()}`;
    const marker = randomUUID();
    const rollback = new Error("intentional Y03 lifecycle fixture rollback");
    const database = db as any;
    const originalTransaction = database.transaction;
    const originalCapabilities = accessPolicy.capabilities;
    const handlers = new Map<string, Function>();
    const app = {
      get() {},
      post(path: string, ...callbacks: Function[]) { handlers.set(path, callbacks.at(-1)!); },
      delete() {},
    };
    registerBusinessCaseLifecycleRoutes(app as any);
    const createdIds: string[] = [];
    let projectName = "";
    const originalNodeEnv = process.env.NODE_ENV;
    const originalDeployment = process.env.REPLIT_DEPLOYMENT;
    try {
      process.env.NODE_ENV = "development";
      delete process.env.REPLIT_DEPLOYMENT;
      await originalTransaction.call(db, async (tx: any) => {
        // Every route-owned transaction is a savepoint beneath this transaction.
        // Throwing below (or any failed assertion) leaves all tenant writes rolled back.
        database.transaction = (callback: Function) => tx.transaction((nested: any) => callback(nested));
        accessPolicy.capabilities = async () => ({
          configId, role: "admin", canEdit: true, canAdmin: true,
          isAuthenticated: true, canManagePlatform: false, permissions: [],
        }) as any;

        const [anchor] = await tx.select().from(projects).where(and(
          eq(projects.configId, configId), isNotNull(projects.divisionId), isNotNull(projects.valueStreamId),
        )).limit(1);
        assert.ok(anchor?.divisionId, "fixture must use an existing business segment");
        assert.ok(anchor?.valueStreamId, "fixture must use an existing value stream");
        assert.ok((await tx.select().from(divisions).where(and(
          eq(divisions.configId, configId), eq(divisions.id, anchor.divisionId),
        ))).length === 1, "fixture segment must belong to the Allianz tenant");
        assert.ok((await tx.select().from(valueStreams).where(and(
          eq(valueStreams.configId, configId), eq(valueStreams.id, anchor.valueStreamId),
        ))).length === 1, "fixture value stream must belong to the Allianz tenant");

        const [library] = await tx.select().from(valueOperationsWorkspaces)
          .where(eq(valueOperationsWorkspaces.configId, configId));
        const pins = activeSkillPins(library.state.skills, library.state.activeSkills, ["opportunity-discovery", "benefit-assurance"]);
        assert.ok(pins.length >= 2, "the rollback fixture needs the current compatible pinned skills");
        const template = VALUE_PROJECT_PLAN_TEMPLATES.find(item => /AI/i.test(item.name)) || VALUE_PROJECT_PLAN_TEMPLATES[0];
        projectName = `Y03 rollback opportunity ${marker}`;
        const intake = businessCaseIntakeSchema.parse({
          name: projectName,
          problem: "Manual service work increases handling effort and operating costs.",
          opportunityType: "efficiency",
          intendedOutcome: "Reduce handling effort while preserving service quality.",
          sponsor: "Transaction-local sponsor", businessOwner: "Transaction-local owner",
          divisionId: anchor.divisionId, portfolioId: anchor.portfolioId, valueStreamId: anchor.valueStreamId,
          scope: "Service automation and adoption", alternatives: "Continue the current manual workflow.",
          dependencies: "Service platform access", risksAndMitigations: "Protect service quality with phased checks.",
          accountingType: "mixed", investment: 100000, currency: "EUR", documents: [],
          projectTemplateId: template.id, primarySkillId: "opportunity-discovery", skillBundle: pins,
          criteria: [
            { id: "fit", name: "Strategic fit", weight: 50, score: 80, evidence: "Transaction-local assessment" },
            { id: "value", name: "Value", weight: 50, score: 80, evidence: "Transaction-local cost model" },
          ],
          measures: [{
            id: "effort", objective: "Reduce effort", keyResult: "Reduce handling minutes",
            kpi: "Handling minutes", category: "capacity", improvementDirection: "lower",
            baseline: 100, current: 90, target: 70, unit: "minutes",
            baselinePeriod: `Baseline ${marker}`, baselineReference: "Transaction-local fixture only",
            period: "FY2027", targetDate: "2027-12-31", owner: "Transaction-local owner",
            cadence: "monthly", formula: "Mean handling minutes per work unit",
          }],
          financials: {
            volume: 10000, unitCost: 10, expectedBenefitPct: 25, operatingCost: 1000,
            cashConversionPct: 50, implementationCost: 100000, currency: "EUR", period: "FY2027",
          },
          existingProjectId: null, existingBenefitId: null,
        });

        async function invoke(path: string, body: unknown, id?: string, persona = "admin") {
          let code = 200, output: any;
          const response = {
            status(value: number) { code = value; return response; },
            json(value: any) { output = value; },
          };
          const routePath = id ? path.replace(":id", id) : path;
          await handlers.get(path)!({
            params: { id }, headers: { "x-config-id": configId, "x-vro-demo-persona": persona },
            originalUrl: routePath, path: routePath,
            user: { claims: { sub: actorId, exp: Math.floor(Date.now() / 1000) + 3600 } },
            isAuthenticated: () => true, body,
          }, response);
          return { code, body: output };
        }
        async function assignPendingReview(caseId: string, kind: "sponsor" | "executive" | "investment") {
          const [workspace] = await tx.select().from(valueOperationsWorkspaces)
            .where(eq(valueOperationsWorkspaces.configId, configId));
          const state = structuredClone(workspace.state);
          const review = state.reviews.find((item: any) =>
            item.caseId === caseId && item.kind === kind && item.status === "pending");
          assert.ok(review, `the ${kind} review should be pending for this lifecycle version`);
          review.recipient = `demo:${configId}:admin`;
          await tx.update(valueOperationsWorkspaces).set({ state })
            .where(eq(valueOperationsWorkspaces.configId, configId));
        }

        const created = await invoke("/api/business-case-lifecycle", {
          intake, sourceDocuments: [], skillBundleConfirmed: true, classificationConfirmed: true,
        }, undefined, "cio");
        assert.equal(created.code, 201, JSON.stringify(created.body));
        const createdOpportunity = created.body.lifecycle;
        createdIds.push(createdOpportunity.caseId);
        assert.equal(createdOpportunity.stage, "draft");
        assert.equal(createdOpportunity.intake.entryPoint, "opportunity", "the API persists its Opportunity default explicitly");
        assert.equal(createdOpportunity.projectId, null);
        assert.ok(createdOpportunity.events.some((event: any) => event.type === "opportunity_created"));

        await assignPendingReview(createdOpportunity.caseId, "sponsor");
        const approvedOpportunityResult = await invoke("/api/business-case-lifecycle/:id/decision", {
          expectedVersion: createdOpportunity.version, decisionId: randomUUID(), gate: "sponsor",
          decision: "approve-for-assessment", notes: "Approved to enter Business Case planning.",
        }, createdOpportunity.caseId, "admin");
        assert.equal(approvedOpportunityResult.code, 200, JSON.stringify(approvedOpportunityResult.body));
        const sourceOpportunity = approvedOpportunityResult.body.lifecycle;
        assert.equal(sourceOpportunity.stage, "assessment-approved");
        assert.equal(sourceOpportunity.projectId, null);
        assert.ok(canCreateBusinessCaseFromOpportunity(sourceOpportunity));
        const sourceVersion = sourceOpportunity.version;
        const sourceIntake = structuredClone(sourceOpportunity.intake);
        const sourceFileData = Buffer.from(`Transaction-local source evidence ${marker}`);
        const [sourceDocument] = await tx.insert(businessCaseDocuments).values({
          configId, businessCaseId: sourceOpportunity.caseId, filename: `opportunity-evidence-${marker}.txt`,
          mimeType: "text/plain", fileSize: sourceFileData.length, pageCount: null,
          extractedText: `Transaction-local evidence for ${sourceOpportunity.intake.name}.`,
          fileData: sourceFileData, uploadedBy: sourceOpportunity.ownerActorId,
        }).returning();
        const businessCaseIntake = businessCaseIntakeSchema.parse({
          ...sourceOpportunity.intake,
          name: `${projectName} Business Case`,
          entryPoint: "business-case",
        });
        projectName = businessCaseIntake.name;
        const createdBusinessCase = await invoke("/api/business-case-lifecycle", {
          intake: businessCaseIntake, sourceDocuments: [], skillBundleConfirmed: true, classificationConfirmed: true,
          sourceOpportunityId: sourceOpportunity.caseId, expectedOpportunityVersion: sourceVersion,
        }, undefined, "cio");
        assert.equal(createdBusinessCase.code, 201, JSON.stringify(createdBusinessCase.body));
        const businessCase = createdBusinessCase.body.lifecycle;
        createdIds.push(businessCase.caseId);
        assert.notEqual(businessCase.caseId, sourceOpportunity.caseId);
        assert.equal(businessCase.stage, "draft");
        assert.equal(businessCase.sourceOpportunityId, sourceOpportunity.caseId);
        assert.equal(businessCase.intake.entryPoint, "business-case");
        assert.equal(businessCase.intake.divisionId, sourceOpportunity.intake.divisionId);
        assert.ok(businessCase.events.some((event: any) => event.type === "business_case_created_from_opportunity"));
        const copiedDocuments = await tx.select().from(businessCaseDocuments).where(and(
          eq(businessCaseDocuments.configId, configId), eq(businessCaseDocuments.businessCaseId, businessCase.caseId),
        ));
        assert.equal(copiedDocuments.length, 1, "the Business Case inherits source evidence");
        assert.equal(copiedDocuments[0].filename, sourceDocument.filename);
        assert.deepEqual(Buffer.from(copiedDocuments[0].fileData), sourceFileData);

        const duplicateBusinessCase = await invoke("/api/business-case-lifecycle", {
          intake: businessCaseIntake, sourceDocuments: [], skillBundleConfirmed: true, classificationConfirmed: true,
          sourceOpportunityId: sourceOpportunity.caseId, expectedOpportunityVersion: sourceVersion,
        }, undefined, "cio");
        assert.equal(duplicateBusinessCase.code, 400, JSON.stringify(duplicateBusinessCase.body));
        assert.match(duplicateBusinessCase.body.error, /already linked/i);

        const [sourceAfterCreate] = await tx.select().from(businessCaseLifecycles).where(and(
          eq(businessCaseLifecycles.configId, configId), eq(businessCaseLifecycles.businessCaseId, sourceOpportunity.caseId),
        ));
        assert.equal(sourceAfterCreate.state.stage, "assessment-approved");
        assert.equal(sourceAfterCreate.state.version, sourceVersion);
        assert.deepEqual(sourceAfterCreate.state.intake, sourceIntake, "creating the Business Case must not change its Opportunity");
        assert.equal(sourceOpportunity.ownerActorId, `demo:${configId}:cio`);
        assert.equal(businessCase.ownerActorId, `demo:${configId}:cio`);
        await assignPendingReview(businessCase.caseId, "sponsor");

        const returned = await invoke("/api/business-case-lifecycle/:id/decision", {
          expectedVersion: businessCase.version, decisionId: randomUUID(), gate: "sponsor",
          decision: "return", notes: "Please clarify the service scope before assessment.",
        }, businessCase.caseId);
        assert.equal(returned.code, 200, JSON.stringify(returned.body));
        assert.equal(returned.body.lifecycle.stage, "returned");
        assert.equal(returned.body.lifecycle.projectId, null);
        assert.equal(returned.body.lifecycle.decisions[0].decision, "return");

        const returnedState = returned.body.lifecycle;
        const revisedIntake = businessCaseIntakeSchema.parse({
          ...returnedState.intake,
          name: `${projectName} revised`,
          scope: "Automate routine service requests with monitored human escalation.",
        });
        projectName = revisedIntake.name;
        const revised = await invoke("/api/business-case-lifecycle/:id/update", {
          expectedVersion: returnedState.version, intake: revisedIntake,
          sourceDocuments: [], skillBundleConfirmed: true, classificationConfirmed: true,
        }, businessCase.caseId, "cio");
        assert.equal(revised.code, 200, JSON.stringify(revised.body));
        assert.equal(revised.body.lifecycle.caseId, businessCase.caseId);
        assert.equal(revised.body.lifecycle.stage, "draft");
        assert.equal(revised.body.lifecycle.revision, businessCase.revision + 1);
        assert.equal(revised.body.lifecycle.projectId, null);
        assert.equal(revised.body.lifecycle.intake.scope, revisedIntake.scope);
        await assignPendingReview(businessCase.caseId, "sponsor");

        const sponsorGo = await invoke("/api/business-case-lifecycle/:id/decision", {
          expectedVersion: revised.body.lifecycle.version, decisionId: randomUUID(), gate: "sponsor",
          decision: "approve-for-assessment", notes: "Clarifications accepted; proceed to assessment.",
        }, businessCase.caseId);
        assert.equal(sponsorGo.code, 200, JSON.stringify(sponsorGo.body));
        const assessment = sponsorGo.body.lifecycle;
        assert.equal(assessment.stage, "assessment-approved");
        assert.equal(assessment.revision, revised.body.lifecycle.revision);
        assert.equal(assessment.decisions[0].decision, "approve-for-assessment");
        assert.equal(assessment.decisions[0].revision, assessment.revision);
        assert.equal(assessment.decisions.filter((decision: any) =>
          decision.gate === "sponsor" && decision.decision === "return").length, 1);

        // A local, explicitly transaction-scoped discovery trace avoids external AI.
        assessment.skillRuns.push({
          id: randomUUID(), skillId: "opportunity-discovery", skillVersion: "1.0",
          inputRevision: assessment.revision, status: "completed", at: assessment.classification.at,
          actorId, summary: "Transaction-local discovery fixture completed", findings: [], questionIds: [],
        });
        assessment.events.push({
          id: randomUUID(), type: "discovery_completed", actorId, at: assessment.classification.at,
          revision: assessment.revision, summary: "Transaction-local discovery fixture completed",
        });
        await tx.update(businessCaseLifecycles).set({ state: assessment })
          .where(eq(businessCaseLifecycles.businessCaseId, businessCase.caseId));

        const previousDeployment = process.env.REPLIT_DEPLOYMENT;
        process.env.REPLIT_DEPLOYMENT = "1";
        const productionBlocked = await invoke("/api/business-case-lifecycle/:id/ready", {
          expectedVersion: assessment.version,
        }, businessCase.caseId);
        if (previousDeployment === undefined) delete process.env.REPLIT_DEPLOYMENT;
        else process.env.REPLIT_DEPLOYMENT = previousDeployment;
        assert.equal(productionBlocked.code, 403, JSON.stringify(productionBlocked.body));
        assert.equal(productionBlocked.body.error, "Executive review cannot be opened until production executive authority is configured.");

        const prepared = await invoke("/api/business-case-lifecycle/:id/ready", {
          expectedVersion: assessment.version,
        }, businessCase.caseId);
        assert.equal(prepared.code, 200, JSON.stringify(prepared.body));
        assert.equal(prepared.body.lifecycle.stage, "executive-review");
        await assignPendingReview(businessCase.caseId, "executive");
        const executive = await invoke("/api/business-case-lifecycle/:id/decision", {
          expectedVersion: prepared.body.lifecycle.version, decisionId: randomUUID(), gate: "executive",
          decision: "approve", notes: "Executive approves the versioned business case.",
        }, businessCase.caseId);
        assert.equal(executive.code, 200, JSON.stringify(executive.body));
        assert.equal(executive.body.lifecycle.stage, "investment-ready");
        assert.equal(executive.body.lifecycle.decisions[0].gate, "executive");
        await assignPendingReview(businessCase.caseId, "investment");
        const funding = await invoke("/api/business-case-lifecycle/:id/decision", {
          expectedVersion: executive.body.lifecycle.version, decisionId: randomUUID(), gate: "investment",
          decision: "approve", notes: "Funding approved for the Business Case linked to the opportunity.",
        }, businessCase.caseId);
        assert.equal(funding.code, 200, JSON.stringify(funding.body));
        const converted = funding.body.lifecycle;
        assert.equal(converted.stage, "converted");
        assert.equal(converted.projectId != null, true);
        assert.equal(converted.sourceOpportunityId, sourceOpportunity.caseId);
        assert.equal(converted.intake.divisionId, anchor.divisionId);
        assert.equal(converted.intake.valueStreamId, anchor.valueStreamId);
        assert.equal(converted.decisions.find((decision: any) => decision.gate === "investment")?.decision, "approve");

        const matchingProjects = await tx.select().from(projects).where(and(
          eq(projects.configId, configId), eq(projects.name, projectName),
        ));
        assert.equal(matchingProjects.length, 1, "funding creates exactly one project for the approved Business Case");
        const [project] = matchingProjects;
        assert.equal(project.id, converted.projectId);
        assert.equal(project.divisionId, null, "newly funded project remains out of its selected segment pending Product Management approval");
        assert.equal(project.status, "draft");
        assert.equal(converted.projectApproval.status, "draft");
        assert.equal(converted.projectApproval.divisionId, anchor.divisionId, "the selected target segment is retained for later approval");
        assert.equal(converted.projectApproval.valueStreamId, anchor.valueStreamId, "the exact selected value stream is retained for later approval");
        assert.equal(project.valueStreamId, null, "the pending project does not roll up to its stream before Product Management approval");
        assert.equal((await tx.select().from(divisions).where(and(
          eq(divisions.configId, configId), eq(divisions.id, converted.projectApproval.divisionId),
        ))).length, 1);
        assert.equal((await tx.select().from(valueStreams).where(and(
          eq(valueStreams.configId, configId), eq(valueStreams.id, converted.projectApproval.valueStreamId!),
        ))).length, 1);
        const [caseRow] = await tx.select().from(businessCases).where(and(
          eq(businessCases.configId, configId), eq(businessCases.id, businessCase.caseId),
        ));
        assert.equal(caseRow.divisionId, anchor.divisionId);
        assert.deepEqual(caseRow.linkedProjects, [projectName]);
        const [sourceAfterFunding] = await tx.select().from(businessCaseLifecycles).where(and(
          eq(businessCaseLifecycles.configId, configId), eq(businessCaseLifecycles.businessCaseId, sourceOpportunity.caseId),
        ));
        assert.equal(sourceAfterFunding.state.stage, "assessment-approved");
        assert.equal(sourceAfterFunding.state.version, sourceVersion);
        assert.deepEqual(sourceAfterFunding.state.intake, sourceIntake, "funding the linked case must leave the source Opportunity unchanged");
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      database.transaction = originalTransaction;
      accessPolicy.capabilities = originalCapabilities;
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
      if (originalDeployment === undefined) delete process.env.REPLIT_DEPLOYMENT;
      else process.env.REPLIT_DEPLOYMENT = originalDeployment;
    }
    for (const id of createdIds) {
      assert.equal((await db.select().from(businessCases).where(and(
        eq(businessCases.id, id), eq(businessCases.configId, configId),
      ))).length, 0, "the opportunity fixture must be absent after rollback");
    }
    assert.equal((await db.select().from(projects).where(and(
      eq(projects.configId, configId), eq(projects.name, projectName),
    ))).length, 0, "the approved project fixture must be absent after rollback");
  });
