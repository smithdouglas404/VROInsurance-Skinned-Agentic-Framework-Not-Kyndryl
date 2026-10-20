import { z } from "zod";
import { VALUE_PROJECT_PLAN_TEMPLATE_IDS } from "./valueProjectPlanTemplates";

export const investmentCriterionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(180),
  weight: z.number().finite().min(0).max(100),
  score: z.number().finite().min(0).max(100).nullable(),
  evidence: z.string().trim().max(2000),
}).strict();

export const businessCaseMeasureSchema = z.object({
  id: z.string().trim().min(1).max(80),
  objective: z.string().trim().min(4).max(300),
  keyResult: z.string().trim().min(4).max(300),
  kpi: z.string().trim().min(2).max(160),
  category: z.enum(["financial", "capacity", "customer", "regulatory", "resilience", "strategic", "delivery"]),
  improvementDirection: z.enum(["higher", "lower"]),
  baseline: z.number().finite(),
  current: z.number().finite(),
  target: z.number().finite(),
  unit: z.string().trim().min(1).max(60),
  period: z.string().trim().min(1).max(80),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  owner: z.string().trim().min(1).max(160),
  cadence: z.enum(["weekly", "monthly", "quarterly", "annual"]),
  formula: z.string().trim().min(4).max(500),
}).strict();

export const businessCaseFinancialsSchema = z.object({
  volume: z.number().finite().min(0).max(1e9),
  unitCost: z.number().finite().min(0).max(1e6),
  expectedBenefitPct: z.number().finite().min(0).max(100),
  operatingCost: z.number().finite().min(0).max(1e12),
  cashConversionPct: z.number().finite().min(0).max(100),
  implementationCost: z.number().finite().min(0).max(1e12),
  currency: z.string().trim().min(3).max(3),
  period: z.string().trim().min(1).max(40),
}).strict();
export type BusinessCaseFinancials = z.infer<typeof businessCaseFinancialsSchema>;

export const businessCaseIntakeSchema = z.object({
  entryPoint: z.enum(["opportunity", "business-case"]).optional(),
  name: z.string().trim().min(3).max(180),
  problem: z.string().trim().min(10).max(4000),
  intendedOutcome: z.string().trim().min(5).max(2000),
  sponsor: z.string().trim().min(2).max(160),
  businessOwner: z.string().trim().min(2).max(160),
  divisionId: z.string().trim().min(1).max(120),
  portfolioId: z.string().trim().max(120).nullable(),
  valueStreamId: z.string().trim().max(120).nullable(),
  scope: z.string().trim().min(5).max(3000),
  alternatives: z.string().trim().min(4).max(3000),
  dependencies: z.string().trim().max(3000),
  risksAndMitigations: z.string().trim().min(10).max(3000),
  accountingType: z.enum(["capex", "opex", "mixed", "undecided"]),
  investment: z.number().finite().min(0).max(1e12),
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
});
export type BusinessCaseIntake = z.infer<typeof businessCaseIntakeSchema>;

/** An unassigned project may be mapped on approval; an assigned project may not be silently moved. */
export function canMapProjectToBusinessSegment(projectDivisionId: string | null, selectedDivisionId: string) {
  return !projectDivisionId || projectDivisionId === selectedDivisionId;
}

/** Presentation classification, never an approval or authorization shortcut. */
export function isOpportunityRecord(record: Pick<BusinessCaseLifecycle, "intake" | "stage" | "decisions">): boolean {
  if (record.intake.entryPoint === "business-case") return false;
  if (["assessment-approved", "investment-ready", "approved", "converted"].includes(record.stage)) return false;
  return !record.decisions.some(decision => decision.gate === "sponsor" && decision.decision === "approve-for-assessment");
}

export type BusinessCaseLifecycle = {
  schemaVersion: 1;
  caseId: string;
  configId: string;
  ownerActorId: string;
  version: number;
  revision: number;
  classification: { strategic: true; valueTracked: true; actorId: string; at: string };
  stage: "draft" | "assessment-approved" | "investment-ready" | "approved" | "returned" | "deferred" | "rejected" | "converted";
  intake: BusinessCaseIntake;
  questions: { id: string; question: string; required: boolean; suggestedBy: string; answered: string; answeredBy: string; answeredAt: string }[];
  decisions: { id: string; reviewId?: string; gate: "sponsor" | "investment"; decision: string; actorId: string; actorRole: string; notes: string; at: string; revision: number; snapshot: BusinessCaseIntake }[];
  skillRuns: { id: string; skillId: string; skillVersion: string; inputRevision: number; status: "completed" | "failed"; at: string; actorId: string; summary: string; findings: string[]; questionIds: string[] }[];
  scenarios: { id: string; name: string; at: string; actorId: string; inputs: BusinessCaseFinancials; result: ReturnType<typeof calculateCaseFinancials> }[];
  projectId: string | null;
  vroBenefitId: string | null;
  events: { id: string; type: string; actorId: string; at: string; revision: number; summary: string; snapshot?: unknown }[];
};

export function calculateCaseFinancials(input: BusinessCaseFinancials) {
  const grossAnnualBenefit = input.volume * input.unitCost * input.expectedBenefitPct / 100;
  const netAnnualCapacity = grossAnnualBenefit - input.operatingCost;
  const annualCashBenefit = netAnnualCapacity * input.cashConversionPct / 100;
  return {
    grossAnnualBenefit,
    netAnnualCapacity,
    annualCashBenefit,
    firstYearNetCash: annualCashBenefit - input.implementationCost,
    paybackMonths: annualCashBenefit > 0 && input.implementationCost > 0
      ? input.implementationCost / (annualCashBenefit / 12) : null,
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
    questions: [], decisions: [], skillRuns: [], scenarios: [], projectId: input.intake.existingProjectId,
    vroBenefitId: null,
    events: [{ id: `${input.caseId}:created`, type: "opportunity_created", actorId: input.actorId, at: now, revision: 1, summary: "Opportunity entered for value assessment." }],
  };
}

export function hasCompletedGuidedDiscovery(state: BusinessCaseLifecycle) {
  // Discovery is an application step, not a requirement to select one named skill.
  // Keep legacy app traces valid only with their matching completion event.
  return state.events.some(event => event.type === "discovery_completed" && event.revision === state.revision) &&
    state.skillRuns.some(run => run.inputRevision === state.revision && run.status === "completed" &&
      ((run.skillId === "assessment-orchestration" && run.skillVersion === "application") ||
        run.skillId === "opportunity-discovery"));
}

export function canPrepareInvestment(state: BusinessCaseLifecycle) {
  const issues: string[] = [];
  if (state.stage !== "assessment-approved" && state.stage !== "investment-ready") issues.push("Sponsor approval for assessment is required.");
  if (state.decisions.find(d => d.gate === "sponsor" && d.revision === state.revision && d.decision === "approve-for-assessment") == null)
    issues.push("The current case revision needs sponsor approval for assessment.");
  if (!hasCompletedGuidedDiscovery(state))
    issues.push("Run guided opportunity discovery for the current case revision.");
  if (state.questions.some(q => q.required && !q.answered.trim())) issues.push("Answer all required discovery questions.");
  if (state.intake.criteria.some(c => c.score === null || !c.evidence.trim())) issues.push("Evaluate each investment criterion and attach its rationale.");
  if (!state.intake.measures.length) issues.push("Add at least one owned outcome and KPI.");
  if (!state.projectId && !state.intake.existingProjectId && !state.intake.projectTemplateId)
    issues.push("Choose a project plan template before preparing funding approval for a new project.");
  return issues;
}

// The existing business-case list and the decision packet share one lifecycle.
export function lifecycleCaseSummary(state: Pick<BusinessCaseLifecycle, "stage">) {
  const stage = {
    draft: ["draft", "Approve for assessment"],
    "assessment-approved": ["review", "Discovery"],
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

