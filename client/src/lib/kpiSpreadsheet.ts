import * as XLSX from "xlsx";
import type { KpiMetricCoverage, KpiProjectCoverage } from "@shared/kpiCoverage";
import {
  buildOwnerEnteredKpiPayload,
  isEditableOwnerKpi,
  type EditableProjectKpi,
  type OwnerKpiScope,
  type ProjectKpiDraft,
} from "./projectKpiForm";

export const KPI_IMPORT_HEADERS = [
  "Action",
  "KPI ID",
  "Scope",
  "Business Segment ID",
  "Project ID",
  "KPI name",
  "Actual value",
  "Actual unavailable",
  "Approved target",
  "Unit",
  "Reporting period",
  "Verified evidence/source",
  "Evidence URL",
  "Improvement direction",
  "Change reason",
] as const;

export interface KpiImportRow {
  rowNumber: number;
  action: string;
  id: string;
  scope: string;
  businessUnitId: string;
  projectId: string;
  name: string;
  currentValue: string;
  actualUnavailable: string;
  targetValue: string;
  unit: string;
  reportingPeriod: string;
  dataSource: string;
  dataSourceUrl: string;
  improvementDirection: string;
  changeReason: string;
}

export interface PreparedKpiImportRow {
  row: KpiImportRow;
  payload?: ReturnType<typeof buildOwnerEnteredKpiPayload>;
  error?: string;
}

const cellText = (value: unknown) => value == null ? "" : String(value).trim();

export function createKpiWorkbookTemplate(): ArrayBuffer {
  const workbook = XLSX.utils.book_new();
  const template = XLSX.utils.aoa_to_sheet([[...KPI_IMPORT_HEADERS]]);
  template["!cols"] = KPI_IMPORT_HEADERS.map((header) => ({ wch: Math.max(18, header.length + 2) }));
  XLSX.utils.book_append_sheet(workbook, template, "KPI Records");
  const instructions = XLSX.utils.aoa_to_sheet([
    ["Owner-entered KPI import instructions"],
    ["Owner-entered KPIs may use Organization, Business Segment, or Project scope. Existing source-fed organizational/business facts remain read-only."],
    ["Use CREATE for a new owner-entered KPI. Leave KPI ID blank to have the system assign an ID."],
    ["For Organization, leave Business Segment ID and Project ID blank. For Business Segment, use a tenant segment ID and leave Project ID blank. For Project, use the project ID and leave Business Segment ID blank."],
    ["Use UPDATE only with an existing owner-entered KPI ID. Scope and owner must match exactly; records cannot be reassigned."],
    ["Enter Actual unavailable as TRUE only when no verified actual is available; then leave Actual value blank and explain the gap in evidence."],
    ["For every UPDATE, provide a nonblank Change reason. Existing project relationships are maintained from the saved KPI ID and cannot be changed by import."],
    ["Required fields: Action, Scope, KPI name, Actual unavailable, Approved target, Unit, Reporting period, Verified evidence/source, Improvement direction, plus the owner ID required by the chosen scope."],
    ["Improvement direction must be higher or lower. Values must be finite decimal values; zero and negative values are allowed. Evidence URL, when provided, must be HTTP(S)."],
  ]);
  instructions["!cols"] = [{ wch: 34 }, { wch: 120 }];
  XLSX.utils.book_append_sheet(workbook, instructions, "Instructions");
  return XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

export function parseKpiWorkbook(data: ArrayBuffer): KpiImportRow[] {
  const workbook = XLSX.read(data, { type: "array", cellDates: false });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("The workbook contains no worksheets.");
  const sheet = workbook.Sheets[sheetName];
  const values = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: "" });
  if (!values.length) throw new Error("The first worksheet is empty.");
  const headers = values[0].map(cellText);
  if (headers.length !== KPI_IMPORT_HEADERS.length ||
      KPI_IMPORT_HEADERS.some((header, index) => headers[index] !== header)) {
    throw new Error(`Use the provided template with these columns in order: ${KPI_IMPORT_HEADERS.join(", ")}.`);
  }
  return values.slice(1).flatMap((values, index) => {
    const row = Object.fromEntries(KPI_IMPORT_HEADERS.map((header, column) => [header, cellText(values[column])]));
    if (Object.values(row).every((value) => !value)) return [];
    const id = row["KPI ID"];
    return [{
      rowNumber: index + 2,
      action: row.Action.toUpperCase(),
      id,
      scope: row.Scope,
      businessUnitId: row["Business Segment ID"],
      projectId: row["Project ID"],
      name: row["KPI name"],
      currentValue: row["Actual value"],
      actualUnavailable: row["Actual unavailable"].toLowerCase(),
      targetValue: row["Approved target"],
      unit: row.Unit,
      reportingPeriod: row["Reporting period"],
      dataSource: row["Verified evidence/source"],
      dataSourceUrl: row["Evidence URL"],
      improvementDirection: row["Improvement direction"].toLowerCase(),
      changeReason: row["Change reason"],
    }];
  });
}

export function prepareKpiImportRows(
  rows: KpiImportRow[],
  kpis: EditableProjectKpi[],
  metricCoverage: KpiMetricCoverage[],
  projects: KpiProjectCoverage[],
  businessSegments: Array<{ id: string; name: string }> = [],
): PreparedKpiImportRow[] {
  const counts = new Map<string, number>();
  for (const row of rows) if (row.id) counts.set(row.id, (counts.get(row.id) ?? 0) + 1);
  const coverageById = new Map(metricCoverage.map((item) => [item.metricId, item]));
  const existingById = new Map(kpis.map((item) => [item.id, item]));

  return rows.map((row) => {
    const error = (message: string): PreparedKpiImportRow => ({ row, error: message });
    const scope = row.scope.toLowerCase();
    if (!["organization", "business segment", "business-segment", "project"].includes(scope)) {
      return error("Scope must be Organization, Business Segment, or Project.");
    }
    const normalizedScope = scope === "business segment" ? "business-segment" : scope;
    if (normalizedScope === "organization" && (row.projectId || row.businessUnitId)) {
      return error("Organization scope must not include a segment or project owner ID.");
    }
    if (normalizedScope === "business-segment" && row.projectId) {
      return error("Business Segment scope must not include a project ID.");
    }
    if (normalizedScope === "project" && row.businessUnitId) {
      return error("Project scope uses its project's validated division; leave Business Segment ID blank.");
    }
    if (row.action !== "CREATE" && row.action !== "UPDATE") return error("Action must be CREATE or UPDATE.");
    if (row.id && counts.get(row.id)! > 1) return error(`KPI ID ${row.id} appears more than once in this workbook.`);
    const existing = row.id ? existingById.get(row.id) : undefined;
    if (row.action === "CREATE" && row.id && kpis.some((kpi) => kpi.id === row.id)) {
      return error(`KPI ID ${row.id} already exists. Source-fed records cannot be replaced; use a new ID for a new owner-entered KPI.`);
    }
    if (row.action === "UPDATE") {
      if (!row.id) return error("UPDATE requires an existing KPI ID.");
      if (!existing) return error(`KPI ID ${row.id} was not found.`);
      if (existing.entryOrigin !== "owner_entered") {
        return error("This is a source-fed KPI. Source-fed records are read-only; submit a source correction for review.");
      }
      if (!isEditableOwnerKpi(existing, coverageById.get(row.id), projects, businessSegments)) {
        return error("This KPI is not an editable owner-entered record in the active tenant.");
      }
      const expectedScope = existing.projectId ? "project" : existing.businessUnitId ? "business-segment" : "organization";
      if (normalizedScope !== expectedScope ||
          row.projectId !== (existing.projectId ?? "") ||
          row.businessUnitId !== (existing.projectId ? "" : existing.businessUnitId ?? "")) {
        return error("Scope or owner ID does not exactly match the existing KPI; reassignment is not allowed.");
      }
      if (!row.changeReason.trim()) return error("UPDATE requires a change reason.");
      if (row.changeReason.trim().length > 2000) return error("Change reason must be 2,000 characters or fewer.");
    }
    const unavailable = row.actualUnavailable === "true" || row.actualUnavailable === "yes";
    if (!unavailable && row.actualUnavailable !== "false" && row.actualUnavailable !== "no") {
      return error("Actual unavailable must be TRUE or FALSE.");
    }
    if (unavailable && row.currentValue) return error("Leave Actual value blank when Actual unavailable is TRUE.");
    const draft: ProjectKpiDraft = {
      scope: normalizedScope as OwnerKpiScope,
      projectId: row.projectId,
      businessUnitId: row.businessUnitId,
      name: row.name,
      currentValue: row.currentValue,
      actualUnavailable: unavailable,
      targetValue: row.targetValue,
      unit: row.unit,
      reportingPeriod: row.reportingPeriod,
      dataSource: row.dataSource,
      dataSourceUrl: row.dataSourceUrl,
      improvementDirection: row.improvementDirection,
    };
    try {
      return { row, payload: buildOwnerEnteredKpiPayload(draft, projects, businessSegments) };
    } catch (cause) {
      return error(cause instanceof Error ? cause.message : "KPI row is invalid.");
    }
  });
}

