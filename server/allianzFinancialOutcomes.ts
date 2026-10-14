import type { BusinessOutcomeCard, BusinessOutcomeRow } from "../shared/businessOutcomes";
import { scenarioMoney as money, type AllianzFinancialScenario } from "../shared/allianzFinancialScenario";
const pct = (n: number) => `${n.toFixed(1)}%`;
const median = (ns: number[]) => { const v = [...ns].sort((a, b) => a - b); const i = Math.floor(v.length / 2); return v.length % 2 ? v[i] : (v[i - 1] + v[i]) / 2; };
function driverRows(m: AllianzFinancialScenario): BusinessOutcomeRow[] {
  return m.drivers.map((d, i) => ({
    id: `${m.projectId}-driver-${i}`, title: d.label, value: money(d.annualEuros),
    calculation: {
      formula: "Eligible annual workload × avoidable paid unit cost × realization = annual modeled gross benefit",
      substitution: `${d.volume.toLocaleString()} × ${money(d.euroPerUnit)} × ${pct(d.realization * 100)} = ${money(d.annualEuros)}`,
      inputs: [{ label: "Workload assumption", value: `${d.volume.toLocaleString()} ${d.unit}` }, { label: "Unit cost assumption", value: money(d.euroPerUnit) }, { label: "Cash realization assumption", value: pct(d.realization * 100) }, { label: "Validation", value: d.validation }],
    },
  }));
}
export function allianzFinancialCards(models: AllianzFinancialScenario[]): BusinessOutcomeCard[] | null {
  if (!models.length) return null;
  const roiRows: BusinessOutcomeRow[] = models.map(m => ({
    id: m.projectId, title: m.title, value: pct(m.roiPercent),
    href: `/project/${encodeURIComponent(m.projectId)}?tab=financials`,
    source: { label: "Modeled 5-year financial case · inspect inputs and scope", href: `/project/${encodeURIComponent(m.projectId)}?tab=financials` },
    comparison: {
      period: "Five-year EUR review scenario, not annualized",
      baseline: "0% net ROI = break-even", target: "Approved investment hurdle not established",
      current: `${pct(m.roiPercent)} modeled ROI; ${money(m.netBenefitEuros)} modeled net benefit`,
      variance: `${pct(m.roiPercent).replace("%", " pp")} vs break-even; not performance against an approved target`,
      varianceTone: m.roiPercent < 0 ? "negative" : "positive",
      note: "Original budgets and saved expected-ROI references remain unchanged. This is a calculated scenario, not realized performance.",
    },
    calculation: {
      formula: "(Five-year benefits − initial investment − five-year operating cost) ÷ total cost × 100",
      substitution: `(${money(m.totalBenefitsEuros)} − ${money(m.totalCostsEuros)}) ÷ ${money(m.totalCostsEuros)} × 100 = ${pct(m.roiPercent)}`,
      inputs: [
        { label: "Investment basis", value: m.basis },
        { label: "Initial investment", value: money(m.investmentEuros) },
        { label: "Annual operating cost", value: money(m.annualOperatingEuros) },
        { label: "Five-year benefit", value: money(m.totalBenefitsEuros) },
        { label: "NPV at 8% assumed discount rate", value: money(m.npvEuros) },
        { label: "Payback", value: m.paybackMonths === null ? "Not reached in five years" : `${m.paybackMonths.toFixed(1)} months` },
        { label: "Downside / upside sensitivity", value: `${pct(m.downsideRoiPercent)} / ${pct(m.upsideRoiPercent)}` },
      ],
    },
    children: [...driverRows(m), ...m.years.map(y => ({
      id: `${m.projectId}-year-${y.year}`, title: `Year ${y.year} modeled cash flow`, value: money(y.netEuros),
      calculation: {
        formula: "Annual gross benefit × rollout ramp − annual operating cost",
        substitution: `${money(m.annualGrossEuros)} × ${pct(y.ramp * 100)} − ${money(y.operatingEuros)} = ${money(y.netEuros)}`,
        inputs: [{ label: "Cumulative net after initial investment", value: money(y.cumulativeEuros) }],
      },
    }))],
  }));
  return [{
    id: "business-return", title: "Investment Return", value: pct(median(models.map(m => m.roiPercent))),
    valueLabel: "median modeled 5-year ROI", breakdown: [
      { label: "Calculated planning cases", value: String(models.length) },
      { label: "Below break-even", value: String(models.filter(m => m.roiPercent < 0).length), tone: "warning" },
    ],
    detail: "Project-specific five-year review scenarios calculated from explicit workload, unit cost, cash realization, investment, operating cost and rollout assumptions. These are not actual returns or approved forecasts; individual benefit pools must not be summed without overlap validation.",
    actionLabel: "View return calculations", rows: roiRows,
  }, {
    id: "business-benefits", title: "Benefits Realization",
    value: pct(median(models.map(m => m.ramp[0] * 100))), valueLabel: "median planned first-year capture",
    breakdown: [{ label: "Independent planning cases", value: String(models.length) }],
    detail: "First-year rollout assumptions for individual financial cases, not benefit-realization actuals. No additive portfolio benefit total is claimed.",
    actionLabel: "View benefit assumptions",
    rows: models.map(m => ({
      id: m.projectId, title: m.title, value: money(m.years[0].benefitsEuros),
      href: `/project/${encodeURIComponent(m.projectId)}?tab=financials`,
      source: { label: "Year 1 modeled benefit · synthetic scenario; realization tracked separately" },
      calculation: {
        formula: "Annual modeled gross benefit × Year 1 ramp",
        substitution: `${money(m.annualGrossEuros)} × ${pct(m.ramp[0] * 100)} = ${money(m.years[0].benefitsEuros)}`,
        inputs: [{ label: "First-year operating cost", value: money(m.annualOperatingEuros) }, { label: "Benefit scope", value: m.drivers[0].label }],
      },
      children: driverRows(m),
    })),
  }];
}