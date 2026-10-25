import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Clock3,
  Command,
  FileText,
  FolderKanban,
  Gauge,
  Inbox,
  Layers,
  Lightbulb,
  ListTodo,
  MoreHorizontal,
  Paperclip,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import "./UniversalValueWorkspaceV2.css";

type StageId = "discover" | "plan" | "execute" | "measure" | "optimize";
type WorkTab = "overview" | "kpis" | "evidence";
type AgentTab = "insights" | "math" | "inbox";
type RecordRef = { id: string; status: string; note?: string };

type Journey = {
  id: string;
  title: string;
  segment: string;
  stream: string;
  description: string;
  opportunity?: RecordRef;
  businessCase?: RecordRef;
  project?: RecordRef & { owner?: string; budget?: string; projectType?: string };
  category?: string;
  opportunityInputs?: {
    indicativeReturn?: string;
    indicativeInvestment?: string;
    valueStatement?: string;
    attachments?: string[];
  };
  measures?: { label: string; value: string; kind: "delivery" | "value" }[];
  sourceNote?: string;
  approvalTraceAvailable?: boolean;
};

const stages: {
  id: StageId;
  label: string;
  recordType: string;
  skill: string;
  count: string;
}[] = [
  { id: "discover", label: "Discover", recordType: "Opportunity", skill: "Discovery assessment", count: "3 opportunities" },
  { id: "plan", label: "Plan", recordType: "Business Case", skill: "Investment review", count: "19 cases" },
  { id: "execute", label: "Execute", recordType: "Project", skill: "BMAD · post-approval", count: "Project workspace" },
  { id: "measure", label: "Measure", recordType: "KPI & value", skill: "Value monitoring", count: "4 stream measures" },
  { id: "optimize", label: "Optimize", recordType: "Agent + human review", skill: "Agent → HITL", count: "Human decision" },
];

const startingJourneys: Journey[] = [
  {
    id: "climate-alerts",
    title: "Climate adaptation customer prevention alerts",
    segment: "Property & Casualty",
    stream: "Climate & Resilience Risk Platform",
    description: "Improve prevention and customer resilience through earlier, more connected climate-risk servicing.",
    opportunity: {
      id: "opp-climate-alerts",
      status: "GO baseline",
      note: "Historical intake baseline; named reviewer history was not carried forward.",
    },
    businessCase: {
      id: "bc-climate-alerts",
      status: "Approved baseline",
      note: "Existing link; named funding decision history was not carried forward.",
    },
    project: {
      id: "pr-climate-alerts",
      status: "On Track",
      owner: "Customer Risk Prevention",
      budget: "€15.0M",
      projectType: "Not classified",
    },
    category: "Strategic growth",
    opportunityInputs: { indicativeInvestment: "€15.0M" },
    approvalTraceAvailable: false,
    measures: [
      { label: "OKR achievement", value: "62%", kind: "delivery" },
      { label: "Delivery predictability", value: "82%", kind: "delivery" },
      { label: "Work in progress", value: "35 items", kind: "delivery" },
      { label: "Portfolio velocity", value: "170 pts / PI", kind: "delivery" },
    ],
    sourceNote: "The linked records are present; historical reviewer identity and decision evidence are not.",
  },
  {
    id: "catastrophe-routing",
    title: "Catastrophe claims surge case routing",
    segment: "Property & Casualty",
    stream: "Climate & Resilience Risk Platform",
    description: "Route catastrophe claim surges while maintaining the existing adjuster and settlement authority.",
    businessCase: { id: "bc-climate-catastrophe", status: "Approved baseline" },
    project: {
      id: "pr-climate-catastrophe",
      status: "Critical",
      owner: "Catastrophe Claims Operations",
      budget: "€22.0M",
      projectType: "Not classified",
    },
    category: "Technology",
    approvalTraceAvailable: false,
    measures: [
      { label: "OKR achievement", value: "28%", kind: "delivery" },
      { label: "Delivery predictability", value: "55%", kind: "delivery" },
      { label: "Work in progress", value: "55 items", kind: "delivery" },
      { label: "Cycle time", value: "31 days", kind: "delivery" },
    ],
    sourceNote: "Project and Business Case are linked in the stream; no originating opportunity link is recorded.",
  },
  {
    id: "climate-esg",
    title: "Western & Southern ESG & Compliance Modernization",
    segment: "Property & Casualty",
    stream: "Climate & Resilience Risk Platform",
    description: "Modernize ESG and compliance operations across Western & Southern Europe.",
    businessCase: { id: "bc-climate-esg", status: "Approved baseline" },
    project: { id: "pr-climate-esg", status: "Planning", owner: "ESG & Compliance Office", budget: "€50.0M", projectType: "Not classified" },
    category: "Regulatory",
    measures: [
      { label: "OKR achievement", value: "30%", kind: "delivery" },
      { label: "Delivery predictability", value: "68%", kind: "delivery" },
      { label: "Work in progress", value: "45 items", kind: "delivery" },
      { label: "Portfolio velocity", value: "150 pts / PI", kind: "delivery" },
    ],
    sourceNote: "Project and Business Case are linked in the stream; no originating opportunity link is recorded.",
  },
  {
    id: "climate-ai-ops",
    title: "Western & Southern AI-Powered Operations",
    segment: "Property & Casualty",
    stream: "Climate & Resilience Risk Platform",
    description: "Apply AI-enabled operations to improve service capacity and climate-risk response.",
    businessCase: { id: "bc-climate-ai-ops", status: "Approved baseline" },
    project: { id: "pr-climate-ai-ops", status: "On Track", owner: "Operations Transformation", budget: "€35.0M", projectType: "Not classified" },
    category: "Technology",
    measures: [
      { label: "OKR achievement", value: "44%", kind: "delivery" },
      { label: "Delivery predictability", value: "73%", kind: "delivery" },
      { label: "Work in progress", value: "50 items", kind: "delivery" },
      { label: "Portfolio velocity", value: "190 pts / PI", kind: "delivery" },
    ],
    sourceNote: "Project and Business Case are linked in the stream; no originating opportunity link is recorded.",
  },
  {
    id: "climate-cloud",
    title: "Western & Southern Cloud Modernization",
    segment: "Property & Casualty",
    stream: "Climate & Resilience Risk Platform",
    description: "Modernize cloud foundations supporting the climate resilience portfolio.",
    businessCase: { id: "bc-climate-cloud", status: "Approved baseline" },
    project: { id: "pr-climate-cloud", status: "On Track", owner: "Cloud Platform Office", budget: "€28.0M", projectType: "Not classified" },
    category: "Technology",
    measures: [
      { label: "OKR achievement", value: "50%", kind: "delivery" },
      { label: "Delivery predictability", value: "77%", kind: "delivery" },
      { label: "Work in progress", value: "40 items", kind: "delivery" },
      { label: "Portfolio velocity", value: "180 pts / PI", kind: "delivery" },
    ],
    sourceNote: "Project and Business Case are linked in the stream; no originating opportunity link is recorded.",
  },
  {
    id: "climate-partner-handoff",
    title: "Partner protection distribution-to-servicing handoff",
    segment: "Property & Casualty",
    stream: "Climate & Resilience Risk Platform",
    description: "Improve the handoff between protection distribution and customer servicing.",
    businessCase: { id: "bc-climate-partner-handoff", status: "Approved baseline" },
    project: { id: "pr-climate-partner-handoff", status: "Planning", owner: "Partner Distribution & Servicing", budget: "€18.0M", projectType: "Not classified" },
    category: "Segment operations",
    measures: [
      { label: "OKR achievement", value: "48%", kind: "delivery" },
      { label: "Delivery predictability", value: "70%", kind: "delivery" },
      { label: "Work in progress", value: "28 items", kind: "delivery" },
      { label: "Portfolio velocity", value: "170 pts / PI", kind: "delivery" },
    ],
    sourceNote: "Project and Business Case are linked in the stream; no originating opportunity link is recorded.",
  },
  {
    id: "climate-direct-renewal",
    title: "Allianz Direct policy self-service and renewal handoff",
    segment: "Property & Casualty",
    stream: "Climate & Resilience Risk Platform",
    description: "Improve self-service and renewal handoffs for Allianz Direct customers.",
    businessCase: { id: "bc-climate-direct-renewal", status: "Approved baseline" },
    project: { id: "pr-climate-direct-renewal", status: "At Risk", owner: "Direct Service Operations", budget: "€12.5M", projectType: "Not classified" },
    category: "Segment operations",
    measures: [
      { label: "OKR achievement", value: "53%", kind: "delivery" },
      { label: "Delivery predictability", value: "72.7%", kind: "delivery" },
      { label: "Work in progress", value: "40 items", kind: "delivery" },
      { label: "Portfolio velocity", value: "164 pts / PI", kind: "delivery" },
    ],
    sourceNote: "Project and Business Case are linked in the stream; no originating opportunity link is recorded.",
  },
];

const navItems = [
  { id: "value", label: "Value workspace", icon: Gauge, stage: "measure" as StageId },
  { id: "opportunities", label: "Opportunities", icon: Lightbulb, stage: "discover" as StageId },
  { id: "cases", label: "Business Cases", icon: FileText, stage: "plan" as StageId },
  { id: "projects", label: "Projects", icon: FolderKanban, stage: "execute" as StageId },
  { id: "kpis", label: "KPIs", icon: Activity, stage: "measure" as StageId },
  { id: "program", label: "Program Management", icon: Layers, stage: "execute" as StageId },
  { id: "skills", label: "Skills", icon: Sparkles, stage: "optimize" as StageId },
];

const commands = [
  { id: "new-opportunity", title: "Create a Project Opportunity", detail: "Start a crowdsourced intake", icon: <Plus size={16} /> },
  { id: "inbox", title: "Open the Action Inbox", detail: "Approval and oversight", icon: <Inbox size={16} /> },
  { id: "project-starts", title: "Find projects awaiting approval", detail: "Draft and Pending Approval only", icon: <FolderKanban size={16} /> },
  { id: "kpi-mapping", title: "Inspect KPI and project mapping", detail: "Project, business and organization KPIs", icon: <Target size={16} /> },
  { id: "math", title: "Trace a value calculation", detail: "Open formula, inputs and sources", icon: <Activity size={16} /> },
  { id: "skills", title: "Review lifecycle skills", detail: "Skills applied to this work", icon: <Sparkles size={16} /> },
];

const stageLabel: Record<StageId, string> = {
  discover: "Discover",
  plan: "Plan",
  execute: "Execute",
  measure: "Measure",
  optimize: "Optimize",
};

function statusTone(status?: string) {
  const value = (status ?? "").toLowerCase();
  if (value.includes("critical") || value.includes("rejected")) return "critical";
  if (value.includes("risk")) return "pending";
  if (value.includes("draft") || value.includes("pending") || value.includes("review")) return "pending";
  if (value.includes("approved") || value.includes("go") || value.includes("track")) return "positive";
  return "neutral";
}

export default function UniversalValueWorkspaceV2() {
  const [journeys, setJourneys] = useState(startingJourneys);
  const [selectedJourneyId, setSelectedJourneyId] = useState("climate-alerts");
  const [activeStage, setActiveStage] = useState<StageId>("measure");
  const [activeNav, setActiveNav] = useState("value");
  const [recordQuery, setRecordQuery] = useState("");
  const [programFilter, setProgramFilter] = useState("Draft / Pending");
  const [workTab, setWorkTab] = useState<WorkTab>("kpis");
  const [agentTab, setAgentTab] = useState<AgentTab>("insights");
  const [inboxMode, setInboxMode] = useState<"approvals" | "oversight">("approvals");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [newOpportunityOpen, setNewOpportunityOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [attachments, setAttachments] = useState<string[]>([]);
  const [projectType, setProjectType] = useState("Not classified");
  const [opportunityForm, setOpportunityForm] = useState({
    title: "",
    description: "",
    segment: "Property & Casualty",
    type: "",
    indicativeReturn: "",
    indicativeInvestment: "",
    valueStatement: "",
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(true);
      }
      if (event.key === "Escape") {
        setPaletteOpen(false);
        setNewOpportunityOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const selectedJourney = useMemo(
    () => journeys.find((item) => item.id === selectedJourneyId) ?? journeys[0],
    [journeys, selectedJourneyId],
  );
  const projectStartCount = journeys.filter((journey) => {
    const status = journey.project?.status.toLowerCase() ?? "";
    return status.includes("draft") || status.includes("pending");
  }).length;

  const currentRecord = useMemo(() => {
    if (activeStage === "discover") return selectedJourney.opportunity;
    if (activeStage === "plan") return selectedJourney.businessCase;
    if (activeStage === "execute" || activeStage === "measure" || activeStage === "optimize") {
      return selectedJourney.project;
    }
    return undefined;
  }, [activeStage, selectedJourney]);

  const filteredCommands = commands.filter((item) =>
    `${item.title} ${item.detail}`.toLowerCase().includes(paletteQuery.toLowerCase()),
  );
  const paletteJourneys = paletteQuery.trim()
    ? journeys.filter((item) => `${item.title} ${item.segment} ${item.stream}`.toLowerCase().includes(paletteQuery.toLowerCase()))
    : [];

  const notify = (message: string) => setToast(message);

  const selectNavigation = (id: string, stage: StageId) => {
    setActiveNav(id);
    setActiveStage(stage);
    setWorkTab("overview");
    if (id === "program") notify("Program Management stays in this workspace and filters the same linked project records.");
  };

  const runCommand = (id: string) => {
    setPaletteOpen(false);
    setPaletteQuery("");
    if (id === "new-opportunity") {
      setNewOpportunityOpen(true);
      return;
    }
    if (id === "inbox") {
      setAgentTab("inbox");
      notify("The Action Inbox is open in the review dock.");
      return;
    }
    if (id === "project-starts") {
      setActiveNav("program");
      setActiveStage("execute");
      setWorkTab("overview");
      notify("The project view is focused on Draft and Pending Approval starts.");
      return;
    }
    if (id === "kpi-mapping") {
      setActiveNav("kpis");
      setActiveStage("measure");
      setWorkTab("kpis");
      return;
    }
    if (id === "math") {
      setAgentTab("math");
      return;
    }
    setActiveNav("skills");
    setActiveStage("optimize");
    setAgentTab("insights");
    notify("Lifecycle skill context is shown beside the selected work.");
  };

  const handleCreateOpportunity = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const id = `new-opportunity-${journeys.length + 1}`;
    const newJourney: Journey = {
      id,
      title: opportunityForm.title.trim(),
      segment: opportunityForm.segment,
      stream: "Value stream to be confirmed",
      description: opportunityForm.description.trim(),
      opportunity: { id, status: "Draft" },
      category: opportunityForm.type,
      opportunityInputs: {
        indicativeReturn: opportunityForm.indicativeReturn,
        indicativeInvestment: opportunityForm.indicativeInvestment,
        valueStatement: opportunityForm.valueStatement,
        attachments,
      },
      sourceNote: "This locally created intake is not submitted to an external system.",
    };
    setJourneys((items) => [newJourney, ...items]);
    setSelectedJourneyId(id);
    setActiveNav("opportunities");
    setActiveStage("discover");
    setWorkTab("overview");
    setNewOpportunityOpen(false);
    setAttachments([]);
    setOpportunityForm({
      title: "",
      description: "",
      segment: "Property & Casualty",
      type: "",
      indicativeReturn: "",
      indicativeInvestment: "",
      valueStatement: "",
    });
    notify("Opportunity saved in this preview. Business Case creation remains gated until a human GO decision.");
  };

  const getStageForCommand = (stage: StageId) => {
    setActiveStage(stage);
    setWorkTab(stage === "measure" ? "kpis" : "overview");
  };

  const renderRecordLineage = () => {
    const lineage = [
      { stage: "discover" as StageId, title: "Opportunity", record: selectedJourney.opportunity },
      { stage: "plan" as StageId, title: "Business Case", record: selectedJourney.businessCase },
      { stage: "execute" as StageId, title: "Project", record: selectedJourney.project },
    ];
    return (
      <div className="uv2-lineage" aria-label="Opportunity to Business Case to Project record lineage">
        {lineage.map((item, index) => (
          <div className="uv2-lineage-step-wrap" key={item.title}>
            <button
              className={`uv2-lineage-step ${activeStage === item.stage || (item.stage === "execute" && (activeStage === "measure" || activeStage === "optimize")) ? "is-current" : ""} ${item.record ? "has-record" : "is-missing"}`}
              onClick={() => getStageForCommand(item.stage)}
              type="button"
            >
              <span className="uv2-lineage-top">
                <span className="uv2-lineage-kind">{item.title}</span>
                <span className={`uv2-status uv2-status--${statusTone(item.record?.status)}`}>
                  {item.record?.status ?? "Not created"}
                </span>
              </span>
              <strong>{item.record ? selectedJourney.title : "Awaiting gate"}</strong>
              <small>{item.record?.id ?? "No linked record"}</small>
            </button>
            {index < lineage.length - 1 && <ArrowRight className="uv2-lineage-arrow" size={17} aria-hidden="true" />}
          </div>
        ))}
      </div>
    );
  };

  const renderOpportunityStage = () => {
    if (!selectedJourney.opportunity) {
      return (
        <div className="uv2-gate-panel">
          <div className="uv2-gate-icon"><Lightbulb size={19} /></div>
          <div>
            <span className="uv2-eyebrow">DISCOVER · OPPORTUNITY INTAKE</span>
            <h3>No Project Opportunity is linked to this work yet</h3>
            <p>Create an opportunity first. Its required fields are title, basic description, business segment and opportunity type. Indicative return, requested investment, value measures and files are optional.</p>
            <button className="uv2-button uv2-button--primary" onClick={() => setNewOpportunityOpen(true)} type="button"><Plus size={15} /> Create Project Opportunity</button>
          </div>
        </div>
      );
    }
    return (
      <div className="uv2-content-grid">
        <section className="uv2-detail-section">
          <div className="uv2-section-heading">
            <div><span className="uv2-eyebrow">PROJECT OPPORTUNITY</span><h3>Initial intake</h3></div>
            <span className={`uv2-status uv2-status--${statusTone(selectedJourney.opportunity.status)}`}>{selectedJourney.opportunity.status}</span>
          </div>
          <dl className="uv2-field-list">
            <div><dt>Opportunity type</dt><dd>{selectedJourney.category ?? "Not supplied"}</dd></div>
            <div><dt>Business segment</dt><dd>{selectedJourney.segment}</dd></div>
            <div><dt>Value stream</dt><dd>{selectedJourney.stream}</dd></div>
            <div><dt>Indicative return</dt><dd>{selectedJourney.opportunityInputs?.indicativeReturn || "Not supplied"}</dd></div>
            <div><dt>Indicative investment</dt><dd>{selectedJourney.opportunityInputs?.indicativeInvestment || "Not supplied"}</dd></div>
          </dl>
          <div className="uv2-description"><strong>Opportunity statement</strong><p>{selectedJourney.description}</p></div>
          {selectedJourney.opportunityInputs?.valueStatement && <div className="uv2-description"><strong>Indicative value statement</strong><p>{selectedJourney.opportunityInputs.valueStatement}</p></div>}
          {!!selectedJourney.opportunityInputs?.attachments?.length && <div className="uv2-attached-files"><Paperclip size={14} /> {selectedJourney.opportunityInputs.attachments.join(", ")}</div>}
        </section>
        <section className="uv2-detail-section uv2-assessment-section">
          <div className="uv2-section-heading"><div><span className="uv2-eyebrow">ASSESSMENT</span><h3>Agent findings stay advisory</h3></div><ShieldCheck size={18} /></div>
          <div className="uv2-agent-finding"><Sparkles size={16} /><p>Check that the expected outcome has an observable baseline, an accountable owner and a segment-level value proposition.</p></div>
          <div className="uv2-divider" />
          <p className="uv2-help-copy">Missing information can be requested through review. An agent does not promote the opportunity or create a Business Case on its own.</p>
          <button className="uv2-button uv2-button--soft" onClick={() => setAgentTab("inbox")} type="button"><Inbox size={15} /> Request human review</button>
        </section>
      </div>
    );
  };

  const renderBusinessCaseStage = () => {
    if (!selectedJourney.businessCase) {
      const canCreate = selectedJourney.opportunity?.status.toLowerCase().includes("go");
      return (
        <div className="uv2-gate-panel">
          <div className="uv2-gate-icon"><FileText size={19} /></div>
          <div>
            <span className="uv2-eyebrow">PLAN · BUSINESS CASE</span>
            <h3>{canCreate ? "The opportunity is ready for a Business Case" : "Business Case is held behind the opportunity gate"}</h3>
            <p>{canCreate ? "Carry forward the opportunity, value measures and supporting files. Business Case quality review and executive voting remain separate human gates." : "A Project Opportunity must exist and receive a human GO decision before a Business Case can be created."}</p>
            <button className="uv2-button uv2-button--primary" disabled={!canCreate} onClick={() => notify("Business Case draft created locally; no record was sent to the application.")} type="button"><Plus size={15} /> Create Business Case</button>
            {!canCreate && <small className="uv2-gate-note">Available after an opportunity is submitted and marked GO.</small>}
          </div>
        </div>
      );
    }
    return (
      <div className="uv2-content-grid">
        <section className="uv2-detail-section">
          <div className="uv2-section-heading">
            <div><span className="uv2-eyebrow">BUSINESS CASE · INVESTMENT</span><h3>Investment record</h3></div>
            <span className={`uv2-status uv2-status--${statusTone(selectedJourney.businessCase.status)}`}>{selectedJourney.businessCase.status}</span>
          </div>
          <div className="uv2-investment-summary">
            <div><small>Segment</small><strong>{selectedJourney.segment}</strong></div>
            <div><small>Investment</small><strong>{selectedJourney.project?.budget ?? "Not supplied"}</strong></div>
            <div><small>ROI / payback</small><strong>Not supplied</strong></div>
          </div>
          <div className="uv2-description"><strong>Business outcome</strong><p>{selectedJourney.description}</p></div>
          <div className="uv2-note-strip"><CircleAlert size={15} /><span>Forecast, capacity, cash-converted and Finance-validated value stay separate. Only adopted benefits roll up.</span></div>
        </section>
        <section className="uv2-detail-section">
          <div className="uv2-section-heading"><div><span className="uv2-eyebrow">HUMAN GATES</span><h3>Review sequence</h3></div><ListTodo size={18} /></div>
          <div className="uv2-gate-row"><span className="uv2-gate-number">01</span><div><strong>Business sponsor review</strong><small>Decision and rationale recorded in the Action Inbox</small></div><span className="uv2-mini-state">Review</span></div>
          <div className="uv2-gate-row"><span className="uv2-gate-number">02</span><div><strong>Funding approval</strong><small>Separate funding gate; creates a project only when approved</small></div><span className="uv2-mini-state">Funding</span></div>
          <div className="uv2-gate-row"><span className="uv2-gate-number">03</span><div><strong>Project creation</strong><small>Business segment and project type are carried forward</small></div><span className="uv2-mini-state">Gated</span></div>
          <button className="uv2-button uv2-button--soft" onClick={() => setAgentTab("inbox")} type="button"><Inbox size={15} /> Open review gates</button>
        </section>
      </div>
    );
  };

  const renderProjectStage = () => {
    if (!selectedJourney.project) {
      return (
        <div className="uv2-gate-panel">
          <div className="uv2-gate-icon"><FolderKanban size={19} /></div>
          <div>
            <span className="uv2-eyebrow">EXECUTE · PROJECT</span>
            <h3>No project is created before funding approval</h3>
            <p>An approved Business Case creates the project record. The project remains in draft or pending approval until the human review gate is complete and its business segment is assigned.</p>
            <button className="uv2-button uv2-button--disabled" disabled type="button"><Plus size={15} /> Create project after funding gate</button>
          </div>
        </div>
      );
    }
    return (
      <div className="uv2-content-grid">
        <section className="uv2-detail-section">
          <div className="uv2-section-heading">
            <div><span className="uv2-eyebrow">PROJECT · DELIVERY RECORD</span><h3>Project foundation</h3></div>
            <span className={`uv2-status uv2-status--${statusTone(selectedJourney.project.status)}`}>{selectedJourney.project.status}</span>
          </div>
          <dl className="uv2-field-list">
            <div><dt>Business segment</dt><dd>{selectedJourney.segment}</dd></div>
            <div><dt>Value stream</dt><dd>{selectedJourney.stream}</dd></div>
            <div><dt>Project owner</dt><dd>{selectedJourney.project.owner ?? "Not assigned"}</dd></div>
            <div><dt>Business Case</dt><dd>{selectedJourney.businessCase?.id ?? "Not linked"}</dd></div>
          </dl>
          <div className="uv2-project-type">
            <div><strong>Project type</strong><small>Select Use case or Standard project after funding approval.</small></div>
            <div className="uv2-segmented">
              <button className={projectType === "Use case" ? "is-selected" : ""} disabled={selectedJourney.approvalTraceAvailable !== true} onClick={() => setProjectType("Use case")} type="button">Use case</button>
              <button className={projectType === "Standard project" ? "is-selected" : ""} disabled={selectedJourney.approvalTraceAvailable !== true} onClick={() => setProjectType("Standard project")} type="button">Standard project</button>
            </div>
            {selectedJourney.approvalTraceAvailable !== true && <small className="uv2-gate-note">Type selection unlocks after funding acceptance is verified.</small>}
          </div>
        </section>
        <section className="uv2-detail-section">
          <div className="uv2-section-heading"><div><span className="uv2-eyebrow">PROJECT PLAN</span><h3>Make the project ready</h3></div><FolderKanban size={18} /></div>
          <p className="uv2-help-copy">A project template provides a populated starting plan, not an empty segment card. Choose a pattern, then review the generated plan before publishing it.</p>
          <div className="uv2-template-list">
            <button type="button" onClick={() => notify("SAP implementation template selected in this preview.")}><span className="uv2-template-mark">SAP</span><span><strong>SAP implementation</strong><small>Scope, data, controls and cutover milestones</small></span><ChevronRight size={16} /></button>
            <button type="button" onClick={() => notify("AI-enabled project template selected in this preview.")}><span className="uv2-template-mark uv2-template-mark--blue">AI</span><span><strong>AI-enabled project</strong><small>Model, human controls, data and adoption plan</small></span><ChevronRight size={16} /></button>
          </div>
          <button className="uv2-button uv2-button--soft" disabled={selectedJourney.approvalTraceAvailable !== true} onClick={() => notify("BMAD starts only after a confirmed accepted project. No external generator was called.")} type="button"><Sparkles size={15} /> Start BMAD after acceptance</button>
          {selectedJourney.approvalTraceAvailable !== true && <small className="uv2-gate-note">Locked until the human acceptance event is traceable.</small>}
        </section>
      </div>
    );
  };

  const renderKpiStage = () => {
    if (!selectedJourney.project) {
      return (
        <div className="uv2-gate-panel">
          <div className="uv2-gate-icon"><Target size={19} /></div>
          <div><span className="uv2-eyebrow">MEASURE · KPI MAPPING</span><h3>Project KPIs follow the project record</h3><p>KPIs can be created or updated directly or through the provided spreadsheet workflow, then linked to an organization, a business or a specific project.</p><button className="uv2-button uv2-button--disabled" disabled type="button">Select an approved project first</button></div>
        </div>
      );
    }
    const contributingProjects = journeys.filter((journey) => journey.stream === selectedJourney.stream && journey.project);
    return (
      <div className="uv2-kpi-view">
        <div className="uv2-kpi-headline">
          <div><span className="uv2-eyebrow">PROJECT-LEVEL KPI LINK</span><h3>Project indicators are not the same as value KPIs</h3><p>Keep the project’s delivery signals distinct from business outcomes. Link a project KPI explicitly; stream-level measures remain cross-cutting.</p></div>
          <button className="uv2-button uv2-button--soft" onClick={() => notify("KPI association is opened in the same project context; no KPI record was changed in this preview.")} type="button"><Plus size={15} /> Attach KPI</button>
        </div>
        <div className="uv2-kpi-columns">
          <section className="uv2-kpi-column">
            <div className="uv2-kpi-column-header"><div><Target size={17} /><strong>Business KPIs on this project</strong></div><span className="uv2-count-badge">0 direct links</span></div>
            <div className="uv2-empty-kpi"><div className="uv2-empty-mark"><Target size={18} /></div><strong>No direct project KPI link is recorded</strong><p>Attach an existing business KPI or define a project-level KPI with baseline, target, source, owner and measurement period.</p><button onClick={() => notify("KPI create flow would capture the same required baseline, target and source fields.")} type="button">Add project KPI <ArrowRight size={14} /></button></div>
          </section>
          <section className="uv2-kpi-column">
            <div className="uv2-kpi-column-header"><div><Layers size={17} /><strong>Value stream measures</strong></div><span className="uv2-count-badge">4 linked</span></div>
            {(selectedJourney.measures ?? []).map((measure) => (
              <div className="uv2-measure-row" key={measure.label}>
                <div><strong>{measure.label}</strong><small>Project delivery indicator</small></div><b>{measure.value}</b>
              </div>
            ))}
            <p className="uv2-small-note">These measures describe delivery performance. They do not count as Finance-validated realized value.</p>
          </section>
        </div>
        <section className="uv2-contributors">
          <div className="uv2-contributors-head">
            <div><span className="uv2-eyebrow">VALUE STREAM CONTRIBUTION</span><h3>Projects behind these measures</h3></div>
            <span className="uv2-count-badge">{contributingProjects.length} linked projects</span>
          </div>
          <div className="uv2-contributors-table">
            <div className="uv2-contributors-row uv2-contributors-row--header"><span>Project</span><span>Business segment</span><span>Delivery signal</span><span>Status</span></div>
            {contributingProjects.map((journey) => (
              <button className={`uv2-contributors-row ${selectedJourney.id === journey.id ? "is-selected" : ""}`} key={journey.id} onClick={() => { setSelectedJourneyId(journey.id); setActiveStage("measure"); setActiveNav("kpis"); setWorkTab("kpis"); }} type="button">
                <strong>{journey.title}</strong><span>{journey.segment}</span><span>{journey.measures?.find((measure) => measure.label === "Delivery predictability")?.value ?? "—"} predictability</span><span className={`uv2-status uv2-status--${statusTone(journey.project?.status)}`}>{journey.project?.status}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  };

  const renderEvidenceStage = () => (
    <div className="uv2-content-grid">
      <section className="uv2-detail-section">
        <div className="uv2-section-heading"><div><span className="uv2-eyebrow">SOURCE & ASSUMPTIONS</span><h3>Evidence that travels with the record</h3></div><Paperclip size={18} /></div>
        <div className="uv2-evidence-row"><span className="uv2-evidence-icon"><FileText size={16} /></span><div><strong>Source record</strong><small>{selectedJourney.opportunity?.id ?? selectedJourney.businessCase?.id ?? selectedJourney.project?.id ?? "No linked source"}</small></div><span className="uv2-evidence-state">Linked</span></div>
        <div className="uv2-evidence-row"><span className="uv2-evidence-icon"><Building2 size={16} /></span><div><strong>Business segment</strong><small>{selectedJourney.segment}</small></div><span className="uv2-evidence-state">Mapped</span></div>
        <div className="uv2-evidence-row"><span className="uv2-evidence-icon"><Layers size={16} /></span><div><strong>Value stream</strong><small>{selectedJourney.stream}</small></div><span className="uv2-evidence-state">Cross-cutting</span></div>
        <p className="uv2-small-note">{selectedJourney.sourceNote ?? "Record evidence and review history are shown separately from agent analysis."}</p>
      </section>
      <section className="uv2-detail-section">
        <div className="uv2-section-heading"><div><span className="uv2-eyebrow">ATTACHMENTS</span><h3>Supporting documents</h3></div><Paperclip size={18} /></div>
        <div className="uv2-attachment-empty"><div className="uv2-empty-mark"><Paperclip size={17} /></div><strong>No source document is linked here</strong><p>Documents may be attached to the Project Opportunity and carried into the Business Case review.</p><button className="uv2-button uv2-button--soft" onClick={() => setNewOpportunityOpen(true)} type="button"><Plus size={15} /> Add an attachment</button></div>
      </section>
    </div>
  );

  const renderOptimizeStage = () => (
    <div className="uv2-optimize-view">
      <div className="uv2-optimize-banner">
        <span className="uv2-optimize-icon"><Sparkles size={17} /></span>
        <div><span className="uv2-eyebrow">VALUE AGENT · PORTFOLIO SIGNAL</span><h3>Inspect the critical project before changing the stream forecast</h3><p>Catastrophe claims surge case routing is marked Critical in this value stream. Compare its delivery indicators with the approved Business Case and linked KPIs before proposing a change.</p></div>
        <span className="uv2-status uv2-status--critical">Critical</span>
      </div>
      <div className="uv2-optimize-detail">
        <div><span className="uv2-eyebrow">AGENT TRACE</span><strong>Inputs checked</strong><p>Project status · segment · stream · delivery indicators · Business Case link</p></div>
        <div><span className="uv2-eyebrow">BOUNDARY</span><strong>Proposal only</strong><p>Agent analysis does not edit a project, change an approved assumption or create an approval.</p></div>
        <button className="uv2-button uv2-button--primary" onClick={() => { setAgentTab("inbox"); notify("Recommendation routed to the Action Inbox for human review."); }} type="button"><Inbox size={15} /> Send to Action Inbox</button>
      </div>
      <div className="uv2-recommendation-row"><Lightbulb size={16} /><span><strong>Recommended next step:</strong> review project-level KPI mapping, then decide whether a scenario should be simulated in an isolated copy.</span><button onClick={() => setWorkTab("kpis")} type="button">Open KPI mapping <ArrowRight size={14} /></button></div>
    </div>
  );

  const renderProgramManagement = () => {
    const projectJourneys = journeys.filter((journey) => journey.project);
    const filtered = projectJourneys.filter((journey) => {
      const status = journey.project?.status.toLowerCase() ?? "";
      if (programFilter === "Draft / Pending") return status.includes("draft") || status.includes("pending");
      if (programFilter === "Active") return !status.includes("draft") && !status.includes("pending") && !status.includes("reject");
      if (programFilter === "Rejected") return status.includes("reject");
      return true;
    });
    return (
      <div className="uv2-program-view">
        <div className="uv2-program-head">
          <div><span className="uv2-eyebrow">PROGRAM MANAGEMENT · PROJECT OVERSIGHT</span><h3>Project starts and delivery at a glance</h3><p>Draft and Pending Approval records are separated from approved, active projects.</p></div>
          <button className="uv2-button uv2-button--soft" onClick={() => setProgramFilter("All projects")} type="button"><FolderKanban size={15} /> View all projects</button>
        </div>
        <div className="uv2-program-filters" role="tablist" aria-label="Filter projects by status">
          {["Draft / Pending", "Active", "Rejected", "All projects"].map((filter) => <button key={filter} className={programFilter === filter ? "is-selected" : ""} onClick={() => setProgramFilter(filter)} type="button">{filter}{filter === "Draft / Pending" && <b>{projectJourneys.filter((journey) => /draft|pending/i.test(journey.project?.status ?? "")).length}</b>}</button>)}
        </div>
        {filtered.length === 0 ? (
          <div className="uv2-program-empty"><div className="uv2-empty-mark"><FolderKanban size={18} /></div><div><strong>No projects are awaiting approval in this value stream</strong><p>The project-start list includes only records in Draft or Pending Approval. Approved active projects remain available in the adjacent view.</p></div><button className="uv2-button uv2-button--soft" onClick={() => setProgramFilter("All projects")} type="button">View all projects <ArrowRight size={14} /></button></div>
        ) : (
          <div className="uv2-project-table">
            <div className="uv2-project-table-head"><span>Project</span><span>Business segment</span><span>Linked Business Case</span><span>Status</span><span /></div>
            {filtered.map((journey) => (
              <div className="uv2-project-table-row" key={journey.id}>
                <strong>{journey.title}</strong><span>{journey.segment}</span><span>{journey.businessCase?.id ?? "Not linked"}</span><span className={`uv2-status uv2-status--${statusTone(journey.project?.status)}`}>{journey.project?.status}</span>
                <button onClick={() => { setSelectedJourneyId(journey.id); setActiveNav("projects"); setActiveStage("execute"); setWorkTab("overview"); }} type="button">Open <ArrowRight size={13} /></button>
              </div>
            ))}
          </div>
        )}
        <div className="uv2-program-footnote"><ShieldCheck size={14} /> Value stream is a cross-cutting grouping. Every project also has its own business segment and direct KPI links.</div>
      </div>
    );
  };

  const renderStageContent = () => {
    if (activeNav === "program" && activeStage === "execute") return renderProgramManagement();
    if (workTab === "evidence") return renderEvidenceStage();
    if (workTab === "kpis" || activeStage === "measure") return renderKpiStage();
    if (activeStage === "discover") return renderOpportunityStage();
    if (activeStage === "plan") return renderBusinessCaseStage();
    if (activeStage === "execute") return renderProjectStage();
    return renderOptimizeStage();
  };

  const renderAgentContent = () => {
    if (agentTab === "math") {
      return (
        <div className="uv2-agent-content uv2-math-content">
          <span className="uv2-eyebrow">MATHEMATICAL AUDIT</span>
          <h3>Realized value (€)</h3>
          <div className="uv2-formula"><span>Δ FTE efficiency × cost / FTE</span><b>+</b><span>third-party spend reduction</span><b>−</b><span>technology amortization</span></div>
          <p className="uv2-small-note">Formula supplied for the VRO value tree. A forecast is not realized value until the benefit is adopted and Finance validates it.</p>
          <div className="uv2-input-table">
            <div className="uv2-table-header"><span>Input</span><span>Evidence source</span></div>
            <div><span>FTE efficiency delta</span><span>Operational KPI</span></div>
            <div><span>Cost / FTE</span><span>Finance assumption</span></div>
            <div><span>Third-party reduction</span><span>Contract / rate card</span></div>
            <div><span>Technology amortization</span><span>CapEx and tax treatment</span></div>
          </div>
          <button className="uv2-text-action" type="button" onClick={() => setWorkTab("evidence")}>Inspect linked evidence <ArrowRight size={14} /></button>
        </div>
      );
    }
    if (agentTab === "inbox") {
      return (
        <div className="uv2-agent-content uv2-inbox-content">
          <div className="uv2-inbox-heading"><div><span className="uv2-eyebrow">HUMAN REVIEW</span><h3>Action Inbox</h3></div><span className="uv2-inbox-count">Approval + oversight</span></div>
          <div className="uv2-inbox-tabs"><button className={inboxMode === "approvals" ? "is-selected" : ""} onClick={() => setInboxMode("approvals")} type="button">Approvals</button><button className={inboxMode === "oversight" ? "is-selected" : ""} onClick={() => setInboxMode("oversight")} type="button">Oversight</button></div>
          {inboxMode === "oversight" ? (
            <div className="uv2-oversight-list">
              <div><span className="uv2-oversight-mark"><Sparkles size={14} /></span><span><strong>Agent proposals</strong><small>Proposed changes wait for a person to apply them.</small></span></div>
              <div><span className="uv2-oversight-mark"><Layers size={14} /></span><span><strong>Scenario runs</strong><small>Simulations use an isolated copy; source records stay unchanged.</small></span></div>
              <div><span className="uv2-oversight-mark"><Activity size={14} /></span><span><strong>Skill execution trace</strong><small>Keep the skill version, inputs, evidence and resulting recommendation visible.</small></span></div>
              <div className="uv2-review-boundary"><ShieldCheck size={15} /><span>Analysis runs after material saves, not on every keystroke.</span></div>
            </div>
          ) : (
            <>
              <div className="uv2-review-card"><div className="uv2-review-icon uv2-review-icon--gold"><Clock3 size={16} /></div><div><span className="uv2-review-type">OPPORTUNITY GATE</span><strong>GO / hold / no-go decision</strong><p>Review assessment answers, skill findings and evidence. Record a rationale before progression.</p><button type="button" onClick={() => { setActiveStage("discover"); setActiveNav("opportunities"); }}>Review opportunity <ArrowRight size={13} /></button></div></div>
              <div className="uv2-review-card"><div className="uv2-review-icon"><ShieldCheck size={16} /></div><div><span className="uv2-review-type">FUNDING GATE</span><strong>Business Case funding decision</strong><p>Funding approval is separate from sponsor review. An approved funding decision creates the linked project.</p><button type="button" onClick={() => { setActiveStage("plan"); setActiveNav("cases"); }}>Review Business Case <ArrowRight size={13} /></button></div></div>
              <div className="uv2-review-boundary"><ShieldCheck size={15} /><span>Agents recommend. A person decides and applies changes.</span></div>
            </>
          )}
        </div>
      );
    }
    return (
      <div className="uv2-agent-content">
        <div className="uv2-agent-title"><span className="uv2-agent-spark"><Sparkles size={17} /></span><div><span className="uv2-eyebrow">VALUE AGENT</span><h3>Portfolio insight</h3></div><span className="uv2-agent-live"><i /> Analysis</span></div>
        <div className="uv2-insight-card">
          <div className="uv2-insight-card-top"><span className="uv2-insight-tag"><CircleAlert size={12} /> DELIVERY SIGNAL</span><button aria-label="More insight actions" type="button" onClick={() => notify("Recommendation options: inspect evidence or route for human review.")}><MoreHorizontal size={17} /></button></div>
          <strong>Catastrophe claims surge case routing</strong>
          <p>Critical project status in the Climate &amp; Resilience Risk Platform.</p>
          <div className="uv2-insight-separator" />
          <p>Compare delivery indicators with the case baseline and linked KPIs before updating portfolio forecasts.</p>
          <button className="uv2-text-action" onClick={() => { setSelectedJourneyId("catastrophe-routing"); setActiveStage("optimize"); }} type="button">Inspect project drivers <ArrowRight size={14} /></button>
        </div>
        <div className="uv2-agent-skill">
          <div><Sparkles size={15} /><strong>Applied skill</strong></div>
          <span>Value Realization Contract · v1.0</span>
          <small>Meaningful changes only · recommendation routed to human review</small>
        </div>
        <div className="uv2-agent-footer">
          <button className="uv2-button uv2-button--primary uv2-button--wide" onClick={() => setAgentTab("inbox")} type="button"><Inbox size={15} /> Open Action Inbox</button>
          <small>Agent findings do not mutate the source record.</small>
        </div>
      </div>
    );
  };

  const currentTitle = currentRecord
    ? selectedJourney.title
    : activeStage === "plan"
      ? "Business Case"
      : activeStage === "execute"
        ? "Project"
        : "Project Opportunity";

  const currentStatus = currentRecord?.status;

  return (
    <div className="uv2-app">
      <header className="uv2-topbar">
        <div className="uv2-brand-lockup">
          <div className="uv2-brand-mark"><span /></div>
          <div><strong>Allianz Value</strong><small>Value Office</small></div>
        </div>
        <div className="uv2-topbar-context"><span>Portfolio workbench</span><ChevronDown size={14} /></div>
        <button className="uv2-command-trigger" onClick={() => setPaletteOpen(true)} type="button">
          <Search size={16} /><span>Search records, open a workspace, or run an action</span><kbd><Command size={12} /> K</kbd>
        </button>
        <button className="uv2-inbox-trigger" onClick={() => setAgentTab("inbox")} type="button"><Inbox size={16} /><span>Action Inbox</span></button>
        <button className="uv2-top-icon" aria-label="Notifications" onClick={() => notify("No new notifications.")} type="button"><Bell size={17} /></button>
        <button className="uv2-avatar" aria-label="Open account">VO</button>
      </header>

      <div className="uv2-workspace">
        <nav className="uv2-nav-rail" aria-label="Workspace shortcuts">
          <div className="uv2-rail-label">WORK</div>
          {navItems.map(({ id, label, icon: Icon, stage }) => (
            <button
              key={id}
              className={`uv2-nav-item ${activeNav === id ? "is-active" : ""}`}
              onClick={() => selectNavigation(id, stage)}
              title={label}
              type="button"
            >
              <Icon size={17} /><span>{label}</span>
            </button>
          ))}
          <div className="uv2-nav-spacer" />
          <button className="uv2-nav-item uv2-nav-inbox" onClick={() => setAgentTab("inbox")} type="button"><Inbox size={17} /><span>Action Inbox</span></button>
          <button className="uv2-nav-item" onClick={() => notify("Workspace settings are part of the shared application shell.")} type="button"><Settings size={17} /><span>Settings</span></button>
        </nav>

        <aside className="uv2-records-panel">
          <div className="uv2-stream-context">
            <div className="uv2-stream-title-row"><span className="uv2-eyebrow">VALUE STREAM · CROSS-CUTTING</span><button aria-label="Choose value stream" onClick={() => notify("Value stream selector stays in context; it does not become a lifecycle stage.")} type="button"><ChevronDown size={14} /></button></div>
            <h2>Climate &amp; Resilience Risk Platform</h2>
            <p>Reduce climate-related exposure and improve customer resilience through prevention, risk insight and connected servicing.</p>
            <div className="uv2-stream-health"><span className="uv2-status uv2-status--critical">Critical</span><small>Stream health</small></div>
            <div className="uv2-stream-stats"><span><b>7</b> projects</span><span><b>7</b> cases</span><span><b>4</b> measures</span></div>
          </div>

          <div className="uv2-record-list-head">
            <div><span className="uv2-eyebrow">IN THIS WORKSPACE</span><h3>Linked work</h3></div>
            <button aria-label="More record options" onClick={() => notify("Filter by lifecycle stage, segment, status or owner.")} type="button"><MoreHorizontal size={18} /></button>
          </div>
          <div className="uv2-record-search"><Search size={14} /><input aria-label="Find linked work" placeholder="Find linked work" value={recordQuery} onChange={(event) => setRecordQuery(event.target.value)} /></div>
          <div className="uv2-journey-list">
            {journeys.filter((journey) => `${journey.title} ${journey.segment} ${journey.stream}`.toLowerCase().includes(recordQuery.toLowerCase())).map((journey) => {
              const primaryStatus = journey.project?.status ?? journey.businessCase?.status ?? journey.opportunity?.status;
              return (
                <button
                  key={journey.id}
                  className={`uv2-journey-row ${selectedJourneyId === journey.id ? "is-selected" : ""}`}
                  onClick={() => { setSelectedJourneyId(journey.id); setProjectType(journey.project?.projectType ?? "Not classified"); }}
                  type="button"
                >
                  <span className="uv2-journey-mark">{journey.project ? <FolderKanban size={16} /> : journey.businessCase ? <FileText size={16} /> : <Lightbulb size={16} />}</span>
                  <span className="uv2-journey-copy"><strong>{journey.title}</strong><small>{journey.segment} · {journey.stream}</small><span className="uv2-journey-chain">{journey.opportunity ? "Opportunity" : "No Opportunity"} <i>→</i> {journey.businessCase ? "Business Case" : "No Case"} <i>→</i> {journey.project ? "Project" : "No Project"}</span></span>
                  <span className={`uv2-row-status uv2-row-status--${statusTone(primaryStatus)}`}>{primaryStatus ?? "Draft"}</span>
                </button>
              );
            })}
          </div>
          <button className="uv2-new-opportunity" onClick={() => setNewOpportunityOpen(true)} type="button"><Plus size={15} /><span>Create Project Opportunity</span><kbd>⌘ N</kbd></button>
          <div className="uv2-records-footer"><span>Project starts</span><strong>{projectStartCount} <small>Draft / Pending Approval</small></strong></div>
        </aside>

        <main className="uv2-main-work">
          <div className="uv2-main-header">
            <div>
              <span className="uv2-eyebrow">VALUE REALIZATION · ACTIVE WORKSPACE</span>
              <h1>Value realization workspace</h1>
              <p>Keep the value stream, linked records, lifecycle and agent findings in one continuous context.</p>
            </div>
            <div className="uv2-main-header-actions">
              <button className="uv2-health-chip" onClick={() => setAgentTab("insights")} type="button"><span className="uv2-health-dot" /> Portfolio health <b>Critical</b></button>
              <button className="uv2-more-button" aria-label="Workspace actions" onClick={() => setPaletteOpen(true)} type="button"><MoreHorizontal size={18} /></button>
            </div>
          </div>

          <section className="uv2-lifecycle">
            <div className="uv2-lifecycle-heading"><div><span className="uv2-eyebrow">ONE JOURNEY · PROGRESSIVE GATES</span><strong>Lifecycle</strong></div><button onClick={() => setAgentTab("insights")} type="button"><Sparkles size={14} /> Skills + process</button></div>
            <div className="uv2-stage-track" role="tablist" aria-label="Lifecycle stages">
              {stages.map((stage, index) => (
                <div className="uv2-stage-unit" key={stage.id}>
                  <button
                    className={`uv2-stage-button ${activeStage === stage.id ? "is-active" : ""}`}
                    title={stage.skill}
                    onClick={() => { setActiveStage(stage.id); setWorkTab(stage.id === "measure" ? "kpis" : "overview"); }}
                    role="tab"
                    aria-selected={activeStage === stage.id}
                    type="button"
                  >
                    <span className="uv2-stage-label"><b>{stage.label}</b><small>{stage.recordType}</small></span>
                    <span className="uv2-stage-count">{stage.count}</span>
                    <span className="uv2-stage-skill"><Sparkles size={11} />{stage.skill}</span>
                  </button>
                  {index < stages.length - 1 && <ArrowRight className="uv2-stage-arrow" size={17} aria-hidden="true" />}
                </div>
              ))}
            </div>
          </section>

          <section className="uv2-record-workspace">
            <div className="uv2-record-workspace-head">
              <div className="uv2-record-title">
                <div className="uv2-record-stage-icon">{activeStage === "discover" ? <Lightbulb size={17} /> : activeStage === "plan" ? <FileText size={17} /> : activeStage === "execute" ? <FolderKanban size={17} /> : activeStage === "measure" ? <Target size={17} /> : <Sparkles size={17} />}</div>
                <div><span className="uv2-eyebrow">{stageLabel[activeStage]} · {stages.find((stage) => stage.id === activeStage)?.recordType}</span><h2>{currentTitle}</h2></div>
              </div>
              <div className="uv2-record-actions">
                {currentStatus && <span className={`uv2-status uv2-status--${statusTone(currentStatus)}`}>{currentStatus}</span>}
                {activeStage === "discover" && <button className="uv2-button uv2-button--primary" onClick={() => setNewOpportunityOpen(true)} type="button"><Plus size={14} /> New opportunity</button>}
                {activeStage === "plan" && (selectedJourney.businessCase
                  ? <button className="uv2-button uv2-button--primary" onClick={() => setWorkTab("overview")} type="button"><FileText size={14} /> Open Business Case</button>
                  : <button className="uv2-button uv2-button--primary" disabled={!selectedJourney.opportunity || !selectedJourney.opportunity.status.toLowerCase().includes("go")} onClick={() => notify("Business Case can only be created from a GO opportunity.")} type="button"><Plus size={14} /> Create Business Case</button>)}
                {activeStage === "execute" && (selectedJourney.project
                  ? <button className="uv2-button uv2-button--soft" onClick={() => setWorkTab("overview")} type="button"><FolderKanban size={14} /> Open project</button>
                  : <button className="uv2-button uv2-button--soft" disabled={!selectedJourney.businessCase || !selectedJourney.businessCase.status.toLowerCase().includes("approved")} onClick={() => notify("Project creation stays behind the approved funding gate.")} type="button"><Plus size={14} /> Create project</button>)}
                <button className="uv2-icon-button" aria-label="More selected-record actions" onClick={() => setPaletteOpen(true)} type="button"><MoreHorizontal size={18} /></button>
              </div>
            </div>
            {renderRecordLineage()}
            <div className="uv2-work-tabs" role="tablist" aria-label="Record details">
              <button className={workTab === "overview" ? "is-selected" : ""} onClick={() => setWorkTab("overview")} type="button">Overview</button>
              <button className={workTab === "kpis" ? "is-selected" : ""} onClick={() => { setWorkTab("kpis"); setActiveStage("measure"); setActiveNav("kpis"); }} type="button">KPI mapping <span>4</span></button>
              <button className={workTab === "evidence" ? "is-selected" : ""} onClick={() => setWorkTab("evidence")} type="button">Evidence &amp; history</button>
              <div className="uv2-tab-spacer" />
              <button className="uv2-button uv2-button--small" onClick={() => setAgentTab("inbox")} type="button"><Inbox size={14} /> Review in Action Inbox</button>
            </div>
            <div className="uv2-work-content">
              {renderStageContent()}
            </div>
            <div className="uv2-record-footer"><span><ShieldCheck size={14} /> Source data, forecasts and realized outcomes remain separate.</span><button onClick={() => setWorkTab("evidence")} type="button">View record history <ArrowRight size={13} /></button></div>
          </section>
        </main>

        <aside className="uv2-agent-dock">
          <div className="uv2-agent-dock-head"><div><span className="uv2-agent-spark"><Sparkles size={16} /></span><div><strong>Value Agent</strong><small>Findings · not approvals</small></div></div><button aria-label="Agent options" onClick={() => notify("Agent execution is gated by the configured skill and human review policy.")} type="button"><MoreHorizontal size={18} /></button></div>
          <div className="uv2-agent-tabs" role="tablist" aria-label="Value Agent panels">
            <button className={agentTab === "insights" ? "is-selected" : ""} onClick={() => setAgentTab("insights")} type="button"><Sparkles size={13} /> Insights</button>
            <button className={agentTab === "math" ? "is-selected" : ""} onClick={() => setAgentTab("math")} type="button"><Activity size={13} /> Math</button>
            <button className={agentTab === "inbox" ? "is-selected" : ""} onClick={() => setAgentTab("inbox")} type="button"><Inbox size={13} /> Inbox</button>
          </div>
          <div className="uv2-agent-scroll">{renderAgentContent()}</div>
          <div className="uv2-agent-composer">
            <button onClick={() => setPaletteOpen(true)} type="button"><Sparkles size={14} /><span>Ask about this portfolio…</span><Command size={12} /></button>
            <small>Uses linked records and the active skill context</small>
          </div>
        </aside>
      </div>

      {toast && <div className="uv2-toast" role="status"><Check size={15} />{toast}<button onClick={() => setToast("")} aria-label="Dismiss message" type="button"><X size={14} /></button></div>}

      {paletteOpen && (
        <div className="uv2-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setPaletteOpen(false); }}>
          <div className="uv2-command-palette" role="dialog" aria-modal="true" aria-label="Command palette">
            <div className="uv2-palette-search"><Search size={18} /><input autoFocus value={paletteQuery} onChange={(event) => setPaletteQuery(event.target.value)} placeholder="Search records or run a command…" /><kbd>ESC</kbd><button aria-label="Close command palette" onClick={() => setPaletteOpen(false)} type="button"><X size={16} /></button></div>
            <div className="uv2-palette-group"><span className="uv2-eyebrow">COMMANDS · CONTEXT STAYS OPEN</span>
              {filteredCommands.map((command) => (
                <button key={command.id} className="uv2-command-result" onClick={() => runCommand(command.id)} type="button"><span className="uv2-command-icon">{command.icon}</span><span><strong>{command.title}</strong><small>{command.detail}</small></span><ArrowUpRight size={15} /></button>
              ))}
            </div>
            {paletteJourneys.length > 0 && <div className="uv2-palette-group"><span className="uv2-eyebrow">RECORDS · OPEN IN THE CURRENT WORKSPACE</span>
              {paletteJourneys.map((journey) => <button key={journey.id} className="uv2-command-result" onClick={() => { setSelectedJourneyId(journey.id); setActiveStage(journey.project ? "measure" : journey.businessCase ? "plan" : "discover"); setActiveNav(journey.project ? "projects" : journey.businessCase ? "cases" : "opportunities"); setWorkTab(journey.project ? "kpis" : "overview"); setPaletteOpen(false); setPaletteQuery(""); }} type="button"><span className="uv2-command-icon"><FolderKanban size={16} /></span><span><strong>{journey.title}</strong><small>{journey.segment} · {journey.stream}</small></span><ArrowUpRight size={15} /></button>)}
            </div>}
            {filteredCommands.length === 0 && paletteJourneys.length === 0 && <div className="uv2-empty-search">No match found. Try “KPI”, “project” or “inbox”.</div>}
            <div className="uv2-palette-footer"><span><Command size={12} /> K to open anytime</span><span>Navigate · inspect · act</span></div>
          </div>
        </div>
      )}

      {newOpportunityOpen && (
        <div className="uv2-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setNewOpportunityOpen(false); }}>
          <form className="uv2-opportunity-dialog" onSubmit={handleCreateOpportunity}>
            <div className="uv2-dialog-head"><div><span className="uv2-eyebrow">CROWDSOURCED INTAKE</span><h2>Create Project Opportunity</h2><p>Capture the starting context. The planning skill can ask for more after submission.</p></div><button aria-label="Close opportunity form" onClick={() => setNewOpportunityOpen(false)} type="button"><X size={18} /></button></div>
            <div className="uv2-dialog-fields">
              <label className="uv2-field-full">Title <span>Required</span><input required value={opportunityForm.title} onChange={(event) => setOpportunityForm({ ...opportunityForm, title: event.target.value })} placeholder="A short name for the opportunity" /></label>
              <label className="uv2-field-full">Basic description <span>Required</span><textarea required value={opportunityForm.description} onChange={(event) => setOpportunityForm({ ...opportunityForm, description: event.target.value })} placeholder="What problem or opportunity should be explored?" rows={3} /></label>
              <label>Business segment <span>Required</span><select required value={opportunityForm.segment} onChange={(event) => setOpportunityForm({ ...opportunityForm, segment: event.target.value })}><option>Property &amp; Casualty</option><option>Commercial &amp; Specialty</option><option>Corporate and Other</option><option>Allianz Direct</option><option>Not sure yet</option></select></label>
              <label>Opportunity type <span>Required</span><select required value={opportunityForm.type} onChange={(event) => setOpportunityForm({ ...opportunityForm, type: event.target.value })}><option value="">Select a type</option><option>Innovation</option><option>Revenue generation</option><option>Cost reduction</option><option>Efficiency</option><option>Regulatory</option><option>Not sure yet</option></select></label>
              <label>Indicative return <small>Optional</small><input value={opportunityForm.indicativeReturn} onChange={(event) => setOpportunityForm({ ...opportunityForm, indicativeReturn: event.target.value })} placeholder="Amount, range or narrative" /></label>
              <label>Indicative investment <small>Optional</small><input value={opportunityForm.indicativeInvestment} onChange={(event) => setOpportunityForm({ ...opportunityForm, indicativeInvestment: event.target.value })} placeholder="Amount or range" /></label>
              <label className="uv2-field-full">Value realization statement <small>Optional</small><textarea value={opportunityForm.valueStatement} onChange={(event) => setOpportunityForm({ ...opportunityForm, valueStatement: event.target.value })} placeholder="What outcome or measure might improve?" rows={2} /></label>
              <label className="uv2-attachment-input uv2-field-full"><Paperclip size={15} /><span>{attachments.length ? attachments.join(", ") : "Attach supporting files · PDF, Word, Excel, PowerPoint, image"}</span><input multiple type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png" onChange={(event) => setAttachments(Array.from(event.target.files ?? []).map((file) => file.name))} /></label>
            </div>
            <div className="uv2-dialog-footer"><span>Agents may suggest fields and questions; a person decides when to progress.</span><div><button className="uv2-button uv2-button--soft" onClick={() => setNewOpportunityOpen(false)} type="button">Cancel</button><button className="uv2-button uv2-button--primary" type="submit"><Check size={14} /> Save draft</button></div></div>
          </form>
        </div>
      )}
    </div>
  );
}
