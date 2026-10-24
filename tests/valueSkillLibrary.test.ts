import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { businessCaseIntakeSchema, newBusinessCaseLifecycle, canPrepareInvestment, hasCompletedGuidedDiscovery } from "../shared/businessCaseLifecycle";
import { createValueOperations, reconcileAllianzOpportunityPlanningSkill, selectedValueSkills, skillAuthoringEvaluationSchema,
  VALUE_SKILL_AUTHORING_TEMPLATES, valueOperationsCommandSchema, type ValueOperationsCommand, type ValueOperationsState } from "../shared/valueOperations";
import { applyValueOperation, synchronizeValueCase } from "../shared/valueOperationsEngine";
import { activeSkillPins, defaultValueSkillPins, filterValueSkillCatalog, suggestValueSkills, validateValueSkillBundle, valueSkillProfile, valueSkillProfileLineage, valueSkillStatus } from "../shared/valueSkillLibrary";
import { renderValueSkillPackage } from "../shared/valueSkillPackage";
import { GovernedSkillsCatalog } from "../client/src/components/value/GovernedSkillsCatalog";
import { SkillProfileEditor } from "../client/src/components/value/SkillProfileEditor";
import { BusinessCaseProductDefinition } from "../client/src/components/BusinessCaseProductDefinition";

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
test("Allianz opportunity planning is versioned, depends on discovery and joins new opportunity bundles", () => {
  const otherTenant = createValueOperations(configId);
  assert.equal(otherTenant.skills.some(skill => skill.skillId === "opportunity-planning"), false);

  const library = createValueOperations(configId, true);
  const pins = defaultValueSkillPins(library.skills, library.activeSkills);
  const discoveryIndex = pins.findIndex(pin => pin.skillId === "opportunity-discovery");
  const planningIndex = pins.findIndex(pin => pin.skillId === "opportunity-planning");
  assert.ok(discoveryIndex >= 0);
  assert.ok(planningIndex > discoveryIndex, "the question-and-answer discovery step comes before product definition");
  assert.ok(pins[planningIndex].dependsOn.includes("opportunity-discovery"));
  const skill = library.skills.find(item => item.skillId === "opportunity-planning");
  assert.equal(skill?.version, 2);
  assert.match(skill?.instructions ?? "", /Saving opportunity or Business Case information never starts BMAD/);
  assert.match(skill?.profile?.limitations.join(" ") ?? "", /Does not start project BMAD/);
});
test("the stage correction preserves historical planning versions and owner-authored releases", () => {
  const library = createValueOperations(configId, true);
  const skill = library.skills.find(item => item.skillId === "opportunity-planning")!;
  skill.id = "opportunity-planning:1"; skill.version = 1;
  skill.instructions = "Original historical guidance";
  library.activeSkills[skill.skillId] = skill.id;
  const historical = JSON.stringify(skill);
  assert.equal(reconcileAllianzOpportunityPlanningSkill(library), true);
  assert.equal(JSON.stringify(library.skills.find(item => item.id === skill.id)), historical);
  assert.equal(library.activeSkills[skill.skillId], "opportunity-planning:2");
  assert.equal(reconcileAllianzOpportunityPlanningSkill(library), false);

  const ownerLibrary = createValueOperations(configId, true);
  const ownerSkill = ownerLibrary.skills.find(item => item.skillId === "opportunity-planning")!;
  ownerSkill.id = "opportunity-planning:1"; ownerSkill.version = 1; ownerSkill.author = "Company owner";
  ownerLibrary.activeSkills[ownerSkill.skillId] = ownerSkill.id;
  assert.equal(reconcileAllianzOpportunityPlanningSkill(ownerLibrary), false);
  assert.equal(ownerLibrary.activeSkills[ownerSkill.skillId], ownerSkill.id);
});
test("the product definition widget shows its saved version, evidence, measures and earlier drafts", () => {
  const markup = renderToStaticMarkup(React.createElement(BusinessCaseProductDefinition, {
    productDefinition: {
      summary: "Reduce avoidable service rework.",
      inScope: [{ statement: "Review the current intake flow.", sourceReferences: ["Saved opportunity intake"] }],
      outOfScope: [],
      requirements: [{ statement: "Measure the current processing baseline.", sourceReferences: ["Ops report.pdf · Page 2"] }],
      assumptionsRisksDependencies: [],
      acceptanceCriteria: [{ statement: "The baseline has an accountable owner.", sourceReferences: [] }],
      openQuestions: ["Which source owns the service baseline?"],
    },
    skillVersion: "1",
    inputRevision: 3,
    measures: [{
      id: "measure-1", objective: "Reduce rework", keyResult: "Lower the rework rate", kpi: "Rework rate",
      baseline: 18, target: 10, unit: "%", period: "FY2027", owner: "Operations lead",
    }],
    previousVersions: [{
      productDefinition: {
        summary: "Earlier saved definition.",
        inScope: [], outOfScope: [],
        requirements: [{ statement: "Use the source baseline.", sourceReferences: ["Saved opportunity intake"] }],
        assumptionsRisksDependencies: [], acceptanceCriteria: [], openQuestions: [],
      },
      skillVersion: "1",
      inputRevision: 2,
    }],
  }));
  assert.ok(markup.includes("Opportunity planning draft"));
  assert.match(markup, /revision 3/);
  assert.match(markup, /Ops report\.pdf · Page 2/);
  assert.match(markup, /Rework rate/);
  assert.match(markup, /Earlier saved versions \(1\)/);
  assert.match(markup, /Earlier saved definition/);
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
      kpi: "Efficiency", category: "capacity", improvementDirection: "higher", baseline: 0,
      baselinePeriod: "FY2025", baselineReference: "Owner-approved baseline, file 1",
      current: 80, target: 100,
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

test("opportunity/product and Business Case authoring templates are complete, editable starting points", () => {
  for (const kind of ["opportunity-product", "business-case"] as const) {
    const template = VALUE_SKILL_AUTHORING_TEMPLATES[kind];
    const evaluatedDraft = skillAuthoringEvaluationSchema.parse({
      ...template, skillId: kind === "business-case" ? "business-case-analysis" : "opportunity-product-planning",
    });
    assert.equal(evaluatedDraft.skillKind, kind);
    assert.ok(evaluatedDraft.profile?.inputs.length);
    assert.ok(evaluatedDraft.profile?.outputs.length);
    assert.ok(evaluatedDraft.profile?.controls.length);
    assert.ok(evaluatedDraft.instructions.length > 100);
    assert.match(evaluatedDraft.instructions, /human|person/i);
  }
  assert.notEqual(VALUE_SKILL_AUTHORING_TEMPLATES["opportunity-product"].name,
    VALUE_SKILL_AUTHORING_TEMPLATES["business-case"].name);
  assert.match(VALUE_SKILL_AUTHORING_TEMPLATES["opportunity-product"].instructions, /BMAD/);
  assert.match(VALUE_SKILL_AUTHORING_TEMPLATES["business-case"].instructions, /funding gate/);
  const html = renderToStaticMarkup(React.createElement(SkillProfileEditor, {
    pending: false, onCommand: () => {}, onCancel: () => {}, onEvaluate: async () => ({ summary: "Reviewed", gaps: [], followUpQuestions: [] }),
  }));
  assert.match(html, /Opportunity \/ Product skill/);
  assert.match(html, /Business Case skill/);
  assert.match(html, /Evaluate with managed LLM/);
  assert.match(html, /Create from an editable best-practice template/);
});

test("managed skill evaluation schema is draft-only and does not mutate the saved library", () => {
  const state = createValueOperations(configId), before = structuredClone(state);
  const template = VALUE_SKILL_AUTHORING_TEMPLATES["business-case"];
  const input = skillAuthoringEvaluationSchema.parse({ ...template, skillId: "business-case-analysis" });
  assert.equal(input.skillKind, "business-case");
  assert.deepEqual(state, before, "evaluation payload preparation does not create a version or modify history");
  const saved = draft(state, {
    skillId: input.skillId, skillKind: input.skillKind, name: input.name, description: input.description,
    instructions: input.instructions, profile: input.profile, triggers: input.triggers, dependencies: input.dependencies,
    rules: input.rules, fixtures: input.fixtures,
  });
  assert.equal(saved.skills[0].id, "business-case-analysis:1");
  assert.equal(saved.skills[0].skillKind, "business-case");
  assert.equal(saved.activeSkills["business-case-analysis"], undefined, "saving an authored revision does not auto-activate it");
  assert.deepEqual(state.skills, before.skills, "new versions preserve the pre-existing saved library");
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

test("scoped skill profiles expose inherited core defaults, versioned overrides and their origin", () => {
  const state = createValueOperations(configId);
  const source = state.skills.find(skill => skill.skillId === "benefit-assurance")!;
  const base = valueSkillProfileLineage(source);
  assert.equal(base.base, "Application-managed core profile");
  assert.ok(base.inheritedFields.includes("controls"));
  assert.deepEqual(base.overriddenFields, []);

  const scoped = { ...structuredClone(source), segmentIds: ["segment-one"], projectTypes: ["capex"],
    profile: { ...valueSkillProfile(source), owner: "Segment value lead", value: "A segment-specific value and control assessment profile." } };
  const lineage = valueSkillProfileLineage(scoped);
  assert.match(lineage.origin, /benefit-assurance v1/);
  assert.ok(lineage.overriddenFields.includes("owner"));
  assert.ok(lineage.overriddenFields.includes("value"));
  assert.ok(lineage.inheritedFields.includes("controls"), "the mandatory governance baseline remains inherited");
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
  const usage = [{ id: "case-skilled", name: "AI claims opportunity", projectId: "project-skilled",
    projectName: "Claims automation project", versionIds: ["benefit-assurance:1"],
    measures: ["Claim handling time"],
    executions: [{ id: "event-skilled", versionIds: ["benefit-assurance:1"], at: "2026-10-20T11:00:00.000Z",
      type: "measurement_saved", summary: "Reviewed the latest KPI change.", status: "completed",
      reviews: [{ id: "review-skilled", kind: "recommendation", status: "pending", title: "Recover handling time" }] }] }];
  state.tests.push({ id: "test-skilled", versionId: "benefit-assurance:1", actor: "reviewer", at: "2026-10-20T11:01:00.000Z",
    passed: true, results: [{ name: "Material drop", passed: true, material: true, atRisk: true }] });
  const html = renderToStaticMarkup(React.createElement(GovernedSkillsCatalog, { skills: state.skills, activeVersions: state.activeSkills,
    segments: [], usage, governance: state, canEdit: false, canAdmin: false, pending: false, onCommand: () => {}, onOpenCase: () => {}, onDraftRevision: () => {},
    onEvaluate: async () => ({ summary: "Reviewed", gaps: [], followUpQuestions: [] }) }));
  for (const text of ["Required inputs", "Expected outputs", "Owner / contact", "Application tools and validators", "Reference files and source links", "Reviewer responsibilities", "execution history", "Dependencies", "Skill schematic", "Record review", "Retire version", "Filter skills", "Lifecycle stage", "Project type", "Status"])
    assert.ok(html.includes(text), text);
  assert.match(html, /disabled=""[^>]*>Record review/);
  assert.match(html, /disabled=""[^>]*>Activate version/);
  assert.ok(html.includes("AI claims opportunity"));
  assert.ok(html.includes("Reviewed the latest KPI change."));
  assert.ok(html.includes("Project: Claims automation project"));
  assert.ok(html.includes('href="/project/project-skilled"'));
  assert.ok(html.includes("Open recommendation review · pending"));
  assert.ok(html.includes('href="/value-operations?tab=inbox&amp;case=case-skilled&amp;review=review-skilled"'));
  const schematicHtml = renderToStaticMarkup(React.createElement(GovernedSkillsCatalog, { skills: state.skills, activeVersions: state.activeSkills,
    segments: [], usage, governance: state, canEdit: false, canAdmin: false, pending: false, initialTab: "schematic",
    onCommand: () => {}, onOpenCase: () => {}, onDraftRevision: () => {}, onEvaluate: async () => ({ summary: "Reviewed", gaps: [], followUpQuestions: [] }) }));
  for (const text of ["Inputs", "Tools &amp; controls", "Human review", "Outputs &amp; measures", "Fixture results", "Affected measures",
    "Claim handling time", "Recorded execution results", "Reviewed the latest KPI change."])
    assert.ok(schematicHtml.includes(text), text);
  const editorHtml = renderToStaticMarkup(React.createElement(SkillProfileEditor, {
    source: state.skills[0], pending: false, onCommand: () => {}, onCancel: () => {},
  }));
  for (const label of ["Owner / contact", "Expected outputs", "Application tools and validators", "Reference files or source links",
    "Regulations and control areas", "Reviewer responsibilities", "Agent instructions", "Reason for this version", "Save new draft version"])
    assert.ok(editorHtml.includes(label), label);
});

test("versioned skill export is reviewable and contains no case or project records", () => {
  const skill = createValueOperations(configId).skills[0];
  const exported = renderValueSkillPackage(skill);
  assert.match(exported, new RegExp(`name: ${skill.skillId}`));
  assert.match(exported, new RegExp(`version: ${skill.version}`));
  assert.ok(exported.includes(skill.instructions));
  assert.ok(exported.includes("Application tools and validators"));
  assert.ok(exported.includes("Reviewer responsibilities"));
  assert.ok(exported.includes("Test fixtures"));
  assert.ok(exported.includes("does not claim native Claude Skills execution"));
  assert.doesNotMatch(exported, /"caseId"|"projectId"|"customerId"/);
});

test("skills catalog filters preserve global defaults while narrowing lifecycle, type and version status", () => {
  const state = createValueOperations(configId);
  const source = structuredClone(state.skills[0]);
  const global = { ...structuredClone(source), id: "global-coverage:1", skillId: "global-coverage", name: "Global coverage", triggers: ["delivery"], segmentIds: [], projectTypes: [] };
  const scoped = { ...structuredClone(source), id: "segment-assessment:1", skillId: "segment-assessment", triggers: ["investment"], segmentIds: ["property-casualty"], projectTypes: ["AI"] };
  const draft = { ...structuredClone(scoped), id: "segment-assessment:2", version: 2 };
  state.skills.push(global, scoped, draft);
  state.activeSkills[global.skillId] = global.id;
  state.activeSkills[scoped.skillId] = scoped.id;

  const scopedList = filterValueSkillCatalog(state.skills, state, { segmentId: "property-casualty", status: "active" });
  assert.ok(scopedList.some(skill => skill.id === global.id), "global skills apply to a selected segment");
  assert.ok(scopedList.some(skill => skill.id === scoped.id), "segment-specific skills remain available");
  assert.ok(!scopedList.some(skill => skill.id === draft.id), "active status excludes non-active versions");
  const aiList = filterValueSkillCatalog(state.skills, state, { projectType: "AI", status: "active" });
  assert.ok(aiList.some(skill => skill.id === global.id), "unrestricted skills apply to a selected project type");
  assert.ok(aiList.some(skill => skill.id === scoped.id));
  assert.deepEqual(filterValueSkillCatalog(state.skills, state, { stage: "delivery", search: "global coverage", status: "active" }).map(skill => skill.id), [global.id]);
  assert.ok(filterValueSkillCatalog(state.skills, state, { status: "draft" }).some(skill => skill.id === draft.id));
});

test("skill suggestions match active segment, project type and explicit regulation tags without auto-attaching", () => {
  let state = createValueOperations(configId);
  const source = state.skills.find(skill => skill.skillId === "benefit-assurance")!;
  state = draft(state, {
    skillId: "dora-value-assessment", name: "DORA value assessment",
    description: "Assess regulated operational value controls.",
    instructions: `${source.instructions}\nCheck the declared regulatory context.`,
    segmentIds: ["segment-one"], projectTypes: ["capex"], triggers: ["investment"],
    dependencies: [], profile: { ...valueSkillProfile(source), regulatoryTags: ["DORA"] },
  });
  state = release(state, "dora-value-assessment:1");
  const intake = caseRecord(state).intake;
  intake.accountingType = "capex";
  intake.regulatoryContext = ["DORA"];

  const suggestions = suggestValueSkills(state.skills, state.activeSkills, intake);
  assert.deepEqual(suggestions.map(item => item.skill.skillId), ["dora-value-assessment"]);
  assert.deepEqual(suggestions[0].reasons, ["Segment match", "Work type match", "Regulation: DORA"]);
  assert.ok(!intake.skillBundle.some(pin => pin.skillId === "dora-value-assessment"), "suggesting never attaches the skill");

  const mismatchedRegulation = { ...intake, regulatoryContext: ["Solvency II"] };
  assert.deepEqual(suggestValueSkills(state.skills, state.activeSkills, mismatchedRegulation), []);
  const alreadyAttached = { ...intake, skillBundle: [...intake.skillBundle, {
    skillId: "dora-value-assessment", version: "1", trigger: "investment", dependsOn: [], responsibility: "Review",
  }] };
  assert.deepEqual(suggestValueSkills(state.skills, state.activeSkills, alreadyAttached), []);
});

test("multi-skill bundles preserve dependency order and reject dependencies placed after consumers", () => {
  let state = draft(createValueOperations(configId), {
    skillId: "dependent-assessment", name: "Dependent assessment",
    triggers: ["measurement"], dependencies: ["benefit-assurance"],
  });
  state = release(state, "dependent-assessment:1");
  const intake = caseRecord(state).intake;
  intake.skillBundle = activeSkillPins(state.skills, state.activeSkills, ["dependent-assessment"]);
  assert.doesNotThrow(() => validateValueSkillBundle(state, intake));
  const reversed = { ...intake, skillBundle: [...intake.skillBundle].reverse() };
  assert.throws(() => validateValueSkillBundle(state, reversed), /must appear before/);
});
