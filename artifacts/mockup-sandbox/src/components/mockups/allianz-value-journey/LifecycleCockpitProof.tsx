import { useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowRight, Bell, ChevronDown, ChevronRight,
  CircleHelp, ClipboardCheck, FileCheck2, Filter, FolderKanban, Gauge,
  GitBranch, Lightbulb, Search, ShieldCheck, Sparkles, Target, X,
} from "lucide-react";
import "./LifecycleCockpitProof.css";

type StageKey = "opportunity" | "case" | "project";
type StageRecord = { id: string; name: string; status: string; segment: string; stream: string; summary: string; type: StageKey };

const records: StageRecord[] = [
  { id: "opp-climate-alerts", name: "Climate adaptation customer prevention alerts", status: "GO · baseline", segment: "Property & Casualty", stream: "Climate & Resilience Risk Platform", summary: "€15.0m investment ask · historical lineage only; reviewer history not supplied", type: "opportunity" },
  { id: "opp-claims", name: "Claims intake triage", status: "Assessment", segment: "Property & Casualty", stream: "Property-Casualty Claims-to-Settlement", summary: "€420k investment ask · privacy review and severity-routing test remain open", type: "opportunity" },
  { id: "bc-policy", name: "Policy Amendment Automation", status: "Approved · v3", segment: "Commercial & Specialty", stream: "Policy servicing", summary: "€640k investment · 178% case ROI estimate · €1.782m annual cash-converted plan", type: "case" },
  { id: "bc-broker", name: "Broker onboarding platform", status: "Approved · baseline", segment: "Commercial & Specialty", stream: "Digital distribution", summary: "€1.25m investment · €620k annual benefit plan · project linked", type: "case" },
  { id: "bc-resilience", name: "Commercial property resilience", status: "Draft", segment: "Commercial & Specialty", stream: "Resilient underwriting", summary: "€2.4m investment · outcome measures and return not yet stated", type: "case" },
  { id: "bc-claims", name: "Claims intake triage", status: "Executive review", segment: "Property & Casualty", stream: "Property-Casualty Claims-to-Settlement", summary: "€420k investment · CFO funding is a separate human decision", type: "case" },
  { id: "pr-policy", name: "Policy Amendment Automation", status: "Measure & extend", segment: "Commercial & Specialty", stream: "Policy servicing", summary: "Digital self-service share 46% · target 55% · source: project outcome record", type: "project" },
  { id: "pr-broker", name: "Broker onboarding platform", status: "Regional rollout", segment: "Commercial & Specialty", stream: "Digital distribution", summary: "Onboarding completion 69% · target 78% · source: project outcome record", type: "project" },
  { id: "pr-climate-esg", name: "Western & Southern ESG & Compliance Modernization", status: "Planning", segment: "Property & Casualty", stream: "Climate & Resilience Risk Platform", summary: "€50.0m project budget · 68% delivery predictability · no benefit realization stated", type: "project" },
];

const streams = [
  { name: "Policy servicing", purpose: "Resolve policy servicing needs with less customer and handler effort.", cases: ["Policy Amendment Automation"], projects: ["Policy Amendment Automation"] },
  { name: "Property-Casualty Claims-to-Settlement", purpose: "Move eligible claims toward settlement with less avoidable effort and clear decision controls.", cases: ["Claims intake triage"], projects: ["Claims intake triage", "P&C Claims Platform Modernization", "Digital First Notice of Loss and Intake"] },
  { name: "Climate & Resilience Risk Platform", purpose: "Reduce climate exposure and improve customer resilience through prevention and risk insight.", cases: ["Climate adaptation customer prevention alerts"], projects: ["Western & Southern ESG & Compliance Modernization", "Climate adaptation customer prevention alerts"] },
];

const navItems = [
  { name: "Value Realization overview", icon: Gauge },
  { name: "Opportunities", icon: Lightbulb, count: "3" },
  { name: "Business Cases", icon: FileCheck2, count: "20" },
  { name: "Explore portfolio", icon: FolderKanban },
  { name: "KPIs", icon: Target },
  { name: "Program Management", icon: Activity },
];
export function LifecycleCockpitProof() {
  const [activeNav, setActiveNav] = useState("Value Realization overview");
  const [stage, setStage] = useState<StageKey>("case");
  const [selectedId, setSelectedId] = useState("bc-policy");
  const [metric, setMetric] = useState<string | null>(null);
  const [streamExpanded, setStreamExpanded] = useState<string | null>(null);
  const [filter, setFilter] = useState("All records");
  const [inboxOpen, setInboxOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = records.find(row => row.id === selectedId) ?? records[2]!;
  const stageRecords = useMemo(() => {
    const relevant = records.filter(row => row.type === stage);
    const filtered = filter === "All records" ? relevant : relevant.filter(row => row.id === selectedId);
    return filtered.filter(row => row.name.toLowerCase().includes(query.toLowerCase()));
  }, [filter, query, selectedId, stage]);
  const stageLabel = stage === "opportunity" ? "Opportunity" : stage === "case" ? "Business Case" : stage === "project" ? "Project" : "Business segment";
  const stageCounts = { opportunity: 3, case: 20, project: 16 };
  const metricCopy: Record<string, { title: string; value: string; formula: string; source: string[]; note: string }> = {
    capacity: { title: "Capacity forecast", value: "€2.97m", formula: "€1.80m self-service + €1.53m assisted handling − €0.36m run cost = €2.97m", source: ["Policy Amendment Automation · annual self-service value: €1.80m", "Policy Amendment Automation · annual assisted-handling value: €1.53m", "Policy Amendment Automation · annual run cost: €0.36m"], note: "Modeled operating capacity forecast; not cash realized or Finance-validated." },
    cash: { title: "Cash-converted plan", value: "€1.782m", formula: "€2.97m modeled capacity × 60% conversion assumption = €1.782m annual plan", source: ["Policy Amendment Automation · conversion assumption: 60%", "Approved Business Case annual cash plan: €1.782m"], note: "Planning estimate only. Conversion assumption is not evidence of cash realization." },
    roi: { title: "Business Case ROI estimate", value: "178%", formula: "ROI = (estimated benefit − investment) ÷ investment × 100 = 178% · recorded case estimate; full benefit inputs are not supplied", source: ["Policy Amendment Automation · Business Case investment request: €640k", "Business Case ROI estimate: 178%", "Detailed benefit inputs and calculation schedule: not supplied in this sample"], note: "Case-level planning estimate, not weighted portfolio ROI or Finance validation." },
    finance: { title: "Finance-validated value", value: "Not recorded", formula: "No Finance-validated cash realization is present in the sample records.", source: ["Finance validation status: not supplied", "Recognized cash value: not supplied"], note: "Forecast, capacity, cash-converted plan and validated realized value are kept distinct." },
  };
  const kpiSignals = selectedId === "bc-policy" || selectedId === "pr-policy"
    ? [
      { name: "Digital self-service share", baseline: 41, current: 46, target: 55, unit: "%", lowerIsBetter: false },
      { name: "Endorsement turnaround", baseline: 2.8, current: 2.5, target: 2.0, unit: " days", lowerIsBetter: true },
    ]
    : selectedId === "bc-broker" || selectedId === "pr-broker"
      ? [{ name: "Onboarding completion", baseline: 62, current: 69, target: 78, unit: "%", lowerIsBetter: false }]
      : [];
  return <main className="lcp">
    <aside className="lcp-sidebar">
      <div className="lcp-brand"><span className="lcp-mark">A</span><span>Allianz<small>VALUE OFFICE</small></span></div>
      <div className="lcp-side-caption">WORKSPACE</div>
      <nav aria-label="Value realization navigation">
        {navItems.map(({ name, icon: Icon, count }) => <button key={name} className={activeNav === name ? "is-active" : ""} onClick={() => setActiveNav(name)}>
          <Icon size={17} /><span>{name}</span>{count && <i>{count}</i>}
        </button>)}
      </nav>
      <div className="lcp-sidebar-bottom"><span className="lcp-avatar">VR</span><span>Value Office<small>Executive workspace</small></span></div>
    </aside>
    <section className="lcp-main">
      <header className="lcp-topbar">
        <div className="lcp-breadcrumb">Allianz Group <ChevronRight size={14} /> <b>{activeNav}</b></div>
        <div className="lcp-top-controls"><span className="lcp-demo"><i /> Local visual sandbox</span><button className="lcp-inbox" onClick={() => setInboxOpen(true)}><Bell size={16} /> Action Inbox</button><span className="lcp-avatar">VR</span></div>
      </header>
      <div className="lcp-content">
        <div className="lcp-heading">
          <div><div className="lcp-eyebrow">VALUE REALIZATION WORKBENCH <span>·</span> PORTFOLIO OVERVIEW</div><h1>Value realization</h1><p>Follow the investment story from opportunity to measurable business outcomes.</p></div>
          <div className="lcp-period"><span>Reporting view</span><b>Portfolio baseline</b><ChevronDown size={15} /></div>
        </div>
        <div className="lcp-trust"><ShieldCheck size={17} /><span><b>Human review governs every transition.</b> An approved Business Case creates a Project; project approval is a separate gate before segment delivery.</span><span className="lcp-separation">Forecast ≠ realized value</span></div>

        <section className="lcp-metrics" aria-label="Value summary">
          <button className="lcp-metric lcp-metric-feature" onClick={() => setMetric("capacity")}><span className="lcp-metric-label">CAPACITY FORECAST <CircleHelp size={13} /></span><strong>€2.97m</strong><small>Modeled annual capacity · Policy Amendment Automation</small><span className="lcp-metric-foot"><ArrowDownRight size={14} /> Operating value forecast</span></button>
          <button className="lcp-metric" onClick={() => setMetric("cash")}><span className="lcp-metric-label">CASH-CONVERTED PLAN <CircleHelp size={13} /></span><strong>€1.782m</strong><small>60% conversion assumption · annual plan</small><span className="lcp-metric-foot">Not realized cash</span></button>
          <button className="lcp-metric" onClick={() => setMetric("roi")}><span className="lcp-metric-label">CASE ROI ESTIMATE <CircleHelp size={13} /></span><strong>178%</strong><small>Approved case estimate · not portfolio-wide</small><span className="lcp-metric-foot">Policy Amendment Automation</span></button>
          <button className="lcp-metric lcp-metric-muted" onClick={() => setMetric("finance")}><span className="lcp-metric-label">FINANCE-VALIDATED <CircleHelp size={13} /></span><strong>Not recorded</strong><small>No validated cash realization in sample records</small><span className="lcp-metric-foot">Separate validation required</span></button>
        </section>

        <section className="lcp-lifecycle panel">
          <div className="lcp-section-head"><div><span className="lcp-eyebrow">BUSINESS-RECORD LINEAGE</span><h2>Lifecycle flow</h2><p>Select a stage or record to inspect its evidence and linked value.</p></div>
            <label className="lcp-filter"><Filter size={14} /><select value={filter} onChange={event => setFilter(event.target.value)} aria-label="Filter selected case"><option>All records</option><option>Selected case only</option></select><ChevronDown size={13} /></label>
          </div>
          <div className="lcp-lifecycle-wrap">
            <div className="lcp-rail" aria-label="Opportunity to segment lifecycle">
              {([
                ["opportunity", "Opportunity", "Discover value", "Assessment · GO / NO-GO", "Human review gate"],
                ["case", "Business Case", "Review & authorize", "Executive review", "CFO funding review · separate decision"],
                ["project", "Project", "Approve & deliver", "Draft / Pending Approval", "Approved → segment delivery"],
              ] as [StageKey, string, string, string, string][]).map(([key, label, sub, upper, lower], i) => <div className="lcp-rail-item" key={key}>
                {i > 0 && <span className={`lcp-connector ${i <= (stage === "opportunity" ? 0 : stage === "case" ? 1 : 2) ? "is-past" : ""}`}><i /></span>}
                <span className={`lcp-stage-chip lcp-stage-chip-top ${key === "project" ? "is-pending" : ""}`}>{upper}</span>
                <button className={`lcp-stage-pill ${stage === key ? "is-selected" : ""}`} onClick={() => {
                  setStage(key);
                  const first = records.find(row => row.type === key);
                  if (first) setSelectedId(first.id);
                }}>
                  <span className="lcp-stage-count">{stageCounts[key]}</span><span><b>{label}</b><small>{sub}</small></span><ChevronDown size={14} />
                </button>
                <span className={`lcp-stage-chip lcp-stage-chip-bottom ${key === "case" ? "is-neutral" : ""}`}>{lower}</span>
              </div>)}
            </div>
          </div>
          <div className="lcp-stage-meta"><span><i className="lcp-dot lcp-dot-approved" /> Human review required</span><span><i className="lcp-dot lcp-dot-pending" /> Awaiting gate</span><span className="lcp-stage-note"><GitBranch size={14} /> Value streams organize propositions across projects; they are not lifecycle stages.</span></div>
          <div className="lcp-lineage-layout">
            <div className="lcp-record-list">
              <div className="lcp-list-heading"><div><span className="lcp-eyebrow">SELECTED {stageLabel.toUpperCase()}</span><b>{stageRecords.length} shown</b></div><label><Search size={14} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder={`Find ${stageLabel.toLowerCase()}`} /></label></div>
              {stageRecords.length ? stageRecords.slice(0, 4).map(row => <button key={row.id} className={`lcp-record-row ${row.id === selectedId ? "is-selected" : ""}`} onClick={() => setSelectedId(row.id)}>
                <span className="lcp-record-mark">{row.type === "case" ? "BC" : row.type === "project" ? "PR" : "OP"}</span><span className="lcp-record-copy"><b>{row.name}</b><small>{row.segment} · {row.stream}</small></span><span className={`lcp-status ${row.status.includes("Draft") || row.status.includes("Assessment") ? "is-waiting" : ""}`}>{row.status}</span><ChevronRight size={15} />
              </button>) : <div className="lcp-empty-record">No matching {stageLabel.toLowerCase()} records in this local sample.</div>}
              <div className="lcp-gate-hint"><ShieldCheck size={15} /><span><b>Approval is a gate, not an automatic handoff.</b> Project created after case approval remains Draft / Pending Approval until its own authorization.</span></div>
            </div>
            <article className="lcp-selected-card">
              <div className="lcp-selected-top"><span className="lcp-eyebrow">SELECTED {selected.type.toUpperCase()} · {selected.id}</span><span className={`lcp-status ${selected.status.includes("Draft") || selected.status.includes("Assessment") ? "is-waiting" : ""}`}>{selected.status}</span></div>
              <h3>{selected.name}</h3><p className="lcp-selected-summary">{selected.summary}</p>
              {kpiSignals.length > 0 && <div className="lcp-kpi-signals"><div className="lcp-kpi-head"><small>KPI SIGNALS · PROJECT OUTCOME RECORD</small><button onClick={() => setActiveNav("KPIs")}>KPI register <ArrowRight size={12} /></button></div>
                {kpiSignals.map(signal => {
                  const progress = signal.lowerIsBetter
                    ? (signal.baseline - signal.current) / (signal.baseline - signal.target) * 100
                    : (signal.current - signal.baseline) / (signal.target - signal.baseline) * 100;
                  return <button key={signal.name} className="lcp-kpi-line" onClick={() => setActiveNav("KPIs")}>
                    <span><b>{signal.name}</b><small>{signal.baseline}{signal.unit} baseline · {signal.target}{signal.unit} target</small></span>
                    <span className="lcp-kpi-reading">{signal.current}{signal.unit}<small>{Math.round(progress)}% progress</small></span>
                  </button>;
                })}
              </div>}
              <div className="lcp-record-context"><span><small>BUSINESS SEGMENT</small><b>{selected.segment}</b></span><span><small>VALUE STREAM</small><b>{selected.stream}</b></span></div>
              <div className="lcp-selected-foot"><span><GitBranch size={14} /> Opportunity → Business Case → Project</span><button onClick={() => setMetric("roi")}>Inspect evidence <ArrowRight size={14} /></button></div>
            </article>
          </div>
        </section>

        <div className="lcp-bottom-grid">
          <section className="lcp-insights panel">
            <div className="lcp-section-head"><div><span className="lcp-eyebrow">ADVISORY · HUMAN DECIDES</span><h2><Sparkles size={18} /> AI insights</h2></div><span className="lcp-insight-count">2 signals</span></div>
            <button className="lcp-insight-row" onClick={() => { setSelectedId("bc-claims"); setStage("case"); }}><span className="lcp-insight-icon is-amber"><ClipboardCheck size={17} /></span><span><b>Claims intake triage · executive review</b><small>Complete the severity-routing test set; personal-data review remains required.</small></span><ArrowRight size={15} /></button>
            <button className="lcp-insight-row" onClick={() => { setSelectedId("pr-climate-esg"); setStage("project"); }}><span className="lcp-insight-icon"><Activity size={17} /></span><span><b>ESG &amp; Compliance Modernization · planning baseline</b><small>68% delivery predictability; planning status is not a realized outcome.</small></span><ArrowRight size={15} /></button>
            <p className="lcp-note">Local sample signals only. No API, telemetry, or business-record changes.</p>
          </section>

          <section className="lcp-starts panel">
            <div className="lcp-section-head"><div><span className="lcp-eyebrow">PMO · CREATED PROJECTS ONLY</span><h2>Top project starts</h2></div><button className="lcp-text-link" onClick={() => setActiveNav("Program Management")}>Program Management <ArrowRight size={14} /></button></div>
            <div className="lcp-start-empty"><span className="lcp-empty-icon"><FolderKanban size={19} /></span><span><b>No Draft or Pending Approval project starts in this sample.</b><small>Draft Business Cases are not projects. Starts appear here only after case approval creates a project record.</small></span></div>
            <div className="lcp-start-foot"><span><i className="lcp-dot lcp-dot-pending" /> Draft / Pending Approval</span><span>Top 3 by latest created date</span></div>
          </section>
        </div>

        <section className="lcp-streams panel">
          <div className="lcp-section-head"><div><span className="lcp-eyebrow">VALUE PROPOSITIONS · CROSS-SEGMENT VIEW</span><h2>Value streams</h2><p>Expand a stream to see its linked record examples.</p></div><button className="lcp-text-link" onClick={() => setActiveNav("Explore portfolio")}>Explore portfolio <ArrowRight size={14} /></button></div>
          <div className="lcp-stream-list">{streams.map((stream, index) => <div key={stream.name} className={`lcp-stream ${streamExpanded === stream.name ? "is-expanded" : ""}`}>
            <button className="lcp-stream-summary" onClick={() => setStreamExpanded(streamExpanded === stream.name ? null : stream.name)} aria-expanded={streamExpanded === stream.name}>
              <span className="lcp-stream-index">0{index + 1}</span><span className="lcp-stream-name"><b>{stream.name}</b><small>{stream.purpose}</small></span><span className="lcp-stream-count">{stream.projects.length} linked projects <i>·</i> {stream.cases.length} cases</span><ChevronDown size={16} />
            </button>
            {streamExpanded === stream.name && <div className="lcp-stream-detail"><div><small>LINKED BUSINESS CASES</small>{stream.cases.map(name => <button key={name} onClick={() => { const match = records.find(row => row.name === name && row.type === "case"); if (match) { setSelectedId(match.id); setStage("case"); } }}>{name}<ArrowRight size={13} /></button>)}</div><div><small>PROJECTS · DELIVERY CONTEXT, NOT BENEFIT</small>{stream.projects.map(name => <button key={name} onClick={() => { const match = records.find(row => row.name === name && row.type === "project"); if (match) { setSelectedId(match.id); setStage("project"); } }}>{name}<ArrowRight size={13} /></button>)}</div></div>}
          </div>)}</div>
        </section>
        <footer className="lcp-footer"><span>Value realization workbench <i>·</i> Local visual prototype</span><span>Planning estimates, capacity, cash conversion and Finance validation remain distinct.</span></footer>
      </div>
    </section>

    {metric && <div className="lcp-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setMetric(null); }}>
      <section className="lcp-drawer" role="dialog" aria-modal="true" aria-labelledby="lcp-audit-title"><header><div><span className="lcp-eyebrow">MATHEMATICAL AUDIT · SOURCE INPUTS</span><h2 id="lcp-audit-title">{metricCopy[metric]!.title}</h2></div><button className="lcp-close" aria-label="Close calculation" onClick={() => setMetric(null)}><X size={18} /></button></header>
        <div className="lcp-audit-value">{metricCopy[metric]!.value}</div><div className="lcp-formula"><small>CALCULATION</small><code>{metricCopy[metric]!.formula}</code></div>
        <div className="lcp-audit-sources"><h3>Source inputs</h3>{metricCopy[metric]!.source.map((source, i) => <div key={source}><span>{String(i + 1).padStart(2, "0")}</span><p>{source}</p></div>)}</div>
        <div className="lcp-audit-warning"><ShieldCheck size={16} /><p>{metricCopy[metric]!.note}</p></div>
        <div className="lcp-audit-record"><span>Underlying record</span><b>Policy Amendment Automation</b><span>Business Case · Approved · v3</span></div>
      </section>
    </div>}
    {inboxOpen && <div className="lcp-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setInboxOpen(false); }}>
      <section className="lcp-drawer lcp-inbox-drawer" role="dialog" aria-modal="true" aria-labelledby="lcp-inbox-title"><header><div><span className="lcp-eyebrow">HUMAN REVIEW QUEUE · LOCAL PREVIEW</span><h2 id="lcp-inbox-title">Action Inbox</h2></div><button className="lcp-close" aria-label="Close Action Inbox" onClick={() => setInboxOpen(false)}><X size={18} /></button></header>
        <p className="lcp-drawer-intro">Review and decide. Recommendations do not approve a record or move it through a gate.</p>
        {[["Claims intake triage", "Executive review · severity-routing test set"], ["Policy Amendment Automation", "Project KPI · latest outcome reading"], ["Commercial property resilience", "Draft case · outcomes need definition"], ["ESG & Compliance Modernization", "Planning baseline · capacity review"]].map(([title, detail], i) => <button key={title} className="lcp-inbox-item" onClick={() => { const match = records.find(row => row.name === title); if (match) { setSelectedId(match.id); setStage(match.type); } setInboxOpen(false); }}><span className={`lcp-inbox-item-dot ${i === 2 ? "is-amber" : ""}`} /><span><b>{title}</b><small>{detail}</small></span><ArrowRight size={15} /></button>)}
        <div className="lcp-inbox-disclaimer"><ShieldCheck size={16} /> Action Inbox is a visual local mockup; no business records are modified.</div>
      </section>
    </div>}
  </main>;
}

export default LifecycleCockpitProof;
