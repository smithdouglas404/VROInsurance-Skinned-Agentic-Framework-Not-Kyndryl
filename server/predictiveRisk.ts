// Predictive Risk Management — Early Warning System + Project Impact Analysis.
//
// Pure compute: reads services / dependencies / incidents / deploy_gates /
// projects from PostgreSQL and computes (a) early-warning signals on
// services likely to degrade, and (b) per-project blast-radius impact rolled
// up from upstream service health. No AI calls — deterministic, fast, demo-safe.

import { storage } from "./storage";
import type { Service, ServiceDependency, Incident, DeployGate, Project } from "@shared/schema";

export interface EarlyWarning {
  serviceId: string;
  serviceName: string;
  tier: string;
  domain: string | null;
  signal: "incident-trend" | "deploy-gate-fail" | "degraded-status" | "dependency-failure" | "slo-budget-burn";
  severity: "high" | "medium" | "low";
  predictedIssue: string;
  evidence: string[];
  downstreamServiceCount: number;
  affectedProjectIds: string[];
  affectedProjectNames: string[];
  windowHours: number;
}

export interface ProjectImpact {
  projectId: string;
  projectName: string;
  status: string | null;
  riskScore: number; // 0-100
  exposureLevel: "critical" | "high" | "medium" | "low";
  upstreamServices: Array<{ id: string; name: string; tier: string; status: string | null }>;
  openIncidentCount: number;
  directIncidentCount: number;
  dependencyIncidentCount: number;
  failingGateCount: number;
  rationale: string;
  recommendedActions: string[];
  // Detailed evidence so the project-detail page can SHOW the SEV / deploy-gate
  // signals that AIOps surfaced — not just counts.
  openIncidents: Array<{ id: string; serviceId: string | null; serviceName: string | null; severity: string | null; title: string; status: string | null; startedAt: string | null }>;
  directIncidents: Array<{ id: string; serviceId: string | null; serviceName: string | null; severity: string | null; title: string; status: string | null; startedAt: string | null }>;
  dependencyIncidents: Array<{ id: string; serviceId: string | null; serviceName: string | null; severity: string | null; title: string; status: string | null; startedAt: string | null }>;
  blockedGates: Array<{ id: string; serviceId: string | null; serviceName: string | null; changeRef: string | null; decision: string | null; riskScore: number | null; createdAt: string | null }>;
}

interface TenantSnapshot {
  services: Service[];
  deps: ServiceDependency[];
  incidents: Incident[];
  gates: DeployGate[];
  projects: Project[];
}

async function loadSnapshot(configId: string): Promise<TenantSnapshot> {
  const [services, deps, incidents, gates, projects] = await Promise.all([
    storage.getServices(configId),
    storage.getServiceDependencies(configId),
    storage.getIncidents(undefined, configId),
    storage.getDeployGates(configId),
    storage.getProjects(configId),
  ]);
  return { services, deps, incidents, gates, projects };
}

// Cycle-safe, unbounded dependency closure. A fixed hop cap silently drops
// real transitive relationships in larger service graphs.
function downstreamOf(rootId: string, deps: ServiceDependency[]): Set<string> {
  const out = new Set<string>();
  const visited = new Set<string>([rootId]);
  const queue = [rootId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const d of deps) {
      if (d.upstreamId === id && !visited.has(d.downstreamId)) {
        visited.add(d.downstreamId);
        out.add(d.downstreamId);
        queue.push(d.downstreamId);
      }
    }
  }
  return out;
}

// Walk dependency graph upstream from a service to find all services it depends on.
function upstreamOf(rootId: string, deps: ServiceDependency[]): Set<string> {
  const out = new Set<string>();
  const visited = new Set<string>([rootId]);
  const queue = [rootId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const d of deps) {
      if (d.downstreamId === id && !visited.has(d.upstreamId)) {
        visited.add(d.upstreamId);
        out.add(d.upstreamId);
        queue.push(d.upstreamId);
      }
    }
  }
  return out;
}

function isActiveIncident(incident: Incident): boolean {
  return incident.resolvedAt == null
    && (incident.status ?? "").trim().toLowerCase() !== "resolved";
}

export async function computeEarlyWarnings(configId: string): Promise<EarlyWarning[]> {
  const snap = await loadSnapshot(configId);
  const { services, deps, incidents, gates, projects } = snap;

  const svcById = new Map(services.map(s => [s.id, s] as const));
  const projectsByService = new Map<string, Project[]>();
  for (const p of projects) {
    const sid = (p as any).serviceId as string | undefined;
    if (sid) {
      const list = projectsByService.get(sid) || [];
      list.push(p);
      projectsByService.set(sid, list);
    }
  }
  // Also map project.id <- service.projectId so downstream-impact math can
  // attribute service problems to project sponsors.
  const projectsViaSvcLink = new Map<string, Project[]>();
  for (const s of services) {
    if (s.projectId) {
      const proj = projects.find(p => p.id === s.projectId);
      if (proj) {
        const list = projectsViaSvcLink.get(s.id) || [];
        list.push(proj);
        projectsViaSvcLink.set(s.id, list);
      }
    }
  }

  const now = Date.now();
  const HOUR = 60 * 60 * 1000;
  const windowHours = 24;

  const warnings: EarlyWarning[] = [];

  for (const s of services) {
    const downstream = downstreamOf(s.id, deps);
    const downstreamProjectIds = new Set<string>();
    const downstreamProjectNames = new Set<string>();
    const collectProjects = (svcId: string) => {
      const direct = projectsViaSvcLink.get(svcId) || [];
      for (const p of direct) {
        downstreamProjectIds.add(p.id);
        downstreamProjectNames.add(p.name);
      }
    };
    collectProjects(s.id);
    for (const d of downstream) collectProjects(d);

    // Signal 1: degraded/down status
    if (s.status === "down" || s.status === "degraded") {
      warnings.push({
        serviceId: s.id, serviceName: s.name, tier: s.tier, domain: s.domain,
        signal: "degraded-status",
        severity: s.status === "down" ? "high" : (s.tier === "tier-0" || s.tier === "tier-1" ? "high" : "medium"),
        predictedIssue: s.status === "down"
          ? `${s.name} is reporting down — full impact propagation imminent`
          : `${s.name} is degraded; SLO breach likely within 1-4h if uncontained`,
        evidence: [`current status: ${s.status}`, `tier ${s.tier}`],
        downstreamServiceCount: downstream.size,
        affectedProjectIds: Array.from(downstreamProjectIds),
        affectedProjectNames: Array.from(downstreamProjectNames),
        windowHours: 4,
      });
    }

    // Signal 2: incident trend on this service in the window
    const recent = incidents.filter(i => {
      if (i.serviceId !== s.id) return false;
      const t = i.startedAt ? new Date(i.startedAt).getTime() : 0;
      return now - t <= windowHours * HOUR;
    });
    const openOnSvc = recent.filter(isActiveIncident);
    if (recent.length >= 2 || openOnSvc.length >= 1) {
      const sev1or2 = recent.some(i => i.severity === "sev1" || i.severity === "sev2");
      warnings.push({
        serviceId: s.id, serviceName: s.name, tier: s.tier, domain: s.domain,
        signal: "incident-trend",
        severity: sev1or2 ? "high" : (recent.length >= 3 ? "medium" : "low"),
        predictedIssue: recent.length >= 2
          ? `${recent.length} incidents on ${s.name} in last ${windowHours}h — repeat-failure pattern likely`
          : `Open ${openOnSvc[0]?.severity?.toUpperCase()} on ${s.name} — recurrence risk elevated`,
        evidence: recent.slice(0, 3).map(i => `${i.severity?.toUpperCase()} · ${i.title}`),
        downstreamServiceCount: downstream.size,
        affectedProjectIds: Array.from(downstreamProjectIds),
        affectedProjectNames: Array.from(downstreamProjectNames),
        windowHours,
      });
    }

    // Signal 3: failing deploy gates targeting this service
    const recentGates = gates.filter(g => {
      if (g.serviceId !== s.id) return false;
      const t = g.createdAt ? new Date(g.createdAt).getTime() : 0;
      return now - t <= 7 * 24 * HOUR;
    });
    const blockedGates = recentGates.filter(g => g.decision === "block" || g.decision === "hold");
    if (blockedGates.length > 0) {
      const maxRisk = Math.max(...blockedGates.map(g => g.riskScore || 0));
      warnings.push({
        serviceId: s.id, serviceName: s.name, tier: s.tier, domain: s.domain,
        signal: "deploy-gate-fail",
        severity: maxRisk >= 70 ? "high" : (maxRisk >= 40 ? "medium" : "low"),
        predictedIssue: `${blockedGates.length} blocked/held deploy(s) on ${s.name} — release backlog forming`,
        evidence: blockedGates.slice(0, 3).map(g => `${(g.changeRef || "change")} · ${g.decision} · risk ${g.riskScore}`),
        downstreamServiceCount: downstream.size,
        affectedProjectIds: Array.from(downstreamProjectIds),
        affectedProjectNames: Array.from(downstreamProjectNames),
        windowHours: 24 * 7,
      });
    }

    // Signal 4: critical upstream of this service is degraded/down
    const upstream = upstreamOf(s.id, deps);
    for (const upId of upstream) {
      const up = svcById.get(upId);
      if (!up || (up.status !== "down" && up.status !== "degraded")) continue;
      const isCritical = deps.some(d => d.upstreamId === upId && d.downstreamId === s.id && (d.criticality === "critical" || d.criticality === "high"));
      if (!isCritical) continue;
      warnings.push({
        serviceId: s.id, serviceName: s.name, tier: s.tier, domain: s.domain,
        signal: "dependency-failure",
        severity: up.status === "down" ? "high" : "medium",
        predictedIssue: `Critical upstream ${up.name} is ${up.status}; ${s.name} likely to follow`,
        evidence: [`upstream: ${up.name} (${up.tier})`, `status: ${up.status}`],
        downstreamServiceCount: downstream.size,
        affectedProjectIds: Array.from(downstreamProjectIds),
        affectedProjectNames: Array.from(downstreamProjectNames),
        windowHours: 2,
      });
      break; // one upstream-failure signal per service is enough
    }
  }

  // De-duplicate by (serviceId, signal) — keep the highest severity
  const sevRank: Record<string, number> = { high: 3, medium: 2, low: 1 };
  const dedup = new Map<string, EarlyWarning>();
  for (const w of warnings) {
    const k = `${w.serviceId}::${w.signal}`;
    const ex = dedup.get(k);
    if (!ex || sevRank[w.severity] > sevRank[ex.severity]) dedup.set(k, w);
  }

  return Array.from(dedup.values()).sort((a, b) => {
    if (sevRank[b.severity] !== sevRank[a.severity]) return sevRank[b.severity] - sevRank[a.severity];
    return b.downstreamServiceCount - a.downstreamServiceCount;
  });
}

export async function computeProjectImpact(configId: string, projectId?: string): Promise<ProjectImpact[]> {
  const snap = await loadSnapshot(configId);
  const { services, deps, incidents, gates, projects } = snap;

  const targetProjects = projectId ? projects.filter(p => p.id === projectId) : projects;
  const svcById = new Map(services.map(s => [s.id, s] as const));

  const out: ProjectImpact[] = [];

  for (const p of targetProjects) {
    // Gather services linked to this project (direct projectId match), plus
    // their full upstream dependency cone — these are all the moving parts
    // whose health affects this project.
    const directSvcs = services.filter(s => s.projectId === p.id);
    const directSvcIds = new Set(directSvcs.map(s => s.id));
    const allSvcIds = new Set<string>();
    for (const s of directSvcs) {
      allSvcIds.add(s.id);
      for (const u of upstreamOf(s.id, deps)) allSvcIds.add(u);
    }
    if (allSvcIds.size === 0) {
      // No service linkage — skip from per-project impact view
      continue;
    }

    const upstreamServices = Array.from(allSvcIds).map(id => svcById.get(id)).filter(Boolean) as Service[];

    const openIncidents = incidents.filter(i =>
      i.serviceId && allSvcIds.has(i.serviceId) && isActiveIncident(i)
    );
    const directIncidents = openIncidents.filter(i => i.serviceId && directSvcIds.has(i.serviceId));
    const dependencyIncidents = openIncidents.filter(i =>
      i.serviceId && !directSvcIds.has(i.serviceId)
    );
    const failingGates = gates.filter(g => g.serviceId && allSvcIds.has(g.serviceId) && (g.decision === "block" || g.decision === "hold"));
    const degraded = upstreamServices.filter(s => s.status === "degraded" || s.status === "down");

    let score = 0;
    for (const s of degraded) {
      score += s.status === "down" ? 25 : 12;
      if (s.tier === "tier-0") score += 10;
      else if (s.tier === "tier-1") score += 5;
    }
    for (const i of openIncidents) {
      score += i.severity === "sev1" ? 25 : i.severity === "sev2" ? 12 : 5;
    }
    for (const g of failingGates) {
      score += Math.min(15, Math.round((g.riskScore || 0) / 6));
    }
    score = Math.min(100, score);

    const exposure: ProjectImpact["exposureLevel"] =
      score >= 70 ? "critical" : score >= 40 ? "high" : score >= 15 ? "medium" : "low";

    const recommended: string[] = [];
    if (degraded.some(s => s.tier === "tier-0" || s.tier === "tier-1")) {
      recommended.push("Engage SRE on-call for tier-0/1 service stabilisation before progressing milestones.");
    }
    if (openIncidents.some(i => i.severity === "sev1" || i.severity === "sev2")) {
      recommended.push("Pause non-essential releases; confirm rollback plan with change-advisory board.");
    }
    if (failingGates.length > 0) {
      recommended.push(`Resolve ${failingGates.length} blocked deploy gate(s) before next PI demo.`);
    }
    if (recommended.length === 0 && score === 0) {
      recommended.push("No active operational risk detected. Maintain SLO monitoring cadence.");
    }

    const rationale = score === 0
      ? `${upstreamServices.length} upstream service(s) all healthy.`
      : `${degraded.length} degraded service(s), ${openIncidents.length} related open incident(s) (${directIncidents.length} direct, ${dependencyIncidents.length} dependency), ${failingGates.length} blocked gate(s) across ${upstreamServices.length} services.`;

    const sevRank: Record<string, number> = { sev1: 3, sev2: 2, sev3: 1 };
    const sortedIncidents = [...openIncidents].sort((a, b) =>
      (sevRank[b.severity ?? ''] ?? 0) - (sevRank[a.severity ?? ''] ?? 0)
    );
    const sortedDependencyIncidents = [...dependencyIncidents].sort((a, b) =>
      (sevRank[b.severity ?? ''] ?? 0) - (sevRank[a.severity ?? ''] ?? 0)
    );
    const sortedGates = [...failingGates].sort((a, b) => (b.riskScore ?? 0) - (a.riskScore ?? 0));

    out.push({
      projectId: p.id,
      projectName: p.name,
      status: p.status ?? null,
      riskScore: score,
      exposureLevel: exposure,
      upstreamServices: upstreamServices.map(s => ({ id: s.id, name: s.name, tier: s.tier, status: s.status })),
      openIncidentCount: openIncidents.length,
      directIncidentCount: directIncidents.length,
      dependencyIncidentCount: dependencyIncidents.length,
      failingGateCount: failingGates.length,
      rationale,
      recommendedActions: recommended,
      openIncidents: sortedIncidents.map(i => ({
        id: i.id,
        serviceId: i.serviceId ?? null,
        serviceName: i.serviceId ? (svcById.get(i.serviceId)?.name ?? null) : null,
        severity: i.severity ?? null,
        title: i.title,
        status: i.status ?? null,
        startedAt: i.startedAt ? new Date(i.startedAt).toISOString() : null,
      })),
      directIncidents: sortedIncidents.filter(i => i.serviceId && directSvcIds.has(i.serviceId)).map(i => ({
        id: i.id,
        serviceId: i.serviceId ?? null,
        serviceName: i.serviceId ? (svcById.get(i.serviceId)?.name ?? null) : null,
        severity: i.severity ?? null,
        title: i.title,
        status: i.status ?? null,
        startedAt: i.startedAt ? new Date(i.startedAt).toISOString() : null,
      })),
      dependencyIncidents: sortedDependencyIncidents.map(i => ({
        id: i.id,
        serviceId: i.serviceId ?? null,
        serviceName: i.serviceId ? (svcById.get(i.serviceId)?.name ?? null) : null,
        severity: i.severity ?? null,
        title: i.title,
        status: i.status ?? null,
        startedAt: i.startedAt ? new Date(i.startedAt).toISOString() : null,
      })),
      blockedGates: sortedGates.map(g => ({
        id: g.id,
        serviceId: g.serviceId ?? null,
        serviceName: g.serviceId ? (svcById.get(g.serviceId)?.name ?? null) : null,
        changeRef: g.changeRef ?? null,
        decision: g.decision ?? null,
        riskScore: g.riskScore ?? null,
        createdAt: g.createdAt ? new Date(g.createdAt).toISOString() : null,
      })),
    });
  }

  return out.sort((a, b) => b.riskScore - a.riskScore);
}
