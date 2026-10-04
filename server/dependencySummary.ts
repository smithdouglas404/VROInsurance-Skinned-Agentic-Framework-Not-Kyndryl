export interface DependencySummary {
  /** Project-to-project links only; excludes external factors and unresolved targets. */
  dependencyCount: number;
  projectDependencyCount: number;
  externalFactorCount: number;
  unresolvedDependencyCount: number;
  dependencyRecordCount: number;
}

export type DependencyScope = "project" | "external" | "unresolved";

export function classifyDependencyTarget(
  targetProjectId: string | null | undefined,
  projectIds: ReadonlySet<string>,
): DependencyScope {
  const target = targetProjectId?.trim();
  if (!target) return "external";
  return projectIds.has(target) ? "project" : "unresolved";
}

export function summarizeProjectDependencies(
  dependencies: Array<{ targetProjectId?: string | null }>,
  projectIds: ReadonlySet<string>,
): DependencySummary {
  let projectDependencyCount = 0;
  let externalFactorCount = 0;
  let unresolvedDependencyCount = 0;

  for (const dependency of dependencies) {
    const scope = classifyDependencyTarget(dependency.targetProjectId, projectIds);
    if (scope === "external") externalFactorCount++;
    else if (scope === "project") projectDependencyCount++;
    else unresolvedDependencyCount++;
  }

  return {
    dependencyCount: projectDependencyCount,
    projectDependencyCount,
    externalFactorCount,
    unresolvedDependencyCount,
    dependencyRecordCount: dependencies.length,
  };
}