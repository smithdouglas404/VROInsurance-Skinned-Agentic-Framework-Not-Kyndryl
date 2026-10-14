import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, FileSearch, LoaderCircle, RotateCw, X } from "lucide-react";
import { tenantFetch } from "@/lib/queryClient";

type CandidateReference = {
  sourceId: string;
  filename: string;
  page?: number;
  row?: number;
  quote: string;
};

type Candidate = {
  id: string;
  kind: string;
  title: string;
  description: string;
  vendorNames: string[];
  references: CandidateReference[];
  status: "pending" | "accepted" | "rejected";
  confirmedVendor: string | null;
  proposedAnnualSavings: string | null;
  currency: string;
  reviewNote: string;
  opportunityId: string | null;
};

type CandidateResponse = { candidates: Candidate[]; warnings: string[] };
type Draft = {
  title: string;
  confirmedVendor: string;
  proposedAnnualSavings: string;
  reviewNote: string;
};

async function candidateApi<T>(path: string, init?: RequestInit): Promise<T> {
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

export function MnaCandidateReview({ dealId, tenantId, onOpenOpportunities }: {
  dealId: string;
  tenantId: string;
  onOpenOpportunities: () => void;
}) {
  const queryClient = useQueryClient();
  const candidatesKey = ["/api/mna/deals", tenantId, dealId, "candidates"];
  const detailKey = ["/api/mna/deals", tenantId, dealId];
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [actionError, setActionError] = useState("");
  const [scanWarnings, setScanWarnings] = useState<string[]>([]);

  const candidatesQuery = useQuery({
    queryKey: candidatesKey,
    queryFn: () => candidateApi<CandidateResponse>(`/api/mna/deals/${encodeURIComponent(dealId)}/candidates`),
  });

  const invalidateReviewData = async () => Promise.all([
    queryClient.invalidateQueries({ queryKey: candidatesKey }),
    queryClient.invalidateQueries({ queryKey: detailKey }),
  ]);

  const scanMutation = useMutation({
    mutationFn: () => candidateApi<{ created: number; warnings: string[] }>(
      `/api/mna/deals/${encodeURIComponent(dealId)}/candidates/scan`,
      { method: "POST" },
    ),
    onSuccess: async (result) => {
      setActionError("");
      setScanWarnings(result.warnings ?? []);
      await invalidateReviewData();
    },
    onError: (error) => setActionError(error.message),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ candidateId, decision, draft }: {
      candidateId: string;
      decision: "edit" | "accept" | "reject";
      draft: Draft;
    }) => candidateApi(
      `/api/mna/deals/${encodeURIComponent(dealId)}/candidates/${encodeURIComponent(candidateId)}/review`,
      {
        method: "POST",
        body: JSON.stringify({
          decision,
          confirmedVendor: draft.confirmedVendor.trim() || undefined,
          title: draft.title.trim() || undefined,
          proposedAnnualSavings: draft.proposedAnnualSavings.trim() === ""
            ? null
            : Number(draft.proposedAnnualSavings),
          reviewNote: draft.reviewNote.trim() || undefined,
        }),
      },
    ),
    onSuccess: async () => {
      setActionError("");
      await invalidateReviewData();
    },
    onError: (error) => setActionError(error.message),
  });

  const candidates = candidatesQuery.data?.candidates ?? [];
  const warnings = candidatesQuery.data?.warnings ?? [];

  function draftFor(candidate: Candidate): Draft {
    return drafts[candidate.id] ?? {
      title: candidate.title,
      confirmedVendor: candidate.confirmedVendor ?? "",
      proposedAnnualSavings: candidate.proposedAnnualSavings ?? "",
      reviewNote: candidate.reviewNote ?? "",
    };
  }

  function updateDraft(candidate: Candidate, patch: Partial<Draft>) {
    setDrafts((current) => ({ ...current, [candidate.id]: { ...draftFor(candidate), ...patch } }));
  }

  function submitReview(candidate: Candidate, decision: "edit" | "accept" | "reject") {
    const draft = draftFor(candidate);
    setActionError("");
    if (decision === "accept" && (!draft.confirmedVendor.trim() || !draft.reviewNote.trim())) {
      setActionError("Confirm the vendor and add a review note before accepting.");
      return;
    }
    if (decision === "reject" && !draft.reviewNote.trim()) {
      setActionError("Add a review note before rejecting this candidate.");
      return;
    }
    if (draft.proposedAnnualSavings.trim() !== "" &&
      (!Number.isFinite(Number(draft.proposedAnnualSavings)) || Number(draft.proposedAnnualSavings) < 0)) {
      setActionError("Owner-assumption savings must be a non-negative number or left blank.");
      return;
    }
    reviewMutation.mutate({ candidateId: candidate.id, decision, draft });
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="candidate-review-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileSearch className="h-4 w-4 text-teal-800" />
            <h2 id="candidate-review-heading" className="text-sm font-bold text-slate-950">Contract &amp; spend candidates</h2>
            <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-900">{candidates.length}</span>
          </div>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Deterministic source extraction for human review. No inferred savings are treated as actuals.
          </p>
        </div>
        <button className={buttonClass} onClick={() => scanMutation.mutate()} disabled={scanMutation.isPending}>
          {scanMutation.isPending ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <RotateCw className="h-3.5 w-3.5" />}
          {scanMutation.isPending ? "Scanning…" : "Scan sources"}
        </button>
      </div>

      {actionError && <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{actionError}</p>}
      {scanWarnings.map((warning, index) => (
        <p key={`scan-${index}-${warning}`} className="mt-3 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{warning}
        </p>
      ))}
      {candidatesQuery.isLoading && (
        <div className="mt-4 space-y-2" aria-label="Loading candidate review">
          <div className="h-16 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-16 animate-pulse rounded-lg bg-slate-100" />
        </div>
      )}
      {candidatesQuery.isError && (
        <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          <span>{(candidatesQuery.error as Error).message}</span>
          <button className="font-semibold underline" onClick={() => candidatesQuery.refetch()}>Retry</button>
        </div>
      )}
      {warnings.map((warning, index) => (
        <p key={`${index}-${warning}`} className="mt-3 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{warning}
        </p>
      ))}
      {!candidatesQuery.isLoading && !candidatesQuery.isError && candidates.length === 0 && (
        <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center">
          <p className="text-sm font-semibold text-slate-800">No review candidates yet</p>
          <p className="mt-1 text-xs text-slate-500">Upload source documents or vendor spend files, then scan to find source-backed proposals.</p>
        </div>
      )}

      {candidates.length > 0 && (
        <div className="mt-4 space-y-3">
          {candidates.map((candidate) => {
            const draft = draftFor(candidate);
            const isPending = candidate.status === "pending";
            const busy = reviewMutation.isPending && reviewMutation.variables?.candidateId === candidate.id;
            return (
              <article key={candidate.id} className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${candidate.status === "accepted" ? "bg-teal-100 text-teal-900" : candidate.status === "rejected" ? "bg-slate-200 text-slate-700" : "bg-amber-100 text-amber-900"}`}>{candidate.status}</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{candidate.kind.replaceAll("_", " ")}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-slate-900">{candidate.title}</h3>
                    {candidate.description && <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-600">{candidate.description}</p>}
                    {candidate.vendorNames.length > 0 && <p className="mt-2 text-[11px] text-slate-600">Extracted names: <span className="font-semibold text-slate-800">{candidate.vendorNames.join(" · ")}</span></p>}
                  </div>
                  {candidate.opportunityId && (
                    <button className="shrink-0 text-xs font-semibold text-teal-800 underline underline-offset-2" onClick={onOpenOpportunities}>
                      Opportunity · {candidate.opportunityId}
                    </button>
                  )}
                </div>

                <div className="mt-3 space-y-2">
                  {candidate.references.length ? candidate.references.map((reference, index) => {
                    const location = reference.page != null
                      ? `Page ${reference.page}`
                      : reference.row != null
                        ? `CSV record row ${reference.row}`
                        : "Source location not supplied";
                    return (
                      <div key={`${reference.sourceId}-${index}`} className="rounded-md border border-slate-200 bg-white px-3 py-2">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-teal-900">{reference.filename} <span className="font-medium text-slate-500">· {location}</span></p>
                        <blockquote className="mt-1 whitespace-pre-wrap border-l-2 border-teal-700 pl-2 text-xs leading-5 text-slate-700">“{reference.quote}”</blockquote>
                      </div>
                    );
                  }) : (
                    <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">No source quotation is attached. Do not accept without source verification.</p>
                  )}
                </div>

                {isPending ? (
                  <div className="mt-3 grid gap-3 border-t border-slate-200 pt-3 md:grid-cols-2">
                    <label className={labelClass}>Opportunity title
                      <input className={fieldClass} value={draft.title} onChange={(event) => updateDraft(candidate, { title: event.target.value })} />
                    </label>
                    <label className={labelClass}>Human-confirmed vendor <span className="font-normal text-slate-500">· required to accept</span>
                      <input className={fieldClass} value={draft.confirmedVendor} onChange={(event) => updateDraft(candidate, { confirmedVendor: event.target.value })} placeholder="Enter the verified legal or trading name" />
                    </label>
                    <label className={labelClass}>Proposed annual savings <span className="font-normal text-slate-500">· optional owner assumption, not actuals</span>
                      <div className="mt-1 flex">
                        <span className="inline-flex items-center rounded-l-md border border-r-0 border-slate-300 bg-slate-100 px-2 text-xs font-semibold text-slate-600">{candidate.currency}</span>
                        <input className={`${fieldClass} mt-0 rounded-l-none`} type="number" min="0" step="0.01" value={draft.proposedAnnualSavings} onChange={(event) => updateDraft(candidate, { proposedAnnualSavings: event.target.value })} placeholder="Leave blank if unknown" />
                      </div>
                    </label>
                    <label className={labelClass}>Review note <span className="font-normal text-slate-500">· required to accept or reject</span>
                      <textarea className={fieldClass} rows={2} value={draft.reviewNote} onChange={(event) => updateDraft(candidate, { reviewNote: event.target.value })} placeholder="Explain identity check, rationale, or disposition" />
                    </label>
                    <div className="flex flex-wrap items-center gap-2 md:col-span-2">
                      <button className={buttonClass} onClick={() => submitReview(candidate, "edit")} disabled={busy || reviewMutation.isPending}>
                        {busy && reviewMutation.variables?.decision === "edit" ? "Saving…" : "Save draft"}
                      </button>
                      <button className="inline-flex items-center gap-1.5 rounded-md bg-teal-800 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-900 disabled:opacity-50" onClick={() => submitReview(candidate, "accept")} disabled={busy || reviewMutation.isPending}>
                        <Check className="h-3.5 w-3.5" />{busy && reviewMutation.variables?.decision === "accept" ? "Accepting…" : "Accept & identify opportunity"}
                      </button>
                      <button className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50" onClick={() => submitReview(candidate, "reject")} disabled={busy || reviewMutation.isPending}>
                        <X className="h-3.5 w-3.5" />{busy && reviewMutation.variables?.decision === "reject" ? "Rejecting…" : "Reject"}
                      </button>
                      {reviewMutation.isPending && busy && <span className="text-[11px] text-slate-500">Updating review…</span>}
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap items-start justify-between gap-2 border-t border-slate-200 pt-3 text-xs">
                    <p className="text-slate-600"><span className="font-semibold text-slate-800">Confirmed vendor:</span> {candidate.confirmedVendor || "—"}{candidate.reviewNote && <span className="ml-2"><span className="font-semibold text-slate-800">Review note:</span> {candidate.reviewNote}</span>}</p>
                    {candidate.proposedAnnualSavings != null && <p className="font-semibold text-slate-700">{candidate.currency} {candidate.proposedAnnualSavings} / year <span className="font-normal text-slate-500">· owner assumption</span></p>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
