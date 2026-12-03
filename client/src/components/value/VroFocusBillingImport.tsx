import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { tenantFetch } from "@/lib/queryClient";
import type { VroObjectiveProject } from "@shared/vroObjectives";
import {
  previewFocusBillingExport, validateFocusBillingExport, validateFocusBillingMappings,
  type FocusBillingExport,
} from "@shared/vroFocusBilling";
import { VroPlanningWorkbook } from "./VroPlanningWorkbook";
import { formatFiniteNumber } from "@/lib/formatters";

type ImportedRecord = {
  id: string;
  batchId: string;
  provider: string;
  sourceExportName: string;
  sourceRowIndex: number;
  resource: string;
  resourceId: string | null;
  periodStart: string;
  periodEnd: string;
  currency: string;
  cost: string;
  projectId: string;
  serviceHub: string;
  operatingEntity: string;
  mappingApprovedBy: string;
  importedBy: string;
  importedAt: string;
  sourceRow?: { dataBasis?: "planning" | "source" };
};

export function VroFocusBillingImport({
  configId,
  projects,
}: {
  configId: string;
  projects: VroObjectiveProject[];
}) {
  const queryClient = useQueryClient();
  const [json, setJson] = useState("");
  const [sourceExport, setSourceExport] = useState<unknown>(null);
  const [exportData, setExportData] = useState<FocusBillingExport | null>(null);
  const [mappings, setMappings] = useState<string[]>([]);
  const [ownerApproved, setOwnerApproved] = useState(false);
  const [approvalRationale, setApprovalRationale] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [recordsVisible, setRecordsVisible] = useState(false);
  const recordsQuery = useQuery({
    queryKey: ["vro-focus-billing", configId],
    enabled: recordsVisible,
    queryFn: async () => {
      const response = await tenantFetch("/api/vro/focus-billing", { headers: { "x-config-id": configId } });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
      return body.records as ImportedRecord[];
    },
  });

  function resetPreview(value: string) {
    setJson(value);
    setSourceExport(null);
    setExportData(null);
    setMappings([]);
    setOwnerApproved(false);
    setError("");
    setMessage("");
  }

  function validateAndPreview() {
    try {
      const source = JSON.parse(json);
      const validated = validateFocusBillingExport(source);
      setSourceExport(source);
      setExportData(validated);
      setMappings(validated.rows.map(() => ""));
      setError("");
      setMessage("");
    } catch (caught) {
      setExportData(null);
      setError(caught instanceof Error ? caught.message : "Could not validate billing export.");
    }
  }

  async function importExport() {
    if (!exportData) return;
    try {
      validateFocusBillingMappings(exportData.rows.length,
        mappings.map((projectId, rowIndex) => ({ rowIndex, projectId })),
        { approved: ownerApproved, rationale: approvalRationale });
      setPending(true);
      setError("");
      setMessage("");
      const response = await tenantFetch("/api/vro/focus-billing/import", {
        method: "POST",
        headers: { "x-config-id": configId, "Content-Type": "application/json" },
        body: JSON.stringify({
          billingExport: sourceExport,
          mappings: mappings.map((projectId, rowIndex) => ({ rowIndex, projectId })),
          approval: { approved: ownerApproved, rationale: approvalRationale },
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || `Import failed (${response.status})`);
      setMessage(`Imported ${body.importedRows} billing rows from ${exportData.sourceExportName}.`);
      setJson("");
      setSourceExport(null);
      setExportData(null);
      setMappings([]);
      setOwnerApproved(false);
      setApprovalRationale("");
      setRecordsVisible(true);
      await queryClient.invalidateQueries({ queryKey: ["vro-focus-billing", configId] });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Billing import failed.");
    } finally {
      setPending(false);
    }
  }

  const preview = exportData ? previewFocusBillingExport(exportData) : null;
  return <>
    <VroPlanningWorkbook configId={configId} />
    <details className="mt-4">
      <summary className="cursor-pointer text-sm font-semibold">Legacy structured JSON importer and imported source records</summary>
      <section className="vro-service-catalog__focus-import mt-3" aria-labelledby="focus-billing-import-title">
    <h3 id="focus-billing-import-title">Import FOCUS billing export</h3>
    <p>Provider-agnostic structured import only. No cloud APIs are called. Validate and review the source data before saving; imported costs remain separate from modeled project costs. Saving requires an administrator to approve the mapping.</p>
    <label className="block text-sm font-medium">
      Structured JSON export
      <textarea
        aria-label="Structured FOCUS billing JSON"
        className="mt-1 block min-h-36 w-full rounded border bg-background p-2 font-mono text-xs"
        value={json}
        onChange={event => resetPreview(event.target.value)}
        placeholder={'{"provider":"Provider name","sourceExportName":"billing-export.json","rows":[{"resource":"Compute service","resourceId":"resource-123","billingPeriod":{"start":"2025-01-01","end":"2025-01-31"},"currency":"EUR","cost":12.34}]}'}
      />
    </label>
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <label className="text-sm">Or select JSON file <input aria-label="Select billing JSON file" type="file" accept="application/json,.json"
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          if (file) void file.text().then(resetPreview).catch(() => setError("Could not read the selected billing export."));
        }} /></label>
      <button type="button" className="rounded border px-3 py-1.5 text-sm" onClick={validateAndPreview}>Validate and preview</button>
    </div>
    {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}
    {preview && <div className="mt-4 space-y-3">
      <div className="rounded border p-3 text-sm">
        <strong>Preview · {preview.provider} · {preview.sourceExportName}</strong>
        <span className="ml-2">{preview.rowCount} rows</span>
        <div className="mt-1">{Object.entries(preview.totalsByCurrency).map(([currency, total]) =>
          <span className="mr-3" key={currency}>{currency} {formatFiniteNumber(total, { maximumFractionDigits: 6 })} total</span>)}</div>
        <ul className="mt-2 list-disc pl-5">{preview.rows.map((row, index) => <li key={`${row.resourceId ?? row.resource}-${index}`}>
          Row {index + 1}: {row.resource}{row.resourceId ? ` (${row.resourceId})` : ""} · {row.billingPeriod.start}–{row.billingPeriod.end} · {row.currency} {row.cost}
        </li>)}</ul>
      </div>
      <div className="space-y-2">
        {preview.rows.map((row, index) => <label className="flex flex-wrap items-center gap-2 text-sm" key={`map-${index}`}>
          <span className="min-w-48">Map {row.resource} to project</span>
          <select aria-label={`Project mapping for billing row ${index + 1}`} className="rounded border bg-background p-1.5"
            value={mappings[index] ?? ""} onChange={event => setMappings(previous =>
              previous.map((value, itemIndex) => itemIndex === index ? event.target.value : value))}>
            <option value="">Choose project (required)</option>
            {projects.map(project => <option key={project.projectId} value={project.projectId}>
              {project.name} · {project.divisionName || "Group"} · {project.divisionName ? `${project.divisionName} Service Hub` : "Group Service Hub"}
            </option>)}
          </select>
        </label>)}
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={ownerApproved} onChange={event => setOwnerApproved(event.target.checked)} />
        <span>I explicitly approve the project mappings above for this billing import.</span>
      </label>
      <label className="block text-sm">
        Mapping approval rationale
        <input aria-label="Mapping approval rationale" className="mt-1 block w-full rounded border bg-background p-2"
          value={approvalRationale} onChange={event => setApprovalRationale(event.target.value)}
          placeholder="Explain the owner-approved mapping basis" />
      </label>
      <button type="button" disabled={pending || !ownerApproved || !approvalRationale.trim() || mappings.some(value => !value)}
        className="rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground disabled:opacity-50" onClick={() => void importExport()}>
        {pending ? "Importing…" : "Import approved billing rows"}
      </button>
    </div>}
    <div className="mt-5">
      <h4 className="font-semibold">Imported source records</h4>
      {!recordsVisible ? <button type="button" className="mt-1 rounded border px-3 py-1.5 text-sm"
        onClick={() => setRecordsVisible(true)}>Load imported records</button>
        : recordsQuery.isLoading ? <p className="text-sm">Loading imported records…</p>
        : recordsQuery.error instanceof Error ? <p role="alert" className="text-sm text-destructive">{recordsQuery.error.message}</p>
          : !recordsQuery.data?.length ? <p className="text-sm">No source billing records have been imported.</p>
            : <ul className="mt-2 space-y-1 text-sm">{recordsQuery.data.map(record => <li key={record.id}>
              {record.provider} · {record.resource} · {record.currency} {record.cost} · {record.periodStart}–{record.periodEnd}
              {" · "}{record.projectId} · {record.operatingEntity} / {record.serviceHub}
              {" · "}source: {record.sourceExportName} (row {record.sourceRowIndex + 1})
              {" · "}data basis: {record.sourceRow?.dataBasis || "source"}
              {" · "}approved by {record.mappingApprovedBy}; imported by {record.importedBy}
            </li>)}</ul>}
    </div>
      </section>
    </details>
  </>;
}
