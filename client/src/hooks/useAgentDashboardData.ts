import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useSimulation } from "@/contexts/SimulationContext";
import type { AgentDashboardData } from "@/lib/agentDataTransformers";
import {
  aggregateAgentBudgets,
  getCostCategoriesFromDivisions,
  getSavingsOpportunitiesFromProjects,
  getGovernanceItemsFromRiskData,
  getRiskMetricsFromDivisions,
  getChangeReadinessFromDivisions,
  getStakeholderGroupsFromDivisions,
  getTrainingProgramsFromOKRs,
  getMilestonesFromProjects,
  getDeadlinesFromProjects,
  getAdoptionMetricsFromDivisions,
  getEnterpriseOkrs,
  getInitiativesFromDivisions,
  getObjectivesFromDivisions,
  getCompanyMetrics,
} from "@/lib/agentDataTransformers";

function useAgentDashboardDataQuery() {
  return useQuery<AgentDashboardData>({
    queryKey: ["/api/agent-dashboard-data"],
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useFinOpsData() {
  const { data, isLoading, error } = useAgentDashboardDataQuery();
  const { dataMode } = useSimulation();

  return useMemo(() => {
    if (!data) return { isLoading, error, costCategories: [], savingsOpportunities: [], companyMetrics: null, planningScenario: null, budgetSummary: aggregateAgentBudgets([]) };
    return {
      isLoading: false,
      error: null,
      costCategories: getCostCategoriesFromDivisions(dataMode, data),
      budgetSummary: aggregateAgentBudgets(data.projects),
      savingsOpportunities: getSavingsOpportunitiesFromProjects(dataMode, data),
      companyMetrics: getCompanyMetrics(data),
      planningScenario: data.planningScenario ?? null,
    };
  }, [data, dataMode, isLoading, error]);
}

export function useGovernanceData() {
  const { data, isLoading, error } = useAgentDashboardDataQuery();
  const { dataMode } = useSimulation();

  return useMemo(() => {
    if (!data) return { isLoading, error, governanceItems: [], riskMetrics: null, companyMetrics: null };
    return {
      isLoading: false,
      error: null,
      governanceItems: getGovernanceItemsFromRiskData(dataMode, data),
      riskMetrics: getRiskMetricsFromDivisions(dataMode, data),
      companyMetrics: getCompanyMetrics(data),
    };
  }, [data, dataMode, isLoading, error]);
}

export function useOCMData() {
  const { data, isLoading, error } = useAgentDashboardDataQuery();
  const { dataMode } = useSimulation();

  return useMemo(() => {
    if (!data) return { isLoading, error, readiness: [], stakeholders: [], trainingPrograms: [], companyMetrics: null, ocmJourney: null };
    return {
      isLoading: false,
      error: null,
      readiness: getChangeReadinessFromDivisions(dataMode, data),
      stakeholders: getStakeholderGroupsFromDivisions(dataMode, data),
      trainingPrograms: getTrainingProgramsFromOKRs(dataMode, data),
      companyMetrics: getCompanyMetrics(data),
      ocmJourney: data.ocmJourney ?? null,
    };
  }, [data, dataMode, isLoading, error]);
}

export function usePlanningData() {
  const { data, isLoading, error } = useAgentDashboardDataQuery();
  const { dataMode } = useSimulation();

  return useMemo(() => {
    if (!data) return { isLoading, error, milestones: [], deadlines: [], companyMetrics: null, planningScenario: null };
    return {
      isLoading: false,
      error: null,
      milestones: getMilestonesFromProjects(dataMode, data),
      deadlines: getDeadlinesFromProjects(dataMode, data),
      companyMetrics: getCompanyMetrics(data),
      planningScenario: data.planningScenario ?? null,
    };
  }, [data, dataMode, isLoading, error]);
}

export function useTMOData() {
  const { data, isLoading, error } = useAgentDashboardDataQuery();
  const { dataMode } = useSimulation();

  return useMemo(() => {
    if (!data) return { isLoading, error, adoptionMetrics: [], initiatives: [], companyMetrics: null, projects: [], milestones: [], risks: [] };
    return {
      isLoading: false,
      error: null,
      adoptionMetrics: getAdoptionMetricsFromDivisions(dataMode, data),
      initiatives: getInitiativesFromDivisions(dataMode, data),
      companyMetrics: getCompanyMetrics(data),
      // Raw, untransformed rows for the TMO governance scorecard/panels
      // (real milestone dates + statuses, RAID risks, project budgets).
      projects: data.projects,
      milestones: data.milestones,
      risks: data.risks,
    };
  }, [data, dataMode, isLoading, error]);
}

export function useOKRData() {
  const { data, isLoading, error } = useAgentDashboardDataQuery();
  const { dataMode } = useSimulation();

  return useMemo(() => {
    if (!data) return { isLoading, error, objectives: [], enterpriseOkrs: [], companyMetrics: null };
    return {
      isLoading: false,
      error: null,
      objectives: getObjectivesFromDivisions(dataMode, data),
      enterpriseOkrs: getEnterpriseOkrs(dataMode, data),
      companyMetrics: getCompanyMetrics(data),
    };
  }, [data, dataMode, isLoading, error]);
}
