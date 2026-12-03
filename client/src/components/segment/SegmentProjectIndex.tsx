import { Card } from "@/components/ui/card";
import { getSafeStages, getStageLabel } from "@/lib/projects";
import { getProjectStatus } from "@shared/projectStatus";

interface ProjectListItem {
  id: string;
  name: string;
  status?: unknown;
  safeStage?: string | null;
}

const baseStatuses = ["on-track", "at-risk", "delayed", "critical", "planning"];

function stageLabel(value: string | null | undefined) {
  const stage = getSafeStages().find(stage => stage === value);
  return stage ? getStageLabel(stage) : "Planning stage pending";
}

export function countProjectStatuses(projects: ReadonlyArray<Pick<ProjectListItem, "status">>) {
  const counts = new Map(baseStatuses.map(key => [key, 0]));
  for (const project of projects) {
    const { key } = getProjectStatus(project.status);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts, ([key, count]) => ({ ...getProjectStatus(key), count }));
}

export function SegmentProjectStatusTiles({ projects }: { projects: ReadonlyArray<Pick<ProjectListItem, "status">> }) {
  return <>{countProjectStatuses(projects).filter(status => status.count > 0).map(status => {
    const color = status.tone === "green" ? "bg-green-50 border-green-200 text-green-700"
      : status.tone === "amber" ? "bg-amber-50 border-amber-200 text-amber-700"
      : status.tone === "red" ? "bg-red-50 border-red-200 text-red-700"
      : "bg-slate-50 border-slate-200 text-slate-700";
    return (
      <Card key={status.key} className={`p-4 ${color}`} data-testid={`kpi-${status.key}`}>
        <div className="text-2xl font-bold">{status.count}</div>
        <div className="text-sm">{status.label}</div>
      </Card>
    );
  })}</>;
}

export const projectCardId = (id: string) => `segment-project-${id}`;

export function focusProjectCard(id: string, doc: Document = document) {
  const target = doc.getElementById(projectCardId(id));
  if (!target) return;
  const reduceMotion = doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  target.focus({ preventScroll: true });
}

export function SegmentProjectIndex({ projects, total }: { projects: ReadonlyArray<ProjectListItem>; total: number }) {
  return (
    <Card className="p-4" data-testid="segment-project-index">
      <h3 className="text-sm font-semibold text-slate-900" aria-live="polite">Showing {projects.length} of {total} projects</h3>
      <p className="mt-1 text-xs text-slate-500">Status totals reflect this stage filter. Average expected ROI remains segment-wide.</p>
      {projects.length > 0 && <>
        <p className="mt-2 text-xs text-slate-600">Select a project below to jump to its full card. All matching projects are listed here.</p>
        <ol className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
          {projects.map((project, index) => (
            <li key={project.id}>
              <button
                type="button"
                className="flex w-full items-start gap-2 rounded-md border border-slate-200 p-2 text-left hover:border-blue-400 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
                aria-controls={projectCardId(project.id)}
                onClick={() => focusProjectCard(project.id)}
                data-testid={`project-index-${project.id}`}
              >
                <span className="min-w-5 text-xs tabular-nums text-slate-500">{index + 1}.</span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-slate-800">{project.name}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{getProjectStatus(project.status).label} · {stageLabel(project.safeStage)}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </>}
    </Card>
  );
}