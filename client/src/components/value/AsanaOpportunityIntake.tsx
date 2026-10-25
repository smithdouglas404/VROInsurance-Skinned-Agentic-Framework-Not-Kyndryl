import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { tenantFetch } from "@/lib/queryClient";
import type { AsanaOpportunityPreview } from "@shared/asanaProjectOpportunity";
import { AsanaSyncControls } from "./AsanaPlanningSync";

async function read<T>(path: string, companyId: string): Promise<T> {
  const response = await tenantFetch(path, { headers: { "x-config-id": companyId } });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Asana intake could not be loaded.");
  return result;
}
export function AsanaOpportunityIntake({ companyId, canEdit, canManage = false, onReview, onOpen }: {
  companyId: string; canEdit: boolean; canManage?: boolean;
  onReview: (source: AsanaOpportunityPreview) => void; onOpen: (caseId: string) => void;
}) {
  const query = useQuery<{ project: { name: string }; tasks: AsanaOpportunityPreview[] }>({
    queryKey: ["/api/vro/asana/intake", companyId],
    queryFn: () => read("/api/vro/asana/intake", companyId),
    staleTime: 60_000, retry: false,
  });
  const source = useMutation({
    mutationFn: (taskGid: string) => read<AsanaOpportunityPreview>(`/api/vro/asana/intake/${encodeURIComponent(taskGid)}`, companyId),
    onSuccess: onReview,
  });
  const template = query.data?.tasks.find(task => task.isTemplate);
  const tasks = query.data?.tasks.filter(task => !task.isTemplate) || [];
  return <details className="mb-5 rounded-xl border border-slate-200 bg-white p-4">
    <summary className="cursor-pointer text-base font-semibold text-[#003781]">Project Opportunities from Asana</summary>
    <p className="mt-3 text-sm text-slate-600">Use the separate private intake project. Review the imported fields and confirm planning skills before saving an opportunity. Discussion does not replace human approval.</p>
    <div className="my-3 flex flex-wrap items-center gap-3">
      {template?.url && <a className="text-sm font-semibold text-[#003781] underline" href={template.url} target="_blank" rel="noopener noreferrer">Open the template in Asana</a>}
      <Button type="button" variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>Refresh Asana</Button>
    </div>
    {query.isLoading && <p className="text-sm">Loading intake…</p>}
    {query.error && <p role="alert" className="text-sm text-red-700">{query.error.message}</p>}
    {source.error && <p role="alert" className="text-sm text-red-700">{source.error.message}</p>}
    {query.data && !tasks.length && <p className="text-sm text-slate-600">No submissions yet. Duplicate the Asana template, complete the required fields, then refresh this list.</p>}
    <div className="grid gap-3 md:grid-cols-2">{tasks.map(task => <article key={task.taskGid} className="rounded-lg border border-slate-200 p-4">
      <h3 className="font-semibold text-slate-900">{task.name}</h3>
      <p className="mt-1 text-sm text-slate-600">{task.fields?.segmentName || "Segment not supplied"} · {task.fields?.opportunityType?.replaceAll("-", " ") || "Type not supplied"}</p>
      {task.issues.length > 0 && <p className="mt-2 text-sm text-amber-800">Complete in Asana: {task.issues.join(", ")}.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {task.caseId ? <Button type="button" variant="outline" onClick={() => onOpen(task.caseId!)}>Open linked opportunity</Button> :
          canEdit && <Button type="button" variant="outline" disabled={source.isPending || task.issues.length > 0}
            onClick={() => source.mutate(task.taskGid)}>Review intake</Button>}
        {task.url && <a className="text-sm text-[#003781] underline" href={task.url} target="_blank" rel="noopener noreferrer">View source</a>}
      </div>
      {task.caseId && <ImportedAsanaEvidence companyId={companyId} taskGid={task.taskGid} />}
    </article>)}</div>
    <p className="mt-3 text-sm text-slate-500">One opportunity is linked to each Asana task. Later planning edits use the synchronization and human-review controls below.</p>
    <AsanaSyncControls companyId={companyId} canManage={canManage} canEdit={canEdit} />
  </details>;
}

function ImportedAsanaEvidence({ companyId, taskGid }: { companyId: string; taskGid: string }) {
  const [open, setOpen] = useState(false);
  const query = useQuery<{ source_snapshot: AsanaOpportunityPreview & { sourceNotes: string };
    imported_at: string; imported_by: string }>({
    queryKey: ["/api/vro/asana/intake", companyId, taskGid, "evidence"],
    queryFn: () => read(`/api/vro/asana/intake/${encodeURIComponent(taskGid)}/evidence`, companyId),
    enabled: open, retry: false, staleTime: Infinity,
  });
  const snapshot = query.data?.source_snapshot;
  return <details className="mt-3 text-sm" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold text-[#003781]">Imported evidence</summary>
    {query.isLoading && <p className="mt-2">Loading the saved source…</p>}
    {query.error && <p role="alert" className="mt-2 text-red-700">{query.error.message}</p>}
    {snapshot && <div className="mt-2 space-y-2">
      <p className="text-slate-600">Submitted by {snapshot.createdBy?.name || snapshot.createdBy?.gid || "Asana contributor"}.
        {" "}Imported {new Date(query.data!.imported_at).toLocaleString()}.</p>
      <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded border bg-slate-50 p-3 font-sans">{snapshot.sourceNotes}</pre>
      <p className="font-semibold">Supporting attachments</p>
      {(snapshot.attachments || []).map(file => <p key={file.gid}>{file.view_url && /^https:\/\//i.test(file.view_url) ?
        <a href={file.view_url} target="_blank" rel="noopener noreferrer" className="text-[#003781] underline">{file.name}</a> : file.name}</p>)}
      <p className="font-semibold">Contributor discussion — not formal approvals</p>
      {(snapshot.discussion || []).map(comment => <blockquote key={comment.gid} className="border-l-2 border-slate-200 pl-3">
        <span className="font-semibold">{comment.created_by?.name || comment.created_by?.gid || "Asana contributor"}: </span>{comment.text}
      </blockquote>)}
    </div>}
  </details>;
}
