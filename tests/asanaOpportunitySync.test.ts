import test from "node:test";
import assert from "node:assert/strict";
import { asanaSharedFields, asanaSyncPlan, asanaSyncNotes, applyAsanaPlanningFields, canonicalAsanaValue } from "../shared/asanaOpportunitySync";
import { parseAsanaProjectOpportunity, formatAsanaProjectOpportunityBlock, replaceAsanaProjectOpportunityBlock,
  type AsanaProjectOpportunityFields } from "../shared/asanaProjectOpportunity";
import type { BusinessCaseIntake } from "../shared/businessCaseLifecycle";

const fields: AsanaProjectOpportunityFields = { name: "Opportunity", description: "Assess an operational handoff.",
  segmentName: "Segment A", opportunityType: "efficiency", isRegulatory: false, investment: 50000,
  indicativeReturnEstimate: "", valueRealizationStatement: "", valueMetricIdeas: "",
  documents: [{ title: "Evidence", url: "https://example.org/evidence", note: "VRO-only annotation" }],
  recordId: "case-1", stage: "draft", revision: 1, investmentText: "" };
const base = asanaSharedFields(fields);

test("unchanged planning data and JSONB document key reordering do not echo updates", () => {
  const reordered = JSON.parse(JSON.stringify(base));
  reordered.documents = [{ note: "", url: "https://example.org/evidence", title: "" }];
  assert.equal(asanaSyncPlan(base, base, reordered).action, "settled");
  assert.equal(canonicalAsanaValue(base), canonicalAsanaValue(reordered));
});
test("only VRO planning changes are eligible for outbound synchronization", () => {
  assert.equal(asanaSyncPlan(base, { ...base, description: "Updated by the business owner." }, base).action, "send");
});
test("external changes create review, not automatic VRO writes", () => {
  const plan = asanaSyncPlan(base, base, { ...base, investment: 60000 });
  assert.equal(plan.action, "review");
  assert.deepEqual(plan.remoteChanges, ["investment"]);
  assert.deepEqual(plan.conflicts, []);
});
test("concurrent differing edits require an explicit conflict decision", () => {
  const plan = asanaSyncPlan(base, { ...base, investment: 55000 }, { ...base, investment: 60000 });
  assert.equal(plan.action, "review");
  assert.deepEqual(plan.conflicts, ["investment"]);
});
test("independent changes still require review but are not falsely called same-field conflicts", () => {
  const plan = asanaSyncPlan(base, { ...base, name: "New title" }, { ...base, investment: 60000 });
  assert.equal(plan.action, "review");
  assert.deepEqual(plan.conflicts, []);
});
test("identical edits made in both systems can settle without a duplicate proposal", () => {
  const both = { ...base, investment: 60000 };
  assert.equal(asanaSyncPlan(base, both, both).action, "settled");
});
test("wire formatting preserves unmanaged notes and round-trips all shared fields", () => {
  const notes = replaceAsanaProjectOpportunityBlock("Contributor notes outside the managed block.",
    formatAsanaProjectOpportunityBlock(fields, { recordId: "case-1", stage: "draft", revision: 1 }));
  assert.match(notes, /Contributor notes outside the managed block/);
  const parsed = parseAsanaProjectOpportunity({ name: fields.name, notes })!;
  assert.deepEqual(asanaSharedFields(parsed), base);
});
test("unrepresentable field-heading text is rejected before an outbound write, never silently truncated", () => {
  assert.throws(() => asanaSyncNotes({ ...fields, description: "Problem.\nRegulatory: conflicting field syntax" }, "", 1),
    /cannot be represented safely/);
});
test("applying a proposal copies only approved planning fields and retains document annotations", () => {
  const intake = { name: "Old title", problem: "Initial problem statement.",
    intendedOutcome: "", sponsor: "Owner", businessOwner: "Owner", divisionId: "segment-a",
    portfolioId: null, valueStreamId: null, scope: "", alternatives: "", dependencies: "", risksAndMitigations: "",
    accountingType: "undecided", currency: "EUR", documents: fields.documents,
    primarySkillId: null, primarySkillVersion: null, criteria: [], measures: [], financials: null,
    investment: null, entryPoint: "opportunity", opportunityType: "efficiency", isRegulatory: false } as BusinessCaseIntake;
  const result = applyAsanaPlanningFields(intake, { ...base, investment: 60000,
    stage: "approved", skillBundle: [{ skillId: "unconfirmed" }], currency: "USD" } as any, "segment-b");
  assert.equal(result.investment, 60000);
  assert.equal(result.divisionId, "segment-b");
  assert.equal(result.currency, "EUR");
  assert.deepEqual(result.skillBundle, intake.skillBundle);
  assert.deepEqual(result.measures, intake.measures);
  assert.equal(result.documents[0].note, "VRO-only annotation");
  assert.equal((result as any).stage, undefined);
});
