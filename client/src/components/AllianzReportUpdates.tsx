import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { reportPeriod, type ReportUpdateDraft, type ReportUpdatePreview, type ReportUpdateRecord, type ReportUpdateReply } from "@shared/allianzReportUpdates";
import { formatReportedMetricValue } from "@shared/reportedMetricValue";
import { formatFinitePercent } from "@/lib/formatters";

const field = "w-full rounded border px-3 py-2 text-sm";
const button = "rounded border px-3 py-2 text-sm disabled:opacity-40";
const displayMetric = (value: string | number | null | undefined, unit?: string | null) =>
  value == null ? "—" : formatReportedMetricValue(value, unit);
export function AllianzReportUpdates() {
  const company = useCompanyConfig(), client = useQueryClient();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [preview, setPreview] = useState<ReportUpdatePreview | null>(null);
  const [submissionId, setSubmissionId] = useState("");
  const [reason, setReason] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ sourceKeyResultId: "", year: String(new Date().getFullYear()), quarter: "1", kind: "actual",
    current: "", target: "", baseline: "", baselinePeriod: "", asOfDate: new Date().toISOString().slice(0, 10), sourceUrls: "", notes: "" });
  const enabled = company.id === "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";
  const request = async <T,>(path = "", body?: unknown): Promise<T> => {
    const response = await tenantFetch("/api/allianz/report-okr-updates" + path, {
      headers: { "x-config-id": company.id, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "The disclosure could not be saved.");
    return result;
  };
  const query = useQuery<ReportUpdateReply>({ queryKey: ["/api/allianz/report-okr-updates", company.id],
    enabled, queryFn: () => request(), staleTime: 15000 });
  const change = (name: keyof typeof form, value: string) => { setPreview(null); setForm(previous => ({ ...previous, [name]: value, ...(name === "kind" && value === "guidance" ? { current: "" } : {}) })); };
  const run = async (operation: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await operation(); } catch (e) { setError(e instanceof Error ? e.message : "Disclosure update failed."); }
    finally { setBusy(false); }
  };
  const refresh = async (recalculate = false) => {
    await query.refetch();
    if (recalculate) await Promise.all([
      client.invalidateQueries({ queryKey: ["/api/agent-dashboard-data"] }),
      client.invalidateQueries({ queryKey: ["/api/allianz/report-okr-links", company.id] }),
    ]);
  };
  const draft = (): ReportUpdateDraft => {
    const number = (value: string) => value.trim() ? Number(value) : null;
    return { sourceKeyResultId: form.sourceKeyResultId, year: Number(form.year), quarter: form.quarter ? Number(form.quarter) : null,
      kind: form.kind as "actual" | "guidance", current: number(form.current), target: number(form.target), baseline: number(form.baseline),
      baselinePeriod: form.baselinePeriod, asOfDate: form.asOfDate, sourceUrls: form.sourceUrls.split("\n").map(s => s.trim()).filter(Boolean), notes: form.notes };
  };
  if (!enabled) return null;
  return <section className="rounded-lg border bg-white p-4 space-y-4" data-testid="allianz-report-updates">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Allianz results updates</h2>
      <p className="text-xs text-gray-500">Preview a disclosure, review its reporting period, then approve or reject the update. Original annual-report results remain available.</p></div>
      <button className={button} onClick={() => setOpen(!open)}>{open ? "Close disclosure updates" : "Review disclosures"}</button></div>
    {query.isError && <p role="alert" className="text-sm text-red-700">Disclosure history could not be loaded. <button onClick={() => void query.refetch()} className="underline">Retry</button></p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {open && <>
      {query.isLoading ? <p>Loading disclosure reviews…</p> : query.data?.canEdit ? <div className="space-y-3">
        <p className="text-xs text-gray-600">Values use the selected measure’s unit: {query.data.sources.find(s => s.id === form.sourceKeyResultId)?.unit || "choose a measure above"}.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="sm:col-span-2 text-xs">Source report key result<select aria-label="Source report key result" className={field} value={form.sourceKeyResultId} onChange={e => change("sourceKeyResultId", e.target.value)}>
            <option value="">Choose a report measure</option>{query.data.sources.map(source => <option key={source.id} value={source.id}>{source.objective} — {source.metric} ({source.unit})</option>)}</select></label>
          <label className="text-xs">Disclosure type<select className={field} value={form.kind} onChange={e => change("kind", e.target.value)}><option value="actual">Measured results</option><option value="guidance">Forward guidance</option></select></label>
          <label className="text-xs">Reporting year<input className={field} type="number" value={form.year} onChange={e => change("year", e.target.value)} /></label>
          <label className="text-xs">Reporting window<select className={field} value={form.quarter} onChange={e => change("quarter", e.target.value)}><option value="">Full year</option>{[1, 2, 3, 4].map(q => <option key={q} value={q}>Q{q}</option>)}</select></label>
          <label className="text-xs">Measurement / disclosure date<input className={field} type="date" value={form.asOfDate} onChange={e => change("asOfDate", e.target.value)} /></label>
          {form.kind === "actual" && <label className="text-xs">Measured result<input className={field} inputMode="decimal" value={form.current} onChange={e => change("current", e.target.value)} /></label>}
          <label className="text-xs">Target for this reporting window<input className={field} inputMode="decimal" value={form.target} onChange={e => change("target", e.target.value)} /></label>
          <label className="text-xs">Comparable baseline<input className={field} inputMode="decimal" value={form.baseline} onChange={e => change("baseline", e.target.value)} /></label>
          <label className="text-xs">Baseline period<input className={field} placeholder="FY2025 Q1" value={form.baselinePeriod} onChange={e => change("baselinePeriod", e.target.value)} /></label>
          <label className="sm:col-span-2 text-xs">Source URLs — one per line<textarea className={field} value={form.sourceUrls} onChange={e => change("sourceUrls", e.target.value)} /></label>
          <label className="sm:col-span-2 lg:col-span-3 text-xs">Update rationale and source context<textarea className={field} value={form.notes} onChange={e => change("notes", e.target.value)} /></label>
        </div>
        <button disabled={busy} className={button} onClick={() => void run(async () => {
          setPreview(await request<ReportUpdatePreview>("/preview", draft())); setSubmissionId(crypto.randomUUID());
        })}>Preview changes</button>
        {preview && <div className="rounded border bg-blue-50 p-3 space-y-2" data-testid="report-update-preview"><b>{preview.period} · {preview.draft.kind} · {preview.source.unit}</b>
          <p className="text-sm">{preview.next.description}</p>
          <dl className="grid grid-cols-2 gap-2 text-xs"><dt>Existing period result</dt><dd>{preview.before?.currentValue == null ? "New period record" : displayMetric(preview.before.currentValue, preview.next.unit)}</dd>
            <dt>Proposed result</dt><dd>{displayMetric(preview.next.currentValue, preview.next.unit)}</dd><dt>Target</dt><dd>{displayMetric(preview.next.targetValue, preview.next.unit)}</dd>
            <dt>Baseline</dt><dd>{displayMetric(preview.next.baselineValue, preview.next.unit)} {preview.draft.baselinePeriod}</dd><dt>Directional attainment</dt>
            <dd>{preview.next.currentValue !== null && preview.next.targetValue !== null && Number(preview.next.targetValue) > 0 ? formatFinitePercent(preview.next.progress, 1) : "—"}</dd></dl>
          <p className="text-xs">Creates or updates this period’s result after approval; does not replace the original annual-report measure.</p>
          <button disabled={busy} className={button} onClick={() => void run(async () => {
            await request("", { id: submissionId, draft: preview.draft, expectedHash: preview.hash }); setPreview(null); await refresh();
          })}>Submit for owner review</button>
        </div>}
      </div> : <p className="text-sm text-gray-600">Sign in as an authorized Allianz owner to prepare and review a disclosure.</p>}
      {query.data?.canEdit && <div className="space-y-3">{query.data.records.length ? query.data.records.map(record => <DisclosureReview key={record.id} record={record}
        canEdit={query.data.canEdit} busy={busy} reason={reason[record.id] || ""} setReason={value => setReason(previous => ({ ...previous, [record.id]: value }))}
        decide={decision => void run(async () => { await request(`/${record.id}/decision`, { decision, notes: reason[record.id] || "" }); await refresh(decision === "approve"); })} />) :
        <p className="text-xs text-gray-500">No disclosure reviews have been submitted.</p>}</div>}
    </>}
  </section>;
}
function DisclosureReview({ record, canEdit, busy, reason, setReason, decide }: {
  record: ReportUpdateRecord; canEdit: boolean; busy: boolean; reason: string; setReason: (v: string) => void; decide: (v: "approve" | "reject") => void;
}) {
  const preview = record.preview;
  return <details className="rounded border p-3 text-sm"><summary className="cursor-pointer">{preview.next.metricName} · {reportPeriod(preview.draft)} · {preview.draft.kind} · {record.status}</summary>
    <p className="mt-2 text-xs">Submitted by {record.submittedBy} · {new Date(record.submittedAt).toLocaleString()}</p>
    <p className="mt-2">{preview.draft.notes}</p>
    <p className="mt-2 text-xs">Current {displayMetric(preview.before?.currentValue, preview.next.unit)} → proposed {displayMetric(preview.next.currentValue, preview.next.unit)} {preview.next.unit}; target {displayMetric(preview.next.targetValue, preview.next.unit)}; baseline {displayMetric(preview.next.baselineValue, preview.next.unit)} ({preview.draft.baselinePeriod || "—"}).</p>
    {preview.draft.sourceUrls.map(url => <a key={url} className="mt-1 block break-all text-xs text-blue-700 underline" href={url} target="_blank" rel="noreferrer">{url}</a>)}
    {record.decision ? <p className="mt-2 text-xs">{record.status} by {record.decision.actor} · {new Date(record.decision.at).toLocaleString()} · {record.decision.notes}</p> :
      canEdit && <div className="mt-3 space-y-2"><label className="text-xs">Decision reason<textarea className={field} value={reason} onChange={e => setReason(e.target.value)} /></label>
        <div className="flex gap-2"><button disabled={busy || reason.trim().length < 5} className={button} onClick={() => decide("approve")}>Approve disclosure</button>
          <button disabled={busy || reason.trim().length < 5} className={button} onClick={() => decide("reject")}>Reject disclosure</button></div></div>}
    <details className="mt-2 text-xs"><summary className="cursor-pointer">Frozen preview and audit evidence</summary><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words">{JSON.stringify(preview, null, 2)}</pre></details>
  </details>;
}
