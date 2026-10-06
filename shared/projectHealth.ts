import { getProjectStatus } from "./projectStatus";

type ServiceSignal = { id: string; projectId: string | null; status: string | null };
type IncidentSignal = { id: string; serviceId: string | null; severity: string; status: string | null };
type GateSignal = { id: string; projectId: string; decision: string; riskScore: number; createdAt: Date | string | null };
export type ProjectHealthTrace = {
  deliveryStatus: string | null;
  operationalTone: "green" | "amber" | "red";
  reasons: { type: "service" | "incident" | "gate"; id: string; detail: string }[];
};

/** One read model: linked operational evidence can worsen, never hide, delivery health.
 * No lifecycle or authored project data is changed. Resolved incidents and
 * superseded gate evaluations cannot keep a project permanently red.
 */
export function projectHealth(
  project: { id: string; status: string | null },
  services: ServiceSignal[], incidents: IncidentSignal[], gates: GateSignal[],
) {
  const linked = services.filter(service => service.projectId === project.id);
  const ids = new Set(linked.map(service => service.id));
  const reasons: ProjectHealthTrace["reasons"] = [];
  let operationalRank = 0;
  const signal = (red: boolean) => {
    operationalRank = Math.max(operationalRank, red ? 2 : 1);
  };
  for (const service of linked) {
    if (service.status === "down" || service.status === "degraded") {
      signal(service.status === "down");
      reasons.push({ type: "service", id: service.id, detail: `Linked service is ${service.status}` });
    }
  }
  for (const incident of incidents) {
    if (!incident.serviceId || !ids.has(incident.serviceId) || /^(resolved|closed)$/i.test(incident.status ?? "")) continue;
    signal(incident.severity === "sev1");
    reasons.push({ type: "incident", id: incident.id, detail: `${incident.severity} incident: ${incident.status}` });
  }
  const latest = gates.filter(gate => gate.projectId === project.id)
    .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime() || b.id.localeCompare(a.id))[0];
  if (latest && (latest.decision !== "proceed" || latest.riskScore >= 65)) {
    signal(latest.decision === "block" || latest.riskScore >= 65);
    reasons.push({ type: "gate", id: latest.id, detail: `Latest deployment gate: ${latest.decision}, risk ${latest.riskScore}/100` });
  }
  const recorded = getProjectStatus(project.status);
  const operationalTone: ProjectHealthTrace["operationalTone"] = operationalRank === 2 ? "red" : operationalRank === 1 ? "amber" : "green";
  const status = operationalTone === "red" ? "critical"
    : operationalTone === "amber" && recorded.tone !== "red" && recorded.tone !== "amber" ? "at-risk"
    : project.status;
  return { status, recordedDeliveryStatus: project.status,
    ...(recorded.key === "completed" ? { safeStage: "done" } : {}),
    healthTrace: { deliveryStatus: project.status, operationalTone, reasons } };
}
