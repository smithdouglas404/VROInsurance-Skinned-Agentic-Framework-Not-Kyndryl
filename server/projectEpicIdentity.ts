export interface ProjectEpicIdentity {
  id: string;
  configId: string | null;
  epicId: string | null;
  epicName: string | null;
}

export interface EpicIdentity {
  id: string;
  configId: string | null;
  name: string;
}

export interface ProjectEpicNameUpdate {
  projectId: string;
  epicId: string;
  epicName: string;
}

/**
 * Returns only mismatches where both records belong to the requested tenant
 * and the project already points at that exact epic ID.
 */
export function findProjectEpicNameUpdates(
  configId: string,
  projects: ProjectEpicIdentity[],
  epics: EpicIdentity[],
): ProjectEpicNameUpdate[] {
  if (!configId.trim()) throw new Error("Project epic reconciliation requires a configId");

  const tenantEpics = new Map(
    epics.filter(epic => epic.configId === configId).map(epic => [epic.id, epic]),
  );

  return projects.flatMap(project => {
    if (project.configId !== configId || !project.epicId) return [];
    const epic = tenantEpics.get(project.epicId);
    if (!epic || !epic.name.trim() || project.epicName === epic.name) return [];
    return [{ projectId: project.id, epicId: epic.id, epicName: epic.name }];
  });
}