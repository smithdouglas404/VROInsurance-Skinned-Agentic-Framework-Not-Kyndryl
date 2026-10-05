import type {
  DeployGate,
  Incident,
  Project,
  Service,
  ServiceDependency,
} from "@shared/schema";
import type {
  OperationalProject,
  OperationalProjectSummary,
  OperationalSnapshot,
} from "@shared/operationalSnapshot";

export interface OperationalSnapshotInput {
  configId: string;
  projectId?: string | null;
  serviceId?: string | null;
  services: Service[];
  dependencies: ServiceDependency[];
  incidents: Incident[];
  projects: Project[];
  deployGates: DeployGate[];
}

export class OperationalSnapshotNotFoundError extends Error {
  readonly code = "NOT_FOUND";

  constructor(projectId: string) {
    super(`Project not found in this configuration: ${projectId}`);
    this.name = "OperationalSnapshotNotFoundError";
  }
}

export class OperationalSnapshotServiceNotFoundError extends Error {
  readonly code = "NOT_FOUND";

  constructor(serviceId: string) {
    super(`Service not found in the selected operational scope: ${serviceId}`);
    this.name = "OperationalSnapshotServiceNotFoundError";
  }
}

export function isActiveIncident(incident: Incident): boolean {
  return incident.resolvedAt == null
    && (incident.status ?? "").trim().toLowerCase() !== "resolved";
}

function statusIs(value: string | null, expected: string): boolean {
  return (value ?? "").trim().toLowerCase() === expected;
}

function findCyclicServiceIds(
  serviceIds: Set<string>,
  dependencies: ServiceDependency[],
): string[] {
  const outgoing = new Map<string, string[]>();
  for (const id of serviceIds) outgoing.set(id, []);
  for (const dependency of dependencies) {
    outgoing.get(dependency.upstreamId)?.push(dependency.downstreamId);
  }
  for (const targets of outgoing.values()) targets.sort();

  let index = 0;
  const indexes = new Map<string, number>();
  const lowLinks = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const cyclic = new Set<string>();

  const visit = (id: string) => {
    indexes.set(id, index);
    lowLinks.set(id, index++);
    stack.push(id);
    onStack.add(id);

    for (const next of outgoing.get(id) ?? []) {
      if (!indexes.has(next)) {
        visit(next);
        lowLinks.set(id, Math.min(lowLinks.get(id)!, lowLinks.get(next)!));
      } else if (onStack.has(next)) {
        lowLinks.set(id, Math.min(lowLinks.get(id)!, indexes.get(next)!));
      }
    }

    if (lowLinks.get(id) !== indexes.get(id)) return;
    const component: string[] = [];
    let member: string;
    do {
      member = stack.pop()!;
      onStack.delete(member);
      component.push(member);
    } while (member !== id);
    if (
      component.length > 1
      || (outgoing.get(id) ?? []).includes(id)
    ) {
      component.forEach((memberId) => cyclic.add(memberId));
    }
  };

  [...serviceIds].sort().forEach((id) => {
    if (!indexes.has(id)) visit(id);
  });
  return [...cyclic].sort();
}

function upstreamClosure(
  roots: Set<string>,
  dependencies: ServiceDependency[],
): Set<string> {
  const incoming = new Map<string, string[]>();
  for (const dependency of dependencies) {
    const list = incoming.get(dependency.downstreamId) ?? [];
    list.push(dependency.upstreamId);
    incoming.set(dependency.downstreamId, list);
  }
  for (const sources of incoming.values()) sources.sort();

  const visited = new Set(roots);
  const result = new Set<string>();
  const queue = [...roots].sort();
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const upstream of incoming.get(current) ?? []) {
      if (visited.has(upstream)) continue;
      visited.add(upstream);
      result.add(upstream);
      queue.push(upstream);
    }
  }
  return result;
}

export function buildOperationalSnapshot(input: OperationalSnapshotInput): OperationalSnapshot {
  const requestedProjectId = input.projectId ?? null;
  const requestedServiceId = input.serviceId ?? null;
  const tenantProjects = input.projects.filter((project) => project.configId === input.configId);
  const projectById = new Map(tenantProjects.map((project) => [project.id, project]));

  if (
    requestedProjectId !== null
    && requestedProjectId !== "unmapped"
    && !projectById.has(requestedProjectId)
  ) {
    throw new OperationalSnapshotNotFoundError(requestedProjectId);
  }

  const mappingIssues: Array<{ serviceId: string; reason: string }> = [];
  const tenantServices = input.services
    .filter((service) => service.configId === input.configId)
    .map((service) => {
      if (service.projectId == null || projectById.has(service.projectId)) {
        return { ...service };
      }
      mappingIssues.push({
        serviceId: service.id,
        reason: `Project ${service.projectId} is not a valid project in configuration ${input.configId}`,
      });
      return { ...service, projectId: null };
    });
  const serviceById = new Map(tenantServices.map((service) => [service.id, service]));
  const serviceIds = new Set(serviceById.keys());

  const validDependencies = input.dependencies
    .filter((dependency) =>
      dependency.configId === input.configId
      && serviceIds.has(dependency.upstreamId)
      && serviceIds.has(dependency.downstreamId))
    .map((dependency) => ({ ...dependency }));

  const projectDirectServiceIds = new Map<string, Set<string>>();
  const projectRelatedServiceIds = new Map<string, Set<string>>();
  for (const project of tenantProjects) {
    const directIds = new Set(
      tenantServices
        .filter((service) => service.projectId === project.id)
        .map((service) => service.id),
    );
    projectDirectServiceIds.set(project.id, directIds);
    projectRelatedServiceIds.set(
      project.id,
      new Set([...directIds, ...upstreamClosure(directIds, validDependencies)]),
    );
  }

  const tenantIncidents = input.incidents
    .filter((incident) => incident.configId === input.configId)
    .map((incident) => ({ ...incident }));

  const consistentGates = input.deployGates
    .filter((gate) => {
      if (gate.configId !== input.configId || !projectById.has(gate.projectId)) return false;
      if (gate.serviceId == null) return true;
      return serviceById.has(gate.serviceId)
        && (projectRelatedServiceIds.get(gate.projectId)?.has(gate.serviceId) ?? false);
    })
    .map((gate) => ({ ...gate }));

  const projectDirectServices = requestedProjectId === null
    ? tenantServices
    : requestedProjectId === "unmapped"
      ? tenantServices.filter((service) => service.projectId == null)
      : tenantServices.filter((service) => service.projectId === requestedProjectId);
  const projectDirectIds = new Set(projectDirectServices.map((service) => service.id));

  const projectContextIds = requestedProjectId === null
    ? new Set<string>()
    : upstreamClosure(projectDirectIds, validDependencies);
  const graphIds = requestedProjectId === null
    ? new Set(serviceIds)
    : new Set([...projectDirectIds, ...projectContextIds]);

  if (requestedServiceId !== null && !graphIds.has(requestedServiceId)) {
    throw new OperationalSnapshotServiceNotFoundError(requestedServiceId);
  }

  const selectedService = requestedServiceId === null
    ? null
    : serviceById.get(requestedServiceId)!;
  const directIds = requestedServiceId === null
    ? projectDirectIds
    : new Set([requestedServiceId]);
  const contextIds = requestedServiceId === null
    ? projectContextIds
    : upstreamClosure(directIds, validDependencies);
  const countedIds = new Set([...directIds, ...contextIds]);

  // Selecting a node narrows operational records and counts, but intentionally
  // leaves the project (or tenant) graph intact so the surrounding topology
  // does not disappear from the UI.
  const scopedServices = tenantServices.filter((service) => graphIds.has(service.id));
  const scopedDependencies = validDependencies.filter((dependency) =>
    graphIds.has(dependency.upstreamId) && graphIds.has(dependency.downstreamId));

  const orphanIncidents = tenantIncidents.filter((incident) =>
    incident.serviceId == null || !serviceIds.has(incident.serviceId));
  const scopedIncidents = requestedProjectId === null
    && requestedServiceId === null
    ? tenantIncidents
    : tenantIncidents.filter((incident) =>
      incident.serviceId != null && countedIds.has(incident.serviceId));
  const scopedGates = requestedProjectId === null
    ? consistentGates
    : requestedProjectId === "unmapped"
      ? []
      : consistentGates.filter((gate) => gate.projectId === requestedProjectId);

  const summaries: OperationalProjectSummary[] = tenantProjects.map((project) => {
    const projectServiceIds = projectDirectServiceIds.get(project.id)!;
    const relatedServiceIds = projectRelatedServiceIds.get(project.id)!;
    const directIncidents = tenantIncidents.filter((incident) =>
      incident.serviceId != null && projectServiceIds.has(incident.serviceId) && isActiveIncident(incident));
    const relatedIncidents = tenantIncidents.filter((incident) =>
      incident.serviceId != null
      && relatedServiceIds.has(incident.serviceId)
      && isActiveIncident(incident));
    const dependencyIncidentIds = relatedIncidents
      .filter((incident) =>
        incident.serviceId != null
        && !projectServiceIds.has(incident.serviceId))
      .map((incident) => incident.id);
    return {
      projectId: project.id,
      projectName: project.name,
      directServiceIds: [...projectServiceIds],
      directOpenIncidentIds: directIncidents.map((incident) => incident.id),
      openIncidentIds: relatedIncidents.map((incident) => incident.id),
      sev1IncidentIds: relatedIncidents
        .filter((incident) => statusIs(incident.severity, "sev1"))
        .map((incident) => incident.id),
      dependencyIncidentIds,
      degradedServiceIds: tenantServices
        .filter((service) => projectServiceIds.has(service.id) && statusIs(service.status, "degraded"))
        .map((service) => service.id),
      downServiceIds: tenantServices
        .filter((service) => projectServiceIds.has(service.id) && statusIs(service.status, "down"))
        .map((service) => service.id),
    };
  });

  const activeIncidents = scopedIncidents.filter(isActiveIncident);
  const countedServices = tenantServices.filter((service) => countedIds.has(service.id));
  const cyclicIds = findCyclicServiceIds(graphIds, scopedDependencies);
  const topologyWarnings: string[] = [];
  if (cyclicIds.length > 0) {
    topologyWarnings.push(`Dependency cycle detected among services: ${cyclicIds.join(", ")}`);
  }
  if (requestedProjectId === null && requestedServiceId === null && orphanIncidents.length > 0) {
    topologyWarnings.push(
      `${orphanIncidents.length} incident(s) have no valid service mapping and are shown only in all-services scope`,
    );
  }

  const projects: OperationalProject[] = tenantProjects.map((project) => ({
    id: project.id,
    name: project.name,
    divisionId: project.divisionId,
    status: project.status,
  }));
  const selectedProject = requestedProjectId && requestedProjectId !== "unmapped"
    ? projectById.get(requestedProjectId)
    : null;
  const projectLabel = requestedProjectId === null
    ? "All services"
    : requestedProjectId === "unmapped"
      ? "Unmapped services"
      : selectedProject!.name;

  return {
    scope: {
      projectId: requestedProjectId,
      serviceId: requestedServiceId,
      label: selectedService == null
        ? projectLabel
        : `${projectLabel} · ${selectedService.name}`,
    },
    projects,
    services: scopedServices,
    dependencies: scopedDependencies,
    directServiceIds: tenantServices
      .filter((service) => directIds.has(service.id))
      .map((service) => service.id),
    contextServiceIds: tenantServices
      .filter((service) => contextIds.has(service.id))
      .map((service) => service.id),
    incidents: scopedIncidents,
    deployGates: scopedGates,
    projectSummaries: summaries,
    counts: {
      services: countedServices.length,
      healthy: countedServices.filter((service) => statusIs(service.status, "healthy")).length,
      degraded: countedServices.filter((service) => statusIs(service.status, "degraded")).length,
      down: countedServices.filter((service) => statusIs(service.status, "down")).length,
      openIncidents: activeIncidents.length,
      sev1: activeIncidents.filter((incident) => statusIs(incident.severity, "sev1")).length,
      sev2: activeIncidents.filter((incident) => statusIs(incident.severity, "sev2")).length,
      sev3: activeIncidents.filter((incident) => statusIs(incident.severity, "sev3")).length,
      resolvedIncidents: scopedIncidents.length - activeIncidents.length,
      unmappedServices: countedServices.filter((service) => service.projectId == null).length,
    },
    mappingIssues,
    topologyWarnings,
    sourceNotice: input.services.some(service => service.configId === input.configId &&
      (service.slo as { source?: string } | null)?.source === "simulated")
      ? "Synthetic demo: service associations, health, telemetry, incidents, resolution history, deploy gates and dependencies are modeled operating scenarios, not observed production data. These signals do not represent project delivery progress or measured customer/revenue impact."
      : "Service health, incidents, and deploy gates are recorded operational state. Telemetry and dependency priorities are modeled. Affected users and revenue impact are not measured by the blast-radius calculation.",
  };
}