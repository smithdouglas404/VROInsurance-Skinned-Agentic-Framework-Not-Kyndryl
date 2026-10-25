import type { KpiCoverage, KpiImprovementDirection, KpiMeasurementStatus, KpiProjectLink } from "@shared/kpiCoverage";
import type { Division, Project } from "@shared/schema";
import {
  PACIFIC_LIFE_REPORT_COMPANY,
  PACIFIC_LIFE_REPORT_CONFIG_ID,
} from "./pacificLifeReportReconciliation";
import { PACIFIC_LIFE_KPI_RELATIONSHIPS } from "./pacificLifeKpiRelationships";

export interface CoverageKpi {
  id: string;
  name: string;
  currentValue?: string | null;
  targetValue?: string | null;
  baselineValue?: string | null;
  unit?: string | null;
  projectId?: string | null;
  businessUnitId?: string | null;
  divisionId?: string | null;
  category?: string | null;
  improvementDirection?: KpiImprovementDirection | string | null;
}

export interface BuildKpiCoverageInput {
  configId: string;
  companyName?: string | null;
  kpis: readonly CoverageKpi[];
  projects: readonly Project[];
  divisions: readonly Division[];
}

export function eligibleAllianzValueKpiProjects(projects: readonly Project[]): Project[] {
  return projects.filter((project) => {
    if (project.projectType !== null && project.projectType !== "traditional") return false;
    if (!(project.divisionId ?? project.businessUnitId)) return false;
    const status = String(project.status ?? "").trim().toLowerCase().replace(/[\s_-]+/g, " ");
    return status !== "draft" && status !== "pending approval";
  });
}

const unavailable = (value: string | null | undefined) =>
  value == null || /^\s*(?:n\/a|na|not disclosed|unavailable|unknown|—|-)?\s*$/i.test(value);

function numeric(value: string | null | undefined): number | null {
  if (unavailable(value)) return null;
  const raw = String(value).trim();
  // Qualifiers and composite values are reported facts, but are not safe point estimates.
  if (/\b(?:more than|nearly|approximately|about|over|through|including|top)\b/i.test(raw)) return null;
  const match = raw.replace(/,/g, "").match(/^[#$]?\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*([KMBT])?\s*%?$/i);
  if (!match) return null;
  const multiplier = ({ K: 1e3, M: 1e6, B: 1e9, T: 1e12 } as const)[match[2]?.toUpperCase() as "K"] ?? 1;
  const result = Number(match[1]) * multiplier;
  return Number.isFinite(result) ? result : null;
}

function measurementStatus(kpi: CoverageKpi): { status: KpiMeasurementStatus; reason: string } {
  const current = numeric(kpi.currentValue);
  const target = numeric(kpi.targetValue);
  if (current == null || target == null) {
    return {
      status: "not-measured",
      reason: current == null ? "Current and target are not numerically comparable." : "No numerical target is disclosed.",
    };
  }
  // Explicit direction takes precedence over legacy baseline-derived attainment.
  // Use distance to target, not current/target, which reverses lower/negative goals.
  if (kpi.improvementDirection === "higher" || kpi.improvementDirection === "lower") {
    const direction = kpi.improvementDirection;
    const met = direction === "higher" ? current >= target : current <= target;
    if (met) return { status: "on-track", reason: `Approved target met (${direction} is better).` };
    const distance = Math.abs(current - target);
    // A zero target has no relative tolerance: any miss remains off-track.
    const near = target !== 0 && distance / Math.abs(target) <= 0.2 + Number.EPSILON;
    return {
      status: near ? "at-risk" : "off-track",
      reason: target === 0
        ? `Approved zero target not met (${direction} is better); percentage attainment is undefined.`
        : `Actual is ${Math.round(distance / Math.abs(target) * 100)}% short of the approved target (${direction} is better).`,
    };
  }
  const baseline = numeric(kpi.baselineValue);
  let attainment: number;
  if (baseline != null && baseline !== target) {
    attainment = target < baseline
      ? (baseline - current) / (baseline - target)
      : (current - baseline) / (target - baseline);
  } else if (target === 0) {
    attainment = current === 0 ? 1 : 0;
  } else {
    attainment = current / target;
  }
  const status: KpiMeasurementStatus = attainment >= 1 ? "on-track" : attainment >= 0.8 ? "at-risk" : "off-track";
  return { status, reason: `Numerical current and target are comparable (${Math.round(attainment * 100)}% attainment).` };
}

const metricKey = (id: string) => {
  const marker = "-report-2025-";
  const index = id.indexOf(marker);
  return index >= 0 ? id.slice(index + marker.length) : id;
};

const divisionOfProject = (project: Project) => project.divisionId ?? project.businessUnitId ?? null;

export function buildKpiCoverage(input: BuildKpiCoverageInput): KpiCoverage {
  const divisions = new Map(input.divisions
    .filter((division) => division.configId === input.configId)
    .map((division) => [division.id, division]));
  const projects = new Map(input.projects
    .filter((project) => project.configId === input.configId)
    .map((project) => [project.id, project]));
  const isPacificLife = input.configId === PACIFIC_LIFE_REPORT_CONFIG_ID &&
    input.companyName === PACIFIC_LIFE_REPORT_COMPANY;

  const metrics = input.kpis.map((kpi) => {
    const warnings: string[] = [];
    const links: KpiProjectLink[] = [];
    const divisionId = kpi.divisionId ?? kpi.businessUnitId ?? null;
    const division = divisionId ? divisions.get(divisionId) : undefined;
    const requestedProject = kpi.projectId ? projects.get(kpi.projectId) : undefined;

    if (divisionId && !division) {
      warnings.push("KPI division is absent from this tenant and request scope.");
    }
    if (kpi.projectId && !requestedProject) {
      warnings.push("Ignored direct project link because the project is absent from this tenant and request scope.");
    } else if (requestedProject && divisionId && (!division || divisionOfProject(requestedProject) !== division.id)) {
      warnings.push("Ignored direct project link because both KPI and project must have the same valid division.");
    } else if (requestedProject) {
      links.push({
        projectId: requestedProject.id,
        projectName: requestedProject.name,
        basis: "direct",
        reason: "KPI row contains a validated direct project reference.",
      });
    }

    if (isPacificLife) {
      for (const relationship of PACIFIC_LIFE_KPI_RELATIONSHIPS[metricKey(kpi.id)] ?? []) {
        const projectId = `${input.configId}-${relationship.projectSuffix}`;
        const project = projects.get(projectId);
        if (!division || !project || divisionOfProject(project) !== division.id) continue;
        if (!links.some((link) => link.projectId === projectId)) {
          links.push({
            projectId,
            projectName: project.name,
            basis: "related",
            reason: relationship.reason,
          });
        }
      }
    }

    const scope = requestedProject && links.some((link) => link.basis === "direct")
      ? { type: "project" as const, id: requestedProject.id, name: requestedProject.name }
      : division
        ? { type: "division" as const, id: division.id, name: division.name }
        : divisionId
          ? { type: "unresolved" as const, id: divisionId, name: "Unresolved division" }
          : { type: "company" as const, name: input.companyName || "Company" };
    const measured = measurementStatus(kpi);
    return {
      metricId: kpi.id,
      scope,
      status: measured.status,
      statusReason: measured.reason,
      projectLinks: links,
      warnings,
    };
  });

  const metricById = new Map(metrics.map((metric) => [metric.metricId, metric]));
  const projectRows = [...projects.values()].map((project) => {
    const directMetricIds = metrics.filter((metric) =>
      metric.projectLinks.some((link) => link.projectId === project.id && link.basis === "direct")).map((metric) => metric.metricId);
    const relatedMetricIds = metrics.filter((metric) =>
      metric.projectLinks.some((link) => link.projectId === project.id && link.basis === "related")).map((metric) => metric.metricId);
    const projectDivisionId = divisionOfProject(project);
    const projectDivision = projectDivisionId ? divisions.get(projectDivisionId) : undefined;
    return {
      projectId: project.id,
      projectName: project.name,
      divisionId: projectDivisionId,
      divisionName: projectDivision?.name ?? "Unresolved division",
      deliveryStatus: project.status ?? "unknown",
      directMetricIds,
      relatedMetricIds,
      measurableMetricIds: directMetricIds.filter((id) => metricById.get(id)?.status !== "not-measured"),
      gaps: [
        ...(directMetricIds.length ? [] : ["No validated direct KPI is assigned to this project."]),
        ...((directMetricIds.length || relatedMetricIds.length) ? [] : ["No defensible reported metric relationship is available."]),
        ...(directMetricIds.length && !directMetricIds.some((id) => metricById.get(id)?.status !== "not-measured")
          ? ["Direct KPIs have no numerically comparable current value and target."]
          : []),
      ],
    };
  });
  const count = (status: KpiMeasurementStatus) => metrics.filter((metric) => metric.status === status).length;
  return {
    summary: {
      totalMetrics: metrics.length,
      measurable: metrics.length - count("not-measured"),
      onTrack: count("on-track"),
      atRisk: count("at-risk"),
      offTrack: count("off-track"),
      notMeasured: count("not-measured"),
      directProjectMetrics: metrics.filter((metric) => metric.projectLinks.some((link) => link.basis === "direct")).length,
      relatedProjects: projectRows.filter((project) => project.directMetricIds.length || project.relatedMetricIds.length).length,
      totalProjects: projectRows.length,
      projectsWithoutDirectMetrics: projectRows.filter((project) => !project.directMetricIds.length).length,
      unmappedMetrics: metrics.filter((metric) => !metric.projectLinks.length).length,
    },
    metrics,
    projects: projectRows,
  };
}
