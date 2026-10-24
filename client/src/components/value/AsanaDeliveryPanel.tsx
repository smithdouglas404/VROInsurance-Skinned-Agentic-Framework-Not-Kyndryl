import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, ListChecks, RefreshCw } from "lucide-react";

type DeliveryProject = {
  id: string;
  name: string;
  divisionId: string | null;
  valueStreamId: string | null;
};

type DeliveryTask = {
  gid: string;
  name: string;
  completed: boolean;
  dueOn: string | null;
  assigneeName: string | null;
  sectionName: string | null;
  url: string | null;
  mappedProjectId: string | null;
  mappingNeedsReview: boolean;
};

type DeliveryData = {
  project: { gid: string; name: string; privacy: string; url: string | null };
  projects: DeliveryProject[];
  tasks: DeliveryTask[];
  truncated: boolean;
};

async function readDeliveryData(): Promise<DeliveryData> {
  const response = await fetch("/api/vro/asana/delivery", { cache: "no-store" });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload?.error || "Asana delivery data could not be loaded.");
  return payload as DeliveryData;
}

async function saveTaskMapping(input: { taskGid: string; projectId: string | null }): Promise<DeliveryData> {
  const response = await fetch(`/api/vro/asana/tasks/${encodeURIComponent(input.taskGid)}/mapping`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId: input.projectId }),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload?.error || "The project mapping could not be saved.");
  return payload as DeliveryData;
}

export function AsanaDeliveryPanel() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["/api/vro/asana/delivery"],
    queryFn: readDeliveryData,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const mapping = useMutation({
    mutationFn: saveTaskMapping,
    onSuccess: async (data) => {
      queryClient.setQueryData(["/api/vro/asana/delivery"], data);
      await queryClient.invalidateQueries({ queryKey: ["/api/vro/asana/delivery"] });
    },
  });

  const data = query.data;
  return <section className="rounded-xl border border-[var(--line)] bg-white p-5 shadow-sm" data-testid="asana-delivery-panel">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]"><ListChecks className="h-4 w-4 text-[var(--teal)]" /> Asana delivery work</div>
        <p className="mt-1 text-sm text-[var(--muted)]">Read-only tasks from the private Allianz workspace, linked here to projects approved through a Business Case.</p>
      </div>
      <div className="flex items-center gap-2">
        {data?.project.url && <a href={data.project.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-3 py-2 text-sm font-medium hover:bg-[var(--mist)]">Open Asana <ExternalLink className="h-3.5 w-3.5" /></a>}
        <button type="button" onClick={() => query.refetch()} disabled={query.isFetching} className="inline-flex items-center gap-2 rounded-md border border-[var(--line)] px-3 py-2 text-sm font-medium hover:bg-[var(--mist)] disabled:opacity-60">
          <RefreshCw className={`h-4 w-4 ${query.isFetching ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>
    </div>

    {query.isPending && <p className="mt-5 text-sm text-[var(--muted)]">Loading the approved Asana project…</p>}
    {query.isError && <div role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{query.error.message}</div>}

    {data && <>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="font-semibold text-[var(--ink)]">{data.project.name}</span>
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">Private · read-only</span>
        <span className="text-[var(--muted)]">{data.tasks.length} {data.tasks.length === 1 ? "task" : "tasks"}</span>
        <span className="text-[var(--muted)]">Auto-refreshes every minute while this tab is open</span>
      </div>

      {data.projects.length === 0 && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">No project from an investment-approved Allianz Business Case is currently eligible for task mapping.</p>}
      {data.tasks.length === 0 && <p className="mt-4 rounded-lg bg-[var(--mist)] p-4 text-sm text-[var(--muted)]">There are no tasks in this Asana project yet. Add delivery tasks in Asana, then refresh to map them here. No VRO project data has been changed.</p>}

      {data.tasks.length > 0 && <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[680px] border-separate border-spacing-0 text-left text-sm">
          <thead><tr className="text-xs uppercase tracking-wide text-[var(--muted)]">
            <th className="border-b border-[var(--line)] px-3 py-2 font-semibold">Task</th>
            <th className="border-b border-[var(--line)] px-3 py-2 font-semibold">Owner / due</th>
            <th className="border-b border-[var(--line)] px-3 py-2 font-semibold">Approved Allianz project</th>
            <th className="border-b border-[var(--line)] px-3 py-2 font-semibold">Status</th>
          </tr></thead>
          <tbody>{data.tasks.map((task) => <tr key={task.gid} className="align-top">
            <td className="border-b border-[var(--line)] px-3 py-3">
              <div className="font-medium text-[var(--ink)]">{task.name}</div>
              {task.sectionName && <div className="mt-1 text-xs text-[var(--muted)]">{task.sectionName}</div>}
              {task.url && <a href={task.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[var(--teal)] hover:underline">View task <ExternalLink className="h-3 w-3" /></a>}
            </td>
            <td className="border-b border-[var(--line)] px-3 py-3 text-[var(--muted)]">
              <div>{task.assigneeName || "Unassigned"}</div>
              <div className="mt-1">{task.dueOn ? `Due ${task.dueOn}` : "No due date"}</div>
            </td>
            <td className="border-b border-[var(--line)] px-3 py-3">
              <select
                aria-label={`Map ${task.name} to an approved Allianz project`}
                value={task.mappedProjectId || ""}
                disabled={!data.projects.length || mapping.isPending}
                onChange={(event) => mapping.mutate({ taskGid: task.gid, projectId: event.target.value || null })}
                className="w-full rounded-md border border-[var(--line)] bg-white px-2.5 py-2 text-sm text-[var(--ink)] disabled:bg-gray-50 disabled:text-[var(--muted)]"
              >
                <option value="">Unmapped</option>
                {data.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
              </select>
              {task.mappingNeedsReview && <p className="mt-1 text-xs text-amber-800">The former project is no longer investment-approved. Review this mapping.</p>}
            </td>
            <td className="border-b border-[var(--line)] px-3 py-3 text-[var(--muted)]">{task.completed ? "Complete" : "Open"}</td>
          </tr>)}</tbody>
        </table>
        {data.truncated && <p className="mt-3 text-xs text-amber-800">Only the first 10,000 tasks are shown. Narrow the Asana project before syncing more.</p>}
      </div>}
      {mapping.isError && <p role="alert" className="mt-3 text-sm text-red-700">{mapping.error.message}</p>}
    </>}
  </section>;
}
