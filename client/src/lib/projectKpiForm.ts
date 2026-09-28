import type { KpiMetricCoverage, KpiProjectCoverage } from "@shared/kpiCoverage";
import { tenantFetch } from "./queryClient";

export interface EditableProjectKpi {
  id: string;
  projectId?: string | null;
  businessUnitId?: string | null;
  name: string;
  currentValue: string | null;
  targetValue: string | null;
  unit: string | null;
  reportingPeriod?: string | null;
  dataSource: string | null;
  dataSourceUrl: string | null;
  improvementDirection?: string | null;
}

export interface ProjectKpiDraft {
  projectId: string;
  name: string;
  currentValue: string;
  actualUnavailable: boolean;
  targetValue: string;
  unit: string;
  reportingPeriod: string;
  dataSource: string;
  dataSourceUrl: string;
  improvementDirection: string;
}

export function isEditableProjectKpi(
  kpi: EditableProjectKpi,
  coverage: KpiMetricCoverage | undefined,
  projects: KpiProjectCoverage[],
): boolean {
  return !!kpi.projectId
    && projects.some((project) => project.projectId === kpi.projectId)
    && coverage?.scope.type === "project"
    && coverage.scope.id === kpi.projectId
    && coverage.projectLinks.some((link) => link.basis === "direct" && link.projectId === kpi.projectId);
}

export function createProjectKpiDraft(record?: EditableProjectKpi, projectId = ""): ProjectKpiDraft {
  return {
    projectId: record?.projectId ?? projectId,
    name: record?.name ?? "",
    currentValue: record?.currentValue ?? "",
    actualUnavailable: !!record && record.currentValue === null,
    targetValue: record?.targetValue ?? "",
    unit: record?.unit ?? "",
    reportingPeriod: record?.reportingPeriod ?? "",
    dataSource: record?.dataSource ?? "",
    dataSourceUrl: record?.dataSourceUrl ?? "",
    improvementDirection: record?.improvementDirection ?? "",
  };
}

const finiteDecimal = (value: string) =>
  /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) && Number.isFinite(Number(value));

export function buildProjectKpiPayload(draft: ProjectKpiDraft, projects: KpiProjectCoverage[]) {
  const project = projects.find((item) => item.projectId === draft.projectId);
  if (!project) throw new Error("Select a project from the active company's coverage.");
  const name = draft.name.trim();
  const targetValue = draft.targetValue.trim();
  const currentValue = draft.currentValue.trim();
  const reportingPeriod = draft.reportingPeriod.trim();
  const dataSource = draft.dataSource.trim();
  const unit = draft.unit.trim();
  const dataSourceUrl = draft.dataSourceUrl.trim();
  if (!name) throw new Error("Enter a KPI name.");
  if (!finiteDecimal(targetValue)) throw new Error("Enter the approved target as a finite decimal number (zero and negative values are allowed).");
  if (!draft.actualUnavailable && !finiteDecimal(currentValue)) {
    throw new Error("Enter a verified actual value, or explicitly mark the actual as unavailable.");
  }
  if (!unit) throw new Error("Enter the measurement unit.");
  if (!reportingPeriod) throw new Error("Enter the reporting period.");
  if (!dataSource) throw new Error("Enter the verified evidence or source, including why the actual is unavailable if applicable.");
  if (draft.improvementDirection !== "higher" && draft.improvementDirection !== "lower") {
    throw new Error("Select whether higher or lower values are better.");
  }
  if (dataSourceUrl) {
    let url: URL;
    try { url = new URL(dataSourceUrl); } catch { throw new Error("Enter a valid HTTP or HTTPS evidence URL."); }
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Enter a valid HTTP or HTTPS evidence URL.");
  }
  return {
    projectId: project.projectId,
    businessUnitId: project.divisionId,
    name,
    currentValue: draft.actualUnavailable ? null : currentValue,
    targetValue,
    unit,
    reportingPeriod,
    dataSource,
    dataSourceUrl: dataSourceUrl || null,
    improvementDirection: draft.improvementDirection,
  };
}

export async function saveProjectKpi({
  configId, isActive, draft, projects, recordId, changeReason, signal,
}: {
  configId: string;
  isActive: () => boolean;
  draft: ProjectKpiDraft;
  projects: KpiProjectCoverage[];
  recordId?: string;
  changeReason?: string;
  signal?: AbortSignal;
}) {
  if (!configId || !isActive() || signal?.aborted) throw new Error("Company context changed. Reopen the KPI form for the active company.");
  const payload = buildProjectKpiPayload(draft, projects);
  const normalizedChangeReason = changeReason?.trim() ?? "";
  if (recordId && !normalizedChangeReason) throw new Error("Enter a reason for this KPI change.");
  if (recordId && normalizedChangeReason.length > 2000) throw new Error("Change reason must be 2,000 characters or fewer.");
  const response = await tenantFetch(recordId ? `/api/kpis/${encodeURIComponent(recordId)}` : "/api/kpis", {
    method: recordId ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json", "x-config-id": configId },
    body: JSON.stringify(recordId ? { ...payload, changeReason: normalizedChangeReason } : payload),
    signal,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message || body?.error || `KPI could not be saved (${response.status}).`);
  }
}