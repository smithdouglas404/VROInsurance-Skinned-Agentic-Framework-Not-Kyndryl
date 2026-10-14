import { formatCompactCurrency } from "@shared/compactCurrency";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowDownUp, Check, FileUp, RefreshCw, Save, ShieldCheck } from "lucide-react";
import { tenantFetch } from "@/lib/queryClient";

type ReconciliationRow = {
  id: string;
  filename: string;
  sourceRow: number | string;
  sourceId: string;
  entryType: string;
  amount: string;
  currency: string;
  periodStart: string;
  periodEnd: string;
  ledgerReference: string;
  opportunityId: string | null;
  fxRate: string | null;
  fxSource: string | null;
  fxEffectiveDate: string | null;
  note: string | null;
  postedEntryId: string | null;
  convertedAmount: string | null;
  difference: string | null;
  status: "matched" | "difference" | "unmatched" | "needs_fx";
  issues: string[];
  matchedLedgerEntryId: string | null;
  matchedLedgerAmount: string | null;
  ledgerVerificationStatus: string | null;
  canPost: boolean;
};

type ReconciliationResponse = {
  dealCurrency: string;
  rows: ReconciliationRow[];
  opportunities: { id: string; title: string; status: string }[];
};

type Draft = Pick<ReconciliationRow,
  "opportunityId" | "amount" | "currency" | "periodStart" | "periodEnd" |
  "ledgerReference" | "entryType" | "fxRate" | "fxSource" | "fxEffectiveDate" | "note"
>;

async function reconciliationApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await tenantFetch(path, {
    ...init,
    headers: {
      ...(init?.headers || {}),
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body as T;
}

const fieldClass = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100";
const labelClass = "block text-[11px] font-semibold text-slate-600";
const buttonClass = "inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const entryTypes = ["realized_savings", "integration_cost", "dissynergy", "adjustment"];

function draftFromRow(row: Draft): Draft {
  return {
    opportunityId: row.opportunityId,
    amount: row.amount,
    currency: row.currency,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    ledgerReference: row.ledgerReference,
    entryType: row.entryType,
    fxRate: row.fxRate ?? "",
    fxSource: row.fxSource ?? "",
    fxEffectiveDate: row.fxEffectiveDate ?? "",
    note: row.note ?? "",
  };
}

function displayAmount(value: string | null | undefined, currency: string) {
  if (value == null || value === "") return "—";
  const clean = value.replaceAll(",", "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(clean)) return `${value} ${currency || "(currency missing)"}`;
  if (!/^[A-Z]{3}$/i.test(currency)) return `${value} (currency missing)`;
  const amount = Number(clean);
  if (Math.abs(amount) >= 1_000_000) return formatCompactCurrency(amount, currency);
  const [whole, fraction = ""] = clean.replace("-", "").split(".");
  return `${currency} ${clean.startsWith("-") ? "-" : ""}${new Intl.NumberFormat(undefined).format(BigInt(whole))}.${fraction.padEnd(2, "0")}`;
}

function dateLabel(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

export function MnaFinanceReconciliation({ dealId, tenantId }: { dealId: string; tenantId: string }) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [classification, setClassification] = useState<"owner_entered" | "modeled_demo" | "public_source">("owner_entered");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const basePath = `/api/mna/deals/${encodeURIComponent(dealId)}/reconciliation`;
  const reconciliationKey = ["/api/mna/deals", tenantId, dealId, "reconciliation"];
  const detailKey = ["/api/mna/deals", tenantId, dealId];

  const query = useQuery({
    queryKey: reconciliationKey,
    queryFn: () => reconciliationApi<ReconciliationResponse>(basePath),
  });
  const rows = query.data?.rows ?? [];
  const selectedRow = useMemo(() => rows.find((row) => row.id === selectedId) ?? null, [rows, selectedId]);
  const opportunities = query.data?.opportunities ?? [];
  const invalidate = async () => Promise.all([
    queryClient.invalidateQueries({ queryKey: reconciliationKey }),
    queryClient.invalidateQueries({ queryKey: detailKey }),
  ]);

  const importMutation = useMutation({
    mutationFn: (payload: { filename: string; csvText: string; dataClassification: typeof classification }) =>
      reconciliationApi<{ imported: number; sourceId: string; alreadyImported: boolean }>(`${basePath}/import`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: async (result) => {
      setActionError("");
      setSuccessMessage(result.alreadyImported ? "This CSV was already imported; existing rows are retained." : `${result.imported} reconciliation rows imported.`);
      await invalidate();
    },
    onError: (error) => setActionError(error.message),
  });
  const saveMutation = useMutation({
    mutationFn: ({ rowId, values }: { rowId: string; values: Draft }) =>
      reconciliationApi<Draft>(`${basePath}/${encodeURIComponent(rowId)}`, { method: "PATCH", body: JSON.stringify(values) }),
    onSuccess: async (saved) => {
      setActionError("");
      setDraft(draftFromRow(saved));
      setSuccessMessage("Reconciliation draft saved.");
      await invalidate();
    },
    onError: (error) => setActionError(error.message),
  });
  const postMutation = useMutation({
    mutationFn: (rowId: string) =>
      reconciliationApi(`${basePath}/${encodeURIComponent(rowId)}/post`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: async () => {
      setActionError("");
      setSuccessMessage("Pending value entry created. Finance review is still required.");
      await invalidate();
    },
    onError: (error) => setActionError(error.message),
  });

  async function importFile(file?: File) {
    if (!file) return;
    setActionError("");
    setSuccessMessage("");
    if (file.size > 1024 * 1024) {
      setActionError("CSV must be 1 MB or smaller.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    try {
      const csvText = await file.text();
      importMutation.mutate({ filename: file.name, csvText, dataClassification: classification });
    } catch {
      setActionError("Could not read this file. Choose a readable CSV and try again.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function selectRow(row: ReconciliationRow) {
    setSelectedId(row.id);
    setDraft(draftFromRow(row));
    setActionError("");
    setSuccessMessage("");
  }

  function updateDraft(patch: Partial<Draft>) {
    setDraft((current) => current ? { ...current, ...patch } : current);
  }

  function downloadTemplate() {
    const csv = "amount,currency,entry_type,period_start,period_end,ledger_reference,opportunity_id,fx_rate,fx_source,fx_effective_date,note\r\n12500.00,EUR,realized_savings,2025-01-01,2025-01-31,GL-1234,Opportunity title or ID,1.08,ECB reference,2025-01-31,Source note\r\n";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "mna-reconciliation-template.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="overflow-hidden rounded-xl border border-teal-200 bg-white shadow-sm" aria-labelledby="finance-reconciliation-heading">
      <div className="border-b border-teal-100 bg-[#f0f7f5] px-5 py-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2">
              <ArrowDownUp className="h-4 w-4 text-teal-800" />
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-teal-800">Finance control · evidence first</p>
            </div>
            <h2 id="finance-reconciliation-heading" className="mt-1 text-lg font-bold tracking-tight text-slate-950">Source-to-ledger reconciliation</h2>
            <p className="mt-1 text-xs leading-5 text-slate-600">
              Reconcile durable CSV imports against finance records. Matched means a reference-level match only—not finance approval. No live GL connection; imported rows never create realized savings automatically.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonClass} onClick={downloadTemplate}>CSV template</button>
            <button type="button" className={buttonClass} onClick={() => query.refetch()} disabled={query.isFetching}>
              <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? "animate-spin" : ""}`} /> Refresh
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3 rounded-lg border border-teal-100 bg-white/80 p-3">
          <label className={`${labelClass} min-w-48 flex-1`}>Import classification
            <select className={fieldClass} value={classification} onChange={(event) => setClassification(event.target.value as typeof classification)}>
              <option value="owner_entered">Owner entered</option>
              <option value="modeled_demo">Modeled demo</option>
              <option value="public_source">Public source</option>
            </select>
          </label>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" aria-label="Choose reconciliation CSV" onChange={(event) => void importFile(event.target.files?.[0])} />
          <button type="button" className="inline-flex items-center gap-2 rounded-md bg-teal-800 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-teal-900 disabled:opacity-50" onClick={() => fileRef.current?.click()} disabled={importMutation.isPending}>
            <FileUp className="h-4 w-4" />{importMutation.isPending ? "Importing…" : "Import CSV"}
          </button>
          <p className="basis-full text-[10px] leading-4 text-slate-500">Maximum 1 MB. Required columns: amount, currency, entry_type, period_start, period_end, ledger_reference, opportunity_id. Invalid and unmatched rows are retained for review.</p>
        </div>
        {actionError && <div role="alert" className="mt-3 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{actionError}</div>}
        {successMessage && <p role="status" className="mt-3 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900"><Check className="h-3.5 w-3.5" />{successMessage}</p>}
      </div>

      {query.isLoading ? (
        <div className="space-y-2 p-5" aria-label="Loading reconciliation">
          <div className="h-11 animate-pulse rounded bg-slate-100" /><div className="h-14 animate-pulse rounded bg-slate-100" /><div className="h-14 animate-pulse rounded bg-slate-100" />
        </div>
      ) : query.isError ? (
        <div role="alert" className="m-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span>{(query.error as Error).message}</span><button type="button" className="font-semibold underline" onClick={() => query.refetch()}>Retry</button>
        </div>
      ) : rows.length === 0 ? (
        <div className="m-5 rounded-lg border border-dashed border-teal-200 bg-[#f8fbfa] px-5 py-8 text-center">
          <FileUp className="mx-auto h-6 w-6 text-teal-700" />
          <p className="mt-2 text-sm font-semibold text-slate-800">No reconciliation rows yet</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">Import a finance CSV to preserve source rows—including incomplete matches—for human review.</p>
        </div>
      ) : (
        <div className="grid min-w-0 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
              <div><span className="text-sm font-bold text-slate-900">{rows.length} source {rows.length === 1 ? "row" : "rows"}</span><span className="ml-2 text-xs text-slate-500">Deal currency: {query.data?.dealCurrency}</span></div>
              <p className="text-[10px] text-slate-500">FX direction: original currency → deal currency</p>
            </div>
            <div className="max-h-[660px] overflow-auto">
              <table className="w-full min-w-[1050px] text-left text-xs">
                <thead className="sticky top-0 z-10 bg-[#f7f9f8] text-[10px] uppercase tracking-wide text-slate-500">
                  <tr><th className="px-4 py-2.5">Status / source</th><th className="px-3 py-2.5">Original</th><th className="px-3 py-2.5">Deal amount</th><th className="px-3 py-2.5">Ledger amount</th><th className="px-3 py-2.5">Signed difference</th><th className="px-3 py-2.5">Period / reference</th><th className="px-3 py-2.5">Opportunity</th></tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const selected = row.id === selectedId;
                    const statusStyle = row.status === "matched" ? "bg-emerald-100 text-emerald-900" : row.status === "difference" ? "bg-amber-100 text-amber-900" : row.status === "needs_fx" ? "bg-rose-100 text-rose-900" : "bg-slate-200 text-slate-700";
                    return (
                      <tr key={row.id} onClick={() => selectRow(row)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") selectRow(row); }} tabIndex={0} aria-selected={selected} className={`cursor-pointer border-b border-slate-100 align-top transition-colors hover:bg-teal-50/60 ${selected ? "bg-teal-50" : ""}`}>
                        <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-[9px] font-bold uppercase tracking-wide ${statusStyle}`}>{row.status.replaceAll("_", " ")}</span><p className="mt-1.5 max-w-44 truncate font-semibold text-slate-800" title={row.filename}>{row.filename}</p><p className="mt-0.5 text-[10px] text-slate-500">Source row {row.sourceRow}</p></td>
                        <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-800">{displayAmount(row.amount, row.currency)}<span className="ml-1 text-[10px] font-medium text-slate-500">{row.currency}</span></td>
                        <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-800">{displayAmount(row.convertedAmount, query.data?.dealCurrency || "")}<p className="mt-1 text-[10px] font-normal text-slate-500">{row.fxRate ? `Rate ${row.fxRate} ${row.currency} → ${query.data?.dealCurrency}` : "FX details pending"}</p></td>
                        <td className="whitespace-nowrap px-3 py-3 text-slate-700">{displayAmount(row.matchedLedgerAmount, query.data?.dealCurrency || "")}<p className="mt-1 text-[10px] text-slate-500">{row.ledgerVerificationStatus || (row.matchedLedgerEntryId ? "linked entry" : "not linked")}</p></td>
                        <td className={`whitespace-nowrap px-3 py-3 font-semibold ${Number(row.difference) < 0 ? "text-rose-800" : Number(row.difference) > 0 ? "text-amber-800" : "text-slate-700"}`}>{displayAmount(row.difference, query.data?.dealCurrency || "")}</td>
                        <td className="px-3 py-3 text-slate-600"><p>{dateLabel(row.periodStart)} – {dateLabel(row.periodEnd)}</p><p className="mt-1 max-w-36 truncate font-medium text-slate-800" title={row.ledgerReference}>{row.ledgerReference || "No ledger ref"}</p></td>
                        <td className="max-w-40 px-3 py-3 text-slate-600">{opportunities.find((opportunity) => opportunity.id === row.opportunityId)?.title || (row.opportunityId ? "Unknown opportunity" : "Unallocated")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="border-t border-slate-100 px-5 py-3 text-[10px] leading-4 text-slate-500"><ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-teal-800" />A row can be matched and still require finance approval. Posting creates a <strong className="text-slate-700">pending</strong> value entry only.</div>
          </div>

          <aside className="border-t border-slate-200 bg-[#fbfcfb] p-4 xl:border-l xl:border-t-0">
            {!selectedRow || !draft ? (
              <div className="flex min-h-44 flex-col items-center justify-center text-center">
                <ArrowDownUp className="h-5 w-5 text-teal-700" /><p className="mt-2 text-sm font-semibold text-slate-800">Inspect a source row</p><p className="mt-1 max-w-56 text-xs leading-5 text-slate-500">Select any imported row to review its evidence, edit reconciliation fields, or stage a pending entry.</p>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-teal-800">Row review</p><h3 className="mt-1 truncate text-sm font-bold text-slate-950" title={selectedRow.filename}>{selectedRow.filename} · {selectedRow.sourceRow}</h3></div>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold uppercase ${selectedRow.postedEntryId ? "bg-slate-200 text-slate-700" : "bg-amber-100 text-amber-900"}`}>{selectedRow.postedEntryId ? "Posted" : "Draft"}</span>
                </div>
                <div className="mt-3 rounded-md border border-slate-200 bg-white p-3 text-[11px]">
                  <div className="flex justify-between gap-2"><span className="text-slate-500">Original amount</span><strong className="text-slate-900">{displayAmount(selectedRow.amount, selectedRow.currency)}</strong></div>
                  <div className="mt-2 flex justify-between gap-2"><span className="text-slate-500">Converted · {query.data?.dealCurrency}</span><strong className="text-slate-900">{displayAmount(selectedRow.convertedAmount, query.data?.dealCurrency || "")}</strong></div>
                  <div className="mt-2 flex justify-between gap-2"><span className="text-slate-500">Ledger amount</span><strong className="text-slate-900">{displayAmount(selectedRow.matchedLedgerAmount, query.data?.dealCurrency || "")}</strong></div>
                  <div className="mt-2 flex justify-between gap-2 border-t border-slate-100 pt-2"><span className="text-slate-500">Signed difference</span><strong className="text-slate-900">{displayAmount(selectedRow.difference, query.data?.dealCurrency || "")}</strong></div>
                </div>
                {selectedRow.issues.length > 0 && <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-amber-900">Review issues</p><ul className="mt-1 list-inside list-disc space-y-1 text-[11px] leading-4 text-amber-900">{selectedRow.issues.map((issue, index) => <li key={`${index}-${issue}`}>{issue}</li>)}</ul></div>}
                {selectedRow.matchedLedgerEntryId && <p className="mt-2 text-[10px] text-slate-500">Ledger entry ID: <span className="font-mono text-slate-700">{selectedRow.matchedLedgerEntryId}</span></p>}

                {selectedRow.postedEntryId ? (
                  <div className="mt-4 rounded-md border border-slate-200 bg-slate-100 p-3 text-xs leading-5 text-slate-600"><strong className="text-slate-800">Posted rows are read-only.</strong><br />This row has created a pending value entry for independent finance review. Posting did not approve it.</div>
                ) : (
                  <fieldset className="mt-4 space-y-3">
                    <legend className="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-600">Editable reconciliation draft</legend>
                    <label className={labelClass}>Linked opportunity<select className={fieldClass} value={draft.opportunityId ?? ""} onChange={(event) => updateDraft({ opportunityId: event.target.value || null })}><option value="">Unallocated</option>{opportunities.map((opportunity) => <option key={opportunity.id} value={opportunity.id}>{opportunity.title}</option>)}</select></label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className={labelClass}>Amount<input className={fieldClass} inputMode="decimal" value={draft.amount} onChange={(event) => updateDraft({ amount: event.target.value })} /></label>
                      <label className={labelClass}>Currency<input className={fieldClass} maxLength={3} value={draft.currency} onChange={(event) => updateDraft({ currency: event.target.value.toUpperCase() })} /></label>
                      <label className={labelClass}>Period start<input className={fieldClass} type="date" value={draft.periodStart} onChange={(event) => updateDraft({ periodStart: event.target.value })} /></label>
                      <label className={labelClass}>Period end<input className={fieldClass} type="date" value={draft.periodEnd} onChange={(event) => updateDraft({ periodEnd: event.target.value })} /></label>
                    </div>
                    <label className={labelClass}>Entry type<select className={fieldClass} value={draft.entryType} onChange={(event) => updateDraft({ entryType: event.target.value })}>{entryTypes.map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}</select></label>
                    <label className={labelClass}>Ledger reference<input className={fieldClass} value={draft.ledgerReference} onChange={(event) => updateDraft({ ledgerReference: event.target.value })} /></label>
                    <div className="rounded-md border border-teal-100 bg-teal-50/60 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-teal-900">FX provenance · {draft.currency} → {query.data?.dealCurrency}</p>
                      <p className="mt-1 text-[10px] leading-4 text-slate-600">Enter an explicit rate, source, and effective date. No implicit or live FX feed is applied.</p>
                      <label className={`${labelClass} mt-2`}>Rate<input className={fieldClass} inputMode="decimal" value={draft.fxRate ?? ""} onChange={(event) => updateDraft({ fxRate: event.target.value })} placeholder="Required when currencies differ" /></label>
                      <label className={`${labelClass} mt-2`}>Source<input className={fieldClass} value={draft.fxSource ?? ""} onChange={(event) => updateDraft({ fxSource: event.target.value })} placeholder="Rate provenance" /></label>
                      <label className={`${labelClass} mt-2`}>Effective date<input className={fieldClass} type="date" value={draft.fxEffectiveDate ?? ""} onChange={(event) => updateDraft({ fxEffectiveDate: event.target.value })} /></label>
                    </div>
                    <label className={labelClass}>Reviewer note<textarea className={fieldClass} rows={2} value={draft.note ?? ""} onChange={(event) => updateDraft({ note: event.target.value })} /></label>
                    <button type="button" className={`${buttonClass} w-full`} onClick={() => saveMutation.mutate({ rowId: selectedRow.id, values: draft })} disabled={saveMutation.isPending}>
                      <Save className="h-3.5 w-3.5" />{saveMutation.isPending ? "Saving…" : "Save reconciliation"}
                    </button>
                    <button type="button" className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-teal-800 px-3 py-2 text-xs font-bold text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => postMutation.mutate(selectedRow.id)} disabled={!selectedRow.canPost || postMutation.isPending || saveMutation.isPending || JSON.stringify(draft) !== JSON.stringify(draftFromRow(selectedRow))}>
                      <ShieldCheck className="h-3.5 w-3.5" />{postMutation.isPending ? "Creating pending entry…" : "Create pending value entry"}
                    </button>
                    {!selectedRow.canPost && <p className="text-center text-[10px] leading-4 text-slate-500">Posting unavailable until required source, period, ledger, and FX checks are satisfied.</p>}
                    {JSON.stringify(draft) !== JSON.stringify(draftFromRow(selectedRow)) && <p className="text-center text-[10px] leading-4 text-amber-700">Save your changes before creating a pending entry.</p>}
                  </fieldset>
                )}
              </>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}
