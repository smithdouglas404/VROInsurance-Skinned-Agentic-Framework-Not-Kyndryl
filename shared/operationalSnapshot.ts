import type { Service, ServiceDependency, Incident, DeployGate } from "./schema";

export interface OperationalProject {
  id: string;
  name: string;
  divisionId: string | null;
  status: string | null;
}

export interface OperationalProjectSummary {
  projectId: string;
  projectName: string;
  directServiceIds: string[];
  /** Active incidents on services directly owned by the project. */
  directOpenIncidentIds: string[];
  /** Active incidents on direct services and every transitive upstream dependency. */
  openIncidentIds: string[];
  sev1IncidentIds: string[];
  dependencyIncidentIds: string[];
  degradedServiceIds: string[];
  downServiceIds: string[];
}

export interface OperationalSnapshot {
  scope: { projectId: string | null; serviceId: string | null; label: string };
  projects: OperationalProject[];
  services: Service[];
  dependencies: ServiceDependency[];
  directServiceIds: string[];
  contextServiceIds: string[];
  incidents: Incident[];
  deployGates: DeployGate[];
  projectSummaries: OperationalProjectSummary[];
  counts: {
    services: number;
    healthy: number;
    degraded: number;
    down: number;
    openIncidents: number;
    sev1: number;
    sev2: number;
    sev3: number;
    resolvedIncidents: number;
    unmappedServices: number;
  };
  mappingIssues: Array<{ serviceId: string; reason: string }>;
  topologyWarnings: string[];
  sourceNotice: string;
}