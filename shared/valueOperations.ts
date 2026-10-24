import { z } from "zod";
import { businessCaseFinancialsSchema, businessCaseMeasureSchema, type BusinessCaseIntake, type BusinessCaseLifecycle } from "./businessCaseLifecycle";
import { valueReviewHref } from "./valueReviewInbox";

export const valueRuleSchema = z.object({
  materialChangePct: z.number().finite().min(1).max(100),
  minimumProgressPct: z.number().finite().min(0).max(100),
  notifyOnDeliveryRisk: z.boolean(),
}).strict();
export const skillFixtureSchema = z.object({
  name: z.string().trim().min(2).max(160), baseline: z.number().finite(), target: z.number().finite(),
  previous: z.number().finite(), current: z.number().finite(), material: z.boolean(), atRisk: z.boolean(),
}).strict();
export type ValueRules = z.infer<typeof valueRuleSchema>;
export const valueSkillProfileSchema = z.object({
  owner: z.string().trim().min(2).max(160),
  agent: z.string().trim().min(2).max(160),
  value: z.string().trim().min(10).max(2000),
  inputs: z.array(z.string().trim().min(2).max(400)).min(1).max(20),
  outputs: z.array(z.string().trim().min(2).max(400)).min(1).max(20),
  controls: z.array(z.string().trim().min(2).max(500)).min(1).max(20),
  tools: z.array(z.string().trim().min(2).max(500)).min(1).max(20).optional(),
  references: z.array(z.string().trim().min(2).max(1000)).max(30).optional(),
  opportunityTypes: z.array(z.enum(["innovation", "revenue-generating", "cost-reduction", "efficiency"])).max(4).optional(),
  regulatoryTags: z.array(z.string().trim().min(2).max(120)).max(30).optional(),
  reviewerResponsibilities: z.array(z.string().trim().min(2).max(500)).min(1).max(20).optional(),
  strengths: z.array(z.string().trim().min(2).max(400)).max(12),
  limitations: z.array(z.string().trim().min(2).max(400)).max(12),
}).strict();
export type ValueSkillProfile = z.infer<typeof valueSkillProfileSchema>;
export type ValueSkill = {
  id: string; skillId: string; version: number; name: string; description: string; instructions: string;
  segmentIds: string[]; projectTypes: string[]; triggers: string[]; dependencies: string[];
  rules: ValueRules; fixtures: z.infer<typeof skillFixtureSchema>[];
  author: string; createdAt: string; changeReason: string;
  profile?: ValueSkillProfile;
};
export type ValueObservation = {
  id: string; caseId: string; measureId: string; value: number; previous: number; observedAt: string;
  savedAt: string; actor: string; source: "owner" | "source"; evidence: string; note: string;
};
export function latestValueObservations(observations: ValueObservation[], caseId: string | null) {
  const latest = new Map<string, ValueObservation>();
  for (const observation of observations) {
    if (observation.caseId !== caseId) continue;
    const previous = latest.get(observation.measureId);
    if (!previous || Date.parse(observation.observedAt) > Date.parse(previous.observedAt) ||
      (observation.observedAt === previous.observedAt && Date.parse(observation.savedAt) > Date.parse(previous.savedAt)))
      latest.set(observation.measureId, observation);
  }
  return latest;
}
export type ValueEvent = {
  id: string; caseId: string; projectId: string | null; at: string; type: string; actor: string;
  summary: string; material: boolean; snapshot: unknown; skillVersionIds: string[];
  aiStatus: "not-required" | "queued" | "running" | "completed" | "failed";
};
export type ValueReview = {
  id: string; caseId: string; kind: "sponsor" | "executive" | "investment" | "amendment" | "correction" | "recommendation";
  status: "pending" | "approved" | "rejected" | "returned" | "deferred" | "superseded" | "resolved";
  caseVersion: number; revision: number; sender: string; recipient: string | null; recipientRole: string;
  at: string; dueAt: string | null; title: string; notes: string; snapshot: BusinessCaseIntake;
  sourceEventId: string | null; payload?: unknown;
  assignments?: { id: string; sender: string; recipient: string; at: string; dueAt: string; note: string }[];
  decisions: { id: string; actor: string; role: string; decision: string; reason: string; at: string }[];
};
export type ValueNotice = {
  id: string; caseId: string; reviewId: string | null; eventId: string | null; sender: string; recipient: string;
  at: string; title: string; message: string; status: "waiting" | "completed" | "information";
  readBy: string[]; href: string;
};
export type ValueOperationsState = {
  schemaVersion: 1; configId: string; version: number; skills: ValueSkill[]; activeSkills: Record<string, string>;
  tests: { id: string; versionId: string; actor: string; at: string; passed: boolean; results: { name: string; passed: boolean; material: boolean; atRisk: boolean }[] }[];
  attachments: Record<string, string[]>; baselines: { caseId: string; at: string; actor: string; decisionId: string; intake: BusinessCaseIntake }[];
  observations: ValueObservation[]; events: ValueEvent[]; reviews: ValueReview[]; notifications: ValueNotice[];
  analyses: { id: string; eventId: string; at: string; text: string; error: string | null }[];
  closedCases: Record<string, { at: string; actor: string; notes: string }>;
  sourceFingerprints: Record<string, string>; caseVersions: Record<string, number>; commands: { id: string; actor: string; fingerprint: string }[];
  skillHistory: { id: string; type: string; versionId: string; actor: string; at: string; notes: string }[];
};
const id = z.string().trim().min(1).max(160);
const reason = z.string().trim().min(5).max(3000);
export const valueOperationsCommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("actual"), caseId: id, measureId: id, value: z.number().finite(),
    observedAt: z.string().datetime(), evidence: z.string().max(2000), note: reason }).strict(),
  z.object({ type: z.literal("correction"), caseId: id, measureId: id, value: z.number().finite(), observedAt: z.string().datetime(),
    evidence: z.string().url().max(2000), note: reason }).strict(),
  z.object({ type: z.literal("amendment"), caseId: id, investment: z.number().finite().min(0).max(1e12),
    financials: businessCaseFinancialsSchema.nullable(), measures: z.array(businessCaseMeasureSchema).min(1).max(20), note: reason }).strict(),
  z.object({ type: z.literal("assign"), caseId: id, gate: z.enum(["sponsor", "executive", "investment"]), reviewerId: id, dueAt: z.string().datetime(), note: reason }).strict(),
  z.object({ type: z.literal("decide"), reviewId: id, decision: z.enum(["approve", "reject", "return", "defer"]), note: reason }).strict(),
  z.object({ type: z.literal("resume"), reviewId: id, note: reason }).strict(),
  z.object({ type: z.literal("close"), caseId: id, note: reason }).strict(),
  z.object({ type: z.literal("reopen"), caseId: id, note: reason }).strict(),
  z.object({ type: z.literal("read"), notificationId: id }).strict(),
  z.object({ type: z.literal("attach"), caseId: id, versionIds: z.array(id).min(1).max(8), note: reason }).strict(),
  z.object({ type: z.literal("draft-skill"), skillId: z.string().regex(/^[a-z][a-z0-9-]{2,79}$/), name: z.string().trim().min(3).max(160),
    description: z.string().trim().min(10).max(2000), instructions: z.string().trim().min(20).max(12000),
    segmentIds: z.array(id).max(30), projectTypes: z.array(id).max(20), triggers: z.array(z.enum(["measurement", "delivery", "investment"])).min(1).max(3),
    dependencies: z.array(id).max(8), rules: valueRuleSchema, fixtures: z.array(skillFixtureSchema).min(2).max(20),
    profile: valueSkillProfileSchema.optional(), note: reason }).strict(),
  z.object({ type: z.literal("test-skill"), versionId: id }).strict(),
  z.object({ type: z.literal("review-skill"), versionId: id, note: reason }).strict(),
  z.object({ type: z.literal("activate-skill"), versionId: id, note: reason }).strict(),
  z.object({ type: z.literal("retire-skill"), versionId: id, note: reason }).strict(),
]);
export type ValueOperationsCommand = z.infer<typeof valueOperationsCommandSchema>;
export const valueOperationsEnvelopeSchema = z.object({
  id: z.string().uuid(), expectedVersion: z.number().int().positive(), command: valueOperationsCommandSchema,
}).strict();
export type ValueOperationsReply = {
  state: ValueOperationsState; cases: BusinessCaseLifecycle[];
  projects: { id: string; name: string; status: string; divisionId: string | null }[];
  reviewers: { id: string; name: string; role: string }[];
  demoPersonaModeEnabled: boolean;
  demoPersonas: { id: string; actorId: string; name: string; title: string; role: "admin" | "cfo" | "editor" }[];
  activeDemoPersonaId: string | null;
  actorId: string | null; role: string; canEdit: boolean; canAdmin: boolean;
  sourceManaged: Record<string, string[]>;
};
export function evaluateValueRule(rules: ValueRules, input: { baseline: number; target: number; previous: number; current: number }) {
  const span = input.target - input.baseline;
  const progress = span === 0 ? (input.current === input.target ? 100 : 0) : (input.current - input.baseline) / span * 100;
  const previousProgress = span === 0 ? (input.previous === input.target ? 100 : 0) : (input.previous - input.baseline) / span * 100;
  const changePct = Math.abs(input.current - input.previous) / (Math.abs(span) || Math.abs(input.baseline) || 1) * 100;
  return { progress, previousProgress, changePct, material: changePct >= rules.materialChangePct ||
    (previousProgress >= rules.minimumProgressPct) !== (progress >= rules.minimumProgressPct),
    atRisk: progress < rules.minimumProgressPct };
}
export function createAllianzOpportunityPlanningSkill(): ValueSkill {
  return {
    id: "opportunity-planning:2", skillId: "opportunity-planning", version: 2,
    name: "Project Opportunity planning",
    description: "Guide an opportunity through staged discovery and produce a source-grounded planning draft before Business Case review.",
    instructions: [
      "Clarify the business problem and users, refine opportunity scope, identify information gaps and dependencies, then define investment-review questions.",
      "Create a concise opportunity planning draft from saved fields, stakeholder input, answers and uploaded sources. Cite claims with exact source references. Use 'Saved opportunity intake' only for claims directly present in saved fields.",
      "When a fact, decision, requirement, measure or source is missing or conflicting, leave it unresolved and ask a targeted question. Do not fill gaps with assumptions, invent requirements, or treat AI output as validated.",
      "Keep opportunity planning as a versioned proposal. Never overwrite intake, approve the case, create a project, or authorize funding; a person reviews and applies changes.",
      "Carry the saved business segment, opportunity type, value measures, OKR/KPI links, and source references forward. Do not create new measures unless the owner supplies them.",
      "Do not start BMAD or generate the project's formal BRD/TRD. BMAD is a separate project process, allowed only after Business Case acceptance creates the project and a person explicitly clicks its BMAD button. Saving opportunity or Business Case information never starts BMAD.",
    ].join(" "),
    segmentIds: [], projectTypes: [], triggers: ["investment"],
    dependencies: ["opportunity-discovery"],
    rules: { materialChangePct: 10, minimumProgressPct: 70, notifyOnDeliveryRisk: true },
    fixtures: [
      { name: "No measured progress", baseline: 0, target: 100, previous: 0, current: 0, material: false, atRisk: true },
      { name: "Progress reaches healthy range", baseline: 0, target: 100, previous: 70, current: 75, material: false, atRisk: false },
    ],
    author: "Application governance", createdAt: "2026-10-24T00:00:00.000Z",
    changeReason: "Owner correction: opportunity planning is separate from BMAD; BMAD starts only in an accepted project after an explicit button click.",
    profile: {
      owner: "Allianz Value Office",
      agent: "Project Opportunity planning agent",
      value: "Turns a crowdsourced opportunity and its evidence into a reviewable planning draft, clear questions and traceable Business Case inputs.",
      inputs: [
        "Saved opportunity title, description, segment, type and regulatory context",
        "Saved value measures, stakeholder input and answered discovery questions",
        "Uploaded source documents and their extracted text with available page, slide, sheet or paragraph references",
      ],
      outputs: [
        "Versioned opportunity planning draft with scope, information needs, risks and open questions",
        "Source-grounded findings and targeted follow-up questions",
        "Proposed field changes for a person to review and apply",
      ],
      controls: [
        "Runs after saved material changes, not on every keystroke",
        "Keeps source-fed facts and human-entered values unchanged until an authorized person applies a proposal",
        "Preserves each analysis against its input revision and pinned skill version",
        "Does not approve, reject, authorize funding or create a project",
      ],
      tools: ["Managed model gateway", "Version-pinned VRO skill guidance", "Source document extraction and reference display"],
      references: [],
      opportunityTypes: ["innovation", "revenue-generating", "cost-reduction", "efficiency"],
      regulatoryTags: [],
      reviewerResponsibilities: [
        "The opportunity owner answers questions and confirms or corrects the planning draft.",
        "The assigned business sponsor reviews the Business Case; this does not authorize funding.",
        "A company Admin or CFO decides the separate funding gate.",
      ],
      strengths: ["Phased discovery with saved-stage history", "Requirements and measures remain linked to the source opportunity"],
      limitations: ["Does not start project BMAD, BRD or TRD work", "Model proposals require human review and are not validated business facts"],
    },
  };
}

/** Upgrade only the application default; keep historical runs, pins and owner-authored releases intact. */
export function reconcileAllianzOpportunityPlanningSkill(state: ValueOperationsState): boolean {
  const next = createAllianzOpportunityPlanningSkill();
  const existing = state.skills.filter(skill => skill.skillId === next.skillId);
  if (!existing.length) {
    state.skills.push(next);
    state.activeSkills[next.skillId] = next.id;
    return true;
  }
  const active = existing.find(skill => skill.id === state.activeSkills[next.skillId]);
  if (active?.id !== "opportunity-planning:1" || active.author !== "Application governance" ||
      existing.some(skill => skill.version >= next.version)) return false;
  state.skills.push(next);
  state.activeSkills[next.skillId] = next.id;
  return true;
}

export function createValueOperations(configId: string, includeAllianzOpportunityPlanning = false): ValueOperationsState {
  const rules = { materialChangePct: 10, minimumProgressPct: 70, notifyOnDeliveryRisk: true };
  const skill: ValueSkill = {
    id: "benefit-assurance:1", skillId: "benefit-assurance", version: 1, name: "Value realization assurance",
    description: "Trace operating measurements to approved value commitments and route material leakage to a human owner.",
    instructions: "Compare saved actuals against the approved baseline and targets. Explain material changes and recommend an accountable action. Never invent achieved benefits or approve investments. Preserve source values and require human review for baseline amendments.",
    segmentIds: [], projectTypes: [], triggers: ["measurement", "delivery", "investment"], dependencies: [], rules,
    fixtures: [
      { name: "Material loss of outcome", baseline: 0, target: 100, previous: 80, current: 50, material: true, atRisk: true },
      { name: "Small healthy movement", baseline: 0, target: 100, previous: 80, current: 82, material: false, atRisk: false },
      { name: "Lower is better recovery", baseline: 100, target: 0, previous: 50, current: 20, material: true, atRisk: false },
    ], author: "Application governance", createdAt: "2026-10-20T00:00:00.000Z", changeReason: "Shipped assurance controls; human approval authority is enforced separately.",
  };
  const discovery: ValueSkill = { ...structuredClone(skill), id: "opportunity-discovery:1", skillId: "opportunity-discovery",
    name: "Opportunity discovery", description: "Collect the decision inputs, alternatives, investment criteria and owned measurement plan.",
    triggers: ["investment"], instructions: "Ask focused questions about scope, do-nothing and alternatives, evidence, risks, investment criteria and measurement. Reuse answers already recorded. Do not fabricate a business case or approve its investment." };
  const policy: ValueSkill = { ...structuredClone(skill), id: "policy-review:1", skillId: "policy-review", name: "Policy and control alignment",
    description: "Connect policy requirements and business controls to investment evidence.",
    triggers: ["investment"],
    instructions: "Identify the policy and control requirements supplied with this case, explain gaps, and recommend human review of missing evidence. Instructions are advisory and cannot bypass application authorization or provide investment approval." };
  const opportunityPlanning = includeAllianzOpportunityPlanning ? createAllianzOpportunityPlanningSkill() : null;
  const skills = [skill, discovery, policy, ...(opportunityPlanning ? [opportunityPlanning] : [])];
  return { schemaVersion: 1, configId, version: 1, skills,
    activeSkills: Object.fromEntries(skills.map(item => [item.skillId, item.id])),
    tests: [], attachments: {}, baselines: [], observations: [], events: [], reviews: [], notifications: [], analyses: [],
    closedCases: {}, sourceFingerprints: {}, caseVersions: {}, commands: [], skillHistory: [] };
}
export function selectedValueSkills(state: ValueOperationsState, record: BusinessCaseLifecycle) {
  const ids = state.attachments[record.caseId] || record.intake.skillBundle.map(pin => `${pin.skillId}:${Number(pin.version)}`);
  return ids.map(id => {
    const skill = state.skills.find(s => s.id === id);
    if (!skill) throw new Error(`The case's pinned skill ${id} is unavailable. Explicitly amend its bundle before continuing.`);
    return skill;
  });
}
export function addValueNotice(state: ValueOperationsState, notice: ValueNotice) {
  if (!state.notifications.some(n => n.id === notice.id)) state.notifications.unshift({
    ...notice, href: valueReviewHref(notice.caseId, notice.reviewId),
  });
}
export function recordValueObservation(state: ValueOperationsState, record: BusinessCaseLifecycle, observation: ValueObservation) {
  if (state.observations.some(o => o.id === observation.id)) return;
  const measure = record.intake.measures.find(m => m.id === observation.measureId);
  if (!measure) throw new Error("The measure is not in this case.");
  const latest = state.observations.find(o => o.caseId === record.caseId && o.measureId === observation.measureId);
  if (latest && Date.parse(observation.observedAt) < Date.parse(latest.observedAt)) throw new Error("The observation predates the latest accepted measurement.");
  const skills = selectedValueSkills(state, record).filter(s => s.triggers.includes("measurement"));
  const results = skills.map(s => ({ skill: s, result: evaluateValueRule(s.rules, { baseline: measure.baseline, target: measure.target,
    previous: observation.previous, current: observation.value }) }));
  const material = results.some(r => r.result.material), atRisk = results.some(r => r.result.atRisk);
  state.observations.unshift(structuredClone(observation));
  const event: ValueEvent = { id: observation.id, caseId: record.caseId, projectId: record.projectId, at: observation.savedAt,
    type: "measurement", actor: observation.actor, summary: `${measure.kpi}: ${observation.previous} → ${observation.value} ${measure.unit}`,
    material, snapshot: { measure: structuredClone(measure), observation: structuredClone(observation), evaluations: results.map(r => ({
      skillVersionId: r.skill.id, ...r.result })), financials: record.intake.financials ? structuredClone(record.intake.financials) : null },
    skillVersionIds: skills.map(s => s.id), aiStatus: material ? "queued" : "not-required" };
  state.events.unshift(event);
  for (const review of state.reviews.filter(r => r.caseId === record.caseId && r.kind === "recommendation" &&
    (r.payload as { measureId?: string })?.measureId === observation.measureId && ["pending", "deferred", "returned", "approved"].includes(r.status))) {
    if (!material && atRisk) continue;
    review.status = !atRisk && review.status === "approved" ? "resolved" : "superseded";
    state.notifications.filter(n => n.reviewId === review.id).forEach(n => { n.status = "completed"; });
  }
  if (material && atRisk && !state.closedCases[record.caseId]) {
    const review: ValueReview = { id: observation.id + ":review", caseId: record.caseId, kind: "recommendation", status: "pending",
      caseVersion: record.version, revision: record.revision, sender: "Value assurance agent", recipient: record.ownerActorId,
      recipientRole: "owner", at: observation.savedAt, dueAt: null, title: `Recover ${measure.kpi}`, notes:
        `${measure.kpi} changed from ${observation.previous} to ${observation.value} ${measure.unit}, against baseline ${measure.baseline} and target ${measure.target}. Record a recovery plan, then submit a follow-up measurement.`,
      snapshot: structuredClone(record.intake), sourceEventId: event.id,
      payload: { measureId: measure.id, observation: structuredClone(observation), evaluations: structuredClone(results.map(r => ({ skillVersionId: r.skill.id, ...r.result }))) }, decisions: [] };
    state.reviews.unshift(review);
    addValueNotice(state, { id: review.id, caseId: record.caseId, reviewId: review.id, eventId: event.id, sender: review.sender,
      recipient: record.ownerActorId, at: observation.savedAt, title: review.title, message: review.notes,
      status: "waiting", readBy: [], href: `/value-operations?tab=inbox&case=${record.caseId}` });
  } else if (material) addValueNotice(state, { id: event.id, caseId: record.caseId, reviewId: null, eventId: event.id,
    sender: "Value assurance agent", recipient: record.ownerActorId, at: event.at, title: `Measurement changed: ${measure.kpi}`,
    message: event.summary, status: "information", readBy: [], href: `/value-operations?case=${record.caseId}` });
}
