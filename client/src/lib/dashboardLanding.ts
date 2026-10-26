import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";

/** Use the Unified Workbench as Allianz's dashboard landing without redirecting other tabs or tenants. */
export function isUnifiedWorkbenchDashboardLanding(configId: string, search: string): boolean {
  const requestedTab = new URLSearchParams(search).get("tab");
  return configId === ALLIANZ_VRO_CONFIG_ID && (!requestedTab || requestedTab === "overview");
}
