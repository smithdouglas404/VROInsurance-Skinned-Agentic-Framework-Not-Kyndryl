import type { BlastRadius } from "../../../server/observabilityAgent";
import { useAllianzDemo } from "@/lib/useAllianzDemo";

export function blastPriority(score: number): string {
  if (!Number.isFinite(score) || score < 0 || score > 1) return "Unavailable";
  return score >= 0.6 ? "High" : score >= 0.3 ? "Moderate" : "Low";
}

/** Never surface legacy synthetic user/revenue estimates, including saved incidents. */
export function BlastRadiusSummary({ blast, showAffected = true }: { blast: BlastRadius; showAffected?: boolean }) {
  const allianzDemo = useAllianzDemo();
  const affected = Array.from(new Map(
    blast.affected.filter(node => node.id !== blast.rootServiceId).map(node => [node.id, node]),
  ).values());
  const metrics = [
    ["Downstream services", affected.length],
    ["Direct dependencies", affected.filter(node => node.hops === 1).length],
    ["Tier-0 / tier-1", affected.filter(node => node.tier === "tier-0" || node.tier === "tier-1").length],
  ] as const;
  return (
    <div className="space-y-3" data-testid="blast-radius-summary">
      <div className="rounded-md border border-blue-200 bg-blue-50/60 p-3 text-xs text-slate-700" role="note">
        <p className="font-semibold text-blue-900">{allianzDemo ? "Dependency exposure" : "Modeled dependency exposure"}</p>
        <p className="mt-1 leading-relaxed">Counts come from the recorded service topology—not confirmed outages or affected customer counts.</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {metrics.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-md border p-2 text-center">
            <div className="text-[11px] leading-4 text-slate-500">{label}</div>
            <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{value}</div>
          </div>
        ))}
      </div>
      <dl className="space-y-1 text-xs text-slate-600">
        <div className="flex justify-between gap-3"><dt>Affected users</dt><dd className="font-medium">Not measured</dd></div>
        <div className="flex justify-between gap-3"><dt>Revenue at risk / hour</dt><dd className="font-medium">Not measured</dd></div>
      </dl>
      {showAffected && <>
        <h3 className="pt-1 text-xs font-medium uppercase tracking-wide text-slate-500">{allianzDemo ? "Highest priority" : "Highest modeled priority"}</h3>
        <ul className="space-y-2" data-testid="blast-affected-list">
          {affected.slice(0, 6).map(node => (
            <li key={node.id} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-0.5 text-sm">
              <span className="min-w-0 break-words">{node.name}</span>
              <span className="text-xs text-slate-500">{node.tier} · {node.hops} hop{node.hops === 1 ? "" : "s"} · <span className="font-medium">{blastPriority(node.impactScore)} priority</span></span>
            </li>
          ))}
          {affected.length === 0 && <li className="text-xs text-slate-500">No downstream services in the recorded topology. This does not establish zero business impact.</li>}
        </ul>
        {affected.length > 6 && <p className="text-[11px] text-slate-500">Showing 6 of {affected.length} downstream services. The graph highlights the full set.</p>}
      </>}
      <details className="text-xs text-slate-600">
        <summary className="cursor-pointer font-medium">How to interpret this model</summary>
        <div className="mt-2 space-y-2 leading-relaxed">
          <p>Counts exclude the selected service. Direct dependencies and tier-0/tier-1 services are subsets of the downstream total, not additional services.</p>
          <p>Priority ranks use service tier, dependency criticality and distance along the first discovered path. They are not outage probabilities or percentages of customers affected. Similar inputs produce the same rank.</p>
          <p>High priority: score ≥0.6; moderate: 0.3–&lt;0.6; low: &lt;0.3.{!allianzDemo && " These are illustrative model bands, not measured severity."}</p>
          <p>No verified user or revenue data is connected to this calculation. Summing assumed values for services could count the same customers or revenue repeatedly, so no financial or user total is shown.</p>
        </div>
      </details>
    </div>
  );
}