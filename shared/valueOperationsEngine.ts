import { businessCaseIntakeSchema, isOpportunityRecord, type BusinessCaseLifecycle } from "./businessCaseLifecycle";
import { valueSkillStatus } from "./valueSkillLibrary";
import { sponsorApprovalActorId } from "./valueReviewInbox";
import { valueSkillContentHash } from "./valueSkillFingerprint";
import { valueSkillAsEccSourceFile } from "./eccSkillFormat";
import { addValueNotice, evaluateValueRule, recordValueObservation, selectedValueSkills,
  valueOperationsEnvelopeSchema, type ValueOperationsState, type ValueReview, type ValueSkill } from "./valueOperations";

export class ValueOperationError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const fail = (status: number, message: string): never => { throw new ValueOperationError(status, message); };
type Actor = { id: string; role: string };
export function synchronizeValueCase(state: ValueOperationsState, record: BusinessCaseLifecycle, now: string) {
  if ((state.caseVersions[record.caseId] || 0) > record.version) return;
  state.caseVersions[record.caseId] = record.version;
  if (!state.attachments[record.caseId] || !["approved", "converted"].includes(record.stage)) {
    state.attachments[record.caseId] = selectedValueSkills({ ...state, attachments: {} }, record).map(skill => skill.id);
  }
  if (["converted", "approved"].includes(record.stage) && !state.baselines.some(b => b.caseId === record.caseId)) {
    const approval = record.decisions.find(d => d.gate === "investment" && d.decision === "approve");
    if (approval) state.baselines.push({ caseId: record.caseId, at: approval.at, actor: approval.actorId,
      decisionId: approval.id, intake: structuredClone(approval.snapshot) });
  }
  const gate = record.stage === "draft" ? "sponsor"
    : record.stage === "executive-review" ? "executive"
    : record.stage === "investment-ready" ? "investment" : null;
  if (record.projectApproval?.status === "pending-approval" &&
      !state.reviews.some(r => r.caseId === record.caseId && r.kind === "project-approval" && r.status === "pending")) {
    const review: ValueReview = { id: crypto.randomUUID(), caseId: record.caseId, kind: "project-approval", status: "pending",
      caseVersion: record.version, revision: record.revision, sender: record.projectApproval.submittedBy || record.ownerActorId,
      recipient: null, recipientRole: "admin", at: record.projectApproval.submittedAt || now, dueAt: null,
      title: `Product Management approval: ${record.intake.name}`,
      notes: record.projectApproval.submittedNotes ||
        "Review the submitted project plan and approve, return, defer or reject it. Funding approval is a separate decision.",
      snapshot: structuredClone(record.intake), sourceEventId: null,
      payload: structuredClone(record.projectApproval), decisions: [] };
    state.reviews.unshift(review);
    addValueNotice(state, { id: review.id, caseId: record.caseId, reviewId: review.id, eventId: null, sender: review.sender,
      recipient: "Company administrators", at: review.at, title: review.title, message: review.notes,
      status: "waiting", readBy: [], href: `/value-operations?tab=inbox&case=${record.caseId}&review=${review.id}` });
  }
  for (const review of state.reviews.filter(r => r.caseId === record.caseId && ["sponsor", "executive", "investment"].includes(r.kind))) {
    if (["returned", "deferred"].includes(review.status) && (record.revision > review.revision || record.stage === "converted")) review.status = "superseded";
    const decision = record.decisions.find(d => d.id === review.id || d.reviewId === review.id);
    if (decision && !review.decisions.some(d => d.id === decision.id)) {
      review.status = decision.decision.startsWith("approve") ? "approved" : decision.decision === "reject" ? "rejected" : decision.decision === "return" ? "returned" : "deferred";
      review.decisions.push({ id: decision.id, actor: decision.actorId, role: decision.actorRole, decision: decision.decision, reason: decision.notes, at: decision.at });
      state.notifications.filter(n => n.reviewId === review.id).forEach(n => { n.status = "completed"; });
      addValueNotice(state, { id: decision.id + ":decision", caseId: record.caseId, reviewId: review.id, eventId: null,
        sender: decision.actorId, recipient: review.sender, at: decision.at, title: `${review.kind} decision: ${decision.decision}`,
        message: decision.notes, status: "completed", readBy: [], href: `/value-operations?tab=inbox&case=${record.caseId}` });
    } else if (review.status === "pending" && (review.caseVersion !== record.version || review.kind !== gate)) {
      review.status = "superseded";
      state.notifications.filter(n => n.reviewId === review.id).forEach(n => { n.status = "completed"; });
    }
  }
  if (gate && !state.reviews.some(r => r.caseId === record.caseId && r.kind === gate && r.caseVersion === record.version && r.status === "pending")) {
    const review: ValueReview = { id: crypto.randomUUID(), caseId: record.caseId, kind: gate, status: "pending",
      caseVersion: record.version, revision: record.revision, sender: record.ownerActorId,
      recipient: null, recipientRole: gate === "sponsor" ? "editor" : "admin",
      at: now, dueAt: null, title: `${gate === "sponsor" ? "Business sponsor review" : gate === "executive" ? "Executive review" : "CFO / Finance funding review"}: ${record.intake.name}`,
      notes: "Review the frozen case, criteria, measures and evidence before deciding.", snapshot: structuredClone(record.intake),
      sourceEventId: null, decisions: [] };
    state.reviews.unshift(review);
    addValueNotice(state, { id: review.id, caseId: record.caseId, reviewId: review.id, eventId: null, sender: review.sender,
      recipient: review.recipient || (gate === "sponsor" ? "Business sponsors" : gate === "executive" ? "Company administrators" : "Finance reviewers"), at: now, title: review.title, message: review.notes,
      status: "waiting", readBy: [], href: `/value-operations?tab=inbox&case=${record.caseId}` });
  }
}

export function applyValueOperation(raw: ValueOperationsState, input: unknown, actor: Actor,
  context: { record?: BusinessCaseLifecycle; reviewers?: { id: string; role: string }[]; sourceManaged?: string[]; now?: string } = {}) {
  const envelope = valueOperationsEnvelopeSchema.parse(input), c = envelope.command;
  const fingerprint = JSON.stringify(c), prior = raw.commands.find(p => p.id === envelope.id);
  if (prior) {
    if (prior.actor !== actor.id || prior.fingerprint !== fingerprint) fail(409, "This command ID has already been used.");
    return { state: raw, record: undefined, duplicate: true };
  }
  if (!actor.id || (c.type !== "read" && !["admin", "editor"].includes(actor.role))) fail(403, "An authorized company editor is required.");
  if (raw.version !== envelope.expectedVersion) fail(409, "The shared workspace changed. Refresh before saving.");
  const state = structuredClone(raw), now = context.now || new Date().toISOString();
  let record = context.record ? structuredClone(context.record) : undefined;
  if (record && record.configId !== state.configId) fail(403, "The case belongs to another company.");
   const needCase = () => {
     if (!record) return fail(404, "The related value case was not found.");
     if ("caseId" in c && c.caseId !== record.caseId) fail(403, "The command does not belong to this value case.");
     return record;
   };
  const owner = () => { if (needCase().ownerActorId !== actor.id && actor.role !== "admin") fail(403, "Only the opportunity owner or company administrator may change this record."); };
  const live = () => { if (!["approved", "converted"].includes(needCase().stage)) fail(400, "Approve the investment before recording ongoing value."); };
  const event = (type: string, summary: string, snapshot: unknown, material = false) => {
    const r = needCase();
    const frozen = structuredClone(snapshot);
    if (frozen && typeof frozen === "object" && !Array.isArray(frozen))
      (frozen as Record<string, unknown>).approvedCaseFinancials = structuredClone(r.intake.financials);
    state.events.unshift({ id: envelope.id, caseId: r.caseId, projectId: r.projectId, at: now, type, actor: actor.id,
      summary, snapshot: frozen, material, skillVersionIds: selectedValueSkills(state, r).map(s => s.id),
      aiStatus: material ? "queued" : "not-required" });
  };
  const requestReview = (kind: ValueReview["kind"], title: string, payload: unknown) => {
    const r = needCase();
    if (state.reviews.some(x => x.caseId === r.caseId && x.kind === kind && ["pending", "deferred"].includes(x.status)))
      fail(409, "Resolve the existing request of this type before submitting another.");
    for (const previous of state.reviews.filter(x => x.caseId === r.caseId && x.kind === kind && x.status === "returned")) previous.status = "superseded";
    const review: ValueReview = { id: envelope.id, caseId: r.caseId, kind, status: "pending", caseVersion: r.version,
      revision: r.revision, sender: actor.id, recipient: null, recipientRole: "admin", at: now, dueAt: null, title,
      notes: "note" in c ? c.note : "", snapshot: structuredClone(r.intake), sourceEventId: envelope.id, payload: structuredClone(payload), decisions: [] };
    state.reviews.unshift(review);
    addValueNotice(state, { id: review.id, caseId: r.caseId, reviewId: review.id, eventId: review.sourceEventId,
      sender: actor.id, recipient: "Investment reviewers", at: now, title, message: review.notes, status: "waiting", readBy: [],
      href: `/value-operations?tab=inbox&case=${r.caseId}` });
  };
  if (c.type === "actual" || c.type === "correction") {
    live(); owner();
    const r = needCase(), measure = r.intake.measures.find(m => m.id === c.measureId) || fail(400, "Select a measure belonging to this case.");
    if (state.closedCases[r.caseId]) fail(409, "Reopen the value review before adding a measurement.");
    if (Date.parse(c.observedAt) > Date.parse(now) + 60000) fail(400, "The measurement date cannot be in the future.");
    if (c.type === "correction") {
      event("source_correction_requested", c.note, c);
      requestReview("correction", `Review source correction: ${measure.kpi}`, c);
    } else {
      if (context.sourceManaged?.includes(c.measureId)) fail(409, "This measure is source-managed. Submit a correction request instead.");
      const previous = state.observations.find(o => o.caseId === r.caseId && o.measureId === c.measureId)?.value ?? measure.current;
      const latest = state.observations.find(o => o.caseId === r.caseId && o.measureId === c.measureId);
      if (latest && Date.parse(c.observedAt) < Date.parse(latest.observedAt)) fail(400, "The observation predates the latest accepted measurement.");
      recordValueObservation(state, r, { id: envelope.id, caseId: r.caseId, measureId: c.measureId, value: c.value, previous,
        observedAt: c.observedAt, savedAt: now, actor: actor.id, source: "owner", evidence: c.evidence, note: c.note });
    }
  } else if (c.type === "amendment") {
    live(); owner();
    const r = needCase();
    businessCaseIntakeSchema.parse({ ...r.intake, investment: c.investment, financials: c.financials, measures: c.measures });
    if (c.measures.length !== r.intake.measures.length || c.measures.some((m, i) => m.id !== r.intake.measures[i].id))
      fail(400, "Keep the measurement IDs and order; amendments revise targets and assumptions, not source mappings.");
    if (c.measures.some((m, i) => ["objective", "keyResult", "kpi", "category", "unit", "improvementDirection", "current"]
      .some(key => m[key as keyof typeof m] !== r.intake.measures[i][key as keyof typeof m])))
      fail(400, "Keep measurement identities, units and actuals unchanged. Use dated observations to record actuals; amendments revise the baseline and targets.");
    event("amendment_requested", c.note, c);
    requestReview("amendment", `Approve value baseline amendment: ${r.intake.name}`, c);
  } else if (c.type === "assign") {
    owner();
    const r = needCase(), reviewer = context.reviewers?.find(p => p.id === c.reviewerId) || fail(400, "Select a reviewer in this company.");
    if (Date.parse(c.dueAt) <= Date.parse(now)) fail(400, "Set a future review deadline.");
    const sponsorId = sponsorApprovalActorId(r);
    if (c.gate === "sponsor" ? !["admin", "editor"].includes(reviewer.role) :
      reviewer.role !== "admin" && (reviewer.role !== "cfo" || reviewer.id === sponsorId))
      fail(403, "Assign the sponsor gate to a company editor or administrator; funding decisions must go to a company administrator or CFO.");
    const review = state.reviews.find(x => x.caseId === r.caseId && x.kind === c.gate && x.status === "pending" && x.caseVersion === r.version)
      || fail(409, "The requested decision gate is not open.");
    state.notifications.filter(n => n.reviewId === review.id && n.status === "waiting").forEach(n => { n.status = "completed"; });
    review.recipient = reviewer.id; review.dueAt = c.dueAt;
    (review.assignments ??= []).push({ id: envelope.id, sender: actor.id, recipient: reviewer.id, at: now, dueAt: c.dueAt, note: c.note });
    addValueNotice(state, { id: envelope.id, caseId: r.caseId, reviewId: review.id, eventId: null, sender: actor.id,
      recipient: reviewer.id, at: now, title: review.title, message: c.note, status: "waiting", readBy: [],
      href: `/value-operations?tab=inbox&case=${r.caseId}` });
  } else if (c.type === "decide") {
    const review = state.reviews.find(r => r.id === c.reviewId) || fail(404, "Review not found.");
    if (["investment", "executive", "sponsor", "project-approval"].includes(review.kind))
      fail(400, "Use the authorized lifecycle endpoint for this approval gate.");
    if (review.status !== "pending") fail(409, "This review is no longer pending.");
    if (review.recipient && review.recipient !== actor.id) fail(403, "This action is assigned to another reviewer.");
    if (review.recipientRole === "admin" && (actor.role !== "admin" || actor.id === review.sender))
      fail(403, "An independent company administrator must review this request.");
    if (review.recipientRole === "owner") owner();
    const r = needCase();
     if (review.caseId !== r.caseId) fail(403, "The review does not belong to this value case.");
     if (review.kind === "amendment" && c.decision === "approve" && r.version !== review.caseVersion)
       fail(409, "The case changed. Return this request and submit a fresh amendment.");
    review.recipient ??= actor.id;
    review.status = c.decision === "approve" ? "approved" : c.decision === "reject" ? "rejected" : c.decision === "return" ? "returned" : "deferred";
    review.decisions.push({ id: envelope.id, actor: actor.id, role: actor.role, decision: c.decision, reason: c.note, at: now });
    if (c.decision === "approve" && review.kind === "amendment") {
      const amendment = review.payload as Extract<import("./valueOperations").ValueOperationsCommand, { type: "amendment" }>;
      r.intake = businessCaseIntakeSchema.parse({ ...r.intake, investment: amendment.investment, financials: amendment.financials, measures: amendment.measures });
      r.version++; r.revision++;
      state.baselines.push({ caseId: r.caseId, at: now, actor: actor.id, decisionId: envelope.id, intake: structuredClone(r.intake) });
      r.events.unshift({ id: envelope.id, type: "baseline_amendment_approved", actorId: actor.id, at: now, revision: r.revision, summary: c.note, snapshot: structuredClone(r.intake) });
    }
    state.notifications.filter(n => n.reviewId === review.id).forEach(n => { n.status = "completed"; });
    event("review_decision", `${review.title}: ${review.status}. ${c.note}`, { review: structuredClone(review) }, c.decision === "approve");
    addValueNotice(state, { id: envelope.id + ":notice", caseId: r.caseId, reviewId: review.id, eventId: envelope.id,
      sender: actor.id, recipient: review.sender, at: now, title: `${review.title}: ${review.status}`,
      message: review.kind === "correction" && c.decision === "approve" ? `${c.note} Source-system follow-up approved; source actuals have not been overwritten.` : c.note,
      status: "completed", readBy: [], href: `/value-operations?tab=inbox&case=${r.caseId}` });
  } else if (c.type === "resume") {
    owner();
    const r = needCase(), review = state.reviews.find(x => x.id === c.reviewId && x.caseId === r.caseId) || fail(404, "Review not found.");
    if (review.kind === "project-approval")
      fail(400, "Resubmit a returned or deferred project from Product Management so a fresh Admin review is recorded.");
    if (!["returned", "deferred"].includes(review.status)) fail(409, "Only a returned or deferred review can be resumed.");
    if (["sponsor", "executive", "investment"].includes(review.kind)) {
      review.status = "superseded";
      r.stage = review.kind === "sponsor" ? "draft" : review.kind === "executive" ? "executive-review" : "investment-ready"; r.version++;
      r.events.unshift({ id: envelope.id, type: "review_resumed", actorId: actor.id, at: now, revision: r.revision, summary: c.note });
      synchronizeValueCase(state, r, now);
    } else {
      if (review.caseVersion !== r.version) fail(409, "The case changed. Submit a fresh request.");
      review.status = "pending"; review.decisions.push({ id: envelope.id, actor: actor.id, role: actor.role, decision: "resume", reason: c.note, at: now });
      state.notifications.filter(n => n.reviewId === review.id).forEach(n => { n.status = "waiting"; });
    }
  } else if (c.type === "close" || c.type === "reopen") {
    live(); owner();
    const r = needCase();
    if (c.type === "close") {
      if (state.reviews.some(x => x.caseId === r.caseId && ["pending", "deferred", "returned"].includes(x.status)))
        fail(409, "Resolve outstanding value reviews before closing measurement.");
      state.closedCases[r.caseId] = { at: now, actor: actor.id, notes: c.note };
    } else delete state.closedCases[r.caseId];
    event("value_review_" + c.type, c.note, { status: c.type });
  } else if (c.type === "read") {
    const notice = state.notifications.find(n => n.id === c.notificationId) || fail(404, "Notification not found.");
    if (!notice.readBy.includes(actor.id)) notice.readBy.push(actor.id);
  } else if (c.type === "attach") {
    owner();
    const r = needCase();
    if (new Set(c.versionIds).size !== c.versionIds.length) fail(400, "Attach each skill version only once.");
    const skills = c.versionIds.map(v => state.skills.find(s => s.id === v) || fail(400, "Skill version not found."));
    if (new Set(skills.map(skill => skill.skillId)).size !== skills.length) fail(400, "Attach one version per skill.");
    if (!skills.some(s => s.triggers.includes("measurement"))) fail(400, "Include at least one measurement skill in the value-assurance bundle.");
    if (new Set(skills.map(s => s.skillId)).size !== skills.length) fail(400, "Use only one version of each skill.");
    for (const skill of skills) {
      if (state.activeSkills[skill.skillId] !== skill.id && !selectedValueSkills(state, r).some(existing => existing.id === skill.id))
        fail(400, "Only an active skill version can be adopted into a case.");
      if (skill.skillKind === "opportunity-product" && !isOpportunityRecord(r))
        fail(400, "Opportunity / Product skills can only be attached during the opportunity phase.");
      if (skill.skillKind === "business-case" && isOpportunityRecord(r))
        fail(400, "Business Case skills can only be attached after sponsor assessment.");
      if (skill.segmentIds.length && !skill.segmentIds.includes(r.intake.divisionId)) fail(400, "This skill is not applicable to the case segment.");
      if (skill.projectTypes.length && !skill.projectTypes.includes(r.intake.accountingType)) fail(400, "This skill is not applicable to the case project type.");
      if (skill.dependencies.some(d => !skills.some(s => s.skillId === d))) fail(400, "Attach all required skill dependencies.");
    }
    state.attachments[r.caseId] = c.versionIds;
    if (!["approved", "converted"].includes(r.stage)) {
      r.intake.skillBundle = skills.map(s => ({ skillId: s.skillId, version: String(s.version), trigger: s.triggers.join(", "), dependsOn: s.dependencies, responsibility: s.name }));
      r.revision++; r.version++; r.stage = "draft";
    }
    event("skills_attached", c.note, skills);
  } else if (c.type === "draft-skill") {
    if (c.dependencies.includes(c.skillId) || new Set(c.dependencies).size !== c.dependencies.length) fail(400, "Skill dependencies must be unique and cannot reference itself.");
    if (c.dependencies.some(d => !state.activeSkills[d])) fail(400, "Activate dependencies before referencing them.");
    const version = Math.max(0, ...state.skills.filter(s => s.skillId === c.skillId).map(s => s.version)) + 1;
    const skillBase: ValueSkill = { id: `${c.skillId}:${version}`, skillId: c.skillId, version, skillKind: c.skillKind, name: c.name, description: c.description,
      instructions: c.instructions, segmentIds: c.segmentIds, projectTypes: c.projectTypes, triggers: c.triggers,
      dependencies: c.dependencies, rules: c.rules, fixtures: c.fixtures,
      profile: c.profile || state.skills.find(previous => previous.skillId === c.skillId)?.profile,
      author: actor.id, createdAt: now, changeReason: c.note, source: "Allianz ECC Skills Library" };
    const withHash: ValueSkill = { ...skillBase, contentHash: valueSkillContentHash(skillBase) };
    const skill: ValueSkill = { ...withHash, eccSourceFile: valueSkillAsEccSourceFile(withHash) };
    state.skills.unshift(skill);
    state.skillHistory.unshift({ id: envelope.id, type: "draft", versionId: skill.id, actor: actor.id, at: now, notes: c.note });
  } else if (c.type === "test-skill") {
    const skill = state.skills.find(s => s.id === c.versionId) || fail(404, "Skill revision not found.");
    if (valueSkillStatus(state, skill) === "retired") fail(400, "Retired versions cannot be retested. Draft a new revision.");
    const results = skill.fixtures.map(f => { const result = evaluateValueRule(skill.rules, f);
      return { name: f.name, material: result.material, atRisk: result.atRisk, passed: result.material === f.material && result.atRisk === f.atRisk }; });
    state.tests.unshift({ id: envelope.id, versionId: skill.id, actor: actor.id, at: now, passed: results.every(r => r.passed), results });
    state.skillHistory.unshift({ id: envelope.id, type: "test", versionId: skill.id, actor: actor.id, at: now,
      notes: results.every(r => r.passed) ? "All deterministic fixtures passed." : "Fixture validation failed." });
  } else if (c.type === "review-skill") {
    const skill = state.skills.find(s => s.id === c.versionId) || fail(404, "Skill revision not found.");
    if (valueSkillStatus(state, skill) === "retired") fail(400, "Draft a new version of a retired skill.");
    if (!state.tests.find(test => test.versionId === skill.id)?.passed) fail(400, "Pass the exact revision's fixtures before review.");
    state.skillHistory.unshift({ id: envelope.id, type: "review", versionId: skill.id, actor: actor.id, at: now, notes: c.note });
  } else if (c.type === "activate-skill") {
    if (actor.role !== "admin") fail(403, "Only a company administrator may activate or roll back a skill.");
    const skill = state.skills.find(s => s.id === c.versionId) || fail(404, "Skill revision not found.");
    if (valueSkillStatus(state, skill) === "retired") fail(400, "Retired versions cannot be reactivated. Draft a new revision.");
    if (!state.tests.find(t => t.versionId === skill.id)?.passed) fail(400, "Run and pass the exact revision's fixtures before activation.");
    if (!["reviewed", "active"].includes(valueSkillStatus(state, skill))) fail(400, "Review the exact tested revision before activation.");
    if (skill.dependencies.some(d => !state.activeSkills[d])) fail(400, "Activate the required dependencies first.");
    const active = { ...state.activeSkills, [skill.skillId]: skill.id };
    const visit = (skillId: string, path: Set<string>) => {
      if (path.has(skillId)) fail(400, "Skill dependencies cannot form a cycle.");
      const node = state.skills.find(s => s.id === active[skillId]);
      for (const dependency of node?.dependencies || []) visit(dependency, new Set([...path, skillId]));
    };
    visit(skill.skillId, new Set());
    state.activeSkills[skill.skillId] = skill.id;
    state.skillHistory.unshift({ id: envelope.id, type: "activate", versionId: skill.id, actor: actor.id, at: now, notes: c.note });
  } else if (c.type === "retire-skill") {
    if (actor.role !== "admin") fail(403, "Only a company administrator may retire a skill.");
    const skill = state.skills.find(s => s.id === c.versionId) || fail(404, "Skill revision not found.");
    if (valueSkillStatus(state, skill) === "retired") fail(400, "This version is already retired.");
    if (state.activeSkills[skill.skillId] === skill.id) {
      if (state.skills.some(other => state.activeSkills[other.skillId] === other.id && other.dependencies.includes(skill.skillId)))
        fail(400, "An active skill depends on this skill. Revise or retire its dependents first.");
      delete state.activeSkills[skill.skillId];
    }
    state.skillHistory.unshift({ id: envelope.id, type: "retire", versionId: skill.id, actor: actor.id, at: now, notes: c.note });
  }
  state.commands.push({ id: envelope.id, actor: actor.id, fingerprint });
  state.version++;
  if (record) synchronizeValueCase(state, record, now);
  return { state, record, duplicate: false };
}
