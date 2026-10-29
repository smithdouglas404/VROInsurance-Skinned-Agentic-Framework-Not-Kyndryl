import { useMemo, useState, type ChangeEvent } from "react";
import { AlertCircle, Check, CircleHelp, FileText, Plus, Save, ShieldCheck, Sparkles, Upload, X } from "lucide-react";
import "./GovernedValueRecord.css";

type RecordMode = "opportunity" | "case";
type Tab = "Investment" | "Go / No-Go" | "Stakeholders" | "Measures" | "Skills & evidence" | "Project handoff";
type Fields = {
  title: string; problem: string; outcome: string; scope: string; alternatives: string;
  dependencies: string; risks: string; regulatory: string; sponsor: string; owner: string;
  segment: string; stream: string; type: string; accounting: string; investment: string;
  currency: string; period: string; implementationCost: string; recurringCost: string;
  benefitAssumption: string; benefitYear1: string; benefitYear2: string; benefitYear3: string;
  kpi: string; objective: string; baseline: string; target: string; unit: string;
  measurePeriod: string; measureOwner: string; evidence: string; reviewer: string; rationale: string;
  skillVersion: string; skillFindings: string; unansweredQuestions: string;
  strategicFitScore: string; financialCaseScore: string; outcomesScore: string; decisionEvidence: string;
  bmadBrief: string; bmadTechnicalPlan: string; bmadQuestions: string; bmadAssumptions: string; bmadSources: string;
  fundingReviewer: string; fundingRationale: string; fundingEvidence: string;
  projectReviewer: string; projectRationale: string; projectEvidence: string;
};
const blankFields: Fields = {
  title: "", problem: "", outcome: "", scope: "", alternatives: "", dependencies: "", risks: "",
  regulatory: "", sponsor: "", owner: "", segment: "", stream: "", type: "", accounting: "undecided",
  investment: "", currency: "EUR", period: "Annual", implementationCost: "", recurringCost: "",
  benefitAssumption: "", benefitYear1: "", benefitYear2: "", benefitYear3: "", kpi: "",
  objective: "", baseline: "", target: "", unit: "", measurePeriod: "", measureOwner: "",
  evidence: "", reviewer: "", rationale: "", skillVersion: "", skillFindings: "", unansweredQuestions: "",
  strategicFitScore: "", financialCaseScore: "", outcomesScore: "", decisionEvidence: "",
  bmadBrief: "", bmadTechnicalPlan: "", bmadQuestions: "", bmadAssumptions: "", bmadSources: "",
  fundingReviewer: "", fundingRationale: "", fundingEvidence: "",
  projectReviewer: "", projectRationale: "", projectEvidence: "",
};
const initialValues: Fields = {
  ...blankFields,
  title: "Climate adaptation customer prevention alerts",
  segment: "Property & Casualty",
  stream: "Climate & Resilience Risk Platform",
  investment: "15000000",
};
const tabNames: Tab[] = ["Investment", "Go / No-Go", "Stakeholders", "Measures", "Skills & evidence", "Project handoff"];
const storageKey = "allianz-v2-governed-record-preview";
type LocalDecision = { gate: string; decision: string; version: number; reviewer: string; rationale: string; evidence: string; at: string };
type LocalState = {
  fields: Fields; stage: string; queue: string[]; decision: string; projectType: string;
  executiveRecommended: boolean; fundingSubmitted: boolean; fundingAccepted: boolean; projectApproved: boolean;
  sourceStatus: string; recordId: string; sourceOpportunityId: string; evidenceFiles: string[];
  inputVersion: number; skillReviewedFingerprint: string; decisions: LocalDecision[];
  bmadStarted: boolean; bmadReviewedFingerprint: string;
};
const initialState: LocalState = {
  fields: initialValues, stage: "Draft", queue: [], decision: "", projectType: "",
  executiveRecommended: false, fundingSubmitted: false, fundingAccepted: false, projectApproved: false,
  sourceStatus: "Approved baseline", recordId: "bc-climate-alerts", sourceOpportunityId: "",
  evidenceFiles: [], inputVersion: 1, skillReviewedFingerprint: "", decisions: [],
  bmadStarted: false, bmadReviewedFingerprint: "",
};

function readLocal(mode: RecordMode): LocalState {
  try {
    const all = JSON.parse(localStorage.getItem(storageKey) || "{}") as Partial<Record<RecordMode, LocalState>>;
    return all[mode] ? { ...initialState, ...all[mode], fields: { ...initialValues, ...all[mode]?.fields }, sourceOpportunityId: all[mode]?.sourceOpportunityId || (mode === "case" ? "opp-climate-alerts" : "") } : { ...initialState, fields: { ...initialValues }, sourceStatus: mode === "case" ? "Approved baseline" : "GO baseline", recordId: mode === "case" ? "bc-climate-alerts" : "opp-climate-alerts", sourceOpportunityId: mode === "case" ? "opp-climate-alerts" : "" };
  } catch {
    return { ...initialState, fields: { ...initialValues }, sourceStatus: mode === "case" ? "Approved baseline" : "GO baseline", recordId: mode === "case" ? "bc-climate-alerts" : "opp-climate-alerts", sourceOpportunityId: mode === "case" ? "opp-climate-alerts" : "" };
  }
}

function persistLocal(mode: RecordMode, value: LocalState) {
  try {
    const all = JSON.parse(localStorage.getItem(storageKey) || "{}") as Record<string, LocalState>;
    localStorage.setItem(storageKey, JSON.stringify({ ...all, [mode]: value }));
  } catch {
    // The workspace remains usable if browser storage is unavailable.
  }
}

function assessmentFingerprint(fields: Fields, evidenceFiles: string[]) {
  const excluded = new Set(["bmadBrief", "bmadTechnicalPlan", "bmadQuestions", "bmadAssumptions", "bmadSources", "reviewer", "rationale", "decisionEvidence", "fundingReviewer", "fundingRationale", "fundingEvidence", "projectReviewer", "projectRationale", "projectEvidence"]);
  const assessmentFields = Object.fromEntries(Object.entries(fields).filter(([key]) => !excluded.has(key)));
  return JSON.stringify({ fields: assessmentFields, evidenceFiles });
}
function bmadFingerprint(fields: Fields, projectType: string) {
  return JSON.stringify({ projectType, brief: fields.bmadBrief, technicalPlan: fields.bmadTechnicalPlan, questions: fields.bmadQuestions, assumptions: fields.bmadAssumptions, sources: fields.bmadSources });
}

export function GovernedValueRecord({ mode, embedded = false }: { mode: RecordMode; embedded?: boolean }) {
  const [data, setData] = useState<LocalState>(() => readLocal(mode));
  const [savedFields, setSavedFields] = useState<Fields>(() => readLocal(mode).fields);
  const [savedEvidenceFiles, setSavedEvidenceFiles] = useState<string[]>(() => readLocal(mode).evidenceFiles);
  const [savedProjectType, setSavedProjectType] = useState(() => readLocal(mode).projectType);
  const [tab, setTab] = useState<Tab>("Investment");
  const [toast, setToast] = useState("");
  const isDirty = JSON.stringify(data.fields) !== JSON.stringify(savedFields) || JSON.stringify(data.evidenceFiles) !== JSON.stringify(savedEvidenceFiles) || data.projectType !== savedProjectType;
  const currentFingerprint = assessmentFingerprint(data.fields, data.evidenceFiles);
  const skillReviewCurrent = Boolean(data.skillReviewedFingerprint) && data.skillReviewedFingerprint === currentFingerprint;
  const bmadReviewCurrent = Boolean(data.bmadReviewedFingerprint) && data.bmadReviewedFingerprint === bmadFingerprint(data.fields, data.projectType);
  const unansweredQuestions = data.fields.unansweredQuestions.split("\n").map((item) => item.trim()).filter(Boolean);
  const recordLabel = mode === "case" ? "Business Case" : "Opportunity";
  const sourceId = data.recordId || (mode === "case" ? "bc-climate-alerts" : "opp-climate-alerts");
  const localStage = data.stage;
  const latestDecision = (gate: string) => data.decisions.filter((event) => event.gate === gate).at(-1);
  const hasCurrentDecision = (gate: string, decision: string) => {
    const latest = latestDecision(gate);
    return latest?.decision === `Local simulation: ${decision}` && latest.version === data.inputVersion;
  };
  const opportunityGoCurrent = hasCurrentDecision("Opportunity sponsor GO review", "GO");
  const executiveRecommendationCurrent = hasCurrentDecision("Executive recommendation", "Recommend");
  const fundingAcceptanceCurrent = hasCurrentDecision("Funding acceptance", "Accept funding");
  const projectGateOpen = mode === "case" && executiveRecommendationCurrent && fundingAcceptanceCurrent;
  const metricCompleteness = useMemo(() => [data.fields.kpi, data.fields.baseline, data.fields.target, data.fields.measureOwner].filter(Boolean).length, [data.fields]);

  const update = (key: keyof Fields, value: string) => setData((prior) => ({ ...prior, fields: { ...prior.fields, [key]: value } }));
  const fieldBlockers = () => {
    const issues: string[] = [];
    if (data.fields.title.trim().length < 3) issues.push("Add a title of at least 3 characters.");
    if (data.fields.problem.trim().length < 10) issues.push("Add a description of at least 10 characters.");
    if (!data.fields.segment.trim()) issues.push("Select a business segment.");
    if (!data.fields.type.trim()) issues.push("Select an opportunity type.");
    return issues;
  };
  const reviewBlockers = () => [
    ...(isDirty ? ["Save unsaved fields before review."] : []),
    ...fieldBlockers(),
    ...(!skillReviewCurrent ? ["Record a current local advisory Skill review; any later edits make it stale."] : []),
    ...(unansweredQuestions.length ? [`Resolve ${unansweredQuestions.length} required unanswered question(s).`] : []),
  ];
  const currentReviewBlockers = reviewBlockers();
  const canSubmitReview = currentReviewBlockers.length === 0 && data.stage !== "Submitted for local review" &&
    !opportunityGoCurrent && !executiveRecommendationCurrent && !fundingAcceptanceCurrent;
  const decisionBlockers = (funding = false) => [
    ...reviewBlockers(),
    ...(!(funding ? data.fields.fundingReviewer : data.fields.reviewer).trim() ? [`Enter the named ${funding ? "funding" : "executive"} reviewer for this local simulation.`] : []),
    ...(!(funding ? data.fields.fundingRationale : data.fields.rationale).trim() ? ["Enter a decision rationale."] : []),
    ...(!(funding ? data.fields.fundingEvidence : data.fields.decisionEvidence).trim() ? ["Add decision evidence or a reference."] : []),
  ];
  const save = () => {
    const assessmentChanged = assessmentFingerprint(data.fields, data.evidenceFiles) !== assessmentFingerprint(savedFields, savedEvidenceFiles);
    const changed = assessmentChanged;
    const next = { ...data, stage: data.stage === "Draft" ? "Draft saved locally" : data.stage, inputVersion: data.inputVersion + (changed ? 1 : 0) };
    persistLocal(mode, next);
    setData(next);
    setSavedFields(next.fields);
    setSavedEvidenceFiles(next.evidenceFiles);
    setSavedProjectType(next.projectType);
    setToast("Planning draft saved in this browser preview only.");
  };
  const markAssessmentReviewed = () => {
    if (isDirty) { setToast("Save all fields and evidence before recording assessment freshness."); return; }
    if (!data.fields.skillVersion.trim() || !data.fields.skillFindings.trim()) { setToast("Capture a Skill identifier/version and advisory findings before marking the local assessment current."); return; }
    const next = { ...data, skillReviewedFingerprint: currentFingerprint };
    persistLocal(mode, next);
    setData(next);
    setToast("Manual advisory assessment marked current for this saved input version; no AI Skill was run.");
  };
  const submit = () => {
    const blockers = reviewBlockers();
    if (blockers.length) { setToast(blockers.join(" ")); return; }
    const label = mode === "opportunity" ? "Sponsor / human GO review" : "Executive / funding review";
    const next = { ...data, stage: "Submitted for local review", queue: [...data.queue, `${label} · input v${data.inputVersion} · ${new Date().toLocaleString()}`], decision: "" };
    persistLocal(mode, next);
    setData(next);
    setToast("Submitted to the local preview queue. This is not a real authorization request.");
  };
  const submitFundingReview = () => {
    if (!executiveRecommendationCurrent || isDirty || !skillReviewCurrent || unansweredQuestions.length) {
      setToast("A current executive recommendation, saved fields, current advisory review, and no unanswered questions are required for funding review.");
      return;
    }
    if (!data.fields.fundingReviewer.trim()) { setToast("Assign a funding reviewer before submitting to the local funding queue."); return; }
    const next = { ...data, fundingSubmitted: true, stage: "Funding review submitted · local preview", queue: [...data.queue, `Funding review submitted to local queue · ${data.fields.fundingReviewer.trim()} · input v${data.inputVersion}`] };
    persistLocal(mode, next);
    setData(next);
    setToast("Submitted for separate local funding review. This is not an authorization request.");
  };
  const decide = (decision: "GO" | "Return" | "No-Go" | "Recommend" | "Return executive" | "Reject executive" | "Accept funding" | "Return funding" | "Reject funding") => {
    const isFundingDecision = mode === "case" && decision.includes("funding");
    const blockers = decisionBlockers(isFundingDecision);
    if (blockers.length) { setToast(blockers.join(" ")); return; }
    let next: LocalState;
    const gate = mode === "opportunity" ? "Opportunity sponsor GO review" :
      decision.includes("executive") || decision === "Recommend" ? "Executive recommendation" : "Funding acceptance";
    if (mode === "opportunity" && decision === "GO") next = { ...data, decision: "Local human GO simulation", stage: "GO · local preview", queue: [...data.queue, "Human GO simulation · local only"] };
    else if (mode === "opportunity") next = { ...data, decision: `Local ${decision} simulation`, stage: decision === "Return" ? "Returned · local preview" : "No-Go · local preview", queue: [...data.queue, `${decision} simulation · local only`] };
    else if (decision === "Recommend") next = { ...data, executiveRecommended: true, decision: "Executive recommendation · local simulation", stage: "Executive recommended · funding review remains separate", queue: [...data.queue, "Executive recommendation simulated locally; funding decision still pending"] };
    else if (decision === "Accept funding") next = { ...data, fundingSubmitted: false, fundingAccepted: true, decision: "Funding acceptance · local simulation", stage: "Funding accepted · Draft project handoff available", queue: [...data.queue, "Funding acceptance simulated locally after executive recommendation"] };
    else if (decision === "Return executive" || decision === "Reject executive") next = { ...data, executiveRecommended: false, fundingSubmitted: false, fundingAccepted: false, decision: `Local ${decision} simulation`, stage: decision === "Return executive" ? "Returned for executive review · local preview" : "Executive review declined · local preview", queue: [...data.queue, `${decision} simulation · local only`] };
    else if (decision === "Return funding" || decision === "Return") next = { ...data, fundingSubmitted: false, decision: `Local ${decision} simulation`, stage: "Returned for funding review · local preview", queue: [...data.queue, `${decision} simulation · local only`] };
    else next = { ...data, fundingSubmitted: false, decision: `Local ${decision} simulation`, stage: "Rejected · local preview", queue: [...data.queue, `${decision} simulation · local only`] };
    const historyEvent: LocalDecision = {
      gate, decision: `Local simulation: ${decision}`, version: data.inputVersion,
      reviewer: (isFundingDecision ? data.fields.fundingReviewer : data.fields.reviewer).trim(),
      rationale: (isFundingDecision ? data.fields.fundingRationale : data.fields.rationale).trim(),
      evidence: (isFundingDecision ? data.fields.fundingEvidence : data.fields.decisionEvidence).trim(), at: new Date().toISOString(),
    };
    next = { ...next, decisions: [...data.decisions, historyEvent] };
    persistLocal(mode, next);
    setData(next);
    setToast("Human decision simulation recorded locally; no Allianz authority or approval is granted.");
  };
  const chooseFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const names = Array.from(event.target.files || []).map((file) => file.name);
    setData((prior) => ({ ...prior, evidenceFiles: [...prior.evidenceFiles, ...names] }));
    event.target.value = "";
  };
  const createCase = () => {
    if (!opportunityGoCurrent || isDirty || reviewBlockers().length) {
      setToast("A saved Opportunity with a current local human GO simulation and current advisory review is required.");
      return;
    }
    const newId = `bc-local-${Date.now().toString(36)}`;
    const linkedCase: LocalState = {
      ...initialState, fields: { ...data.fields }, stage: "Draft · linked Opportunity", queue: ["Opportunity information and selected evidence carried into a local Business Case draft"],
      sourceStatus: "Not supplied · new local draft", recordId: newId, sourceOpportunityId: sourceId, evidenceFiles: [...data.evidenceFiles],
    };
    const next = { ...data, stage: "Business Case draft · local preview", queue: [...data.queue, `Linked Business Case ${newId} created locally from ${sourceId}`] };
    persistLocal("case", linkedCase);
    persistLocal("opportunity", next);
    setData(next);
    setToast("Linked Business Case draft created in this preview. The opportunity source status remains unchanged.");
  };
  const makeProjectDraft = () => {
    if (!projectGateOpen || data.stage !== "Funding accepted · Draft project handoff available" || isDirty || !skillReviewCurrent || unansweredQuestions.length || !data.projectType) {
      setToast("A current funded Case, saved planning fields, resolved questions, and project type are required before creating a Draft project.");
      return;
    }
    const next = { ...data, stage: "Draft project · separate approval required", queue: [...data.queue, `${data.projectType || "Project"} draft created after local case acceptance`] };
    persistLocal(mode, next);
    setData(next);
    setToast("Draft project created locally. Project approval remains a separate human gate.");
  };
  const submitProject = () => {
    if (!projectGateOpen || isDirty || !bmadReviewCurrent) {
      setToast("A funded Case, saved planning fields, and an explicitly reviewed current BMAD draft are required before project review.");
      return;
    }
    const next = { ...data, stage: "Project submitted for approval · local preview", queue: [...data.queue, "Draft project submitted to the local project-review queue"] };
    persistLocal(mode, next);
    setData(next);
    setToast("Draft project submitted to a separate local review queue.");
  };
  const approveProject = () => {
    if (data.stage !== "Project submitted for approval · local preview" || !bmadReviewCurrent) return;
    if (!data.fields.projectReviewer.trim() || !data.fields.projectRationale.trim() || !data.fields.projectEvidence.trim()) {
      setToast("Record the separate project reviewer, rationale, and evidence before the local approval simulation.");
      return;
    }
    const event: LocalDecision = { gate: "Separate project approval", decision: "Approved · local simulation", version: data.inputVersion, reviewer: data.fields.projectReviewer.trim(), rationale: data.fields.projectRationale.trim(), evidence: data.fields.projectEvidence.trim(), at: new Date().toISOString() };
    const next = { ...data, projectApproved: true, stage: "Project approved · local simulation", queue: [...data.queue, "Project approval simulated locally"], decisions: [...data.decisions, event] };
    persistLocal(mode, next);
    setData(next);
    setToast("Separate project approval simulated locally; no real project is activated.");
  };
  const startBmad = () => {
    if (!projectGateOpen || data.stage !== "Draft project · separate approval required" || isDirty) return;
    const next = { ...data, bmadStarted: true, stage: "Draft project · BMAD preparation", queue: [...data.queue, "BMAD explicitly started for funded Draft project · local preview"] };
    persistLocal(mode, next);
    setData(next);
    setToast("BMAD preparation started explicitly for the funded Draft project. Content remains user-authored; no app or external artifact is generated.");
  };
  const reviewBmad = () => {
    if (!data.bmadStarted || !projectGateOpen) { setToast("Start BMAD after a funded Case has created its Draft project."); return; }
    if (isDirty) { setToast("Save BMAD content before review."); return; }
    if (data.fields.bmadBrief.trim().length < 100 || data.fields.bmadTechnicalPlan.trim().length < 100) { setToast("Complete a BRD and technical plan of at least 100 characters each before review."); return; }
    if (!data.fields.reviewer.trim() || !data.fields.rationale.trim() || !data.fields.decisionEvidence.trim()) { setToast("Record the BMAD reviewer, rationale, and evidence reference before review."); return; }
    const event: LocalDecision = { gate: "BMAD draft review", decision: "Reviewed · local simulation", version: data.inputVersion, reviewer: data.fields.reviewer.trim(), rationale: data.fields.rationale.trim(), evidence: data.fields.decisionEvidence.trim(), at: new Date().toISOString() };
    const next = { ...data, bmadReviewedFingerprint: bmadFingerprint(data.fields, data.projectType), decisions: [...data.decisions, event], queue: [...data.queue, `BMAD draft review recorded · input v${data.inputVersion}`] };
    persistLocal(mode, next);
    setData(next);
    setToast("BMAD draft review recorded locally. Separate human project approval remains pending.");
  };
  const Field = ({ label, field, multiline = false, placeholder = "Add planning detail" }: { label: string; field: keyof Fields; multiline?: boolean; placeholder?: string }) => (
    <label className={`gvr-field ${multiline ? "gvr-field--wide" : ""}`}><span>{label}</span>
      {multiline ? <textarea value={data.fields[field]} placeholder={placeholder} onChange={(event) => update(field, event.target.value)} rows={3} />
        : <input value={data.fields[field]} placeholder={placeholder} onChange={(event) => update(field, event.target.value)} />}
    </label>
  );

  return <div className={`gvr-record ${embedded ? "gvr-record--embedded" : ""}`}>
    <header className="gvr-heading">
      <div className="gvr-mark"><FileText size={18} /></div>
      <div className="gvr-heading-copy"><div className="gvr-kicker">{recordLabel} <i>/</i> <code>{sourceId}</code></div><h1>{data.fields.title || "Climate adaptation customer prevention alerts"}</h1>
        <p>{mode === "case" ? "Editable investment and value planning, with explicit human gates." : "Progressive opportunity capture, evidence and governed review."}</p></div>
      <div className="gvr-status-stack"><span className="gvr-source">Imported source label · {data.sourceStatus}</span><span className="gvr-local-status">Local planning · {localStage}</span></div>
    </header>
    <div className="gvr-preview-note"><AlertCircle size={15} /><span><strong>Local preview only.</strong> Drafts and decision simulations are browser-local, not persisted authorization. Imported source labels such as “GO baseline” or “Approved baseline” do not establish a fresh/current human approval. No missing history or realized value is inferred.</span></div>
    <div className="gvr-facts">
      <div><small>Segment</small><strong>{data.fields.segment || "Not supplied"}</strong></div>
      <div><small>Value stream</small><strong>{data.fields.stream || "Not supplied"}</strong></div>
      <div><small>{mode === "case" ? "Source Opportunity" : "Local assessment"}</small><strong>{mode === "case" ? data.sourceOpportunityId || "Not linked" : skillReviewCurrent ? `Current for input v${data.inputVersion}` : data.skillReviewedFingerprint ? "Stale after edits" : "Not reviewed"}</strong></div>
      <div><small>Planning state</small><strong>{isDirty ? "Unsaved edits" : "Saved draft"}</strong></div>
    </div>
    <div className="gvr-toolbar"><div><span className="gvr-eyebrow">VALUE GOVERNANCE</span><h2>{tab}</h2></div><div className="gvr-actions"><span className={`gvr-save-state ${isDirty ? "is-dirty" : ""}`}>{isDirty ? "Unsaved changes" : `Saved · v${data.inputVersion}`}</span><button className="gvr-button gvr-button--secondary" type="button" onClick={save}><Save size={14} /> Save draft</button><button className="gvr-button gvr-button--primary" type="button" onClick={submit} disabled={!canSubmitReview}><ShieldCheck size={14} /> Submit for review</button></div></div>
    {currentReviewBlockers.length > 0 && <div className="gvr-inline-blocker" role="status"><AlertCircle size={14} /><span><strong>Review blocked:</strong> {currentReviewBlockers.join(" ")}</span></div>}
    <nav className="gvr-tabs" aria-label={`${recordLabel} workspace sections`} role="tablist">{tabNames.map((name) => <button type="button" role="tab" aria-selected={tab === name} className={tab === name ? "is-active" : ""} onClick={() => setTab(name)} key={name}>{name}</button>)}</nav>
    {tab === "Investment" && <div className="gvr-grid">
      <section className="gvr-panel"><div className="gvr-panel-head"><div><span className="gvr-eyebrow">CAPTURE · REQUIRED DETAIL</span><h3>{recordLabel} information</h3></div><span className="gvr-chip">Editable planning fields</span></div>
        <div className="gvr-form-grid"><Field label="Title" field="title" /><label className="gvr-field"><span>Opportunity type</span><select value={data.fields.type} onChange={(e) => update("type", e.target.value)}><option value="">Select type</option><option>Innovation</option><option>Revenue-generating</option><option>Cost reduction</option><option>Efficiency</option><option>Technology</option><option>Strategic</option></select></label>
          <Field label="Problem" field="problem" multiline /><Field label="Intended outcome" field="outcome" multiline /><Field label="Scope" field="scope" multiline /><Field label="Alternatives considered" field="alternatives" multiline /><Field label="Dependencies" field="dependencies" multiline /><Field label="Risks & mitigations" field="risks" multiline /><Field label="Regulatory context" field="regulatory" multiline />
          <Field label="Sponsor" field="sponsor" /><Field label="Business owner" field="owner" /><Field label="Business segment" field="segment" /><Field label="Value stream" field="stream" />
        </div>
      </section>
      <section className="gvr-panel"><div className="gvr-panel-head"><div><span className="gvr-eyebrow">CAPITAL & BENEFITS</span><h3>Investment assumptions</h3></div><span className="gvr-chip">Forecast ≠ realized</span></div>
        <div className="gvr-form-grid"><label className="gvr-field"><span>Accounting classification</span><select value={data.fields.accounting} onChange={(e) => update("accounting", e.target.value)}><option value="undecided">Undecided</option><option value="capex">CapEx</option><option value="opex">OpEx</option><option value="mixed">Mixed</option></select></label>
          <Field label="Requested investment" field="investment" /><Field label="Currency (ISO)" field="currency" /><Field label="Forecast period" field="period" /><Field label="Implementation cost" field="implementationCost" /><Field label="Recurring annual cost" field="recurringCost" />
          <Field label="Benefit assumptions & source" field="benefitAssumption" multiline /><Field label="Year 1 benefit forecast" field="benefitYear1" /><Field label="Year 2 benefit forecast" field="benefitYear2" /><Field label="Year 3 benefit forecast" field="benefitYear3" />
        </div>
        <div className="gvr-provenance"><CircleHelp size={15} /><p>Forecasts are planning inputs only. No ROI, NPV, payback, approved plan or Finance-validated realized value is calculated or asserted from incomplete inputs.</p></div>
      </section>
    </div>}
    {tab === "Go / No-Go" && <div className="gvr-grid">
      <section className="gvr-panel"><div className="gvr-panel-head"><div><span className="gvr-eyebrow">HUMAN DECISION GATE</span><h3>{mode === "opportunity" ? "Opportunity sponsor review" : "Executive and funding review"}</h3></div><span className="gvr-chip">{data.decision || "No decision recorded"}</span></div>
        <Field label="Assigned reviewer (planning only)" field="reviewer" /><Field label="Reviewer rationale / comments" field="rationale" multiline />
        <div className="gvr-form-grid"><Field label="Strategic fit · score / 100" field="strategicFitScore" /><Field label="Financial case · score / 100" field="financialCaseScore" /><Field label="Outcome / resilience · score / 100" field="outcomesScore" /><Field label="Decision evidence / reference" field="decisionEvidence" multiline /></div>
        <p className="gvr-help">Agent findings can identify gaps; only an explicitly recorded human review simulation advances this local preview. No agent score triggers approval.</p>
        <div className="gvr-readiness"><strong>{currentReviewBlockers.length ? "Review blocked" : "Inputs meet local review checks"}</strong>{currentReviewBlockers.length ? <ul>{currentReviewBlockers.map((issue) => <li key={issue}>{issue}</li>)}</ul> : <span>Required fields saved · manual advisory Skill review current · no unanswered questions</span>}</div>
        {mode === "opportunity" && <><div className="gvr-decision-actions">{(["GO", "Return", "No-Go"] as const).map((value) => <button key={value} type="button" className={value === "GO" ? "gvr-button gvr-button--primary" : "gvr-button gvr-button--secondary"} disabled={data.stage !== "Submitted for local review" || decisionBlockers().length > 0} onClick={() => decide(value)}>{value === "GO" ? <Check size={14} /> : <AlertCircle size={14} />}{value}</button>)}</div></>}
        {mode === "case" && <>
          <section className="gvr-gate-block"><div className="gvr-gate-block-head"><strong>1 · Executive recommendation</strong><span>{executiveRecommendationCurrent ? "Recommended · local simulation" : "No current recommendation"}</span></div><p>Recommendation is advisory to the separate funding decision; it does not accept funding or create a Project.</p>
            <div className="gvr-decision-actions">{(["Recommend", "Return executive", "Reject executive"] as const).map((value) => <button key={value} type="button" className={value === "Recommend" ? "gvr-button gvr-button--primary" : "gvr-button gvr-button--secondary"} disabled={data.stage !== "Submitted for local review" || decisionBlockers().length > 0} onClick={() => decide(value)}>{value}</button>)}</div>
          </section>
          <section className="gvr-gate-block"><div className="gvr-gate-block-head"><strong>2 · Funding acceptance</strong><span>{fundingAcceptanceCurrent ? "Accepted · local simulation" : data.fundingSubmitted ? "Submitted · awaiting separate human decision" : executiveRecommendationCurrent ? "Funding decision not submitted" : "Blocked until executive recommendation"}</span></div>
            <div className="gvr-form-grid"><Field label="Funding reviewer" field="fundingReviewer" /><Field label="Funding rationale" field="fundingRationale" multiline /><Field label="Funding evidence / reference" field="fundingEvidence" multiline /></div>
            <button className="gvr-button gvr-button--secondary" type="button" disabled={!executiveRecommendationCurrent || data.fundingSubmitted || fundingAcceptanceCurrent || isDirty || !skillReviewCurrent || unansweredQuestions.length > 0 || !data.fields.fundingReviewer.trim()} onClick={submitFundingReview}><ShieldCheck size={14} /> Submit to funding review queue</button>
            <div className="gvr-decision-actions">{(["Accept funding", "Return funding", "Reject funding"] as const).map((value) => <button key={value} type="button" className={value === "Accept funding" ? "gvr-button gvr-button--primary" : "gvr-button gvr-button--secondary"} disabled={!data.fundingSubmitted || !executiveRecommendationCurrent || fundingAcceptanceCurrent || decisionBlockers(true).length > 0} onClick={() => decide(value)}>{value}</button>)}</div>
          </section>
        </>}
        <div className="gvr-gate"><ShieldCheck size={17} /><div><strong>Current gate: {data.stage}</strong><span>{data.queue.length ? "Local queue activity shown below; no source decision history is fabricated." : "Submit a saved draft to populate the local review queue."}</span></div></div>
      </section>
      <section className="gvr-panel"><div className="gvr-panel-head"><div><span className="gvr-eyebrow">ACTION INBOX · LOCAL QUEUE</span><h3>Review activity</h3></div><span className="gvr-count">{data.queue.length}</span></div>
        {data.decisions.length > 0 && <div className="gvr-history"><h4>Local decision history</h4>{data.decisions.map((item, index) => <article key={`${item.gate}-${item.at}-${index}`}><div><strong>{item.gate} · {item.decision}</strong><small>Input version {item.version} · {item.at} · {item.reviewer}</small></div><p><b>Rationale:</b> {item.rationale}</p><p><b>Evidence:</b> {item.evidence}</p></article>)}</div>}
        {data.queue.length ? <ol className="gvr-queue">{data.queue.map((item, index) => <li key={`${item}-${index}`}><span>{String(index + 1).padStart(2, "0")}</span><div><strong>{item}</strong><small>Preview event · not an audit or authorization record</small></div></li>)}</ol> : <div className="gvr-empty"><ShieldCheck size={20} /><strong>No local review activity</strong><span>Submit a saved draft to inspect the preview queue.</span></div>}
      </section>
    </div>}
    {tab === "Stakeholders" && <section className="gvr-panel"><div className="gvr-panel-head"><div><span className="gvr-eyebrow">OWNERSHIP & CONTRIBUTION</span><h3>Stakeholder roles</h3></div></div>
      <div className="gvr-form-grid"><Field label="Business sponsor" field="sponsor" /><Field label="Business owner" field="owner" /><Field label="Reviewing executive" field="reviewer" /><Field label="Business segment owner" field="segment" /></div>
      <p className="gvr-help">Names entered here are planning assignments only. No reviewer identity, vote or historical decision is inferred.</p>
    </section>}
    {tab === "Measures" && <section className="gvr-panel"><div className="gvr-panel-head"><div><span className="gvr-eyebrow">OUTCOMES · OKR · KPI</span><h3>Define a measurable outcome</h3></div><span className="gvr-chip">{metricCompleteness}/4 core fields entered</span></div>
      <div className="gvr-form-grid"><Field label="Objective" field="objective" /><Field label="Key result / KPI" field="kpi" /><Field label="Baseline" field="baseline" /><Field label="Target" field="target" /><Field label="Unit" field="unit" /><Field label="Period / target date" field="measurePeriod" /><Field label="Measure owner" field="measureOwner" /><Field label="Evidence reference or definition" field="evidence" multiline /></div>
      <button type="button" className="gvr-button gvr-button--secondary" onClick={() => setToast("Additional KPI row is ready to be captured after this first measure is saved.")}><Plus size={14} /> Add another measure</button>
    </section>}
    {tab === "Skills & evidence" && <div className="gvr-grid">
      <section className="gvr-panel"><div className="gvr-panel-head"><div><span className="gvr-eyebrow">APPLIED SKILLS</span><h3>Assessment provenance</h3></div><span className={`gvr-chip ${!skillReviewCurrent ? "gvr-chip--warn" : ""}`}>{skillReviewCurrent ? "Current · local only" : data.skillReviewedFingerprint ? "Stale after edits" : "Not reviewed"}</span></div>
        <div className="gvr-empty gvr-empty--left"><Sparkles size={19} /><strong>No applied Skill run supplied</strong><span>Skill versions, findings, citations and unanswered questions are not present in this source sample.</span></div>
        <div className="gvr-form-grid"><Field label="Applied Skill / version (planning capture)" field="skillVersion" /><Field label="Assessment findings" field="skillFindings" multiline /><Field label="Unanswered questions" field="unansweredQuestions" multiline /></div>
        <p className="gvr-help">Each non-empty line in Unanswered questions is treated as required and blocks review until resolved. Editing capture or evidence makes the local assessment stale.</p>
        <button className="gvr-button gvr-button--secondary" type="button" disabled={isDirty || !data.fields.skillVersion.trim() || !data.fields.skillFindings.trim()} onClick={markAssessmentReviewed}><Check size={14} /> Mark local advisory assessment current</button>
        <div className="gvr-skill-meta"><span>Input revision <b>v{data.inputVersion}</b></span><span>Assessment freshness <b>{skillReviewCurrent ? "Current for this saved input" : data.skillReviewedFingerprint ? "Stale" : "Not established"}</b></span><span>Decision effect <b>Advisory only · no AI run</b></span></div>
      </section>
      <section className="gvr-panel"><div className="gvr-panel-head"><div><span className="gvr-eyebrow">SUPPORTING MATERIAL</span><h3>Evidence attachments</h3></div><label className="gvr-upload"><Upload size={14} /> Add files<input type="file" multiple onChange={chooseFiles} /></label></div>
        {data.evidenceFiles.length ? <ul className="gvr-files">{data.evidenceFiles.map((file, i) => <li key={`${file}-${i}`}><FileText size={14} />{file}<span>Local selection only</span><button type="button" aria-label={`Remove ${file}`} onClick={() => setData((prior) => ({ ...prior, evidenceFiles: prior.evidenceFiles.filter((_, index) => index !== i) }))}><X size={13} /></button></li>)}</ul> : <div className="gvr-empty"><FileText size={19} /><strong>No evidence attached</strong><span>Source evidence was not supplied. Selected filenames stay in this browser preview.</span></div>}
        <Field label="Evidence notes / links" field="evidence" multiline />
      </section>
    </div>}
    {tab === "Project handoff" && <div className="gvr-grid">
      <section className="gvr-panel"><div className="gvr-panel-head"><div><span className="gvr-eyebrow">GOVERNED PROGRESSION</span><h3>Opportunity → Case → Draft Project</h3></div><span className="gvr-chip">{data.stage}</span></div>
        <ol className="gvr-flow">
          <li className={opportunityGoCurrent || mode === "case" ? "is-done" : ""}><b>01</b><span>Opportunity capture & human GO</span><small>{opportunityGoCurrent ? "Current GO simulation" : mode === "case" ? `Source link · ${data.sourceOpportunityId || "not linked"}` : "Current human gate required"}</small></li>
          <li className={executiveRecommendationCurrent ? "is-done" : ""}><b>02</b><span>Executive recommendation</span><small>{executiveRecommendationCurrent ? "Recorded locally" : "Separate from funding acceptance"}</small></li>
          <li className={fundingAcceptanceCurrent ? "is-done" : ""}><b>03</b><span>Funding acceptance</span><small>{fundingAcceptanceCurrent ? "Recorded locally" : "Required before Draft project"}</small></li>
          <li className={data.bmadStarted ? "is-done" : ""}><b>04</b><span>Draft project & BMAD</span><small>{bmadReviewCurrent ? "BMAD draft reviewed locally" : data.bmadStarted ? "BMAD draft needs review" : "Start explicitly after funded Case"}</small></li>
          <li className={data.projectApproved ? "is-done" : ""}><b>05</b><span>Separate project approval</span><small>{data.projectApproved ? "Simulated locally" : "Pending human gate"}</small></li>
        </ol>
        {mode === "opportunity" && <><p className="gvr-help">Case creation requires this record’s current local GO decision, saved fields, current advisory review, and no unresolved questions.</p><button className="gvr-button gvr-button--primary" type="button" disabled={!opportunityGoCurrent || isDirty || !skillReviewCurrent || unansweredQuestions.length > 0} onClick={createCase}><Plus size={14} /> Create linked Business Case draft</button></>}
        {mode === "case" && <>
          <label className="gvr-field gvr-handoff-select"><span>Project type</span><select value={data.projectType} disabled={!projectGateOpen} onChange={(e) => setData((prior) => ({ ...prior, projectType: e.target.value }))}><option value="">Choose after funding acceptance</option><option value="traditional">Traditional project</option><option value="use-case">Use case (project type)</option></select></label>
          <p className="gvr-help">A use case is still a project. Funding acceptance must be current and the selected type saved before creating its Draft project.</p>
          <button className="gvr-button gvr-button--primary" type="button" disabled={!projectGateOpen || !data.projectType || isDirty || !skillReviewCurrent || unansweredQuestions.length > 0 || data.stage !== "Funding accepted · Draft project handoff available"} onClick={makeProjectDraft}><Plus size={14} /> Create Draft project</button>
          <button className="gvr-button gvr-button--secondary" type="button" disabled={!projectGateOpen || data.stage !== "Draft project · separate approval required" || isDirty} onClick={startBmad}><Sparkles size={14} /> Start BMAD explicitly</button>
          {data.bmadStarted && <div className="gvr-bmad-capture"><div className="gvr-panel-head"><div><span className="gvr-eyebrow">USER-AUTHORED PLANNING</span><h3>BMAD draft · local preview</h3></div><span className={`gvr-chip ${bmadReviewCurrent ? "" : "gvr-chip--warn"}`}>{bmadReviewCurrent ? "Reviewed · current" : "Draft / needs review"}</span></div>
            <p className="gvr-help">No generated application or BMAD content is fabricated. Enter and save the BRD and technical plan, then explicitly record a local review before project submission.</p>
            <div className="gvr-form-grid"><Field label="BRD / project brief (100+ characters)" field="bmadBrief" multiline /><Field label="Technical plan (100+ characters)" field="bmadTechnicalPlan" multiline /><Field label="Open questions" field="bmadQuestions" multiline /><Field label="Assumptions" field="bmadAssumptions" multiline /><Field label="Sources / evidence references" field="bmadSources" multiline /></div>
            <button className="gvr-button gvr-button--secondary" type="button" disabled={isDirty || data.fields.bmadBrief.trim().length < 100 || data.fields.bmadTechnicalPlan.trim().length < 100 || !data.fields.reviewer.trim() || !data.fields.rationale.trim() || !data.fields.decisionEvidence.trim()} onClick={reviewBmad}><Check size={14} /> Record BMAD draft review</button>
          </div>}
          <button className="gvr-button gvr-button--primary" type="button" disabled={!projectGateOpen || isDirty || !bmadReviewCurrent || data.stage !== "Draft project · BMAD preparation"} onClick={submitProject}><ShieldCheck size={14} /> Submit reviewed Draft project</button>
          <p className="gvr-help">Project submission is locked until BMAD has been explicitly started, saved, and reviewed. Approval remains a later, separate human decision.</p>
          {data.stage === "Project submitted for approval · local preview" && <><div className="gvr-form-grid"><Field label="Project approver" field="projectReviewer" /><Field label="Project approval rationale" field="projectRationale" multiline /><Field label="Project approval evidence / reference" field="projectEvidence" multiline /></div>
            <button className="gvr-button gvr-button--secondary" type="button" disabled={!bmadReviewCurrent || isDirty || !data.fields.projectReviewer.trim() || !data.fields.projectRationale.trim() || !data.fields.projectEvidence.trim()} onClick={approveProject}><Check size={14} /> Simulate separate project approval</button></>}
        </>}
      </section>
      <section className="gvr-panel"><div className="gvr-panel-head"><div><span className="gvr-eyebrow">HANDOFF CONTEXT</span><h3>Retained planning links</h3></div></div><dl className="gvr-links"><div><dt>Source Opportunity ID</dt><dd>{mode === "case" ? data.sourceOpportunityId || "Not linked" : sourceId}</dd></div><div><dt>Business segment</dt><dd>{data.fields.segment || "Not supplied"}</dd></div><div><dt>Value stream</dt><dd>{data.fields.stream || "Not supplied"}</dd></div><div><dt>Outcome / KPI</dt><dd>{data.fields.kpi || "Not supplied"}</dd></div><div><dt>Selected evidence</dt><dd>{data.evidenceFiles.length ? data.evidenceFiles.join(", ") : "None attached"}</dd></div><div><dt>Project type</dt><dd>{data.projectType || "Not selected"}</dd></div></dl><p className="gvr-help">No project is active until separate human project approval. A POC or generated application does not replace that decision.</p></section>
    </div>}
    <footer className="gvr-footer"><span><ShieldCheck size={14} /> Source status remains distinct from local planning lifecycle.</span><span>Local preview · no persisted authorization · no AI execution</span></footer>
    {toast && <div className="gvr-toast" role="status">{toast}<button type="button" onClick={() => setToast("")}>Dismiss</button></div>}
  </div>;
}
