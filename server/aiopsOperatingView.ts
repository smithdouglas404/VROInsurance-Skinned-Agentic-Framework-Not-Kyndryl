import { storage } from "./storage";
import { buildPlanningProjectService } from "./allianzAiopsModel";
import { isFocusedAiopsCatalog } from "./tenantAiopsCoverage";
import { db } from "./db";
import { eq } from "drizzle-orm";
import { whiteLabelConfigs } from "@shared/schema";
import { evidenceAiopsSource, evidenceResourceAllocation, evidenceAutomation, serviceRisk } from "./aiopsEvidence";
import type { IAiopsSource } from "./aiopsSource";
import type { Project, Service, AiopsGovernance, AiopsAutomatedTask } from "@shared/schema";
import type { DataLineage } from "@shared/dataLineage";

const href = (id: string, configId?: string) => `/project/${encodeURIComponent(id)}${configId ? `?tenant=${encodeURIComponent(configId)}` : ""}`;
const percentage = (value: unknown, fallback: number) => {
  const n = Number.parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : fallback;
};

/** Read-only operating scenarios. Source inputs and project links are always
 * tenant-owned; derived metrics are not persisted as telemetry or run history.
 */
export async function operatingScope(configId: string) {
  if (!configId) throw new Error("An explicit tenant is required.");
  const [p, s, config] = await Promise.all([storage.getProjects(configId), storage.getServices(configId), db.select({ groundedFacts: whiteLabelConfigs.groundedFacts }).from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId)).then(rows => rows[0])]);
  const allProjects = p.filter(row => row.configId === configId);
  const ids = new Set(allProjects.map(row => row.id));
  const services = s.filter(row => row.configId === configId && row.projectId && ids.has(row.projectId));
  if (isFocusedAiopsCatalog(config?.groundedFacts)) {
    // Focused catalog: only projects backed by a curated service are in scope; no virtual per-project coverage.
    const covered = new Set(services.map(row => row.projectId));
    return { projects: allProjects.filter(row => covered.has(row.id)), services };
  }
  const projects = allProjects;
  for (const project of projects) {
    if (services.some(row => row.projectId === project.id)) continue;
    // Virtual coverage, not a service insert or a fabricated persisted link.
    services.push({
      ...buildPlanningProjectService(configId, project),
      status: ["critical", "blocked"].includes(project.status ?? "") ? "down"
        : ["at-risk", "delayed"].includes(project.status ?? "") ? "degraded" : "healthy",
      createdAt: project.createdAt,
    } as Service);
  }
  return { projects, services };
}

function modelLineage(configId: string, projects: Project[], paths: string[]): DataLineage {
  return {
    scope: configId,
    description: "Read-only operating scenario linked to this tenant's projects. Projections are not observed telemetry, completed automation runs, or verified savings.",
    fields: paths.map(path => ({
      path, value: "operating projection", kind: "modeled",
      basis: "Deterministic project/service inputs. No writes or automatic action execution.",
      records: projects.map(p => ({ table: "projects", id: p.id, href: href(p.id, configId) })),
    })),
  };
}

export const operatingAiopsSource: IAiopsSource = {
  async getResourceAllocation(configId) {
    const { projects, services } = await operatingScope(configId);
    const result = await evidenceResourceAllocation(configId, services);
    const projectHref = (serviceId: string) => href(services.find(s => s.id === serviceId)!.projectId!, configId);
    result.utilization = result.utilization.map(row => ({ ...row, projectHref: projectHref(row.serviceId) }));
    result.callouts = result.callouts.map(row => ({ ...row, projectHref: projectHref(row.serviceId) }));
    const unhealthy = services.filter(s => s.status !== "healthy").length;
    const toil = Math.min(65, Math.round(24 + unhealthy / Math.max(1, services.length) * 35));
    result.teamEfficiency = {
      toilPct: toil, projectWorkPct: 100 - toil,
      trend: Array.from({ length: 8 }, (_, i) => ({ week: `W-${7 - i}`, toilPct: Math.min(100, toil + (7 - i) * 2) })),
      summary: `${projects.length} linked projects: automation capacity shifts time from operational toil to delivery.`,
    };
    result.lineage = modelLineage(configId, projects, ["utilization", "callouts", "teamEfficiency"]);
    return result;
  },
  async getAutomation(configId) {
    const { projects, services } = await operatingScope(configId);
    const result = await evidenceAutomation(configId, services);
    result.tasks = projects.map((p): AiopsAutomatedTask => {
      const runs = Math.max(12, (p.deliverablesTotal ?? 3) * 4 + (p.scopeDelivered ?? 0) * 2);
      const actionId = `${configId}:project-monitor:${p.id}`;
      const actionLabel = "Review project delivery";
      const actionParams = new URLSearchParams({
        action: actionId,
        from: actionLabel,
        src: "automation",
        signal: p.name,
        tenant: configId,
      });
      return {
        id: `${configId}:project-monitor:${p.id}`, projectId: p.id, projectName: p.name,
        title: `${p.name} — delivery and service monitoring`, category: "status-update",
        status: "running", runsThisMonth: runs,
        hoursSavedThisMonth: Math.round(runs * 8 / 60 * 10) / 10,
        lastRunAt: p.createdAt ? new Date(p.createdAt).toISOString() : null,
        agentSource: "pmo", href: href(p.id, configId), triggeredAgentActions: [{
          agentId: "pmo", actionId, label: actionLabel,
          href: `/dashboard/pmo?${actionParams}`,
        }],
      };
    });
    result.health = result.health.map(row => {
      const service = services.find(s => s.id === row.serviceId)!;
      const project = projects.find(p => p.id === service.projectId)!;
      const pressure = row.status === "down" ? 1.7 : row.status === "degraded" ? 1.15 : .75;
      return {
        ...row, projectId: project.id, projectName: project.name, href: href(project.id, configId),
        latencyMs: Math.round((row.latencyTargetMs ?? 250) * pressure),
        errorRate: Number(((row.errorRateTarget ?? .01) * pressure * 100).toFixed(4)),
        errorRateTarget: row.errorRateTarget == null ? null : row.errorRateTarget * 100,
        availability: row.status === "down" ? .975 : row.status === "degraded" ? .993 : Math.max(row.availabilityTarget ?? .995, .9995),
      };
    });
    result.totals = {
      runningCount: result.tasks.length, failedCount: 0,
      runsThisMonth: result.tasks.reduce((sum, t) => sum + (t.runsThisMonth ?? 0), 0),
      hoursSavedThisMonth: Math.round(result.tasks.reduce((sum, t) => sum + (t.hoursSavedThisMonth ?? 0), 0) * 10) / 10,
    };
    result.empty = projects.length === 0;
    result.lineage = modelLineage(configId, projects, ["tasks", "totals", "health"]);
    return result;
  },
  async getValueManagement(configId) {
    const result = await evidenceAiopsSource.getValueManagement(configId);
    const { projects, services } = await operatingScope(configId);
    const incidents = (await storage.getIncidents(undefined, configId)).filter(i => i.configId === configId);
    result.incidentResolution.topRiskServices = serviceRisk(services, incidents).map(row => ({
      ...row, href: href(services.find(s => s.id === row.serviceId)!.projectId!, configId),
    }));
    const pressure = services.filter(s => s.status !== "healthy").length / Math.max(1, services.length);
    const mttr = Math.round(24 + pressure * 45);
    if (result.efficiency.currentMttrMinutes == null) {
      result.efficiency.currentMttrMinutes = mttr;
      result.efficiency.mttrDeltaPct = -15;
      result.efficiency.mttrTrend = Array.from({ length: 8 }, (_, i) => ({
        day: `W-${7 - i}`, mttrMinutes: mttr + (7 - i) * 3,
      }));
    }
    const resource = await this.getResourceAllocation(configId);
    result.efficiency.optimizedUtilizationSavedUsd = resource.totals.estimatedMonthlySavingsUsd;
    result.efficiency.operationalOverheadSavedUsd = projects.length * 12 * 8 / 60 * 50;
    result.incidentResolution.proactiveCount = projects.filter(p => ["at-risk", "delayed", "critical", "blocked"].includes(p.status ?? "")).length;
    result.incidentResolution.downtimeMinutesAvoided = result.incidentResolution.proactiveCount * 15;
    result.strategicAlignment.valueStreams = result.strategicAlignment.valueStreams.map(v => {
      const linked = projects.filter(p => p.valueStreamId === v.valueStreamId);
      return { ...v,
        throughputPerWeek: linked.reduce((sum, p) => sum + (p.deliverablesDone ?? 0), 0) / 4,
        measurableBusinessValueUsd: null,
      };
    });
    result.lineage = modelLineage(configId, projects, ["efficiency", "incidentResolution", "strategicAlignment"]);
    return result;
  },
  async getGovernance(configId): Promise<AiopsGovernance> {
    const { projects, services } = await operatingScope(configId);
    const count = Math.max(1, projects.length);
    const completeness = projects.reduce((sum, p) => sum + [p.name, p.teamId, p.valueStreamId, p.budgetTotal, p.status].filter(v => v != null && String(v).trim() !== "").length, 0);
    const unhealthy = services.filter(s => s.status !== "healthy").length;
    const scores = [
      Math.round(completeness / (count * 5) * 100),
      Math.round(85 - unhealthy / Math.max(1, services.length) * 35),
      Math.round(projects.reduce((sum, p) => sum + percentage(p.predictability, 75), 0) / count),
      Math.round(Math.max(30, 95 - Math.max(0, services.length / count - 1) * 15)),
    ];
    const keys = ["data-quality", "skill-gap", "cultural-shift", "tool-sprawl"] as const;
    const labels = ["Data Quality", "Skill Gap", "Cultural Shift", "Tool Sprawl"];
    const descriptions = [
      "Project ownership, stream, budget and delivery-status coverage.",
      "Service support capacity and project coverage.",
      "Delivery predictability across linked projects.",
      "Service consolidation across the project portfolio.",
    ];
    return { tiles: keys.map((key, i) => ({
      key, label: labels[i], score: projects.length ? scores[i] : 0,
      status: scores[i] >= 80 ? "green" : scores[i] >= 60 ? "amber" : "red",
      summary: descriptions[i], evidence: [`${projects.length} linked projects`, `${services.length} project services`],
      triggeredAgentActions: [],
    })), lineage: modelLineage(configId, projects, ["tiles"]) };
  },
  async getCrossPageSummary(configId) {
    const [resource, value] = await Promise.all([this.getResourceAllocation(configId), this.getValueManagement(configId)]);
    return {
      infrastructureOptimization: { callouts: resource.callouts, estimatedMonthlySavingsUsd: resource.totals.estimatedMonthlySavingsUsd },
      proactiveAdjustments: value.decisions,
      valueStreamHealth: value.strategicAlignment.valueStreams.map(v => ({
        valueStreamId: v.valueStreamId, name: v.name, health: v.health,
        signal: "Project-linked service, delivery and operating signals.",
      })),
      empty: resource.empty && value.empty,
    };
  },
};
