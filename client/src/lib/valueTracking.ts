export interface ProjectReference {
  id: string;
  name: string;
}

export interface BusinessCaseProjectReferences {
  linkedProjects?: Array<string | null | undefined> | null;
}

/**
 * A project is value-tracked in the dashboard only when a saved Business Case
 * points to its exact ID or to its unique, exact name. No fuzzy matching or
 * source-record changes are used to infer this relationship.
 */
export function exactValueTrackedProjectIds(
  projects: readonly ProjectReference[],
  businessCases: readonly BusinessCaseProjectReferences[],
) {
  const ids = new Set(projects.map(project => project.id));
  const idsByName = new Map<string, string[]>();
  for (const project of projects) {
    const normalizedName = project.name.trim().toLocaleLowerCase();
    idsByName.set(normalizedName, [...(idsByName.get(normalizedName) ?? []), project.id]);
  }

  const linkedIds = new Set<string>();
  for (const businessCase of businessCases) {
    for (const reference of businessCase.linkedProjects ?? []) {
      if (!reference) continue;
      if (ids.has(reference)) {
        linkedIds.add(reference);
        continue;
      }
      const exactMatches = idsByName.get(reference.trim().toLocaleLowerCase()) ?? [];
      if (exactMatches.length === 1) linkedIds.add(exactMatches[0]);
    }
  }
  return linkedIds;
}
