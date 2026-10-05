import { useState } from "react";
import { ChevronDown, ChevronRight, TrendingUp } from "lucide-react";
import type { AllianzFinancialScenario } from "@shared/allianzFinancialScenario";
import { scenarioMoney } from "@shared/allianzFinancialScenario";

function percent(value: number) {
  return `${value < 0 ? "−" : ""}${Math.abs(value).toFixed(1)}%`;
}

export function ProjectFinancialScenario({ scenario, savedReference }: { scenario: AllianzFinancialScenario; savedReference?: string | null }) {
  const [driversOpen, setDriversOpen] = useState(true);
  const [detailOpen, setDetailOpen] = useState(false);
  return <section className="rounded-lg border border-blue-200 bg-blue-50/35 p-4" data-testid="project-financial-scenario">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-blue-800">Modeled planning scenario · EUR</p>
        <h3 className="mt-1 flex items-center gap-2 text-base font-semibold text-slate-900"><TrendingUp className="h-4 w-4 text-blue-700" />{scenario.title} · 5-year baseline</h3>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600">{scenario.basis} {scenario.sourceRationale}</p>
      </div>
      {savedReference && <p className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600">Saved ROI reference: <strong>{savedReference}</strong> · retained source value, not current modeled expectation</p>}
    </div>
    <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      {[
        ["5-year modeled ROI", percent(scenario.roiPercent), scenario.roiPercent < 0 ? "text-red-700" : "text-blue-900"],
        ["NPV", scenarioMoney(scenario.npvEuros), scenario.npvEuros < 0 ? "text-red-700" : "text-blue-900"],
        ["Investment", scenarioMoney(scenario.investmentEuros), "text-slate-800"],
        ["Operating cost", `${scenarioMoney(scenario.annualOperatingEuros)} / year`, "text-slate-800"],
        ["Downside / upside", `${percent(scenario.downsideRoiPercent)} / ${percent(scenario.upsideRoiPercent)}`, "text-slate-800"],
        ["Payback", scenario.paybackMonths == null ? "Not reached" : `${(scenario.paybackMonths / 12).toFixed(1)} years`, "text-slate-800"],
      ].map(([label, value, tone]) => <div key={label} className="rounded border border-blue-100 bg-white p-2">
        <dt className="text-[10px] uppercase tracking-wide text-slate-500">{label}</dt><dd className={`mt-1 font-mono text-sm font-semibold ${tone}`}>{value}</dd>
      </div>)}
    </dl>
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-xs">
        <caption className="mb-2 text-left text-xs font-semibold text-slate-700">Annual modeled cashflows · EUR</caption>
        <thead><tr className="border-b border-blue-200 text-[10px] uppercase text-slate-500">{["Year", "Ramp", "Benefits", "Operating", "Net cashflow", "Cumulative"].map((label) => <th key={label} className="px-2 py-1.5 font-medium">{label}</th>)}</tr></thead>
        <tbody>{scenario.years.map((year) => <tr key={year.year} className="border-b border-blue-100 last:border-0">
          <th scope="row" className="px-2 py-1.5 font-medium">Year {year.year}</th><td className="px-2 py-1.5">{(year.ramp * 100).toFixed(0)}%</td>
          <td className="px-2 py-1.5">{scenarioMoney(year.benefitsEuros)}</td><td className="px-2 py-1.5">{scenarioMoney(year.operatingEuros)}</td>
          <td className={`px-2 py-1.5 font-medium ${year.netEuros < 0 ? "text-red-700" : ""}`}>{scenarioMoney(year.netEuros)}</td><td className={`px-2 py-1.5 ${year.cumulativeEuros < 0 ? "text-red-700" : ""}`}>{scenarioMoney(year.cumulativeEuros)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <button type="button" onClick={() => setDriversOpen((v) => !v)} aria-expanded={driversOpen} className="mt-4 flex items-center gap-1 text-xs font-semibold text-blue-900 hover:underline">
      {driversOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}Benefit drivers and inputs
    </button>
    {driversOpen && <div className="mt-2 overflow-x-auto rounded border border-blue-100 bg-white">
      <table className="w-full min-w-[680px] text-left text-xs"><thead><tr className="border-b text-[10px] uppercase text-slate-500">{["Driver", "Volume", "€/unit", "Realization", "Annual benefit", "Validation"].map((label) => <th key={label} className="px-2 py-2 font-medium">{label}</th>)}</tr></thead>
        <tbody>{scenario.drivers.map((driver, index) => <tr key={`${driver.label}-${index}`} className="border-b last:border-0">
          <th scope="row" className="px-2 py-2 font-medium">{driver.label}</th><td className="px-2 py-2">{driver.volume.toLocaleString()} {driver.unit}</td>
          <td className="px-2 py-2">{scenarioMoney(driver.euroPerUnit)}</td><td className="px-2 py-2">{(driver.realization * 100).toFixed(1)}%</td>
          <td className="px-2 py-2 font-medium">{scenarioMoney(driver.annualEuros)}</td><td className="px-2 py-2 text-slate-600">{driver.validation}</td>
        </tr>)}</tbody></table>
      <p className="border-t border-slate-100 px-2 py-2 text-[11px] text-slate-500">Annual driver benefit = volume × euro per unit × realization. Benefits are ramped by the year-specific assumptions above.</p>
    </div>}
    <button type="button" onClick={() => setDetailOpen((v) => !v)} aria-expanded={detailOpen} className="mt-3 flex items-center gap-1 text-xs font-semibold text-blue-900 hover:underline">
      {detailOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}Risks, exclusions and validation
    </button>
    {detailOpen && <div className="mt-2 grid gap-3 rounded border border-blue-100 bg-white p-3 text-xs sm:grid-cols-3">
      <div><h4 className="font-semibold">Risks</h4>{scenario.risks.length ? <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600">{scenario.risks.map((item, i) => <li key={i}>{item}</li>)}</ul> : <p className="mt-1 text-slate-500">None listed.</p>}</div>
      <div><h4 className="font-semibold">Exclusions</h4>{scenario.exclusions.length ? <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600">{scenario.exclusions.map((item, i) => <li key={i}>{item}</li>)}</ul> : <p className="mt-1 text-slate-500">None listed.</p>}</div>
      <div><h4 className="font-semibold">Validation needs</h4><ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600">{scenario.drivers.map((d, i) => <li key={i}>{d.validation}</li>)}</ul></div>
    </div>}
    <p className="mt-3 border-t border-blue-100 pt-2 text-[11px] text-slate-600">Planning model only; not realized returns. Recorded project budget and actual spend are shown separately and are not modified by this scenario.</p>
  </section>;
}