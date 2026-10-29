import test from "node:test";
import assert from "node:assert/strict";
import {
  businessCaseIntakeSchema,
  businessCaseSkillRunSchema,
  uniqueDiscoveryQuestions,
  canContinueGuidedDiscovery,
  businessCaseContributionInputSchema,
  recordStakeholderInput,
  saveDiscoveryAnswer,
  strategicValueConfirmationSchema,
  isOpportunityRecord,
  projectOpportunityValidationIssues,
  canPrepareInvestment,
  canCreateBusinessCaseFromOpportunity,
  canMapProjectToBusinessSegment,
  calculateCaseFinancials,
  newBusinessCaseLifecycle,
  snapshotInvestmentDecision,
} from "../shared/businessCaseLifecycle";
import { canDecideValueReview, eligibleValueGateReviewers } from "../shared/valueReviewInbox";
import type { ValueReview } from "../shared/valueOperations";
import { instantiateValueProjectPlan, VALUE_PROJECT_PLAN_TEMPLATES } from "../shared/valueProjectPlanTemplates";
import { applyBusinessCaseWorkbookMappings } from "../shared/businessCaseWorkbook";

test("new Business Cases must come from eligible saved opportunities while retaining review controls", () => {
  assert.equal(strategicValueConfirmationSchema.parse(true), true);
  assert.equal(strategicValueConfirmationSchema.safeParse(false).success, false, "the API contract cannot infer eligibility from accounting fields");
  const normal = newBusinessCaseLifecycle({ caseId: "opportunity", configId: "tenant-1", actorId: "owner-1", intake: intake(), now: "2026-10-20T12:00:00Z" });
  assert.equal(isOpportunityRecord(normal), true);
  assert.equal(Object.hasOwn(normal.intake, "entryPoint"), false);
  assert.equal(canCreateBusinessCaseFromOpportunity(normal), false, "an unapproved draft cannot enter Business Case planning");
  const direct = newBusinessCaseLifecycle({ caseId: "direct-case", configId: "tenant-1", actorId: "owner-1", intake: { ...intake(), entryPoint: "business-case" }, now: "2026-10-20T12:00:00Z" });
  assert.equal(direct.stage, "draft");
  assert.equal(isOpportunityRecord(direct), false);
  assert.equal(canCreateBusinessCaseFromOpportunity(direct), false);
  assert.ok(canPrepareInvestment(direct).length > 0);
});

test("only a current sponsor-approved Project Opportunity may start a separate Business Case", () => {
  const source = newBusinessCaseLifecycle({
    caseId: "source", configId: "tenant-1", actorId: "owner-1",
    intake: { ...intake(), entryPoint: "opportunity" }, now: "2026-10-20T12:00:00Z",
  });
  assert.equal(canCreateBusinessCaseFromOpportunity(source), false, "draft requires sponsor review");
  source.stage = "returned";
  assert.equal(canCreateBusinessCaseFromOpportunity(source), false, "returned work must be resubmitted and reviewed");
  source.stage = "assessment-approved";
  source.decisions.push({
    id: "current-sponsor-go", gate: "sponsor", decision: "approve-for-assessment",
    actorId: "sponsor-1", actorRole: "sponsor", notes: "Approved for Business Case planning",
    at: "2026-10-20T12:01:00Z", revision: source.revision, snapshot: structuredClone(source.intake),
  });
  assert.equal(isOpportunityRecord(source), true, "an approved source remains visible as an Opportunity until linked");
  assert.equal(canCreateBusinessCaseFromOpportunity(source), true);
  source.decisions[0].revision = source.revision - 1;
  assert.equal(canCreateBusinessCaseFromOpportunity(source), false, "stale sponsor approval cannot authorize conversion");
  source.decisions[0].revision = source.revision;
  for (const stage of ["executive-review", "investment-ready", "approved", "deferred", "rejected", "converted"] as const) {
    source.stage = stage;
    assert.equal(canCreateBusinessCaseFromOpportunity(source), false, `${stage} cannot bypass its current lifecycle`);
  }
});

test("a returned Business Case retains its identity after a recorded sponsor GO", () => {
  const state = newBusinessCaseLifecycle({ caseId: "case-1", configId: "tenant-1", actorId: "owner-1", intake: intake(), now: "2026-10-20T12:00:00Z" });
  state.stage = "returned";
  assert.equal(isOpportunityRecord(state), true);
  state.decisions.push({ id: "sponsor-go", gate: "sponsor", decision: "approve-for-assessment", actorId: "sponsor-1", actorRole: "sponsor", notes: "Recorded assessment approval", at: "2026-10-20T12:01:00Z", revision: state.revision, snapshot: structuredClone(state.intake) });
  assert.equal(isOpportunityRecord(state), false);
  assert.ok(canPrepareInvestment(state).length > 0);
});

function intake() {
  return businessCaseIntakeSchema.parse({
    name: "Customer service modernization",
    problem: "Customers wait too long for service and manual steps increase operating costs.",
    intendedOutcome: "Reduce avoidable effort while maintaining customer satisfaction.",
    sponsor: "Transformation sponsor",
    businessOwner: "Operations leader",
    divisionId: "segment-1",
    portfolioId: null,
    valueStreamId: null,
    scope: "Automate routine, high-volume service requests.",
    alternatives: "Do nothing: continue the existing operating model.",
    dependencies: "Contact-center platform and workforce planning.",
    risksAndMitigations: "Adoption risk; deliver role-based training and monitor service quality.",
    accountingType: "mixed",
    investment: 100000,
    currency: "EUR",
    documents: [],
    criteria: [
      { id: "strategic-fit", name: "Strategic fit", weight: 100, score: 0, evidence: "Reviewed against the approved strategy." },
      { id: "economics", name: "Economics", weight: 0, score: 0, evidence: "Reviewed against the investment case." },
    ],
    measures: [{
      id: "measure-1", objective: "Improve customer service", keyResult: "Reduce avoidable service effort",
      kpi: "Avoidable contacts", category: "customer", improvementDirection: "lower",
      baseline: 100, baselinePeriod: "FY2025", baselineReference: "FY2025 service report, page 42",
      current: 90, target: 70, unit: "contacts", period: "FY2026",
      targetDate: "2026-12-31", owner: "Operations leader", cadence: "quarterly",
      formula: "Count eligible contacts per quarter.",
    }],
    financials: {
      volume: 100, unitCost: 8, expectedBenefitPct: 25, operatingCost: 20, cashConversionPct: 50,
      implementationCost: 30, currency: "EUR", period: "FY2026",
    },
    skillBundle: [{
      skillId: "opportunity-discovery", version: "1.0", trigger: "Sponsor approves assessment",
      dependsOn: [], responsibility: "Guided opportunity questions and answer history",
    }],
    existingProjectId: null,
    existingBenefitId: null,
  });
}

test("Business Case workbook mapping preserves Opportunity values unless a nonblank cell is explicitly mapped", () => {
  const original = intake();
  const result = applyBusinessCaseWorkbookMappings(original, [
    { sourceColumn: "Case title", targetField: "name", cellAddress: "A2", value: "Customer care renewal" },
    { sourceColumn: "Blank problem", targetField: "problem", cellAddress: "B2", value: "" },
    { sourceColumn: "Regulatory", targetField: "isRegulatory", cellAddress: "C2", value: false },
    { sourceColumn: "Segment", targetField: "divisionId", cellAddress: "D2", value: "Retail" },
    { sourceColumn: "Portfolio", targetField: "portfolioId", cellAddress: "E2", value: "Customer portfolio" },
    { sourceColumn: "Volume", targetField: "financials.volume", cellAddress: "F2", value: "2,500" },
    { sourceColumn: "Target", targetField: "measures.target", cellAddress: "G2", value: "55" },
    { sourceColumn: "Measure category", targetField: "measures.category", cellAddress: "H2", value: "Regulatory" },
    { sourceColumn: "Cadence", targetField: "measures.cadence", cellAddress: "I2", value: "Monthly" },
  ], {
    divisions: [{ id: "segment-retail", name: "Retail" }],
    portfolios: [{ id: "portfolio-customer", name: "Customer portfolio" }],
    valueStreams: [{ id: "stream-care", name: "Customer Care" }],
  });
  assert.deepEqual(result.errors, []);
  assert.equal(result.intake.name, "Customer care renewal");
  assert.equal(result.intake.problem, original.problem, "blank source cells never erase Opportunity-prefilled fields");
  assert.equal(result.intake.isRegulatory, false, "false is a real mapped value, not an empty value");
  assert.equal(result.intake.divisionId, "segment-retail");
  assert.equal(result.intake.portfolioId, "portfolio-customer");
  assert.equal(result.intake.financials?.volume, 2500);
  assert.equal(result.intake.measures[0].target, 55);
  assert.equal(result.intake.measures[0].category, "regulatory");
  assert.equal(result.intake.measures[0].cadence, "monthly");
  assert.equal(result.intake.sponsor, original.sponsor, "unmapped Opportunity values remain intact");
});

test("Business Case workbook mapping rejects ambiguous IDs, unsupported currency and duplicate targets", () => {
  const original = intake();
  const ambiguous = applyBusinessCaseWorkbookMappings(original, [
    { sourceColumn: "Segment", targetField: "divisionId", cellAddress: "A2", value: "Retail" },
  ], {
    divisions: [{ id: "segment-1", name: "Retail" }, { id: "segment-2", name: "Retail" }],
    portfolios: [],
    valueStreams: [],
  });
  assert.match(ambiguous.errors[0], /ambiguous/i);
  const currency = applyBusinessCaseWorkbookMappings(original, [
    { sourceColumn: "Currency", targetField: "currency", cellAddress: "A2", value: "USD" },
  ], { divisions: [], portfolios: [], valueStreams: [] });
  assert.match(currency.errors[0], /reporting currency/i);
  const duplicate = applyBusinessCaseWorkbookMappings(original, [
    { sourceColumn: "One", targetField: "name", cellAddress: "A2", value: "First" },
    { sourceColumn: "Two", targetField: "name", cellAddress: "B2", value: "Second" },
  ], { divisions: [], portfolios: [], valueStreams: [] });
  assert.equal(duplicate.errors.length, 1);
});

test("Project Opportunity requires title, description, segment and primary type while return and value fields stay optional", () => {
  const incomplete = {
    ...intake(),
    name: "xy",
    problem: "short",
    divisionId: "",
    opportunityType: null,
  } as ReturnType<typeof businessCaseIntakeSchema.parse>;
  assert.deepEqual(projectOpportunityValidationIssues(incomplete), [
    "Add an opportunity title.",
    "Add a basic description of at least 10 characters.",
    "Choose the business segment.",
    "Choose an opportunity type.",
  ]);

  const withOnlyRequiredFields = businessCaseIntakeSchema.parse({
    ...intake(),
    opportunityType: "innovation",
    investment: null,
    indicativeReturnEstimate: "",
    valueRealizationStatement: "",
    valueMetricIdeas: "",
    isRegulatory: true,
  });
  assert.deepEqual(projectOpportunityValidationIssues(withOnlyRequiredFields), []);
  assert.equal(withOnlyRequiredFields.investment, null);
  assert.equal(withOnlyRequiredFields.isRegulatory, true);
});

test("cash model separates gross benefit, net capacity and cash conversion", () => {
  const result = calculateCaseFinancials(intake().financials!);
  assert.equal(result.grossAnnualBenefit, 200);
  assert.equal(result.netAnnualCapacity, 180);
  assert.equal(result.annualCashBenefit, 90);
  assert.equal(result.firstYearNetCash, 60);
  assert.equal(result.paybackMonths, 4);
});

test("what-if economics apply adoption, containment, handling, AI cost, launch timing and cash conversion", () => {
  const result = calculateCaseFinancials({
    volume: 10_000, unitCost: 100, expectedBenefitPct: 30, operatingCost: 20_000,
    cashConversionPct: 50, implementationCost: 200_000, currency: "EUR", period: "FY2026",
    adoptionPct: 80, containmentPct: 50, handlingReductionPct: 40,
    aiRunCostPerUnit: 2, monthsToLaunch: 6,
  });
  const closeTo = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-8);
  closeTo(result.grossAnnualBenefit, 168_000);
  assert.equal(result.containedVolume, 4_000);
  assert.equal(result.annualAiRunCosts, 8_000);
  closeTo(result.netAnnualCapacity, 140_000);
  closeTo(result.annualCashBenefit, 70_000);
  assert.equal(result.firstYearRunRateMonths, 6);
  closeTo(result.firstYearCashBenefit, 35_000);
  closeTo(result.firstYearNetCash, -165_000);
  closeTo(result.paybackMonths!, 40.285714285714285);
});

test("intake rejects invalid criteria weights and orphaned VRO benefit links; incomplete risk details block funding readiness", () => {
  const good = intake();
  assert.throws(() => businessCaseIntakeSchema.parse({ ...good, criteria: [{ ...good.criteria[0], weight: 80 }] }));
  const partialRisk = businessCaseIntakeSchema.parse({ ...good, risksAndMitigations: "" });
  const partialState = newBusinessCaseLifecycle({ caseId: "partial-risk", configId: "tenant-1", actorId: "owner-1", intake: partialRisk });
  assert.ok(canPrepareInvestment(partialState).some(issue => issue.includes("risk details before funding review")));
  assert.throws(() => businessCaseIntakeSchema.parse({ ...good, existingBenefitId: "benefit-without-project" }));
  assert.throws(() => businessCaseIntakeSchema.parse({ ...good, primarySkillId: "unattached-skill" }));
});

test("configured minimum criterion scores are retained and block funding readiness below threshold", () => {
  const source = intake();
  const candidate = businessCaseIntakeSchema.parse({
    ...source,
    criteria: source.criteria.map((criterion, index) => ({
      ...criterion, score: index === 0 ? 69 : 80, minimumScore: index === 0 ? 70 : null,
    })),
  });
  const state = newBusinessCaseLifecycle({ caseId: "criterion-threshold", configId: "tenant-1", actorId: "owner-1", intake: candidate });
  const thresholdIssue = "A criterion is below its configured minimum score";
  assert.ok(canPrepareInvestment(state).some(issue => issue.includes(thresholdIssue)));
  assert.equal(state.intake.criteria[0].minimumScore, 70);
  state.intake.criteria[0].score = 70;
  assert.equal(canPrepareInvestment(state).some(issue => issue.includes(thresholdIssue)), false);
  state.stage = "investment-ready";
  const approved = snapshotInvestmentDecision({
    state, actorId: "funding-admin", actorRole: "admin", notes: "Threshold met and approved.",
  });
  assert.equal(approved.decisions[0].snapshot.criteria[0].minimumScore, 70);
});

test("discovery removes repeated questions without changing the first saved wording", () => {
  const questions = [
    { id: "first", question: "What baseline should Finance use?", required: true, suggestedBy: "opportunity-discovery v1" },
    { id: "duplicate", question: " WHAT baseline should Finance use?! ", required: false, suggestedBy: "benefit-assurance v2" },
    { id: "other", question: "Which owner validates the target?", required: true },
  ];
  assert.deepEqual(uniqueDiscoveryQuestions(questions), [questions[0], questions[2]]);
  assert.deepEqual(uniqueDiscoveryQuestions([questions[1]], [questions[0]]), [], "follow-up passes do not repeat questions already saved on the case");
});

test("new approved projects require a selected workplan template; existing projects do not", () => {
  const state = newBusinessCaseLifecycle({ caseId: "template-gate", configId: "tenant-1", actorId: "owner-1", intake: intake(), now: "2026-10-20T12:00:00Z" });
  assert.ok(canPrepareInvestment(state).some(issue => issue.includes("project plan template")));
  state.intake.existingProjectId = "existing-project";
  assert.equal(canPrepareInvestment(state).some(issue => issue.includes("project plan template")), false);
});

test("funding readiness requires each measure's baseline period and supporting reference", () => {
  const valid = intake();
  const missingBaselineSource = businessCaseIntakeSchema.parse({
    ...valid,
    measures: [{ ...valid.measures[0], baselinePeriod: undefined, baselineReference: undefined }],
  });
  const state = newBusinessCaseLifecycle({
    caseId: "baseline-source", configId: "tenant-1", actorId: "owner-1", intake: missingBaselineSource,
    now: "2026-10-20T12:00:00Z",
  });
  assert.ok(canPrepareInvestment(state).some(issue => issue.includes("baseline period and supporting reference")));
  assert.equal(businessCaseIntakeSchema.safeParse({
    ...valid, measures: [{ ...valid.measures[0], baselineReference: "" }],
  }).success, true, "An incomplete draft can be saved and completed before funding review.");
});

test("partial opportunity details can be saved as a draft and remain blocked from investment review", () => {
  const partial = businessCaseIntakeSchema.parse({
    ...intake(), problem: "", intendedOutcome: "", sponsor: "", businessOwner: "", scope: "",
    alternatives: "", risksAndMitigations: "",
    measures: [{ ...intake().measures[0], objective: "", keyResult: "", kpi: "", baselinePeriod: "",
      baselineReference: "", owner: "", unit: "", period: "", targetDate: "", formula: "" }],
  });
  const state = newBusinessCaseLifecycle({ caseId: "progressive-draft", configId: "tenant-1", actorId: "owner-1", intake: partial });
  assert.equal(state.stage, "draft");
  const issues = canPrepareInvestment(state);
  assert.ok(issues.some(issue => issue.includes("Complete the problem, outcome, sponsor")));
  assert.ok(issues.some(issue => issue.includes("Complete each outcome measure")));
  assert.ok(issues.some(issue => issue.includes("baseline period and supporting reference")));
});

test("each project plan template instantiates segment-ready milestones, features, stories, tasks, resources and risks", () => {
  assert.deepEqual(VALUE_PROJECT_PLAN_TEMPLATES.map(template => template.name), [
    "Business project delivery",
    "SAP / ERP transformation",
    "AI / data delivery",
  ]);
  for (const template of VALUE_PROJECT_PLAN_TEMPLATES) {
    const plan = instantiateValueProjectPlan(template.id, intake(), new Date("2026-10-20T12:00:00Z"));
    assert.equal(plan.features.length, 3);
    assert.equal(plan.milestones.length, 4);
    assert.ok(plan.features.every(feature => feature.stories.length === 2 && feature.stories.every(story => story.tasks.length === 2)));
    assert.ok(plan.resources.length >= 3);
    assert.ok(plan.resources.every(resource => Number.isInteger(resource.allocation) && resource.allocation > 0 && resource.allocation <= 100));
    assert.ok(plan.risks.length >= 2);
    assert.ok(plan.endDate > plan.startDate);
    assert.ok(plan.milestones.every(milestone => milestone.targetDate >= plan.startDate && milestone.targetDate <= plan.endDate));
  }
});

test("skill execution evidence requires a versioned input snapshot, control trace and actual tool list", () => {
  const run = {
    id: "run-1", skillId: "measurement-contract", skillVersion: "application", inputRevision: 2,
    status: "completed" as const, at: "2026-10-20T12:00:00.000Z", actorId: "editor-1", summary: "Cash bridge checked.",
    inputSnapshot: { caseId: "case-1", revision: 2, intake: { investment: 100 } },
    controlIds: ["businessCaseIntakeSchema", "canPrepareInvestment"],
    toolsInvoked: ["canPrepareInvestment", "calculateCaseFinancials"],
    findings: ["financial-bridge-calculated"], recommendations: [], proposedChanges: [], questionIds: [],
  };
  assert.deepEqual(businessCaseSkillRunSchema.parse(run), run);
  assert.throws(() => businessCaseSkillRunSchema.parse({ ...run, toolsInvoked: [] }));
  assert.throws(() => businessCaseSkillRunSchema.parse({ ...run, inputSnapshot: {} }));
});

test("an existing project can be assigned to a segment only when unassigned or already in that segment", () => {
  assert.equal(canMapProjectToBusinessSegment(null, "segment-1"), true);
  assert.equal(canMapProjectToBusinessSegment("segment-1", "segment-1"), true);
  assert.equal(canMapProjectToBusinessSegment("segment-2", "segment-1"), false);
});

test("an existing project remains a proposed link until investment approval", () => {
  const selectedProject = businessCaseIntakeSchema.parse({ ...intake(), existingProjectId: "project-1" });
  const state = newBusinessCaseLifecycle({ caseId: "proposed-project", configId: "tenant-1", actorId: "owner-1", intake: selectedProject });
  assert.equal(state.intake.existingProjectId, "project-1");
  assert.equal(state.projectId, null);
  assert.equal(canPrepareInvestment(state).some(issue => issue.includes("project plan template")), false);
});

test("Action Inbox allows an assigned Admin to approve a case they sponsored and permits the CFO persona", () => {
  const state = newBusinessCaseLifecycle({ caseId: "case-roles", configId: "tenant-1", actorId: "author", intake: intake(), now: "2026-10-20T12:00:00Z" });
  const sponsorReview: ValueReview = {
    id: "sponsor-review", caseId: state.caseId, kind: "sponsor" as const, status: "pending" as const,
    caseVersion: state.version, revision: state.revision, sender: "author", recipient: null, recipientRole: "editor",
    at: state.classification.at, dueAt: null, title: "Business sponsor review", notes: "",
    snapshot: state.intake, sourceEventId: null, decisions: [],
  };
  const members = [
    { id: "author", role: "editor", name: "Opportunity author" },
    { id: "sponsor", role: "editor", name: "Assigned sponsor" },
    { id: "sponsor-admin", role: "admin", name: "Admin sponsor" },
    { id: "finance", role: "admin", name: "Finance administrator" },
    { id: "cfo", role: "cfo", name: "CFO" },
  ];
  assert.equal(canDecideValueReview(sponsorReview, state, { actorId: "author", role: "editor" }), false,
    "an unassigned gate cannot be decided");
  assert.deepEqual(eligibleValueGateReviewers(sponsorReview, state, members).map(person => person.id), ["author", "sponsor", "sponsor-admin", "finance"]);
  const assignedSponsorReview = { ...sponsorReview, recipient: "sponsor" };
  assert.equal(canDecideValueReview(assignedSponsorReview, state, { actorId: "sponsor", role: "editor" }), true);

  state.decisions.push({
    id: "sponsor-decision", gate: "sponsor", decision: "approve-for-assessment", actorId: "sponsor-admin",
    actorRole: "admin", notes: "Proceed to assessment.", at: state.classification.at,
    revision: state.revision, snapshot: structuredClone(state.intake),
  });
  const investmentReview = { ...assignedSponsorReview, id: "investment-review", kind: "investment" as const,
    recipient: "finance", recipientRole: "admin" };
  assert.equal(canDecideValueReview(investmentReview, state, { actorId: "finance", role: "admin" }), true);
  assert.equal(canDecideValueReview({ ...investmentReview, recipient: "sponsor-admin" }, state, { actorId: "sponsor-admin", role: "admin" }), true,
    "the company Admin can approve the same case they sponsored");
  assert.equal(canDecideValueReview({ ...investmentReview, recipient: "cfo" }, state, { actorId: "cfo", role: "cfo" }), true,
    "the assigned CFO persona can approve the funding gate");
  assert.deepEqual(eligibleValueGateReviewers(investmentReview, state, members).map(person => person.id), ["sponsor-admin", "finance", "cfo"]);
  const cfoSponsorReview = { ...investmentReview, recipient: "cfo" };
  state.decisions[0].actorId = "cfo";
  assert.equal(canDecideValueReview(cfoSponsorReview, state, { actorId: "cfo", role: "cfo" }), false,
    "the CFO persona must not approve their own sponsored case");
  assert.equal(canDecideValueReview({ ...investmentReview, recipient: "sponsor" }, state, { actorId: "sponsor", role: "editor" }), false,
    "an editor sponsor cannot approve the funding gate");
});

test("investment readiness requires current-revision sponsor approval and completed discovery", () => {
  const state = newBusinessCaseLifecycle({ caseId: "case-1", configId: "tenant-1", actorId: "sponsor-1", intake: intake(), now: "2026-10-19T12:00:00.000Z" });
  state.intake.projectTemplateId = "standard-delivery";
  assert.ok(canPrepareInvestment(state).some(issue => issue.includes("guided opportunity discovery")));
  state.stage = "assessment-approved";
  state.decisions.push({
    id: "decision-1", gate: "sponsor", decision: "approve-for-assessment", actorId: "sponsor-1",
    actorRole: "editor", notes: "Assess the proposed opportunity.", at: state.classification.at,
    revision: state.revision, snapshot: structuredClone(state.intake),
  });
  state.skillRuns.push({
    id: "run-1", skillId: "opportunity-discovery", skillVersion: "1.0", inputRevision: state.revision,
    status: "completed", at: state.classification.at, actorId: "sponsor-1", summary: "Discovery complete.",
    findings: [], questionIds: [],
  });
  assert.ok(canPrepareInvestment(state).some(issue => issue.includes("guided opportunity discovery")), "A skill result alone does not prove that application discovery completed.");
  state.events.push({ id: "discovery-event", type: "discovery_completed", actorId: "sponsor-1",
    at: state.classification.at, revision: state.revision, summary: "Guided discovery completed." });
  assert.deepEqual(canPrepareInvestment(state), []);
  state.revision++;
  assert.ok(canPrepareInvestment(state).some(issue => issue.includes("current case revision")));
});

test("follow-up discovery is available only after a new saved answer or correction", () => {
  const state = newBusinessCaseLifecycle({ caseId: "case-followup", configId: "tenant-1", actorId: "sponsor-1", intake: intake(), now: "2026-10-20T12:00:00.000Z" });
  state.skillRuns.push({
    id: "discovery-run", skillId: "opportunity-discovery", skillVersion: "1.0", inputRevision: state.revision,
    status: "completed", at: "2026-10-20T12:00:00.000Z", actorId: "sponsor-1", summary: "Questions saved.", findings: [], questionIds: [],
  });
  state.events.push({ id: "discovery-complete", type: "discovery_completed", actorId: "sponsor-1", at: "2026-10-20T12:00:00.000Z", revision: state.revision, summary: "Questions saved." });
  state.questions.push({
    id: "question-1", question: "Which source supports the baseline?", required: true, suggestedBy: "opportunity-discovery",
    answered: "", answeredBy: "", answeredAt: "", evidence: "", sourceDetails: "",
  });
  assert.equal(canContinueGuidedDiscovery(state), false, "a repeated paid pass is not offered without new saved input");
  const saved = saveDiscoveryAnswer(state, {
    questionId: "question-1", answer: "The owner confirmed the baseline.",
    evidence: "The result came from the signed monthly report.", sourceDetails: "Monthly close report, page 4",
  }, "sponsor-1", "2026-10-20T12:00:01.000Z");
  assert.equal(saved.changed, true);
  assert.equal(state.questions[0].answered, "", "saving an answer does not mutate a prior lifecycle snapshot");
  assert.equal(saved.state.questions[0].sourceDetails, "Monthly close report, page 4");
  assert.equal(canContinueGuidedDiscovery(saved.state), true, "a saved answer/evidence correction enables an explicit follow-up pass");
  assert.equal(JSON.parse(JSON.stringify(saved.state)).events[0].snapshot.current.evidence, "The result came from the signed monthly report.");
  const noChange = saveDiscoveryAnswer(saved.state, {
    questionId: "question-1", answer: "The owner confirmed the baseline.",
    evidence: "The result came from the signed monthly report.", sourceDetails: "Monthly close report, page 4",
  }, "sponsor-1", "2026-10-20T12:00:01.500Z");
  assert.equal(noChange.changed, false, "saving unchanged content does not create another audit version");
  const corrected = saveDiscoveryAnswer(saved.state, {
    questionId: "question-1", answer: "The owner corrected the baseline.",
    evidence: "Corrected report line.", sourceDetails: "Monthly close report, page 5",
  }, "sponsor-1", "2026-10-20T12:00:01.750Z");
  assert.equal(corrected.state.events[0].snapshot.previous.answer, "The owner confirmed the baseline.");
  assert.equal(corrected.state.events[0].snapshot.current.sourceDetails, "Monthly close report, page 5");
  assert.equal(canContinueGuidedDiscovery(corrected.state), true, "a corrected answer remains available to an explicit follow-up pass");
  corrected.state.events.push({ id: "discovery-complete-2", type: "discovery_completed", actorId: "sponsor-1", at: "2026-10-20T12:00:02.000Z", revision: state.revision, summary: "Follow-up saved." });
  assert.equal(canContinueGuidedDiscovery(corrected.state), false, "the next pass again requires a newer saved answer or correction");
});

test("stakeholder votes are structured and enable an explicit skill follow-up", () => {
  assert.deepEqual(businessCaseContributionInputSchema.parse({ vote: "defer" }), { vote: "defer", comment: "" });
  assert.throws(() => businessCaseContributionInputSchema.parse({ vote: "pending", comment: "" }));
  const state = newBusinessCaseLifecycle({
    caseId: "case-stakeholder-input", configId: "tenant-1", actorId: "sponsor-1", intake: intake(), now: "2026-10-20T12:00:00.000Z",
  });
  state.skillRuns.push({
    id: "discovery-run", skillId: "opportunity-discovery", skillVersion: "1.0", inputRevision: state.revision,
    status: "completed", at: "2026-10-20T12:00:00.000Z", actorId: "sponsor-1", summary: "Initial review.", findings: [], questionIds: [],
  });
  state.events.push({
    id: "discovery-complete", type: "discovery_completed", actorId: "sponsor-1", at: "2026-10-20T12:00:00.000Z",
    revision: state.revision, summary: "Initial review.",
  });
  const contributed = recordStakeholderInput(state,
    businessCaseContributionInputSchema.parse({ vote: "defer", comment: "Clarify service capacity before approval." }),
    "segment-lead-1", "editor", "2026-10-20T12:01:00.000Z", "contribution-event-1");
  assert.equal(state.contributions.length, 0, "recording feedback does not mutate the prior lifecycle snapshot");
  assert.equal(contributed.contributions.length, 1);
  assert.equal(canContinueGuidedDiscovery(contributed), true, "a new stakeholder vote/comment enables one evidence-based follow-up");
  const revisedContribution = recordStakeholderInput(contributed,
    businessCaseContributionInputSchema.parse({ vote: "approve", comment: "Capacity is now confirmed." }),
    "segment-lead-1", "editor", "2026-10-20T12:01:30.000Z", "contribution-event-2");
  assert.equal(revisedContribution.contributions.length, 1, "an actor edits their own vote instead of inflating the contributor count");
  assert.equal(revisedContribution.events[0].snapshot.previous.vote, "defer", "the previous vote remains in the audit event");
  const followUp = structuredClone(revisedContribution);
  followUp.events.push({
    id: "discovery-complete-2", type: "discovery_completed", actorId: "sponsor-1", at: "2026-10-20T12:02:00.000Z",
    revision: followUp.revision, summary: "Follow-up review.",
  });
  followUp.skillRuns.push({
    id: "discovery-run-2", skillId: "opportunity-discovery", skillVersion: "1.0", inputRevision: followUp.revision,
    status: "completed", at: "2026-10-20T12:02:00.000Z", actorId: "sponsor-1", summary: "Follow-up review.",
    findings: [], questionIds: [], inputSnapshot: { stakeholderInput: structuredClone(followUp.contributions) },
  });
  assert.equal(canContinueGuidedDiscovery(followUp), false, "the next pass needs a newer saved answer or contribution");
});

test("investment decision records an immutable snapshot and allows an Admin owner to approve the same case", () => {
  const state = newBusinessCaseLifecycle({ caseId: "case-2", configId: "tenant-1", actorId: "sponsor-1", intake: intake(), now: "2026-10-19T12:00:00.000Z" });
  state.stage = "investment-ready";
  assert.throws(() => snapshotInvestmentDecision({ state, actorId: "sponsor-1", actorRole: "editor", notes: "Approved", now: "2026-10-19T12:30:00.000Z" }),
    /company Admin/);
  assert.throws(() => snapshotInvestmentDecision({ state, actorId: "sponsor-1", actorRole: "cfo", notes: "Approved", now: "2026-10-19T12:30:00.000Z" }),
    /company Admin/);
  const sameAdmin = snapshotInvestmentDecision({ state, actorId: "sponsor-1", actorRole: "admin", notes: "Admin approves same case.", now: "2026-10-19T12:30:00.000Z" });
  assert.equal(sameAdmin.stage, "approved");
  assert.equal(sameAdmin.decisions[0].actorId, "sponsor-1");
  assert.equal(sameAdmin.decisions[0].actorRole, "admin");
  const approved = snapshotInvestmentDecision({ state, actorId: "cfo-1", actorRole: "admin", notes: "Approved after review.", now: "2026-10-19T12:30:00.000Z" });
  assert.equal(approved.stage, "approved");
  assert.equal(approved.decisions[0].snapshot.name, "Customer service modernization");
  assert.equal(state.stage, "investment-ready");
});
