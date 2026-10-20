import { useState } from "react";
import { Activity, ArrowRight, Plus, X } from "lucide-react";

export type PmoDoraInputs = {
  deploymentsPerWeek: number;
  leadTimeHours: number;
  changeFailureRatePct: number;
  restoreTimeHours: number;
};
export type PmoServiceObservation = {
  id: string;
  name: string;
  tier: string;
  status: string;
  headroomPct: number;
  evidence: string;
};
export type PmoOpsInputs = {
  riskScore?: number;
  sev1?: number;
  sev2?: number;
  blockedGatePct?: number;
  sloBreaches?: number;
  predictedCapacity?: number;
  services: PmoServiceObservation[];
};
export type PmoProject = {
  id: string; caseId: string; name: string; segment: string; stream: string; owner: string; delivery: string; completion: string;
  divisionName?: string; budget?: number; budgetConsumedPct?: number; predictability?: number;
  okrAchievementPct?: number; wipItems?: number; portfolioVelocity?: number; cycleTimeDays?: number;
  flowEfficiencyPct?: number; throughputPerWeek?: number; strategicRoiPct?: number; deliverySuccessPct?: number;
  dora?: PmoDoraInputs; ops?: PmoOpsInputs;
};
type PmoCase = { id: string; name: string; opportunityId?: string };
type PmoOpportunity = { id: string; name: string };
type Props = {
  projects: PmoProject[];
  cases: PmoCase[];
  opportunities: PmoOpportunity[];
  patchProject: (id: string, patch: Partial<PmoProject>) => void;
  openProject: (id: string) => void;
  openCase: (id: string) => void;
  openOpportunity: (id: string) => void;
};
type Tab = "Execution" | "DevOps DORA" | "AIOps";
const average = (values: Array<number | undefined>) => {
  const known = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
};
const compact = (value: number) => new Intl.NumberFormat("en", { style: "currency", currency: "EUR", notation: "compact", maximumFractionDigits: 1 }).format(value);
const percent = (value: number | null) => value === null ? "—" : `${value.toFixed(1)}%`;
const inputNumber = (value: string) => value.trim() === "" ? undefined : Number(value);
const localServiceSeed = (): PmoServiceObservation => ({
  id: `service-${Date.now()}`, name: "", tier: "tier-3", status: "Not assessed", headroomPct: 0, evidence: "",
});

export function PmoWorkspace({ projects, cases, opportunities, patchProject, openProject, openCase, openOpportunity }: Props) {
  const [tab, setTab] = useState<Tab>("Execution");
  const totalBudget = projects.reduce((sum, p) => sum + (p.budget ?? 0), 0);
  const budgetEntries = projects.filter(p => typeof p.budget === "number" && typeof p.budgetConsumedPct === "number");
  const spendCoverage = budgetEntries.reduce((sum, p) => sum + (p.budget ?? 0), 0);
  const weightedSpend = spendCoverage ? budgetEntries.reduce((sum, p) => sum + (p.budget ?? 0) * (p.budgetConsumedPct ?? 0) / 100, 0) / spendCoverage * 100 : null;
  const avgPredictability = average(projects.map(p => p.predictability));
  const avgOkr = average(projects.map(p => p.okrAchievementPct));
  const avgCycle = average(projects.map(p => p.cycleTimeDays));
  const avgFlow = average(projects.map(p => p.flowEfficiencyPct));
  const avgRoi = average(projects.map(p => p.strategicRoiPct));
  const avgSuccess = average(projects.map(p => p.deliverySuccessPct));
  const avgVelocity = average(projects.map(p => p.portfolioVelocity));
  const totalWip = projects.reduce((sum, p) => sum + (p.wipItems ?? 0), 0);
  const throughput = projects.reduce((sum, p) => sum + (p.throughputPerWeek ?? 0), 0);
  const statusCount = (status: string) => projects.filter(p => p.delivery === status).length;
  const knownDora = projects.filter(p => p.dora);
  const deployments = average(knownDora.map(p => p.dora?.deploymentsPerWeek));
  const lead = average(knownDora.map(p => p.dora?.leadTimeHours));
  const failure = average(knownDora.map(p => p.dora?.changeFailureRatePct));
  const restore = average(knownDora.map(p => p.dora?.restoreTimeHours));
  const opsProjects = projects.filter(p => p.ops && (
    [p.ops.riskScore, p.ops.sev1, p.ops.sev2, p.ops.blockedGatePct, p.ops.sloBreaches].some(value => value !== undefined) ||
    p.ops.services.some(service => service.name.trim())
  ));
  const risk = average(opsProjects.map(p => p.ops?.riskScore));
  const gateBlock = average(opsProjects.map(p => p.ops?.blockedGatePct));
  const sev1 = opsProjects.reduce((sum, p) => sum + (p.ops?.sev1 ?? 0), 0);
  const sev2 = opsProjects.reduce((sum, p) => sum + (p.ops?.sev2 ?? 0), 0);
  const sloBreaches = opsProjects.reduce((sum, p) => sum + (p.ops?.sloBreaches ?? 0), 0);
  const observations = projects.flatMap(p => (p.ops?.services ?? []).filter(s => s.name.trim()).map(service => ({ project: p, service })));
  const tightest = observations.length ? observations.reduce((a, b) => a.service.headroomPct <= b.service.headroomPct ? a : b) : null;
  const patchNumber = (p: PmoProject, field: keyof PmoDoraInputs, value: string) => {
    const parsed = inputNumber(value);
    if (parsed === undefined || !p.dora) return;
    patchProject(p.id, { dora: { ...p.dora, [field]: parsed } });
  };
  const patchDeliveryInput = (p: PmoProject, field: keyof Pick<PmoProject, "budget" | "budgetConsumedPct" | "predictability" | "okrAchievementPct" | "wipItems" | "portfolioVelocity" | "cycleTimeDays" | "flowEfficiencyPct" | "throughputPerWeek" | "strategicRoiPct" | "deliverySuccessPct">, value: string) => {
    const parsed = inputNumber(value);
    if (parsed === undefined) return;
    patchProject(p.id, { [field]: parsed } as Partial<PmoProject>);
  };
  const patchOps = (p: PmoProject, patch: Partial<PmoOpsInputs>) => patchProject(p.id, { ops: { ...(p.ops ?? { services: [] }), ...patch } });
  const updateService = (p: PmoProject, id: string, patch: Partial<PmoServiceObservation>) =>
    patchOps(p, { services: (p.ops?.services ?? []).map(service => service.id === id ? { ...service, ...patch } : service) });
  const addOps = (p: PmoProject) => patchOps(p, { services: p.ops?.services ?? [] });
  const addService = (p: PmoProject) => patchOps(p, { services: [...(p.ops?.services ?? []), localServiceSeed()] });
  const removeService = (p: PmoProject, id: string) => patchOps(p, { services: (p.ops?.services ?? []).filter(service => service.id !== id) });
  const lineage = (p: PmoProject) => {
    const c = cases.find(item => item.id === p.caseId);
    const o = c?.opportunityId ? opportunities.find(item => item.id === c.opportunityId) : undefined;
    return <div className="aj-lineage">
      <button className="aj-link" onClick={() => openProject(p.id)}>{p.name}</button><ArrowRight size={12} />
      {c ? <button className="aj-link" onClick={() => openCase(c.id)}>{c.name}</button> : <span>Business Case missing</span>}
      <ArrowRight size={12} />
      {o ? <button className="aj-link" onClick={() => openOpportunity(o.id)}>{o.name}</button> : <span className="aj-muted">Direct Business Case</span>}
    </div>;
  };
  return <>
    <div className="aj-headrow"><div><div className="aj-kicker">Portfolio Management Office · local project inputs</div><h1 className="aj-title">PMO Agent</h1><p className="aj-subtitle">Delivery health, DevOps DORA and service-risk inputs across linked projects. This prototype computes from editable local records; it does not query production systems.</p></div><span className="aj-proto"><i /> Local records only</span></div>
    <div className="aj-tabs" role="tablist" aria-label="PMO views">{(["Execution", "DevOps DORA", "AIOps"] as const).map(value => <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{value}</button>)}</div>
    {tab === "Execution" && <>
      <div className="aj-stat-ribbon">
        <div><span>Projects in view</span><strong>{projects.length}</strong><small>Linked local project records</small></div>
        <div><span>Needs attention</span><strong>{statusCount("At Risk") + statusCount("Critical")}</strong><small>{statusCount("Critical")} critical · {statusCount("At Risk")} at risk</small></div>
        <div><span>Budget baseline</span><strong>{compact(totalBudget)}</strong><small>{budgetEntries.length}/{projects.length} records have budget inputs</small></div>
        <div><span>Weighted budget consumed</span><strong>{percent(weightedSpend)}</strong><small>Weighted by per-project budget</small></div>
        <div><span>Delivery predictability</span><strong>{percent(avgPredictability)}</strong><small>Mean of {projects.filter(p => p.predictability !== undefined).length} project inputs</small></div>
      </div>
      <div className="aj-columns">
        <section className="aj-card"><div className="aj-label">Business outcomes · computed from project inputs</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Key delivery drivers</h2>
          <div className="aj-bridge">
            <div className="aj-bridge-item"><div className="aj-label">OKR achievement</div><strong>{percent(avgOkr)}</strong><small>Mean of available project inputs</small></div>
            <div className="aj-bridge-item"><div className="aj-label">Work in progress</div><strong>{totalWip}</strong><small>Sum of project WIP items</small></div>
            <div className="aj-bridge-item"><div className="aj-label">Portfolio velocity</div><strong>{avgVelocity === null ? "—" : `${avgVelocity.toFixed(0)} pts / PI`}</strong><small>Mean per-project input</small></div>
            <div className="aj-bridge-item"><div className="aj-label">Cycle time</div><strong>{avgCycle === null ? "—" : `${avgCycle.toFixed(1)} days`}</strong><small>Mean per-project input</small></div>
            <div className="aj-bridge-item"><div className="aj-label">Flow efficiency</div><strong>{percent(avgFlow)}</strong><small>Mean per-project input</small></div>
            <div className="aj-bridge-item"><div className="aj-label">Throughput</div><strong>{throughput}</strong><small>Sum of items / week</small></div>
            <div className="aj-bridge-item"><div className="aj-label">Strategic ROI</div><strong>{percent(avgRoi)}</strong><small>Mean planning input, not realized return</small></div>
            <div className="aj-bridge-item"><div className="aj-label">Delivery success</div><strong>{percent(avgSuccess)}</strong><small>Mean per-project input</small></div>
          </div>
          <div className="aj-notice" style={{ marginTop: 14 }}>Sample project inputs are explicit on each record and editable in DevOps DORA / AIOps. Aggregates recompute from the records; no trend series is invented.</div>
        </section>
        <aside className="aj-card"><div className="aj-label">Project health</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Current local status</h2>
          {["On Track", "Planning", "At Risk", "Critical"].map(status => <div className="aj-detail-list" key={status}><p><span>{status}</span><b>{statusCount(status)} projects</b></p></div>)}
          <div className="aj-review-callout"><b>Record lineage preserved</b><p>Open a project, its Business Case, and—where one exists—the originating Opportunity.</p></div>
        </aside>
      </div>
      <section className="aj-card" style={{ marginTop: 14 }}><div className="aj-section-top"><h2 className="aj-section-title">Projects · delivery inputs and record chain</h2><span className="aj-label">Select a project to drill in</span></div>
        {projects.map(p => <article className="aj-project-row" key={p.id}><div><button className="aj-row-title" onClick={() => openProject(p.id)}>{p.name}</button><div className="aj-row-meta">{p.stream} · {p.owner}</div>{lineage(p)}<details className="aj-details"><summary>Edit local delivery inputs</summary><div className="aj-fields">{([
          ["budget", "Project budget · EUR", p.budget], ["budgetConsumedPct", "Budget consumed · %", p.budgetConsumedPct],
          ["predictability", "Predictability · %", p.predictability], ["okrAchievementPct", "OKR achievement · %", p.okrAchievementPct],
          ["wipItems", "WIP items", p.wipItems], ["portfolioVelocity", "Portfolio velocity · pts/PI", p.portfolioVelocity],
          ["cycleTimeDays", "Cycle time · days", p.cycleTimeDays], ["flowEfficiencyPct", "Flow efficiency · %", p.flowEfficiencyPct],
          ["throughputPerWeek", "Throughput · items/week", p.throughputPerWeek], ["strategicRoiPct", "Strategic ROI · %", p.strategicRoiPct],
          ["deliverySuccessPct", "Delivery success · %", p.deliverySuccessPct],
        ] as Array<[keyof Pick<PmoProject, "budget" | "budgetConsumedPct" | "predictability" | "okrAchievementPct" | "wipItems" | "portfolioVelocity" | "cycleTimeDays" | "flowEfficiencyPct" | "throughputPerWeek" | "strategicRoiPct" | "deliverySuccessPct">, string, number | undefined]>).map(([field, label, value]) => <label className="aj-field" key={field}><span>{label}</span><input type="number" min="0" step="0.1" value={value ?? ""} onChange={e => patchDeliveryInput(p, field, e.target.value)} /></label>)}</div></details></div><span className="aj-pill">{p.delivery}</span><span>{p.budget == null ? "Budget not stated" : compact(p.budget)}</span><button className="aj-btn" onClick={() => openProject(p.id)}>Open <ArrowRight /></button></article>)}
      </section>
    </>}
    {tab === "DevOps DORA" && <>
      <div className="aj-notice">DORA aggregates below are derived from explicit project-level sample inputs, not live deployment telemetry. Edit values per project; the average reports how many project records contribute.</div>
      <div className="aj-stat-ribbon" style={{ marginTop: 14 }}>
        <div><span>Deployment frequency</span><strong>{deployments === null ? "—" : `${deployments.toFixed(1)} / week`}</strong><small>{knownDora.length} project records</small></div>
        <div><span>Lead time for changes</span><strong>{lead === null ? "—" : `${lead.toFixed(0)} hours`}</strong><small>Mean entered value</small></div>
        <div><span>Change failure rate</span><strong>{percent(failure)}</strong><small>Mean entered value</small></div>
        <div><span>Time to restore</span><strong>{restore === null ? "—" : `${restore.toFixed(1)} hours`}</strong><small>Mean entered value</small></div>
      </div>
      <section className="aj-card" style={{ marginTop: 14 }}><h2 className="aj-section-title">Project-level DevOps inputs</h2>
        {projects.map(p => <article className="aj-project-row aj-pmo-dora-row" key={p.id}><div><button className="aj-row-title" onClick={() => openProject(p.id)}>{p.name}</button><div className="aj-row-meta">{p.stream}</div>{lineage(p)}</div>
          {p.dora ? <div className="aj-fields"><label className="aj-field"><span>Deployments / week</span><input type="number" min="0" step="0.1" value={p.dora.deploymentsPerWeek} onChange={e => patchNumber(p, "deploymentsPerWeek", e.target.value)} /></label><label className="aj-field"><span>Lead time · hours</span><input type="number" min="0" step="1" value={p.dora.leadTimeHours} onChange={e => patchNumber(p, "leadTimeHours", e.target.value)} /></label><label className="aj-field"><span>Change failure · %</span><input type="number" min="0" max="100" step="0.1" value={p.dora.changeFailureRatePct} onChange={e => patchNumber(p, "changeFailureRatePct", e.target.value)} /></label><label className="aj-field"><span>Restore time · hours</span><input type="number" min="0" step="0.1" value={p.dora.restoreTimeHours} onChange={e => patchNumber(p, "restoreTimeHours", e.target.value)} /></label></div> : <div className="aj-empty">No DORA inputs recorded</div>}
        </article>)}
      </section>
    </>}
    {tab === "AIOps" && <>
      <div className="aj-notice">PMO AIOps is separate from Business Case AIOps. Enter project-linked local service observations below. No monitoring service, live telemetry or provider is connected.</div>
      {opsProjects.length > 0 && <div className="aj-stat-ribbon" style={{ marginTop: 14 }}>
        <div><span>Assessed projects</span><strong>{opsProjects.length}</strong><small>Only records with local inputs</small></div>
        <div><span>Operational risk</span><strong>{risk === null ? "—" : `${risk.toFixed(0)} / 100`}</strong><small>Mean entered risk score</small></div>
        <div><span>Sev-1 / Sev-2</span><strong>{sev1} / {sev2}</strong><small>Entered incident counts</small></div>
        <div><span>Blocked gates</span><strong>{percent(gateBlock)}</strong><small>Mean entered block rate</small></div>
        <div><span>SLO breaches</span><strong>{sloBreaches}</strong><small>Sum of entered service counts</small></div>
      </div>}
      {tightest && <div className="aj-review-callout" style={{ marginTop: 14 }}><b>Tightest linked service input · {tightest.service.name}</b><p>{tightest.service.tier} · {tightest.service.status} · {tightest.service.headroomPct}% headroom · {tightest.service.evidence || "No supporting note supplied."}</p>{lineage(tightest.project)}</div>}
      <section className="aj-card" style={{ marginTop: 14 }}><h2 className="aj-section-title">Project service observations</h2>
        {projects.map(p => <details className="aj-details aj-pmo-ops" key={p.id}><summary>{p.name} · {p.ops ? "inputs recorded" : "no operational input"}</summary><div className="aj-row-meta">{p.stream} · {p.owner}</div>{lineage(p)}
          {!p.ops ? <button className="aj-btn" onClick={() => addOps(p)}><Plus /> Add local AIOps inputs</button> : <>
            <div className="aj-fields aj-record-fields">
              {([
                ["riskScore", "Operational risk · 0–100"], ["sev1", "Sev-1 · last 90 days"], ["sev2", "Sev-2 · last 90 days"],
                ["blockedGatePct", "Blocked gate · %"], ["sloBreaches", "SLO breaches"], ["predictedCapacity", "Predicted capacity · ×"],
              ] as const).map(([key, label]) => <label className="aj-field" key={key}><span>{label}</span><input type="number" min="0" max={key === "riskScore" || key === "blockedGatePct" ? 100 : undefined} step={key === "predictedCapacity" ? "0.01" : "1"} value={p.ops?.[key] ?? ""} onChange={e => patchOps(p, { [key]: inputNumber(e.target.value) })} /></label>)}
            </div>
            <div className="aj-inline-actions"><b className="aj-label">Linked services · local input only</b><button className="aj-link" onClick={() => addService(p)}><Plus size={12} /> Add service</button></div>
            {(p.ops?.services ?? []).map(service => <div className="aj-fields aj-pmo-service" key={service.id}><label className="aj-field"><span>Service name</span><input value={service.name} onChange={e => updateService(p, service.id, { name: e.target.value })} /></label><label className="aj-field"><span>Tier</span><input value={service.tier} onChange={e => updateService(p, service.id, { tier: e.target.value })} /></label><label className="aj-field"><span>Status</span><input value={service.status} onChange={e => updateService(p, service.id, { status: e.target.value })} /></label><label className="aj-field"><span>SLO headroom · %</span><input type="number" min="0" max="100" value={service.headroomPct} onChange={e => updateService(p, service.id, { headroomPct: Number(e.target.value) })} /></label><label className="aj-field aj-wide"><span>Evidence note</span><input value={service.evidence} onChange={e => updateService(p, service.id, { evidence: e.target.value })} /></label><button className="aj-btn aj-btn-danger" aria-label={`Remove ${service.name || "service"} input`} onClick={() => removeService(p, service.id)}><X /> Remove</button></div>)}
          </>}
        </details>)}
      </section>
      {!opsProjects.length && <p className="aj-copy"><Activity size={12} /> No AIOps values are prefilled or inferred. Add a project-local observation only when evidence is available.</p>}
    </>}
  </>;
}
