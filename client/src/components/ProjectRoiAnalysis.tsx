import { TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRoiPercent, type buildProjectRoi } from "@shared/projectRoi";
import type { PacificLifeReturnModel } from "@shared/pacificLifeProjectReturns";
import { formatCompactCurrency } from "@shared/compactCurrency";

type ProjectRoiAnalysisProps = {
  roi: ReturnType<typeof buildProjectRoi>;
  model?: PacificLifeReturnModel | null;
};

function formatMillions(value: number, signed = false) {
  const formatted = formatCompactCurrency(value * 1_000_000, "USD");
  return signed && value > 0 ? `+${formatted}` : formatted;
}

export function ProjectRoiAnalysis({ roi, model }: ProjectRoiAnalysisProps) {
  if (model) {
    return (
      <Card data-testid="project-roi-analysis">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-purple-600" /> ROI Analysis
              </CardTitle>
              <p className="mt-1 text-xs text-slate-500">
                Illustrative modeled planning estimate · not company-reported
              </p>
            </div>
            <span className="rounded-full bg-purple-50 px-2.5 py-1 text-xs font-medium text-purple-700">
              {model.horizonYears}-year horizon
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-purple-50 p-4 text-center">
              <p className="text-xs text-slate-600">Modeled ROI</p>
              <p className="mt-1 text-2xl font-bold text-purple-700" data-testid="project-expected-roi">
                {formatRoiPercent(model.roiPercent)}
              </p>
              <p className="mt-1 text-xs text-purple-600">Over {model.horizonYears} years</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-4 text-center">
              <p className="text-xs text-slate-500">Modeled IRR</p>
              <p className="mt-1 text-xl font-bold text-slate-900" data-testid="project-irr">
                {formatRoiPercent(model.irrPercent)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Annualized cash-flow return</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-4 text-center">
              <p className="text-xs text-slate-500">Modeled Payback</p>
              <p className="mt-1 text-xl font-bold text-slate-900" data-testid="project-payback">
                {model.paybackMonths === null ? "Beyond horizon" : `${Number(model.paybackMonths.toFixed(1))} months`}
              </p>
              <p className="mt-1 text-xs text-slate-500">Cumulative cash flow</p>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-slate-900">Benefit assumptions</h4>
            <div className="mt-2 divide-y rounded-lg border border-slate-200">
              {model.benefitDrivers.map((driver) => (
                <div key={driver.label} className="grid gap-1 p-3 sm:grid-cols-[1fr_auto] sm:gap-x-4">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{driver.label}</p>
                    <p className="text-xs leading-relaxed text-slate-500">{driver.assumption}</p>
                  </div>
                  <p className="text-sm font-semibold text-emerald-700 sm:text-right">
                    {formatMillions(driver.annualBenefitMillions)}/yr
                  </p>
                </div>
              ))}
              <div className="grid gap-1 bg-slate-50 p-3 sm:grid-cols-[1fr_auto]">
                <p className="text-sm font-medium text-slate-700">Annual operating cost</p>
                <p className="text-sm font-semibold text-slate-800 sm:text-right">
                  {formatMillions(model.annualOperatingCostMillions)}/yr
                </p>
              </div>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h4 className="text-sm font-semibold text-slate-900">Modeled annual cash flow</h4>
              <p className="text-xs text-slate-500">
                Year 0 investment: {formatMillions(model.initialInvestmentMillions)}
              </p>
            </div>
            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[520px] text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Planning year</th>
                    {model.annualCashFlowsMillions.map((_, index) => (
                      <th key={index} className="px-3 py-2 text-right font-medium">Year {index + 1}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t">
                    <td className="px-3 py-2 text-xs text-slate-500">Benefit ramp</td>
                    {model.annualCashFlowsMillions.map((_, index) => (
                      <td key={index} className="px-3 py-2 text-right text-slate-600">
                        {formatRoiPercent(model.ramp[index] == null ? null : model.ramp[index] * 100)}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-t">
                    <td className="px-3 py-2 text-xs text-slate-500">Net cash flow</td>
                    {model.annualCashFlowsMillions.map((cashFlow, index) => (
                      <td
                        key={index}
                        className={`px-3 py-2 text-right font-semibold ${cashFlow >= 0 ? "text-emerald-700" : "text-red-700"}`}
                      >
                        {formatMillions(cashFlow, true)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border p-3">
              <p className="text-xs text-slate-500">Total benefits</p>
              <p className="mt-1 font-semibold text-slate-900">{formatMillions(model.totalBenefitsMillions)}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-slate-500">All-in costs</p>
              <p className="mt-1 font-semibold text-slate-900">{formatMillions(model.totalCostsMillions)}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-slate-500">NPV at {model.discountRatePercent}%</p>
              <p className="mt-1 font-semibold text-slate-900">{formatMillions(model.npvMillions, true)}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-slate-500">Scenario range</p>
              <p className="mt-1 font-semibold text-slate-900">
                {formatRoiPercent(model.downsideRoiPercent)} to {formatRoiPercent(model.upsideRoiPercent)}
              </p>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-purple-100 bg-purple-50/60 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-purple-800">Strategic rationale</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">{model.strategicRationale}</p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Validation needed</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">{model.validationNeeded}</p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            <p className="font-medium text-slate-800">Basis and limitations</p>
            <p className="mt-1">
              Illustrative, pre-tax nominal USD millions with no terminal value. The full investment is incurred
              at year 0; annual cash flows exclude that initial outlay. ROI is (total {model.horizonYears}-year
              benefits − total {model.horizonYears}-year costs) ÷ total costs.
            </p>
            <p className="mt-2">
              Downside assumes benefits −25% and investment and operating costs +15%. Upside assumes benefits
              +20% with costs unchanged. These planning assumptions require validation and are not realized or
              company-reported returns.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid="project-roi-analysis">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-purple-600" /> ROI Analysis
        </CardTitle>
        <p className="text-xs text-slate-500">Project planning estimates · not realized returns</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg bg-purple-50 p-4 text-center">
          <p className="text-sm text-gray-600">Expected ROI</p>
          <p className="text-2xl font-bold text-purple-700" data-testid="project-expected-roi">
            {formatRoiPercent(roi.expectedPercent)}
          </p>
          <p className="mt-1 text-xs text-purple-600">Recorded project forecast</p>
          {roi.expectedStatement && <p className="mt-2 text-xs text-slate-600">{roi.expectedStatement}</p>}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-lg bg-gray-50 p-3 text-center">
            <p className="text-xs text-gray-500">Projected IRR</p>
            <p className="mt-1 text-xl font-bold" data-testid="project-irr">{formatRoiPercent(roi.irrPercent)}</p>
            <p className="mt-1 text-xs text-gray-500">Annualized cash-flow return</p>
          </div>
          <div className="rounded-lg bg-gray-50 p-3 text-center">
            <p className="text-xs text-gray-500">Estimated Payback</p>
            <p className="mt-1 text-xl font-bold" data-testid="project-payback">{roi.paybackMonths ?? "Awaiting entry"}</p>
            {roi.paybackMonths !== null && <p className="mt-1 text-xs text-gray-500">months</p>}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
          <p className="font-medium text-slate-800">Basis and limitations</p>
          <p className="mt-1">Expected ROI comes from this project's record; IRR and payback come from its own financial model. ROI and IRR measure different things and are not interchangeable.</p>
          <p className="mt-2">The ROI horizon, supporting cash-flow assumptions and confidence assessment are not provided here. These estimates are not independently validated or company-reported results.</p>
        </div>
      </CardContent>
    </Card>
  );
}