export interface DivisionFinancialKpi {
  name?: string | null;
  value2023?: string | number | null;
  value2024?: string | number | null;
  unit?: string | null;
  status?: string | null;
  source?: string | null;
}

export interface ReportedAustraliaProfitSubset {
  priorYear: 2024;
  priorProfit: number;
  currentYear: 2025;
  currentProfit: number;
  unit: "EUR mn";
  source: string;
  sourceUrl: string | null;
}

function finiteAmount(value: string | number | null | undefined): number | null {
  if (value == null || value === "—" || value === "-") return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

/**
 * Select only the explicitly reported Australia-only P&C row. Its legacy
 * value2023/value2024 columns hold FY2024/FY2025 respectively; they must never
 * be promoted into the Asia-Pacific division's aggregate profit fields.
 */
export function getReportedAustraliaProfitSubset(
  rows: readonly DivisionFinancialKpi[],
): ReportedAustraliaProfitSubset | null {
  const row = rows.find((candidate) =>
    candidate.name === "Australia-only operating profit (APAC subset; not a regional total)"
    && candidate.status === "reported"
    && candidate.unit === "EUR mn"
    && candidate.source?.includes("Australia only; not an Asia-Pacific aggregate.")
    && candidate.source.includes("FY2024/FY2025"),
  );
  if (!row?.source) return null;

  const priorProfit = finiteAmount(row.value2023);
  const currentProfit = finiteAmount(row.value2024);
  if (priorProfit == null || currentProfit == null) return null;

  const sourceUrl = row.source.match(/https?:\/\/[^\s;]+/)?.[0] ?? null;
  return {
    priorYear: 2024,
    priorProfit,
    currentYear: 2025,
    currentProfit,
    unit: "EUR mn",
    source: row.source,
    sourceUrl,
  };
}