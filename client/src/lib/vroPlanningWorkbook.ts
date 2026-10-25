import * as XLSX from "xlsx";
import { businessCaseIntakeSchema, type BusinessCaseIntake, type BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import type { VroObjectiveProject } from "@shared/vroObjectives";
import { validateFocusBillingExport, type FocusBillingExport } from "@shared/vroFocusBilling";

export const CASE_COLUMNS = [
  ["Title", "name"], ["Description", "problem"], ["Intended outcome", "intendedOutcome"],
  ["Sponsor", "sponsor"], ["Business owner", "businessOwner"], ["Business Segment ID", "divisionId"],
  ["Opportunity type", "opportunityType"], ["Regulatory", "isRegulatory"],
  ["Investment", "investment"], ["Indicative return", "indicativeReturnEstimate"],
  ["Value statement", "valueRealizationStatement"], ["Metric ideas", "valueMetricIdeas"],
  ["Scope", "scope"], ["Alternatives", "alternatives"],
] as const;
export const CASE_HEADERS = ["Business Case ID", "Version", "Project ID", "Stage", "Currency", ...CASE_COLUMNS.map(c => c[0])];
export const COST_HEADERS = ["Provider", "Resource", "Resource ID", "Period start", "Period end", "Currency", "Cost", "Project ID", "Business Case IDs", "Data basis"];
export type WorkbookCaseReview = {
  rowNumber: number; caseId: string; expectedVersion: number; intake?: BusinessCaseIntake;
  changes: string[]; error?: string;
};
export type WorkbookCostReview = {
  billingExport: FocusBillingExport;
  mappings: { rowIndex: number; projectId: string }[];
};
export type WorkbookContext = {
  cases: BusinessCaseLifecycle[];
  projects: VroObjectiveProject[];
  segments: { id: string; name: string }[];
};
const text = (v: unknown) => v == null ? "" : String(v).trim();
const money = (v: number) => Math.round(v * 100) / 100;

/** Annual planning inputs, never provider invoices or finance-approved actuals. */
export function syntheticCloudCosts(projects: VroObjectiveProject[], year: number): unknown[][] {
  const rows: unknown[][] = [];
  for (const p of projects) {
    if (!Number.isFinite(p.annualTechRunEuros) || p.annualTechRunEuros <= 0) continue;
    const total = money(p.annualTechRunEuros);
    const ai = p.aiEnabled ? money(total * 0.3) : 0;
    const common = [`${year}-01-01`, `${year}-12-31`, "EUR"];
    const cases = p.cases.map(c => c.id).join("; ");
    rows.push(["Azure", `${p.name} — cloud services`, `${p.projectId}:cloud`, ...common, money(total - ai), p.projectId, cases, "planning"]);
    if (ai > 0) rows.push(["AI provider", `${p.name} — model usage`, `${p.projectId}:ai`, ...common, ai, p.projectId, cases, "planning"]);
  }
  return rows;
}

function sheet(rows: unknown[][]) {
  const result = XLSX.utils.aoa_to_sheet(rows);
  result["!cols"] = rows[0].map(() => ({ wch: 28 }));
  if (rows.length) result["!autofilter"] = { ref: XLSX.utils.encode_range({ r: 0, c: 0 }, { r: Math.max(0, rows.length - 1), c: rows[0].length - 1 }) };
  return result;
}

export function createVroPlanningWorkbook(context: WorkbookContext, mode: "template" | "data", year = new Date().getUTCFullYear()): ArrayBuffer {
  const book = XLSX.utils.book_new();
  const instructions = [
    ["VRO planning workbook — instructions"],
    ["Business Case Data: update existing opportunities/cases only. IDs, version, project, stage and currency are read-only."],
    ["Use Download current data to retain the existing IDs/version. The blank template keeps those references and leaves editable fields empty."],
    ["Only nonblank editable cells propose changes. Blank means keep the current value; clear a field in the application instead."],
    ["Investment changes do not silently change the financial model's assumptions. Review the investment breakdown and financial model in the normal form before saving."],
    ["Upload previews changes. Review each Business Case in its normal form and save with the existing skill/approval rules. Upload never approves a case or creates a project."],
    ["Approved/converted cases require the existing amendment process. This workbook does not rewrite approved baselines, KPI targets, savings or Finance decisions."],
    ["Cloud & AI Costs: Provider, Resource, Period start/end (YYYY-MM-DD), Currency (ISO code), Cost, Project ID and Data basis are required."],
    ["Cost is a non-negative decimal number, without currency symbols or thousands separators. Map every row to a project belonging to this company."],
    ["Data basis: planning for assumptions; source only for an actual provider export. Planning and source totals stay separate. These are cost inputs, not validated savings."],
    ["Current-data cost rows are annual synthetic planning allocations: 70% cloud / 30% AI for AI-enabled projects, otherwise 100% cloud. They sum exactly to each project's annual technology run cost; provider names are scenario allocations, not procurement evidence."],
    ["Replace planning rows with your own costs if needed. Re-uploading the same export must not double-count it; review prior imports before submitting a revised export."],
    ["Business Case IDs in the costs sheet are read-only linkage context. Project association determines the company, segment and service hub."],
    ["Regulatory must be TRUE or FALSE. Opportunity type uses the same values as the application. No formulas: paste values before uploading."],
    ["KPI data is linked live from the project's KPI records. This workbook does not duplicate or modify those KPIs; use the existing KPI workbook for KPI updates."],
    [], ["Project ID", "Project", "Business Segment ID", "Segment"],
    ...context.projects.map(p => [p.projectId, p.name, p.divisionId || "", p.divisionName || ""]),
    [], ["Business Segment ID", "Business segment"],
    ...context.segments.map(s => [s.id, s.name]),
  ];
  const guide = sheet(instructions);
  guide["!cols"] = [{ wch: 125 }, { wch: 55 }, { wch: 55 }, { wch: 50 }];
  XLSX.utils.book_append_sheet(book, guide, "Instructions");
  XLSX.utils.book_append_sheet(book, sheet([
    CASE_HEADERS,
    ...context.cases.map(c => [c.caseId, c.version, c.projectId || c.intake.existingProjectId || "", c.stage, c.intake.currency,
      ...CASE_COLUMNS.map(([, field]) => mode === "template" ? "" : c.intake[field] ?? "")]),
  ]), "Business Case Data");
  XLSX.utils.book_append_sheet(book, sheet([COST_HEADERS, ...(mode === "data" ? syntheticCloudCosts(context.projects, year) : [])]), "Cloud & AI Costs");
  return XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

function readRows(book: XLSX.WorkBook, name: string, headers: readonly string[]) {
  const s = book.Sheets[name];
  if (!s) throw new Error(`Missing '${name}' tab. Use the downloaded workbook.`);
  if (s["!fullref"] && XLSX.utils.decode_range(s["!fullref"]).e.r > 500) throw new Error(`${name}: maximum 500 data rows.`);
  const rows = XLSX.utils.sheet_to_json<unknown[]>(s, { header: 1, raw: true, defval: "" });
  if (!rows[0] || headers.some((h, i) => text(rows[0][i]) !== h) || rows[0].length !== headers.length)
    throw new Error(`${name}: keep the original column names and order.`);
  for (const [address, cell] of Object.entries(s)) {
    if (!address.startsWith("!") && cell && typeof cell === "object" && "f" in cell)
      throw new Error(`${name} ${address}: paste values instead of formulas.`);
  }
  if (rows.length > 501) throw new Error(`${name}: maximum 500 data rows.`);
  return rows.slice(1).map((values, i) => ({ values, rowNumber: i + 2 }))
    .filter(r => r.values.some(v => text(v)));
}

export function parseVroPlanningWorkbook(data: ArrayBuffer, context: WorkbookContext, filename = "VRO planning.xlsx"): {
  cases: WorkbookCaseReview[]; costs: WorkbookCostReview | null;
} {
  if (data.byteLength > 5 * 1024 * 1024) throw new Error("Maximum workbook size is 5 MB.");
  const book = XLSX.read(data, { type: "array", cellDates: false, sheetRows: 502 });
  const known = new Map(context.cases.map(c => [c.caseId, c]));
  const seen = new Set<string>();
  const cases = readRows(book, "Business Case Data", CASE_HEADERS).map(({ values: r, rowNumber }): WorkbookCaseReview => {
    const id = text(r[0]); const c = known.get(id);
    const result: WorkbookCaseReview = { rowNumber, caseId: id, expectedVersion: Number(r[1]), changes: [] };
    try {
      if (!c) throw new Error("Business Case ID is not in the current company.");
      if (seen.has(id)) throw new Error("Duplicate Business Case ID.");
      seen.add(id);
      if (text(r[2]) !== (c.projectId || c.intake.existingProjectId || "") || text(r[3]) !== c.stage || text(r[4]) !== c.intake.currency)
        throw new Error("Project, stage and currency are read-only. Download current data again.");
      const candidate = structuredClone(c.intake);
      for (let i = 0; i < CASE_COLUMNS.length; i++) {
        const [label, key] = CASE_COLUMNS[i]; const value = r[i + 5];
        if (!text(value)) continue;
        let parsed: unknown = text(value);
        if (key === "isRegulatory") {
          if (!/^(true|false)$/i.test(text(value))) throw new Error("Regulatory must be TRUE or FALSE.");
          parsed = text(value).toLowerCase() === "true";
        }
        if (key === "investment") {
          if (!/^\d+(\.\d{1,2})?$/.test(text(value))) throw new Error("Investment must be a non-negative decimal, maximum two decimal places.");
          parsed = Number(value);
        }
        if (parsed !== candidate[key]) {
          Object.assign(candidate, { [key]: parsed });
          result.changes.push(label);
        }
      }
      if (result.changes.length) {
        if (result.expectedVersion !== c.version) throw new Error("This case changed since export. Download current data again.");
        if (["approved", "converted"].includes(c.stage)) throw new Error("Use the approved-case amendment workflow.");
        if (!context.segments.some(s => s.id === candidate.divisionId)) throw new Error("Choose a Business Segment ID from Instructions.");
        result.intake = businessCaseIntakeSchema.parse(candidate);
      }
    } catch (e) { result.error = e instanceof Error ? e.message : "Invalid Business Case row."; }
    return result;
  });
  const projects = new Map(context.projects.map(p => [p.projectId, p]));
  const costRows = readRows(book, "Cloud & AI Costs", COST_HEADERS);
  const costSeen = new Set<string>();
  const mappings: { rowIndex: number; projectId: string }[] = [];
  const rows = costRows.map(({ values: r, rowNumber }, rowIndex) => {
    const project = projects.get(text(r[7]));
    if (!project) throw new Error(`Cloud & AI Costs row ${rowNumber}: unknown project for this company.`);
    if (text(r[8]) && text(r[8]) !== project.cases.map(c => c.id).join("; "))
      throw new Error(`Cloud & AI Costs row ${rowNumber}: Business Case IDs must match the project's current links.`);
    if (!["planning", "source"].includes(text(r[9]).toLowerCase()))
      throw new Error(`Cloud & AI Costs row ${rowNumber}: Data basis must be planning or source.`);
    if (!/^\d+(\.\d{1,6})?$/.test(text(r[6]))) throw new Error(`Cloud & AI Costs row ${rowNumber}: invalid Cost.`);
    const key = JSON.stringify([text(r[0]), text(r[1]), text(r[2]), text(r[3]), text(r[4]), text(r[5]), project.projectId, text(r[9]).toLowerCase()]);
    if (costSeen.has(key)) throw new Error(`Cloud & AI Costs row ${rowNumber}: duplicate resource/period/project.`);
    costSeen.add(key);
    mappings.push({ rowIndex, projectId: project.projectId });
    const periodDate = (value: unknown) => {
      if (typeof value !== "number") return text(value);
      // Node's CJS namespace omits SSF; Vite's ESM namespace exposes it directly.
      const dateParser = Reflect.get(XLSX, "SSF") || Reflect.get(Reflect.get(XLSX, "default") || {}, "SSF");
      if (!dateParser) throw new Error("Excel date conversion is unavailable. Use YYYY-MM-DD text.");
      const d = dateParser.parse_date_code(value, { date1904: book.Workbook?.WBProps?.date1904 });
      return d ? `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}` : "";
    };
    return {
      provider: text(r[0]), resource: text(r[1]), ...(text(r[2]) ? { resourceId: text(r[2]) } : {}),
      billingPeriod: { start: periodDate(r[3]), end: periodDate(r[4]) }, currency: text(r[5]).toUpperCase(),
      cost: Number(r[6]), dataBasis: text(r[9]).toLowerCase(),
    };
  });
  const costs = rows.length ? { billingExport: validateFocusBillingExport({
    provider: "Cloud & AI", sourceExportName: filename, rows,
  }), mappings } : null;
  return { cases, costs };
}
