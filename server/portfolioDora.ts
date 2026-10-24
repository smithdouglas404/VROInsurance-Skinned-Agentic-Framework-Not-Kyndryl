import type { Project } from "@shared/schema";
import { getDeliveryQuickMetrics } from "@shared/deliveryQuickMetrics";
import { generateDoraMetrics, type DoraMetrics } from "./observabilityAgent";

export type PortfolioDoraProject = {
  projectId: string;
  projectName: string;
  status: string | null;
  deploymentFrequencyPerWeek: number;
  leadTimeForChangesHours: number;
  changeFailureRatePct: number;
  meanTimeToRestoreMinutes: number;
  band: DoraMetrics["band"];
};

export type PortfolioDoraSummary = {
  configId: string;
  projectCount: number;
  averages: {
    deploymentFrequencyPerWeek: number | null;
    leadTimeForChangesHours: number | null;
    changeFailureRatePct: number | null;
    meanTimeToRestoreMinutes: number | null;
    deliveryPredictability: number | null;
  };
  predictabilityProjectCount: number;
  bands: Partial<Record<DoraMetrics["band"], number>>;
  projects: PortfolioDoraProject[];
};

/** Build a tenant-scoped portfolio view from the current project lifecycle data.
 * Synthetic DORA readings are keyed only by project id and are not status-driven.
 */
export function buildPortfolioDoraSummary(
  allProjects: Project[],
  configId: string,
  readDora: (projectId: string) => DoraMetrics = generateDoraMetrics,
): PortfolioDoraSummary {
  const openProjects = getDeliveryQuickMetrics(allProjects, configId).open;
  const openProjectIds = new Set(openProjects.map(project => project.id));
  const openProjectRecords = allProjects.filter(project => openProjectIds.has(project.id));
  const readings = openProjects.map(project => {
    const metrics = readDora(project.id);
    return {
      projectId: project.id,
      projectName: project.name,
      status: project.status,
      deploymentFrequencyPerWeek: metrics.deploymentFrequencyPerWeek,
      leadTimeForChangesHours: metrics.leadTimeForChangesHours,
      changeFailureRatePct: metrics.changeFailureRatePct,
      meanTimeToRestoreMinutes: metrics.meanTimeToRestoreMinutes,
      band: metrics.band,
    };
  });
  const predictabilityValues = openProjectRecords
    .map(project => Number.parseFloat(String(project.predictability ?? "").replace(/[^0-9.+-]/g, "")))
    .filter(value => Number.isFinite(value) && value >= 0 && value <= 100);
  const mean = (select: (row: PortfolioDoraProject) => number) => readings.length
    ? Number((readings.reduce((sum, row) => sum + select(row), 0) / readings.length).toFixed(1))
    : null;
  const bands = readings.reduce<Partial<Record<DoraMetrics["band"], number>>>((counts, row) => {
    counts[row.band] = (counts[row.band] || 0) + 1;
    return counts;
  }, {});

  return {
    configId,
    projectCount: readings.length,
    averages: {
      deploymentFrequencyPerWeek: mean(row => row.deploymentFrequencyPerWeek),
      leadTimeForChangesHours: mean(row => row.leadTimeForChangesHours),
      changeFailureRatePct: mean(row => row.changeFailureRatePct),
      meanTimeToRestoreMinutes: mean(row => row.meanTimeToRestoreMinutes),
      deliveryPredictability: predictabilityValues.length
        ? Number((predictabilityValues.reduce((sum, value) => sum + value, 0) / predictabilityValues.length).toFixed(1))
        : null,
    },
    predictabilityProjectCount: predictabilityValues.length,
    bands,
    projects: readings,
  };
}
