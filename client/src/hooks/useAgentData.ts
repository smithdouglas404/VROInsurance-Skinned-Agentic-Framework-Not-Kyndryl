// ============================================================================
// AGENT DATA HOOKS - React hooks for live agent data
// ============================================================================

import { useMemo, useEffect } from 'react';
import { useSimulation } from '@/contexts/SimulationContext';
import { 
  getAgentDataSlice, 
  getEntityDrilldown, 
  getAllCrossAgentMessages,
  getAllAgentsSummary,
  setDataHubStore,
  AgentType, 
  AgentDataSlice,
  EntityDrilldown,
  CrossAgentMessage,
  AgentMetrics
} from '@/lib/dataHub';
import { usePortfolioData } from './usePortfolioData';

// Hook to get live data for a specific agent
// viewMode affects the data: 'realtime' shows live events, 'snapshot' shows historical trend aggregates
export function useAgentData(agentId: AgentType, planningScenario?: AgentDataSlice["metrics"]["planningScenario"] | null): AgentDataSlice {
  const { events, viewMode } = useSimulation();
  const { data: portfolioData } = usePortfolioData();

  useEffect(() => {
    if (portfolioData) {
      setDataHubStore({
        pmoProjects: portfolioData.pmoProjects as any,
        vroPrograms: portfolioData.vroPrograms as any,
        riskIssues: portfolioData.riskIssues as any,
        buPortfolios: portfolioData.buPortfolios as any,
      });
    }
  }, [portfolioData]);
  
  return useMemo(() => {
    return getAgentDataSlice(agentId, events, viewMode, planningScenario);
  }, [agentId, events, viewMode, planningScenario]);
}

// Hook to get entity drilldown data
export function useEntityDrilldown(entityType: string, entityId: string): EntityDrilldown | null {
  const { events } = useSimulation();
  
  return useMemo(() => {
    return getEntityDrilldown(entityType, entityId, events);
  }, [entityType, entityId, events]);
}

// Hook to get all cross-agent messages
export function useCrossAgentFeed(): CrossAgentMessage[] {
  const { events } = useSimulation();
  
  return useMemo(() => {
    return getAllCrossAgentMessages(events);
  }, [events]);
}

// Hook to get summary metrics for all agents
export function useAllAgentsSummary(): Record<AgentType, AgentMetrics> {
  const { events } = useSimulation();
  
  return useMemo(() => {
    return getAllAgentsSummary(events);
  }, [events]);
}

// Hook to get filtered projects by status
export function useProjectsByStatus(status?: 'green' | 'amber' | 'red') {
  const { events } = useSimulation();
  const integData = useMemo(() => getAgentDataSlice('integrated-management', events), [events]);
  
  return useMemo(() => {
    if (!status) return integData.projects;
    return integData.projects.filter(p => p.status === status);
  }, [integData.projects, status]);
}

// Hook to get programs by value status
export function useProgramsByValueStatus(status?: 'accelerating' | 'on-track' | 'at-risk' | 'blocked') {
  const { events } = useSimulation();
  const integData = useMemo(() => getAgentDataSlice('integrated-management', events), [events]);
  
  return useMemo(() => {
    if (!status) return integData.programs;
    return integData.programs.filter(p => p.valueStatus === status);
  }, [integData.programs, status]);
}

// Hook to get real-time metrics with live updates
export function useLiveMetrics() {
  const { events, dataMode } = useSimulation();
  
  return useMemo(() => {
    const allSummary = getAllAgentsSummary(events);
    
    // Aggregate metrics from integrated management agent
    const integ = allSummary['integrated-management'];
    const agentCount = Object.keys(allSummary).length;
    const totalProjects = Object.values(allSummary).reduce((sum, a) => sum + (a?.totalProjects || 0), 0) / agentCount;
    const totalValue = integ?.totalValue || 0;
    const realizedValue = integ?.realizedValue || 0;
    const activeAlerts = events.filter(e => !e.read).length;
    const avgConfidence = Object.values(allSummary).reduce((sum, a) => sum + (a?.avgConfidence || 0), 0) / agentCount;
    
    // Apply confidence multipliers
    const confidenceMultiplier = dataMode === 'VRO' ? 1.15 : 0.85;
    
    return {
      totalProjects: Math.round(totalProjects),
      totalValue,
      realizedValue,
      activeAlerts,
      avgConfidence: Math.round(avgConfidence * confidenceMultiplier),
      pendingActions: Object.values(allSummary).reduce((sum, a) => sum + (a?.pendingActions || 0), 0),
      dataMode
    };
  }, [events, dataMode]);
}
