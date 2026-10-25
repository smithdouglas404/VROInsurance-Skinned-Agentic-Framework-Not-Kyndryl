import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { businessCaseIntakeSchema, newBusinessCaseLifecycle } from "../shared/businessCaseLifecycle";
import { createValueOperations, evaluateValueRule, latestValueObservations, type ValueOperationsCommand, type ValueOperationsState } from "../shared/valueOperations";
import { applyValueOperation, synchronizeValueCase } from "../shared/valueOperationsEngine";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import { ValueReviewInbox } from "../client/src/components/ValueReviewInbox";
import { ValueNotificationCenter } from "../client/src/components/ValueNotificationCenter";
import type { ValueOperationsReply } from "../shared/valueOperations";

const now = "2026-10-20T12:00:00.000Z";
const owner = { id: "owner", role: "editor" }, finance = { id: "finance", role: "admin" };

function inboxReply(state: ValueOperationsState, r = record(), actor = owner): ValueOperationsReply {
  return { state, cases: [r], projects: [], reviewers: [{ id: owner.id, name: "Sponsor", role: owner.role }, { id: finance.id, name: "Finance", role: finance.role }],
    demoPersonaModeEnabled: false, demoPersonas: [], activeDemoPersonaId: null,
    actorId: actor.id, role: actor.role, canEdit: ["admin", "editor"].includes(actor.role), canAdmin: actor.role === "admin", sourceManaged: [] };
}
function inboxHtml(reply: ValueOperationsReply, reviewId = reply.state.reviews[0]?.id ?? "") {
  return renderToStaticMarkup(React.createElement(Router, { ssrPath: "/value-operations" },
    React.createElement(ValueReviewInbox, { reply, busy: false, selectedReviewId: reviewId,
      selectedCaseId: reply.cases[0]?.caseId ?? "", onSelect() {}, onDecision() {}, onCommand() {} })));
}

test("production inbox exposes frozen sponsor packet, separate oversight and exact-role controls", () => {
  const r = record(); r.stage = "draft"; r.decisions = []; r.projectId = null; r.intake.investment = 18_000_000;
  const state = createValueOperations("tenant-1"); synchronizeValueCase(state, r, now);
  const unassignedHtml = inboxHtml(inboxReply(state, r));
  assert.match(unassignedHtml, /Assign reviewer/);
  assert.doesNotMatch(unassignedHtml, /Approve for assessment/, "a sponsor decision must not appear before review assignment");
  state.reviews[0].recipient = owner.id;
  const html = inboxHtml(inboxReply(state, r));
  assert.match(html, /Action Inbox/);
  assert.match(html, /Approvals/);
  assert.match(html, /Oversight/);
  assert.match(html, /Approve for assessment/);
  assert.match(html, /Outcome measures · frozen snapshot/);
  assert.match(html, /€18M/);
  assert.doesNotMatch(inboxHtml(inboxReply(state, r, finance)), /Approve for assessment/);
  assert.doesNotMatch(inboxHtml(inboxReply(state, r, { id: "viewer", role: "viewer" })), /Authorized review controls/);
});

test("notification deep links reopen oversight and completed history rather than an unrelated approval", () => {
  const pending = run(workspace(), actual()).state;
  const id = pending.reviews[0].id;
  assert.match(inboxHtml(inboxReply(pending), id), /Submitted rationale/);
  const returned = run(pending, { type: "decide", reviewId: id, decision: "return", note: "Provide updated operating evidence" }).state;
  const html = inboxHtml(inboxReply(returned), id);
  assert.match(html, /Provide updated operating evidence/);
  assert.match(html, /Resume review/);
  const notices = renderToStaticMarkup(React.createElement(Router, { ssrPath: "/value-operations" },
    React.createElement(ValueNotificationCenter, { reply: inboxReply(returned), busy: false, onCommand() {} })));
  assert.match(notices, /Open review/);
  assert.ok(notices.includes(`review=${encodeURIComponent(id)}`));
  assert.match(notices, /Notification filter/);
});
function record() {
  const intake = businessCaseIntakeSchema.parse({
    name: "Value monitoring example", problem: "Manual work causes avoidable processing costs.", intendedOutcome: "Reduce avoidable work with measurable outcomes.",
    sponsor: "Business sponsor", businessOwner: "Operations lead", divisionId: "segment-1", portfolioId: null, valueStreamId: null,
    scope: "Eligible processing work", alternatives: "Retain the current process", dependencies: "", risksAndMitigations: "Manage adoption through staged training.",
    accountingType: "opex", investment: 100000, currency: "EUR", documents: [],
    criteria: [{ id: "fit", name: "Strategic fit", weight: 50, score: 80, evidence: "Reviewed strategy" },
      { id: "value", name: "Value", weight: 50, score: 80, evidence: "Reviewed model" }],
    measures: [{ id: "effort", objective: "Reduce avoidable work", keyResult: "Reduce effort per unit",
      kpi: "Processing effort", category: "capacity", improvementDirection: "lower", baseline: 100, current: 20, target: 0,
      unit: "minutes", period: "FY2026", targetDate: "2026-12-31", owner: "Operations lead", cadence: "monthly", formula: "Mean minutes per eligible unit" }],
    financials: { volume: 10000, unitCost: 10, expectedBenefitPct: 25, operatingCost: 1000, cashConversionPct: 50,
      implementationCost: 10000, currency: "EUR", period: "FY2026" },
    skillBundle: [
      { skillId: "benefit-assurance", version: "1", trigger: "measurement", dependsOn: [], responsibility: "Outcome assurance" },
      { skillId: "opportunity-discovery", version: "1.0", trigger: "investment", dependsOn: [], responsibility: "Discovery" },
    ],
    existingProjectId: null, existingBenefitId: null,
  });
  const r = newBusinessCaseLifecycle({ caseId: "case-1", configId: "tenant-1", actorId: owner.id, intake, now });
  r.stage = "converted"; r.projectId = "project-1";
  r.decisions.push({ id: "investment-1", gate: "investment", decision: "approve", actorId: finance.id, actorRole: finance.role,
    notes: "Approved measurement plan", at: now, revision: 1, snapshot: structuredClone(intake) });
  return r;
}
function workspace() {
  const state = createValueOperations("tenant-1");
  synchronizeValueCase(state, record(), now);
  return state;
}
function run(state: ValueOperationsState, command: ValueOperationsCommand, actor = owner, r = record(), id = randomUUID()) {
  return applyValueOperation(state, { id, expectedVersion: state.version, command }, actor, { record: r, now,
    reviewers: [{ id: owner.id, role: owner.role }, { id: finance.id, role: finance.role }] });
}
const actual = (value = 50): ValueOperationsCommand => ({ type: "actual", caseId: "case-1", measureId: "effort", value,
  observedAt: now, evidence: "https://example.test/measurement", note: "Monthly owner measurement" });
function draft(state: ValueOperationsState, skillId = "benefit-assurance") {
  const source = state.skills.find(s => s.skillId === skillId) || state.skills[0];
  return { type: "draft-skill" as const, skillId, name: source.name, description: source.description, instructions: source.instructions,
    segmentIds: [], projectTypes: [], triggers: ["measurement" as const, "investment" as const], dependencies: [], rules: source.rules, fixtures: source.fixtures, note: "Review the assurance guidance" };
}

test("direction-aware materiality handles lower-is-better measures and boundary crossings", () => {
  const rules = workspace().skills[0].rules;
  assert.equal(evaluateValueRule(rules, { baseline: 100, target: 0, previous: 20, current: 50 }).atRisk, true);
  assert.equal(evaluateValueRule(rules, { baseline: 0, target: 100, previous: 71, current: 69 }).material, true);
  assert.equal(evaluateValueRule(rules, { baseline: 0, target: 100, previous: 80, current: 82 }).material, false);
});
test("initial approved baseline and pinned skills are captured once without changing the case", () => {
  const state = workspace(), r = record(), original = structuredClone(r);
  synchronizeValueCase(state, r, now); synchronizeValueCase(state, r, now);
  assert.equal(state.baselines.length, 1);
  assert.ok(state.attachments[r.caseId].includes("benefit-assurance:1"));
  assert.ok(state.attachments[r.caseId].includes("opportunity-discovery:1"));
  assert.deepEqual(r, original);
});
test("committed material actual creates a grounded review, notification and one queued analysis", () => {
  const before = workspace(), r = record(), output = run(before, actual(), owner, r);
  assert.equal(output.state.observations.length, 1);
  assert.equal(output.state.events[0].aiStatus, "queued");
  assert.equal(output.state.reviews[0].recipient, owner.id);
  assert.equal(output.state.notifications[0].status, "waiting");
  assert.deepEqual(output.record!.intake, r.intake);
  assert.deepEqual(output.state.baselines, before.baselines);
  assert.equal(before.observations.length, 0);
});
test("Y06/Y08 non-production measurement runs deterministic assurance, mocked analysis and human review", () => {
  const pending = run(workspace(), actual()).state;
  const event = pending.events[0];
  const evaluation = (event.snapshot as { evaluations: { material: boolean; atRisk: boolean; changePct: number }[] }).evaluations[0];
  assert.equal(evaluation.material, true);
  assert.equal(evaluation.atRisk, true);
  assert.equal(evaluation.changePct, 30);
  assert.equal(event.aiStatus, "queued", "A material saved measurement queues analysis; this test never calls a provider.");
  assert.equal(pending.reviews[0].status, "pending");
  assert.equal(pending.notifications[0].status, "waiting");

  // Stand in for the provider boundary with a fixed response; no AI SDK or network is invoked.
  event.aiStatus = "completed";
  pending.analyses.push({ id: "mock-analysis-y06-y08", eventId: event.id, at: now,
    text: "Mock analysis: the saved measurement is materially at risk; the owner should document a recovery plan and remeasure.",
    error: null });
  assert.match(pending.analyses[0].text, /^Mock analysis:/);
  assert.equal(pending.events[0].aiStatus, "completed");

  const rationale = "Reviewed the recovery plan and assigned the next measurement.";
  const reviewed = run(pending, { type: "decide", reviewId: pending.reviews[0].id,
    decision: "approve", note: rationale }).state;
  assert.equal(reviewed.reviews[0].status, "approved");
  assert.deepEqual(reviewed.reviews[0].decisions[0], {
    id: reviewed.reviews[0].decisions[0].id, actor: owner.id, role: owner.role, decision: "approve", reason: rationale, at: now,
  });
  assert.equal(reviewed.notifications[0].status, "completed", "The human action updates the associated notification.");

  const recovered = run(reviewed, { ...actual(10), observedAt: "2026-10-20T12:00:30.000Z" }).state;
  assert.equal(recovered.reviews[0].status, "resolved");
  assert.equal(recovered.notifications.find(n => n.reviewId === reviewed.reviews[0].id)?.status, "completed");
});
test("small changes recalculate without creating AI work or a human inbox item", () => {
  const out = run(workspace(), actual(22)).state;
  assert.equal(out.events[0].material, false);
  assert.equal(out.events[0].aiStatus, "not-required");
  assert.equal(out.reviews.length, 0);
  assert.equal(out.notifications.length, 0);
});
test("command retries are idempotent even with the old version, and reused IDs cannot change content", () => {
  const state = workspace(), id = randomUUID(), command = actual();
  const envelope = { id, expectedVersion: state.version, command };
  const output = applyValueOperation(state, envelope, owner, { record: record(), now });
  const retry = applyValueOperation(output.state, envelope, owner, { record: record(), now });
  assert.equal(retry.duplicate, true);
  assert.equal(retry.state.observations.length, 1);
  assert.throws(() => applyValueOperation(output.state, { ...envelope, command: actual(99) }, owner, { record: record(), now }), /already been used/);
});
test("stale commands, foreign cases, viewers and non-owners cannot write actuals", () => {
  const state = workspace();
  assert.throws(() => applyValueOperation(state, { id: randomUUID(), expectedVersion: 99, command: actual() }, owner, { record: record(), now }), /changed/);
  assert.throws(() => run(state, actual(), { id: "other", role: "editor" }), /owner/);
  assert.throws(() => run(state, actual(), { id: "viewer", role: "viewer" }), /authorized/);
  assert.throws(() => run(state, actual(), owner, { ...record(), configId: "other-tenant" }), /another company/);
});
test("source-managed values require correction review and approval never fabricates an actual", () => {
  const state = workspace();
  assert.throws(() => applyValueOperation(state, { id: randomUUID(), expectedVersion: state.version, command: actual() },
    owner, { record: record(), sourceManaged: ["effort"], now }), /source-managed/);
  const correction = { ...actual(), type: "correction" as const } as Extract<ValueOperationsCommand, {type:"correction"}>;
  const pending = run(state, correction).state;
  assert.equal(pending.observations.length, 0);
  const approved = run(pending, { type: "decide", reviewId: pending.reviews[0].id, decision: "approve", note: "Reconcile the source system" }, finance).state;
  assert.equal(approved.observations.length, 0);
  assert.match(approved.notifications[0].message, /not been overwritten/);
});
test("future and backdated observations are rejected, preserving accepted measurement history", () => {
  const state = run(workspace(), actual()).state;
  assert.throws(() => run(state, { ...actual(), observedAt: "2026-11-20T12:00:00.000Z" } as ValueOperationsCommand), /future/);
  assert.throws(() => run(state, { ...actual(), observedAt: "2026-09-20T12:00:00.000Z" } as ValueOperationsCommand), /predates/);
});
test("a newer actual supersedes an old recommendation and blocks a stale decision", () => {
  const pending = run(workspace(), actual()).state, old = pending.reviews[0].id;
  const newer = run(pending, actual(10)).state;
  assert.equal(newer.reviews.find(r => r.id === old)!.status, "superseded");
  assert.throws(() => run(newer, { type: "decide", reviewId: old, decision: "approve", note: "Act on stale recommendation" }), /no longer pending/);
});
test("human approval records a recovery plan; only a follow-up observation demonstrates recovery", () => {
  const pending = run(workspace(), actual()).state;
  const action = run(pending, { type: "decide", reviewId: pending.reviews[0].id, decision: "approve", note: "Approve the recovery plan" }).state;
  assert.equal(action.observations[0].value, 50);
  assert.equal(action.reviews[0].status, "approved");
  const smallChange = run(action, actual(48)).state;
  assert.equal(smallChange.reviews[0].status, "approved");
  assert.equal(smallChange.reviews.length, 1);
  const recovered = run(action, actual(10)).state;
  assert.equal(recovered.reviews[0].status, "resolved");
  assert.equal(recovered.notifications.find(n => n.reviewId === action.reviews[0].id)!.status, "completed");
});
test("returns and deferrals preserve decisions and can be explicitly resumed", () => {
  for (const decision of ["return", "defer"] as const) {
    const pending = run(workspace(), actual()).state, reviewId = pending.reviews[0].id;
    const decided = run(pending, { type: "decide", reviewId, decision, note: "Need additional recovery context" }).state;
    const resumed = run(decided, { type: "resume", reviewId, note: "Additional evidence is attached" }).state;
    assert.equal(resumed.reviews[0].status, "pending");
    assert.equal(resumed.reviews[0].decisions.length, 2);
  }
});
test("baseline amendments need an independent administrator and preserve original approvals", () => {
  const original = record(), state = workspace();
  const proposed = run(state, { type: "amendment", caseId: original.caseId, investment: 120000, financials: original.intake.financials,
    measures: [{ ...original.intake.measures[0], target: -10 }], note: "Extend the target with evidence" }).state;
  assert.deepEqual(proposed.baselines[0].intake, original.intake);
  const reviewId = proposed.reviews[0].id;
  assert.throws(() => run(proposed, { type: "decide", reviewId, decision: "approve", note: "Approve my own proposed change" }, { ...owner, role: "admin" }), /independent/);
  const approved = run(proposed, { type: "decide", reviewId, decision: "approve", note: "Independent finance review complete" }, finance);
  assert.equal(approved.state.baselines.length, 2);
  assert.equal(approved.record!.intake.investment, 120000);
  assert.equal(approved.record!.revision, 2);
  assert.deepEqual(approved.record!.decisions, original.decisions);
  assert.equal(approved.state.baselines[0].intake.investment, 100000);
});
test("amendments cannot replace source actuals or remap measurement identities", () => {
  const r = record();
  const command = { type: "amendment" as const, caseId: r.caseId, investment: 120000, financials: r.intake.financials,
    measures: [{ ...r.intake.measures[0], current: 500 }], note: "Attempt to change actuals" };
  assert.throws(() => run(workspace(), command), /actuals unchanged/);
  assert.throws(() => run(workspace(), { ...command, measures: [{ ...r.intake.measures[0], id: "other" }] }), /measurement IDs/);
});
test("project delivery completion is independent of explicitly closing and reopening value measurement", () => {
  const state = workspace();
  const closed = run(state, { type: "close", caseId: "case-1", note: "Outcome review completed by owner" }).state;
  assert.equal(closed.closedCases["case-1"].actor, owner.id);
  assert.throws(() => run(closed, actual()), /Reopen/);
  const reopened = run(closed, { type: "reopen", caseId: "case-1", note: "Continue post-delivery measurement" }).state;
  assert.equal(run(reopened, actual()).state.observations.length, 1);
  assert.throws(() => run(run(state, actual()).state, { type: "close", caseId: "case-1", note: "Close with outstanding actions" }), /outstanding/);
});
test("frozen gate packets accept a company Admin or CFO, including the same Admin who sponsored the case", () => {
  const r = record(); r.stage = "investment-ready";
  const state = workspace(); synchronizeValueCase(state, r, now);
  const review = state.reviews[0];
  assert.equal(review.kind, "investment");
  assert.throws(() => run(state, { type: "assign", caseId: r.caseId, gate: "investment", reviewerId: owner.id,
    dueAt: "2026-11-01T12:00:00.000Z", note: "Assign reviewer for decision" }, owner, r), /company administrator or CFO/);
  const sameAdmin = applyValueOperation(state, { id: randomUUID(), expectedVersion: state.version, command: {
    type: "assign", caseId: r.caseId, gate: "investment", reviewerId: owner.id,
    dueAt: "2026-11-01T12:00:00.000Z", note: "Assign same Admin to approve the demo case",
  } }, { id: owner.id, role: "admin" }, { record: r, now, reviewers: [{ id: owner.id, role: "admin" }, { id: finance.id, role: "admin" }] });
  assert.equal(sameAdmin.state.reviews[0].recipient, owner.id);
  const assigned = run(state, { type: "assign", caseId: r.caseId, gate: "investment", reviewerId: finance.id,
    dueAt: "2026-11-01T12:00:00.000Z", note: "Assign finance decision reviewer" }, owner, r).state;
  assert.equal(assigned.reviews[0].recipient, finance.id);
  const newer = { ...structuredClone(r), version: r.version + 1 };
  synchronizeValueCase(assigned, newer, now);
  assert.equal(assigned.reviews.find(x => x.id === review.id)!.status, "superseded");
  assert.deepEqual(assigned.reviews[0].snapshot, r.intake);
});
test("investment gate decisions synchronize notifications and immutable snapshots once", () => {
  const r = record(); r.stage = "investment-ready";
  const state = workspace(); synchronizeValueCase(state, r, now);
  const review = state.reviews[0];
  r.decisions.unshift({ ...r.decisions[0], id: review.id, notes: "Reviewed and approved investment" }); r.stage = "converted"; r.version++;
  synchronizeValueCase(state, r, now); synchronizeValueCase(state, r, now);
  assert.equal(review.status, "approved");
  assert.equal(review.decisions.length, 1);
  assert.equal(state.notifications.find(n => n.id === review.id)!.status, "completed");
});
test("skill revisions are immutable, tested exactly, activated by admins, and rollback does not relabel old events", () => {
  let state = workspace();
  state = run(state, draft(state)).state;
  assert.equal(state.skills[0].source, "Allianz ECC Skills Library");
  assert.match(state.skills[0].contentHash || "", /^[a-f0-9]{64}$/);
  assert.match(state.skills[0].eccSourceFile || "", /content_sha256: "[a-f0-9]{64}"/);
  assert.equal(JSON.parse(JSON.stringify(state.skills[0])).eccSourceFile, state.skills[0].eccSourceFile);
  const versionId = state.skills[0].id;
  assert.equal(versionId, "benefit-assurance:2");
  assert.throws(() => run(state, { type: "activate-skill", versionId, note: "Activate the new version" }, finance), /fixtures/);
  state = run(state, { type: "test-skill", versionId }).state;
  assert.equal(state.tests[0].passed, true);
  assert.throws(() => run(state, { type: "activate-skill", versionId, note: "Activate the new version" }), /administrator/);
  state = run(state, { type: "review-skill", versionId, note: "Review the exact tested revision" }, finance).state;
  state = run(state, { type: "activate-skill", versionId, note: "Activate the tested revision" }, finance).state;
  // Existing case remains explicitly pinned to its original version.
  state = run(state, actual()).state;
  assert.ok(state.events[0].skillVersionIds.includes("benefit-assurance:1"));
  state = run(state, { type: "test-skill", versionId: "benefit-assurance:1" }).state;
  state = run(state, { type: "review-skill", versionId: "benefit-assurance:1", note: "Review the tested prior controls" }, finance).state;
  state = run(state, { type: "activate-skill", versionId: "benefit-assurance:1", note: "Roll back to tested prior controls" }, finance).state;
  assert.equal(state.activeSkills["benefit-assurance"], "benefit-assurance:1");
  assert.equal(state.skillHistory.filter(e => e.type === "activate").length, 2);
});
test("failed fixtures block activation and multi-skill bundles enforce scope and dependencies", () => {
  let state = workspace(), command = draft(state, "custom-assurance");
  state = run(state, { ...command, fixtures: command.fixtures.map(f => ({ ...f, material: !f.material })) }).state;
  state = run(state, { type: "test-skill", versionId: state.skills[0].id }).state;
  assert.equal(state.tests[0].passed, false);
  assert.throws(() => run(state, { type: "activate-skill", versionId: state.skills[0].id, note: "Activate a failed test" }, finance), /fixtures/);
  assert.throws(() => run(state, { type: "attach", caseId: "case-1", versionIds: [state.skills[0].id], note: "Attach untested skills" }), /active skill/);
  const good = run(state, { type: "attach", caseId: "case-1", versionIds: ["benefit-assurance:1", "policy-review:1"], note: "Combine value and policy expertise" });
  assert.equal(good.state.attachments["case-1"].length, 2);
  assert.throws(() => run(state, { type: "attach", caseId: "case-1", versionIds: ["opportunity-discovery:1"], note: "Remove measurement coverage" }), /measurement skill/);
});
test("phase-specific skills cannot be attached across opportunity and Business Case stages", () => {
  const state = workspace();
  const source = state.skills[0];
  const businessCaseSkill = {
    ...source, id: "business-case-governance:1", skillId: "business-case-governance",
    version: 1, skillKind: "business-case" as const, dependencies: [], triggers: ["measurement" as const],
  };
  state.skills.unshift(businessCaseSkill);
  state.activeSkills[businessCaseSkill.skillId] = businessCaseSkill.id;

  const opportunity = record();
  opportunity.intake = { ...opportunity.intake, entryPoint: "opportunity" };
  opportunity.stage = "draft";
  opportunity.decisions = [];
  assert.throws(() => run(state, {
    type: "attach", caseId: opportunity.caseId, versionIds: [businessCaseSkill.id],
    note: "Attach a phase-limited Business Case skill",
  }, owner, opportunity), /Business Case skills can only be attached/);

  const directCase = record();
  directCase.caseId = "direct-case";
  directCase.intake = { ...directCase.intake, entryPoint: "business-case" };
  const attached = run(state, {
    type: "attach", caseId: directCase.caseId, versionIds: [businessCaseSkill.id],
    note: "Attach skill to direct Business Case",
  }, owner, directCase);
  assert.deepEqual(attached.state.attachments[directCase.caseId], [businessCaseSkill.id]);
});
test("pre-approval skill attachment revises the assessment without reconstructing old authority", () => {
  const r = record(); r.stage = "assessment-approved";
  const out = run(workspace(), { type: "attach", caseId: r.caseId, versionIds: ["benefit-assurance:1", "policy-review:1"],
    note: "Apply policy expertise before investment" }, owner, r);
  assert.equal(out.record!.stage, "draft");
  assert.equal(out.record!.revision, 2);
  assert.equal(out.record!.intake.skillBundle.length, 2);
  assert.deepEqual(out.record!.decisions, r.decisions);
});
test("notification read receipts are per actor and do not resolve a waiting decision", () => {
  const state = run(workspace(), actual()).state, notificationId = state.notifications[0].id;
  const read = run(state, { type: "read", notificationId }, { id: "viewer", role: "viewer" }).state;
  assert.deepEqual(read.notifications[0].readBy, ["viewer"]);
  assert.equal(read.notifications[0].status, "waiting");
});
test("monitoring cards show the newest actual, not the oldest entry in reverse-chronological history", () => {
  const first = run(workspace(), actual(50)).state;
  const second = run(first, { ...actual(40), observedAt: "2026-10-20T12:00:30.000Z" } as ValueOperationsCommand).state;
  assert.equal(latestValueObservations(second.observations, "case-1").get("effort")?.value, 40);
  assert.equal(latestValueObservations([...second.observations].reverse(), "case-1").get("effort")?.value, 40);
  assert.equal(latestValueObservations(second.observations, "other-case").size, 0);
});
test("returned and rejected amendments preserve their proposals and decisions without changing the baseline", () => {
  for (const decision of ["return", "reject"] as const) {
    const r = record(), original = workspace();
    const pending = run(original, { type: "amendment", caseId: r.caseId, investment: 120000, financials: r.intake.financials,
      measures: [{ ...r.intake.measures[0], target: -10 }], note: "Propose a revised target" }).state;
    const frozen = structuredClone(pending.reviews[0]);
    const result = run(pending, { type: "decide", reviewId: frozen.id, decision, note: "Independent finance decision" }, finance);
    assert.deepEqual(result.state.baselines, original.baselines);
    assert.deepEqual(result.record, r);
    assert.deepEqual(result.state.reviews[0].snapshot, frozen.snapshot);
    assert.deepEqual(result.state.reviews[0].payload, frozen.payload);
    assert.equal(result.state.reviews[0].decisions[0].decision, decision);
    assert.equal(result.state.reviews[0].decisions[0].actor, finance.id);
  }
});
test("a stale amendment cannot be approved but can still be returned for a fresh submission", () => {
  const r = record();
  const pending = run(workspace(), { type: "amendment", caseId: r.caseId, investment: 120000, financials: r.intake.financials,
    measures: [{ ...r.intake.measures[0], target: -10 }], note: "Propose a revised target" }).state;
  const changed = { ...r, version: r.version + 1 }, reviewId = pending.reviews[0].id;
  assert.throws(() => run(pending, { type: "decide", reviewId, decision: "approve", note: "Approve stale context" }, finance, changed), /case changed/);
  const returned = run(pending, { type: "decide", reviewId, decision: "return", note: "Please submit a fresh amendment" }, finance, changed);
  assert.equal(returned.state.reviews[0].status, "returned");
  assert.equal(returned.state.baselines.length, 1);
});
test("commands and review decisions cannot be applied to a different case in the same tenant", () => {
  assert.throws(() => run(workspace(), { ...actual(), caseId: "other-case" } as ValueOperationsCommand), /does not belong/);
  const pending = run(workspace(), actual()).state;
  assert.throws(() => run(pending, { type: "decide", reviewId: pending.reviews[0].id, decision: "approve",
    note: "Attempt a different case decision" }, owner, { ...record(), caseId: "other-case" }), /does not belong/);
});
test("executive approval opens funding review but does not itself approve investment or create a project", () => {
  const lifecycle = structuredClone(record());
  lifecycle.stage = "executive-review";
  lifecycle.projectId = null;
  lifecycle.version = 7;
  lifecycle.decisions = [];
  const state = createValueOperations(lifecycle.configId);
  synchronizeValueCase(state, lifecycle, now);
  const executiveReview = state.reviews.find(item => item.caseId === lifecycle.caseId && item.kind === "executive");
  assert.ok(executiveReview);
  assert.equal(executiveReview?.status, "pending");
  assert.equal(executiveReview?.recipientRole, "admin");
  assert.equal(state.reviews.some(item => item.caseId === lifecycle.caseId && item.kind === "investment"), false);

  const executiveApproved = structuredClone(lifecycle);
  executiveApproved.stage = "investment-ready";
  executiveApproved.version++;
  executiveApproved.decisions.unshift({
    id: "executive-approval", reviewId: executiveReview!.id, gate: "executive", decision: "approve",
    actorId: "admin", actorRole: "admin", notes: "Executive approved the case for funding review.",
    at: now, revision: executiveApproved.revision, snapshot: structuredClone(executiveApproved.intake),
  });
  synchronizeValueCase(state, executiveApproved, now);
  assert.equal(state.reviews.find(item => item.id === executiveReview!.id)?.status, "approved");
  assert.equal(state.reviews.some(item => item.caseId === lifecycle.caseId && item.kind === "investment" && item.status === "pending"), true);
  assert.equal(executiveApproved.projectId, null);
  assert.equal(state.baselines.some(item => item.caseId === lifecycle.caseId), false);
});
test("production inbox keeps executive review read-only until its authority is configured", () => {
  const lifecycle = structuredClone(record());
  lifecycle.stage = "executive-review";
  lifecycle.version = 7;
  lifecycle.decisions = [];
  const state = createValueOperations(lifecycle.configId);
  synchronizeValueCase(state, lifecycle, now);
  const html = inboxHtml(inboxReply(state, lifecycle, finance));
  assert.match(html, /Executive approval authority has not been configured/);
  assert.doesNotMatch(html, /Assign reviewer|Executive approve with comments|Reject with comments/);
});
test("owner-authorized Admin demo exposes the formal executive approve and reject actions", () => {
  const lifecycle = structuredClone(record());
  lifecycle.stage = "executive-review";
  lifecycle.version = 7;
  lifecycle.decisions = [];
  const state = createValueOperations(lifecycle.configId);
  synchronizeValueCase(state, lifecycle, now);
  const html = inboxHtml({ ...inboxReply(state, lifecycle, finance), demoPersonaModeEnabled: true });
  assert.match(html, /Executive decision boundary/);
  assert.match(html, /Executive approve with comments/);
  assert.match(html, /Reject with comments/);
});
