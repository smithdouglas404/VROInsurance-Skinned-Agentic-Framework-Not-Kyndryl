import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Building2, CircleAlert, FolderKanban, RefreshCw } from "lucide-react";
import type { BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import { getProjectStatus } from "@shared/projectStatus";
import type { PMOProject, PortfolioData } from "@/hooks/usePortfolioData";
import { tenantFetch } from "@/lib/queryClient";
import { useCompanyConfig } from "@/lib/company-config-context";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import { selectActiveProgramProjects, selectPendingProgramProjects, type ProgramLifecycleSummary } from "./programProjectViews";

type LifecycleReply = {
  cases: Array<{ lifecycle: BusinessCaseLifecycle }>;
  divisions: Array<{ id: string; name: string }>;
  projects: Array<{ id: string; name: string; divisionId: string | null }>;
};

type View = "active" | "pending";

function statusClasses(tone: ReturnType<typeof getProjectStatus>["tone"]) {
  if (tone === "green") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (tone === "amber") return "border-amber-200 bg-amber-50 text-amber-800";
  if (tone === "red") return "border-rose-200 bg-rose-50 text-rose-800";
  return "border-slate-200 bg-slate-50 text-slate-700";
}

function healthBorder(tone: ReturnType<typeof getProjectStatus>["tone"]) {
  if (tone === "green") return "border-l-emerald-500";
  if (tone === "amber") return "border-l-amber-500";
  if (tone === "red") return "border-l-rose-500";
  return "border-l-slate-400";
}

function describeProject(project: PMOProject, lifecycle?: ProgramLifecycleSummary) {
  return project.description?.trim() ||
    lifecycle?.intake.problem?.trim() ||
    lifecycle?.intake.intendedOutcome?.trim() ||
    "No project description recorded.";
}

export function AllianzProgramProjects() {
  const company = useCompanyConfig();
  const [view, setView] = useState<View>("active");
  const projectsQuery = useQuery<PortfolioData>({
    queryKey: ["/api/portfolio-data", { configId: company.id }],
    enabled: Boolean(company.id),
    staleTime: 30_000,
    queryFn: async () => {
      const response = await tenantFetch("/api/portfolio-data", { headers: { "x-config-id": company.id } });
      if (!response.ok) throw new Error(`Project portfolio could not be loaded (${response.status}).`);
      return response.json() as Promise<PortfolioData>;
    },
  });
  const lifecycleQuery = useQuery<LifecycleReply>({
    queryKey: ["/api/business-case-lifecycle", { configId: company.id }],
    enabled: Boolean(company.id),
    staleTime: 15_000,
    queryFn: async () => {
      const response = await tenantFetch("/api/business-case-lifecycle", { headers: { "x-config-id": company.id } });
      if (!response.ok) throw new Error(`Project approval statuses could not be loaded (${response.status}).`);
      return response.json() as Promise<LifecycleReply>;
    },
  });
  const projects = projectsQuery.data?.pmoProjects ?? [];
  const lifecycles = useMemo(
    () => (lifecycleQuery.data?.cases ?? []).map(({ lifecycle }) => lifecycle),
    [lifecycleQuery.data],
  );
  const activeProjects = useMemo(
    () => selectActiveProgramProjects(projects, lifecycles),
    [projects, lifecycles],
  );
  const pendingProjects = useMemo(
    () => selectPendingProgramProjects(lifecycles, lifecycleQuery.data?.projects ?? []),
    [lifecycles, lifecycleQuery.data?.projects],
  );
  const loading = projectsQuery.isLoading || lifecycleQuery.isLoading;
  const error = projectsQuery.error || lifecycleQuery.error;
  const retry = () => { void projectsQuery.refetch(); void lifecycleQuery.refetch(); };
  const divisions = new Map((lifecycleQuery.data?.divisions ?? []).map((division) => [division.id, division.name]));

  return (
    <section className="space-y-4" data-testid="allianz-program-projects">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Projects &amp; approval status</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            Review items waiting on a human decision, or scan approved project and use-case delivery cards.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={retry} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh
        </Button>
      </header>

      <div role="tablist" aria-label="PMO project views" className="inline-flex max-w-full flex-wrap gap-2 rounded-lg border bg-white p-1">
        <button
          type="button" role="tab" aria-selected={view === "active"} onClick={() => setView("active")}
          className={`rounded-md px-3 py-2 text-sm font-medium ${view === "active" ? "bg-[var(--color-brand-primary)] text-white" : "text-slate-700 hover:bg-slate-50"}`}
        >
          Active portfolio <span className="ml-1 opacity-80">({activeProjects.length})</span>
        </button>
        <button
          type="button" role="tab" aria-selected={view === "pending"} onClick={() => setView("pending")}
          className={`rounded-md px-3 py-2 text-sm font-medium ${view === "pending" ? "bg-[var(--color-brand-primary)] text-white" : "text-slate-700 hover:bg-slate-50"}`}
        >
          Awaiting approval <span className="ml-1 opacity-80">({pendingProjects.length})</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <span><CircleAlert className="mr-2 inline h-4 w-4" />{error instanceof Error ? error.message : "PMO project data is unavailable."}</span>
          <Button variant="outline" size="sm" onClick={retry}>Try again</Button>
        </div>
      )}

      {loading ? <p role="status" className="rounded-xl border bg-white p-5 text-sm text-slate-600">Loading project status…</p> : error ? null : view === "active" ? (
        activeProjects.length ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {activeProjects.map((project) => {
              const lifecycle = lifecycles.find((item) => item.projectId === project.id);
              const rawStatus = getProjectStatus(project.projectStatus);
              const status = rawStatus.key === "planning" && lifecycle?.projectApproval?.status === "approved"
                ? { ...rawStatus, label: "Ready to Go" }
                : rawStatus;
              const projectType = project.projectType === "use-case" ? "Use Case" : "Project";
              const keyIndicator = project.safe.predictability > 0
                ? `Delivery predictability ${project.safe.predictability}%`
                : project.deliverables.total > 0
                  ? `${project.deliverables.completed}/${project.deliverables.total} deliverables`
                  : null;
              return (
                <Link key={project.id} href={`/project/${encodeURIComponent(project.id)}`} className="block">
                  <Card className={`h-full border-l-4 transition-shadow hover:shadow-md ${healthBorder(status.tone)}`}>
                    <CardContent className="flex h-full flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        <Badge variant="outline">{projectType}</Badge>
                        <Badge variant="outline" className={statusClasses(status.tone)}>{status.label}</Badge>
                      </div>
                      <h3 className="mt-3 text-base font-semibold text-slate-900">{project.name}</h3>
                      <p className="mt-2 line-clamp-2 min-h-10 text-sm text-slate-600">{describeProject(project, lifecycle)}</p>
                      <div className="mt-3 rounded-md bg-slate-50 p-2 text-sm">
                        <Building2 className="mr-1.5 inline h-4 w-4 text-slate-500" />
                        <span className="font-medium">Business segment:</span> {project.bu || "Not assigned"}
                      </div>
                      {keyIndicator && <p className="mt-3 text-xs text-slate-600">{keyIndicator}</p>}
                      <span className="mt-auto flex items-center justify-between pt-3 text-xs font-medium text-[var(--color-brand-primary)]">
                        Open project <ArrowUpRight className="h-4 w-4" />
                      </span>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        ) : <div className="rounded-xl border border-dashed bg-white p-7 text-center">
          <FolderKanban className="mx-auto h-7 w-7 text-slate-400" />
          <h3 className="mt-2 font-semibold text-slate-800">No active projects</h3>
          <p className="mt-1 text-sm text-slate-600">Approved project and use-case records will appear here with their current delivery status.</p>
        </div>
      ) : pendingProjects.length ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {pendingProjects.map((item) => {
            const approval = item.lifecycle.projectApproval!;
            const division = divisions.get(approval.divisionId) || item.lifecycle.intake.divisionId;
            const statusTone = item.statusLabel === "Ready for Approval"
              ? "green"
              : item.statusLabel === "Returned" ? "red" : "amber";
            return (
              <Card key={item.lifecycle.caseId} className={`border-l-4 ${statusTone === "green" ? "border-l-emerald-500" : statusTone === "red" ? "border-l-rose-500" : "border-l-amber-400"}`}>
                <CardContent className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="outline">{item.typeLabel}</Badge>
                      <Badge variant="outline" className={statusClasses(statusTone)}>{item.statusLabel}</Badge>
                    </div>
                  </div>
                  <h3 className="mt-3 text-base font-semibold text-slate-900">{item.projectName}</h3>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{item.lifecycle.intake.problem || item.lifecycle.intake.intendedOutcome || "No project description recorded."}</p>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                    <span><strong>Business segment:</strong> {divisions.get(approval.divisionId) || division}</span>
                  </div>
                  <div className="mt-4 border-t pt-3">
                    <Link
                      href={`/product-management?projectId=${encodeURIComponent(item.lifecycle.projectId!)}`}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-brand-primary)] hover:underline"
                    >
                      Review in Product Management <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : <div className="rounded-xl border border-dashed bg-white p-7 text-center">
        <h3 className="font-semibold text-slate-800">No project approvals waiting</h3>
        <p className="mt-1 text-sm text-slate-600">Drafts, submitted projects and use cases awaiting a human decision will appear here.</p>
      </div>}
    </section>
  );
}
