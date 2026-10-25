import { useMemo, useState } from "react";
import type { KpiMetricCoverage, KpiProjectCoverage } from "@shared/kpiCoverage";
import type { EditableProjectKpi } from "@/lib/projectKpiForm";
import { tenantFetch } from "@/lib/queryClient";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { parseKpiWorkbook, prepareKpiImportRows, type PreparedKpiImportRow } from "@/lib/kpiSpreadsheet";

interface Props {
  configId: string;
  kpis: EditableProjectKpi[];
  metrics: KpiMetricCoverage[];
  projects: KpiProjectCoverage[];
  businessSegments: Array<{ id: string; name: string }>;
  isActive: () => boolean;
  onClose: () => void;
  onImported: () => Promise<void>;
}

export function KpiSpreadsheetImport({ configId, kpis, metrics, projects, businessSegments, isActive, onClose, onImported }: Props) {
  const [prepared, setPrepared] = useState<PreparedKpiImportRow[] | null>(null);
  const [selected, setSelected] = useState<Record<number, boolean>>({});
  const [results, setResults] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const preview = useMemo(() => prepared ?? [], [prepared]);

  const loadFile = async (file?: File) => {
    if (!file) return;
    setError("");
    setResults({});
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error("Choose an Excel .xlsx workbook.");
      const rows = parseKpiWorkbook(await file.arrayBuffer());
      if (!rows.length) throw new Error("The workbook has no KPI rows to preview.");
      const next = prepareKpiImportRows(rows, kpis, metrics, projects, businessSegments);
      setPrepared(next);
      setSelected(Object.fromEntries(next.map((item, index) => [index, !item.error])));
    } catch (cause) {
      setPrepared(null);
      setError(cause instanceof Error ? cause.message : "The Excel workbook could not be read.");
    }
  };

  const importRows = async () => {
    if (busy) return;
    if (!isActive()) {
      setError("Company context changed. Reopen the import for the active company.");
      return;
    }
    const rows = preview.filter((item, index) => selected[index] && !item.error && !results[item.row.rowNumber]);
    if (!rows.length) {
      setError("Select at least one valid row to import.");
      return;
    }
    setBusy(true);
    setError("");
    const nextResults = { ...results };
    try {
      for (const item of rows) {
        if (!isActive()) throw new Error("Company context changed. Remaining rows were not imported.");
        const { row, payload } = item;
        if (!payload) continue;
        const updating = row.action === "UPDATE";
        const body = updating
          ? { ...payload, scope: undefined, changeReason: row.changeReason.trim() }
          : row.id ? { ...payload, id: row.id } : payload;
        const response = await tenantFetch(
          updating ? `/api/kpis/${encodeURIComponent(row.id)}` : "/api/kpis",
          {
            method: updating ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json", "x-config-id": configId },
            body: JSON.stringify(body),
          },
        );
        if (!response.ok) {
          const responseBody = await response.json().catch(() => null);
          throw new Error(`Row ${row.rowNumber}: ${responseBody?.message || responseBody?.error || `KPI could not be saved (${response.status}).`}`);
        }
        nextResults[row.rowNumber] = updating ? "Updated" : "Created";
        setResults({ ...nextResults });
      }
      await onImported();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "KPI import stopped.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl" data-testid="kpi-spreadsheet-import">
        <DialogHeader>
          <DialogTitle>Import KPIs from Excel</DialogTitle>
          <DialogDescription>
            Preview and validate Organization, Business Segment, and Project KPIs before saving. Source-fed organization/business facts remain read-only. Updates retain the existing KPI ID, exact scope owner, and linked-project relationships.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              aria-label="Choose Excel KPI workbook"
              disabled={busy}
              onChange={(event) => void loadFile(event.target.files?.[0])}
              data-testid="kpi-import-file"
            />
            <p className="text-xs text-muted-foreground">Use the downloadable template. Required preview checks include exact project ownership, decimal fields, evidence, scope, and update reasons.</p>
          </div>
          {error && <Alert variant="destructive" role="alert"><AlertTitle>Import issue</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
          {preview.length > 0 && (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="p-2">Import</th><th className="p-2">Row / action</th><th className="p-2">KPI</th>
                      <th className="p-2">Scope / owner</th><th className="p-2">Actual / target</th><th className="p-2">Validation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((item, index) => (
                      <tr key={`${item.row.rowNumber}-${item.row.id}`} className="border-t align-top">
                        <td className="p-2">
                          <input
                            type="checkbox"
                            aria-label={`Import row ${item.row.rowNumber}`}
                            checked={!!selected[index] && !item.error}
                            disabled={busy || !!item.error || !!results[item.row.rowNumber]}
                            onChange={(event) => setSelected((previous) => ({ ...previous, [index]: event.target.checked }))}
                          />
                        </td>
                        <td className="p-2">Row {item.row.rowNumber} · {item.row.action || "Unknown"}</td>
                        <td className="p-2">{item.row.name || "Unnamed KPI"}<div className="text-muted-foreground">{item.row.id || "New ID"}</div></td>
                        <td className="p-2">{item.row.scope || "Missing"}<div className="text-muted-foreground">{item.row.projectId || item.row.businessUnitId || "Organization"}</div></td>
                        <td className="p-2">{item.row.actualUnavailable === "true" || item.row.actualUnavailable === "yes" ? "Unavailable" : item.row.currentValue || "Missing"} / {item.row.targetValue || "Missing"}</td>
                        <td className={`p-2 ${item.error ? "text-rose-700" : "text-emerald-700"}`}>
                          {results[item.row.rowNumber] || item.error || "Valid"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">{preview.filter((item) => !item.error).length} valid · {preview.filter((item) => item.error).length} blocked. Invalid/conflicting rows are never selected for import.</p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
                <Button type="button" disabled={busy || !preview.some((item, index) => !item.error && selected[index] && !results[item.row.rowNumber])} onClick={() => void importRows()}>
                  {busy ? "Importing…" : `Import selected (${preview.filter((item, index) => !item.error && selected[index] && !results[item.row.rowNumber]).length})`}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
