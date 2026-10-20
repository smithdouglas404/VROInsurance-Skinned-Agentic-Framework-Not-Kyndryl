import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Activity, ExternalLink } from "lucide-react";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";

type PortfolioDoraProject = {
  projectId: string;
  projectName: string;
  status: string | null;
  deploymentFrequencyPerWeek: number;
  leadTimeForChangesHours: number;
  changeFailureRatePct: number;
  meanTimeToRestoreMinutes: number;
  band: "elite" | "high" | "medium" | "low";
};

type PortfolioDoraReply = {
  configId: string;
  projectCount: number;
  averages: {
    deploymentFrequencyPerWeek: number | null;
    leadTimeForChangesHours: number | null;
    changeFailureRatePct: number | null;
    meanTimeToRestoreMinutes: number | null;
    deliveryPredictability: number | null;
  };
  predictabilityProjectCount: number;
  bands: Partial<Record<PortfolioDoraProject["band"], number>>;
  projects: PortfolioDoraProject[];
};

const tiles = [
  { id: "deployment-frequency", label: "Deploy frequency", key: "deploymentFrequencyPerWeek", unit: "/wk" },
  { id: "lead-time", label: "Lead time for changes", key: "leadTimeForChangesHours", unit: "h" },
  { id: "change-failure", label: "Change failure rate", key: "changeFailureRatePct", unit: "%" },
  { id: "restore-time", label: "Mean time to restore", key: "meanTimeToRestoreMinutes", unit: "min" },
  { id: "delivery-predictability", label: "Delivery predictability", key: "deliveryPredictability", unit: "%" },
] as const;

const bandLabels: Record<PortfolioDoraProject["band"], string> = {
  elite: "Elite",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export function PortfolioDoraSummary() {
  const config = useCompanyConfig();
  const resolved = useCompanyConfigResolved();
  const query = useQuery<PortfolioDoraReply>({
    queryKey: ["portfolio-dora", config.id],
    enabled: resolved,
    queryFn: async () => {
      const response = await tenantFetch("/api/observability/portfolio/dora", {
        headers: { "x-config-id": config.id },
      });
      if (!response.ok) throw new Error("Portfolio DORA metrics could not be loaded.");
      const result: PortfolioDoraReply = await response.json();
      if (result.configId !== config.id) throw new Error("The company changed. Refresh portfolio DORA metrics.");
      return result;
    },
    staleTime: 30_000,
  });

  if (!resolved || query.isLoading) {
    return <section className="rounded-xl border border-purple-200 bg-white p-4" role="status">Loading portfolio DORA metrics…</section>;
  }
  if (query.isError) {
    return <section className="rounded-xl border border-rose-200 bg-white p-4 text-sm text-rose-800" role="alert">
      Portfolio DORA metrics are unavailable.{" "}
      <button className="underline" onClick={() => void query.refetch()}>Retry</button>
    </section>;
  }

  const data = query.data!;
  return (
    <section className="rounded-xl border border-purple-200 bg-white p-4 shadow-sm" data-testid="portfolio-dora-summary">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Activity className="h-4 w-4 text-purple-700" /> Portfolio delivery &amp; DORA
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Average delivery telemetry across {data.projectCount} open projects.
          </p>
        </div>
        <span className="rounded-full bg-purple-50 px-3 py-1 text-sm font-medium text-purple-800">
          {Object.entries(data.bands).map(([band, count]) => `${count} ${bandLabels[band as PortfolioDoraProject["band"]]}`).join(" · ") || "No projects"}
        </span>
      </header>

      <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-5">
        {tiles.map(tile => {
          const value = data.averages[tile.key];
          return <div key={tile.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3" data-testid={`portfolio-dora-${tile.id}`}>
            <p className="text-xs font-medium text-slate-600">{tile.label}</p>
            <p className="mt-1 text-xl font-semibold text-slate-900">
              {value === null ? "—" : `${value}${tile.unit}`}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Mean across {tile.key === "deliveryPredictability" ? data.predictabilityProjectCount : data.projectCount} projects
            </p>
          </div>;
        })}
      </div>

      <details className="mt-4 rounded-lg border border-slate-200">
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-slate-800">
          Inspect project DORA readings ({data.projectCount})
        </summary>
        <div className="max-h-80 overflow-auto border-t border-slate-200">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-[minmax(180px,1fr)_repeat(4,minmax(72px,auto))_auto] gap-3 border-b bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
              <span>Project</span><span>Deploy / wk</span><span>Lead time</span><span>Change failure</span><span>Restore</span><span>Band</span>
            </div>
            {data.projects.map(project => <div key={project.projectId} className="grid grid-cols-[minmax(180px,1fr)_repeat(4,minmax(72px,auto))_auto] items-center gap-3 border-b border-slate-100 px-3 py-2 text-xs last:border-0" data-testid={`portfolio-dora-project-${project.projectId}`}>
            <Link href={`/project/${project.projectId}?tab=overview#dora`} className="font-medium text-blue-700 hover:underline">
              {project.projectName}<ExternalLink className="ml-1 inline h-3 w-3" />
            </Link>
            <span>{project.deploymentFrequencyPerWeek}/wk</span>
            <span>{project.leadTimeForChangesHours}h</span>
            <span>{project.changeFailureRatePct}%</span>
            <span>{project.meanTimeToRestoreMinutes}m</span>
            <span className="font-medium">{bandLabels[project.band]}</span>
          </div>)}
          {!data.projects.length && <p className="p-3 text-sm text-slate-600">No open projects in this portfolio.</p>}
          </div>
        </div>
      </details>
    </section>
  );
}
