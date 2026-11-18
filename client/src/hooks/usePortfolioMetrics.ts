import { useQuery } from "@tanstack/react-query";
import { tenantFetch } from "@/lib/queryClient";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import type { aggregateProjectBudgets } from "@shared/projectBudget";

export interface PortfolioMetrics {
  summary: {
    totalProjects: number;
    projectsByStatus: {
      green: number;
      amber: number;
      red: number;
      planning: number;
      unknown: number;
      other: number;
    };
    criticalProjects: number;
    highProjects: number;
  };
  financial: {
    totalBudget: number | null;
    totalSpent: number | null;
    budgetUtilization: number | null;
    totalRoiValue: null;
    expectedROI: { value: number | null; count: number };
    budgetSummary: ReturnType<typeof aggregateProjectBudgets>;
    budgetUnit: string | null;
    budgetAtRisk: number | null;
    budgetAtRiskEpicCount: number;
    budgetAtRiskSummary: ReturnType<typeof aggregateProjectBudgets>;
  };
  performance: {
    avgPredictability: number;
    avgVelocity: number;
    healthScore: number | null;
    healthDenominator: number;
    healthDefinition: string;
  };
  lastCalculated: string;
}

export interface BusinessUnitMetrics {
  businessUnitId: string;
  totalProjects: number;
  projectsByStatus: {
    green: number;
    amber: number;
    red: number;
  };
  financial: {
    totalBudget: number | null;
    totalSpent: number | null;
    budgetUtilization: number | null;
    totalRoiValue: null;
    expectedROI: { value: number | null; count: number };
    budgetSummary: ReturnType<typeof aggregateProjectBudgets>;
  };
  lastCalculated: string;
}

export function usePortfolioMetrics() {
  const { id: configId } = useCompanyConfig();
  const resolved = useCompanyConfigResolved();
  return useQuery<PortfolioMetrics, Error>({
    queryKey: ["portfolio-metrics", configId],
    enabled: resolved,
    queryFn: async () => {
      const response = await tenantFetch("/api/portfolio/metrics", { headers: { "x-config-id": configId } });
      if (!response.ok) {
        throw new Error("Failed to fetch portfolio metrics");
      }
      return response.json();
    },
    staleTime: 30000,
    refetchInterval: 60000,
  });
}

export function useBusinessUnitMetrics(businessUnitId: string) {
  const { id: configId } = useCompanyConfig();
  const resolved = useCompanyConfigResolved();
  return useQuery<BusinessUnitMetrics, Error>({
    queryKey: ["portfolio-metrics", businessUnitId, configId],
    queryFn: async () => {
      const response = await tenantFetch(`/api/portfolio/metrics/${encodeURIComponent(businessUnitId)}`, { headers: { "x-config-id": configId } });
      if (!response.ok) {
        throw new Error("Failed to fetch business unit metrics");
      }
      return response.json();
    },
    enabled: resolved && !!businessUnitId,
    staleTime: 30000,
  });
}
