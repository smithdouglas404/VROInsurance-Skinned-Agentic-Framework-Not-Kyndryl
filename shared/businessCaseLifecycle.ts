import { z } from "zod";
import { VALUE_PROJECT_PLAN_TEMPLATE_IDS } from "./valueProjectPlanTemplates";
import { productDefinitionOutputSchema } from "./businessCaseDiscovery";

export const strategicValueConfirmationSchema = z.literal(true);
export const businessCaseContributionInputSchema = z.object({
  vote: z.enum(["approve", "defer", "reject"]),
  comment: z.string().trim().max(3000).default(""),
}).strict();
export const businessCaseContributionSchema = businessCaseContributionInputSchema.extend({
  id: z.string().min(1),
  actorId: z.string().min(1),
  actorRole: z.string().min(1),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
}).strict();
export type BusinessCaseContribution = z.infer<typeof businessCaseContributionSchema>;
export const projectOpportunityTypeSchema = z.enum([
  "innovation", "revenue-generating", "cost-reduction", "efficiency",
]);
export const projectTypeSchema = z.enum(["traditional", "use-case"]);
export type ProjectType = z.infer<typeof projectTypeSchema>;
export const projectBmadContentSchema = z.object({
  brd: z.string().trim().min(100).max(12000),
  trd: z.string().trim().min(100).max(12000),
  openQuestions: z.array(z.string().trim().min(2).max(500)).max(20),
  questionAnswers: z.array(z.object({ question: z.string().trim().min(2).max(500),
    answer: z.string().trim().max(2000) }).strict()).max(20),
  assumptions: z.array(z.string().trim().min(2).max(500)).max(20),
  sources: z.array(z.string().trim().min(2).max(500)).max(30),
}).strict();
export type ProjectBmadContent = z.infer<typeof projectBmadContentSchema>;
export type ProjectBmadDraft = ProjectBmadContent & {
  version: number; sourceVersion: number; status: "generated" | "reviewed";
  generatedAt: string; generatedBy: string; reviewedAt?: string; reviewedBy?: string;
};

export const investmentCriterionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(180),
  weight: z.number().finite().min(0).max(100),
  score: z.number().finite().min(0).max(100).nullable(),
  minimumScore: z.number().finite().min(0).max(100).nullable().optional(),
  evidence: z.string().trim().max(2000),
}).strict();

export const businessCaseMeasureSchema = z.object({
  id: z.string().trim().min(1).max(80),
  objective: z.string().trim().max(300),
  keyResult: z.string().trim().max(300),
  kpi: z.string().trim().max(160),
  category: z.enum(["financial", "capacity", "customer", "regulatory", "resilience", "strategic", "delivery"]),
  improvementDirection: z.enum(["higher", "lower"]),
  baseline: z.number().finite(),
  baselinePeriod: z.string().trim().max(80).optional(),
  baselineReference: z.string().trim().max(1000).optional(),
  current: z.number().finite(),
  target: z.number().finite(),
  unit: z.string().trim().max(60),
  period: z.string().trim().max(80),
  targetDate: z.string().refine(value => !value || /^\d{4}-\d{2}-\d{2}$/.test(value)),
  owner: z.string().trim().max(160),
  cadence: z.enum(["weekly", "monthly", "quarterly", "annual"]),
  formula: z.string().trim().max(500),
}).strict();

export const businessCaseFinancialsSchema = z.object({
  volume: z.number().finite().min(0).max(1e9),
  unitCost: z.number().finite().min(0).max(1e6),
  expectedBenefitPct: z.number().finite().min(0).max(100),
  operatingCost: z.number().finite().min(0).max(1e12),
  cashConversionPct: z.number().finite().min(0).max(100),
  implementationCost: z.number().finite().min(0).max(1e12),
  adoptionPct: z.number().finite().min(0).max(100).optional(),
  containmentPct: z.number().finite().min(0).max(100).optional(),
  handlingReductionPct: z.number().finite().min(0).max(100).optional(),
  aiRunCostPerUnit: z.number().finite().min(0).max(1e6).optional(),
  monthsToLaunch: z.number().finite().int().min(0).max(60).optional(),
  currency: z.string().trim().min(3).max(3),
  period: z.string().trim().min(1).max(40),
}).strict();
export type BusinessCaseFinancials = z.infer<typeof businessCaseFinancialsSchema>;

export const businessCaseIntakeSchema = z.object({
  entryPoint: z.enum(["opportunity", "business-case"]).optional(),
  name: z.string().trim().min(3).max(180),
  problem: z.string().trim().max(4000),
  opportunityType: projectOpportunityTypeSchema.nullable().default(null),
  isRegulatory: z.boolean().default(false),
  indicativeReturnEstimate: z.string().trim().max(100).default(""),
  valueRealizationStatement: z.string().trim().max(2000).default(""),
  valueMetricIdeas: z.string().trim().max(3000).default(""),
  intendedOutcome: z.string().trim().max(2000),
  sponsor: z.string().trim().max(160),
  businessOwner: z.string().trim().max(160),
  divisionId: z.string().trim().min(1).max(120),
  portfolioId: z.string().trim().max(120).nullable(),
  valueStreamId: z.string().trim().max(120).nullable(),
  scope: z.string().trim().max(3000),
  alternatives: z.string().trim().max(3000),
  dependencies: z.string().trim().max(3000),
  risksAndMitigations: z.string().trim().max(3000),
  regulatoryContext: z.array(z.string().trim().min(2).max(120)).max(30).optional(),
  accountingType: z.enum(["capex", "opex", "mixed", "undecided"]),
  investment: z.number().finite().min(0).max(1e12).nullable().default(null),
  currency: z.string().trim().min(3).max(3),
  documents: z.array(z.object({
    title: z.string().trim().min(1).max(200),
    url: z.string().trim().url().max(2000),
    note: z.string().trim().max(1000),
  }).strict()).max(20),
  criteria: z.array(investmentCriterionSchema).min(2).max(10),
  measures: z.array(businessCaseMeasureSchema).min(1).max(20),
  financials: businessCaseFinancialsSchema.nullable(),
  skillBundle: z.array(z.object({
    skillId: z.string().regex(/^[a-z][a-z0-9-]{2,79}$/),
    version: z.string().trim().min(1).max(40),
    trigger: z.string().trim().min(1).max(200),
    dependsOn: z.array(z.string().trim().min(1).max(80)).max(5),
    responsibility: z.string().trim().min(1).max(160),
  }).strict()).min(1).max(6),
  primarySkillId: z.string().regex(/^[a-z][a-z0-9-]{2,79}$/).nullable().optional(),
  existingProjectId: z.string().trim().max(120).nullable(),
  existingBenefitId: z.string().trim().max(160).nullable(),
  projectTemplateId: z.enum(VALUE_PROJECT_PLAN_TEMPLATE_IDS).nullable().default(null),
}).strict().superRefine((value, ctx) => {
  const total = value.criteria.reduce((sum, item) => sum + item.weight, 0);
  if (total !== 100) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["criteria"], message: "Investment-criteria weights must total 100%." });
  if (new Set(value.criteria.map(item => item.id)).size !== value.criteria.length)
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["criteria"], message: "Investment-criteria links must be unique." });
  if (new Set(value.measures.map(item => item.id)).size !== value.measures.length)
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["measures"], message: "Measurement IDs must be unique." });
  if (value.financials && value.financials.currency !== value.currency)
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["financials", "currency"], message: "Financial assumptions must use the opportunity currency." });
  if (value.existingBenefitId && !value.existingProjectId)
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["existingBenefitId"], message: "Select the project's existing value benefit too." });
  if (value.primarySkillId && !value.skillBundle.some(pin => pin.skillId === value.primarySkillId))
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["primarySkillId"], message: "Choose a primary skill from the pinned bundle." });
});
export type BusinessCaseIntake = z.infer<typeof businessCaseIntakeSchema>;

/** Minimum fields for a crowdsourced Project Opportunity, before Business Case discovery. */
export function projectOpportunityValidationIssues(intake: BusinessCaseIntake) {
  const issues: string[] = [];
  if (intake.name.trim().length < 3) issues.push("Add an opportunity title.");
  if (intake.problem.trim().length < 10) issues.push("Add a basic description of at least 10 characters.");
  if (!intake.divisionId.trim()) issues.push("Choose the business segment.");
  if (!intake.opportunityType) issues.push("Choose an opportunity type.");
  return issues;
}

/** Keep the first human-readable version of a repeated discovery question. */
export function uniqueDiscoveryQuestions<T extends { question: string }>(
  questions: T[], existing: Array<{ question: string }> = [],
): T[] {
  const normalize = (question: string) => question.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const seen = new Set(existing.map(item => normalize(item.question)).filter(Boolean));
  return questions.filter(item => {
    const normalized = normalize(item.question);
    if (!normalized || seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
}

/** An unassigned project may be mapped on approval; an assigned project may not be silently moved. */
export function canMapProjectToBusinessSegment(projectDivisionId: string | null, selectedDivisionId: string) {
  return !projectDivisionId || projectDivisionId === selectedDivisionId;
}

export const businessCaseSkillRunSchema = z.object({
  id: z.string().min(1), skillId: z.string().min(1), skillVersion: z.string().min(1),
  inputRevision: z.number().int().positive(), status: z.enum(["completed", "failed"]),
  at: z.string().datetime(), actorId: z.string().min(1), summary: z.string().min(1),
  inputSnapshot: z.object({}).passthrough().refine(snapshot => Object.keys(snapshot).length > 0),
  controlIds: z.array(z.string().min(1)).max(100),
  toolsInvoked: z.array(z.string().min(1)).min(1).max(30),
  findings: z.array(z.string().max(2000)).max(100),
  recommendations: z.array(z.string().max(2000)).max(100),
  proposedChanges: z.array(z.object({
    field: z.enum(["problem", "intendedOutcome", "scope", "alternatives", "dependencies", "risksAndMitigations", "indicativeReturnEstimate", "valueRealizationStatement", "valueMetricIdeas"]),
    value: z.string().trim().min(1).max(3000),
    rationale: z.string().trim().min(8).max(1000),
    sourceReferences: z.array(z.string().trim().min(1).max(300)).max(8),
  }).strict()).max(10).default([]),
  productDefinition: productDefinitionOutputSchema.optional(),
  questionIds: z.array(z.string().min(1)).max(100),
}).strict();
export type BusinessCaseSkillRun = z.infer<typeof businessCaseSkillRunSchema>;
export type LegacyBusinessCaseSkillRun = Omit<BusinessCaseSkillRun, "inputSnapshot" | "controlIds" | "toolsInvoked" | "recommendations" | "proposedChanges"> &
  Partial<Pick<BusinessCaseSkillRun, "inputSnapshot" | "controlIds" | "toolsInvoked" | "recommendations" | "proposedChanges">>;

/** Presentation classification, never an approval or authorization shortcut. */
export function isOpportunityRecord(record: Pick<BusinessCaseLifecycle, "intake" | "stage" | "decisions">): boolean {
  if (record.intake.entryPoint === "business-case") return false;
  if (record.stage === "assessment-approved" && record.intake.entryPoint === "opportunity") return true;
  if (["assessment-approved", "executive-review", "investment-ready", "approved", "converted"].includes(record.stage)) return false;
  if (record.intake.entryPoint === "opportunity") return true;
  return !record.decisions.some(decision => decision.gate === "sponsor" && decision.decision === "approve-for-assessment");
}

/** A Business Case may start only after the current sponsor review approves the saved Opportunity.
 * Deferred, rejected, returned, stale approvals and already-progressed records remain in their
 * existing lifecycle rather than being copied into a second case.
 */
export function canCreateBusinessCaseFromOpportunity(record: Pick<BusinessCaseLifecycle, "intake" | "stage" | "decisions" | "revision">): boolean {
  return record.intake.entryPoint === "opportunity"
    && record.stage === "assessment-approved"
    && record.decisions.some(decision =>
      decision.gate === "sponsor"
      && decision.decision === "approve-for-assessment"
      && decision.revision === record.revision);
}

export type BusinessCaseLifecycle = {
  schemaVersion: 1;
  caseId: string;
  configId: string;
  /** Set only when a separately created Business Case was sourced from an Opportunity. */
  sourceOpportunityId?: string | null;
  ownerActorId: string;
  version: number;
  revision: number;
  classification: { strategic: true; valueTracked: true; actorId: string; at: string };
  stage: "draft" | "assessment-approved" | "executive-review" | "investment-ready" | "approved" | "returned" | "deferred" | "rejected" | "converted";
  intake: BusinessCaseIntake;
  contributions: BusinessCaseContribution[];
  questions: {
    id: string; question: string; required: boolean; suggestedBy: string; answered: string; answeredBy: string; answeredAt: string;
    evidence?: string; sourceDetails?: string;
  }[];
  decisions: { id: string; reviewId?: string; gate: "sponsor" | "executive" | "investment"; decision: string; actorId: string; actorRole: string; notes: string; at: string; revision: number; snapshot: BusinessCaseIntake }[];
  skillRuns: Array<BusinessCaseSkillRun | LegacyBusinessCaseSkillRun>;
  scenarios: { id: string; name: string; at: string; actorId: string; inputs: BusinessCaseFinancials; result: ReturnType<typeof calculateCaseFinancials> }[];
  projectId: string | null;
  projectApproval?: {
    status: "draft" | "pending-approval" | "approved" | "returned" | "deferred" | "rejected";
    divisionId: string;
    portfolioId?: string | null;
    valueStreamId?: string | null;
    projectType?: z.infer<typeof projectTypeSchema> | null;
    bmadDraft?: ProjectBmadDraft | null;
    submittedAt: string | null;
    submittedBy?: string | null;
    submittedNotes?: string;
    decisions: { id: string; actorId: string; actorRole: string; decision: "approve" | "return" | "defer" | "reject"; notes: string; at: string }[];
  } | null;
  vroBenefitId: string | null;
  events: { id: string; type: string; actorId: string; at: string; revision: number; summary: string; snapshot?: unknown }[];
};

export function calculateCaseFinancials(input: BusinessCaseFinancials) {
  const adoption = (input.adoptionPct ?? 100) / 100;
  const containment = (input.containmentPct ?? 0) / 100;
  const handlingReduction = (input.handlingReductionPct ?? 100) / 100;
  const realizedBenefitShare = adoption * (containment + (1 - containment) * handlingReduction);
  const grossAnnualBenefit = input.volume * input.unitCost * input.expectedBenefitPct / 100 * realizedBenefitShare;
  const containedVolume = input.volume * adoption * containment;
  const annualAiRunCosts = containedVolume * (input.aiRunCostPerUnit ?? 0);
  const netAnnualCapacity = grossAnnualBenefit - input.operatingCost - annualAiRunCosts;
  const annualCashBenefit = netAnnualCapacity * input.cashConversionPct / 100;
  const monthsToLaunch = input.monthsToLaunch ?? 0;
  const firstYearRunRateMonths = Math.max(0, 12 - monthsToLaunch);
  const firstYearCashBenefit = annualCashBenefit * firstYearRunRateMonths / 12;
  return {
    grossAnnualBenefit,
    containedVolume,
    annualAiRunCosts,
    netAnnualCapacity,
    annualCashBenefit,
    firstYearRunRateMonths,
    firstYearCashBenefit,
    firstYearNetCash: firstYearCashBenefit - input.implementationCost,
    paybackMonths: annualCashBenefit > 0 && input.implementationCost > 0
      ? monthsToLaunch + input.implementationCost / (annualCashBenefit / 12) : null,
  };
}

export function newBusinessCaseLifecycle(input: {
  caseId: string; configId: string; actorId: string; intake: BusinessCaseIntake; now?: string;
}): BusinessCaseLifecycle {
  const now = input.now || new Date().toISOString();
  return {
    schemaVersion: 1, caseId: input.caseId, configId: input.configId, ownerActorId: input.actorId,
    version: 1, revision: 1, stage: "draft",
    classification: { strategic: true, valueTracked: true, actorId: input.actorId, at: now },
    intake: businessCaseIntakeSchema.parse(input.intake),
    contributions: [], questions: [], decisions: [], skillRuns: [], scenarios: [], projectId: null, projectApproval: null,
    vroBenefitId: null,
    events: [{ id: `${input.caseId}:created`, type: input.intake.entryPoint === "business-case" ? "business_case_created" : "opportunity_created",
      actorId: input.actorId, at: now, revision: 1,
      summary: input.intake.entryPoint === "business-case" ? "Business Case entered for value assessment." : "Opportunity entered for value assessment." }],
  };
}

export function recordStakeholderInput(
  state: BusinessCaseLifecycle,
  input: z.infer<typeof businessCaseContributionInputSchema>,
  actorId: string,
  actorRole: string,
  at: string,
  id: string,
): BusinessCaseLifecycle {
  const next = structuredClone(state);
  const prior = next.contributions.find(contribution => contribution.actorId === actorId);
  const contribution = {
    id: prior?.id || id, actorId, actorRole, vote: input.vote, comment: input.comment,
    createdAt: prior?.createdAt || at, updatedAt: at,
  };
  if (prior) {
    const index = next.contributions.findIndex(item => item.actorId === actorId);
    next.contributions[index] = contribution;
  } else {
    next.contributions.push(contribution);
  }
  next.version++;
  next.events.unshift({
    id, type: "stakeholder_input_saved", actorId, at, revision: state.revision,
    summary: `Stakeholder input recorded: ${input.vote}.`,
    snapshot: { previous: prior ? structuredClone(prior) : null, current: structuredClone(contribution) },
  });
  return next;
}

export function hasCompletedGuidedDiscovery(state: BusinessCaseLifecycle) {
  // Discovery is an application step, not a requirement to select one named skill.
  // Keep legacy app traces valid only with their matching completion event.
  return state.events.some(event => event.type === "discovery_completed" && event.revision === state.revision) &&
    state.skillRuns.some(run => run.inputRevision === state.revision && run.status === "completed" &&
      ((run.skillId === "assessment-orchestration" && run.skillVersion === "application") ||
        run.skillId === "opportunity-discovery"));
}

/** A follow-up discovery pass requires a saved answer, correction or evidence update since the last completed pass. */
export function canContinueGuidedDiscovery(state: BusinessCaseLifecycle) {
  if (!hasCompletedGuidedDiscovery(state)) return false;
  const latestRunAt = state.events
    .filter(event => event.type === "discovery_completed" && event.revision === state.revision)
    .sort((a, b) => b.at.localeCompare(a.at))[0]?.at;
  const latestGuidedRun = state.skillRuns
    .filter(run => run.status === "completed" && run.inputRevision === state.revision &&
      (run.skillId === "assessment-orchestration" || run.skillId === "opportunity-discovery"))
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  const analyzedStakeholderInput = (latestGuidedRun?.inputSnapshot as { stakeholderInput?: unknown[] } | undefined)?.stakeholderInput ?? [];
  const stakeholderInputChanged = JSON.stringify(state.contributions) !== JSON.stringify(analyzedStakeholderInput);
  return Boolean(latestRunAt && (
    state.questions.some(question => question.answeredAt && question.answeredAt > latestRunAt) ||
    stakeholderInputChanged
  ));
}

export function saveDiscoveryAnswer(
  state: BusinessCaseLifecycle,
  input: { questionId: string; answer: string; evidence?: string; sourceDetails?: string },
  actorId: string,
  at: string,
) {
  const question = state.questions.find(item => item.id === input.questionId);
  if (!question) throw new Error("The discovery question is no longer present.");
  const previous = { answer: question.answered, evidence: question.evidence || "", sourceDetails: question.sourceDetails || "" };
  const current = { answer: input.answer, evidence: input.evidence || "", sourceDetails: input.sourceDetails || "" };
  if (JSON.stringify(previous) === JSON.stringify(current)) return { state, changed: false };

  const next = structuredClone(state);
  const updated = next.questions.find(item => item.id === input.questionId)!;
  updated.answered = current.answer;
  updated.evidence = current.evidence;
  updated.sourceDetails = current.sourceDetails;
  updated.answeredBy = actorId;
  updated.answeredAt = at;
  next.version++;
  next.events.unshift({
    id: `${state.caseId}:answer:${next.version}`, type: "discovery_answered", actorId, at, revision: next.revision,
    summary: "A discovery answer, correction or supporting evidence was saved to the current case revision.",
    snapshot: { questionId: updated.id, question: updated.question, previous, current },
  });
  return { state: next, changed: true };
}

export function canPrepareInvestment(state: BusinessCaseLifecycle) {
  const issues: string[] = [];
  if (!["assessment-approved", "executive-review", "investment-ready"].includes(state.stage))
    issues.push("Sponsor approval for assessment is required.");
  if (state.decisions.find(d => d.gate === "sponsor" && d.revision === state.revision && d.decision === "approve-for-assessment") == null)
    issues.push("The current case revision needs sponsor approval for assessment.");
  if (!hasCompletedGuidedDiscovery(state))
    issues.push("Run guided opportunity discovery for the current case revision.");
  if (state.questions.some(q => q.required && !q.answered.trim())) issues.push("Answer all required discovery questions.");
  if (state.intake.problem.trim().length < 10 || state.intake.intendedOutcome.trim().length < 5 ||
      state.intake.sponsor.trim().length < 2 || state.intake.businessOwner.trim().length < 2 ||
      state.intake.scope.trim().length < 5 || state.intake.alternatives.trim().length < 4 ||
      state.intake.risksAndMitigations.trim().length < 10)
    issues.push("Complete the problem, outcome, sponsor, owner, scope, alternatives and risk details before funding review.");
  if (state.intake.investment == null || state.intake.investment <= 0)
    issues.push("Enter the requested investment amount before funding review.");
  if (state.intake.criteria.length < 2) issues.push("Evaluate at least two investment criteria.");
  if (state.intake.criteria.some(c => c.score === null || !c.evidence.trim())) issues.push("Evaluate each investment criterion and attach its rationale.");
  if (state.intake.criteria.some(c => c.minimumScore != null && c.score != null && c.score < c.minimumScore))
    issues.push("A criterion is below its configured minimum score; resolve the gap or record a different authorized investment decision.");
  if (!state.intake.measures.length) issues.push("Add at least one owned outcome and KPI.");
  if (state.intake.measures.some(measure => measure.objective.trim().length < 4 || measure.keyResult.trim().length < 4 ||
      measure.kpi.trim().length < 2 || measure.owner.trim().length < 1 || measure.unit.trim().length < 1 ||
      measure.period.trim().length < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(measure.targetDate) || measure.formula.trim().length < 4))
    issues.push("Complete each outcome measure's objective, key result, KPI, owner, unit, reporting period, target date and calculation rule.");
  if (state.intake.measures.some(measure => !measure.baselinePeriod?.trim() || !measure.baselineReference?.trim()))
    issues.push("Add the baseline period and supporting reference for each outcome.");
  if (!state.projectId && !state.intake.existingProjectId && !state.intake.projectTemplateId)
    issues.push("Choose a project plan template before preparing funding approval for a new project.");
  return issues;
}

// The existing business-case list and the decision packet share one lifecycle.
export function lifecycleCaseSummary(state: Pick<BusinessCaseLifecycle, "stage">) {
  const stage = {
    draft: ["draft", "Approve for assessment"],
    "assessment-approved": ["review", "Discovery"],
    "executive-review": ["review", "Executive review"],
    "investment-ready": ["review", "CFO / Finance funding review"],
    approved: ["approved", "Execution"],
    converted: ["approved", "Execution"],
    returned: ["review", "Clarification requested"],
    deferred: ["deferred", "Deferred"],
    rejected: ["rejected", "Declined"],
  }[state.stage];
  return { status: stage[0], governanceStage: stage[1] };
}

export function snapshotInvestmentDecision(input: {
  state: BusinessCaseLifecycle; actorId: string; actorRole: string; notes: string; now?: string;
}): BusinessCaseLifecycle {
  const state = structuredClone(input.state);
  if (state.stage !== "investment-ready") throw new Error("This case is not ready for the investment decision.");
  if (state.ownerActorId === input.actorId && input.actorRole !== "admin")
    throw new Error("Only a company Admin may approve a funding decision on a case they own.");
  if (input.notes.trim().length < 5) throw new Error("Record the decision rationale.");
  const now = input.now || new Date().toISOString();
  const id = `${state.caseId}:investment:${state.revision}:${state.decisions.length + 1}`;
  const snapshot = structuredClone(state.intake);
  state.decisions.unshift({ id, gate: "investment", decision: "approve", actorId: input.actorId, actorRole: input.actorRole, notes: input.notes.trim(), at: now, revision: state.revision, snapshot });
  state.stage = "approved";
  state.version++;
  state.events.unshift({ id, type: "investment_approved", actorId: input.actorId, at: now, revision: state.revision, summary: "Investment approved; project conversion is ready.", snapshot });
  return state;
}

