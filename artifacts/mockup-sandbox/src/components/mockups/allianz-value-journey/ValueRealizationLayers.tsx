import { useState } from "react";
import { ArrowRight, GitBranch, Sparkles } from "lucide-react";
import type { AgentDemoFinding } from "./_AgentChangeWorkflow";
import type { PortfolioValueProject } from "./_PortfolioValueOverview";
import type { SourceStreamData } from "./_SourceStreamCard";
import "./ConnectedJourney.css";

type OutcomeMeasure = {
  id: string; objective: string; keyResult: string; kpi: string; baseline: number;
  target: number; current: number; unit: string; owner: string;
};
export type ValueJourneyProject = {
  id: string; name: string; segment: string; stream: string; delivery: string;
  budget?: number; approvedBudget?: number; caseId: string; measures: OutcomeMeasure[];
  wipItems?: number; portfolioVelocity?: number; predictability?: number; okrAchievementPct?: number;
  cycleTimeDays?: number; deliverySuccessPct?: number; flowEfficiencyPct?: number;
  throughputPerWeek?: number; strategicRoiPct?: number;
};
type ValueJourneyCase = {
  id: string; name: string; status: string; segment: string; stream: string;
  investment: number; annualCash: number | null; roi: number | null; payback: number | null;
  projectId?: string; opportunityId?: string; approvedFunding?: number; aiRecommendations?: { id: string; type: string; text: string; rationale: string; impact: string }[];
};
type ValueJourneyOpportunity = { id: string; name: string; status: string };
export type HomeLifecycleRow = {
  id: string; name: string; state: string; segment: string; stream: string;
  value: string; note: string; open: () => void;
};
export type HomeLifecycleStage = {
  id: "opportunities" | "cases" | "projects"; title: string; count: number;
  rows: HomeLifecycleRow[]; onAll: () => void;
};

export function LifecycleFlow({ stages }: { stages: HomeLifecycleStage[] }) {
  return <section className="aj-lifecycle" aria-labelledby="aj-lifecycle-heading">
    <header className="aj-section-top"><div><p className="aj-label">Trace the work as it moves</p><h2 className="aj-section-title" id="aj-lifecycle-heading">Opportunity → Business Case → Project</h2></div>
      <span className="aj-muted">A project appears only after funding approval.</span></header>
    <div className="aj-lifecycle-grid">{stages.map((stage, stageIndex) => {
      const states = [...new Set(stage.rows.map(row => row.state))];
      const visible = stage.rows.slice(0, 3);
      const Record = ({ row }: { row: HomeLifecycleRow }) => <button type="button" className="aj-lifecycle-record" onClick={row.open}>
        <span className="aj-lifecycle-record-head"><strong>{row.name}</strong><span className="aj-flow-state">{row.state}</span></span>
        <span className="aj-lifecycle-record-value">{row.value}</span>
        <span className="aj-lifecycle-record-meta">{row.segment} · {row.stream}</span>
        <span className="aj-lifecycle-record-link">{row.note} <ArrowRight size={12} /></span>
      </button>;
      return <article className={`aj-lifecycle-stage aj-lifecycle-${stage.id}`} key={stage.id}>
        <header><span className="aj-lifecycle-step">0{stageIndex + 1}</span><div><span className="aj-label">{stage.count} records</span><h3>{stage.title}</h3></div>
          <button type="button" className="aj-link" onClick={stage.onAll}>All <ArrowRight size={12} /></button></header>
        <div className="aj-lifecycle-state-list" aria-label={`${stage.title} status counts`}>
          {states.map(state => <span className="aj-flow-state" key={state}>{state}<b>{stage.rows.filter(row => row.state === state).length}</b></span>)}
        </div>
        <div className="aj-lifecycle-records">{visible.map(row => <Record key={row.id} row={row} />)}</div>
        {stage.rows.length > visible.length && <details className="aj-lifecycle-more">
          <summary>Show {stage.rows.length - visible.length} more</summary>
          <div className="aj-lifecycle-records">{stage.rows.slice(visible.length).map(row => <Record key={row.id} row={row} />)}</div>
        </details>}
      </article>;
    })}</div>
  </section>;
}

function metricReading(project: ValueJourneyProject, id: string): number | undefined {
  if (id.includes("wip")) return project.wipItems;
  if (id.includes("velocity")) return project.portfolioVelocity;
  if (id.includes("predictability")) return project.predictability;
  if (id.includes("cycle-time")) return project.cycleTimeDays;
  if (id.includes("success")) return project.deliverySuccessPct;
  if (id.includes("flow")) return project.flowEfficiencyPct;
  if (id.includes("throughput")) return project.throughputPerWeek;
  if (id.includes("roi")) return project.strategicRoiPct;
  if (id.includes("okr")) return project.okrAchievementPct;
  return undefined;
}

export function StreamLineage({ stream, projects, cases, openProject, openCase }: {
  stream: SourceStreamData; projects: ValueJourneyProject[]; cases: ValueJourneyCase[];
  openProject: (id: string) => void; openCase: (id: string) => void;
}) {
  const linked = projects.filter(project => project.stream === stream.name);
  return <div className="aj-vr-stream-proof">
    <p>Each measure below is recalculated from the <strong>{linked.length} linked project record{linked.length === 1 ? "" : "s"}</strong> in this value stream.</p>
    {stream.metrics.length ? stream.metrics.map(metric => {
      const inputs = linked.map(project => ({ project, value: metricReading(project, metric.id) })).filter(row => typeof row.value === "number");
      const summed = metric.id.includes("wip") || metric.id.includes("throughput");
      const calculated = inputs.length ? inputs.reduce((sum, row) => sum + row.value!, 0) / (summed ? 1 : inputs.length) : null;
      const display = calculated === null ? "Not available" : `${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(calculated)}${metric.unit}`;
      return <details className="aj-vr-proof-row" key={metric.id}>
        <summary><span><b>{metric.name}</b><small>{inputs.length} contributing project records</small></span><strong>{display}</strong></summary>
        <div className="aj-vr-proof-detail">
          <p><b>Roll-up</b> · {summed ? "Sum the linked project readings" : "Arithmetic mean of the linked project readings"} — {inputs.length
            ? `${summed ? "" : "("}${inputs.map(row => new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(row.value!)).join(" + ")}${summed ? "" : `) ÷ ${inputs.length}`} = ${display}`
            : "No readings recorded"}.</p>
          {metric.target === null && <p>No target is recorded for this driver; the roll-up does not assign one.</p>}
          <ul>{linked.map(project => {
            const input = metricReading(project, metric.id);
            const linkedCase = cases.find(item => item.id === project.caseId);
            return <li key={`${metric.id}:${project.id}`}><button type="button" className="aj-link" onClick={() => openProject(project.id)}>{project.name}</button>
              <span>{input === undefined ? "Reading not supplied" : `${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(input)}${metric.unit}`}</span>
              {linkedCase && <button type="button" className="aj-link" onClick={() => openCase(linkedCase.id)}>{linkedCase.name}</button>}</li>;
          })}</ul>
        </div>
      </details>;
    }) : <div className="aj-empty">No value-driver measurements are present in the linked project records yet.</div>}
  </div>;
}

export function OutcomePathChart({ project, projects, cases, opportunities, selectedId, onSelect, openProject, openCase, openOpportunity, openStream }: {
  project?: ValueJourneyProject; projects: ValueJourneyProject[]; cases: ValueJourneyCase[]; opportunities: ValueJourneyOpportunity[];
  selectedId: string; onSelect: (id: string) => void; openProject: (id: string) => void;
  openCase: (id: string) => void; openOpportunity: (id: string) => void; openStream: (name: string) => void;
}) {
  const [selectedMeasureId, setSelectedMeasureId] = useState("");
  const measure = project?.measures.find(item => item.id === selectedMeasureId) ?? project?.measures[0];
  const linkedCase = project ? cases.find(item => item.id === project.caseId) : undefined;
  const origin = linkedCase?.opportunityId ? opportunities.find(item => item.id === linkedCase.opportunityId) : undefined;
  const values = measure ? [measure.baseline, measure.current, measure.target] : [];
  const low = values.length ? Math.min(...values) : 0;
  const high = values.length ? Math.max(...values) : 1;
  const x = [70, 328, 586];
  const y = (value: number) => 158 - ((value - low) / Math.max(high - low, 1)) * 112;
  const points = measure ? [measure.baseline, measure.current, measure.target].map((value, index) => `${x[index]},${y(value)}`).join(" ") : "";
  const unit = measure?.unit ?? "";
  return <section className="aj-vr-outcome-chart" aria-labelledby="aj-vr-outcome-heading">
    <header><div><p className="aj-label">Project → approved outcome → value stream</p><h3 id="aj-vr-outcome-heading">Outcome path</h3><p>Latest saved reading against this project's baseline and target. The connecting line is not a dated trend.</p></div>
      <label>Project <select aria-label="Project for outcome path" value={project?.id ?? ""} onChange={event => onSelect(event.target.value)}>{projects.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
    </header>
    {measure ? <>
      {project!.measures.length > 1 && <label className="aj-vr-measure-picker">Outcome measure
        <select aria-label="Outcome measure" value={measure.id} onChange={event => setSelectedMeasureId(event.target.value)}>
          {project!.measures.map(item => <option value={item.id} key={item.id}>{item.kpi}</option>)}
        </select>
      </label>}
      <div className="aj-vr-chart">
        <svg viewBox="0 0 656 220" role="img" aria-label={`${measure.kpi}: baseline ${measure.baseline} ${unit}, current ${measure.current} ${unit}, target ${measure.target} ${unit}`}>
          {[60, 105, 150].map(value => <line key={value} x1="46" x2="610" y1={value} y2={value} className="aj-vr-chart-grid" />)}
          <polyline points={points} className="aj-vr-chart-line" />
          {[measure.baseline, measure.current, measure.target].map((value, index) => <g key={`${index}:${value}`}>
            <circle cx={x[index]} cy={y(value)} r="8" className={`aj-vr-chart-point aj-vr-chart-point-${index}`} />
            <text x={x[index]} y={y(value) - 17} textAnchor="middle" className="aj-vr-chart-value">{new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(value)}{unit}</text>
            <text x={x[index]} y="194" textAnchor="middle" className="aj-vr-chart-label">{["Baseline", "Latest saved", "Target"][index]}</text>
          </g>)}
        </svg>
      </div>
      <div className="aj-vr-outcome-foot"><span><b>{measure.kpi}</b> · {measure.objective}</span><span>Owner · {measure.owner}</span>
        <small>Progress = (current − baseline) ÷ (target − baseline) · source: project outcome record.</small></div>
      <nav className="aj-vr-outcome-lineage" aria-label="Opportunity, Business Case, project, segment and value stream">
        {origin && <><button type="button" onClick={() => openOpportunity(origin.id)}>{origin.name}<small>Opportunity · {origin.status}</small></button><i>→</i></>}
        {!origin && <><span>{linkedCase?.opportunityId ? "Opportunity record unavailable" : "Direct Business Case"}<small>{linkedCase?.opportunityId ? `Linked ID · ${linkedCase.opportunityId}` : "No originating opportunity linked"}</small></span><i>→</i></>}
        {linkedCase ? <><button type="button" onClick={() => openCase(linkedCase.id)}>{linkedCase.name}<small>Business Case · {linkedCase.status}</small></button><i>→</i></> : <span>Business Case link not supplied<i>→</i></span>}
        <button type="button" onClick={() => openProject(project!.id)}>{project!.name}<small>Project · {project!.delivery}</small></button>
        <i>→</i><span>{project!.segment}<small>Business segment</small></span><i>→</i>
        <button type="button" onClick={() => openStream(project!.stream)}>{project!.stream}<small>Value stream</small></button>
      </nav>
    </> : <div className="aj-vr-no-measures">This project has no linked outcome measure yet. Add a KPI with owner, baseline, target and unit before drawing a value trajectory.</div>}
  </section>;
}

export function RollupInspector({ metric, projects, cases, sourceProjects, openCase, openProject, openKpis, onClose }: {
  metric: "annual" | "roi" | "targets" | null; projects: PortfolioValueProject[]; cases: ValueJourneyCase[];
  sourceProjects: ValueJourneyProject[];
  openCase: (id: string) => void; openProject: (id: string) => void; openKpis: () => void; onClose: () => void;
}) {
  if (!metric) return null;
  const annualRows = projects.filter(project => project.annualBenefitPlan !== null);
  const roiRows = projects.filter(project => project.caseRoi !== null);
  const roiInvestment = roiRows.reduce((sum, project) => sum + (project.approvedInvestment ?? 0), 0);
  const outcomeRows = projects.flatMap(project => project.measures.filter(measure => measure.target !== measure.baseline)
    .map(measure => ({ project, measure, progress: (measure.current - measure.baseline) / (measure.target - measure.baseline) * 100 })));
  const roiNumerator = roiRows.reduce((sum, project) => sum + (project.caseRoi ?? 0) * (project.approvedInvestment ?? 0), 0);
  const meanProgress = outcomeRows.length ? outcomeRows.reduce((sum, row) => sum + row.progress, 0) / outcomeRows.length : null;
  const selectedTitle = metric === "annual" ? "Annual benefit plan" : metric === "roi" ? "Weighted case ROI" : "Outcome target progress";
  return <section className="aj-vr-rollup-inspector" aria-labelledby="aj-vr-rollup-heading" aria-live="polite">
    <header><div><p className="aj-label">Rebuild the reported number</p><h3 id="aj-vr-rollup-heading">{selectedTitle}</h3></div>
      <button type="button" className="aj-btn" aria-label="Close value calculation" onClick={onClose}>Close</button></header>
    {metric === "annual" && <div className="aj-vr-rollup-body"><div className="aj-vr-formula">
      <b>Sum of approved, project-linked annual benefit plans</b>
      <code>{annualRows.length ? annualRows.map(item => exactMoney(item.annualBenefitPlan!)).join(" + ") : "No eligible annual benefit plan"} = {annualRows.length ? exactMoney(annualRows.reduce((sum, item) => sum + (item.annualBenefitPlan ?? 0), 0)) : "—"}</code>
      <p>Scope: approved Business Cases with an associated project and a recorded annual benefit estimate. A forecast is not a realized cash benefit or Finance validation.</p>
    </div><div className="aj-vr-source-list">{annualRows.length ? annualRows.map(item => {
      const linkedCase = cases.find(record => record.id === item.businessCaseId);
      return <article key={item.id}><b>{item.name}</b><span>{exactMoney(item.annualBenefitPlan!)} annual plan</span>
        <div><button type="button" className="aj-link" onClick={() => openProject(item.id)}>Project record</button>
          {linkedCase && <button type="button" className="aj-link" onClick={() => openCase(linkedCase.id)}>Business Case: {linkedCase.name}</button>}</div></article>;
    }) : <p>No approved, linked benefit plans are available for this measure.</p>}</div></div>}
    {metric === "roi" && <div className="aj-vr-rollup-body"><div className="aj-vr-formula">
      <b>Investment-weighted Business Case ROI</b>
      <code>Σ (case ROI × recorded investment basis) ÷ Σ recorded investment basis = {roiInvestment ? `${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(roiNumerator / roiInvestment)}%` : "—"} · numerator {exactMoney(roiNumerator)} ÷ denominator {exactMoney(roiInvestment)}</code>
      <p>Only approved, project-linked Business Case estimates enter this calculation. Each row names the amount actually used as its weight. A project budget without recorded approval is not presented as CFO-approved funding; ROI, forecasts and Finance-validated cash stay separate.</p>
    </div><div className="aj-vr-source-list">{roiRows.length ? roiRows.map(item => {
      const linkedCase = cases.find(record => record.id === item.businessCaseId);
      const sourceProject = sourceProjects.find(record => record.id === item.id);
      const basisLabel = sourceProject?.approvedBudget !== undefined ? "approved project budget"
        : linkedCase?.approvedFunding !== undefined ? "CFO-approved funding"
        : sourceProject?.budget !== undefined ? "project budget field · approval source not tagged"
        : linkedCase ? "Business Case investment request · no approved amount recorded" : "basis unavailable";
      return <article key={item.id}><b>{item.name}</b><span>{item.caseRoi}% × {exactMoney(item.approvedInvestment ?? 0)} · {basisLabel}</span>
        <div><button type="button" className="aj-link" onClick={() => openProject(item.id)}>Project record</button>
          {linkedCase && <button type="button" className="aj-link" onClick={() => openCase(linkedCase.id)}>Business Case: {linkedCase.name}</button>}</div></article>;
    }) : <p>No approved linked case ROI records are available.</p>}</div></div>}
    {metric === "targets" && <div className="aj-vr-rollup-body"><div className="aj-vr-formula">
      <b>Mean progress across linked project measures</b>
      <code>Mean (current − baseline) ÷ (target − baseline) · {outcomeRows.length} measures = {meanProgress === null ? "—" : `${meanProgress.toFixed(1)}%`}</code>
      <p>Each project keeps its own unit, baseline, target, accountable owner and data source. Values are not treated as dated trend observations.</p>
      <button type="button" className="aj-link" onClick={openKpis}>Open the KPI register <ArrowRight size={12} /></button>
    </div><div className="aj-vr-source-list">{outcomeRows.length ? outcomeRows.map(({ project, measure, progress }) => {
      const linkedCase = cases.find(record => record.id === project.businessCaseId);
      return <article key={`${project.id}:${measure.id}`}><b>{measure.name} · {project.name}</b>
        <span>Baseline {measure.baseline} → latest {measure.current} → target {measure.target} · {progress.toFixed(1)}% progress</span>
        <div><button type="button" className="aj-link" onClick={() => openProject(project.id)}>Project record</button>
          {linkedCase && <button type="button" className="aj-link" onClick={() => openCase(linkedCase.id)}>Business Case: {linkedCase.name}</button>}</div></article>;
    }) : <p>No project KPI with distinct baseline and target is available.</p>}</div></div>}
  </section>;
}

export function ValueAgentReview({ findings, cases, projects, openProject, openCase, onOpenWorkflow }: {
  findings: AgentDemoFinding[]; cases: ValueJourneyCase[]; projects: ValueJourneyProject[];
  openProject: (id: string) => void; openCase: (id: string) => void; onOpenWorkflow: () => void;
}) {
  const pending = findings.filter(finding => finding.status === "Awaiting human review");
  const recommendations = cases.flatMap(record => (record.aiRecommendations ?? []).map(recommendation => ({ record, recommendation })));
  return <section className="aj-vr-agent-review" aria-labelledby="aj-vr-agent-heading">
    <header><div><p className="aj-label">Traceable analysis · person decides</p><h2 className="aj-section-title" id="aj-vr-agent-heading">Agent insights &amp; recommended follow-up</h2>
      <p>Recommendations stay linked to their record, the observed measure and the rule that raised the finding.</p></div>
      <button type="button" className="aj-btn" onClick={onOpenWorkflow}>Open human review inbox <ArrowRight size={13} /></button></header>
    <div className="aj-vr-agent-grid">
      <section className="aj-vr-agent-events"><h3>Material project changes · {pending.length} awaiting review</h3>
        {findings.length ? findings.slice(0, 4).map(finding => {
          const project = projects.find(record => record.id === finding.projectId);
          return <article className={`aj-vr-agent-event${finding.status === "Awaiting human review" ? " is-pending" : ""}`} key={finding.id}>
            <div className="aj-vr-event-head"><span>{finding.status}</span><small>{finding.source} · {finding.createdAt}</small></div>
            <p>{finding.insight}</p><b>Proposed next step</b><p>{finding.recommendation}</p>
            <ul>{finding.agents.map(agent => <li key={agent.name}><strong>{agent.name}</strong> · {agent.finding}<small>Read: {agent.reads} · Trigger: {agent.rule}</small></li>)}</ul>
            {project && <button type="button" className="aj-link" onClick={() => openProject(project.id)}>Open {project.name} <ArrowRight size={12} /></button>}
          </article>;
        }) : <div className="aj-vr-no-events"><Sparkles size={17} /><b>No material project-change analysis yet.</b>
          <span>A saved KPI change at or above the configured 8 percentage-point threshold creates a cited review. Opening a record alone does not trigger agent analysis.</span>
        </div>}
        <div className="aj-vr-trigger-list"><span><b>Evaluated</b> · committed project-measure change, using its saved baseline and target</span>
          <span><b>Not connected here</b> · external regulatory updates; no source or effective date is ingested</span></div>
      </section>
      <section className="aj-vr-saved-recommendations"><h3>Business Case recommendations · saved assessment</h3>
        {recommendations.slice(0, 4).map(({ record, recommendation }) => <article key={`${record.id}:${recommendation.id}`}>
          <span>{recommendation.type} · linked to {record.name}</span><p>{recommendation.text}</p><small>Reason: {recommendation.rationale}</small>
          <small>Potential effect: {recommendation.impact}</small><button type="button" className="aj-link" onClick={() => openCase(record.id)}>Open case analysis <ArrowRight size={12} /></button>
        </article>)}
        {!recommendations.length && <div className="aj-vr-no-events">No saved Business Case recommendations are recorded.</div>}
        <p className="aj-vr-source-note">Saved assessments are shown separately from newly generated agent findings and Finance-validated benefits.</p>
      </section>
    </div>
  </section>;
}

function money(value: number | null): string {
  if (value === null) return "—";
  return value >= 1_000_000 ? `€${(value / 1_000_000).toFixed(2).replace(/0$/, "").replace(/\.$/, "")}M` : `€${Math.round(value / 1000)}K`;
}
function exactMoney(value: number): string {
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(value);
}
