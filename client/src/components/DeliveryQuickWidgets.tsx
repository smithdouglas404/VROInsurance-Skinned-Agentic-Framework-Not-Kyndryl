import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { AlertTriangle, ArrowRight, Wallet } from "lucide-react";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Progress } from "@/components/ui/progress";
import { ProjectStatusBadge } from "@/components/ProjectStatusBadge";
import { getDeliveryQuickMetrics, type DeliveryProject } from "@shared/deliveryQuickMetrics";

export function DeliveryQuickWidgets({ widget }: { widget?: "delivery-risk" | "delivery-budget" } = {}) {
  const config = useCompanyConfig();
  const resolved = useCompanyConfigResolved();
  const [detail, setDetail] = useState<"risk" | "budget" | null>(null);
  const query = useQuery<DeliveryProject[]>({
    queryKey: ["delivery-quick-projects", config.id],
    enabled: resolved,
    queryFn: async () => {
      const response = await tenantFetch("/api/projects", { headers: { "x-config-id": config.id } });
      if (!response.ok) throw new Error("Unable to load delivery project data.");
      return response.json();
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
  if (!resolved || query.isLoading) {
    return <div className="rounded-lg border p-3 text-xs text-slate-500" role="status">Loading delivery overview…</div>;
  }
  if (query.isError) {
    return <div className="rounded-lg border p-3 text-xs" role="alert">
      Delivery overview unavailable. <button className="underline" onClick={() => query.refetch()}>Retry</button>
    </div>;
  }
  const metrics = getDeliveryQuickMetrics(query.data ?? [], config.id);
  const riskProjects = [...metrics.critical, ...metrics.atRisk, ...metrics.onTrack, ...metrics.other];
  const rows = detail === "budget"
    ? metrics.budgets.map(entry => ({ project: entry.project, percent: entry.percent }))
    : riskProjects.map(project => ({ project, percent: null }));
  return (
    <>
      <div className={widget ? "contents" : "grid grid-cols-1 sm:grid-cols-2 gap-3"} data-testid="delivery-quick-widgets">
        {(!widget || widget === "delivery-risk") && <div className="rounded-lg border border-purple-100 bg-white p-3" data-testid="delivery-risk-widget">
          <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            <AlertTriangle className="h-4 w-4 text-purple-600" /> Delivery Risk
          </h4>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {metrics.atRisk.length + metrics.critical.length}
            <span className="ml-2 text-xs font-normal text-slate-500">need attention</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
            <span className="text-emerald-700">{metrics.onTrack.length} on track</span>
            <span className="text-amber-700">{metrics.atRisk.length} at risk / delayed</span>
            <span className="text-rose-700">{metrics.critical.length} critical / blocked</span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {metrics.open.length} open projects · {metrics.other.length} planning, on hold or not assessed
          </p>
          <Button variant="link" size="sm" className="mt-1 h-auto px-0 text-xs text-purple-700" disabled={!metrics.open.length} onClick={() => setDetail("risk")} data-testid="button-delivery-risk-projects">
            View projects <ArrowRight className="ml-1 h-3 w-3" />
          </Button>
        </div>}
        {(!widget || widget === "delivery-budget") && <div className="rounded-lg border border-purple-100 bg-white p-3" data-testid="delivery-budget-widget">
          <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            <Wallet className="h-4 w-4 text-purple-600" /> Budget Consumption
          </h4>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {metrics.averageBudgetUsed === null ? "—" : `${Math.round(metrics.averageBudgetUsed)}%`}
          </p>
          <p className="mt-1 text-xs text-slate-600">Average project budget used</p>
          <Progress className="mt-2 h-1.5" value={Math.min(100, metrics.averageBudgetUsed ?? 0)} />
          <p className="mt-2 text-[11px] text-slate-500">
            {metrics.budgets.length} of {metrics.open.length} open projects with recorded spend and budget · {metrics.overBudget} over budget
          </p>
          <Button variant="link" size="sm" className="mt-1 h-auto px-0 text-xs text-purple-700" disabled={!metrics.budgets.length} onClick={() => setDetail("budget")} data-testid="button-delivery-budget-projects">
            View spend by project <ArrowRight className="ml-1 h-3 w-3" />
          </Button>
        </div>}
      </div>
      <Sheet open={detail !== null} onOpenChange={open => { if (!open) setDetail(null); }}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{detail === "budget" ? "Budget Consumption" : "Delivery Risk"}</SheetTitle>
            <SheetDescription>
              {detail === "budget"
                ? "Recorded spend divided by each project's budget. The summary averages these percentages, not currency amounts. Completed and cancelled projects are excluded."
                : "Recorded delivery status, not project priority. Projects needing attention appear first. Completed and cancelled projects are excluded."}
            </SheetDescription>
          </SheetHeader>
          <ul className="mt-5 space-y-2" data-testid="delivery-widget-project-list">
            {rows.map(({ project, percent }) => (
              <li key={project.id}>
                <Link href={`/project/${project.id}`} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm hover:bg-slate-50">
                  <span>{project.name}</span>
                  {percent === null ? <ProjectStatusBadge status={project.status} /> : (
                    <span className={`shrink-0 font-semibold ${percent > 100 ? "text-rose-700" : "text-slate-700"}`}>{Math.round(percent)}%</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
    </>
  );
}