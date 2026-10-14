import { useQuery } from "@tanstack/react-query";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import type { PlanningAssumptions, PlanningScenario } from "@shared/planningAssumptions";

export interface PlanningAssumptionsResponse {
  assumptions: PlanningAssumptions;
  currency: string;
  scenario: PlanningScenario;
  canEdit: boolean;
  hasSavedAssumptions: boolean;
}

export function usePlanningAssumptions() {
  const { id } = useCompanyConfig();
  return useQuery<PlanningAssumptionsResponse>({
    queryKey: ["/api/planning-assumptions", id],
    enabled: !!id,
    queryFn: async () => {
      const response = await tenantFetch("/api/planning-assumptions", {
        headers: { "x-config-id": id },
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || `Failed to load assumptions (${response.status})`);
      }
      return response.json();
    },
  });
}
