import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ExternalLink, RefreshCw, Sparkles } from "lucide-react";
import { tenantFetch } from "@/lib/queryClient";
import { activeProjectAppRun, type ProjectAppGeneration } from "@shared/projectAppGeneration";

type ApplicationData = {
  configured: boolean; eligibility: string | null; brief: string; requirementsHash: string;
  version: number; requirementsVersion: number | null; runs: ProjectAppGeneration[];
  embeddedPreviewAvailable: boolean;
};
const labels: Record<ProjectAppGeneration["status"], string> = {
  queued: "Queued", generating: "Generating", ready: "Application generated",
  failed: "Generation failed", "needs-review": "Check existing request",
};

export function ProjectApplicationGenerator({ caseId, companyId, canEdit, unsavedChanges = false, sourceVersion }: {
  caseId: string; companyId: string; canEdit: boolean; unsavedChanges?: boolean; sourceVersion?: number;
}) {
  const endpoint = `/api/business-case-lifecycle/${encodeURIComponent(caseId)}/application`;
  const [confirmed, setConfirmed] = useState(false);
  const requestId = useRef<string | null>(null);
  async function call<T>(path: string, body?: unknown): Promise<T> {
    const response = await tenantFetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "x-config-id": companyId, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "The application request failed.");
    return payload;
  }
  const query = useQuery<ApplicationData>({
    queryKey: [endpoint, companyId, sourceVersion], queryFn: () => call<ApplicationData>(endpoint),
    staleTime: 0,
  });
  useEffect(() => { setConfirmed(false); requestId.current = null; }, [caseId, companyId, query.data?.requirementsHash]);
  const start = useMutation({
    mutationFn: async () => {
      if (!query.data) throw new Error("Load the saved requirements first.");
      requestId.current ||= crypto.randomUUID();
      return call(endpoint, { requestId: requestId.current, expectedVersion: query.data.version,
        requirementsHash: query.data.requirementsHash, sharingConfirmed: true });
    },
    onSuccess: async () => { requestId.current = null; setConfirmed(false); await query.refetch(); },
  });
  const refresh = useMutation({
    mutationFn: (runId: string) => call(`${endpoint}/${encodeURIComponent(runId)}/refresh`, {}),
    onSuccess: () => query.refetch(),
  });
  const latest = query.data?.runs[0];
  useEffect(() => {
    if (!canEdit || !latest || !activeProjectAppRun(latest)) return;
    const timer = setInterval(() => { if (!refresh.isPending) refresh.mutate(latest.id); }, 10_000);
    return () => clearInterval(timer);
  }, [canEdit, latest?.id, latest?.status, refresh.isPending]);
  const data = query.data;
  const blocked = data?.runs.some(run => activeProjectAppRun(run) || run.status === "needs-review");
  const error = query.error || start.error || refresh.error;
  return <section className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-white p-4" aria-label="Use-case application generation">
    <div className="flex items-center justify-between gap-3">
      <div><h3 className="text-sm font-semibold text-slate-900">Use-case application</h3>
        <p className="mt-1 text-xs leading-5 text-slate-600">Generate with v0 from this project's saved requirements. Generation does not publish an app or approve the project.</p></div>
      <button type="button" aria-label="Reload generation status" onClick={() => query.refetch()} className="rounded border border-slate-200 p-2"><RefreshCw size={15} /></button>
    </div>
    {query.isLoading && <p className="text-sm text-slate-600">Loading application status…</p>}
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error.message}</p>}
    {data && <>
      {!data.configured && <p className="text-sm text-amber-800">The server-side v0 API key is not configured.</p>}
      {data.eligibility && <p className="text-sm text-amber-800">{data.eligibility}</p>}
      {unsavedChanges && <p className="text-sm text-amber-800">Save your changes before generating. Unsaved edits are not sent to v0.</p>}
      <details className="rounded border border-slate-200">
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-slate-700">Review exactly what will be sent to v0</summary>
        <pre className="max-h-80 overflow-auto whitespace-pre-wrap border-t border-slate-200 p-3 text-xs leading-5 text-slate-700">{data.brief}</pre>
      </details>
      {canEdit && <div className="space-y-3">
        <label className="flex items-start gap-2 text-sm leading-5 text-slate-700">
          <input type="checkbox" className="mt-1" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
          <span>I approve sending the displayed saved requirements to v0 and starting a paid generation. No attachments or source-system credentials will be sent.</span>
        </label>
        <button type="button" disabled={!confirmed || !data.configured || !!data.eligibility || unsavedChanges || blocked || start.isPending}
          onClick={() => start.mutate()} className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-brand-primary,#003781)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-45">
          <Sparkles size={15} />{start.isPending ? "Requesting generation…" : data.runs.some(r => r.chatId) ? "Update generated application" : "Generate application"}
        </button>
      </div>}
      {!canEdit && <p className="text-sm text-slate-600">An Editor or Admin can start a generation.</p>}
      {!!data.runs.length && <div className="space-y-3 border-t border-slate-200 pt-3">
        {data.runs.map((run, index) => <details key={run.id} open={index === 0} className="rounded-lg border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">{labels[run.status]} · {new Date(run.createdAt).toLocaleString()}</summary>
          <div className="mt-2 space-y-2 text-xs leading-5 text-slate-600">
            <p>Case revision {run.caseRevision} · {run.requirementsVersion === null ? "Saved case brief" : `BRD / TRD v${run.requirementsVersion}`}</p>
            <p className="break-all">Request: {run.id}</p>
            <details><summary className="cursor-pointer font-medium">Requirements sent for this request</summary>
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs">{run.requirementsSnapshot}</pre>
            </details>
            {run.error && <p role="alert" className="text-red-800">{run.error}</p>}
            {run.chatId && <a className="inline-flex items-center gap-1 font-semibold text-[var(--color-brand-primary,#003781)] hover:underline"
              href={`https://v0.app/chat/${encodeURIComponent(run.chatId)}`} target="_blank" rel="noopener noreferrer">
              Open in v0 <ExternalLink size={13} />
            </a>}
            {run.status === "ready" && <p>Open in v0 to view the application. Its private workspace requires access through v0.</p>}
            {canEdit && <button type="button" disabled={refresh.isPending} className="block rounded border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-45" onClick={() => refresh.mutate(run.id)}>Check existing request</button>}
          </div>
        </details>)}
      </div>}
    </>}
  </section>;
}
