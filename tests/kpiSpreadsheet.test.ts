import assert from "node:assert/strict";
import { test } from "node:test";
import * as XLSX from "xlsx";
import type { KpiMetricCoverage, KpiProjectCoverage } from "../shared/kpiCoverage";
import {
  createKpiWorkbookTemplate,
  KPI_IMPORT_HEADERS,
  parseKpiWorkbook,
  prepareKpiImportRows,
  type KpiImportRow,
} from "../client/src/lib/kpiSpreadsheet";
import type { EditableProjectKpi } from "../client/src/lib/projectKpiForm";

const projects: KpiProjectCoverage[] = [
  { projectId: "project-a", projectName: "Project A", divisionId: "division-a", divisionName: "Division A", deliveryStatus: "active", directMetricIds: ["owned"], relatedMetricIds: [], measurableMetricIds: [], gaps: [] },
  { projectId: "project-b", projectName: "Project B", divisionId: "division-b", divisionName: "Division B", deliveryStatus: "active", directMetricIds: [], relatedMetricIds: [], measurableMetricIds: [], gaps: [] },
];
const owned: EditableProjectKpi = {
  id: "owned", entryOrigin: "owner_entered", projectId: "project-a", businessUnitId: "division-a", name: "Owned KPI",
  currentValue: "2", targetValue: "3", unit: "count", reportingPeriod: "Q1",
  dataSource: "Verified report", dataSourceUrl: null, improvementDirection: "higher",
};
const coverage: KpiMetricCoverage[] = [{
  metricId: "owned", scope: { type: "project", id: "project-a", name: "Project A" },
  status: "at-risk", statusReason: "", projectLinks: [
    { projectId: "project-a", projectName: "Project A", basis: "direct", reason: "Explicit project ownership" },
    { projectId: "project-b", projectName: "Project B", basis: "related", reason: "Existing related context" },
  ], warnings: [],
}];

function row(overrides: Partial<KpiImportRow> = {}): KpiImportRow {
  return {
    rowNumber: 2, action: "CREATE", id: "", scope: "Project", businessUnitId: "", projectId: "project-a",
    name: "New KPI", currentValue: "0", actualUnavailable: "false", targetValue: "-1.5",
    unit: "count", reportingPeriod: "Q2", dataSource: "Approved register", dataSourceUrl: "",
    improvementDirection: "lower", changeReason: "", ...overrides,
  };
}

function workbook(rows: string[][]) {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), "Project KPIs");
  return XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

test("Excel template is a valid workbook with all supported scopes and no invented KPI values", () => {
  const parsed = XLSX.read(createKpiWorkbookTemplate(), { type: "array" });
  assert.deepEqual(XLSX.utils.sheet_to_json(parsed.Sheets["KPI Records"], { header: 1 })[0], KPI_IMPORT_HEADERS);
  assert.equal(parsed.SheetNames.includes("Instructions"), true);
  assert.equal(XLSX.utils.sheet_to_json(parsed.Sheets["KPI Records"], { header: 1 }).length, 1);
});

test("Excel parser requires the exact template columns and returns project row data", () => {
  const values = [...KPI_IMPORT_HEADERS];
  const workbookData = workbook([values, [
    "CREATE", "", "Project", "", "project-a", "New KPI", "0", "FALSE", "-1.5", "count",
    "Q2", "Approved register", "", "lower", "",
  ]]);
  const parsed = parseKpiWorkbook(workbookData);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].rowNumber, 2);
  assert.equal(parsed[0].projectId, "project-a");
  assert.equal(parsed[0].targetValue, "-1.5");
  assert.throws(() => parseKpiWorkbook(workbook([["Action", "KPI ID"], ["CREATE", ""]])), /provided template/);
});

test("preview validates create/update conflicts and retains existing project assignment and links", () => {
  const updates = prepareKpiImportRows([
    row({ action: "UPDATE", id: "owned", projectId: "project-a", name: "Corrected KPI", changeReason: "Verified against register" }),
    row({ action: "UPDATE", id: "owned", projectId: "project-b", changeReason: "Attempt reassignment" }),
    row({ action: "CREATE", id: "owned" }),
    row({ action: "UPDATE", id: "missing", changeReason: "No such record" }),
    row({ action: "CREATE", scope: "Company" }),
  ], [owned], coverage, projects);

  // Duplicate IDs are blocked regardless of operation, including the otherwise valid update row.
  assert.match(updates[0].error!, /more than once/);
  assert.match(updates[1].error!, /more than once/);
  assert.match(updates[2].error!, /more than once/);
  assert.match(updates[3].error!, /not found/);
  assert.match(updates[4].error!, /Scope must be/);

  const validUpdate = prepareKpiImportRows([
    row({ action: "UPDATE", id: "owned", projectId: "project-a", name: "Corrected KPI", changeReason: "Verified against register" }),
  ], [owned], coverage, projects)[0];
  assert.equal(validUpdate.error, undefined);
  assert.equal(validUpdate.payload?.projectId, "project-a");
  assert.equal(validUpdate.payload?.businessUnitId, "division-a");
  assert.deepEqual(coverage[0].projectLinks.map((link) => [link.projectId, link.basis]), [
    ["project-a", "direct"], ["project-b", "related"],
  ], "spreadsheet validation does not rewrite API-provided project associations");
});

test("preview rejects invalid project scope, actuals, and update reasons without fabricating values", () => {
  const rows = prepareKpiImportRows([
    row({ scope: "Division" }),
    row({ currentValue: "", actualUnavailable: "false" }),
    row({ currentValue: "", actualUnavailable: "true" }),
    row({ action: "UPDATE", id: "owned", changeReason: "" }),
    row({ action: "CREATE", projectId: "project-foreign" }),
  ], [owned], coverage, projects);

  assert.match(rows[0].error!, /Scope must be/);
  assert.match(rows[1].error!, /explicitly mark/);
  assert.equal(rows[2].error, undefined);
  assert.equal(rows[2].payload?.currentValue, null);
  assert.match(rows[3].error!, /change reason/);
  assert.match(rows[4].error!, /active company's coverage/);
});

test("preview supports organization and business-segment creation without owner-ID ambiguity", () => {
  const prepared = prepareKpiImportRows([
    row({ scope: "Organization", projectId: "", businessUnitId: "" }),
    row({ scope: "Business Segment", projectId: "", businessUnitId: "division-a" }),
    row({ scope: "Business Segment", projectId: "", businessUnitId: "foreign-division" }),
    row({ scope: "Organization", businessUnitId: "division-a" }),
  ], [owned], coverage, projects, [{ id: "division-a", name: "Division A" }]);

  assert.equal(prepared[0].error, undefined);
  assert.equal(prepared[0].payload?.scope, "organization");
  assert.equal(prepared[0].payload?.projectId, null);
  assert.equal(prepared[0].payload?.businessUnitId, null);
  assert.equal(prepared[1].error, undefined);
  assert.equal(prepared[1].payload?.scope, "business-segment");
  assert.equal(prepared[1].payload?.businessUnitId, "division-a");
  assert.match(prepared[2].error!, /active company's tenant list/);
  assert.match(prepared[3].error!, /must not include a segment/);
});

test("source-fed records are explicitly rejected for updates instead of inferring origin from KPI text", () => {
  const sourceFed: EditableProjectKpi = {
    ...owned, id: "source-fed-id", entryOrigin: "source_fed", projectId: null, businessUnitId: null,
    name: "Owner entered? label is untrusted", dataSource: "Entered by KPI owner",
  };
  const result = prepareKpiImportRows([
    row({ action: "UPDATE", id: sourceFed.id, scope: "Organization", projectId: "", changeReason: "Correction" }),
  ], [sourceFed], [{
    metricId: sourceFed.id,
    scope: { type: "company", name: "Tenant" },
    status: "not-measured",
    statusReason: "",
    projectLinks: [],
    warnings: [],
  }], projects)[0];
  assert.match(result.error!, /Source-fed records are read-only/);
});
