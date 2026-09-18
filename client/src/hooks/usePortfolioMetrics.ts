import { useQuery } from "@tanstack/react-query";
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
  return useQuery<PortfolioMetrics, Error>({
    queryKey: ["portfolio-metrics"],
    queryFn: async () => {
      const response = await fetch("/api/portfolio/metrics");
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
  return useQuery<BusinessUnitMetrics, Error>({
    queryKey: ["portfolio-metrics", businessUnitId],
    queryFn: async () => {
      const response = await fetch(`/api/portfolio/metrics/${encodeURIComponent(businessUnitId)}`);
      if (!response.ok) {
        throw new Error("Failed to fetch business unit metrics");
      }
      return response.json();
    },
    enabled: !!businessUnitId,
    staleTime: 30000,
  });
}
