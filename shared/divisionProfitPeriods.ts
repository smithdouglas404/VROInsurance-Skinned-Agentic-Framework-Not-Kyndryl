export interface DivisionProfitPeriodInput {
  profit2023: number | null | undefined;
  profit2024: number | null | undefined;
  profit2025?: number | null;
  changePercent?: number | null;
  useFY2025Actual?: boolean;
  useReportedChangePercent?: boolean;
}

export interface DivisionProfitPeriods {
  currentYear: 2024 | 2025;
  currentProfit: number | null;
  priorYear: 2023 | 2024;
  priorProfit: number | null;
  changePercent: number | null;
}

export function divisionProfitMetricLabel(source?: string | null): string {
  if (source?.startsWith("Bupa Group Annual Report 2025")) return "underlying profit (non-GAAP), GBP millions";
  if (source?.startsWith("Allianz Group Annual Report 2025")) return "operating profit (loss)";
  if (source?.startsWith("Prudential Financial")) return "adjusted operating income before income taxes (non-GAAP)";
  return "reported profit";
}

export function resolveDivisionProfitPeriods(input: DivisionProfitPeriodInput): DivisionProfitPeriods {
  const useFY2025Actual = input.useFY2025Actual === true && input.profit2025 != null;
  const currentYear = useFY2025Actual ? 2025 : 2024;
  const priorYear = useFY2025Actual ? 2024 : 2023;
  const currentProfit = useFY2025Actual ? input.profit2025! : input.profit2024 ?? null;
  const priorProfit = useFY2025Actual ? input.profit2024 ?? null : input.profit2023 ?? null;
  const changePercent = useFY2025Actual && input.useReportedChangePercent && input.changePercent != null
    ? input.changePercent
    : useFY2025Actual && currentProfit != null && priorProfit != null && priorProfit !== 0
    ? Math.round(((currentProfit - priorProfit) / Math.abs(priorProfit)) * 1000) / 10
    : input.changePercent ?? null;

  return { currentYear, currentProfit, priorYear, priorProfit, changePercent };
}