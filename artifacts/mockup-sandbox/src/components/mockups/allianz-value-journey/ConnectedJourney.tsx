import { Fragment, type FormEvent, type ReactNode, useState } from "react";
import {
  Activity, ArrowRight, ArrowUpRight, Bell, BookOpen, BriefcaseBusiness,
  Check, ChevronRight, CircleDollarSign, FileQuestion, GitBranch, Landmark, Layers3,
  ListChecks, Plus, RotateCcw, Scale, ShieldCheck, Sparkles, Target, X,
} from "lucide-react";
import "./_journey.css";

type Stage = "Sponsor assessment" | "Skill discovery" | "Investment review" | "In delivery" | "Value tracking";
type LocalCase = {
  id: string; name: string; summary: string; sponsor: string; owner: string; segment: string;
  stage: Stage; projectId?: string; version: number; problem: string; outcome: string;
  scope: string; investment: number; sponsorApproved: boolean; investmentApproved: boolean;
  questions: string[]; responses: string[]; adoption: number; conversion: number;
};
type Notice = { id: number; title: string; caseId: string; status: "Sent" | "Waiting" | "Completed"; detail: string };
type View = "home" | "pipeline" | "case" | "skills" | "project" | "segment" | "portfolio" | "ma" | "kpis" | "framework" | "inbox";
type Role = "Enterprise" | "Function / OE" | "Finance";

const POLICY_ID = "case-policy";
const PROJECT_ID = "project-policy";
const baseCase: LocalCase = {
  id: POLICY_ID, name: "Policy Amendment Automation", summary: "Release servicing capacity across motor and commercial policy changes, then convert a defined share into cash.", sponsor: "Elena Fischer", owner: "Marcus Weber", segment: "Commercial & Specialty", stage: "Value tracking", projectId: PROJECT_ID,
  version: 3, problem: "High-volume policy servicing still relies on manual triage, duplicate entry and handoffs across contact channels.", outcome: "Reduce avoidable handling while protecting underwriting and customer review controls.", scope: "Motor endorsements and commercial property coverage changes; human review remains required for material exposure changes.", investment: 640000, sponsorApproved: false, investmentApproved: false,
  questions: [
    "Which policy-change journeys are in scope, and what stays with an underwriter?",
    "What is the operational baseline and how is the annual contact population defined?",
    "Which accountable owner can execute the capacity-to-cash conversion actions?",
  ],
  responses: [
    "Administrative corrections can be streamlined. Adding an insured site or increasing cover remains subject to underwriting review.",
    "2.0M annual contacts; the example models self-service containment and reduced handling time. After-call and repeat-contact benefits are not sized.",
    "Workforce roster reset and vendor seat-band renegotiation, with works-council consultation as a dependency.",
  ],
  adoption: 100, conversion: 60,
};
const focusedExamples: LocalCase[] = [
  baseCase,
  { id: "case-claims", name: "Claims intake triage", summary: "Improve first-touch routing for property claims with adjuster oversight.", sponsor: "Nora Klein", owner: "Claims Operations", segment: "Property & Casualty", stage: "Investment review", version: 2, problem: "Manual intake routing delays assignment during seasonal peaks.", outcome: "Improve time-to-adjuster without changing settlement authority.", scope: "FNOL classification and queue routing; coverage decisions stay with claims teams.", investment: 420000, sponsorApproved: true, investmentApproved: false, questions: ["Which claim types are included?", "What baseline defines faster assignment?", "Who owns queue policy changes?"], responses: ["Property first notice of loss; liability cases remain out of scope.", "Median assignment time, segmented by severity and channel.", "Claims service design lead."], adoption: 100, conversion: 60 },
  { id: "case-health", name: "Health member correspondence", summary: "Reduce repeat handling across selected member-service correspondence.", sponsor: "Sofia Hartmann", owner: "Health Service", segment: "Health", stage: "Sponsor assessment", version: 1, problem: "Repeated member contacts create avoidable service pressure.", outcome: "Improve first-contact resolution with clinician escalation safeguards.", scope: "Selected administrative correspondence; clinical advice excluded.", investment: 285000, sponsorApproved: false, investmentApproved: false, questions: ["Which member cohorts are in scope?", "What quality measure protects service?", "Who owns escalation design?"], responses: ["Employer-plan members, subject to privacy review.", "Resolution quality and upheld complaint rate.", "Health service operations."], adoption: 100, conversion: 60 },
];
const skillSteps = [
  { no: "01", title: "Inputs", text: "Problem, intended outcome, scope, segment, baseline and evidence references." },
  { no: "02", title: "Guided discovery", text: "Ask for missing assumptions; preserve editable answers and input revision." },
  { no: "03", title: "Enforced controls", text: "Investment authority, policy rules and reviewer separation stay outside editable instructions." },
  { no: "04", title: "Human review", text: "Sponsor assessment gate, followed by independent investment packet review." },
  { no: "05", title: "Outputs", text: "Versioned case, measure contract, conversion plan and linked project context." },
];
const streamMeasures = [
  { id: "seg-contact", title: "Digital self-service share", current: 41, target: 55, unit: "%", mapping: "Policy case · containment rate", project: PROJECT_ID },
  { id: "seg-resolution", title: "First-contact resolution", current: 73, target: 80, unit: "%", mapping: "Policy case · handling improvement", project: PROJECT_ID },
  { id: "seg-turnaround", title: "Endorsement turnaround", current: 2.8, target: 2.0, unit: " days", mapping: "Policy case · servicing cycle time", project: PROJECT_ID },
];
const formatMoney = (amount: number) => `€${(amount / 1_000_000).toFixed(2).replace(/0$/, "").replace(/\.$/, "")}M`;
const annualValue = (c: LocalCase, conversion = c.conversion, adoption = c.adoption) => {
  const selfService = 1_800_000 * adoption / 100;
  const assist = 1_530_000 * adoption / 100;
  const run = 360_000 * adoption / 100;
  const netCapacity = selfService + assist - run;
  return { selfService, assist, run, netCapacity, cash: netCapacity * conversion / 100, payback: netCapacity * conversion > 0 ? c.investment / (netCapacity * conversion / 100) * 12 : 0 };
};

export function ConnectedJourney() {
  const [cases, setCases] = useState<LocalCase[]>(focusedExamples);
  const [view, setView] = useState<View>("home");
  const [selectedId, setSelectedId] = useState(POLICY_ID);
  const [role, setRole] = useState<Role>("Enterprise");
  const [caseTab, setCaseTab] = useState<"case" | "questions" | "review">("case");
  const [projectLens, setProjectLens] = useState<"Value" | "Delivery">("Value");
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [intake, setIntake] = useState({ name: "", problem: "", outcome: "", sponsor: "", owner: "", segment: "Commercial & Specialty", scope: "", investment: "300000" });
  const [notes, setNotes] = useState("");
  const [notices, setNotices] = useState<Notice[]>([]);
  const [toast, setToast] = useState("");
  const [adoptionDraft, setAdoptionDraft] = useState<number | null>(null);
  const [conversionDraft, setConversionDraft] = useState<number | null>(null);
  const [ask, setAsk] = useState("");
  const [answer, setAnswer] = useState("");
  const [skillRevision, setSkillRevision] = useState(false);
  const [skillAdoptedFor, setSkillAdoptedFor] = useState<string | null>(null);
  const [skillDraft, setSkillDraft] = useState("Ask for facts needed to assess problem, scope, baseline, alternatives, dependencies, outcomes and ownership. Keep every proposed assumption editable.");
  const [actionStates, setActionStates] = useState(["Open", "Open", "Waiting"]);
  const [measureValues, setMeasureValues] = useState(streamMeasures.map(m => m.current));

  const activeCase = cases.find(c => c.id === selectedId) ?? cases[0]!;
  const calc = annualValue(activeCase, conversionDraft ?? activeCase.conversion, adoptionDraft ?? activeCase.adoption);
  const baselineCalc = annualValue(activeCase);
  const showToast = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2800); };
  const openCase = (id: string, tab: "case" | "questions" | "review" = "case") => {
    setSelectedId(id); setCaseTab(tab); setView("case"); setNotes(""); setAnswer(""); setAdoptionDraft(null); setConversionDraft(null);
  };
  const addNotice = (title: string, caseId: string, status: Notice["status"], detail: string) => {
    setNotices(prev => [{ id: Date.now(), title, caseId, status, detail }, ...prev]);
  };
  const updateCase = (id: string, changes: Partial<LocalCase>) => setCases(prev => prev.map(c => c.id === id ? { ...c, ...changes } : c));
  const sendGate = (gate: "sponsor" | "investment", decision: "approve" | "return") => {
    if (notes.trim().length < 8) { showToast("Add a decision note of at least 8 characters to version the packet."); return; }
    if (gate === "sponsor") {
      if (decision === "approve") {
        updateCase(activeCase.id, { sponsorApproved: true, stage: "Skill discovery", version: activeCase.version + 1 });
        addNotice("Sponsor assessment approved", activeCase.id, "Completed", `Packet v${activeCase.version} · ${notes.trim()}`);
        showToast("Sponsor assessment recorded locally. Investment authority is unchanged.");
        setCaseTab("questions");
      } else {
        updateCase(activeCase.id, { sponsorApproved: false, investmentApproved: false, stage: "Sponsor assessment", version: activeCase.version + 1 });
        addNotice("Clarification requested", activeCase.id, "Waiting", `Packet v${activeCase.version} · ${notes.trim()}`);
        showToast("Clarification request added to local history.");
      }
    } else if (!activeCase.sponsorApproved || !activeCase.responses.every(Boolean)) {
      showToast("Complete sponsor assessment and the guided questions before investment review.");
      return;
    } else if (decision === "approve") {
      updateCase(activeCase.id, { investmentApproved: true, stage: "In delivery", version: activeCase.version + 1 });
      addNotice("Investment packet approved", activeCase.id, "Completed", `Packet v${activeCase.version} · ${notes.trim()}`);
      showToast("Investment decision recorded locally. Create or link the project next.");
    } else {
      updateCase(activeCase.id, { investmentApproved: false, stage: "Investment review", version: activeCase.version + 1 });
      addNotice("Investment packet returned", activeCase.id, "Waiting", `Packet v${activeCase.version} · ${notes.trim()}`);
      showToast("Packet returned with reviewer note.");
    }
    setNotes("");
  };
  const createProject = () => {
    if (!activeCase.investmentApproved) { showToast("An explicit investment decision is required first."); return; }
    if (activeCase.projectId) { showToast("This case already links to exactly one project."); setView("project"); return; }
    const projectId = `project-${activeCase.id}`;
    updateCase(activeCase.id, { projectId, stage: "In delivery" });
    addNotice("Project linked to value case", activeCase.id, "Completed", `${projectId} · linked once`);
    showToast("One local project created and linked. The baseline remains versioned.");
  };
  const createOpportunity = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!intake.name.trim() || !intake.problem.trim() || !intake.outcome.trim() || !intake.sponsor.trim() || !intake.owner.trim()) return;
    const fresh: LocalCase = {
      id: `case-${Date.now()}`, name: intake.name.trim(), summary: intake.outcome.trim(), sponsor: intake.sponsor.trim(), owner: intake.owner.trim(),
      segment: intake.segment, stage: "Sponsor assessment", version: 1, problem: intake.problem.trim(), outcome: intake.outcome.trim(), scope: intake.scope.trim() || "Scope to be confirmed during guided discovery.",
      investment: Math.max(0, Number(intake.investment) || 0), sponsorApproved: false, investmentApproved: false,
      questions: ["Which customer or operating journeys are in scope?", "What baseline and target define success?", "Which named owner can execute the conversion plan?"],
      responses: ["", "", ""], adoption: 100, conversion: 60,
    };
    setCases(prev => [fresh, ...prev]);
    setSelectedId(fresh.id);
    setIntakeOpen(false);
    setAdoptionDraft(null); setConversionDraft(null);
    setCaseTab("review");
    setView("case");
    setIntake({ name: "", problem: "", outcome: "", sponsor: "", owner: "", segment: "Commercial & Specialty", scope: "", investment: "300000" });
    addNotice("Opportunity notice sent", fresh.id, "Sent", `Local inbox only · Sponsor ${fresh.sponsor} · assessment is the next human gate.`);
  };
  const saveResponse = (index: number, value: string) => updateCase(activeCase.id, { responses: activeCase.responses.map((r, i) => i === index ? value : r) });
  const prepareReview = () => {
    updateCase(activeCase.id, { version: activeCase.version + 1 });
    addNotice("Discovery answers saved", activeCase.id, "Completed", `Investment packet v${activeCase.version + 1} prepared from guided answers.`);
    setCaseTab("review");
  };
  const askVro = () => {
    if (!ask.trim()) return;
    const recommend = (adoptionDraft ?? activeCase.adoption) < 80 || (conversionDraft ?? activeCase.conversion) < 40;
    setAnswer(activeCase.id !== POLICY_ID
      ? `For ${activeCase.name}, the selected case has no financial bridge inputs yet. Recommendation: confirm its operating baseline, target, accountable measure owner and implementation assumptions before assembling a value packet. This deterministic local response is tied to the selected record; no provider was called.`
      : recommend
      ? `For ${activeCase.name}, the current scenario yields ${formatMoney(calc.cash)} annual cash from ${formatMoney(calc.netCapacity)} net capacity. Recommendation: keep the conversion actions open and review the adoption assumptions with ${activeCase.owner}. This is a deterministic local calculation; no provider was called.`
      : `For ${activeCase.name}, the modeled bridge is €1.80M self-service + €1.53M assisted capacity − €0.36M AI run cost = €2.97M net annual capacity. At ${conversionDraft ?? activeCase.conversion}% conversion, the scenario cash is ${formatMoney(calc.cash)}; implementation investment is ${formatMoney(activeCase.investment)}, or ${calc.payback.toFixed(1)} months on annual cash. Finance validation is a separate human decision. This deterministic response uses the selected case only; no provider was called.`
    );
    showToast(`Local answer grounded in ${activeCase.name} · scenario only.`);
  };
  const resetScenario = () => { setAdoptionDraft(null); setConversionDraft(null); setAnswer(""); };
  const setNav = (next: View) => { setView(next); setAnswer(""); };
  const navItems: { id: View; label: string; icon: typeof Activity }[] = [
    { id: "home", label: "Value overview", icon: Activity },
    { id: "pipeline", label: "Opportunity pipeline", icon: GitBranch },
    { id: "skills", label: "Skills library", icon: Layers3 },
    { id: "segment", label: "Segments", icon: Target },
    { id: "portfolio", label: "Portfolio", icon: BriefcaseBusiness },
    { id: "ma", label: "M&A", icon: Scale },
    { id: "kpis", label: "KPIs", icon: ListChecks },
    { id: "framework", label: "VRO Framework", icon: BookOpen },
  ];
  const pageTitle: Record<View, string> = {
    home: "Value overview", pipeline: "Strategic opportunity pipeline", case: activeCase.name, skills: "Skills library", project: activeCase.name, segment: activeCase.segment,
    portfolio: "Portfolio inventory", ma: "M&A workspace", kpis: "KPI workspace", framework: "VRO Framework", inbox: "Review inbox",
  };
  return <div className="allianz-journey">
    <div className="aj-shell">
      <aside className="aj-side" aria-label="Allianz workspace navigation">
        <div className="aj-brand"><img className="aj-brand-logo" src="/__mockup/images/allianz-logo.svg" alt="Allianz" /><div className="aj-brandname">Value office<span>Opportunity to value</span></div></div>
        <div className="aj-nav-label">Opportunity to value</div>
        <nav className="aj-nav">
          {navItems.map(item => {
            const Icon = item.icon;
            return <button key={item.id} type="button" aria-label={item.label} aria-current={view === item.id ? "page" : undefined} onClick={() => setNav(item.id)}><Icon aria-hidden="true" /><span>{item.label}</span></button>;
          })}
          <div className="aj-nav-label">Activity</div>
          <button type="button" aria-label="Review inbox" aria-current={view === "inbox" ? "page" : undefined} onClick={() => setNav("inbox")}><Bell aria-hidden="true" /><span>Review inbox</span><span className="aj-nav-count">{notices.filter(n => n.status === "Waiting").length}</span></button>
        </nav>
        <div className="aj-side-foot">One investment record, carried from the first question to measured value.</div>
      </aside>
      <div className="aj-main">
        <header className="aj-topbar">
          <div className="aj-crumb">Allianz Group <span aria-hidden="true">/</span> <strong>{pageTitle[view]}</strong></div>
          <div className="aj-top-actions">
            <span className="aj-proto"><i /> Prototype · device-local</span>
            <label className="sr-only" htmlFor="aj-role">Preview perspective</label>
            <select id="aj-role" className="aj-select" value={role} onChange={e => setRole(e.target.value as Role)} aria-label="Preview perspective">
              <option>Enterprise</option><option>Function / OE</option><option>Finance</option>
            </select>
            <button className="aj-btn aj-btn-quiet" aria-label="Open review inbox" onClick={() => setNav("inbox")}><Bell /><span>{notices.filter(n => n.status === "Waiting").length}</span></button>
          </div>
        </header>
        <main className="aj-page" key={view}>
          {view === "home" && <HomeView cases={cases} activeCase={activeCase} calc={calc} conversion={conversionDraft ?? activeCase.conversion} role={role} openCase={openCase} goPipeline={() => setNav("pipeline")} goProject={() => setNav("project")} goSegment={() => setNav("segment")} goInbox={() => setNav("inbox")} notices={notices} onCreate={() => setIntakeOpen(true)} />}
          {view === "pipeline" && <PipelineView cases={cases} openCase={openCase} onCreate={() => setIntakeOpen(true)} />}
          {view === "case" && <CaseView item={activeCase} tab={caseTab} setTab={setCaseTab} notes={notes} setNotes={setNotes} role={role} calc={calc} baselineCalc={baselineCalc} adoption={adoptionDraft ?? activeCase.adoption} conversion={conversionDraft ?? activeCase.conversion} setAdoption={setAdoptionDraft} setConversion={setConversionDraft} resetScenario={resetScenario} ask={ask} setAsk={setAsk} answer={answer} askVro={askVro} saveResponse={saveResponse} prepareReview={prepareReview} sendGate={sendGate} createProject={createProject} goSkill={() => setNav("skills")} goProject={() => setNav("project")} goSegment={() => setNav("segment")} actionStates={actionStates} setActionStates={next => { setActionStates(next); addNotice("Cash conversion action updated", activeCase.id, "Waiting", `Action state: ${next.join(" · ")}`); }} showToast={showToast} />}
          {view === "skills" && <SkillsView revision={skillRevision} setRevision={setSkillRevision} adopted={skillAdoptedFor === activeCase.id} setAdopted={value => setSkillAdoptedFor(value ? activeCase.id : null)} draft={skillDraft} setDraft={setSkillDraft} selectedCase={activeCase} />}
          {view === "project" && <ProjectView item={activeCase} lens={projectLens} setLens={setProjectLens} calc={baselineCalc} goCase={() => openCase(activeCase.id)} goSegment={() => setNav("segment")} />}
          {view === "segment" && <SegmentView item={activeCase} measures={measureValues} setMeasures={setMeasureValues} goProject={() => setNav("project")} />}
          {view === "portfolio" && <PortfolioView cases={cases} goCase={openCase} />}
          {view === "ma" && <ContextView kind="M&A" goBack={() => setNav("home")} />}
          {view === "kpis" && <ContextView kind="KPIs" goBack={() => setNav("segment")} />}
          {view === "framework" && <ContextView kind="VRO Framework" goBack={() => setNav("home")} />}
          {view === "inbox" && <InboxView notices={notices} openCase={openCase} />}
          <div className="aj-footer">Preview perspectives change emphasis only. Local decisions and saved exploration do not authenticate a reviewer or contact a provider.</div>
        </main>
      </div>
    </div>
    {intakeOpen && <div className="aj-modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setIntakeOpen(false); }}>
      <form className="aj-modal" onSubmit={createOpportunity} aria-label="Create strategic opportunity">
        <div className="aj-section-top"><div><div className="aj-kicker">New strategic opportunity</div><h2 className="aj-section-title">Start with the question</h2></div><button className="aj-btn aj-btn-quiet" type="button" aria-label="Close intake" onClick={() => setIntakeOpen(false)}><X /></button></div>
        <p className="aj-muted aj-modal-intro">Intake creates a local case first. Sponsor assessment, discovery and investment review remain distinct human steps.</p>
        <div className="aj-fields">
          <Field label="Opportunity name" value={intake.name} onChange={v => setIntake({ ...intake, name: v })} required />
          <Field label="Sponsor" value={intake.sponsor} onChange={v => setIntake({ ...intake, sponsor: v })} required />
          <Field label="Business owner" value={intake.owner} onChange={v => setIntake({ ...intake, owner: v })} required />
          <label className="aj-field"><span>Segment</span><select value={intake.segment} onChange={e => setIntake({ ...intake, segment: e.target.value })}><option>Commercial & Specialty</option><option>Property & Casualty</option><option>Health</option><option>Life</option></select></label>
          <Field label="Problem or opportunity" value={intake.problem} onChange={v => setIntake({ ...intake, problem: v })} area required />
          <Field label="Intended outcome" value={intake.outcome} onChange={v => setIntake({ ...intake, outcome: v })} area required />
          <Field label="Initial scope" value={intake.scope} onChange={v => setIntake({ ...intake, scope: v })} area />
          <Field label="Implementation investment · EUR" value={intake.investment} onChange={v => setIntake({ ...intake, investment: v })} type="number" />
          <div className="aj-wide aj-notice">Strategic value tracking is an explicit purpose, separate from CapEx or OpEx accounting treatment.</div>
        </div>
        <div className="aj-modal-actions"><button className="aj-btn" type="button" onClick={() => setIntakeOpen(false)}>Cancel</button><button className="aj-btn aj-btn-primary" type="submit"><Plus /> Create opportunity</button></div>
      </form>
    </div>}
    {toast && <div className="aj-toast" role="status">{toast}</div>}
  </div>;
}

function Field({ label, value, onChange, area = false, type = "text", required = false }: { label: string; value: string; onChange: (v: string) => void; area?: boolean; type?: string; required?: boolean }) {
  return <label className="aj-field"><span>{label}</span>{area ? <textarea value={value} onChange={e => onChange(e.target.value)} required={required} /> : <input type={type} value={value} onChange={e => onChange(e.target.value)} required={required} />}</label>;
}

function Header({ kicker, title, description, action }: { kicker: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="aj-headrow"><div><div className="aj-kicker">{kicker}</div><h1 className="aj-title">{title}</h1>{description && <p className="aj-subtitle">{description}</p>}</div>{action}</div>;
}
function SectionTitle({ title, action }: { title: string; action?: ReactNode }) { return <div className="aj-section-top"><h2 className="aj-section-title">{title}</h2>{action}</div>; }
function HomeView({ cases, activeCase, calc, conversion, role, openCase, goPipeline, goProject, goSegment, goInbox, notices, onCreate }: { cases: LocalCase[]; activeCase: LocalCase; calc: ReturnType<typeof annualValue>; conversion: number; role: Role; openCase: (id: string) => void; goPipeline: () => void; goProject: () => void; goSegment: () => void; goInbox: () => void; notices: Notice[]; onCreate: () => void }) {
  const roleCopy = role === "Enterprise" ? "Portfolio exposure, accountable outcomes and decision gates" : role === "Function / OE" ? "Operating measures, capacity owners and conversion commitments" : "Versioned baselines, implementation cost and Finance review";
  return <>
    <Header kicker="Value intelligence · Allianz Group" title="From operating signal to measurable value" description="One traceable investment journey: shape the opportunity, govern the decision, deliver the project and validate what becomes cash." action={<button className="aj-btn aj-btn-primary" onClick={onCreate}><Plus /> Create opportunity</button>} />
    <div className="aj-context-bar"><span className="aj-label">{role} perspective</span><span className="aj-muted" style={{ fontSize: 10 }}>{roleCopy}</span><span className="aj-pill">Same underlying record</span></div>
    <div className="aj-grid aj-grid-home" style={{ marginTop: 14 }}>
      <section className="aj-card aj-card-dark aj-hero-case">
        <div className="aj-hero-meta"><i className="aj-dot" /> TRACKED VALUE CASE <span aria-hidden="true">·</span> {activeCase.segment}</div>
        <h2 className="aj-hero-title">{activeCase.name}</h2><p className="aj-hero-copy">{activeCase.summary}</p>
        <div className="aj-stage-line" aria-label="Opportunity lifecycle">
          {["Question", "Assessment", "Decision", "Project", "Value"].map((label, i) => {
            const reached = [true, activeCase.sponsorApproved, activeCase.investmentApproved, Boolean(activeCase.projectId), Boolean(activeCase.projectId)][i];
            return <Fragment key={label}><div className={`aj-stage-node ${reached ? "active" : ""}`}><i>{reached ? <Check size={10} /> : i + 1}</i>{label}</div>{i < 4 && <span className="aj-stage-rule" />}</Fragment>;
          })}
        </div>
        <div className="aj-hero-bottom"><div className="aj-hero-amount">{activeCase.id === POLICY_ID ? formatMoney(calc.cash) : "Model pending"}<span>{activeCase.id === POLICY_ID ? `Scenario cash at ${conversion}% conversion · annual` : "Operating baseline and financial inputs to be assessed"}</span></div><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button className="aj-btn" onClick={() => openCase(activeCase.id)}>Open value case <ArrowRight /></button><button className="aj-btn aj-btn-primary" onClick={goProject}>Project workspace</button></div></div>
      </section>
      <section className="aj-card">
        <div className="aj-section-top"><div><div className="aj-label">One record · shared view</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Value posture</h2></div><button className="aj-link" onClick={goInbox}>Review inbox <ArrowUpRight size={12} /></button></div>
        <div className="aj-stat-stack">
          <div className="aj-stat"><div><div className="aj-label">Net annual capacity</div><strong>{activeCase.id === POLICY_ID ? formatMoney(calc.netCapacity) : "—"}</strong><small>{activeCase.id === POLICY_ID ? "Operating capacity · not cash benefit" : "Operating baseline not yet prepared"}</small></div><Activity /></div>
          <div className="aj-stat"><div><div className="aj-label">Scenario annual cash</div><strong>{activeCase.id === POLICY_ID ? formatMoney(calc.cash) : "—"}</strong><small>{activeCase.id === POLICY_ID ? `${conversion}% conversion scenario · Finance review pending` : "No cash conversion scenario attached"}</small></div><CircleDollarSign /></div>
          <div className="aj-stat"><div><div className="aj-label">Implementation investment</div><strong>{formatMoney(activeCase.investment)}</strong><small>{activeCase.id === POLICY_ID ? `${calc.payback.toFixed(1)} months on modeled annual cash` : "Entered case investment · value assumptions pending"}</small></div><Landmark /></div>
        </div>
      </section>
    </div>
    <section className="aj-card" style={{ marginTop: 14 }}>
      <SectionTitle title="The value chain" action={<span className="aj-label">A decision, not a dashboard stack</span>} />
      <ol className="aj-flow">{[
        ["Opportunity", "Problem, sponsor, intended outcome", true],
        ["Guided assessment", "Versioned Skill questions and evidence", activeCase.sponsorApproved],
        ["Investment packet", "Independent review with explicit note", activeCase.investmentApproved],
        ["Project → value", "Delivery, actions and Finance validation", Boolean(activeCase.projectId)],
      ].map(([name, sub, done], i) => <li key={String(name)} className={done ? "done" : ""}><span className="aj-flow-number">{done ? <Check size={12} /> : `0${i + 1}`}</span><b>{String(name)}</b><small>{String(sub)}</small></li>)}</ol>
    </section>
    <div className="aj-columns">
      <section className="aj-card">
        <SectionTitle title="Strategic opportunities" action={<button className="aj-link" onClick={goPipeline}>Open focused pipeline <ArrowRight size={12} /></button>} />
        {cases.slice(0, 3).map(c => <div className="aj-case-row" key={c.id}><div><button className="aj-row-title" onClick={() => openCase(c.id)}>{c.name}</button><div className="aj-row-meta">{c.segment} · Sponsor: {c.sponsor}</div></div><span className={`aj-pill ${c.stage === "In delivery" || c.stage === "Value tracking" ? "" : "aj-pill-gold"}`}>{c.stage}</span></div>)}
      </section>
      <section className="aj-card">
        <SectionTitle title="Value streams" action={<button className="aj-link" onClick={goSegment}>View segment <ArrowRight size={12} /></button>} />
        <div className="aj-case-row"><div><button className="aj-row-title" onClick={goSegment}>Policy servicing & customer operations</button><div className="aj-row-meta">3 segment-owned measures · 1 linked strategic project</div></div><ChevronRight size={16} color="#71817a" /></div>
        <div style={{ marginTop: 14 }} className="aj-label">Recent human activity</div>
        {notices.slice(0, 2).map(n => <div className="aj-inbox-item" key={n.id}><i /><p>{n.title}<small>{n.status} · {n.detail}</small></p></div>)}
        {!notices.length && <p className="aj-muted" style={{ fontSize: 10, marginBottom: 0 }}>No local decisions have been made in this session.</p>}
      </section>
    </div>
  </>;
}
function PipelineView({ cases, openCase, onCreate }: { cases: LocalCase[]; openCase: (id: string) => void; onCreate: () => void }) {
  const stages: Stage[] = ["Sponsor assessment", "Skill discovery", "Investment review", "In delivery", "Value tracking"];
  return <>
    <Header kicker="Focused strategic subset" title="Opportunity pipeline" description="Only explicitly value-tracked strategic investments appear here. Routine work remains in the Portfolio inventory." action={<button className="aj-btn aj-btn-primary" onClick={onCreate}><Plus /> Create opportunity</button>} />
    <div className="aj-card"><SectionTitle title="Follow the same record across its lifecycle" action={<span className="aj-pill">{cases.length} strategic cases</span>} />
      <div className="aj-pipeline">
        {cases.map(c => <button className="aj-pipeline-row" key={c.id} onClick={() => openCase(c.id)} aria-label={`Open ${c.name}, ${c.stage}`}>
          <span className="aj-pipeline-name"><strong>{c.name}</strong><small>{c.segment} · {c.owner}</small></span>
          <span className="aj-pipeline-track">{stages.map((stage, i) => <Fragment key={stage}><span className={`aj-pipestep ${stages.indexOf(c.stage) >= i ? "is-active" : ""}`} title={stage}><i />{stage}</span>{i < stages.length - 1 && <span className={`aj-pipe-line ${stages.indexOf(c.stage) > i ? "is-active" : ""}`} />}</Fragment>)}</span>
          <span className="aj-pipeline-end"><span className={`aj-pill ${c.stage === "Value tracking" ? "" : "aj-pill-gold"}`}>{c.stage}</span><ChevronRight size={16} /></span>
        </button>)}
      </div>
    </div>
    <div className="aj-columns">
      <div className="aj-card"><div className="aj-label">Eligibility</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>Purpose is explicit</h2><p className="aj-muted" style={{ fontSize: 10, lineHeight: 1.6 }}>Strategic intent and value tracking determine inclusion. CapEx/OpEx is accounting treatment, not the eligibility rule. Existing project links are preserved rather than duplicated.</p></div>
      <div className="aj-card"><div className="aj-label">Contextual navigation</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>Portfolio remains broader</h2><p className="aj-muted" style={{ fontSize: 10, lineHeight: 1.6 }}>Routine operational and capital work stays accessible from Portfolio and segment context, not copied into the value pipeline.</p></div>
    </div>
  </>;
}

function CaseView({ item, tab, setTab, notes, setNotes, role, calc, baselineCalc, adoption, conversion, setAdoption, setConversion, resetScenario, ask, setAsk, answer, askVro, saveResponse, prepareReview, sendGate, createProject, goSkill, goProject, goSegment, actionStates, setActionStates, showToast }: {
  item: LocalCase; tab: "case" | "questions" | "review"; setTab: (tab: "case" | "questions" | "review") => void; notes: string; setNotes: (s: string) => void; role: Role;
  calc: ReturnType<typeof annualValue>; baselineCalc: ReturnType<typeof annualValue>; adoption: number; conversion: number; setAdoption: (n: number | null) => void; setConversion: (n: number | null) => void; resetScenario: () => void; ask: string; setAsk: (s: string) => void; answer: string; askVro: () => void; saveResponse: (index: number, value: string) => void;
  prepareReview: () => void; sendGate: (gate: "sponsor" | "investment", decision: "approve" | "return") => void; createProject: () => void; goSkill: () => void; goProject: () => void; goSegment: () => void; actionStates: string[]; setActionStates: (s: string[]) => void; showToast: (s: string) => void;
}) {
  const perspective = role === "Enterprise" ? "Strategic fit · exposure · decision sequence" : role === "Function / OE" ? "Operating measures · named conversion owners" : "Version snapshot · costs · validation boundary";
  return <>
    <Header kicker={`${item.segment} · Value case · v${item.version}`} title={item.name} description={item.summary} action={<span className="aj-pill">{item.stage}</span>} />
    <div className="aj-context-bar"><span className="aj-label">{role} view</span><span className="aj-muted" style={{ fontSize: 10 }}>{perspective}</span><span className="aj-pill">Case ID · {item.id}</span></div>
    <div className="aj-tabs" role="tablist" aria-label="Value case sections">
      {(["case", "questions", "review"] as const).map(tabKey => <button key={tabKey} role="tab" aria-selected={tab === tabKey} onClick={() => setTab(tabKey)}>{tabKey === "case" ? "Value case" : tabKey === "questions" ? "Guided discovery" : "Human review"}</button>)}
      {item.projectId && <button role="tab" aria-selected={false} onClick={goProject}>Linked project <ArrowUpRight size={12} /></button>}
    </div>
    {tab === "case" && <div className="aj-columns" style={{ marginTop: 0 }}>
      <div className="aj-grid">
        <section className="aj-card"><SectionTitle title="The opportunity" action={<button className="aj-link" onClick={goSkill}>Inspect attached Skill <ArrowUpRight size={12} /></button>} />
          <div className="aj-fields">
            <div><div className="aj-label">Problem</div><p className="aj-copy">{item.problem}</p></div>
            <div><div className="aj-label">Intended outcome</div><p className="aj-copy">{item.outcome}</p></div>
            <div><div className="aj-label">Scope & boundary</div><p className="aj-copy">{item.scope}</p></div>
            <div><div className="aj-label">Accountability</div><p className="aj-copy">Sponsor: <b>{item.sponsor}</b><br />Business owner: <b>{item.owner}</b><br />Segment: <b>{item.segment}</b></p></div>
          </div>
        </section>
        <section className="aj-card">
          <SectionTitle title={item.id === POLICY_ID ? "Operating measure → capacity → cash" : "Outcome assumptions"} action={<span className="aj-pill aj-pill-gold">{item.id === POLICY_ID ? "Scenario · not baseline" : "Discovery needed"}</span>} />
          {item.id === POLICY_ID ? <>
          <div className="aj-bridge">
            <div className="aj-bridge-item"><div className="aj-label">Self-service</div><strong>{formatMoney(calc.selfService)}</strong><small>2.0M contacts × 15% × €0.60</small></div>
            <div className="aj-bridge-item"><div className="aj-label">Agent assist</div><strong>{formatMoney(calc.assist)}</strong><small>1.7M remaining × AHT cut 15%</small></div>
            <div className="aj-bridge-item"><div className="aj-label">AI run cost</div><strong>−{formatMoney(calc.run)}</strong><small>300K × €1.20</small></div>
            <div className="aj-bridge-item"><div className="aj-label">Net capacity</div><strong>{formatMoney(calc.netCapacity)}</strong><small>Annual operating capacity</small></div>
          </div>
          <div className="aj-columns">
            <div className="aj-card-inset"><div className="aj-label">Scenario controls</div>
              <Slider label="Adoption" value={adoption} min={35} max={100} suffix="%" onChange={v => setAdoption(v)} />
              <Slider label="Capacity-to-cash conversion" value={conversion} min={20} max={80} suffix="%" onChange={v => setConversion(v)} />
              <div className="aj-scenario-foot"><button className="aj-link" onClick={resetScenario}><RotateCcw size={12} /> Reset scenario</button><span>Saved baseline remains unchanged</span></div>
            </div>
            <div className="aj-card-inset"><div className="aj-label">Before → scenario</div>
              <div className="aj-calculation">
                <Calc label="Baseline net capacity" value={formatMoney(baselineCalc.netCapacity)} />
                <Calc label={`Cash at ${conversion}%`} value={formatMoney(calc.cash)} />
                <Calc label="Implementation investment" value={formatMoney(item.investment)} />
                <Calc label="Payback on annual cash" value={`${calc.payback.toFixed(1)} months`} strong />
              </div>
            </div>
          </div>
          <details className="aj-details"><summary>Calculation basis and supporting details</summary><p>2,000,000 annual contacts; 15% containment; 1,700,000 remaining contacts at 15% AHT reduction; 300,000 AI-run contacts at €1.20 each. The bridge is €1.80M self-service + €1.53M assisted capacity − €0.36M run cost = €2.97M net annual capacity. At 60%, annual cash is €1.782M (€1.78M compact display). After-call and repeat-contact benefits are not sized.</p><p>Cash conversion actions support a Finance review, but released capacity is not Finance-validated cash. Implementation investment is explicit; payback uses the current scenario cash.</p></details>
          </> : <div className="aj-empty">This opportunity has an implementation investment of {formatMoney(item.investment)}. Add operating baselines, benefit assumptions, measures and a conversion plan during discovery before estimating cash or payback.</div>}
        </section>
        {item.id === POLICY_ID && <ConversionActions states={actionStates} setStates={setActionStates} />}
        <div className="aj-inset">
          <div className="aj-label">Ask VRO · deterministic local response</div>
          <div className="aj-ask-row"><input aria-label="Ask about this value case" value={ask} onChange={e => setAsk(e.target.value)} onKeyDown={e => { if (e.key === "Enter") askVro(); }} placeholder="What changes if adoption is lower?" /><button className="aj-btn" onClick={askVro}><Sparkles /> Ask VRO</button></div>
          {answer && <div className="aj-answer-box"><div className="aj-label">Selected case · scenario inputs</div><p>{answer}</p></div>}
        </div>
      </div>
      <aside className="aj-grid">
        <section className="aj-card"><div className="aj-label">Journey state</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>{item.stage}</h2><div className="aj-mini-line">
          {["Sponsor", "Discovery", "Investment", "Project"].map((s, i) => <span key={s} className={(i === 0 && item.sponsorApproved) || (i === 1 && item.responses.every(Boolean)) || (i === 2 && item.investmentApproved) || (i === 3 && !!item.projectId) ? "done" : ""}><i>{i + 1}</i>{s}</span>)}
        </div><p className="aj-muted" style={{ fontSize: 10, lineHeight: 1.55 }}>Pinned discovery bundle: Opportunity Discovery v1.0 → Benefit Assurance v1.0. Local question answers are editable; no provider execution is represented.</p>
          <button className="aj-btn" onClick={() => setTab("questions")}><FileQuestion /> Continue guided discovery</button>
        </section>
        <section className="aj-card"><div className="aj-label">Measurement contract</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>{item.id === POLICY_ID ? "Capacity-to-cash" : "Outcome baseline"}</h2>
          <div className="aj-detail-list">{item.id === POLICY_ID && <><p><span>Baseline period</span><b>Annual · v{item.version}</b></p><p><span>Scenario target</span><b>60% cash conversion</b></p></>}<p><span>Accountable owner</span><b>{item.owner}</b></p><p><span>Finance validation</span><b>{item.id === POLICY_ID ? "Awaiting independent review" : "Not prepared"}</b></p></div>
          <button className="aj-link" onClick={goSegment}>See segment measures and mappings <ArrowRight size={12} /></button>
        </section>
        {!item.projectId && <section className="aj-card"><div className="aj-label">Project conversion</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>Create once, after review</h2><p className="aj-muted" style={{ fontSize: 10, lineHeight: 1.55 }}>The value case is not itself a project. Conversion is available only after an explicit investment decision.</p><button className="aj-btn aj-btn-primary" disabled={!item.investmentApproved} onClick={createProject}><Plus /> Create and link project</button></section>}
      </aside>
    </div>}
    {tab === "questions" && <div className="aj-columns" style={{ marginTop: 0 }}>
      <section className="aj-card"><SectionTitle title="Opportunity Discovery · v1.0" action={<span className="aj-pill">Local scripted questions</span>} /><p className="aj-muted" style={{ fontSize: 10 }}>Answers belong to {item.name} · input revision {item.version}. Edit and correct them before assembling the independent investment packet.</p>
        {item.questions.map((question, i) => <div className="aj-answer" key={`${item.id}-${i}`}><span className="aj-qnum">0{i + 1}</span><div><b>{question}</b><textarea className="aj-textarea" aria-label={`Answer: ${question}`} value={item.responses[i] ?? ""} onChange={e => saveResponse(i, e.target.value)} placeholder="Enter an accountable, reviewable answer…" /></div></div>)}
        <div className="aj-questions-footer"><span className="aj-muted">Versioned case inputs · no native Skill execution implied</span><button className="aj-btn aj-btn-primary" disabled={!item.responses.every(answer => answer.trim())} onClick={prepareReview}><ArrowRight /> Save answers & prepare packet</button></div>
      </section>
      <aside className="aj-card"><div className="aj-label">Guided discovery Skill</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>Portable business expertise</h2><p className="aj-muted" style={{ fontSize: 10, lineHeight: 1.6 }}>A structured package asks for missing evidence and produces a proposed assessment. It does not grant approval authority or run a provider in this prototype.</p><button className="aj-btn" onClick={goSkill}><Layers3 /> Inspect package & schematic</button><div className="aj-detail-list" style={{ marginTop: 16 }}><p><span>Active version</span><b>1.0</b></p><p><span>Input revision</span><b>{item.version}</b></p><p><span>Human gate</span><b>Approve for assessment</b></p><p><span>Next bundle</span><b>Benefit Assurance v1.0</b></p></div></aside>
    </div>}
    {tab === "review" && <div className="aj-card">
      <SectionTitle title="Version-bound human decision packet" action={<span className="aj-pill">Packet v{item.version} · {item.id}</span>} />
      <div className="aj-notice">Changing preview perspective is not authorization. A decision is recorded only after a named human action with a note against this packet version.</div>
      <div className="aj-review-grid" style={{ marginTop: 14 }}>
        <div className="aj-review-box"><div className="aj-label">Gate 1 · Sponsor</div><h3>Approve for assessment</h3><p>Endorses the opportunity and assessment scope. It does not authorize spend or delivery.</p><span className={`aj-pill ${item.sponsorApproved ? "" : "aj-pill-gold"}`}>{item.sponsorApproved ? "Recorded in this preview" : "Decision required"}</span><div className="aj-review-buttons"><button className="aj-btn aj-btn-primary" disabled={item.sponsorApproved} onClick={() => sendGate("sponsor", "approve")}><Check /> Approve assessment</button><button className="aj-btn" onClick={() => sendGate("sponsor", "return")}>Request clarification</button></div></div>
        <div className="aj-review-box"><div className="aj-label">Gate 2 · Independent investment</div><h3>Review investment packet</h3><p>Separate sponsor and Finance perspectives are shown for preview; identity and reviewer authority are not authenticated.</p><span className={`aj-pill ${item.investmentApproved ? "" : "aj-pill-gold"}`}>{item.investmentApproved ? "Recorded in this preview" : "Awaiting explicit review"}</span><div className="aj-review-buttons"><button className="aj-btn aj-btn-primary" disabled={!item.sponsorApproved || !item.responses.every(Boolean) || item.investmentApproved} onClick={() => sendGate("investment", "approve")}><ShieldCheck /> Approve investment</button><button className="aj-btn" onClick={() => sendGate("investment", "return")}>Return for clarification</button></div></div>
      </div>
      <label className="aj-field aj-notes-field"><span>Decision note · required for either gate</span><textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Record rationale, evidence considered and any conditions…" /></label>
      {item.investmentApproved && !item.projectId && <div className="aj-convert-prompt"><div><b>Investment review recorded for packet v{item.version}.</b><span>Create exactly one local project and link this case.</span></div><button className="aj-btn aj-btn-primary" onClick={createProject}><Plus /> Create project</button></div>}
      {item.projectId && <div className="aj-convert-prompt"><div><b>Linked project · {item.projectId}</b><span>This case already has its single project link.</span></div><button className="aj-btn" onClick={goProject}>Open project <ArrowRight /></button></div>}
    </div>}
  </>;
}

function Slider({ label, value, min, max, suffix, onChange }: { label: string; value: number; min: number; max: number; suffix: string; onChange: (n: number) => void }) {
  return <div className="aj-slider"><label>{label}<input type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} aria-label={label} /></label><output>{value}{suffix}</output></div>;
}
function Calc({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) { return <div className={`aj-calc-row ${strong ? "aj-calc-total" : ""}`}><span>{label}</span><strong>{value}</strong></div>; }
function ConversionActions({ states, setStates }: { states: string[]; setStates: (states: string[]) => void }) {
  const actions = [
    ["Workforce roster reset", "R. Meier · due 30 Sep 2026", "Schedule capacity release with workforce planning."],
    ["Vendor seat-band renegotiation", "L. Novak · due 15 Oct 2026", "Align contracted seats to the revised operating model."],
    ["Works-council consultation", "A. Bauer · due 12 Sep 2026", "Consultation is a dependency before roster changes."],
  ];
  return <section className="aj-card"><SectionTitle title="Cash conversion actions" action={<span className="aj-label">Capacity is not yet cash</span>} /><p className="aj-muted" style={{ marginTop: -5, fontSize: 10 }}>Named owners, dates and action states feed review readiness; finishing an action does not book a validated benefit.</p>
    {actions.map(([name, owner, desc], i) => <div className="aj-action-row" key={name}><div><strong>{name}</strong><small>{owner} · {desc}</small></div><span className={`aj-pill ${states[i] === "Completed" ? "" : "aj-pill-gold"}`}>{states[i]}</span><select aria-label={`${name} status`} value={states[i]} onChange={e => setStates(states.map((s, ix) => ix === i ? e.target.value : s))}><option>Open</option><option>Waiting</option><option>In progress</option><option>Completed</option></select></div>)}
  </section>;
}

function SkillsView({ revision, setRevision, adopted, setAdopted, draft, setDraft, selectedCase }: { revision: boolean; setRevision: (v: boolean) => void; adopted: boolean; setAdopted: (v: boolean) => void; draft: string; setDraft: (value: string) => void; selectedCase: LocalCase }) {
  return <>
    <Header kicker="Governed business expertise" title="Skills library" description="Inspect the versioned package behind opportunity discovery. Instructions, deterministic controls and human decision authority remain separate." action={<span className="aj-pill">2 attached to {selectedCase.name}</span>} />
    <div className="aj-columns" style={{ marginTop: 0 }}>
      <section className="aj-card"><div className="aj-label">Package · Opportunity Discovery</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Guided opportunity questions</h2><p className="aj-muted" style={{ fontSize: 10, lineHeight: 1.55 }}>Collect missing business assumptions, preserve editable answer history, and produce an investment-ready case. It proposes; reviewers decide.</p>
        <div className="aj-skill-meta">{[["Version", revision ? "1.1 draft" : "1.0 active"],["Owner","Value Office"],["Status",revision ? "Draft revision" : "Active"],["Scope","Strategic opportunities"],["Attached case",selectedCase.name],["Adoption",adopted ? "v1.1 explicitly adopted" : "Existing cases remain pinned to v1.0"]].map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}</div>
        <div className="aj-skill-actions"><button className="aj-btn" onClick={() => setRevision(true)}><GitBranch /> {revision ? "Draft revision open" : "Create revision"}</button><button className="aj-btn" onClick={() => setAdopted(!adopted)} disabled={!revision}>{adopted ? "Adopted by selected case" : "Explicitly adopt v1.1"}</button></div>
        {revision && <label className="aj-field aj-skill-editor"><span>Draft package instructions · editable revision</span><textarea value={draft} onChange={e => { setDraft(e.target.value); setAdopted(false); }} /></label>}
        <details className="aj-details"><summary>Package instructions · structured view</summary><p>Ask only for facts needed to assess problem, scope, baseline, alternatives, dependencies, outcomes and ownership. Mark each proposed assumption editable. Keep case and attached evidence context separate from reusable package content.</p></details>
      </section>
      <section className="aj-card"><div className="aj-label">Governance layers</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Expertise does not create authority</h2>
        <div className="aj-layer"><span>01</span><div><b>Package instructions</b><small>Questions, sequence, field guidance and output contract</small></div></div>
        <div className="aj-layer"><span>02</span><div><b>Deterministic rules</b><small>Reviewer separation, investment criteria and packet version checks</small></div></div>
        <div className="aj-layer"><span>03</span><div><b>Human governance</b><small>Sponsor assessment and independent investment decision with notes</small></div></div>
        <p className="aj-notice" style={{ marginTop: 13 }}>Editable Skill instructions cannot change approval permissions or enforced thresholds.</p>
      </section>
    </div>
    <section className="aj-card" style={{ marginTop: 14 }}><SectionTitle title="Designed flow · Opportunity Discovery v1.0" action={<span className="aj-pill">Schematic · not execution history</span>} />
      <div className="aj-schematic">{skillSteps.map(step => <article key={step.no}><em>{step.no}</em><b>{step.title}</b><p>{step.text}</p></article>)}</div>
      <div className="aj-skill-contract"><div><div className="aj-label">Required inputs</div><span>Opportunity · segment · sponsor · baseline · evidence</span></div><div><div className="aj-label">Expected outputs</div><span>Question set · answer revision · review-ready case</span></div><div><div className="aj-label">Pinned bundle</div><span>Opportunity Discovery → Benefit Assurance</span></div><div><div className="aj-label">Execution context</div><span>Local scripted prototype responses · no provider run</span></div></div>
    </section>
  </>;
}

function ProjectView({ item, lens, setLens, calc, goCase, goSegment }: { item: LocalCase; lens: "Value" | "Delivery"; setLens: (v: "Value" | "Delivery") => void; calc: ReturnType<typeof annualValue>; goCase: () => void; goSegment: () => void }) {
  return <>
    <Header kicker={`Project · ${item.projectId ?? "not yet created"}`} title={item.name} description="One linked project, two distinct lenses: Value follows the approved measurement contract; Delivery follows execution." action={<button className="aj-btn" onClick={goCase}>Open linked value case <ArrowRight /></button>} />
    {!item.projectId ? <div className="aj-card"><div className="aj-empty">This opportunity has no project yet. Complete the explicit investment review before creating and linking one.</div><button className="aj-btn aj-btn-primary" onClick={goCase}>Return to investment review</button></div> : <>
      <div className="aj-tabs" role="tablist" aria-label="Project lenses">{(["Value", "Delivery"] as const).map(l => <button role="tab" aria-selected={lens === l} key={l} onClick={() => setLens(l)}>{l}</button>)}</div>
      {lens === "Value" ? <div className="aj-columns" style={{ marginTop: 0 }}>
        <section className="aj-card"><div className="aj-label">Value · case, stream, baseline, outcomes</div>
          {item.id === POLICY_ID ? <><h2 className="aj-section-title" style={{ marginTop: 5 }}>Capacity-to-cash bridge</h2><div className="aj-bridge"><div className="aj-bridge-item"><div className="aj-label">Self-service</div><strong>{formatMoney(calc.selfService)}</strong><small>Annual capacity</small></div><div className="aj-bridge-item"><div className="aj-label">Agent assist</div><strong>{formatMoney(calc.assist)}</strong><small>Annual capacity</small></div><div className="aj-bridge-item"><div className="aj-label">Run cost</div><strong>−{formatMoney(calc.run)}</strong><small>Annual model cost</small></div><div className="aj-bridge-item"><div className="aj-label">Net capacity</div><strong>{formatMoney(calc.netCapacity)}</strong><small>Not cash-validated</small></div></div>
            <div className="aj-detail-list"><p><span>Cash scenario</span><b>{formatMoney(calc.cash)} annual · {item.conversion}%</b></p><p><span>Implementation investment</span><b>{formatMoney(item.investment)}</b></p><p><span>Finance validation</span><b>Awaiting independent review</b></p><p><span>Linked value case</span><b>{item.name} · v{item.version}</b></p></div><button className="aj-link" onClick={goSegment}>Segment mapping and independent targets <ArrowRight size={12} /></button>
          </> : <><h2 className="aj-section-title" style={{ marginTop: 5 }}>Outcome measurement plan</h2><p className="aj-muted" style={{ fontSize: 10, lineHeight: 1.6 }}>This case carries an explicit implementation estimate of {formatMoney(item.investment)}. Its operating baseline, benefit bridge and conversion route must be prepared in the case before value is forecast.</p><div className="aj-pill aj-pill-gold">No benefit estimate attached</div></>}
        </section>
        <section className="aj-card"><div className="aj-label">Benefit register</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>{item.id === POLICY_ID ? "Operating benefit · annual" : "Benefit measures"}</h2>{item.id === POLICY_ID ? <div className="aj-review-box" style={{ marginTop: 14 }}><div className="aj-label">Capacity measure</div><h3>Policy servicing capacity released</h3><p>Modeled net capacity {formatMoney(calc.netCapacity)} · owner {item.owner} · conversion route: workforce roster reset + vendor seat-band renegotiation.</p><span className="aj-pill aj-pill-gold">Forecast · Finance has not validated cash</span></div> : <p className="aj-muted" style={{ fontSize: 10 }}>Define measure baseline, target, owner and calculation rule during guided assessment.</p>}
        </section>
      </div> : <div className="aj-columns" style={{ marginTop: 0 }}>
        <section className="aj-card"><div className="aj-label">Delivery · schedule, cost, resources, risks</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Execution status</h2><div className="aj-detail-list"><p><span>Delivery phase</span><b>{item.id === POLICY_ID ? "Measure & extend" : "Plan the delivery baseline"}</b></p><p><span>Planned completion</span><b>{item.id === POLICY_ID ? "30 Nov 2026" : "To be set by project owner"}</b></p><p><span>Implementation investment</span><b>{formatMoney(item.investment)}</b></p><p><span>Resource owner</span><b>{item.owner}</b></p></div><div className="aj-notice">Capacity and delivery progress are separate measures. A completed milestone does not validate a cash benefit.</div></section>
        <section className="aj-card"><div className="aj-label">Delivery dependencies</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Owned actions</h2>{item.id === POLICY_ID ? <><div className="aj-case-row"><div><b className="aj-row-title">Works-council consultation</b><div className="aj-row-meta">A. Bauer · due 12 Sep 2026</div></div><span className="aj-pill aj-pill-gold">Waiting</span></div><div className="aj-case-row"><div><b className="aj-row-title">Vendor seat-band renegotiation</b><div className="aj-row-meta">L. Novak · due 15 Oct 2026</div></div><span className="aj-pill aj-pill-gold">Open</span></div></> : <p className="aj-muted" style={{ fontSize: 10 }}>Delivery dependencies and owner dates are not yet set for this new project.</p>}</section>
      </div>}
    </>}
  </>;
}

function SegmentView({ item, measures, setMeasures, goProject }: { item: LocalCase; measures: number[]; setMeasures: (values: number[]) => void; goProject: () => void }) {
  return <>
    <Header kicker="Business segment · owned measures" title={item.segment} description="Segment targets stay segment-owned. Linked project measures show contribution without copying or overwriting those targets." action={<span className="aj-pill">{item.id === POLICY_ID ? "1 strategic contribution" : "Project mapping pending"}</span>} />
    <section className="aj-card"><SectionTitle title="Segment OKRs & KPIs" action={<span className="aj-label">Targets remain independently governed</span>} />
      {streamMeasures.map((m, i) => {
        const pct = Math.min(100, Math.max(0, (measures[i] / m.target) * 100));
        return <div className="aj-segment-row" key={m.id}><div>{item.id === POLICY_ID ? <button className="aj-row-title" onClick={goProject}>{m.title}</button> : <strong className="aj-row-title">{m.title}</strong>}<div className="aj-row-meta">{item.id === POLICY_ID ? `${m.mapping} · linked project measure` : "Segment-owned target · no mapping to this case"}</div></div><div className="aj-progress-wrap"><div className="aj-progress"><i style={{ width: `${pct}%` }} /></div><small className="aj-row-meta">Segment target {m.target}{m.unit} · current {measures[i]}{m.unit}</small></div><button className="aj-btn" aria-label={`Record project measure: ${m.title}`} disabled={item.id !== POLICY_ID} onClick={() => setMeasures(measures.map((v, ix) => ix === i ? +(v + (i === 2 ? -.1 : 1)).toFixed(1) : v))}>Record project measure</button></div>;
      })}
    </section>
    <div className="aj-columns"><section className="aj-card"><div className="aj-label">Contribution lineage</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>{item.id === POLICY_ID ? "Segment → project → measure" : "Measure mapping remains open"}</h2>{item.id === POLICY_ID ? <div className="aj-lineage"><span>Commercial & Specialty</span><ArrowRight /><span>{item.name}</span><ArrowRight /><span>Capacity / cycle time</span></div> : <p className="aj-muted" style={{ fontSize: 10 }}>Add outcome measures to {item.name} to connect this project to a segment-owned target.</p>}<p className="aj-muted" style={{ fontSize: 10 }}>Project observations do not overwrite segment targets; those remain independently governed.</p></section><section className="aj-card"><div className="aj-label">Context</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>Routine portfolio stays visible</h2><p className="aj-muted" style={{ fontSize: 10, lineHeight: 1.6 }}>The business segment remains the wider context for strategic and routine projects, OKRs and KPIs. The value pipeline is a focused subset.</p></section></div>
  </>;
}

function PortfolioView({ cases, goCase }: { cases: LocalCase[]; goCase: (id: string) => void }) {
  const [selectedRoutine, setSelectedRoutine] = useState<{ id: string; name: string; segment: string; kind: string; stage: string } | null>(null);
  const rows = [...cases.map(c => ({ id: c.id, name: c.name, segment: c.segment, kind: "Strategic · value tracked", stage: c.stage })), { id: "routine-ops", name: "Claims correspondence refresh", segment: "Property & Casualty", kind: "Routine operations", stage: "In delivery" }, { id: "routine-data", name: "Finance reporting data mart", segment: "Group Finance", kind: "Routine technology", stage: "Planning" }];
  return <>
    <Header kicker="Existing portfolio context" title="Portfolio inventory" description="Broader work remains available here. Strategic eligibility is explicit; routine project work is not moved into the value pipeline." action={<span className="aj-pill">{rows.length} sample records</span>} />
    <section className="aj-card"><SectionTitle title="Project inventory" action={<span className="aj-label">Routine work retained</span>} />
      {rows.map(row => <div className="aj-case-row" key={row.id}><div><button className="aj-row-title" onClick={() => row.kind.startsWith("Strategic") ? goCase(row.id) : setSelectedRoutine(row)}>{row.name}</button><div className="aj-row-meta">{row.segment} · {row.kind}</div></div><span className="aj-pill">{row.stage}</span></div>)}
    </section>
    {selectedRoutine && <section className="aj-card" style={{ marginTop: 14 }}><div className="aj-section-top"><div><div className="aj-label">Routine project · {selectedRoutine.id}</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>{selectedRoutine.name}</h2></div><button className="aj-btn aj-btn-quiet" aria-label="Close project detail" onClick={() => setSelectedRoutine(null)}><X /></button></div><div className="aj-detail-list"><p><span>Segment</span><b>{selectedRoutine.segment}</b></p><p><span>Work classification</span><b>{selectedRoutine.kind}</b></p><p><span>Delivery status</span><b>{selectedRoutine.stage}</b></p><p><span>Value tracking</span><b>Not enrolled in the strategic pipeline</b></p></div><p className="aj-muted" style={{ fontSize: 10 }}>This distinct routine record remains in portfolio context; it is not converted into the selected strategic case.</p></section>}
  </>;
}

function ContextView({ kind, goBack }: { kind: "M&A" | "KPIs" | "VRO Framework"; goBack: () => void }) {
  const desc = kind === "M&A" ? "Deal screening, diligence and integration context remains an adjacent workspace; the value journey stays linked to its own case and project records." : kind === "KPIs" ? "Segment-owned measures retain their own targets and connect to project-level contribution through the segment view." : "The VRO Framework remains a separate presentation destination, not the operational home for case, project or benefit management.";
  return <><Header kicker="Retained destination" title={kind} description={desc} action={<button className="aj-btn" onClick={goBack}>Return to value overview <ArrowRight /></button>} /><section className="aj-card aj-context-destination"><div className="aj-destination-mark">{kind === "M&A" ? <Scale /> : kind === "KPIs" ? <Target /> : <BookOpen />}</div><div><div className="aj-label">{kind} destination</div><h2 className="aj-section-title">{kind === "VRO Framework" ? "Presentation layer stays separate" : `Open ${kind} context`}</h2><p className="aj-muted" style={{ fontSize: 11, lineHeight: 1.6 }}>{kind === "VRO Framework" ? "No operational review, project inventory or human decision is created here. The prototype keeps this destination distinct from the connected lifecycle workspace." : "The sandbox preview keeps this destination local and contextual. Existing application workflows remain the authoritative home; this prototype does not route outside the preview."}</p></div></section></>;
}

function InboxView({ notices, openCase }: { notices: Notice[]; openCase: (id: string, tab?: "case" | "questions" | "review") => void }) {
  return <><Header kicker="Human action history" title="Review inbox" description="Notifications are local to this browser session. Open an item to return to the exact linked case context." />
    <div className="aj-columns" style={{ marginTop: 0 }}><section className="aj-card"><SectionTitle title="Waiting & completed" action={<span className="aj-pill">{notices.length} records</span>} />
      {notices.length ? notices.map(n => <div className="aj-inbox-row" key={n.id}><span className={n.status === "Waiting" ? "aj-inbox-dot waiting" : "aj-inbox-dot"} /><div><b>{n.title}</b><p>{n.detail}</p><small>{n.status} · Case {n.caseId}</small></div><button className="aj-link" onClick={() => openCase(n.caseId, "review")}>Open case context <ArrowRight size={12} /></button></div>) : <div className="aj-empty">No review activity yet. Human decisions and clarification requests will appear here after an explicit action.</div>}
    </section><section className="aj-card"><div className="aj-label">No detached approval desk</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>Every action has a record</h2><p className="aj-muted" style={{ fontSize: 10, lineHeight: 1.6 }}>Decision notes, packet version and case navigation remain together. This inbox does not authenticate or authorize reviewers.</p></section></div>
  </>;
}
