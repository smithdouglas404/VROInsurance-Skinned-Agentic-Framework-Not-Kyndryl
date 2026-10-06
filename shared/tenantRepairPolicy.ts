/** Tenant-neutral preservation rules shared by creation, repair and scripts. */
export function fillMissingFields<T extends Record<string, unknown>>(current: Record<string, unknown>, proposed: T): Partial<T> {
  return Object.fromEntries(Object.entries(proposed).filter(([key, value]) =>
    value !== undefined && (current[key] == null || String(current[key]).trim() === "")
  )) as Partial<T>;
}

export function criterionScore(criteria: unknown): string | null {
  if (!Array.isArray(criteria) || !criteria.length || criteria.some(c => !c || typeof c !== "object" || !["met", "partial", "not-met"].includes(c.status))) return null;
  return `${criteria.filter(c => c.status === "met").length}/${criteria.length}`;
}

export function resolveTenantProject<T extends { id: string; name: string; configId: string | null }>(
  configId: string, projectId: string | null, projectName: string | null, rows: readonly T[],
): T | undefined {
  const owned = rows.filter(row => row.configId === configId);
  const direct = owned.find(row => row.id === projectId);
  if (direct) return direct;
  if (!projectName?.trim()) return undefined;
  const matches = owned.filter(row => row.name.trim().toLowerCase() === projectName.trim().toLowerCase());
  return matches.length === 1 ? matches[0] : undefined;
}

export function selectStablePrimaryTeam<T extends { id: string; artId: string | null }>(
  artId: string, candidates: readonly T[], currentTeamId?: string | null,
): T | undefined {
  const onArt = candidates.filter(team => team.artId === artId);
  const current = onArt.find(team => team.id === currentTeamId);
  if (current) return current;
  const canonicalId = `${artId.replace("-art-", "-team-")}-0-1`;
  return onArt.find(team => team.id === canonicalId) ??
    [...onArt].sort((a, b) => a.id.localeCompare(b.id))[0];
}
