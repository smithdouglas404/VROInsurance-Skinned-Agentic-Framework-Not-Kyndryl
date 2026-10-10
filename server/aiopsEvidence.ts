import { storage } from "./storage";
import type { IAiopsSource } from "./aiopsSource";
import type {
  Service, Incident, Project, DeployGate, ValueStream, AiopsResourceAllocation,
  AiopsAutomation, AiopsValueManagement, AiopsGovernance, AiopsTriggeredAgentAction,
  AiopsAgentId, AiopsUtilizationCell,
} from "../shared/schema";
import { getProjectStatus, summarizeProjectStatuses } from "../shared/projectStatus";
import { buildAiopsLineage } from "./aiopsLineage";

const base: Record<AiopsAgentId, string> = {
  pmo: "/dashboard/pmo", tmo: "/dashboard/tmo", finops: "/dashboard/finops",
  planning: "/dashboard/planning", risk: "/dashboard/risk", gov: "/dashboard/governance",
  okr: "/dashboard/okr", vro: "/vro-framework", ocm: "/dashboard/ocm",
};
function proposal(agentId: AiopsAgentId, actionId: string, label: string, section: string, signal: string): AiopsTriggeredAgentAction {
  const params = new URLSearchParams({ action: actionId, from: label, src: section, signal });
  return { agentId, actionId, label, href: `${base[agentId]}?${params}` };
}
const owned = <T extends { configId: string | null }>(rows: T[], id: string) => rows.filter(r => r.configId === id);
const cpuBase: Record<string, number> = { "tier-0": 68, "tier-1": 54, "tier-2": 38, "tier-3": 22 };
const price: Record<string, number> = { "tier-0": 4200, "tier-1": 2400, "tier-2": 1200, "tier-3": 600 };
export const CAPACITY_METHOD = "Planning scenario, not live or historical telemetry. Tier CPU assumptions: tier-0 68%, tier-1 54%, tier-2 38%, tier-3 22%. Environment factors: production 1, staging 0.55, development 0.25. Scenario status pressure: down +22 points, degraded +12, healthy +0. Memory = 80% of CPU; network = 45% of CPU. Illustrative monthly capacity baselines: tier-0 $4,200, tier-1 $2,400, tier-2 $1,200, tier-3 $600; not real billing rates. Scale-up fraction = max(CPU/65, memory/75)-1; scale-down capped at 25%. These are explicit scenario assumptions, not observed utilization.";
export function capacityCells(services: Service[]): AiopsUtilizationCell[] {
  return services.flatMap(service => (["prod", "staging", "dev"] as const).map(environment => {
    const factor = environment === "prod" ? 1 : environment === "staging" ? .55 : .25;
    const pressure = service.status === "down" ? 22 : service.status === "degraded" ? 12 : 0;
    const cpuPct = Math.min(99, Math.round((cpuBase[service.tier] ?? 38) * factor + pressure));
    const memoryPct = Math.round(cpuPct * .8);
    const networkPct = Math.round(cpuPct * .45);
    const status = cpuPct >= 80 || memoryPct >= 85 ? "under-provisioned"
      : (cpuPct < 25 && memoryPct < 30 && environment === "prod") || cpuPct < 15 ? "over-provisioned" : "optimal";
    return { serviceId: service.id, serviceName: service.name, tier: service.tier, environment, cpuPct, memoryPct, networkPct, status };
  }));
}
export async function evidenceResourceAllocation(configId: string, serviceView?: Service[]): Promise<AiopsResourceAllocation> {
  const services = owned(serviceView ?? await storage.getServices(configId), configId);
  const utilization = capacityCells(services);
  const production = utilization.filter(c => c.environment === "prod");
  const callouts = production.filter(c => c.status !== "optimal").map(c => {
    const up = c.status === "under-provisioned";
    const fraction = up ? Math.max(c.cpuPct / 65, c.memoryPct / 75) - 1
      : Math.min(.25, Math.max(0, 1 - Math.max(c.cpuPct / 65, c.memoryPct / 75)));
    const monthly = price[c.tier] ?? 1200;
    const signal = `${up ? "Under" : "Over"}-provisioned compute on ${c.serviceName}`;
    return {
      serviceId: c.serviceId, serviceName: c.serviceName,
      recommendation: up ? "scale-up" as const : "scale-down" as const,
      rationale: `Modeled production scenario: CPU ${c.cpuPct}%, memory ${c.memoryPct}%. ${monthly} USD/month assumed baseline × ${(fraction * 100).toFixed(2)}% capacity change. Validate monitoring, instance granularity, redundancy and prices before acting.`,
      estimatedMonthlySavingsUsd: Math.round(monthly * fraction) * (up ? -1 : 1),
      triggeredAgentActions: [
        proposal("finops", `finops-${up ? "capacity-add" : "reserve-shortfall"}-${c.serviceId}`, "Review modeled capacity cost", "resource-allocation", signal),
        proposal("planning", `planning-${up ? "capacity" : "rightsize"}-${c.serviceId}`, "Review capacity scenario", "resource-allocation", signal),
      ],
    };
  });
  const estimatedMonthlySavingsUsd = callouts.reduce((s, c) => s + Math.max(0, c.estimatedMonthlySavingsUsd), 0);
  const additionalMonthlyCostUsd = callouts.reduce((s, c) => s + Math.max(0, -c.estimatedMonthlySavingsUsd), 0);
  const result: AiopsResourceAllocation = {
    provenance: { kind: "simulated", scope: "production", currency: "USD", description: `${CAPACITY_METHOD}${services.length ? "" : " No registered services: explicitly empty scenario."}` },
    utilization, callouts,
    teamEfficiency: { toilPct: null, projectWorkPct: null, trend: [], summary: "No recorded work-time allocation or weekly toil measurements. Incident counts do not establish engineer effort." },
    totals: {
      underProvisioned: production.filter(c => c.status === "under-provisioned").length,
      overProvisioned: production.filter(c => c.status === "over-provisioned").length,
      optimal: production.filter(c => c.status === "optimal").length,
      estimatedMonthlySavingsUsd, additionalMonthlyCostUsd,
      netMonthlySavingsUsd: estimatedMonthlySavingsUsd - additionalMonthlyCostUsd,
    },
    empty: services.length === 0,
  };
  result.lineage = buildAiopsLineage("resource-allocation", configId, result, { services });
  return result;
}
export async function evidenceAutomation(configId: string, serviceView?: Service[]): Promise<AiopsAutomation> {
  const services = owned(serviceView ?? await storage.getServices(configId), configId);
  const health = services.map(service => {
    const slo = service.slo as Record<string, unknown> | null;
    const target = (key: string) => {
      const n = slo?.[key];
      return typeof n === "number" && Number.isFinite(n) ? n : null;
    };
    return {
      serviceId: service.id, serviceName: service.name, tier: service.tier,
      status: (["healthy", "degraded", "down"].includes(service.status ?? "") ? service.status : "degraded") as "healthy" | "degraded" | "down",
      latencyMs: null, errorRate: null, availability: null,
      latencyTargetMs: target("latencyMs"), errorRateTarget: target("errorRate"), availabilityTarget: target("availability"),
      anomaly: service.status === "down" || service.status === "degraded",
      href: `/operational-health?service=${encodeURIComponent(service.id)}`,
    };
  });
  const result: AiopsAutomation = {
    tasks: [], totals: { runsThisMonth: null, hoursSavedThisMonth: null, runningCount: 0, failedCount: 0 },
    health, empty: services.length === 0,
  };
  result.lineage = buildAiopsLineage("automation", configId, result, { services });
  return result;
}
export function incidentEfficiency(incidents: Incident[], now = Date.now()) {
  const cutoff = now - 90 * 86400000;
  const byDay = new Map<string, number[]>();
  for (const incident of incidents) {
    if (incident.status !== "resolved" || !incident.startedAt || !incident.resolvedAt) continue;
    const start = new Date(incident.startedAt).getTime(), end = new Date(incident.resolvedAt).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || end < cutoff || end > now) continue;
    const day = new Date(end).toISOString().slice(0, 10);
    const values = byDay.get(day) ?? [];
    values.push((end - start) / 60000); byDay.set(day, values);
  }
  const mttrTrend = [...byDay].sort(([a], [b]) => a.localeCompare(b))
    .map(([day, values]) => ({ day, mttrMinutes: values.reduce((s, n) => s + n, 0) / values.length }));
  return {
    mttrTrend,
    currentMttrMinutes: mttrTrend.at(-1)?.mttrMinutes ?? null,
    // Sparse day samples do not establish a comparable baseline or improvement.
    mttrDeltaPct: null,
    operationalOverheadSavedUsd: null, optimizedUtilizationSavedUsd: null,
  };
}
export function projectAdjustments(projects: Project[], services: Service[], incidents: Incident[]) {
  return projects.filter(p => ["amber", "red"].includes(getProjectStatus(p.status).tone)).map(p => {
    const serviceIds = new Set(services.filter(s => s.projectId === p.id).map(s => s.id));
    const linked = incidents.filter(i => i.serviceId && serviceIds.has(i.serviceId) && i.status !== "resolved");
    const kind = p.status === "delayed" ? "schedule-shift" as const
      : getProjectStatus(p.status).tone === "red" ? "scope-cut" as const : "resource-reallocation" as const;
    const title = `Review ${p.name}: ${getProjectStatus(p.status).label}`;
    const triggeringSignal = `Stored delivery status: ${p.status}; ${linked.length} unresolved linked incident records.`;
    return {
      id: `aiops-review-${p.id}`, kind, title, projectId: p.id, projectName: p.name,
      rationale: "Review remaining scope, staffed capacity and acceptance dependencies with the owner. No fixed scope reduction, staffing move or delay is justified by these records alone.",
      triggeringSignal,
      recommendedAt: p.createdAt ? new Date(p.createdAt).toISOString() : "",
      triggeredAgentActions: [proposal("planning", `planning-review-${p.id}`, "Review delivery evidence", "value-management", title)],
    };
  });
}
export function serviceRisk(services: Service[], incidents: Incident[]) {
  return services.map(service => {
    const linked = incidents.filter(i => i.serviceId === service.id && i.status !== "resolved");
    const weighted = linked.reduce((s, i) => s + (i.severity === "sev1" ? 3 : i.severity === "sev2" ? 2 : 1), 0);
    const tier = ({ "tier-0": 30, "tier-1": 20, "tier-2": 10, "tier-3": 4 } as Record<string, number>)[service.tier] ?? 4;
    const pressure = service.status === "down" ? 35 : service.status === "degraded" ? 18 : 0;
    const riskScore = Math.min(100, tier + pressure + Math.min(40, weighted * 6));
    return {
      serviceId: service.id, serviceName: service.name, tier: service.tier, riskScore,
      href: `/operational-health?service=${encodeURIComponent(service.id)}`,
      triggeredAgentActions: [proposal("risk", `risk-incident-watch-${service.id}`, "Review modeled service risk", "value-management", `Risk heuristic ${riskScore}/100: ${service.name}`)],
    };
  }).sort((a, b) => b.riskScore - a.riskScore);
}
export function streamEvidence(stream: ValueStream, projects: Project[], services: Service[], incidents: Incident[], gates: DeployGate[]) {
  const linkedProjects = projects.filter(p => p.valueStreamId === stream.id);
  const projectIds = new Set(linkedProjects.map(p => p.id));
  const serviceIds = new Set(services.filter(s => s.projectId && projectIds.has(s.projectId)).map(s => s.id));
  const linkedGates = gates.filter(g => projectIds.has(g.projectId));
  const unresolved = incidents.filter(i => i.serviceId && serviceIds.has(i.serviceId) && i.status !== "resolved");
  const statuses = summarizeProjectStatuses(linkedProjects);
  const held = linkedGates.filter(g => g.decision === "hold" || g.decision === "block").length;
  const unhealthy = services.filter(s => serviceIds.has(s.id) && s.status !== "healthy").length;
  const health = statuses.red || unresolved.some(i => i.severity === "sev1") || linkedGates.some(g => g.decision === "block")
    ? "red" as const : statuses.amber || unhealthy || held || statuses.assessed === 0 ? "amber" as const : "green" as const;
  const parsed = /^(\d+(?:\.\d+)?)\s*(?:d|days?)$/i.exec(stream.leadTime ?? "");
  return {
    valueStreamId: stream.id, name: stream.name,
    leadTimeDays: parsed ? Number(parsed[1]) : null,
    // A stored throughput number without a weekly unit is not items per week.
    throughputPerWeek: null, measurableBusinessValueUsd: null, health,
    href: `/dashboard?tab=overview&stream=${encodeURIComponent(stream.id)}`,
    triggeredAgentActions: linkedProjects.length
      ? [proposal("vro", `vro-stream-${stream.id}`, "Review linked stream records", "value-management", `${stream.name}: ${linkedProjects.length} projects, ${unresolved.length} unresolved incident records, ${held} held/blocked gates`)]
      : [],
  };
}
export async function evidenceValueManagement(configId: string): Promise<AiopsValueManagement> {
  const [s, i, p, v, g] = await Promise.all([
    storage.getServices(configId), storage.getIncidents(undefined, configId), storage.getProjects(configId),
    storage.getValueStreams(undefined, configId), storage.getDeployGates(configId),
  ]);
  const services = owned(s, configId), incidents = owned(i, configId), projects = owned(p, configId);
  const streams = owned(v, configId), gates = owned(g, configId);
  const result: AiopsValueManagement = {
    efficiency: incidentEfficiency(incidents), decisions: { adjustments: projectAdjustments(projects, services, incidents) },
    incidentResolution: { proactiveCount: null, reactiveCount: incidents.length, downtimeMinutesAvoided: null, topRiskServices: serviceRisk(services, incidents) },
    strategicAlignment: { valueStreams: streams.map(vs => streamEvidence(vs, projects, services, incidents, gates)) },
    empty: !services.length && !projects.length && !incidents.length && !gates.length,
  };
  result.lineage = buildAiopsLineage("value-management", configId, result, { services, incidents, projects, streams, gates });
  return result;
}
export async function evidenceGovernance(configId: string): Promise<AiopsGovernance> {
  const { auditTenantData } = await import("./tenantDataAudit");
  const audit = await auditTenantData(configId);
  const result: AiopsGovernance = {
    tiles: [
      {
        key: "data-quality", label: "Data Quality", score: null,
        status: audit.findings.some(f => f.severity === "high") ? "red" : "amber",
        summary: "Record-wide structural and evidence audit. No percentage score is treated as factual verification.",
        evidence: [`${audit.rowsChecked} records / ${audit.fieldsChecked} fields inspected`, `${audit.findings.length} recorded findings`, "Source references are not independent validation."],
        triggeredAgentActions: [],
      },
      {
        key: "skill-gap", label: "Skill Gap", score: null, status: "amber",
        summary: "Unassessed: no tenant-scoped staffing, on-call capacity and skills assessment evidence.",
        evidence: ["Service degradation does not establish a staffing or skill deficit."], triggeredAgentActions: [],
      },
      {
        key: "cultural-shift", label: "Cultural Shift", score: null, status: "amber",
        summary: "Unassessed: no adoption survey or measured change-management baseline.",
        evidence: ["Incident counts and blocked gates do not establish organizational culture."], triggeredAgentActions: [],
      },
      {
        key: "tool-sprawl", label: "Tool Sprawl", score: null, status: "amber",
        summary: "Unassessed: no application/license inventory with overlapping capabilities and costs.",
        evidence: ["Service count is not the number of overlapping tools."], triggeredAgentActions: [],
      },
    ],
  };
  result.lineage = buildAiopsLineage("governance", configId, result, {});
  return result;
}
export const evidenceAiopsSource: IAiopsSource = {
  getResourceAllocation: evidenceResourceAllocation, getAutomation: evidenceAutomation,
  getValueManagement: evidenceValueManagement, getGovernance: evidenceGovernance,
  async getCrossPageSummary(configId) {
    const [resource, value] = await Promise.all([evidenceResourceAllocation(configId), evidenceValueManagement(configId)]);
    return {
      infrastructureOptimization: { callouts: resource.callouts, estimatedMonthlySavingsUsd: resource.totals.estimatedMonthlySavingsUsd },
      proactiveAdjustments: value.decisions,
      valueStreamHealth: value.strategicAlignment.valueStreams.map(v => ({
        valueStreamId: v.valueStreamId, name: v.name, health: v.health,
        signal: "Derived from this stream's linked delivery statuses, services, unresolved incidents and deploy-gate records; not measured financial impact.",
      })),
      empty: resource.empty && value.empty,
    };
  },
};