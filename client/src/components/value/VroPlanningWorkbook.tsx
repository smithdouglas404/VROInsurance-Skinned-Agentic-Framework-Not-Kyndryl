import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { VroObjectiveProject } from "@shared/vroObjectives";
import { isOpportunityRecord, type BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import { queryClient, tenantFetch } from "@/lib/queryClient";
import {
  createVroPlanningWorkbook, parseVroPlanningWorkbook, type WorkbookCaseReview,
  type WorkbookContext, type WorkbookCostReview,
} from "@/lib/vroPlanningWorkbook";
import { previewFocusBillingExport, validateFocusBillingMappings } from "@shared/vroFocusBilling";
import { formatFiniteNumber } from "@/lib/formatters";

type LifecycleResponse = {
  cases: { lifecycle: BusinessCaseLifecycle }[];
  divisions: { id: string; name: string }[];
  canEdit: boolean;
  role: string;
  configId?: string;
};
type ObjectivesResponse = { configId: string; projects: VroObjectiveProject[] };
type WorkbookPreview = { cases: WorkbookCaseReview[]; costs: WorkbookCostReview | null };

async function requestJson<T>(url: string, configId: string): Promise<T> {
  const response = await tenantFetch(url, { headers: { "x-config-id": configId } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body as T;
}

function isAdmin(role: string) {
  return role.toLowerCase().includes("admin");
}

function money(value: number, currency = "EUR") {
  return new Intl.NumberFormat(undefined, { style: "currency", currency, notation: "compact", maximumFractionDigits: 2 }).format(value);
}

export function VroPlanningWorkbook({
  configId,
  onReviewCase,
}: {
  configId: string;
  onReviewCase?: (proposal: WorkbookCaseReview) => void;
}) {
  const [preview, setPreview] = useState<WorkbookPreview | null>(null);
  const [filename, setFilename] = useState("");
  const [fileError, setFileError] = useState("");
  const [status, setStatus] = useState("");
  const [approved, setApproved] = useState(false);
  const [rationale, setRationale] = useState("");
  const [pending, setPending] = useState(false);
  const currentContextRef = useRef({ configId, context: null as WorkbookContext | null });
  const lifecycleQuery = useQuery({
    queryKey: ["/api/business-case-lifecycle", { configId }],
    enabled: !!configId,
    queryFn: async () => {
      const body = await requestJson<LifecycleResponse>("/api/business-case-lifecycle", configId);
      if (!Array.isArray(body.cases) || !Array.isArray(body.divisions) || typeof body.role !== "string")
        throw new Error("The Business Case lifecycle response was incomplete.");
      if (body.configId && body.configId !== configId)
        throw new Error("The Business Case lifecycle belongs to another company.");
      return body;
    },
  });
  const objectivesQuery = useQuery({
    queryKey: ["vro-objectives", configId],
    enabled: !!configId,
    queryFn: async () => {
      const body = await requestJson<ObjectivesResponse>("/api/vro-objectives", configId);
      if (body.configId !== configId) throw new Error("The VRO objectives belong to another company.");
      if (!Array.isArray(body.projects)) throw new Error("The VRO objectives response did not include projects.");
      return body;
    },
  });

  useEffect(() => {
    setPreview(null);
    setFilename("");
    setFileError("");
    setStatus("");
    setApproved(false);
    setRationale("");
  }, [configId, lifecycleQuery.data, objectivesQuery.data]);

  const context = useMemo<WorkbookContext | null>(() => {
    const lifecycle = lifecycleQuery.data;
    const objectives = objectivesQuery.data;
    if (!lifecycle || !objectives || objectives.configId !== configId) return null;
    if (lifecycle.configId && lifecycle.configId !== configId) return null;
    return {
      cases: lifecycle.cases.map(item => item.lifecycle).filter(record => !isOpportunityRecord(record)),
      projects: objectives.projects,
      segments: lifecycle.divisions,
    };
  }, [lifecycleQuery.data, objectivesQuery.data, configId]);
  currentContextRef.current = { configId, context };
  const planningTotal = useMemo(
    () => (context?.projects ?? []).reduce((sum, project) => sum + (Number.isFinite(project.annualTechRunEuros) && project.annualTechRunEuros > 0 ? Math.round(project.annualTechRunEuros * 100) / 100 : 0), 0),
    [context],
  );
  const admin = isAdmin(lifecycleQuery.data?.role ?? "");
  const costPreview = preview?.costs ? previewFocusBillingExport(preview.costs.billingExport) : null;
  const changedCases = preview?.cases.filter(item => item.changes.length > 0 && !item.error) ?? [];
  const unchangedCount = preview?.cases.filter(item => item.changes.length === 0 && !item.error).length ?? 0;
  const rowErrors = preview?.cases.filter(item => item.error) ?? [];
  const ready = !!context && !lifecycleQuery.isError && !objectivesQuery.isError;

  function clearPreview() {
    setPreview(null);
    setFilename("");
    setFileError("");
    setStatus("");
    setApproved(false);
    setRationale("");
  }

  function download(mode: "data" | "template") {
    if (!context) return;
    try {
      const buffer = createVroPlanningWorkbook(context, mode);
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = mode === "data" ? "VRO-planning-current-data.xlsx" : "VRO-planning-template.xlsx";
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setFileError("");
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "The workbook could not be created.");
    }
  }

  async function selectWorkbook(file?: File) {
    clearPreview();
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setFileError("Choose an Excel workbook with the .xlsx extension.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFileError("Maximum workbook size is 5 MB.");
      return;
    }
    if (!context) {
      setFileError("Wait for the current company data to finish loading, then select the workbook again.");
      return;
    }
    const contextAtStart = context;
    const tenantAtStart = configId;
    setFilename(file.name);
    try {
      const data = await file.arrayBuffer();
      if (currentContextRef.current.configId !== tenantAtStart || currentContextRef.current.context !== contextAtStart) return;
      setPreview(parseVroPlanningWorkbook(data, contextAtStart, file.name));
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "The workbook could not be read.");
    }
  }

  async function importCosts() {
    if (!preview?.costs || !costPreview || pending || !admin) return;
    try {
      const importConfigId = configId;
      const mappings = preview.costs.mappings;
      validateFocusBillingMappings(preview.costs.billingExport.rows.length, mappings, {
        approved, rationale,
      });
      setPending(true);
      setFileError("");
      setStatus("");
      const response = await tenantFetch("/api/vro/focus-billing/import", {
        method: "POST",
        headers: { "x-config-id": importConfigId, "Content-Type": "application/json" },
        body: JSON.stringify({
          billingExport: preview.costs.billingExport,
          mappings,
          approval: { approved: true, rationale: rationale.trim() },
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || `Import failed (${response.status})`);
      const importedRows = Number(body.importedRows);
      if (!Number.isFinite(importedRows) || importedRows < 0)
        throw new Error("The import response did not include a valid imported-row count.");
      await queryClient.invalidateQueries({ queryKey: ["vro-focus-billing", importConfigId] });
      if (currentContextRef.current.configId === importConfigId) {
        setStatus(importedRows === 0
          ? "These cost rows are already current; no additional rows were imported."
          : `Imported ${importedRows} cost rows. Project budgets, baselines and savings were not changed.`);
        setApproved(false);
        setRationale("");
      }
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "Cost import failed.");
    } finally {
      setPending(false);
    }
  }

  return <section className="vro-service-catalog__focus-import" aria-labelledby="vro-planning-workbook-title" id="vro-planning-workbook">
    <h3 id="vro-planning-workbook-title">Excel planning workbook</h3>
    <p>Work with current business-case and project inputs in Excel. Upload previews proposals only; case changes must be reviewed and saved in Business Cases. Planning costs are separate from imported source bills.</p>

    {lifecycleQuery.isLoading || objectivesQuery.isLoading ? <p role="status">Loading current company planning data…</p>
      : lifecycleQuery.isError || objectivesQuery.isError ? <div role="alert" className="text-sm text-destructive">
        <p>{lifecycleQuery.error instanceof Error ? lifecycleQuery.error.message : objectivesQuery.error instanceof Error ? objectivesQuery.error.message : "Planning data could not be loaded."}</p>
        <button type="button" className="mt-1 rounded border px-3 py-1.5" onClick={() => { void lifecycleQuery.refetch(); void objectivesQuery.refetch(); }}>Retry</button>
      </div>
        : ready && <div className="mb-3 rounded border p-3 text-sm">
          <strong>Annual planning cost · {money(planningTotal)} / year</strong>
          <p className="mt-1">Derived from the current projects’ annual technology run costs; reconciles to project inputs. This is an allocation for planning, not an invoice or source bill.</p>
        </div>}

    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={!ready || pending} className="rounded border px-3 py-1.5 text-sm disabled:opacity-50" onClick={() => download("data")}>Download current data (.xlsx)</button>
      <button type="button" disabled={!ready || pending} className="rounded border px-3 py-1.5 text-sm disabled:opacity-50" onClick={() => download("template")}>Download template (.xlsx)</button>
      <label className="cursor-pointer rounded border px-3 py-1.5 text-sm">
        Upload workbook
        <input className="sr-only" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={!ready || pending}
          onChange={event => { void selectWorkbook(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
      </label>
    </div>
    {fileError && <p role="alert" className="mt-2 text-sm text-destructive">{fileError}</p>}
    {status && <p role="status" className="mt-2 text-sm">{status}</p>}

    {preview && <div className="mt-4 space-y-4 rounded border p-3">
      <div>
        <h4 className="font-semibold">Preview · {filename}</h4>
        <p className="text-sm">{changedCases.length} changed business-case row(s) · {unchangedCount} unchanged row(s) · {rowErrors.length} row error(s)</p>
      </div>
      {rowErrors.length > 0 && <div role="alert" className="text-sm text-destructive">
        <strong>Business Case Data errors</strong>
        <ul className="list-disc pl-5">{rowErrors.map(item => <li key={`${item.rowNumber}-${item.caseId}`}>Row {item.rowNumber} · {item.caseId || "no ID"}: {item.error}</li>)}</ul>
      </div>}
      {changedCases.length > 0 && <div>
        <h4 className="font-semibold">Proposed business-case fields</h4>
        <ul className="mt-1 space-y-2 text-sm">{changedCases.map(item => <li className="flex flex-wrap items-center justify-between gap-2 border-t pt-2" key={`${item.rowNumber}-${item.caseId}`}>
          <span><strong>{item.caseId}</strong> · Row {item.rowNumber}<br />Changed fields: {item.changes.join(", ")}</span>
          {onReviewCase
            ? <button type="button" className="rounded border px-3 py-1.5" onClick={() => onReviewCase(item)}>Review in Business Case</button>
            : <a className="rounded border px-3 py-1.5" href={`/dashboard?tab=business-cases&case=${encodeURIComponent(item.caseId)}`}>Review in Business Case</a>}
        </li>)}</ul>
        <p className="mt-2 text-sm">Workbook values are proposals only. Review in the normal Business Cases form and use its existing save and approval rules; upload does not save case changes.</p>
      </div>}
      {costPreview && <div className="space-y-3">
        <div>
          <h4 className="font-semibold">Cloud &amp; AI cost proposals · {costPreview.rowCount} rows</h4>
          <p className="text-sm">Planning and source totals are kept separate. These records do not change project budgets, baselines or savings.</p>
          <p className="text-sm">Planning: {Object.entries(costPreview.totalsByBasis.planning).map(([currency, total]) => `${currency} ${formatFiniteNumber(total, { maximumFractionDigits: 6 })}`).join(" · ") || "—"} / Source: {Object.entries(costPreview.totalsByBasis.source).map(([currency, total]) => `${currency} ${formatFiniteNumber(total, { maximumFractionDigits: 6 })}`).join(" · ") || "—"}</p>
        </div>
        <div className="max-h-72 overflow-auto rounded border">
          <table className="w-full text-left text-xs">
            <thead><tr>{["Provider", "Resource", "Period", "Currency", "Cost", "Project", "Data basis"].map(label => <th className="p-2" key={label}>{label}</th>)}</tr></thead>
            <tbody>{costPreview.rows.map((row, index) => {
              const projectId = preview.costs!.mappings.find(mapping => mapping.rowIndex === index)?.projectId;
              const project = context?.projects.find(item => item.projectId === projectId);
              return <tr className="border-t" key={`${row.resource}-${index}`}>
                <td className="p-2">{row.provider || costPreview.provider}</td><td className="p-2">{row.resource}</td>
                <td className="p-2">{row.billingPeriod.start}–{row.billingPeriod.end}</td><td className="p-2">{row.currency}</td>
                <td className="p-2">{formatFiniteNumber(row.cost, { maximumFractionDigits: 6 })}</td><td className="p-2">{project?.name || projectId}</td>
                <td className="p-2">{row.dataBasis || "source"}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        {!admin ? <p className="text-sm">Only an administrator can submit cost imports. Proposals remain available for review.</p> : <>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={approved} onChange={event => setApproved(event.target.checked)} />
            <span>I explicitly approve importing these cost rows and their project mappings.</span>
          </label>
          <label className="block text-sm">Approval rationale
            <input className="mt-1 block w-full rounded border bg-background p-2" value={rationale} onChange={event => setRationale(event.target.value)} placeholder="Explain the approval basis" />
          </label>
          <button type="button" disabled={pending || !approved || !rationale.trim()} className="rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground disabled:opacity-50" onClick={() => void importCosts()}>
            {pending ? "Importing…" : "Import approved cost rows"}
          </button>
        </>}
      </div>}
    </div>}
  </section>;
}
