import type { ValueOperationsState } from "@shared/valueOperations";

export function ValueMonitoringHistory({ state, caseId }: { state: ValueOperationsState; caseId: string }) {
  const baselines = state.baselines.filter(item => item.caseId === caseId);
  const reviews = state.reviews.filter(item => item.caseId === caseId && item.decisions.length);
  return <details className="mt-4 rounded-lg border border-[#dce7dc] px-3 py-2.5 text-xs text-[#64766b]">
    <summary className="cursor-pointer font-semibold">Baseline and decision history · {baselines.length} baseline versions · {reviews.length} reviewed actions</summary>
    <div className="mt-3 space-y-3">
      {baselines.map((baseline, index) => <details key={baseline.decisionId} className="rounded border border-[#dce7dc] p-3">
        <summary className="cursor-pointer">{index === 0 ? "Original approved baseline" : `Approved amendment ${index}`} · {new Date(baseline.at).toLocaleString()} · {baseline.actor}</summary>
        <p className="mt-2">Decision: {baseline.decisionId}</p>
        {baseline.intake.measures.map(measure => <p key={measure.id} className="mt-1">{measure.kpi}: baseline {measure.baseline} → target {measure.target} {measure.unit} · {measure.period}</p>)}
        <details className="mt-2"><summary className="cursor-pointer">Frozen decision inputs</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words">{JSON.stringify(baseline.intake, null, 2)}</pre></details>
      </details>)}
      {reviews.map(review => <details key={review.id} className="rounded border border-[#dce7dc] p-3">
        <summary className="cursor-pointer">{review.title} · {review.status}</summary>
        <p className="mt-2">{review.notes}</p>
        {review.decisions.map(decision => <p key={decision.id} className="mt-2"><b>{decision.decision}</b> · {decision.actor} ({decision.role}) · {new Date(decision.at).toLocaleString()}<br />{decision.reason}</p>)}
        <details className="mt-2"><summary className="cursor-pointer">Frozen request and proposed changes</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words">{JSON.stringify({ snapshot: review.snapshot, payload: review.payload, sourceEventId: review.sourceEventId }, null, 2)}</pre></details>
      </details>)}
    </div>
  </details>;
}
