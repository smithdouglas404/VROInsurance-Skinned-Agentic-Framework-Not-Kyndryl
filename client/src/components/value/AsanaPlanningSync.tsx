import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { tenantFetch } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { asanaSharedKeys, canonicalAsanaValue, type AsanaSyncReview } from "@shared/asanaOpportunitySync";
import type { AsanaOpportunityPreview } from "@shared/asanaProjectOpportunity";
import { isOpportunityRecord, type BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";

type Reply = { settings: { enabled: boolean; checked_at?: string; error?: string };
  reviews: AsanaSyncReview[]; exportRequests?: { case_id: string; status: string }[];
  links: { task_gid: string; business_case_id: string; url?: string; sync_state: { error?: string } }[] };
async function request<T>(companyId: string, path: string, body?: unknown): Promise<T> {
  const response = await tenantFetch(path, { headers: { "x-config-id": companyId,
    ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }) });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || "Unable to read Asana synchronization.");
  return value;
}
export function useAsanaPlanningSync(companyId: string, enabled = true) {
  return useQuery<Reply>({ queryKey: ["/api/vro/asana/sync", companyId],
    queryFn: () => request(companyId, "/api/vro/asana/sync"), enabled, staleTime: 15000,
    refetchInterval: enabled ? 60000 : false, retry: false });
}
export const linkAsanaOpportunity = (companyId: string, caseId: string, expectedVersion: number) =>
  request<{ linked: boolean; taskGid: string; url: string }>(companyId, "/api/vro/asana/sync/link", { caseId, expectedVersion });
export function AsanaCaseLink({ companyId, record, canEdit }: { companyId: string; record: BusinessCaseLifecycle; canEdit: boolean }) {
  const sync = useAsanaPlanningSync(companyId), client = useQueryClient();
  const linked = sync.data?.links.find(item => item.business_case_id === record.caseId);
  const pending = sync.data?.exportRequests?.some(item => item.case_id === record.caseId);
  const link = useMutation({ mutationFn: () => linkAsanaOpportunity(companyId, record.caseId, record.version),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["/api/vro/asana/sync", companyId] });
      await client.invalidateQueries({ queryKey: ["/api/vro/asana/intake", companyId] });
    } });
  if (!linked && !pending && !isOpportunityRecord(record)) return null;
  return <div className="flex flex-wrap items-center gap-3 rounded-md border border-slate-200 bg-white p-3 text-sm">
    {linked ? <><span className="font-medium text-[#003781]">Linked with Asana</span>
      {linked.url && /^https:\/\/app\.asana\.com\//i.test(linked.url) &&
        <a className="text-[#003781] underline" href={linked.url} target="_blank" rel="noopener noreferrer">Open the planning source</a>}</> :
      <><span>{pending ? "A saved Asana link request needs confirmation. Retrying will not create a duplicate." :
        "Share this opportunity’s planning fields with the private Asana intake."}</span>
        {canEdit && <Button variant="outline" size="sm" disabled={link.isPending || !sync.data?.settings.enabled}
          onClick={() => link.mutate()}>{link.isPending ? "Linking…" : pending ? "Recover Asana link" : "Create Asana counterpart"}</Button>}
        {!sync.data?.settings.enabled && <span className="text-slate-500">Enable planning sync first.</span>}</>}
    {link.error && <p role="alert" className="w-full text-red-700">{link.error.message}</p>}
  </div>;
}
export function AsanaSyncControls({ companyId, canManage, canEdit }: { companyId: string; canManage: boolean; canEdit: boolean }) {
  const query = useAsanaPlanningSync(companyId), client = useQueryClient();
  const action = useMutation({ mutationFn: ({ path, body }: { path: string; body: unknown }) => request(companyId, path, body),
    onSuccess: () => client.invalidateQueries({ queryKey: ["/api/vro/asana/sync", companyId] }) });
  return <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="font-semibold text-[#003781]">Planning synchronization</h3>
        <p>{query.data?.settings.enabled ? "Enabled · checks linked opportunities every minute" : "Paused"}</p></div>
      <div className="flex gap-2">
        {canEdit && <Button type="button" size="sm" variant="outline" disabled={action.isPending || !query.data?.settings.enabled}
          onClick={() => action.mutate({ path: "/api/vro/asana/sync/refresh", body: {} })}>Check changes</Button>}
        {canManage && <Button type="button" size="sm" variant="outline" disabled={action.isPending || query.isLoading}
          onClick={() => action.mutate({ path: "/api/vro/asana/sync/settings", body: { enabled: !query.data?.settings.enabled } })}>
          {query.data?.settings.enabled ? "Pause sync" : "Enable two-way sync"}</Button>}
      </div>
    </div>
    <p className="mt-2 text-slate-600">Planning fields synchronize with the private intake project. Asana edits require Action Inbox review.
      Approvals, official stages and actuals remain controlled by VRO. The delivery project stays read-only.</p>
    {query.data?.settings.checked_at && <p className="mt-2 text-slate-500">Last checked: {new Date(query.data.settings.checked_at).toLocaleString()}</p>}
    {query.data?.reviews.some(r => r.status === "pending") && <Link className="mt-2 inline-block font-medium text-[#003781] underline"
      href="/value-operations?tab=inbox&asanaReview=pending">Review Asana planning changes in Action Inbox</Link>}
    {[query.error?.message, action.error?.message, query.data?.settings.error,
      ...(query.data?.links.map(link => link.sync_state.error) || [])].filter(Boolean).map((error, index) =>
      <p key={index} role="alert" className="mt-2 text-red-700">{error}</p>)}
  </div>;
}
const names: Record<string, string> = { name: "Title", description: "Description", segmentName: "Business segment",
  opportunityType: "Opportunity type", isRegulatory: "Regulatory", investment: "Indicative investment (€)",
  indicativeReturnEstimate: "Indicative return", valueRealizationStatement: "Value statement",
  valueMetricIdeas: "Metric ideas", documents: "Document links" };
function display(value: unknown) {
  if (value === null || value === "") return "Not supplied";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(item => item.url).join("\n") || "None";
  return String(value);
}
export function AsanaPlanningReviews({ companyId, canEdit }: { companyId: string; canEdit: boolean }) {
  const query = useAsanaPlanningSync(companyId), client = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [history, setHistory] = useState(false);
  const reject = useMutation({
    mutationFn: (review: AsanaSyncReview) => request(companyId, `/api/vro/asana/sync/reviews/${review.id}/reject`,
      { caseId: review.caseId, note: notes[review.id]?.trim() }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["/api/vro/asana/sync", companyId] });
      await client.invalidateQueries({ queryKey: ["/api/value-operations"] });
    },
  });
  const reviews = query.data?.reviews.filter(r => history ? r.status !== "pending" : r.status === "pending") || [];
  return <section className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold text-[#003781]">
      Asana planning reviews · {query.data?.reviews.filter(r => r.status === "pending").length || 0} awaiting review</h3>
      <Button size="sm" variant="outline" onClick={() => setHistory(!history)}>{history ? "Pending changes" : "Decision history"}</Button></div>
    {query.isLoading && <p>Loading planning reviews…</p>}
    {(query.error || reject.error) && <p role="alert" className="mt-2 text-red-700">{(query.error || reject.error)?.message}</p>}
    {!query.isLoading && !reviews.length && <p className="mt-2 text-slate-500">{history ? "No planning review decisions yet." : "No Asana planning changes awaiting review."}</p>}
    {reviews.map(review => <article key={review.id} className="mt-4 rounded-md border border-slate-200 p-4">
      <h4 className="font-semibold">{review.proposed.name} <span className="font-normal text-slate-500">· {review.status}</span></h4>
      <ReviewEvidence companyId={companyId} reviewId={review.id} />
      {review.conflicts.length > 0 && <p className="mt-2 text-amber-800">Both systems changed: {review.conflicts.map(key => names[key] || key).join(", ")}.
        A person must choose the planning values.</p>}
      <dl className="mt-3 space-y-3">{asanaSharedKeys.filter(key =>
        canonicalAsanaValue(review.local[key]) !== canonicalAsanaValue(review.proposed[key])).map(key =>
        <div key={key}><dt className="font-medium">{names[key]}</dt><dd className="mt-1 grid gap-2 md:grid-cols-2">
          <div className="whitespace-pre-wrap break-words rounded bg-slate-50 p-2"><b>VRO:</b> {display(review.local[key])}</div>
          <div className="whitespace-pre-wrap break-words rounded bg-blue-50 p-2"><b>Asana proposal:</b> {display(review.proposed[key])}</div>
        </dd></div>)}</dl>
      {review.status === "pending" && canEdit && <div className="mt-3 space-y-3">
        {review.editable ? <Link className="inline-block font-medium text-[#003781] underline"
          href={`/dashboard?tab=${review.view}&case=${encodeURIComponent(review.caseId)}&asanaReview=${review.id}`}>
          Review in the full {review.view === "opportunities" ? "opportunity" : "Business Case"} form</Link> :
          <p className="text-amber-800">This case is funded or converted. Use the existing approved-amendment process; this proposal cannot replace its approved baseline.</p>}
        <label className="block">Reason for keeping VRO values<textarea className="mt-1 block w-full rounded-md border p-2" rows={2}
          value={notes[review.id] || ""} onChange={e => setNotes({ ...notes, [review.id]: e.target.value })} /></label>
        <Button variant="outline" disabled={reject.isPending || (notes[review.id]?.trim().length || 0) < 5}
          onClick={() => reject.mutate(review)}>Reject proposal · keep VRO values</Button>
        <p className="text-slate-500">Keeping VRO values will synchronize those planning fields back to Asana. No approval gate is changed.</p>
      </div>}
      {review.decision && <p className="mt-3 text-slate-600">{review.decision.note} · {new Date(review.decision.at).toLocaleString()}</p>}
    </article>)}
  </section>;
}
function ReviewEvidence({ companyId, reviewId }: { companyId: string; reviewId: string }) {
  const [open, setOpen] = useState(false);
  const evidence = useQuery<AsanaOpportunityPreview & { sourceNotes: string }>({
    queryKey: ["/api/vro/asana/sync", companyId, reviewId, "evidence"], enabled: open, staleTime: Infinity, retry: false,
    queryFn: () => request(companyId, `/api/vro/asana/sync/reviews/${reviewId}/evidence`),
  });
  return <details className="mt-2" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-[#003781]">Source evidence and contributor discussion</summary>
    {evidence.error && <p role="alert" className="text-red-700">{evidence.error.message}</p>}
    {evidence.data && <div className="mt-2 space-y-2">
      <p className="text-slate-600">Submitted by {evidence.data.createdBy?.name || "Asana contributor"}.
        {" "}This is the saved source snapshot for this review.</p>
      {evidence.data.url && <a className="text-[#003781] underline" href={evidence.data.url} target="_blank" rel="noopener noreferrer">Open the Asana source</a>}
      <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3 font-sans">{evidence.data.sourceNotes}</pre>
      {(evidence.data.attachments || []).map(file => <p key={file.gid}>{file.view_url && /^https:\/\//i.test(file.view_url)
        ? <a className="text-[#003781] underline" href={file.view_url} target="_blank" rel="noopener noreferrer">{file.name}</a> : file.name}</p>)}
      <p className="font-medium">Discussion — not formal approvals</p>
      {(evidence.data.discussion || []).map(comment => <blockquote key={comment.gid} className="border-l-2 pl-3">
        {comment.created_by?.name || "Asana contributor"}: {comment.text}
      </blockquote>)}
    </div>}
  </details>;
}
