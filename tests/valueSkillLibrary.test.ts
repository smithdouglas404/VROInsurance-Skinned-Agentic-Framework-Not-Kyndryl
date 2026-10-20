import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { businessCaseIntakeSchema, newBusinessCaseLifecycle, canPrepareInvestment, hasCompletedGuidedDiscovery } from "../shared/businessCaseLifecycle";
import { createValueOperations, selectedValueSkills, valueOperationsCommandSchema, type ValueOperationsCommand, type ValueOperationsState } from "../shared/valueOperations";
import { applyValueOperation, synchronizeValueCase } from "../shared/valueOperationsEngine";
import { activeSkillPins, defaultValueSkillPins, validateValueSkillBundle, valueSkillProfile, valueSkillStatus } from "../shared/valueSkillLibrary";
import { GovernedSkillsCatalog } from "../client/src/components/value/GovernedSkillsCatalog";
import { SkillProfileEditor } from "../client/src/components/value/SkillProfileEditor";

const editor = { id: "test-owner", role: "editor" }, admin = { id: "test-admin", role: "admin" };
const configId = "isolated-skill-library";
test("removing or retiring the discovery skill does not strand a case after application discovery", () => {
  for (const retire of [false, true]) {
    let library = createValueOperations(configId);
    const intake = caseRecord(library).intake;
    intake.projectTemplateId = "standard-delivery";
    if (retire) library = run(library, { type: "retire-skill", versionId: "opportunity-discovery:1", note: "Retire optional discovery expertise" }, admin).state;
    intake.skillBundle = activeSkillPins(library.skills, library.activeSkills, ["benefit-assurance"]);
    validateValueSkillBundle(library, intake);
    const state = newBusinessCaseLifecycle({ caseId: `discovery-${retire}`, configId, actorId: editor.id, intake });
    state.stage = "assessment-approved";
    state.decisions.push({ id: "sponsor-decision", gate: "sponsor", decision: "approve-for-assessment",
      actorId: admin.id, actorRole: admin.role, notes: "Approve assessment of this opportunity.",
      at: state.classification.at, revision: state.revision, snapshot: structuredClone(state.intake) });
    assert.equal(hasCompletedGuidedDiscovery(state), false);
    state.skillRuns.push({ id: "application-discovery", skillId: "assessment-orchestration", skillVersion: "application",
      inputRevision: state.revision, status: "completed", actorId: editor.id, at: state.classification.at,
      summary: "Guided questions generated.", findings: [], questionIds: [] });
    state.events.push({ id: "application-discovery-event", type: "discovery_completed", actorId: editor.id,
      at: state.classification.at, revision: state.revision, summary: "Guided discovery completed." });
    assert.equal(hasCompletedGuidedDiscovery(state), true);
    assert.deepEqual(canPrepareInvestment(state), [], "The same completed application step permits packet preparation without the optional skill.");
    state.skillRuns[0].status = "failed";
    assert.equal(hasCompletedGuidedDiscovery(state), false, "Failed discovery never opens the gate.");
    state.skillRuns[0].status = "completed";
    state.skillRuns[0].skillVersion = "1";
    assert.equal(hasCompletedGuidedDiscovery(state), false, "A numbered library skill cannot impersonate application discovery.");
    state.skillRuns[0].skillVersion = "application";
    const completion = state.events.pop()!;
    assert.equal(hasCompletedGuidedDiscovery(state), false, "The application completion event is required.");
    state.events.push(completion);
    state.questions.push({ id: "required-question", question: "Who owns the benefit?", required: true,
      suggestedBy: "Application discovery", answered: "", answeredBy: "", answeredAt: "" });
    assert.ok(canPrepareInvestment(state).some(issue => issue.includes("required discovery questions")));
    state.questions[0].answered = "The accountable business owner.";
    state.decisions = [];
    assert.ok(canPrepareInvestment(state).some(issue => issue.includes("current case revision needs sponsor")));
    state.revision++;
    assert.equal(hasCompletedGuidedDiscovery(state), false, "An earlier revision cannot satisfy discovery or prevent a fresh run.");
  }
});
test("new cases keep an active KPI measurement skill; unchanged legacy pins remain editable", () => {
  let library = createValueOperations(configId);
  const fresh = caseRecord(library).intake;
  assert.ok(defaultValueSkillPins(library.skills, library.activeSkills).some(pin =>
    library.skills.find(skill => skill.id === `${pin.skillId}:${Number(pin.version)}`)?.triggers.includes("measurement")));
  fresh.skillBundle = activeSkillPins(library.skills, library.activeSkills, ["opportunity-discovery"]);
  assert.throws(() => validateValueSkillBundle(library, fresh), /active measurement skill/);

  const legacy = structuredClone(fresh);
  legacy.skillBundle = activeSkillPins(library.skills, library.activeSkills, ["opportunity-discovery"]);
  assert.doesNotThrow(() => validateValueSkillBundle(library, legacy, structuredClone(legacy)),
    "a historical bundle with no measurement skill is preserved only when the pins are unchanged");
  const amended = structuredClone(legacy);
  amended.skillBundle = activeSkillPins(library.skills, library.activeSkills, ["policy-review"]);
  assert.throws(() => validateValueSkillBundle(library, amended, legacy), /active measurement skill/);

  library = run(library, { type: "retire-skill", versionId: "benefit-assurance:1", note: "Retire the old default" }, admin).state;
  const retiredDefaults = defaultValueSkillPins(library.skills, library.activeSkills);
  assert.equal(retiredDefaults.some(pin =>
    library.skills.find(skill => skill.id === `${pin.skillId}:${Number(pin.version)}`)?.triggers.includes("measurement")), false,
  "the UI never pretends there is an active measurement skill when none exists");
  const unprotectedNewCase = structuredClone(legacy);
  unprotectedNewCase.skillBundle = retiredDefaults;
  assert.throws(() => validateValueSkillBundle(library, unprotectedNewCase), /active measurement skill/);

  library = draft(library);
  library = release(library, "benefit-assurance:2");
  const replacementPins = defaultValueSkillPins(library.skills, library.activeSkills);
  assert.ok(replacementPins.some(pin => pin.skillId === "benefit-assurance" && pin.version === "2"),
    "new cases use an active replacement instead of a retired default");
});
function run(state: ValueOperationsState, command: ValueOperationsCommand, actor = editor, record?: ReturnType<typeof caseRecord>) {
  return applyValueOperation(state, { id: randomUUID(), expectedVersion: state.version, command }, actor, record ? { record } : {});
}
function draft(state: ValueOperationsState, overrides: Partial<Extract<ValueOperationsCommand, { type: "draft-skill" }>> = {}) {
  const source = state.skills.find(skill => skill.skillId === "benefit-assurance")!;
  return run(state, { type: "draft-skill", skillId: source.skillId, name: source.name,
    description: source.description, instructions: `${source.instructions}\nReview operating conversion.`,
    segmentIds: [], projectTypes: [], triggers: source.triggers as ("measurement" | "delivery" | "investment")[],
    dependencies: [], rules: source.rules, fixtures: source.fixtures, profile: valueSkillProfile(source),
    note: "Improve the operating assessment", ...overrides }).state;
}
function release(state: ValueOperationsState, versionId: string) {
  state = run(state, { type: "test-skill", versionId }).state;
  state = run(state, { type: "review-skill", versionId, note: "Reviewed against the saved examples" }).state;
  return run(state, { type: "activate-skill", versionId, note: "Authorize the reviewed revision" }, admin).state;
}
function caseRecord(state = createValueOperations(configId)) {
  const intake = businessCaseIntakeSchema.parse({
    name: "Owned value opportunity", problem: "Reduce avoidable operating rework.", intendedOutcome: "Improve service efficiency.",
    sponsor: "Sponsor", businessOwner: "Operating lead", divisionId: "segment-one", portfolioId: null, valueStreamId: null,
    scope: "Owned operating process", alternatives: "Retain the current process", dependencies: "",
    risksAndMitigations: "Review financial and delivery assumptions.", accountingType: "opex", investment: 18000000, currency: "EUR",
    documents: [], criteria: [
      { id: "value", name: "Operating value", weight: 50, score: 80, evidence: "Owned baseline" },
      { id: "delivery", name: "Delivery feasibility", weight: 50, score: 80, evidence: "Delivery review" },
    ], measures: [{ id: "efficiency", objective: "Improve operating efficiency", keyResult: "Reach the owned target",
      kpi: "Efficiency", category: "capacity", improvementDirection: "higher", baseline: 0, current: 80, target: 100,
      unit: "%", period: "Annual", targetDate: "2027-12-31", owner: "Operating lead", cadence: "monthly", formula: "Completed work / total work" }],
    financials: null, skillBundle: activeSkillPins(state.skills, state.activeSkills, ["opportunity-discovery", "benefit-assurance"]),
    existingProjectId: null, existingBenefitId: null,
  });
  return newBusinessCaseLifecycle({ caseId: "isolated-case", configId, actorId: editor.id, intake });
}

test("drafts preserve prior versions and maintain business metadata and audit authors", () => {
  const original = createValueOperations(configId), before = structuredClone(original.skills);
  const state = draft(original), version = state.skills[0];
  assert.equal(version.id, "benefit-assurance:2");
  assert.deepEqual(state.skills.slice(1), before);
  assert.deepEqual(original.skills, before);
  assert.equal(valueSkillStatus(state, version), "draft");
  assert.ok(version.profile?.inputs.length);
  assert.equal(version.profile?.owner, before[0].author);
  assert.equal(state.skillHistory[0].actor, editor.id);
  assert.equal(state.activeSkills["benefit-assurance"], "benefit-assurance:1");
});

test("an exact passing test and recorded review precede administrator activation", () => {
  let state = draft(createValueOperations(configId));
  const versionId = state.skills[0].id;
  assert.throws(() => run(state, { type: "review-skill", versionId, note: "Review before tests" }), /fixtures/);
  state = run(state, { type: "test-skill", versionId }).state;
  assert.throws(() => run(state, { type: "activate-skill", versionId, note: "Skip a review" }, admin), /Review/);
  state = run(state, { type: "review-skill", versionId, note: "Review the tested controls" }).state;
  assert.equal(valueSkillStatus(state, state.skills[0]), "reviewed");
  assert.throws(() => run(state, { type: "activate-skill", versionId, note: "Editor cannot publish" }), /administrator/);
  state = run(state, { type: "activate-skill", versionId, note: "Approved the reviewed controls" }, admin).state;
  assert.equal(valueSkillStatus(state, state.skills[0]), "active");
  assert.deepEqual(state.skillHistory.slice(0, 4).map(item => item.type), ["activate", "review", "test", "draft"]);
});

test("retesting a reviewed draft requires a fresh review and cannot reuse another version's tests", () => {
  let state = draft(createValueOperations(configId));
  state = run(state, { type: "test-skill", versionId: state.skills[0].id }).state;
  state = run(state, { type: "review-skill", versionId: state.skills[0].id, note: "Review the saved fixture results" }).state;
  state = run(state, { type: "test-skill", versionId: state.skills[0].id }).state;
  assert.equal(valueSkillStatus(state, state.skills[0]), "draft");
  state = draft(state);
  assert.throws(() => run(state, { type: "review-skill", versionId: state.skills[0].id, note: "Reuse a prior test" }), /fixtures/);
});

test("activation never silently changes existing case pins, while a new case pins active versions", () => {
  let state = createValueOperations(configId);
  const record = caseRecord(state);
  synchronizeValueCase(state, record, new Date().toISOString());
  const originalBundle = structuredClone(record.intake.skillBundle);
  state = release(draft(state), "benefit-assurance:2");
  assert.ok(selectedValueSkills(state, record).some(skill => skill.id === "benefit-assurance:1"));
  assert.deepEqual(record.intake.skillBundle, originalBundle);
  assert.ok(caseRecord(state).intake.skillBundle.some(pin => pin.skillId === "benefit-assurance" && pin.version === "2"));
  assert.throws(() => validateValueSkillBundle(state, record.intake), /active version/);
  assert.doesNotThrow(() => validateValueSkillBundle(state, record.intake, record.intake));
});

test("retirement keeps historical pins but blocks new adoption, retesting and reactivation", () => {
  let state = createValueOperations(configId);
  const record = caseRecord(state);
  synchronizeValueCase(state, record, new Date().toISOString());
  state = run(state, { type: "retire-skill", versionId: "benefit-assurance:1", note: "Retire this default safely" }, admin).state;
  assert.equal(state.activeSkills["benefit-assurance"], undefined);
  assert.equal(valueSkillStatus(state, state.skills[0]), "retired");
  assert.ok(selectedValueSkills(state, record).some(skill => skill.id === "benefit-assurance:1"));
  assert.doesNotThrow(() => validateValueSkillBundle(state, record.intake, record.intake));
  assert.throws(() => validateValueSkillBundle(state, record.intake), /active version/);
  for (const type of ["test-skill", "review-skill", "activate-skill"] as const)
    assert.throws(() => run(state, type === "test-skill" ? { type, versionId: "benefit-assurance:1" }
      : { type, versionId: "benefit-assurance:1", note: "Do not resurrect a retired version" }, admin), /[Rr]etired/);
});

test("viewer and editor cannot retire; active dependencies cannot be retired underneath consumers", () => {
  let state = draft(createValueOperations(configId), { skillId: "dependent-assessment", dependencies: ["benefit-assurance"] });
  state = release(state, "dependent-assessment:1");
  const command = { type: "retire-skill" as const, versionId: "benefit-assurance:1", note: "Retirement needs authority" };
  assert.throws(() => run(state, command, { id: "viewer", role: "viewer" }), /[Pp]ermission|[Ee]ditor|[Aa]uthorized|[Rr]ead|[Ee]dit/);
  assert.throws(() => run(state, command), /administrator/);
  assert.throws(() => run(state, command, admin), /depends/);
});

test("a bundle amendment is explicit, keeps the historical intake and records the adopted version", () => {
  let state = createValueOperations(configId);
  const record = caseRecord(state); record.stage = "converted"; record.projectId = "existing-project";
  synchronizeValueCase(state, record, new Date().toISOString());
  const prior = structuredClone(record);
  state = release(draft(state), "benefit-assurance:2");
  const result = run(state, { type: "attach", caseId: record.caseId, versionIds: ["opportunity-discovery:1", "benefit-assurance:2"],
    note: "Adopt reviewed controls for future monitoring" }, editor, record);
  assert.deepEqual(record, prior);
  assert.deepEqual(result.record?.intake.skillBundle, prior.intake.skillBundle);
  assert.ok(selectedValueSkills(result.state, result.record!).some(skill => skill.id === "benefit-assurance:2"));
  assert.ok(result.state.events.some(event => event.type === "skills_attached" && event.skillVersionIds.includes("benefit-assurance:2")));
});

test("tenant library, dependencies, applicability and one-version-per-skill are enforced", () => {
  let state = createValueOperations(configId), record = caseRecord(state);
  const foreign = structuredClone(record.intake); foreign.skillBundle[0].skillId = "foreign-only";
  assert.throws(() => validateValueSkillBundle(state, foreign), /company library/);
  state = draft(state, { skillId: "segment-assessment", segmentIds: ["another-segment"], dependencies: ["benefit-assurance"] });
  state = release(state, "segment-assessment:1");
  const incompatible = structuredClone(record.intake);
  incompatible.skillBundle = activeSkillPins(state.skills, state.activeSkills, ["segment-assessment"]);
  assert.throws(() => validateValueSkillBundle(state, incompatible), /segment/);
  state.skills.find(skill => skill.id === "segment-assessment:1")!.segmentIds = [];
  incompatible.skillBundle = incompatible.skillBundle.filter(pin => pin.skillId !== "benefit-assurance");
  assert.throws(() => validateValueSkillBundle(state, incompatible), /dependencies/);
  const duplicate = structuredClone(record.intake); duplicate.skillBundle.push(duplicate.skillBundle[0]);
  assert.throws(() => validateValueSkillBundle(state, duplicate), /one version/);
  assert.throws(() => activeSkillPins(state.skills, state.activeSkills, ["unavailable"]), /No active/);
});

test("structured metadata is validated and permissions cannot be supplied in a skill profile", () => {
  const state = draft(createValueOperations(configId));
  const skill = state.skills[0], profile = valueSkillProfile(skill);
  assert.equal(profile.owner, "Application governance");
  assert.equal(valueOperationsCommandSchema.safeParse({ type: "review-skill", versionId: skill.id, note: "x" }).success, false);
  assert.equal(valueOperationsCommandSchema.safeParse({ type: "retire-skill", versionId: skill.id, note: "Safe reason", role: "admin" }).success, false);
});

test("advanced rule-only revisions retain the maintained profile and JSON storage preserves its audit trail", () => {
  let state = createValueOperations(configId);
  const profile = { ...valueSkillProfile(state.skills[0]), owner: "Portfolio skill owner" };
  state = draft(state, { profile });
  state = draft(state, { profile: undefined });
  assert.deepEqual(state.skills[0].profile, profile);
  state = release(state, state.skills[0].id);
  const saved = JSON.parse(JSON.stringify(state)) as ValueOperationsState;
  assert.deepEqual(saved.skills[0].profile, profile);
  assert.equal(valueSkillStatus(saved, saved.skills[0]), "active");
  assert.deepEqual(saved.skillHistory, state.skillHistory);
});

test("the catalog exposes the maintained business contract and viewer-safe governance controls", () => {
  const state = createValueOperations(configId);
  const html = renderToStaticMarkup(React.createElement(GovernedSkillsCatalog, { skills: state.skills, activeVersions: state.activeSkills,
    usage: [], governance: state, canEdit: false, canAdmin: false, pending: false, onCommand: () => {}, onOpenCase: () => {}, onDraftRevision: () => {} }));
  for (const text of ["Required inputs", "Expected outputs", "Owner / contact", "Dependencies", "Skill schematic", "Record review", "Retire version"])
    assert.ok(html.includes(text), text);
  assert.match(html, /disabled=""[^>]*>Record review/);
  assert.match(html, /disabled=""[^>]*>Activate version/);
  const editorHtml = renderToStaticMarkup(React.createElement(SkillProfileEditor, {
    source: state.skills[0], pending: false, onCommand: () => {}, onCancel: () => {},
  }));
  for (const label of ["Owner / contact", "Expected outputs", "Agent instructions", "Reason for this version", "Save new draft version"])
    assert.ok(editorHtml.includes(label), label);
});
