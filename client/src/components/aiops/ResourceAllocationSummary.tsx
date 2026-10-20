import { useAllianzDemo } from "@/lib/useAllianzDemo";
import type { AiopsResourceAllocation } from '@shared/schema';
import { formatCompactCurrency } from "@shared/compactCurrency";

export function formatAllocationUsd(value: number): string {
  return Number.isFinite(value)
    ? formatCompactCurrency(value, "USD", "en-US")
    : 'Unavailable';
}

function SummaryMetric({ label, value, detail, tone = 'neutral' }: {
  label: string; value: string; detail?: string; tone?: 'neutral' | 'green' | 'amber';
}) {
  const colors = tone === 'green' ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800'
    : tone === 'amber' ? 'border-amber-200 bg-amber-50/50 text-amber-900'
    : 'border-slate-200 bg-slate-50 text-slate-800';
  return (
    <div className={`rounded-md border p-3 min-w-0 ${colors}`}>
      <div className="text-xs font-medium">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums">{value}</div>
      {detail && <p className="mt-1 text-[11px] leading-relaxed">{detail}</p>}
    </div>
  );
}

export function ResourceAllocationSummary({ data }: { data: AiopsResourceAllocation }) {
  const allianzDemo = useAllianzDemo();
  const { totals } = data;
  const net = totals.netMonthlySavingsUsd;
  const count = totals.optimal + totals.underProvisioned + totals.overProvisioned;
  return (
    <div className="space-y-4" data-testid="resource-allocation-summary">
      {!allianzDemo && <div className="rounded-md border border-blue-200 bg-blue-50/60 p-3 text-xs text-slate-700" role="note">
        <p className="font-semibold text-blue-900">Simulated capacity scenario — not live telemetry</p>
        <p className="mt-1 leading-relaxed">
          Service names come from this company’s catalog. Utilization, environment profiles, costs and team trends
          are illustrative—not measured infrastructure usage, cloud bills or realized savings.
        </p>
        <details className="mt-2">
          <summary className="cursor-pointer font-medium">How this scenario is calculated</summary>
          <p className="mt-2 leading-relaxed">{data.provenance?.description ?? 'Scenario methodology is unavailable. Refresh to load the latest response.'}</p>
          <p className="mt-2 leading-relaxed">
            Scale-up: modeled CPU ≥80% or memory ≥85%. Scale-down in production: CPU &lt;25% and memory &lt;30%,
            or CPU &lt;15%, unless a scale-up threshold is met. Other services remain within modeled thresholds.
            These thresholds are scenario assumptions, not verified sizing recommendations.
          </p>
        </details>
      </div>}
      {!data.empty && <>
        <p className="text-xs font-medium text-slate-600">{count} services · {allianzDemo ? "production profile" : "production scenario only"}</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <SummaryMetric label={allianzDemo ? "Within thresholds" : "Within modeled thresholds"} value={String(totals.optimal)} />
          <SummaryMetric label="Scale-up candidates" value={String(totals.underProvisioned)} tone={totals.underProvisioned > 0 ? 'amber' : 'neutral'} />
          <SummaryMetric label="Scale-down candidates" value={String(totals.overProvisioned)} />
        </div>
        <div>
          <h3 className="mb-2 text-xs font-semibold text-slate-600">{allianzDemo ? "Estimated monthly cost impact · USD · production" : "Illustrative monthly cost impact · USD · production only"}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SummaryMetric label="Potential downsizing savings" value={formatAllocationUsd(totals.estimatedMonthlySavingsUsd)}
              tone={totals.estimatedMonthlySavingsUsd > 0 ? 'green' : 'neutral'}
              detail={totals.overProvisioned === 0 ? 'No downsizing candidates in this scenario.' : 'Gross savings before capacity additions.'} />
            <SummaryMetric label="Additional capacity cost" value={formatAllocationUsd(totals.additionalMonthlyCostUsd)}
              tone={totals.additionalMonthlyCostUsd > 0 ? 'amber' : 'neutral'}
              detail="Estimated spend for scale-up candidates." />
            <SummaryMetric label={net < 0 ? 'Net added cost' : net > 0 ? 'Net savings' : 'Net cost change'}
              value={formatAllocationUsd(Math.abs(net))}
              tone={net < 0 ? 'amber' : net > 0 ? 'green' : 'neutral'}
              detail="Downsizing savings minus additional capacity cost." />
          </div>
        </div>
      </>}
    </div>
  );
}