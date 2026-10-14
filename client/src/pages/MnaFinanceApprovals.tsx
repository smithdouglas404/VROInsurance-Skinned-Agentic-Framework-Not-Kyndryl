import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, ChevronDown, LockKeyhole, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { tenantFetch } from "@/lib/queryClient";

type Reviewer = { userId: string; role: "finance_reviewer" | "finance_lead"; maxApprovalAmount: string | null; name: string };
type EligibleReviewer = { id: string; name: string };
type FinanceDecisionRecord = {
  id: string; entryId: string; outcome: "approve" | "reject"; reviewerUserId: string;
  reviewerName: string; reviewerRole: string; decidedAt: string; note: string;
  amount?: string; currency?: string;
  evidenceSnapshot: {
    evidenceNote: string | null; ledgerReference: string | null; periodStart: string | null; periodEnd: string | null;
    opportunityId: string | null; source: null | { id: string; filename: string; sha256: string; excerpt: string | null };
  };
  policySnapshot: unknown;
};
type ApprovalData = {
  policy: { version: number; requireSeparation: boolean; leadThreshold: string; currency: string };
  reviewers: Reviewer[];
  eligibleReviewers: EligibleReviewer[];
  decisions: FinanceDecisionRecord[];
  canManage: boolean; canReview: boolean; currentUserId: string | null; currentUserName: string | null; notice: string | null;
  entryPermissions: Record<string, { canApprove: boolean; canReject: boolean; canClaim?: boolean; reason: string | null }>;
};

/** Shared by the Save mutation and HTTP integration checks. */
export async function saveFinancePolicy(dealId: string, values: unknown, send: typeof tenantFetch = tenantFetch): Promise<ApprovalData["policy"]> {
  const response = await send(`/api/mna/deals/${encodeURIComponent(dealId)}/finance-policy`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Policy save failed (${response.status})`);
  return body;
}

async function approvalsApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await tenantFetch(path, {
    ...init,
    headers: { ...(init?.headers || {}), ...(init?.body ? { "Content-Type": "application/json" } : {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body as T;
}

const input = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100";
const button = "inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45";
const primary = "inline-flex items-center justify-center gap-1.5 rounded-md bg-teal-800 px-3 py-2 text-xs font-bold text-white hover:bg-teal-900 disabled:opacity-50";
const dateTime = (value?: string | null) => value ? (Number.isNaN(new Date(value).getTime()) ? value : new Date(value).toLocaleString()) : "—";

function useApprovals(dealId: string, tenantId: string) {
  const key = ["/api/mna/deals", tenantId, dealId, "finance-approvals"];
  const path = `/api/mna/deals/${encodeURIComponent(dealId)}/finance-approvals`;
  const query = useQuery({ queryKey: key, queryFn: () => approvalsApi<ApprovalData>(path) });
  return { ...query, key, path };
}

export function MnaFinanceApprovals({ dealId, tenantId }: { dealId: string; tenantId: string }) {
  const queryClient = useQueryClient();
  const query = useApprovals(dealId, tenantId);
  const data = query.data;
  const [draft, setDraft] = useState<{ version: number; requireSeparation: boolean; leadThreshold: string; reviewers: { userId: string; role: Reviewer["role"]; maxApprovalAmount: string }[] } | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [newReviewer, setNewReviewer] = useState("");

  useEffect(() => {
    if (data && (!draft || draft.version !== data.policy.version)) setDraft({
      version: data.policy.version,
      requireSeparation: data.policy.requireSeparation,
      leadThreshold: data.policy.leadThreshold,
      reviewers: data.reviewers.map(({ userId, role, maxApprovalAmount }) => ({ userId, role, maxApprovalAmount: maxApprovalAmount ?? "" })),
    });
  }, [data, draft]);

  const dirty = useMemo(() => {
    if (!draft || !data) return false;
    return draft.version !== data.policy.version || draft.requireSeparation !== data.policy.requireSeparation ||
      draft.leadThreshold !== data.policy.leadThreshold ||
      JSON.stringify(draft.reviewers) !== JSON.stringify(data.reviewers.map(({ userId, role, maxApprovalAmount }) => ({ userId, role, maxApprovalAmount: maxApprovalAmount ?? "" })));
  }, [draft, data]);

  const invalidate = async () => Promise.all([
    queryClient.invalidateQueries({ queryKey: query.key }),
    queryClient.invalidateQueries({ queryKey: ["/api/mna/deals", tenantId, dealId] }),
  ]);
  const save = useMutation({
    mutationFn: () => {
      if (!draft) throw new Error("Approval policy is not ready.");
      return saveFinancePolicy(dealId, {
        version: draft.version, requireSeparation: draft.requireSeparation,
        leadThreshold: draft.leadThreshold,
        reviewers: draft.reviewers.map((person) => ({
          userId: person.userId, role: person.role,
          maxApprovalAmount: person.maxApprovalAmount.trim() || null,
        })),
      });
    },
    onSuccess: async () => { setError(""); setSuccess("Approval policy saved and roster version updated."); await invalidate(); },
    onError: (reason) => setError((reason as Error).message),
  });

  if (query.isLoading) return <section className="animate-pulse rounded-xl border border-teal-100 bg-white p-5"><div className="h-4 w-48 rounded bg-slate-100" /><div className="mt-3 h-16 rounded bg-slate-100" /></section>;
  if (query.isError || !data) return <section className="rounded-xl border border-rose-200 bg-white p-5"><div role="alert" className="flex items-center justify-between gap-3 text-sm text-rose-800"><span>{(query.error as Error)?.message || "Approval policy unavailable."}</span><button className={button} onClick={() => query.refetch()}>Retry</button></div></section>;

  const updateReviewer = (index: number, patch: Partial<(typeof draft extends null ? never : NonNullable<typeof draft>["reviewers"][number])>) => {
    setDraft((current) => current ? ({ ...current, reviewers: current.reviewers.map((reviewer, i) => i === index ? { ...reviewer, ...patch } : reviewer) }) : current);
  };
  const addReviewer = () => {
    if (!draft || !newReviewer || draft.reviewers.some((r) => r.userId === newReviewer)) return;
    setDraft({ ...draft, reviewers: [...draft.reviewers, { userId: newReviewer, role: "finance_reviewer", maxApprovalAmount: "" }] });
    setNewReviewer("");
  };

  return (
    <section className="overflow-hidden rounded-xl border border-teal-200 bg-white shadow-sm" aria-labelledby="finance-approval-policy">
      <header className="border-b border-teal-100 bg-[#f0f7f5] px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.16em] text-teal-800"><ShieldCheck className="h-4 w-4" /> IMO · traceable finance control</div>
            <h2 id="finance-approval-policy" className="mt-1 text-lg font-bold text-slate-950">Finance sign-off policy</h2>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-600">Every new decision is tied to the signed-in tenant member, entry evidence, and the policy version active at review time. Deal currency: <strong>{data.policy.currency}</strong>.</p>
          </div>
          <span className="rounded-full border border-teal-200 bg-white px-2.5 py-1 text-[10px] font-bold text-teal-900">Policy v{data.policy.version}</span>
        </div>
      </header>
      {data.notice && <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs leading-5 text-amber-950"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{data.notice}</div>}
      {!data.currentUserId && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3 text-xs text-slate-600"><span className="flex items-center gap-2"><LockKeyhole className="h-4 w-4 text-teal-800" />Public demo view. Named finance sign-offs require authentication.</span><a className="font-bold text-teal-800 underline underline-offset-2" href="/api/login">Sign in to review</a></div>}
      {data.canManage && draft ? (
        <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h3 className="text-sm font-bold text-slate-900">Assigned reviewers</h3><p className="mt-0.5 text-[11px] text-slate-500">Select registered tenant members; names are never entered manually.</p></div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={draft.requireSeparation} onChange={(e) => setDraft({ ...draft, requireSeparation: e.target.checked })} className="h-4 w-4 accent-teal-800" />Require separation of duties</label>
            </div>
            <div className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {draft.reviewers.length === 0 && <p className="p-4 text-xs text-slate-500">No reviewers assigned yet.</p>}
              {draft.reviewers.map((reviewer, index) => {
                const member = data.reviewers.find((person) => person.userId === reviewer.userId);
                return <div key={reviewer.userId} className="grid gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_150px_150px_32px] sm:items-end">
                  <div className="min-w-0"><p className="truncate text-xs font-bold text-slate-800">{member?.name || data.eligibleReviewers.find((person) => person.id === reviewer.userId)?.name || "Tenant reviewer"}</p><p className="truncate font-mono text-[10px] text-slate-400">{reviewer.userId}</p></div>
                  <label className="text-[10px] font-semibold text-slate-500">Role<select className={input} value={reviewer.role} onChange={(e) => updateReviewer(index, { role: e.target.value as Reviewer["role"] })}><option value="finance_reviewer">Finance reviewer</option><option value="finance_lead">Finance lead</option></select></label>
                  <label className="text-[10px] font-semibold text-slate-500">Optional max ({data.policy.currency})<input className={input} type="number" min="0" step="0.01" value={reviewer.maxApprovalAmount} placeholder="No limit" onChange={(e) => updateReviewer(index, { maxApprovalAmount: e.target.value })} /></label>
                  <button type="button" className="mb-0.5 inline-flex h-8 items-center justify-center rounded border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-700" aria-label={`Remove ${member?.name || "reviewer"}`} onClick={() => setDraft({ ...draft, reviewers: draft.reviewers.filter((_, i) => i !== index) })}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>;
              })}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <select className={`${input} mt-0 min-w-0 flex-1`} value={newReviewer} onChange={(e) => setNewReviewer(e.target.value)} aria-label="Add tenant reviewer">
                <option value="">Select a registered tenant member…</option>{data.eligibleReviewers.filter((person) => !draft.reviewers.some((reviewer) => reviewer.userId === person.id)).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
              <button type="button" className={button} onClick={addReviewer} disabled={!newReviewer}><Plus className="h-3.5 w-3.5" />Add reviewer</button>
            </div>
          </div>
          <aside className="rounded-lg border border-slate-200 bg-[#fbfcfb] p-4">
            <h3 className="text-sm font-bold text-slate-900">Lead threshold</h3>
            <p className="mt-1 text-[11px] leading-4 text-slate-500">Entries at or above this amount require an assigned finance lead.</p>
            <label className="mt-3 block text-[10px] font-semibold text-slate-600">Threshold · {data.policy.currency}<input className={input} type="number" min="0" step="0.01" value={draft.leadThreshold} onChange={(e) => setDraft({ ...draft, leadThreshold: e.target.value })} /></label>
            {error && <p role="alert" className="mt-3 text-xs text-rose-800">{error}</p>}{success && <p role="status" className="mt-3 text-xs text-emerald-800">{success}</p>}
            <button type="button" className={`${primary} mt-4 w-full`} disabled={!dirty || save.isPending} onClick={() => { setError(""); setSuccess(""); save.mutate(); }}><Check className="h-3.5 w-3.5" />{save.isPending ? "Saving policy…" : dirty ? "Save policy changes" : "Policy is current"}</button>
            {dirty && <p className="mt-2 text-center text-[10px] text-amber-800">Unsaved changes · saving creates the next version.</p>}
          </aside>
        </div>
      ) : <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs text-slate-600"><span>{data.reviewers.length} assigned reviewer{data.reviewers.length === 1 ? "" : "s"} · separation {data.policy.requireSeparation ? "required" : "not required"} · lead threshold {data.policy.currency} {data.policy.leadThreshold}</span>{data.canManage && <span className="text-slate-500">Loading policy editor…</span>}</div>}
    </section>
  );
}

export function MnaFinanceDecision({ dealId, tenantId, entryId, status, amount, currency }: { dealId: string; tenantId: string; entryId: string; status: string; amount?: string; currency?: string }) {
  const queryClient = useQueryClient();
  const approvals = useApprovals(dealId, tenantId);
  const [note, setNote] = useState("");
  const [claimNote, setClaimNote] = useState("");
  const [error, setError] = useState("");
  const permission = approvals.data?.entryPermissions?.[entryId];
  const history = approvals.data?.decisions?.filter((decision) => decision.entryId === entryId) ?? [];
  const latest = history[history.length - 1];
  const basePath = `/api/mna/deals/${encodeURIComponent(dealId)}/value-entries/${encodeURIComponent(entryId)}`;
  const invalidate = async () => Promise.all([
    queryClient.invalidateQueries({ queryKey: approvals.key }),
    queryClient.invalidateQueries({ queryKey: ["/api/mna/deals", tenantId, dealId] }),
  ]);
  const decisionMutation = useMutation({
    mutationFn: (decision: "approve" | "reject") => approvalsApi(`${basePath}/decision`, { method: "POST", body: JSON.stringify({ decision, note: note.trim() }) }),
    onSuccess: async () => { setError(""); setNote(""); await invalidate(); },
    onError: (reason) => setError((reason as Error).message),
  });
  const claimMutation = useMutation({
    mutationFn: () => approvalsApi(`${basePath}/claim`, { method: "POST", body: JSON.stringify({ note: claimNote.trim() }) }),
    onSuccess: async () => { setError(""); setClaimNote(""); await invalidate(); },
    onError: (reason) => setError((reason as Error).message),
  });
  const finalStatus = status === "approved" || status === "rejected";
  if (approvals.isLoading) return <div className="mt-1 h-10 min-w-44 animate-pulse rounded bg-slate-100" aria-label="Loading finance permissions" />;
  if (approvals.isError || !approvals.data) return <div className="mt-1 max-w-xs text-[10px] text-rose-700">{(approvals.error as Error)?.message || "Finance review unavailable."} <button type="button" className="underline" onClick={() => approvals.refetch()}>Retry</button></div>;
  return (
    <div className="min-w-[210px] max-w-[300px]">
      {finalStatus && <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${status === "approved" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>{status === "approved" ? "Approved" : "Rejected"}</span>}
      {latest ? (
        <div className="mt-1.5 text-[10px] leading-4 text-slate-600">
          <p className="font-semibold text-slate-800">{latest.reviewerName} <span className="font-normal text-slate-500">· {latest.reviewerRole.replaceAll("_", " ")}</span></p>
          <p>{dateTime(latest.decidedAt)}{(latest.amount ?? amount) != null ? ` · ${latest.currency || currency || approvals.data.policy.currency} ${latest.amount ?? amount}` : ""}</p>
          {latest.note && <p className="mt-1 line-clamp-2 italic">“{latest.note}”</p>}
          <details className="group mt-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
            <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-teal-900">Decision record <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" /></summary>
            <div className="mt-2 space-y-1.5 border-t border-slate-200 pt-2">
              <p><strong>Outcome:</strong> {latest.outcome}</p><p><strong>Reviewer:</strong> {latest.reviewerName} · {latest.reviewerRole}</p>
              <p><strong>Recorded:</strong> {dateTime(latest.decidedAt)}</p>
              {(latest.amount ?? amount) != null && <p><strong>Amount:</strong> {latest.currency || currency || approvals.data.policy.currency} {latest.amount ?? amount}</p>}
              <p><strong>Evidence note:</strong> {latest.evidenceSnapshot?.evidenceNote || "—"}</p>
              <p><strong>Ledger reference:</strong> {latest.evidenceSnapshot?.ledgerReference || "—"}</p>
              <p><strong>Period:</strong> {latest.evidenceSnapshot?.periodStart || "—"} – {latest.evidenceSnapshot?.periodEnd || "—"}</p>
              <p><strong>Opportunity:</strong> {latest.evidenceSnapshot?.opportunityId || "—"}</p>
              {latest.evidenceSnapshot?.source && <div className="break-all rounded bg-white p-2"><p><strong>Source:</strong> {latest.evidenceSnapshot.source.filename}</p><p><strong>SHA-256:</strong> <span className="font-mono">{latest.evidenceSnapshot.source.sha256}</span></p>{latest.evidenceSnapshot.source.excerpt && <p className="mt-1">{latest.evidenceSnapshot.source.excerpt}</p>}</div>}
              <p><strong>Policy snapshot:</strong> <span className="break-all">{JSON.stringify(latest.policySnapshot)}</span></p>
            </div>
          </details>
        </div>
      ) : finalStatus && !approvals.data.currentUserId ? <p className="mt-1.5 max-w-56 text-[10px] leading-4 text-slate-500">Sign in as a tenant member to view the named decision record and evidence.</p> : status === "approved" ? <p className="mt-1.5 max-w-56 text-[10px] leading-4 text-amber-800">Legacy approval: named snapshot unavailable. Historical reviewer details have not been reconstructed.</p> : finalStatus ? <p className="mt-1.5 max-w-56 text-[10px] leading-4 text-amber-800">Legacy {status} record: named decision snapshot unavailable.</p> : (
        <>
          {permission?.canClaim && <div className="mb-2 rounded-md border border-amber-200 bg-amber-50 p-2">
            <p className="text-[10px] font-semibold text-amber-950">Anonymous pending entry — claim it into your tenant’s review trail.</p>
            <textarea className={`${input} resize-y`} rows={2} minLength={4} value={claimNote} onChange={(e) => setClaimNote(e.target.value)} placeholder="Why are you adopting this entry? (4+ characters)" />
            <button type="button" className={`${button} mt-1 w-full`} disabled={claimNote.trim().length < 4 || claimMutation.isPending} onClick={() => claimMutation.mutate()}>{claimMutation.isPending ? "Claiming…" : "Claim entry"}</button>
            {approvals.data.policy.requireSeparation && <p className="mt-1 text-[9px] text-amber-900">Claiming does not permit self-approval under separation of duties.</p>}
          </div>}
          <label className="block text-[10px] font-semibold text-slate-500">Decision note (required)
            <textarea className={`${input} resize-y`} rows={2} minLength={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Record the basis for this decision (4+ characters)" />
          </label>
          <div className="mt-1.5 flex gap-1.5">
            <button type="button" className="rounded-md bg-emerald-700 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-emerald-800 disabled:opacity-40" disabled={!permission?.canApprove || note.trim().length < 4 || decisionMutation.isPending} onClick={() => decisionMutation.mutate("approve")}>Approve</button>
            <button type="button" className="rounded-md bg-rose-700 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-rose-800 disabled:opacity-40" disabled={!permission?.canReject || note.trim().length < 4 || decisionMutation.isPending} onClick={() => decisionMutation.mutate("reject")}>Reject</button>
          </div>
          {permission?.reason && <p className="mt-1.5 text-[10px] leading-4 text-amber-800">{permission.reason}</p>}
          {!approvals.data.canReview && !approvals.data.currentUserId && <p className="mt-1.5 text-[10px]"><a className="font-bold text-teal-800 underline" href="/api/login">Sign in for named review</a></p>}
        </>
      )}
      {error && <p role="alert" className="mt-1.5 text-[10px] leading-4 text-rose-700">{error}</p>}
    </div>
  );
}
