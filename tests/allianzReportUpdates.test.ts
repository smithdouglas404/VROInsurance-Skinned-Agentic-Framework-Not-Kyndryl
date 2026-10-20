import test from "node:test";
import assert from "node:assert/strict";
import { buildReportUpdatePreview } from "../server/allianzReportUpdateStore";
import { buildAllianzReportOkrRows, buildAllianzReportContributions, ALLIANZ_REPORT_CONFIG_ID } from "../server/allianzReportOkrs";
import { reportUpdateDraftSchema, type ReportUpdateDraft } from "../shared/allianzReportUpdates";

const row = buildAllianzReportOkrRows()[0], source = row.results[0];
const draft: ReportUpdateDraft = { sourceKeyResultId: source.id, year: 2026, quarter: 1, kind: "actual", current: 4.2, target: 4,
  baseline: 3.9, baselinePeriod: "FY2025 Q1", asOfDate: "2026-03-31", sourceUrls: ["https://example.test/q1-results.pdf"],
  notes: "Owner-entered quarterly result and comparable baseline" };
test("quarterly updates create distinct period records and leave original annual results unchanged", () => {
  const before = structuredClone(row), result = buildReportUpdatePreview(draft, source, row.objective, null);
  assert.deepEqual(row, before);
  assert.notEqual(result.next.id, source.id);
  assert.equal(result.next.currentValue, "4.2");
  assert.equal(result.source.currentValue, "17.4");
  assert.equal(result.next.progress, "100");
  assert.equal(result.objective.fiscalYear, "2026 Q1");
  assert.equal(result.next.lastMeasuredDate, "2026-03-31");
});
test("guidance stays target-only and cannot overwrite a measured result", () => {
  const actual = buildReportUpdatePreview(draft, source, row.objective, null);
  const guidance = buildReportUpdatePreview({ ...draft, kind: "guidance", current: null, target: 4.5 }, source, row.objective, null);
  assert.notEqual(guidance.next.id, actual.next.id);
  assert.equal(guidance.next.currentValue, null);
  assert.equal(guidance.next.lastMeasuredDate, null);
  assert.equal(guidance.next.targetValue, "4.5");
  assert.equal(guidance.next.progress, "0");
  assert.throws(() => reportUpdateDraftSchema.parse({ ...draft, kind: "guidance" }), /cannot contain an actual/);
});
test("period, baseline comparison, evidence URL and actual-date validation reject mismatches", () => {
  for (const invalid of [
    { ...draft, asOfDate: "2026-06-30" }, { ...draft, asOfDate: "2026-02-30" },
    { ...draft, baselinePeriod: "FY2025" }, { ...draft, baselinePeriod: "FY2025 Q4" },
    { ...draft, baselinePeriod: "FY2027 Q1" }, { ...draft, sourceUrls: ["javascript:alert(1)"] },
    { ...draft, current: null }, { ...draft, target: Infinity },
  ]) assert.throws(() => reportUpdateDraftSchema.parse(invalid));
  assert.throws(() => buildReportUpdatePreview({ ...draft, year: 2027, asOfDate: "2027-03-31" }, source, row.objective, null), /future/);
});
test("previews fingerprint original and destination edits and retain all source references", () => {
  const initial = buildReportUpdatePreview(draft, source, row.objective, null);
  assert.notEqual(buildReportUpdatePreview(draft, { ...source, currentValue: "18" }, row.objective, null).hash, initial.hash);
  const replacement = buildReportUpdatePreview(draft, source, row.objective, { ...initial.next, currentValue: "3.5" });
  assert.notEqual(replacement.hash, initial.hash);
  assert.equal(replacement.before!.currentValue, "3.5");
  const extra = buildReportUpdatePreview({ ...draft, sourceUrls: [...draft.sourceUrls, "https://example.test/q1-appendix"] }, source, row.objective, null);
  assert.equal(extra.draft.sourceUrls.length, 2);
  assert.equal(extra.next.dataSourceUrl, draft.sourceUrls[0]);
  const reorderedSource = Object.fromEntries(Object.entries(source).reverse()) as typeof source;
  assert.equal(buildReportUpdatePreview(draft, reorderedSource, row.objective, null).hash, initial.hash);
});
test("directional target attainment honors lower-is-better ratio measures", () => {
  const underwriting = buildAllianzReportOkrRows().find(r => r.objective.id.endsWith("-underwriting"))!;
  const result = buildReportUpdatePreview({ ...draft, sourceKeyResultId: underwriting.results[0].id, current: 95, target: 90 },
    underwriting.results[0], underwriting.objective, null);
  assert.equal(result.direction, "lower");
  assert.equal(result.next.progress, "95");
});
test("foreign companies, unknown source measures and mismatched destination records are refused", () => {
  assert.throws(() => buildReportUpdatePreview(draft, { ...source, configId: "foreign" }, row.objective, null), /another company/);
  assert.throws(() => buildReportUpdatePreview({ ...draft, sourceKeyResultId: "owner-planning-kr" }, source, row.objective, null), /original Allianz/);
  assert.throws(() => buildReportUpdatePreview(draft, source, row.objective, { ...source, configId: "foreign" }), /does not belong/);
});
test("new quarterly results retain their existing initiative contribution links", () => {
  const preview = buildReportUpdatePreview(draft, source, row.objective, null);
  const project = { id: `${ALLIANZ_REPORT_CONFIG_ID}-modeled-work-direct-policy-self-service`, configId: ALLIANZ_REPORT_CONFIG_ID,
    name: "Existing initiative", status: "active", divisionId: null, valueStreamId: null };
  const links = buildAllianzReportContributions(ALLIANZ_REPORT_CONFIG_ID, [project], [], [{ ...preview.objective, keyResults: [preview.next] }]);
  assert.equal(links.length, 1);
  assert.equal(links[0].currentValue, "4.2");
  assert.equal(links[0].fiscalYear, "2026 Q1");
});
