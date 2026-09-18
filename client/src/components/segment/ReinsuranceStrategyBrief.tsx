import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ReStrategyBriefPanel } from "@/components/ReStrategyBriefPanel";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import type { ReStrategyBrief } from "@shared/reStrategyBrief";

export function ReinsuranceStrategyBrief() {
  const config = useCompanyConfig();
  const resolved = useCompanyConfigResolved();
  const [, navigate] = useLocation();
  const query = useQuery<{ brief: ReStrategyBrief | null }>({
    queryKey: ["reinsurance-strategy-brief", config.id],
    enabled: resolved,
    queryFn: async () => {
      const response = await tenantFetch("/api/insights/reinsurance-strategy", {
        headers: { "x-config-id": config.id },
      });
      if (!response.ok) throw new Error("Unable to load the Re business strategy.");
      return response.json();
    },
    staleTime: 24 * 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  if (!resolved || query.isLoading) {
    return <p className="text-sm text-muted-foreground">Loading Re business strategy…</p>;
  }
  if (query.isError) {
    return (
      <div role="alert" className="rounded-lg border p-4 text-sm">
        Unable to load the Re business strategy.{" "}
        <button className="underline" onClick={() => query.refetch()}>Retry</button>
      </div>
    );
  }
  if (!query.data?.brief) return null;
  return (
    <ReStrategyBriefPanel
      brief={query.data.brief}
      onRelatedProjectClick={(id) => navigate(`/project/${id}`)}
    />
  );
}