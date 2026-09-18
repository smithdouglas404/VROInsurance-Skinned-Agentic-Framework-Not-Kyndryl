export type KpiMeasurementStatus = "on-track" | "at-risk" | "off-track" | "not-measured";
export type KpiImprovementDirection = "higher" | "lower";

export interface KpiProjectLink {
  projectId: string;
  projectName: string;
  basis: "direct" | "related";
  reason: string;
}

export interface KpiMetricCoverage {
  metricId: string;
  scope: { type: "company" | "division" | "project" | "unresolved"; id?: string; name: string };
  status: KpiMeasurementStatus;
  statusReason: string;
  projectLinks: KpiProjectLink[];
  warnings: string[];
}

export interface KpiProjectCoverage {
  projectId: string;
  projectName: string;
  divisionId: string | null;
  divisionName: string;
  deliveryStatus: string;
  directMetricIds: string[];
  relatedMetricIds: string[];
  measurableMetricIds: string[];
  gaps: string[];
}

export interface KpiCoverage {
  summary: {
    totalMetrics: number;
    measurable: number;
    onTrack: number;
    atRisk: number;
    offTrack: number;
    notMeasured: number;
    directProjectMetrics: number;
    relatedProjects: number;
    totalProjects: number;
    projectsWithoutDirectMetrics: number;
    unmappedMetrics: number;
  };
  metrics: KpiMetricCoverage[];
  projects: KpiProjectCoverage[];
}