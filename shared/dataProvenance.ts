/** Exact legacy generator signature: never infer fabrication from numeric coincidence alone. */
export function isLegacyFallbackKpi(kpi: {
  name?: string | null; source?: string | null; unit?: string | null;
  value2023?: string | number | null; value2024?: string | number | null; target2025?: string | number | null;
}): boolean {
  if (!kpi.source?.startsWith("Industry-typical estimate for ") || kpi.unit !== "%") return false;
  const signatures = [
    [" Revenue Growth", "5", "8", "12"],
    [" Operating Margin", "12", "14", "16"],
    [" Customer Retention", "88", "91", "94"],
  ];
  return signatures.some(([suffix, previous, current, target]) =>
    kpi.name?.endsWith(suffix) && String(kpi.value2023) === previous
      && String(kpi.value2024) === current && String(kpi.target2025) === target);
}

export function discloseLegacyKpi<T extends { name?: string | null; source?: string | null; unit?: string | null; value2023?: string | number | null; value2024?: string | number | null; target2025?: string | number | null }>(kpi: T): T {
  return isLegacyFallbackKpi(kpi)
    ? { ...kpi, value2023: null, value2024: null, target2025: null, trend: null, status: "unreported", source: "Unreported — legacy onboarding estimates omitted" }
    : kpi;
}

export const SIMULATION_DISCLOSURE = "Simulation / demo: modeled delivery, ROI, confidence and legacy drill-down metrics are illustrative, not live measurements or reported actuals for the selected company.";

export interface UnverifiedRecordProvenance {
  status: "unverified";
  disclosure: string;
}

export interface VerifiedRecordProvenance {
  status: "verified";
  disclosure: string;
  source: string;
}

export type RecordProvenance = UnverifiedRecordProvenance | VerifiedRecordProvenance;

export const PROFIT_PROVENANCE: UnverifiedRecordProvenance = {
  status: "unverified",
  disclosure: "Unverified recorded profit fields: historical onboarding estimates and curated values cannot be distinguished from these records. No reviewed profit evidence is attached. Preserved values must not be represented as reported actuals.",
};

const PRUDENTIAL_SEGMENT_INCOME_SOURCE = "Prudential Financial, Inc. 2025 Annual Report, printed p.18";
export const ALLIANZ_FY2025_PROFIT_SOURCE_MARKER =
  "Verified Allianz FY2025 segment operating-profit source: FY2024/FY2025 reportable-segment results.";
export const BUPA_GROUP_FY2025_PROFIT_SOURCE_MARKER =
  "Verified Bupa Group FY2025 market-unit underlying-profit source: Bupa Group Annual Report 2025, printed p.15.";

export const CLIMATE_PROVENANCE: UnverifiedRecordProvenance = {
  status: "unverified",
  disclosure: "Unverified recorded climate metrics: source labels alone are not verified evidence. Historical estimates may be present. Preserved values must not be represented as reported actuals.",
};

export function discloseRecordedProfits<T extends { description?: string | null }>(record: T): T & { profitProvenance: RecordProvenance } {
  const description = record.description ?? "";
  if (
    description.includes(PRUDENTIAL_SEGMENT_INCOME_SOURCE)
    && description.includes("adjusted operating income before income taxes")
  ) {
    return {
      ...record,
      profitProvenance: {
        status: "verified",
        disclosure: "Source-backed adjusted operating income before income taxes (non-GAAP), reported by segment in USD millions.",
        source: PRUDENTIAL_SEGMENT_INCOME_SOURCE,
      },
    };
  }
  if (description.includes(ALLIANZ_FY2025_PROFIT_SOURCE_MARKER)) {
    return {
      ...record,
      profitProvenance: {
        status: "verified",
        disclosure: "Source-backed operating profit (loss), reported in EUR millions for FY2024 and FY2025.",
        source: "Allianz Group Annual Report 2025 and FY2025 Financial Supplement, reportable-segment results",
      },
    };
  }
  if (description.includes(BUPA_GROUP_FY2025_PROFIT_SOURCE_MARKER)) {
    return {
      ...record,
      profitProvenance: {
        status: "verified",
        disclosure: "Source-backed underlying profit (non-GAAP), reported by Bupa Group market unit in GBP millions; FY2024 comparative is at constant exchange rates.",
        source: "Bupa Group Annual Report 2025, printed p.15",
      },
    };
  }
  return { ...record, profitProvenance: { ...PROFIT_PROVENANCE } };
}

export function hasExplicitUndisclosedOperatingProfitDisclosure(kpi: {
  name?: string | null;
  status?: string | null;
  source?: string | null;
  value2023?: string | number | null;
  value2024?: string | number | null;
}): boolean {
  const source = (kpi.source ?? "").toLowerCase();
  const unavailable = (value: string | number | null | undefined) =>
    value === "—" || value === "-";
  return (kpi.name ?? "").toLowerCase().includes("operating profit")
    && (kpi.status ?? "").toLowerCase() === "not-disclosed"
    && unavailable(kpi.value2023)
    && unavailable(kpi.value2024)
    && /no separately attributed .*row|no separate .*row/.test(source);
}

export function discloseRecordedClimate<T>(record: T): T & { provenance: UnverifiedRecordProvenance } {
  return { ...record, provenance: { ...CLIMATE_PROVENANCE } };
}

/** Explicit writer markers, not fuzzy company-name or value-based guessing. */
export function isOnboardingSimulation(project: { aiInsight?: string | null }): boolean {
  return !!project.aiInsight && (
    /^AI-generated project for .+ transformation$/.test(project.aiInsight) ||
    project.aiInsight.startsWith("Modeled simulation — not reported actuals.")
  );
}

/** Reads the research-supplied project source label from an explicit onboarding marker. */
export function getProjectSourceLabel(project: { aiInsight?: string | null }): string | null {
  const insight = project.aiInsight ?? "";
  const marker = "Project source label: ";
  const start = insight.indexOf(marker);
  if (start < 0) return null;
  const valueStart = start + marker.length;
  const end = insight.indexOf("; delivery assumptions", valueStart);
  if (end < 0) return null;
  return insight.slice(valueStart, end).trim() || null;
}

/**
 * Project rows do not have a dedicated source column. Treat explicit planning
 * markers as modeled; otherwise keep the row visible but do not imply that it
 * has reviewed source evidence.
 */
export function classifyProjectEvidence(project: {
  description?: string | null;
  aiInsight?: string | null;
}): "modeled" | "unverified" {
  const description = project.description ?? "";
  const aiInsight = project.aiInsight ?? "";
  const explicitlyModeled =
    description.includes("Modeled portfolio initiative;") ||
    description.includes("Proposed planning assumption, not a company-reported initiative.") ||
    isOnboardingSimulation({ aiInsight }) ||
    aiInsight.startsWith("Modeled delivery insight:");
  return explicitlyModeled ? "modeled" : "unverified";
}