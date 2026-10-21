import test from "node:test";
import assert from "node:assert/strict";
import { discoveryModelSchema, discoveryOutputSchema } from "../shared/businessCaseDiscovery";

test("discovery transport omits unsupported array bounds while local acceptance preserves them", () => {
  const response = {
    summary: "Review service scope, cost assumptions and quality controls.",
    questions: Array.from({ length: 9 }, () => ({ question: "What operating baseline is being used?", required: true })),
  };
  assert.equal(discoveryModelSchema.safeParse(response).success, true);
  assert.equal(discoveryOutputSchema.safeParse(response).success, false);
  response.questions.pop();
  assert.equal(discoveryOutputSchema.safeParse(response).success, true);
});
test("empty/oversized model text cannot bypass local validation and required flags stay explicit", () => {
  for (const summary of ["", "x".repeat(2001)]) {
    const response = { summary, questions: [] };
    assert.equal(discoveryModelSchema.safeParse(response).success, true);
    assert.equal(discoveryOutputSchema.safeParse(response).success, false);
  }
  const response = { summary: "Review the operating baseline.", questions: [{ question: "short", required: true }] };
  assert.equal(discoveryModelSchema.safeParse(response).success, true);
  assert.equal(discoveryOutputSchema.safeParse(response).success, false);
  assert.equal(discoveryModelSchema.safeParse({ ...response, questions: [{ question: "What baseline supports this?" }] }).success, false);
});
test("accepted discovery text is trimmed and neither contract accepts invented output fields", () => {
  const response = { summary: "  Review the operating baseline.  ", questions: [{ question: "  What baseline supports this?  ", required: true }] };
  const validated = discoveryOutputSchema.parse(discoveryModelSchema.parse(response));
  assert.equal(validated.summary, "Review the operating baseline.");
  assert.equal(validated.questions[0].question, "What baseline supports this?");
  assert.equal(discoveryModelSchema.safeParse({ ...response, approved: true }).success, false);
  assert.equal(discoveryOutputSchema.safeParse({ ...response, approved: true }).success, false);
});
