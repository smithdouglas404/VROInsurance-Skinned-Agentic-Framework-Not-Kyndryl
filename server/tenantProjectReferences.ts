export interface TenantProjectDependency {
  projectId: string;
  targetProjectId: string;
}

/**
 * Resolve both endpoints of a researched dependency to IDs owned by the
 * current tenant. Research IDs are external identifiers, not database IDs.
 */
export function mapTenantProjectDependency(
  projectIdMap: Readonly<Record<string, string>>,
  sourceResearchId: string,
  targetResearchId: string,
): TenantProjectDependency | null {
  const projectId = projectIdMap[sourceResearchId];
  const targetProjectId = projectIdMap[targetResearchId];

  if (!projectId || !targetProjectId) return null;
  return { projectId, targetProjectId };
}