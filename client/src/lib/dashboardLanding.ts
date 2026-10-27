import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";

/** Keep the Allianz entry point on the approved workbench without replacing other tenants' dashboards. */
export function dashboardEntryPath(configId: string): string {
  return configId === ALLIANZ_VRO_CONFIG_ID ? "/value-office" : "/dashboard";
}

/**
 * True when the approved V2 Unified Workbench owns the whole viewport. The V2 design carries its own
 * header, agent panel, inbox and assistant, so app-wide floating overlays must not be layered on top.
 */
export function isUnifiedWorkbenchV2Screen(pathname: string): boolean {
  return pathname === "/value-office";
}
