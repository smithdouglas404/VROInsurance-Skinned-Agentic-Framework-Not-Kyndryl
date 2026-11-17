export const tenantRecordModules = ["segments", "projects", "aiops", "ocm", "okrs", "risk", "governance", "business-cases", "kpis"] as const;
export type TenantRecordModule = typeof tenantRecordModules[number];
export interface SavedRecordGroup {
  key: string;
  label: string;
  records: Record<string, unknown>[];
}
export interface TenantModuleRecords {
  configId: string;
  companyName: string;
  module: TenantRecordModule;
  groups: SavedRecordGroup[];
}
export function isTenantRecordModule(value: string): value is TenantRecordModule {
  return (tenantRecordModules as readonly string[]).includes(value);
}
