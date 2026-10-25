import type { DivisionKpi } from "@shared/schema";

/**
 * The KPI shape consumed by the dashboard KPI panel (`/api/kpis`). Mirrors the
 * `DbKpi` interface in `client/src/components/KPIAttributionPanel.tsx`.
 */
export interface DbKpiShape {
  id: string;
  entryOrigin: "source_fed";
  name: string;
  description: string | null;
  category: string | null;
  currentValue: string | null;
  targetValue: string | null;
  baselineValue: string | null;
  unit: string | null;
  trend: string | null;
  status: string | null;
  dataSource: string | null;
  dataSourceUrl: string | null;
  dataSourceDate: string | null;
  measurementFrequency: string | null;
  lastMeasuredDate: string | null;
  projectId: string | null;
  businessUnitId: string | null;
  divisionId: string | null;
  sourcePeriod: string | null;
  reportingPeriod: string | null;
  measuredScope: string | null;
  evidenceVerified: boolean;
  evidenceStatus?: "modeled" | "unverified" | "verified";
  evidenceLabel?: string;
  evidenceNote?: string;
  scopeLabel?: string;
  configId: string | null;
}

/**
 * Bucket a KPI into a display category from its name. This is presentational
 * grouping only (Financial / Customer / Operational) — it never invents data.
 */
export function categorizeKpi(name: string | null | undefined): string {
  const n = (name || "").toLowerCase();
  if (/revenue|income|margin|profit|ebitda|roic|roe|cost|capital|debt|asset|eps|earnings|dividend|cash\s*flow|expense/.test(n)) {
    return "Financial";
  }
  if (/retention|client|customer|nps|satisfaction|csat|churn|loyalty/.test(n)) {
    return "Customer";
  }
  return "Operational";
}

/**
 * Map a `division_kpis` row onto the `DbKpi` shape the KPI panel expects.
 * The panel historically read the flat `kpis` table, which is empty by design
 * for white-label tenants (dashboards read `division_kpis`). This adapter lets
 * the panel surface the real, sourced division KPIs.
 */
export function mapDivisionKpiToDbKpi(d: DivisionKpi): DbKpiShape {
  // Legacy imports explicitly annotate their current period in source text.
  // Do not infer it from a report title, storage-column name, or today's date.
  const sourcePeriod = d.reportingPeriod ?? d.source?.match(/\breported current year\s+((?:19|20)\d{2})\b/i)?.[1] ?? null;
  return {
    id: d.id,
    entryOrigin: "source_fed",
    name: d.name,
    description: null,
    category: categorizeKpi(d.name),
    currentValue: d.value2024 ?? null,
    targetValue: d.target2025 ?? null,
    baselineValue: d.value2023 ?? null,
    unit: d.unit ?? null,
    trend: d.trend ?? null,
    status: d.status ?? null,
    dataSource: d.source ?? null,
    dataSourceUrl: d.sourceUrl ?? null,
    dataSourceDate: null,
    measurementFrequency: null,
    lastMeasuredDate: null,
    projectId: null,
    businessUnitId: d.divisionId,
    divisionId: d.divisionId,
    sourcePeriod,
    reportingPeriod: d.reportingPeriod ?? null,
    measuredScope: d.measuredScope ?? null,
    evidenceVerified: d.evidenceVerified === true,
    configId: d.configId ?? null,
  };
}
