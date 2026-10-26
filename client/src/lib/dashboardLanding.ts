import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";

/** Use the Unified Workbench as Allianz's dashboard landing without redirecting other tabs or tenants. */
export function isUnifiedWorkbenchDashboardLanding(configId: string, search: string): boolean {
  const requestedTab = new URLSearchParams(search).get("tab");
  return configId === ALLIANZ_VRO_CONFIG_ID && (!requestedTab || requestedTab === "overview");
}

/**
 * True when the approved V2 Unified Workbench owns the whole viewport. The V2 design carries its own
 * header, agent panel, inbox and assistant, so app-wide floating overlays must not be layered on top.
 */
export function isUnifiedWorkbenchV2Screen(configId: string, pathname: string, search: string): boolean {
  if (pathname === "/value-office") return true;
  return pathname === "/dashboard" && isUnifiedWorkbenchDashboardLanding(configId, search);
}
