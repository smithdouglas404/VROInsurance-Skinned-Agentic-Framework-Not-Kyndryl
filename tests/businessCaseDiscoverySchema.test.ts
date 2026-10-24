import test from "node:test";
import assert from "node:assert/strict";
import { discoveryModelSchema, discoveryOutputSchema } from "../shared/businessCaseDiscovery";
import { businessCaseSkillRunSchema } from "../shared/businessCaseLifecycle";

const emptyProductDefinition = () => ({
  summary: "",
  inScope: [],
  outOfScope: [],
  requirements: [],
  assumptionsRisksDependencies: [],
  acceptanceCriteria: [],
  openQuestions: [],
});

test("discovery transport omits unsupported array bounds while local acceptance preserves them", () => {
  const response = {
    summary: "Review service scope, cost assumptions and quality controls.",
    questions: Array.from({ length: 9 }, () => ({ question: "What operating baseline is being used?", required: true })),
    findings: [],
    recommendations: [],
    proposedChanges: [],
    productDefinition: emptyProductDefinition(),
  };
  assert.equal(discoveryModelSchema.safeParse(response).success, true);
  assert.equal(discoveryOutputSchema.safeParse(response).success, false);
  response.questions.pop();
  assert.equal(discoveryOutputSchema.safeParse(response).success, true);
});
test("empty/oversized model text cannot bypass local validation and required flags stay explicit", () => {
  for (const summary of ["", "x".repeat(2001)]) {
    const response = { summary, questions: [], findings: [], recommendations: [], proposedChanges: [], productDefinition: emptyProductDefinition() };
    assert.equal(discoveryModelSchema.safeParse(response).success, true);
    assert.equal(discoveryOutputSchema.safeParse(response).success, false);
  }
  const response = { summary: "Review the operating baseline.", questions: [{ question: "short", required: true }], findings: [], recommendations: [], proposedChanges: [], productDefinition: emptyProductDefinition() };
  assert.equal(discoveryModelSchema.safeParse(response).success, true);
  assert.equal(discoveryOutputSchema.safeParse(response).success, false);
  assert.equal(discoveryModelSchema.safeParse({ ...response, questions: [{ question: "What baseline supports this?" }] }).success, false);
});
test("accepted discovery text is trimmed and neither contract accepts invented output fields", () => {
  const response = { summary: "  Review the operating baseline.  ", questions: [{ question: "  What baseline supports this?  ", required: true }], findings: [], recommendations: [], proposedChanges: [], productDefinition: emptyProductDefinition() };
  const validated = discoveryOutputSchema.parse(discoveryModelSchema.parse(response));
  assert.equal(validated.summary, "Review the operating baseline.");
  assert.equal(validated.questions[0].question, "What baseline supports this?");
  assert.equal(discoveryModelSchema.safeParse({ ...response, approved: true }).success, false);
  assert.equal(discoveryOutputSchema.safeParse({ ...response, approved: true }).success, false);
});

test("product definition accepts cited statements and rejects empty or excessive content locally", () => {
  const response = {
    summary: "A planning draft based on the submitted intake.",
    questions: [],
    findings: [],
    recommendations: [],
    proposedChanges: [],
    productDefinition: {
      ...emptyProductDefinition(),
      requirements: [{ statement: "The owner will confirm the service baseline.", sourceReferences: ["Saved opportunity intake"] }],
    },
  };
  assert.equal(discoveryModelSchema.safeParse(response).success, true);
  assert.equal(discoveryOutputSchema.safeParse(response).success, true);
  assert.equal(discoveryOutputSchema.safeParse({
    ...response,
    productDefinition: {
      ...response.productDefinition,
      requirements: [{ statement: "short", sourceReferences: [] }],
    },
  }).success, false);
});

test("a product definition is stored with its pinned skill run and input snapshot", () => {
  const productDefinition = {
    summary: "A planning draft based on the submitted intake.",
    inScope: [],
    outOfScope: [],
    requirements: [{ statement: "Measure the current service baseline.", sourceReferences: ["Saved opportunity intake"] }],
    assumptionsRisksDependencies: [],
    acceptanceCriteria: [],
    openQuestions: ["Who owns the baseline approval?"],
  };
  const run = businessCaseSkillRunSchema.parse({
    id: "planning-run-1",
    skillId: "opportunity-planning",
    skillVersion: "1",
    inputRevision: 3,
    status: "completed",
    at: "2026-10-24T12:00:00.000Z",
    actorId: "editor-1",
    summary: "Product definition created from saved intake.",
    inputSnapshot: { caseId: "case-1", revision: 3, intake: { name: "Service improvement" } },
    controlIds: ["opportunity-planning:1:control:1"],
    toolsInvoked: ["managed-model.generateObject"],
    findings: [],
    recommendations: [],
    proposedChanges: [],
    productDefinition,
    questionIds: [],
  });
  assert.equal(run.productDefinition?.requirements[0].sourceReferences[0], "Saved opportunity intake");
  assert.equal(run.inputRevision, 3);
});
