import test from "node:test";
import assert from "node:assert/strict";
import {
  OPPORTUNITY_GATEKEEPER_OUTPUT_VERSION,
  OPPORTUNITY_GATEKEEPER_SKILL_ID,
  opportunityGatekeeperModelSchema,
  opportunityGatekeeperOutputSchema,
} from "../shared/opportunityGatekeeper";
import { skillIds } from "../shared/vroPortfolio";

// A complete, valid advisory output used as the baseline for boundary cases.
const validOutput = () => ({
  schemaVersion: OPPORTUNITY_GATEKEEPER_OUTPUT_VERSION,
  authority: "advisory-only" as const,
  summary: "All required fields answered; one possible duplicate flagged for human review.",
  requiredFieldStates: [
    { field: "opportunityTitle", state: "present", evidence: ["item:13402890028/title"] },
    { field: "basicDescription", state: "present", evidence: ["item:13402890028/long_text"] },
    { field: "businessSegment", state: "unknown", evidence: ["item:13402890028/segment=Not sure yet"] },
    { field: "opportunityType", state: "present", evidence: ["item:13402890028/type=Efficiency"] },
  ],
  uncertainties: ["Line of Business 'Underwriting' is inconsistent with the claims-automation title."],
  followUpQuestions: [
    { question: "What is the indicative annual value and reporting period?", required: false },
  ],
  duplicateCandidates: [
    {
      duplicateCandidateId: "13383652858",
      title: "Claims document intake and triage",
      rationale: "Topical overlap on claims intake; likely not a true duplicate of a synthetic test item.",
      coverageLimit: "Compared item names on Intake and WorkForm Responses boards only; descriptions not deep-matched.",
      reviewState: "needs_human_review" as const,
      sourceReferences: ["board:18437064618/item:13383652858"],
    },
  ],
  strategicFit: {
    score: 1,
    evidence: ["item:13402890028/description states 'synthetic test, Not real'"],
    rationale: "No strategic, regulatory, value or KPI evidence supplied; description self-identifies as a test.",
  },
});

test("the gatekeeper skill is registered in the existing versioned VRO skills system", () => {
  assert.ok(skillIds.includes(OPPORTUNITY_GATEKEEPER_SKILL_ID));
});

test("a complete advisory output is accepted", () => {
  assert.equal(opportunityGatekeeperOutputSchema.safeParse(validOutput()).success, true);
});

test("required-field state accepts an explicit 'unknown' (Not sure yet is an answer, not a blank)", () => {
  const out = validOutput();
  out.requiredFieldStates[2].state = "unknown";
  assert.equal(opportunityGatekeeperOutputSchema.safeParse(out).success, true);
});

test("BOUNDARY: an output that tries to change Stage Status is rejected (no auto-reject / no stage change)", () => {
  const out = { ...validOutput(), stageStatus: "Rejected/Duplicate" };
  assert.equal(opportunityGatekeeperOutputSchema.safeParse(out).success, false);
});

test("BOUNDARY: an output that tries to advance the lifecycle is rejected (no auto-advance on score >= 3)", () => {
  const out = { ...validOutput(), advanceToStage: "Business Case Under Review" };
  out.strategicFit = { score: 4, evidence: ["item:x/driver"], rationale: "High combined-ratio impact." };
  assert.equal(opportunityGatekeeperOutputSchema.safeParse(out).success, false);
});

test("BOUNDARY: an output that tries to approve/reject the opportunity is rejected", () => {
  for (const extra of [{ decision: "approved" }, { approved: true }, { rejected: true }]) {
    assert.equal(opportunityGatekeeperOutputSchema.safeParse({ ...validOutput(), ...extra }).success, false);
  }
});

test("BOUNDARY: an output that tries to change funding / project / graph / source-record state is rejected", () => {
  for (const extra of [
    { funding: 1_000_000 },
    { realizedFinancialValue: 500_000 },
    { projectId: "proj-1" },
    { graphProjection: { status: "projected" } },
    { sourceRecordUpdate: { boardId: "18437272176" } },
  ]) {
    assert.equal(opportunityGatekeeperOutputSchema.safeParse({ ...validOutput(), ...extra }).success, false);
  }
});

test("BOUNDARY: a duplicate candidate can only be flagged for human review, never rejected/merged/confirmed", () => {
  for (const reviewState of ["rejected", "merged", "confirmed", "deleted"]) {
    const out = validOutput();
    (out.duplicateCandidates[0] as { reviewState: string }).reviewState = reviewState;
    assert.equal(opportunityGatekeeperOutputSchema.safeParse(out).success, false);
  }
});

test("a duplicate candidate missing its ID is rejected (candidates must be openable for human review)", () => {
  const out = validOutput();
  delete (out.duplicateCandidates[0] as { duplicateCandidateId?: string }).duplicateCandidateId;
  assert.equal(opportunityGatekeeperOutputSchema.safeParse(out).success, false);
});

test("a 1–5 strategic-fit score requires evidence", () => {
  const out = validOutput();
  out.strategicFit = { score: 3, evidence: [], rationale: "Operational efficiency." };
  assert.equal(opportunityGatekeeperOutputSchema.safeParse(out).success, false);
});

test("no score is valid when evidence is insufficient", () => {
  const out = validOutput();
  out.strategicFit = { score: null, evidence: [], rationale: "Insufficient evidence to score strategic fit." };
  assert.equal(opportunityGatekeeperOutputSchema.safeParse(out).success, true);
});

test("a strategic-fit score outside 1–5 is rejected", () => {
  for (const score of [0, 6, 3.5]) {
    const out = validOutput();
    out.strategicFit = { score, evidence: ["item:x/driver"], rationale: "Edge score." };
    assert.equal(opportunityGatekeeperOutputSchema.safeParse(out).success, false);
  }
});

test("the output must declare advisory-only authority and the pinned schema version", () => {
  assert.equal(opportunityGatekeeperOutputSchema.safeParse({ ...validOutput(), authority: "authoritative" }).success, false);
  assert.equal(opportunityGatekeeperOutputSchema.safeParse({ ...validOutput(), schemaVersion: 2 }).success, false);
});

test("duplicate required-field states for the same field are rejected", () => {
  const out = validOutput();
  out.requiredFieldStates.push({ field: "opportunityTitle", state: "missing", evidence: [] });
  assert.equal(opportunityGatekeeperOutputSchema.safeParse(out).success, false);
});

test("all four required fields must have a state", () => {
  const out = validOutput();
  out.requiredFieldStates.pop();
  assert.equal(opportunityGatekeeperOutputSchema.safeParse(out).success, false);
});

test("present and explicitly unknown required fields need source evidence", () => {
  for (const state of ["present", "unknown"] as const) {
    const out = validOutput();
    out.requiredFieldStates[0] = { field: "opportunityTitle", state, evidence: [] };
    assert.equal(opportunityGatekeeperOutputSchema.safeParse(out).success, false);
  }
});

test("transport model schema accepts the shape without array bounds; acceptance schema enforces them", () => {
  const many = validOutput();
  many.duplicateCandidates = Array.from({ length: 40 }, (_, i) => ({
    duplicateCandidateId: `cand-${i}`,
    title: "Possible overlap",
    rationale: "Semantic overlap flagged for a human reviewer to resolve.",
    coverageLimit: "Compared item titles only within the two opportunity boards.",
    reviewState: "needs_human_review" as const,
    sourceReferences: [],
  }));
  assert.equal(opportunityGatekeeperModelSchema.safeParse(many).success, true);
  assert.equal(opportunityGatekeeperOutputSchema.safeParse(many).success, false);
});
