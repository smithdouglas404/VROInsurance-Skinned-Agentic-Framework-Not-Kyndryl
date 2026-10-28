import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";

/** Keep Allianz on the approved workbench while preserving other tenants' dashboards. */
export function dashboardEntryPath(configId: string): string {
  return configId === ALLIANZ_VRO_CONFIG_ID ? "/value-office" : "/dashboard";
}

/** Route Allianz directly into the approved workbench; keep other tenants' home page unchanged. */
export function rootEntryPath(configId: string): string {
  return configId === ALLIANZ_VRO_CONFIG_ID ? "/value-office" : "/home";
}

/**
 * True when the approved V2 Unified Workbench owns the whole viewport. Allianz keeps its old
 * /dashboard URL as an entry alias; other tenants' /dashboard routes remain legacy.
 */
export function isUnifiedWorkbenchV2Screen(pathname: string, configId?: string): boolean {
  return pathname === "/value-office" ||
    (pathname === "/dashboard" && configId === ALLIANZ_VRO_CONFIG_ID);
}
