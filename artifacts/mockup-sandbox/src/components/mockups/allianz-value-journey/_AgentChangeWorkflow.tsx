import { useState } from "react";
import { ArrowRight, BrainCircuit, Check, CirclePlay, GitBranch, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import "./_agent-change-workflow.css";

export type AgentDemoMeasure = {
  id: string;
  kpi: string;
  baseline: number;
  current: number;
  target: number;
  unit: string;
  owner: string;
};

export type AgentDemoProject = {
  id: string;
  name: string;
  owner: string;
  delivery: string;
  measures: AgentDemoMeasure[];
  actions: { id: string; name: string; owner: string; due: string; state: string }[];
};

export type AgentDemoFinding = {
  id: number;
  projectId: string;
  projectName: string;
  projectOwner: string;
  measureId: string;
  measureName: string;
  unit: string;
  baseline: number;
  target: number;
  before: number;
  after: number;
  progressBefore: number;
  progressAfter: number;
  source: "Random scenario event" | "Submitted project measure";
  changePoints: number;
  createdAt: string;
  agents: { name: string; reads: string; finding: string; rule: string }[];
  insight: string;
  recommendation: string;
  material: boolean;
  status: "Awaiting human review" | "Approved" | "Rejected" | "Observed" | "Superseded";
  reviewerNote?: string;
};

type Props = {
  projects: AgentDemoProject[];
  findings: AgentDemoFinding[];
  onSimulate: (projectId: string, measureId: string) => void;
  onDecision: (findingId: number, decision: "Approved" | "Rejected", note: string) => void;
  onReset: () => void;
  onOpenProject: (id: string) => void;
  onOpenRules: () => void;
};

const displayNumber = (value: number, unit: string) =>
  `${Number.isInteger(value) ? value : value.toFixed(1)}${unit ? ` ${unit}` : ""}`;

const agentDefinitions = [
  {
    name: "Value Measurement Agent",
    id: "value-realization",
    reads: "Saved project KPI · baseline · target · measurement owner",
    trigger: "Committed measure changes; investigate only when normalized target progress shifts by at least 8 percentage points.",
    output: "Recalculate target progress, record the observed change and prepare an evidence-linked recommendation.",
    human: "Cannot alter a measure, baseline or Finance-validated value.",
  },
  {
    name: "Delivery Risk Agent",
    id: "pmo-delivery-risk",
    reads: "The same project change · linked Business Case risk · current delivery status · named owner",
    trigger: "Starts after Value Measurement Agent finishes a committed-change check.",
    output: "Correlate project delivery exposure and prepare a follow-up for a person to review.",
    human: "Cannot change delivery status, claim realized value or approve its own proposal.",
  },
  {
    name: "Assigned human reviewer",
    id: "vro-human-review",
    reads: "Finding · applicable rule version · project/action history · reviewer rationale",
    trigger: "Receives a material proposal; records only the human's actual decision.",
    output: "Approval creates a named project follow-up; rejection records the rationale without applying it.",
    human: "The authorized reviewer owns approval or rejection.",
  },
];

function AgentCards() {
  return <div className="ace-agent-grid">
    {agentDefinitions.map((agent, index) => <article className="ace-agent-card" key={agent.id}>
      <div className="ace-agent-top"><span className="ace-agent-icon">{index === 0 ? <Sparkles /> : index === 1 ? <GitBranch /> : <ShieldCheck />}</span><span className="ace-agent-role">{index === 2 ? "HUMAN GATE" : "RULE-GUIDED AGENT"}</span></div>
      <h3>{agent.name}</h3><p className="ace-agent-reads">{agent.reads}</p>
      <div className="ace-agent-field"><span>When it runs</span><p>{agent.trigger}</p></div>
      <div className="ace-agent-field"><span>What it produces</span><p>{agent.output}</p></div>
      <div className="ace-agent-boundary">{agent.human}</div>
      <button type="button" className="ace-rule-link" onClick={() => { document.getElementById("ace-rules")?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>
        Rule &amp; skill binding <ArrowRight size={15} />
      </button>
    </article>)}
  </div>;
}

function SimulationLauncher({ projects, findingCount, onSimulate, onReset }: {
  projects: AgentDemoProject[];
  findingCount: number;
  onSimulate: (projectId: string, measureId: string) => void;
  onReset: () => void;
}) {
  const measurableProjects = projects.filter(project => project.measures.some(measure => measure.target !== measure.baseline));
  const [projectId, setProjectId] = useState(measurableProjects[0]?.id ?? "");
  const [measureId, setMeasureId] = useState(measurableProjects[0]?.measures[0]?.id ?? "");
  const selectedProject = measurableProjects.find(project => project.id === projectId) ?? measurableProjects[0];
  const measure = selectedProject?.measures.find(item => item.id === measureId)
    ?? selectedProject?.measures.find(item => item.target !== item.baseline);

  return <section className="ace-sim-panel">
    <div className="ace-sim-copy"><span className="ace-kicker">COMMIT A MEASURED EVENT</span><h2>Follow one real record through the agent flow</h2>
      <p>Choose a project with a saved baseline and target, then generate one bounded random reading change. It immediately recalculates the value view; agents evaluate only the committed event—not edits while typing.</p>
    </div>
    {selectedProject && measure ? <>
      <div className="ace-sim-fields">
        <label>Project
          <select value={selectedProject.id} onChange={event => { setProjectId(event.target.value); setMeasureId(""); }}>
            {measurableProjects.map(project => <option value={project.id} key={project.id}>{project.name}</option>)}
          </select>
        </label>
        <label>Saved measure
          <select value={measure?.id ?? ""} onChange={event => setMeasureId(event.target.value)}>
            {selectedProject.measures.filter(item => item.target !== item.baseline).map(item => <option value={item.id} key={item.id}>{item.kpi} · {displayNumber(item.current, item.unit)} · baseline {displayNumber(item.baseline, item.unit)} · target {displayNumber(item.target, item.unit)}</option>)}
          </select>
        </label>
        <div className="ace-sim-actions">
          <button type="button" className="ace-primary-button" onClick={() => onSimulate(selectedProject.id, measure.id)}>
            <CirclePlay size={17} /> Generate bounded event
          </button>
          <button type="button" className="ace-secondary-button" disabled={!findingCount} onClick={onReset}>
            <RotateCcw size={16} /> Restore starting readings
          </button>
        </div>
      </div>
      <p className="ace-sim-boundary">Only this preview’s project reading changes. Approvals, follow-up actions and notifications remain traceable here; no company system or AI service is called.</p>
    </> : <div className="ace-empty"><strong>No eligible project measures yet.</strong><span>Enter a distinct saved baseline and target on a linked project before you run this demonstration.</span></div>}
  </section>;
}

function FindingContent({ finding, onOpenProject, onOpenRules }: Pick<Props, "onOpenProject" | "onOpenRules"> & { finding: AgentDemoFinding }) {
  return <>
    <div className="ace-finding-header"><div><span className="ace-kicker">{finding.material ? "MATERIAL CHANGE" : "MEASURE RECORDED"} · {finding.source} · {finding.createdAt}</span><h3>{finding.projectName}</h3></div><span className={`ace-status-pill ace-status-${finding.status === "Awaiting human review" ? "pending" : finding.status === "Approved" ? "approved" : finding.status === "Rejected" ? "rejected" : "observed"}`}>{finding.status}</span></div>
    <p className="ace-finding-insight">{finding.insight}</p>
    <div className="ace-measure-delta"><span><small>Before</small><b>{displayNumber(finding.before, finding.unit)}</b></span><ArrowRight /><span><small>Committed observation</small><b>{displayNumber(finding.after, finding.unit)}</b></span><span><small>Target progress</small><b>{finding.progressBefore.toFixed(1)}% → {finding.progressAfter.toFixed(1)}%</b></span><span><small>Measure owner</small><b>{finding.projectOwner}</b></span></div>
    <div className="ace-agent-transcript">
      {finding.agents.map((agent, index) => <article key={agent.name} className="ace-transcript-step">
        <span className="ace-agent-step-count">{index + 1}</span><div><strong>{agent.name}</strong><p>{agent.finding}</p><small>Reads: {agent.reads}</small></div>
      </article>)}
    </div>
    <div className="ace-recommendation"><Sparkles size={17} /><div><small>Proposed action · rule {finding.agents[0]?.rule}</small><p>{finding.recommendation}</p></div></div>
    <div className="ace-finding-links"><button type="button" className="ace-link-button" onClick={() => onOpenProject(finding.projectId)}>Inspect project <ArrowRight size={14} /></button><button type="button" className="ace-link-button" onClick={onOpenRules}>Review the bound skill &amp; rule <ArrowRight size={14} /></button></div>
  </>;
}

export function AgentReviewControls({ finding, onDecision, onOpenProject, onOpenRules }: {
  finding: AgentDemoFinding;
  onDecision: Props["onDecision"];
  onOpenProject: Props["onOpenProject"];
  onOpenRules: Props["onOpenRules"];
}) {
  const [note, setNote] = useState("");
  if (finding.status !== "Awaiting human review") return null;
  return <div className="ace-inline-review">
    <FindingContent finding={finding} onOpenProject={onOpenProject} onOpenRules={onOpenRules} />
    <label className="ace-rationale">Human decision rationale<textarea minLength={8} value={note} onChange={event => setNote(event.target.value)} placeholder="Why approve this project follow-up or reject it?" /></label>
    <div className="ace-decision-buttons">
      <button type="button" className="ace-primary-button" disabled={note.trim().length < 8} onClick={() => onDecision(finding.id, "Approved", note.trim())}><Check size={16} /> Approve follow-up</button>
      <button type="button" className="ace-reject-button" disabled={note.trim().length < 8} onClick={() => onDecision(finding.id, "Rejected", note.trim())}>Reject proposal</button>
    </div>
  </div>;
}

export function AgentOversightEvidence({ finding, onOpenProject }: {
  finding: AgentDemoFinding;
  onOpenProject: Props["onOpenProject"];
}) {
  return <div className="ace-oversight-evidence">
    <p>{finding.insight}</p>
    <small>Measure · {displayNumber(finding.before, finding.unit)} → {displayNumber(finding.after, finding.unit)} · target progress {finding.progressBefore.toFixed(1)}% → {finding.progressAfter.toFixed(1)}% · owner {finding.projectOwner}</small>
    {finding.reviewerNote && <p><b>Human rationale:</b> {finding.reviewerNote}</p>}
    <button type="button" className="ace-link-button" onClick={() => onOpenProject(finding.projectId)}>Open linked project <ArrowRight size={14} /></button>
  </div>;
}

export function AgentChangeWorkflow(props: Props) {
  return <div className="ace-root">
    <header className="ace-page-heading"><div><span className="ace-kicker">VALUE REALIZATION · COMMITTED EVENTS</span><h1>Value Agents</h1><p>One saved project change. Measure it, check delivery exposure, then ask a person to act. No work runs on every keystroke.</p></div><span className="ace-live-status"><i /> MONITORING SAVED EVENTS</span></header>
    <div className="ace-design-boundary"><BrainCircuit size={18} /><p><strong>Interactive design prototype.</strong> This view demonstrates the event→analysis→human-review chain with local rule-based agents. It does not call or claim production AI, native Claude Skills, shared storage or authenticated reviewers.</p></div>
    <div className="ace-workflow-strip" aria-label="Connected agent workflow">
      {["Committed measure update", "Metrics recalculate", "Value agent checks materiality", "Delivery agent adds context", "Human reviews in Action Inbox"].map((step, index) => <div key={step}><span>{index + 1}</span><b>{step}</b>{index < 4 && <ArrowRight size={15} />}</div>)}
    </div>
    <AgentCards />
    <section id="ace-rules" className="ace-rule-register" aria-labelledby="ace-rule-heading">
      <div><span className="ace-kicker">DESIGN REFERENCE · EXISTING SKILLS LIBRARY</span><h2 id="ace-rule-heading">Rule checks in this demonstration</h2><p>Important: this prototype hardcodes its 8 percentage-point threshold and “Value Realization Contract v1.0” reference. Editing descriptions, rules or version labels in Skills Library does not change executable behavior or this binding. A version-aware policy runtime is still required.</p></div>
      <div className="ace-rule-row"><span className="ace-rule-number">1</span><div><strong>Value Realization Contract <span>v1.0</span></strong><small>On commit: recompute normalized outcome progress. Propose a review only when the current measure moves by at least 8 percentage points from its prior progress.</small></div><button type="button" onClick={props.onOpenRules}>Open Skills Library <ArrowRight size={14} /></button></div>
      <div className="ace-rule-row"><span className="ace-rule-number">2</span><div><strong>Linked project context check <span>Combined prototype check · not independently versioned</span></strong><small>After the measure check: read the linked project's Business Case risk, delivery status and accountable owner before preparing the proposed follow-up.</small></div><button type="button" onClick={props.onOpenRules}>Open Skills Library <ArrowRight size={14} /></button></div>
      <div className="ace-rule-note">The owner comment “agree fileds and proposed changes” does not specify an automatic-write whitelist. Agents propose; the reviewer's approved decision adds a project task. No autonomous changes to targets, baselines, approved case values, financial claims or source systems.</div>
    </section>
    <SimulationLauncher projects={props.projects} findingCount={props.findings.length} onSimulate={props.onSimulate} onReset={props.onReset} />
    <section className="ace-recent"><div className="ace-section-heading"><div><span className="ace-kicker">ONE EVENT RECORD · PROJECT-LINKED</span><h2>Latest agent findings</h2></div><span className="ace-history-count">{props.findings.length} events</span></div>
      {!props.findings.length && <div className="ace-empty">No event has been run. Choose a project and commit one reading above to see the measured data flow.</div>}
      {props.findings.slice(0, 3).map(finding => <article className="ace-recent-row" key={finding.id}>
        <span className={`ace-status-pill ace-status-${finding.status === "Approved" ? "approved" : finding.status === "Rejected" ? "rejected" : finding.status === "Awaiting human review" ? "pending" : "observed"}`}>{finding.status}</span>
        <div><strong>{finding.projectName} · {finding.measureName}</strong><p>{finding.insight}</p><small>{finding.agents.length} rule checks · {finding.createdAt}</small></div>
        <button type="button" className="ace-link-button" onClick={() => props.onOpenProject(finding.projectId)}>Open project <ArrowRight size={14} /></button>
      </article>)}
      <button type="button" className="ace-link-button ace-inbox-link" onClick={() => document.querySelector<HTMLButtonElement>('.aj-nav button[aria-label="Action Inbox"]')?.click()}><ShieldCheck size={15} />Review all recommendations in Action Inbox <ArrowRight size={14} /></button>
    </section>
  </div>;
}
