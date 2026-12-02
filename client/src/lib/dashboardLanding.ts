import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";

/** Keep Allianz on the approved workbench while preserving other tenants' dashboards. */
export function dashboardEntryPath(configId: string): string {
  return configId === ALLIANZ_VRO_CONFIG_ID ? "/value-office" : "/dashboard";
}

/** Route Allianz directly into the approved workbench; keep other tenants' home page unchanged. */
export function rootEntryPath(configId: string): string {
  return configId === ALLIANZ_VRO_CONFIG_ID ? "/value-office" : "/home";
}

/** Keep the Allianz-only workbench route closed to every other tenant. */
export function nonAllianzValueOfficeRedirect(
  configId: string,
  search: string,
  hash: string,
): string | null {
  if (configId === ALLIANZ_VRO_CONFIG_ID) return null;
  return `/dashboard${search}${hash}`;
}

/**
 * True when the approved V2 Unified Workbench owns the whole viewport. Allianz keeps its old
 * /dashboard URL as an entry alias; other tenants' /dashboard routes remain legacy.
 */
export function isUnifiedWorkbenchV2Screen(pathname: string, configId?: string): boolean {
  return (pathname === "/value-office" && configId === ALLIANZ_VRO_CONFIG_ID) ||
    (pathname === "/dashboard" && configId === ALLIANZ_VRO_CONFIG_ID);
}
