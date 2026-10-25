import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLIANZ_ASANA_INTAKE_PROJECT_GID, ASANA_OPPORTUNITY_TEMPLATE_GID,
  ASANA_OPPORTUNITY_BLOCK_START, ASANA_OPPORTUNITY_BLOCK_END,
  asanaOpportunityTemplateNotes, parseAsanaProjectOpportunity, asanaOpportunityMissingFields,
  formatAsanaProjectOpportunityBlock, replaceAsanaProjectOpportunityBlock,
} from "../shared/asanaProjectOpportunity";
import { createAsanaIntakeReader, validateAsanaOpportunitySource } from "../server/asanaOpportunityIntake";

function notes(investment = "250k EUR", type = "efficiency") {
  return `${ASANA_OPPORTUNITY_BLOCK_START}\nBusiness segment: Segment A\nOpportunity type: ${type}\nRegulatory: no\nDescription:\nImprove the service handoff process.\nRequested investment: ${investment}\nSource documents:\n- https://example.org/evidence.xlsx\n${ASANA_OPPORTUNITY_BLOCK_END}`;
}
function response(data: unknown) { return { ok: true, status: 200, json: async () => ({ data }) }; }
function reader(options: { private?: boolean; member?: boolean; template?: boolean; changed?: boolean } = {}) {
  const requests: string[] = [];
  const gid = options.template ? ASANA_OPPORTUNITY_TEMPLATE_GID : "1234567890";
  const client = createAsanaIntakeReader(async path => {
    requests.push(path);
    if (path.startsWith("/api/1.0/projects/") && !path.includes("/tasks?")) return response({
      gid: ALLIANZ_ASANA_INTAKE_PROJECT_GID, name: "Allianz Project Opportunity Intake",
      privacy_setting: options.private === false ? "public_to_workspace" : "private",
    });
    if (path.includes("/attachments?")) return response([{ gid: "9876543210", name: "Plan.xlsx", view_url: "https://app.asana.com/attachment" }]);
    if (path.includes("/stories?")) return response([
      { gid: "9000000001", type: "comment", text: "Please clarify the baseline.", created_by: { gid: "7000000001" } },
      { gid: "9000000002", type: "system", text: "Task renamed" },
    ]);
    const task = { gid, name: "Service handoff", notes: notes(), modified_at: options.changed ? "2026-10-26" : "2026-10-25",
      projects: [{ gid: options.member === false ? "another-project" : ALLIANZ_ASANA_INTAKE_PROJECT_GID }],
      created_by: { gid: "7000000002" }, permalink_url: "https://app.asana.com/task" };
    return response(path.includes("/projects/") ? [task] : task);
  });
  return { client, requests, gid };
}
test("template uses parseable fields without requiring paid Asana custom fields", () => {
  const template = asanaOpportunityTemplateNotes(["Segment A", "Segment B"]);
  assert.match(template, /Segment A; Segment B/);
  const parsed = parseAsanaProjectOpportunity({ name: "Template", notes: template })!;
  assert.ok(parsed);
  assert.deepEqual(asanaOpportunityMissingFields(parsed), ["description", "business segment", "opportunity type", "regulatory answer"]);
});
test("structured fields round trip, preserve outside notes, and retain optional source links", () => {
  const parsed = parseAsanaProjectOpportunity({ name: "Service handoff", notes: notes() })!;
  assert.equal(parsed.investment, 250_000);
  assert.equal(parsed.documents[0].url, "https://example.org/evidence.xlsx");
  assert.deepEqual(asanaOpportunityMissingFields(parsed), []);
  const block = formatAsanaProjectOpportunityBlock(parsed, { recordId: "case-1", stage: "opportunity", revision: 3 });
  const replaced = replaceAsanaProjectOpportunityBlock(`Outside context\n\n${notes()}\n\nKeep discussion`, block);
  assert.match(replaced, /^Outside context/);
  assert.match(replaced, /Keep discussion$/);
  assert.equal(parseAsanaProjectOpportunity({ name: parsed.name, notes: replaced })!.recordId, "case-1");
});
test("optional investment can be blank but foreign currencies and prototype-name types cannot be accepted", () => {
  assert.deepEqual(asanaOpportunityMissingFields(parseAsanaProjectOpportunity({ name: "Valid title", notes: notes("") })!), []);
  for (const amount of ["$250", "£250", "250 USD", "250 GBP", "undecided", "1.234,56 EUR", "1,500 EUR", "1.234 EUR"]) {
    const parsed = parseAsanaProjectOpportunity({ name: "Valid title", notes: notes(amount) })!;
    assert.equal(parsed.investment, null);
    assert.match(asanaOpportunityMissingFields(parsed).join(), /EUR/);
  }
  for (const type of ["toString", "__proto__", "constructor", "other"]) {
    assert.equal(parseAsanaProjectOpportunity({ name: "Valid title", notes: notes("", type) })!.opportunityType, null);
  }
});
test("private intake retains source creator, original notes, attachments and contributor comments", async () => {
  const { client, gid } = reader();
  const source = await client.source(gid);
  assert.equal(source.createdBy?.gid, "7000000002");
  assert.equal(source.attachments[0].name, "Plan.xlsx");
  assert.equal(source.discussion.length, 1);
  assert.equal(source.discussion[0].text, "Please clarify the baseline.");
  assert.equal(source.sourceNotes, notes());
  assert.equal(source.fingerprint.length, 64);
  assert.equal(source.fields?.recordId, "");
  validateAsanaOpportunitySource(source, source.fingerprint, ["Segment A"], "EUR");
});
test("public project and tasks belonging elsewhere fail before reading source discussions", async () => {
  const publicReader = reader({ private: false });
  await assert.rejects(publicReader.client.list(), /not private/);
  assert.equal(publicReader.requests.length, 1);
  const other = reader({ member: false });
  await assert.rejects(other.client.source(other.gid), /not in the approved/);
  assert.equal(other.requests.some(path => path.includes("/stories?")), false);
});
test("the template is not a submission and unknown/multiple segment matches cannot be guessed", async () => {
  const template = reader({ template: true });
  await assert.rejects(template.client.source(template.gid), /template itself/);
  const { client, gid } = reader();
  const source = await client.source(gid);
  assert.throws(() => validateAsanaOpportunitySource(source, source.fingerprint, ["Different Segment"], "EUR"), /exact current/);
  assert.throws(() => validateAsanaOpportunitySource(source, source.fingerprint, ["Segment A", "segment a"], "EUR"), /exact current/);
  assert.throws(() => validateAsanaOpportunitySource(source, source.fingerprint, ["Segment A"], "USD"), /EUR/);
});
test("material source changes require a fresh review rather than overwriting the preview", async () => {
  const original = reader(), changed = reader({ changed: true });
  const source = await original.client.source(original.gid);
  const newer = await changed.client.source(changed.gid);
  assert.notEqual(source.fingerprint, newer.fingerprint);
  assert.throws(() => validateAsanaOpportunitySource(newer, source.fingerprint, ["Segment A"], "EUR"), /changed/);
});
test("intake list returns provenance without deriving formal stage from editable Asana metadata", async () => {
  const { client } = reader();
  const result = await client.list();
  assert.equal(result.tasks.length, 1);
  assert.equal(result.tasks[0].isTemplate, false);
  assert.equal("lifecycle" in result.tasks[0], false);
  assert.equal("approved" in result.tasks[0], false);
});
