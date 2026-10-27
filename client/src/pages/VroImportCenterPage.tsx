import { useCallback, useEffect, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertCircle, ArrowRight, CheckCircle2, CircleHelp, Download, FileSpreadsheet, Loader2,
  RefreshCw, Save, Upload, XCircle,
} from "lucide-react";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { SafeRelationalProjectionCard } from "@/components/vro/SafeRelationalProjectionCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { Link } from "wouter";

type ImportMapping = {
  id: string;
  name: string;
  entity_type: string;
  version: number;
  status: string;
  created_by?: string;
  approved_by?: string | null;
  created_at?: string;
  updated_at?: string;
};

type ImportBatch = {
  id: string;
  source_file_name: string;
  sheet_name: string;
  mapping_id: string | null;
  status: string;
  total_rows: number;
  mapped_rows: number;
  rejected_rows: number;
  created_by?: string;
  created_at?: string;
  applied_at?: string | null;
};

type EntityField = {
  key: string;
  label: string;
  kind: "text" | "number" | "date" | "boolean" | "json";
  metadata?: { ownership: string; protected: boolean } | null;
};
type EntityRelationship = { field: string; entityType: string; label: string; multiple?: boolean };
type EntityDefinition = { entityType: string; fields: EntityField[]; relationships: EntityRelationship[] };
type OntologyResponse = {
  entityTypes: EntityDefinition[];
  ontologyVersion: string;
  methodologyProfiles: Record<string, { label: string; notes: string[] }>;
};
type WorkbookSheet = {
  sheetName: string;
  headerPreview: string[];
  rowCount: number;
  columnCount: number;
  startRow: number;
  endRow: number;
};
type ImportCenterResponse = { mappings: ImportMapping[]; batches: ImportBatch[]; scope: string };
type UploadedBatch = {
  id: string;
  sourceFileName: string;
  sheetName: string;
  totalRows: number;
  status: string;
};
type UploadResponse = { batch: UploadedBatch; headers: string[]; sampleRows: Array<Record<string, unknown>> };
type InspectResponse = { sheets: WorkbookSheet[]; sourceFileName: string };
type PreviewRow = {
  rowNumber: number;
  sourceKey: string;
  title: string;
  action: "create" | "update" | "unchanged" | "quarantined";
  before: Record<string, unknown>;
  mapped: Record<string, unknown>;
  errors: string[];
};
type PreviewResponse = {
  batchId: string;
  mappingStatus: string;
  status: string;
  totalRows: number;
  mappedRows: number;
  rejectedRows: number;
  actions: { create: number; update: number; unchanged: number; quarantined: number };
  preview: PreviewRow[];
};
type ApplyResponse = { batchId: string; status: string; appliedRows: number; unchangedRows: number; rejectedRows: number; failedRows: number };
type FieldMap = { sourceColumn: string; targetField: string };

const inputClass = "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 disabled:bg-slate-50";
const entityLabels: Record<string, string> = {
  opportunity: "Opportunity",
  business_case: "Business case",
  project: "Project",
  kpi: "KPI",
  value_stream: "Value stream",
  segment: "Segment",
  use_case: "Use case",
};
const humanize = (value: string) => value.replaceAll("_", " ");

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const details = Array.isArray(body.details) ? ` ${body.details.join(" ")}` : "";
    throw new Error(`${body.error || `Request failed (${response.status}).`}${details}`);
  }
  return body as T;
}

function statusStyle(status: string) {
  if (["approved", "previewed", "applied", "validated"].includes(status)) {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }
  if (["rejected", "failed"].includes(status)) return "border-red-200 bg-red-50 text-red-800";
  if (["pending_approval", "awaiting_mapping_approval", "partial"].includes(status)) {
    return "border-amber-200 bg-amber-50 text-amber-800";
  }
  return "border-slate-200 bg-slate-50 text-slate-700";
}

export default function VroImportCenterPage() {
  const { id: configId } = useCompanyConfig();
  const { canAdmin } = useAuth();
  const [center, setCenter] = useState<ImportCenterResponse | null>(null);
  const [ontology, setOntology] = useState<OntologyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [workbookSheets, setWorkbookSheets] = useState<WorkbookSheet[]>([]);
  const [selectedSheetName, setSelectedSheetName] = useState("");
  const [stagedSheetNames, setStagedSheetNames] = useState<string[]>([]);
  const [headerRow, setHeaderRow] = useState(1);
  const [dataStartRow, setDataStartRow] = useState(2);
  const [dataEndRow, setDataEndRow] = useState(2);
  const [uploaded, setUploaded] = useState<UploadedBatch | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [sampleRows, setSampleRows] = useState<Array<Record<string, unknown>>>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [entityType, setEntityType] = useState("");
  const [methodology, setMethodology] = useState<"waterfall" | "safe">("waterfall");
  const [mappingName, setMappingName] = useState("");
  const [sourceKeyColumn, setSourceKeyColumn] = useState("");
  const [displayNameColumn, setDisplayNameColumn] = useState("");
  const [fieldMaps, setFieldMaps] = useState<FieldMap[]>([]);
  const [selectedMappingId, setSelectedMappingId] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [applyResult, setApplyResult] = useState<ApplyResponse | null>(null);

  const loadData = useCallback(async () => {
    if (!configId) {
      setLoading(false);
      setCenter(null);
      setOntology(null);
      return;
    }
    setLoading(true);
    setPageError("");
    try {
      const [centerData, ontologyData] = await Promise.all([
        tenantFetch("/api/admin/import-center").then(readJson<ImportCenterResponse>),
        tenantFetch("/api/admin/import-center/ontology").then(readJson<OntologyResponse>),
      ]);
      setCenter(centerData);
      setOntology(ontologyData);
      setSelectedMappingId(current => current || centerData.mappings[0]?.id || "");
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Import Center could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [configId]);

  useEffect(() => { void loadData(); }, [loadData]);

  const selectedEntity = ontology?.entityTypes.find(entity => entity.entityType === entityType);
  const waterfallPlanEntity = entityType.startsWith("waterfall_");
  const safePlanEntity = entityType.startsWith("safe_");
  const requiresMethodologyProfile = entityType === "project" || waterfallPlanEntity || safePlanEntity;
  const selectedWorkbookSheet = workbookSheets.find(sheet => sheet.sheetName === selectedSheetName);
  const selectedSheetStaged = stagedSheetNames.includes(selectedSheetName);
  const targetOptions = selectedEntity ? [
    ...selectedEntity.fields.map(field => ({
      key: field.key,
      label: field.label,
      kind: field.kind,
      protected: Boolean(field.metadata?.protected),
      relationship: false,
    })),
    ...selectedEntity.relationships.map(relation => ({
      key: relation.field,
      label: relation.label,
      kind: relation.multiple ? "relationship · multiple IDs" : "relationship · canonical ID",
      protected: false,
      relationship: true,
    })),
  ] : [];
  const savedMapping = center?.mappings.find(mapping => mapping.id === selectedMappingId);
  const mappingApproved = savedMapping?.status === "approved";
  const previewIsCurrent = Boolean(preview && preview.batchId === selectedBatchId && preview.mappingStatus === "approved");
  const canApply = Boolean(
    selectedBatchId && previewIsCurrent && mappingApproved &&
    ["previewed", "partial"].includes(preview?.status || "") && (!applyResult || applyResult.failedRows > 0),
  );

  const inspectWorkbook = async (file?: File) => {
    if (!file) return;
    setActionError("");
    setPreview(null);
    setApplyResult(null);
    setBusy("upload");
    try {
      const data = new FormData();
      data.append("file", file);
      const result = await readJson<InspectResponse>(
        await tenantFetch("/api/admin/import-center/uploads/inspect", { method: "POST", body: data }),
      );
      setPendingFile(file);
      setWorkbookSheets(result.sheets);
      setStagedSheetNames([]);
      const firstSheet = result.sheets[0];
      setSelectedSheetName(firstSheet?.sheetName || "");
      const initialHeader = firstSheet?.startRow || 1;
      setHeaderRow(initialHeader);
      setDataStartRow(initialHeader + 1);
      setDataEndRow(firstSheet?.endRow || initialHeader + 1);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The workbook could not be inspected.");
    } finally {
      setBusy("");
    }
  };

  const stageWorkbook = async () => {
    if (!pendingFile || !selectedSheetName || selectedSheetStaged) return;
    setActionError("");
    setPreview(null);
    setApplyResult(null);
    setBusy("upload");
    try {
      const data = new FormData();
      data.append("file", pendingFile);
      data.append("sheetName", selectedSheetName);
      data.append("headerRow", String(headerRow));
      data.append("dataStartRow", String(dataStartRow));
      data.append("dataEndRow", String(dataEndRow));
      const result = await readJson<UploadResponse>(
        await tenantFetch("/api/admin/import-center/uploads", { method: "POST", body: data }),
      );
      setUploaded(result.batch);
      setHeaders(result.headers);
      setSampleRows(result.sampleRows || []);
      setStagedSheetNames(current => [...new Set([...current, result.batch.sheetName])]);
      setSelectedBatchId(result.batch.id);
      setMappingName(`${result.batch.sourceFileName} mapping`.slice(0, 120));
      setSourceKeyColumn("");
      setDisplayNameColumn("");
      setFieldMaps([]);
      setSelectedMappingId("");
      setEntityType(ontology?.entityTypes[0]?.entityType || "");
      setMethodology("waterfall");
      await loadData();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The workbook could not be uploaded.");
    } finally {
      setBusy("");
    }
  };

  const selectBatch = async (batchId: string) => {
    setSelectedBatchId(batchId);
    setPreview(null);
    setApplyResult(null);
    if (!batchId) {
      setUploaded(null);
      setHeaders([]);
      setSampleRows([]);
      return;
    }
    setActionError("");
    setBusy("load-batch");
    try {
      const result = await readJson<UploadResponse>(
        await tenantFetch(`/api/admin/import-center/batches/${encodeURIComponent(batchId)}`),
      );
      setUploaded(result.batch);
      setHeaders(result.headers || []);
      setSampleRows(result.sampleRows || []);
      setMappingName(`${result.batch.sourceFileName} mapping`.slice(0, 120));
      setSourceKeyColumn("");
      setDisplayNameColumn("");
      setFieldMaps([]);
      setSelectedMappingId("");
      setEntityType(ontology?.entityTypes[0]?.entityType || "");
      setMethodology("waterfall");
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The staged worksheet could not be loaded.");
    } finally {
      setBusy("");
    }
  };

  const saveMapping = async () => {
    if (!uploaded || !entityType || !mappingName.trim() || !sourceKeyColumn || !displayNameColumn) return;
    setActionError("");
    setBusy("save");
    try {
      const result = await readJson<{ mapping: ImportMapping }>(
        await tenantFetch("/api/admin/import-center/mappings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            batchId: uploaded.id,
            name: mappingName.trim(),
            entityType,
            sourceKeyColumn,
            displayNameColumn,
            ...(requiresMethodologyProfile ? { methodology } : {}),
            fields: fieldMaps.filter(field => field.sourceColumn && field.targetField),
          }),
        }),
      );
      setSelectedMappingId(result.mapping.id);
      setPreview(null);
      setApplyResult(null);
      await loadData();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The mapping could not be saved.");
    } finally {
      setBusy("");
    }
  };

  const previewBatch = async () => {
    if (!selectedBatchId || !selectedMappingId) return;
    setActionError("");
    setBusy("preview");
    setPreview(null);
    setApplyResult(null);
    try {
      const result = await readJson<PreviewResponse>(
        await tenantFetch(`/api/admin/import-center/batches/${encodeURIComponent(selectedBatchId)}/preview`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mappingId: selectedMappingId }),
        }),
      );
      setPreview(result);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The batch could not be previewed.");
    } finally {
      setBusy("");
      await loadData();
    }
  };

  const applyBatch = async () => {
    if (!canApply || !selectedBatchId) return;
    setActionError("");
    setBusy("apply");
    try {
      const result = await readJson<ApplyResponse>(
        await tenantFetch(`/api/admin/import-center/batches/${encodeURIComponent(selectedBatchId)}/apply`, {
          method: "POST",
        }),
      );
      setApplyResult(result);
      if (result.failedRows === 0) setPreview(null);
      await loadData();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The batch could not be applied.");
    } finally {
      setBusy("");
    }
  };

  const approveMapping = async (mappingId: string) => {
    setActionError("");
    setBusy(`approve:${mappingId}`);
    try {
      await readJson<{ mapping: ImportMapping }>(
        await tenantFetch(`/api/admin/import-center/mappings/${encodeURIComponent(mappingId)}/approve`, { method: "POST" }),
      );
      await loadData();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "The mapping could not be approved.");
    } finally {
      setBusy("");
    }
  };

  const addFieldMap = () => setFieldMaps(current => [...current, { sourceColumn: "", targetField: "" }]);
  const updateFieldMap = (index: number, key: keyof FieldMap, value: string) => {
    setFieldMaps(current => current.map((field, fieldIndex) => fieldIndex === index ? { ...field, [key]: value } : field));
  };
  const downloadTemplate = () => {
    if (!selectedEntity || !ontology) return;
    const dataSheetName = entityType === "business_case" ? "Business Case Data" : `${entityLabels[entityType] || humanize(entityType)} Data`;
    const headers = [
      "source_record_id",
      ...selectedEntity.fields.map(field => field.key).filter(key => key !== "title"),
      ...selectedEntity.relationships.map(relation => relation.field),
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers]), dataSheetName);
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
      ["VRO Import Template", `Ontology ${ontology.ontologyVersion}`],
      ["Purpose", "Stage reviewed source evidence for mapping and preview. This template does not create or approve a canonical business-case or project lifecycle record."],
      ["Source identity", "Keep the source system's stable record ID in source_record_id. Do not invent a VRO ID or use a source ID as a canonical ID."],
      ["Currency", "Provide an explicit three-letter currency code for monetary values. No currency or exchange rate is assumed."],
      ["Measures", "Provide unit and reporting_period for measured values. Keep blank distinct from zero."],
      ["Relationships", "Use an exact canonical ID or a stable source locator. Unknown or ambiguous references are quarantined for review."],
      ["Methodology", "Map project type separately from methodology. Waterfall and SAFe constructs cannot be cross-mapped."],
      ["Business Case", "Use the Business Case lifecycle to complete its required sections, preserve evidence/attachments, and obtain approvals. Import Center apply only adds reviewed source evidence to the temporal graph."],
      ["Data sheet", dataSheetName],
      ["Columns", headers.join(", ")],
    ]), "Instructions");
    XLSX.writeFile(workbook, `vro-${entityType}-import-template.xlsx`);
  };

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-8" data-testid="vro-import-center-page">
      <RouteBreadcrumb />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-blue-50 p-2 text-blue-700"><FileSpreadsheet className="h-5 w-5" aria-hidden="true" /></div>
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Import Center</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Stage workbook rows, map values and relationships to the VRO ontology, review the preview, then apply approved source evidence to the temporal graph.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/monday-vro" className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">
            Monday / MCP source mapping
          </Link>
          <Button variant="outline" onClick={() => void loadData()} disabled={loading || !configId} aria-label="Refresh import center">
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Refresh
          </Button>
        </div>
      </header>

      <SafeRelationalProjectionCard configId={configId} canAdmin={canAdmin} />

      {!configId && (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Select a workspace to load its import batches and mappings.
        </div>
      )}
      {pageError && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div><strong>Import Center data could not be loaded.</strong><p className="mt-1">{pageError}</p></div>
        </div>
      )}
      {actionError && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{actionError}</p>
        </div>
      )}
      {loading && !center ? (
        <div className="flex items-center gap-2 py-8 text-sm text-slate-500" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Loading tenant import data…
        </div>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">1. Stage a workbook</CardTitle>
              <CardDescription>
                Inspect a workbook, stage worksheets with separate row ranges, then map each one. Staging does not write records to the VRO graph.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <label htmlFor="vro-import-file" className="flex cursor-pointer flex-wrap items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 hover:border-blue-400">
                <span className="rounded-md bg-white p-2 text-slate-600"><Upload className="h-5 w-5" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900">Choose a workbook to inspect</span>
                  <span className="block text-xs text-slate-500">Excel or CSV · server limit 8 MB</span>
                </span>
                <span className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700">Browse files</span>
              </label>
              <input
                id="vro-import-file"
                className="sr-only"
                type="file"
                accept=".xlsx,.xls,.csv"
                disabled={busy === "upload"}
                onChange={event => {
                  const file = event.currentTarget.files?.[0];
                  void inspectWorkbook(file);
                  event.currentTarget.value = "";
                }}
              />
              {busy !== "" && <p className="flex items-center gap-2 text-sm text-slate-600" role="status"><Loader2 className="h-4 w-4 animate-spin" />{busy === "load-batch" ? "Loading staged worksheet…" : pendingFile ? "Staging selected worksheet…" : "Inspecting workbook…"}</p>}
              {pendingFile && workbookSheets.length > 0 && (
                <section className="space-y-4 rounded-md border border-slate-200 p-4" aria-label="Workbook sheet and range selection">
                  <p className="text-sm font-medium text-slate-900">{pendingFile.name}</p>
                  <p className="text-sm text-slate-600">Stage each worksheet separately so it can have its own row range and mapping. You can select a staged worksheet below to review or map it later.</p>
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="text-sm font-medium text-slate-700">
                      Worksheet
                      <select
                        className={inputClass}
                        value={selectedSheetName}
                        onChange={event => {
                          const nextName = event.target.value;
                          const nextSheet = workbookSheets.find(sheet => sheet.sheetName === nextName);
                          setSelectedSheetName(nextName);
                          const firstRow = nextSheet?.startRow || 1;
                          setHeaderRow(firstRow);
                          setDataStartRow(firstRow + 1);
                          setDataEndRow(nextSheet?.endRow || firstRow + 1);
                        }}
                      >
                        {workbookSheets.map(sheet => <option key={sheet.sheetName} value={sheet.sheetName}>{sheet.sheetName} · {sheet.rowCount} rows · {sheet.columnCount} columns</option>)}
                      </select>
                      {selectedWorkbookSheet?.headerPreview.length ? (
                        <span className="mt-1 block text-xs text-slate-500">First-row headers: {selectedWorkbookSheet.headerPreview.slice(0, 8).join(", ")}</span>
                      ) : null}
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      Header row
                      <input
                        className={inputClass}
                        type="number"
                        min={selectedWorkbookSheet?.startRow || 1}
                        max={(selectedWorkbookSheet?.endRow || 2) - 1}
                        value={headerRow}
                        onChange={event => {
                          const nextRow = Number(event.target.value);
                          setHeaderRow(nextRow);
                          setDataStartRow(nextRow + 1);
                        }}
                      />
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      First data row
                      <input className={inputClass} type="number" min={headerRow + 1} max={selectedWorkbookSheet?.endRow || 2} value={dataStartRow} onChange={event => setDataStartRow(Number(event.target.value))} />
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      Last data row
                      <input className={inputClass} type="number" min={dataStartRow} max={selectedWorkbookSheet?.endRow || 2} value={dataEndRow} onChange={event => setDataEndRow(Number(event.target.value))} />
                    </label>
                  </div>
                  <Button
                    onClick={() => void stageWorkbook()}
                    disabled={busy !== "" || !selectedSheetName || selectedSheetStaged || headerRow < (selectedWorkbookSheet?.startRow || 1) || dataStartRow <= headerRow || dataEndRow < dataStartRow || dataEndRow > (selectedWorkbookSheet?.endRow || dataEndRow)}
                  >
                    {busy === "upload" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                    {selectedSheetStaged ? "Worksheet already staged" : "Stage selected worksheet"}
                  </Button>
                  {stagedSheetNames.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-slate-50 p-3 text-sm text-slate-700" role="status">
                      <span>{stagedSheetNames.length} worksheet{stagedSheetNames.length === 1 ? "" : "s"} staged: {stagedSheetNames.join(", ")}</span>
                      <Button variant="outline" size="sm" onClick={() => {
                        setPendingFile(null);
                        setWorkbookSheets([]);
                        setSelectedSheetName("");
                      }}>
                        Finish workbook
                      </Button>
                    </div>
                  )}
                </section>
              )}
              {uploaded && selectedBatchId === uploaded.id && (
                <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950" role="status">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>{uploaded.sourceFileName}</strong>
                    <Badge variant="outline" className={statusStyle(uploaded.status)}>{humanize(uploaded.status)}</Badge>
                  </div>
                  <p className="mt-1 text-blue-900">{uploaded.sheetName} · {uploaded.totalRows} rows · staged for review</p>
                </div>
              )}
              {sampleRows.length > 0 && selectedBatchId === uploaded?.id && (
                <details className="rounded-md border border-slate-200 p-3">
                  <summary className="cursor-pointer text-sm font-medium text-slate-800">Uploaded workbook sample (first {sampleRows.length} rows)</summary>
                  <div className="mt-3 overflow-x-auto">
                    <table className="min-w-full border-collapse text-left text-xs">
                      <thead><tr>{headers.map(header => <th key={header} className="border-b border-slate-200 px-2 py-2 font-semibold text-slate-700">{header}</th>)}</tr></thead>
                      <tbody>{sampleRows.slice(0, 5).map((row, index) => (
                        <tr key={index}>{headers.map(header => <td key={header} className="max-w-56 truncate border-b border-slate-100 px-2 py-2 text-slate-600">{row[header] == null ? "—" : String(row[header])}</td>)}</tr>
                      ))}</tbody>
                    </table>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Raw uploaded values only; validated mapped preview appears in the review step.</p>
                </details>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">2. Choose destination and define a mapping</CardTitle>
              <CardDescription>
                A source key identifies each source record; the title column supplies its display name. Mapping approval may be required before apply.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  Batch to map or preview
                    <select className={inputClass} value={selectedBatchId} onChange={event => void selectBatch(event.target.value)} aria-label="Select import batch">
                    <option value="">Choose an uploaded batch</option>
                    {uploaded && !center?.batches.some(batch => batch.id === uploaded.id) && (
                      <option value={uploaded.id}>{uploaded.sourceFileName} · {uploaded.totalRows} rows · staged</option>
                    )}
                    {center?.batches.map(batch => (
                      <option key={batch.id} value={batch.id}>{batch.source_file_name} · {batch.sheet_name} · {batch.total_rows} rows · {humanize(batch.status)}</option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Saved mapping for preview
                  <select className={inputClass} value={selectedMappingId} onChange={event => {
                    setSelectedMappingId(event.target.value);
                    setPreview(null);
                    setApplyResult(null);
                  }} aria-label="Select saved mapping">
                    <option value="">Choose a saved mapping</option>
                    {center?.mappings.map(mapping => (
                      <option key={mapping.id} value={mapping.id}>
                        {mapping.name} · {entityLabels[mapping.entity_type] || humanize(mapping.entity_type)} · {humanize(mapping.status)}
                      </option>
                    ))}
                  </select>
                  {savedMapping && <span className="mt-1 block text-xs text-slate-500">Version {savedMapping.version} · {savedMapping.status === "approved" ? "approved by an administrator" : "awaiting administrator approval"}</span>}
                </label>
              </div>

              {uploaded && selectedBatchId === uploaded.id && headers.length > 0 ? (
                <section className="space-y-4 border-t border-slate-200 pt-5" aria-labelledby="mapping-definition-heading">
                  <div>
                    <h3 id="mapping-definition-heading" className="font-semibold text-slate-900">Create a mapping for this workbook</h3>
                    <p className="mt-1 text-sm text-slate-600">
                      Map direct values and typed relationships. Relationship IDs must resolve to one existing VRO canonical record in this workspace.
                    </p>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="text-sm font-medium text-slate-700">
                      Destination entity
                      <select className={inputClass} value={entityType} onChange={event => {
                        const next = event.target.value;
                        setEntityType(next);
                        if (next.startsWith("waterfall_")) setMethodology("waterfall");
                        else if (next.startsWith("safe_")) setMethodology("safe");
                      }}>
                        <option value="">Choose an entity</option>
                        {ontology?.entityTypes.map(entity => <option key={entity.entityType} value={entity.entityType}>{entityLabels[entity.entityType] || humanize(entity.entityType)}</option>)}
                      </select>
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      Mapping name
                      <input className={inputClass} value={mappingName} maxLength={120} onChange={event => setMappingName(event.target.value)} placeholder="e.g. Quarterly project export" />
                    </label>
                    {requiresMethodologyProfile && (
                      <label className="text-sm font-medium text-slate-700">
                        {entityType === "project" ? "Project methodology profile" : "Native plan methodology profile"}
                        <select className={inputClass} value={methodology} onChange={event => setMethodology(event.target.value as "waterfall" | "safe")}>
                          {!safePlanEntity && <option value="waterfall">Waterfall</option>}
                          {!waterfallPlanEntity && <option value="safe">SAFe</option>}
                        </select>
                        <span className="mt-1 block text-xs text-slate-500">Native plan nodes remain in their own hierarchy; Waterfall phases are not converted into SAFe Program Increments.</span>
                      </label>
                    )}
                    <label className="text-sm font-medium text-slate-700">
                      Stable source key column
                      <select className={inputClass} value={sourceKeyColumn} onChange={event => setSourceKeyColumn(event.target.value)}>
                        <option value="">Choose a source key</option>
                        {headers.map(header => <option key={header} value={header}>{header}</option>)}
                      </select>
                    </label>
                    <label className="text-sm font-medium text-slate-700">
                      Display title column
                      <select className={inputClass} value={displayNameColumn} onChange={event => setDisplayNameColumn(event.target.value)}>
                        <option value="">Choose a title column</option>
                        {headers.map(header => <option key={header} value={header}>{header}</option>)}
                      </select>
                    </label>
                  </div>
                  {selectedEntity && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-blue-100 bg-blue-50/60 p-3">
                      <p className="text-xs text-slate-700">
                        Template columns reflect ontology {ontology?.ontologyVersion}. Business Case imports remain source evidence until reviewed through the lifecycle workflow.
                      </p>
                      <Button type="button" variant="outline" size="sm" onClick={downloadTemplate}>
                        <Download className="mr-2 h-4 w-4" aria-hidden="true" />Download template
                      </Button>
                    </div>
                  )}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-800">Workbook fields to ontology fields</h4>
                        <p className="text-xs text-slate-500">Title must be mapped. Each ontology field can be used once.</p>
                      </div>
                      <Button type="button" variant="outline" size="sm" onClick={addFieldMap} disabled={!selectedEntity}>
                        Add field
                      </Button>
                    </div>
                    {fieldMaps.length === 0 ? (
                      <p className="rounded-md border border-dashed border-slate-300 p-3 text-sm text-slate-500">No fields mapped yet. Add at least a Title mapping before saving.</p>
                    ) : fieldMaps.map((field, index) => {
                      const takenTargets = fieldMaps.filter((_, fieldIndex) => fieldIndex !== index).map(item => item.targetField);
                      return (
                        <div key={index} className="grid items-end gap-3 rounded-md border border-slate-200 p-3 md:grid-cols-[1fr_auto_1fr_auto]">
                          <label className="text-sm font-medium text-slate-700">
                            Workbook column
                            <select className={inputClass} value={field.sourceColumn} onChange={event => updateFieldMap(index, "sourceColumn", event.target.value)}>
                              <option value="">Choose a column</option>
                              {headers.map(header => <option key={header} value={header}>{header}</option>)}
                            </select>
                          </label>
                          <ArrowRight className="hidden h-4 w-4 text-slate-400 md:block" aria-hidden="true" />
                          <label className="text-sm font-medium text-slate-700">
                            VRO ontology field
                            <select className={inputClass} value={field.targetField} onChange={event => updateFieldMap(index, "targetField", event.target.value)}>
                              <option value="">Choose a field</option>
                                {targetOptions.map(target => (
                                  <option key={target.key} value={target.key} disabled={takenTargets.includes(target.key)}>
                                    {target.label}{target.key === "title" ? " · required" : ""}{target.protected ? " · protected review" : ""} · {target.kind}
                                </option>
                              ))}
                            </select>
                          </label>
                          <Button type="button" variant="ghost" size="sm" onClick={() => setFieldMaps(current => current.filter((_, fieldIndex) => fieldIndex !== index))} aria-label={`Remove field mapping ${index + 1}`}>Remove</Button>
                        </div>
                      );
                    })}
                  </div>
                  <Button
                    onClick={() => void saveMapping()}
                    disabled={busy !== "" || !entityType || !mappingName.trim() || !sourceKeyColumn || !displayNameColumn || !fieldMaps.some(field => field.sourceColumn && field.targetField === "title")}
                  >
                    {busy === "save" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    Save mapping
                  </Button>
                </section>
              ) : (
                <p className="flex items-start gap-2 rounded-md bg-slate-50 p-3 text-sm text-slate-600">
                  <CircleHelp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  Upload a workbook to define a new mapping. Existing batches can be previewed with a saved mapping.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">3. Preview, review, and apply</CardTitle>
              <CardDescription>
                Preview compares each row with the current source graph and separates creates, updates, unchanged rows, and quarantined rows. Applying writes source evidence to the temporal graph; it does not overwrite canonical business records.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={() => void previewBatch()} disabled={busy !== "" || !selectedBatchId || !selectedMappingId}>
                  {busy === "preview" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                  Preview selected batch
                </Button>
                <Button onClick={() => void applyBatch()} disabled={!canApply || busy !== ""}>
                  {busy === "apply" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                  Apply source rows to graph
                </Button>
                {selectedMappingId && (
                  <Badge variant="outline" className={statusStyle(savedMapping?.status || "unknown")}>
                    Mapping: {savedMapping ? humanize(savedMapping.status) : "status unavailable"}
                  </Badge>
                )}
              </div>

              {!mappingApproved && selectedMappingId && !applyResult && (
                <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  This mapping is not approved yet. An administrator must approve it before any rows can be applied. Preview may still report its current status.
                </p>
              )}
              {preview && (
                <section className="space-y-4 rounded-lg border border-slate-200 p-4" aria-labelledby="preview-summary-heading">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 id="preview-summary-heading" className="font-semibold text-slate-900">Server-validated preview</h3>
                      <p className="mt-1 text-sm text-slate-600">Values below come from the preview API response; only the returned first 25 rows are shown.</p>
                    </div>
                    <Badge variant="outline" className={statusStyle(preview.status)}>{humanize(preview.status)}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">{preview.totalRows} total</Badge>
                    <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800">{preview.mappedRows} validated</Badge>
                    <Badge variant="outline" className={preview.rejectedRows ? "border-red-200 bg-red-50 text-red-800" : ""}>{preview.rejectedRows} rejected</Badge>
                    <Badge variant="outline" className={statusStyle(preview.mappingStatus)}>Mapping {humanize(preview.mappingStatus)}</Badge>
                    <Badge variant="outline">{preview.actions.create} create</Badge>
                    <Badge variant="outline">{preview.actions.update} update</Badge>
                    <Badge variant="outline">{preview.actions.unchanged} unchanged</Badge>
                    <Badge variant="outline" className={preview.actions.quarantined ? "border-red-200 bg-red-50 text-red-800" : ""}>{preview.actions.quarantined} quarantined</Badge>
                  </div>
                  {preview.status === "awaiting_mapping_approval" && (
                    <p className="text-sm text-amber-800">Rows were checked, but this batch is waiting for administrator mapping approval. Applying is unavailable.</p>
                  )}
                  {preview.preview.length === 0 ? (
                    <p className="text-sm text-slate-500">The API returned no preview rows.</p>
                  ) : (
                    <div className="space-y-3">
                      {preview.preview.map(row => {
                        const valid = row.errors.length === 0;
                        return (
                          <article key={row.rowNumber} className="rounded-md border border-slate-200 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-medium text-slate-900">Row {row.rowNumber} · {row.title || "No title"}</div>
                              <Badge variant="outline" className={valid ? statusStyle(row.action === "unchanged" ? "validated" : "previewed") : statusStyle("rejected")}>
                                {humanize(row.action)}
                              </Badge>
                            </div>
                            <p className="mt-1 break-all text-xs text-slate-500">Source key: {row.sourceKey || "missing"}</p>
                            {Object.keys(row.mapped || {}).length > 0 && (
                              <div className="mt-3 grid gap-4 lg:grid-cols-2">
                                {row.action !== "create" && (
                                  <div className="rounded-md bg-slate-50 p-3">
                                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Before</h4>
                                    {Object.keys(row.before || {}).length ? (
                                      <dl className="grid gap-x-4 gap-y-1 text-sm">
                                        {Object.entries(row.before).map(([key, value]) => (
                                          <div key={key} className="min-w-0">
                                            <dt className="inline font-medium text-slate-600">{humanize(key)}: </dt>
                                            <dd className="inline break-words text-slate-800">{value == null ? "—" : String(value)}</dd>
                                          </div>
                                        ))}
                                      </dl>
                                    ) : <p className="text-sm text-slate-500">No current source facts are recorded for this item.</p>}
                                  </div>
                                )}
                                <div className="rounded-md bg-blue-50/70 p-3">
                                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-blue-800">After</h4>
                                  <dl className="grid gap-x-4 gap-y-1 text-sm">
                                    {Object.entries(row.mapped).map(([key, value]) => (
                                      <div key={key} className="min-w-0">
                                        <dt className="inline font-medium text-slate-600">{humanize(key)}: </dt>
                                        <dd className="inline break-words text-slate-800">{value == null ? "—" : String(value)}</dd>
                                      </div>
                                    ))}
                                  </dl>
                                </div>
                              </div>
                            )}
                            {row.errors.length > 0 && (
                              <ul className="mt-3 space-y-1 text-sm text-red-800">
                                {row.errors.map((error, index) => <li key={index} className="flex gap-2"><XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{error}</li>)}
                              </ul>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                  {!previewIsCurrent && <p className="text-sm text-amber-800">A current approved-mapping preview is required before applying.</p>}
                </section>
              )}
              {applyResult && (
                <div role="status" className="rounded-md border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    {applyResult.status === "applied" ? <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" /> : <AlertCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />}
                    Apply response: {humanize(applyResult.status)}
                  </div>
              <p className="mt-1 text-sm text-slate-600">{applyResult.appliedRows} source rows written · {applyResult.unchangedRows} unchanged · {applyResult.rejectedRows} quarantined · {applyResult.failedRows} graph projections failed.</p>
              {applyResult.failedRows > 0 && (
                <p className="mt-2 text-sm text-amber-800">Successful rows are retained. Failed rows remain retryable; reapply the batch after the graph issue is resolved.</p>
              )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent batches and saved mappings</CardTitle>
              <CardDescription>{center?.scope || "Tenant-scoped import data returned by the API."} · No external source connection is implied.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6 lg:grid-cols-2">
              <section aria-labelledby="recent-batches-heading">
                <h3 id="recent-batches-heading" className="mb-3 text-sm font-semibold text-slate-800">Batches</h3>
                {!center?.batches.length ? <p className="text-sm text-slate-500">No import batches have been returned for this workspace.</p> : (
                  <ul className="space-y-2">
                    {center.batches.map(batch => (
                      <li key={batch.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{batch.source_file_name}</p>
                          <p className="text-xs text-slate-500">{batch.sheet_name} · {batch.total_rows} rows · {batch.mapped_rows} validated · {batch.rejected_rows} rejected</p>
                        </div>
                        <Badge variant="outline" className={statusStyle(batch.status)}>{humanize(batch.status)}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section aria-labelledby="saved-mappings-heading">
                <h3 id="saved-mappings-heading" className="mb-3 text-sm font-semibold text-slate-800">Mappings</h3>
                {!center?.mappings.length ? <p className="text-sm text-slate-500">No saved mappings have been returned for this workspace.</p> : (
                  <ul className="space-y-2">
                    {center.mappings.map(mapping => (
                      <li key={mapping.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{mapping.name}</p>
                          <p className="text-xs text-slate-500">{entityLabels[mapping.entity_type] || humanize(mapping.entity_type)} · version {mapping.version}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className={statusStyle(mapping.status)}>{humanize(mapping.status)}</Badge>
                          {canAdmin && mapping.status !== "approved" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy !== ""}
                              onClick={() => void approveMapping(mapping.id)}
                            >
                              {busy === `approve:${mapping.id}` ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                              Approve
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </CardContent>
          </Card>
        </>
      )}
    </main>
  );
}
