import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useLocation, useSearch } from "wouter";
import { unifiedWorkbenchRecordId, unifiedWorkbenchRecordPath } from "@/lib/unifiedWorkbenchNavigation";
import ValueOperationsPage from "@/pages/ValueOperationsPage";
import {
  Activity,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BriefcaseBusiness,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  Clock3,
  Command,
  Eye,
  FileText,
  FolderKanban,
  Gauge,
  GitBranch,
  Inbox,
  Landmark,
  Layers,
  Lightbulb,
  ListTodo,
  MoreHorizontal,
  Paperclip,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
  X,
} from "lucide-react";
import { BusinessCaseLifecycle } from "@/components/BusinessCaseLifecycle";
import { KPIAttributionPanel } from "@/components/KPIAttributionPanel";
import { AllianzPmoWorkspace } from "@/components/value/AllianzPmoWorkspace";
import { VroObjectivesPanel } from "@/components/value/VroObjectivesPanel";
import { useSectionLayout } from "@/hooks/useSectionLayout";
import type { UnifiedWorkbenchData, WorkbenchJourney } from "@shared/unifiedWorkbench";
import "./UniversalValueWorkspaceV2.css";

type StageId = "discover" | "plan" | "execute" | "measure" | "optimize";
type WorkTab = "overview" | "kpis" | "evidence";
type AgentTab = "insights" | "math" | "inbox";
type Journey = WorkbenchJourney;
const DEFAULT_WORKBENCH_WIDGETS = ["stream-health", "financial-benefit", "project-count"];

const stageTemplate: {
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
  {
    id: "claims-modernization",
    title: "P&C Claims Platform Modernization",
    segment: "Property-Casualty",
    stream: "Property-Casualty Claims-to-Settlement",
    description: "Source project record; further description not supplied.",
    businessCase: { id: "bc-claims-modernization", status: "Approved baseline" },
    project: { id: "pr-claims-modernization", status: "On Track", owner: "Claims Platform Office", budget: "€42.0M", projectType: "Not classified" },
    category: "Technology",
    measures: [
      { label: "OKR achievement", value: "40%", kind: "delivery" },
      { label: "Delivery predictability", value: "70%", kind: "delivery" },
      { label: "Work in progress", value: "38 items", kind: "delivery" },
      { label: "Cycle time", value: "12 days", kind: "delivery" },
    ],
    sourceNote: "Source project and Business Case are linked; no originating opportunity link is recorded.",
  },
  {
    id: "claims-digital-intake",
    title: "Digital First Notice of Loss and Intake",
    segment: "Property-Casualty",
    stream: "Property-Casualty Claims-to-Settlement",
    description: "Source project record; further description not supplied.",
    businessCase: { id: "bc-claims-digital-intake", status: "Approved baseline" },
    project: { id: "pr-claims-digital-intake", status: "On Track", owner: "Claims Intake Services", budget: "€31.5M", projectType: "Not classified" },
    category: "Technology",
    measures: [
      { label: "OKR achievement", value: "46%", kind: "delivery" },
      { label: "Delivery predictability", value: "76%", kind: "delivery" },
      { label: "Work in progress", value: "34 items", kind: "delivery" },
      { label: "Cycle time", value: "14 days", kind: "delivery" },
    ],
    sourceNote: "Source project and Business Case are linked; no originating opportunity link is recorded.",
  },
  {
    id: "claims-assignment",
    title: "Adjuster Assignment and Severity Routing",
    segment: "Property-Casualty",
    stream: "Property-Casualty Claims-to-Settlement",
    description: "Source project record; further description not supplied.",
    businessCase: { id: "bc-claims-assignment", status: "Approved baseline" },
    project: { id: "pr-claims-assignment", status: "At Risk", owner: "Claims Operations", budget: "€26.0M", projectType: "Not classified" },
    category: "Segment operations",
    measures: [
      { label: "OKR achievement", value: "55%", kind: "delivery" },
      { label: "Delivery predictability", value: "82%", kind: "delivery" },
      { label: "Work in progress", value: "42 items", kind: "delivery" },
      { label: "Cycle time", value: "16 days", kind: "delivery" },
    ],
    sourceNote: "Source project and Business Case are linked; no originating opportunity link is recorded.",
  },
  {
    id: "claims-settlement",
    title: "Settlement Journey and Payment Controls",
    segment: "Property-Casualty",
    stream: "Property-Casualty Claims-to-Settlement",
    description: "Source project record; further description not supplied.",
    businessCase: { id: "bc-claims-settlement", status: "Approved baseline" },
    project: { id: "pr-claims-settlement", status: "Planning", owner: "Claims Settlement Office", budget: "€22.1M", projectType: "Not classified" },
    category: "Capital improvement",
    measures: [
      { label: "OKR achievement", value: "38%", kind: "delivery" },
      { label: "Delivery predictability", value: "68%", kind: "delivery" },
      { label: "Work in progress", value: "37 items", kind: "delivery" },
      { label: "Cycle time", value: "18 days", kind: "delivery" },
    ],
    sourceNote: "Source project and Business Case are linked; no originating opportunity link is recorded.",
  },
  {
    id: "claims-provider",
    title: "Repair Network and Provider Handoff",
    segment: "Property-Casualty",
    stream: "Property-Casualty Claims-to-Settlement",
    description: "Source project record; further description not supplied.",
    businessCase: { id: "bc-claims-provider", status: "Approved baseline" },
    project: { id: "pr-claims-provider", status: "Critical", owner: "Claims Partner Network", budget: "€18.0M", projectType: "Not classified" },
    category: "Segment operations",
    measures: [
      { label: "OKR achievement", value: "49%", kind: "delivery" },
      { label: "Delivery predictability", value: "74%", kind: "delivery" },
      { label: "Work in progress", value: "45 items", kind: "delivery" },
      { label: "Cycle time", value: "20 days", kind: "delivery" },
    ],
    sourceNote: "Source project and Business Case are linked; no originating opportunity link is recorded.",
  },
  {
    id: "claims-analytics",
    title: "Claims Outcomes and Recovery Analytics",
    segment: "Property-Casualty",
    stream: "Property-Casualty Claims-to-Settlement",
    description: "Source project record; further description not supplied.",
    businessCase: { id: "bc-claims-analytics", status: "Approved baseline" },
    project: { id: "pr-claims-analytics", status: "On Track", owner: "Claims Analytics Office", budget: "€21.0M", projectType: "Not classified" },
    category: "Technology",
    measures: [
      { label: "OKR achievement", value: "47%", kind: "delivery" },
      { label: "Delivery predictability", value: "75.8%", kind: "delivery" },
      { label: "Work in progress", value: "47 items", kind: "delivery" },
      { label: "Cycle time", value: "16 days", kind: "delivery" },
    ],
    sourceNote: "Source project and Business Case are linked; no originating opportunity link is recorded.",
  },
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
const knownSourceStreamNames = [
  "Climate & Resilience Risk Platform",
  "Property-Casualty Claims-to-Settlement",
];

const designSample: UnifiedWorkbenchData = {
  source: "design-sample",
  journeys: startingJourneys,
  streams: [
    {
      name: "Climate & Resilience Risk Platform",
      proposition: "Reduce climate-related exposure and improve customer resilience through prevention, risk insight and connected servicing.",
      summary: "Prevention, risk insight and connected servicing across projects.",
      health: { label: "Needs attention", tone: "pending" },
    },
    {
      name: "Property-Casualty Claims-to-Settlement",
      proposition: "Move eligible claims from first notice to settlement with less avoidable effort, while preserving handling quality and decision controls.",
      summary: "Prevention, risk insight and connected servicing across projects.",
      health: { label: "Needs attention", tone: "pending" },
    },
  ].filter((stream) => knownSourceStreamNames.includes(stream.name)) as UnifiedWorkbenchData["streams"],
  stageCounts: { discover: "3 opportunities", plan: "19 cases", measure: "4 stream measures" },
  kpis: [
      { id: "handling-time", name: "Policy-change handling time", category: "Customer operations", status: "Needs attention", current: "7.4 min", target: "7.1 min", interpretation: "0.3 min above target; trending toward baseline", scope: "Project · Policy Amendment Automation", period: "Q3 2026", source: "Servicing activity extract", direction: "Lower is better", projects: ["Policy Amendment Automation", "Allianz Direct policy self-service and renewal handoff"], level: "Project" },
      { id: "quality", name: "Quality-review pass rate", category: "Risk & quality", status: "Needs attention", current: "97.6%", target: "98.0%", interpretation: "0.4 percentage points below guardrail", scope: "Segment · Property & Casualty", period: "Q3 2026", source: "Quality sampling", direction: "Higher is better", projects: ["Climate adaptation customer prevention alerts"], level: "Segment" },
      { id: "assignment", name: "Time to first claims assignment", category: "Claims operations", status: "Off track", current: "4.4 days", target: "3.5 days", interpretation: "0.9 days above target; review claims routing", scope: "Enterprise · Allianz Group", period: "Q3 2026", source: "Claims intake timestamps", direction: "Lower is better", projects: ["Catastrophe claims surge case routing", "Climate adaptation customer prevention alerts"], level: "Enterprise" },
  ],
  skills: [
      ["Opportunity discovery", "Surface missing baseline, outcome owner and segment value proposition.", "Discover · Opportunity", "Value Agent", "Value Office · value-skill-library", "Template · editable", "v1.2"],
      ["Business-case assurance", "Check benefit assumptions, investment bridge, measure owners and evidence completeness.", "Plan · Business Case", "Value Agent", "Value Office · value-skill-library", "Template · editable", "v1.0"],
      ["Project delivery readiness", "Review delivery plan, approvals, segment placement and project-level KPI mapping.", "Execute · Project", "Project workspace", "Value Office · project plan templates", "Evaluation · human review", "v0.9"],
      ["Value realization contract", "Keep forecast, operational drivers and Finance-validated benefit attribution distinct.", "Measure · Benefit lifecycle", "Value Agent", "VRO measurement guidance", "Evaluation · not active", "v1.0"],
  ] as UnifiedWorkbenchData["skills"],
  appliedSkill: "Value Realization Contract · v1.0",
  reviewCount: 2,
  insight: { journeyId: "catastrophe-routing", title: "Catastrophe claims surge case routing", status: "Critical", stream: "Climate & Resilience Risk Platform" },
  initialJourneyId: "climate-alerts",
  portfolioCaption: "Source project and KPI records shown here are operational sample data. No stream-level benefit attribution or Finance-validated value is represented.",
  skillsCaption: "Catalog metadata is illustrative. This screen does not claim a native ECC runtime is operating.",
};

function statusTone(status?: string) {
  const value = (status ?? "").toLowerCase();
  if (value.includes("critical") || value.includes("rejected")) return "critical";
  if (value.includes("risk")) return "pending";
  if (value.includes("draft") || value.includes("pending") || value.includes("review")) return "pending";
  if (value.includes("approved") || value.includes("go") || value.includes("track")) return "positive";
  return "neutral";
}

export default function UniversalValueWorkspaceV2({ data = designSample, configId }: { data?: UnifiedWorkbenchData; configId?: string } = {}) {
  const [currentLocation, setLocation] = useLocation();
  const currentSearch = useSearch();
  const isDesignSample = data.source === "design-sample";
  const widgetLayout = useSectionLayout("unified-workbench");
  const [journeys, setJourneys] = useState(data.journeys);
  const [selectedJourneyId, setSelectedJourneyId] = useState(data.initialJourneyId);
  const stages = stageTemplate.map((stage) => ({
    ...stage,
    count: stage.id === "discover" ? data.stageCounts.discover : stage.id === "plan" ? data.stageCounts.plan : stage.id === "measure" ? data.stageCounts.measure : stage.count,
  }));
  const [activeStage, setActiveStage] = useState<StageId>("measure");
  const [activeNav, setActiveNav] = useState("overview");
  const isFullScreenView = ["overview", "explore", "opportunities", "cases", "kpis", "skills", "inbox"].includes(activeNav);
  const [valueNavOpen, setValueNavOpen] = useState(true);
  const [menuGroup, setMenuGroup] = useState<null | "value" | "connected">(null);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const go = (id: string, stage: StageId) => { setMenuGroup(null); selectNavigation(id, stage); };
  const [streamExpanded, setStreamExpanded] = useState(false);
  const [expandedStreamId, setExpandedStreamId] = useState<string | null>(null);
  const [widgetDialogOpen, setWidgetDialogOpen] = useState(false);
  const [visibleWidgets, setVisibleWidgets] = useState(DEFAULT_WORKBENCH_WIDGETS);
  const [widgetDraft, setWidgetDraft] = useState(visibleWidgets);
  const [featuredProjectIds, setFeaturedProjectIds] = useState<string[]>([]);
  const [featuredProjectDraft, setFeaturedProjectDraft] = useState<string[]>([]);
  const [selectedMeasureIds, setSelectedMeasureIds] = useState<string[]>([]);
  const [selectedMeasureDraft, setSelectedMeasureDraft] = useState<string[]>([]);
  const [investmentTab, setInvestmentTab] = useState("Investment");
  const [selectedKpi, setSelectedKpi] = useState(data.kpis[0]?.id ?? "");
  const [skillEdits, setSkillEdits] = useState<Record<string, string>>({});
  const [skillEditor, setSkillEditor] = useState<{ name: string; purpose: string } | null>(null);
  const [recordQuery, setRecordQuery] = useState("");
  const [programFilter, setProgramFilter] = useState("Active");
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
    const params = new URLSearchParams(currentSearch);
    const requestedTab = params.get("tab");
    const recordId = unifiedWorkbenchRecordId(currentSearch);
    if (recordId) {
      const journey = journeys.find((item) => item.opportunity?.id === recordId
        || item.businessCase?.id === recordId || item.project?.id === recordId);
      if (journey) setSelectedJourneyId(journey.id);
    }
    if (requestedTab === "business-cases") {
      setActiveNav("cases");
      setActiveStage("plan");
    } else if (requestedTab === "opportunities") {
      setActiveNav("opportunities");
      setActiveStage("discover");
    } else if (requestedTab === "program") {
      setActiveNav("program");
      setActiveStage("execute");
    } else if (requestedTab === "projects") {
      setActiveNav("projects");
      setActiveStage("execute");
    } else if (["kpis", "kpi", "kpi-tracking"].includes(requestedTab ?? "")) {
      setActiveNav("kpis");
      setActiveStage("measure");
    } else if (requestedTab === "skills") {
      setActiveNav("skills");
      setActiveStage("optimize");
    } else if (["inbox", "monitoring", "notifications", "value"].includes(requestedTab ?? "")) {
      setActiveNav("inbox");
    }
  }, [currentLocation, currentSearch, journeys]);
  const clearEmbeddedValueOpsRoute = () => {
    if (isDesignSample || !currentLocation.startsWith("/value-office") || !currentSearch) return;
    const params = new URLSearchParams(currentSearch);
    if (!params.has("tab") && !params.has("opportunity") && !params.has("case") && !params.has("project")) return;
    params.delete("tab");
    params.delete("opportunity");
    params.delete("case");
    params.delete("project");
    const remaining = params.toString();
    setLocation(`${currentLocation}${remaining ? `?${remaining}` : ""}`);
  };

  const openOpportunityWorkflow = () => {
    if (isDesignSample) {
      setNewOpportunityOpen(true);
      return;
    }
    clearEmbeddedValueOpsRoute();
    setNewOpportunityOpen(false);
    setActiveNav("opportunities");
    setActiveStage("discover");
    setLocation("/value-office?tab=opportunities&create=opportunity");
  };
  const openInbox = () => {
    if (isDesignSample) {
      setActiveNav("inbox");
      setInboxMode("approvals");
      return;
    }
    setActiveNav("inbox");
    setInboxMode("approvals");
    setLocation("/value-office?tab=inbox");
  };
  const openKpiWorkspace = () => {
    clearEmbeddedValueOpsRoute();
    setActiveNav("kpis");
    setActiveStage("measure");
    setWorkTab("kpis");
    if (!isDesignSample) setLocation("/value-office?tab=kpis");
  };
  const downloadProjectTemplate = (kind: "sap" | "ai") => {
    const title = kind === "sap" ? "SAP implementation plan" : "AI-enabled project plan";
    const outline = kind === "sap"
      ? ["Business scope and outcomes", "SAP modules and process scope", "Data migration and integrations", "Security, controls, and compliance", "Testing and cutover", "Training and adoption", "Milestones, owners, and acceptance criteria"]
      : ["Business problem and expected value", "Model and solution scope", "Data sources, quality, and access", "Human review, safety, and escalation controls", "Evaluation metrics and acceptance criteria", "Deployment, monitoring, and rollback", "Adoption, training, and accountable owners"];
    const content = [
      `# ${title}`,
      "",
      `Project: ${selectedJourney.title}`,
      `Business Case: ${selectedJourney.businessCase?.id ?? "Not linked"}`,
      "",
      ...outline.flatMap((section) => [`## ${section}`, "", "- Owner:", "- Status:", "- Evidence / notes:", ""]),
      "## Risks, assumptions, and decisions",
      "",
      "- Risk:",
      "- Assumption:",
      "- Decision needed:",
      "",
      "## Approval and change history",
      "",
      "- Reviewer:",
      "- Decision:",
      "- Date:",
      "- Change note:",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/markdown;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${kind === "sap" ? "sap-implementation" : "ai-enabled-project"}-plan.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const requestHumanReview = () => {
    if (isDesignSample) setAgentTab("inbox");
    else openInbox();
  };
  const openSelectedProject = () => {
    if (isDesignSample) {
      setActiveNav("projects");
      setActiveStage("execute");
      return;
    }
    if (selectedJourney.project) {
      setLocation(unifiedWorkbenchRecordPath("project", selectedJourney.project.id));
    } else if (selectedJourney.businessCase) {
      setActiveNav("cases");
      setActiveStage("plan");
    }
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(true);
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "n") {
        event.preventDefault();
        openOpportunityWorkflow();
      }
      if (event.key === "Escape") {
        setPaletteOpen(false);
        setNewOpportunityOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isDesignSample]);

  useEffect(() => setJourneys(data.journeys), [data.journeys]);
  useEffect(() => {
    if (!isDesignSample && widgetLayout.data) {
      const widgets = widgetLayout.data.effectiveWidgets ?? widgetLayout.data.defaultWidgets;
      const projects = widgetLayout.data.featuredProjectIds ?? [];
      const measures = widgetLayout.data.selectedMeasureIds ?? [];
      setVisibleWidgets(widgets);
      setWidgetDraft(widgets);
      setFeaturedProjectIds(projects);
      setFeaturedProjectDraft(projects);
      setSelectedMeasureIds(measures);
      setSelectedMeasureDraft(measures);
    }
  }, [isDesignSample, widgetLayout.data]);

  const selectedJourney = useMemo(
    () => journeys.find((item) => item.id === selectedJourneyId) ?? journeys[0],
    [journeys, selectedJourneyId],
  );
  const eligibleProjects = useMemo(() => {
    const byProjectId = new Map<string, Journey>();
    for (const journey of journeys) {
      const project = journey.project;
      const status = project?.status.trim().toLowerCase().replace(/[_-]+/g, " ");
      if (!project || (status !== "draft" && status !== "pending approval")) continue;
      if (!byProjectId.has(project.id)) byProjectId.set(project.id, journey);
    }
    return [...byProjectId.values()];
  }, [journeys]);
  const eligibleProjectIds = useMemo(
    () => new Set(eligibleProjects.map((journey) => journey.project!.id)),
    [eligibleProjects],
  );
  const selectedProjects = useMemo(
    () => featuredProjectIds.slice(0, 3)
      .map((id) => eligibleProjects.find((journey) => journey.project!.id === id))
      .filter((journey): journey is Journey => !!journey),
    [eligibleProjects, featuredProjectIds],
  );
  const selectedMeasures = useMemo(
    () => selectedMeasureIds
      .map((id) => data.kpis.find((kpi) => kpi.id === id))
      .filter((kpi): kpi is (typeof data.kpis)[number] => !!kpi),
    [data.kpis, selectedMeasureIds],
  );
  const selectedStreamJourneys = journeys.filter((item) => item.stream === selectedJourney.stream);
  const selectedStreamCases = selectedStreamJourneys.filter((item) => item.businessCase);
  const selectedStreamMeasures = selectedStreamJourneys[0]?.measures?.length ?? 0;
  const selectedStream = data.streams.find((stream) => stream.name === selectedJourney.stream);
  const insight = data.insight ?? { journeyId: selectedJourney.id, title: "No delivery signal", status: "Not rated", stream: selectedJourney.stream };
  const sourceValueStreams = data.streams.map((stream) => stream.name).filter((name) => journeys.some((item) => item.project && item.stream === name));
  const projectStarts = journeys.filter((journey) => journey.project && /^(draft|pending approval)$/i.test(journey.project.status.trim()));
  const projectStartCount = projectStarts.length;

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
  const openWidgetDialog = () => {
    setWidgetDraft([...visibleWidgets]);
    setFeaturedProjectDraft(featuredProjectIds.filter((id) => eligibleProjectIds.has(id)).slice(0, 3));
    setSelectedMeasureDraft(selectedMeasureIds.filter((id) => data.kpis.some((kpi) => kpi.id === id)));
    setWidgetDialogOpen(true);
  };
  const moveFeaturedProject = (projectId: string, direction: -1 | 1) => {
    setFeaturedProjectDraft((current) => {
      const index = current.indexOf(projectId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };
  const applyWidgetLayout = async () => {
    const projectIds = featuredProjectDraft
      .filter((id) => eligibleProjectIds.has(id))
      .slice(0, 3);
    const measureIds = selectedMeasureDraft
      .filter((id) => data.kpis.some((kpi) => kpi.id === id))
      .slice(0, 100);
    if (!isDesignSample && widgetLayout.isAuthenticated) {
      try {
        await widgetLayout.save(widgetDraft, {
          featuredProjectIds: projectIds,
          selectedMeasureIds: measureIds,
        });
      } catch (error) {
        notify(error instanceof Error ? `Could not save widget layout: ${error.message}` : "Could not save widget layout.");
        return;
      }
    }
    setVisibleWidgets([...widgetDraft]);
    setFeaturedProjectIds(projectIds);
    setSelectedMeasureIds(measureIds);
    setFeaturedProjectDraft(projectIds);
    setSelectedMeasureDraft(measureIds);
    setWidgetDialogOpen(false);
    notify(isDesignSample
      ? "Portfolio widget layout updated for this preview."
      : widgetLayout.isAuthenticated
        ? "Widget layout saved for this user and company."
        : "Widget layout changed for this session only. Sign in to save a personal layout.");
  };

  const createBusinessCaseFromOpportunity = () => {
    if (!isDesignSample) {
      if (!selectedJourney.opportunity) {
        notify("Select a saved Project Opportunity in the Business Case workflow first.");
        return;
      }
      setActiveNav("cases");
      setActiveStage("plan");
      return;
    }
    if (!selectedJourney.opportunity || !selectedJourney.approvalTraceAvailable || !selectedJourney.opportunity.status.toLowerCase().includes("go")) {
      notify("A human GO decision is required before creating a Business Case.");
      return;
    }
    if (selectedJourney.businessCase) {
      setActiveNav("cases");
      setActiveStage("plan");
      return;
    }
    setJourneys((all) => all.map((item) => item.id === selectedJourney.id
      ? { ...item, businessCase: { id: `bc-${item.id}-local`, status: "Draft · linked opportunity" }, fundingApproved: false }
      : item));
    setActiveNav("cases");
    setActiveStage("plan");
    setInvestmentTab("Investment");
    notify("Business Case draft created in this local preview. Funding review remains a separate human gate.");
  };

  const recordFundingDecision = (decision: "approve" | "return" | "reject") => {
    const status = decision === "approve" ? "Funding approved · human review" : decision === "return" ? "Funding returned · human review" : "Funding rejected · human review";
    setJourneys((all) => all.map((item) => item.id === selectedJourney.id ? {
      ...item,
      businessCase: item.businessCase ? { ...item.businessCase, status } : undefined,
      fundingApproved: decision === "approve",
      ...(decision === "approve" && !item.project ? {
        project: { id: `pr-${item.id}-local`, status: "Draft", owner: "Business Case sponsor", budget: item.opportunityInputs?.indicativeInvestment || "Not supplied", projectType: "Not classified" },
        projectAccepted: false,
      } : {}),
    } : item));
    notify(decision === "approve" ? "Human funding approval recorded locally; a Draft project was created for separate project review." : `Human funding decision recorded locally: ${decision}.`);
  };

  const selectNavigation = (id: string, stage: StageId) => {
    if (id === "inbox") {
      openInbox();
      return;
    }
    clearEmbeddedValueOpsRoute();
    if (id === "skills" && !isDesignSample) setLocation("/value-office?tab=skills");
    setActiveNav(id);
    setActiveStage(stage);
    setWorkTab(id === "kpis" ? "kpis" : "overview");
    if (["overview", "explore"].includes(id)) setActiveStage("measure");
    if (id === "program") notify("Program Management stays in this workspace and filters the same linked project records.");
  };

  const runCommand = (id: string) => {
    setPaletteOpen(false);
    setPaletteQuery("");
    if (id === "new-opportunity") {
      openOpportunityWorkflow();
      return;
    }
    if (id === "inbox") {
      openInbox();
      return;
    }
    if (id === "project-starts") {
      clearEmbeddedValueOpsRoute();
      setActiveNav("program");
      setActiveStage("execute");
      setWorkTab("overview");
      notify("The project view is focused on Draft and Pending Approval starts.");
      return;
    }
    if (id === "kpi-mapping") {
      clearEmbeddedValueOpsRoute();
      setActiveNav("kpis");
      setActiveStage("measure");
      setWorkTab("kpis");
      return;
    }
    if (id === "math") {
      setAgentTab("math");
      return;
    }
    clearEmbeddedValueOpsRoute();
    if (!isDesignSample) setLocation("/value-office?tab=skills");
    setActiveNav("skills");
    setActiveStage("optimize");
    setAgentTab("insights");
    notify("Lifecycle skill context is shown beside the selected work.");
  };

  const handleCreateOpportunity = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isDesignSample) {
      setNewOpportunityOpen(false);
      setActiveNav("opportunities");
      setActiveStage("discover");
      return;
    }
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
    if (!isDesignSample) {
      clearEmbeddedValueOpsRoute();
      if (stage === "discover") { setActiveNav("opportunities"); return; }
      if (stage === "plan") { setActiveNav("cases"); return; }
      if (stage === "execute") { setActiveNav("projects"); return; }
      if (stage === "measure") { setActiveNav("kpis"); return; }
      setActiveNav("skills");
      setLocation("/value-office?tab=skills");
    }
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
            <button className="uv2-button uv2-button--primary" onClick={openOpportunityWorkflow} type="button"><Plus size={15} /> Create Project Opportunity</button>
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
          <button className="uv2-button uv2-button--soft" onClick={requestHumanReview} type="button"><Inbox size={15} /> Request human review</button>
        </section>
      </div>
    );
  };

  const renderBusinessCaseStage = () => {
    if (!selectedJourney.businessCase) {
      const canCreate = selectedJourney.opportunity?.status.toLowerCase().includes("go") && selectedJourney.approvalTraceAvailable === true;
      return (
        <div className="uv2-gate-panel">
          <div className="uv2-gate-icon"><FileText size={19} /></div>
          <div>
            <span className="uv2-eyebrow">PLAN · BUSINESS CASE</span>
            <h3>{canCreate ? "The opportunity is ready for a Business Case" : "Business Case is held behind the opportunity gate"}</h3>
            <p>{canCreate ? "Carry forward the opportunity, value measures and supporting files. Business Case quality review and executive voting remain separate human gates." : "A Project Opportunity must exist and receive a human GO decision before a Business Case can be created."}</p>
            <button className="uv2-button uv2-button--primary" disabled={!canCreate} onClick={createBusinessCaseFromOpportunity} type="button"><Plus size={15} /> Create Business Case</button>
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
          <button className="uv2-button uv2-button--soft" onClick={requestHumanReview} type="button"><Inbox size={15} /> Open review gates</button>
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
            <div><dt>Project type</dt><dd>{selectedJourney.project.projectType ?? "Not classified"}</dd></div>
            <div><dt>Project owner</dt><dd>{selectedJourney.project.owner ?? "Not assigned"}</dd></div>
            <div><dt>Project Opportunity</dt><dd>{selectedJourney.opportunity?.id ?? "Not linked"}</dd></div>
            <div><dt>Business Case</dt><dd>{selectedJourney.businessCase?.id ?? "Not linked"}</dd></div>
          </dl>
          {isDesignSample ? <div className="uv2-project-type">
            <div><strong>Project type</strong><small>Select Use case or Standard project after funding approval.</small></div>
            <div className="uv2-segmented">
              <button className={projectType === "Use case" ? "is-selected" : ""} disabled={selectedJourney.fundingApproved !== true} onClick={() => { setProjectType("Use case"); setJourneys((all) => all.map((item) => item.id === selectedJourney.id && item.project ? { ...item, project: { ...item.project, projectType: "Use case" } } : item)); }} type="button">Use case</button>
              <button className={projectType === "Standard project" ? "is-selected" : ""} disabled={selectedJourney.fundingApproved !== true} onClick={() => { setProjectType("Standard project"); setJourneys((all) => all.map((item) => item.id === selectedJourney.id && item.project ? { ...item, project: { ...item.project, projectType: "Standard project" } } : item)); }} type="button">Standard project</button>
            </div>
            {selectedJourney.fundingApproved !== true && <small className="uv2-gate-note">Type selection unlocks after human funding approval.</small>}
          </div> : <button
            className="uv2-button uv2-button--soft"
            disabled={selectedJourney.fundingApproved !== true || !selectedJourney.project}
            title={selectedJourney.fundingApproved !== true ? "Funding approval is required first." : undefined}
            onClick={() => selectedJourney.project && setLocation(`/product-management?projectId=${encodeURIComponent(selectedJourney.project.id)}`)}
            type="button"
          >Set project type in Product Management <ArrowRight size={14} /></button>}
        </section>
        <section className="uv2-detail-section">
          <div className="uv2-section-heading"><div><span className="uv2-eyebrow">PROJECT PLAN</span><h3>Make the project ready</h3></div><FolderKanban size={18} /></div>
          <p className="uv2-help-copy">A project template provides a populated starting plan, not an empty segment card. Choose a pattern, then review the generated plan before publishing it.</p>
          <div className="uv2-template-list">
            <button type="button" onClick={() => downloadProjectTemplate("sap")}>
              <span className="uv2-template-mark">SAP</span><span><strong>SAP implementation</strong><small>Scope, data, controls and cutover milestones</small></span><ChevronRight size={16} />
            </button>
            <button type="button" onClick={() => downloadProjectTemplate("ai")}>
              <span className="uv2-template-mark uv2-template-mark--blue">AI</span><span><strong>AI-enabled project</strong><small>Model, human controls, data and adoption plan</small></span><ChevronRight size={16} />
            </button>
          </div>
          {selectedJourney.fundingApproved && !selectedJourney.projectAccepted && <button className="uv2-button uv2-button--primary" onClick={() => {
            if (isDesignSample) {
              setJourneys((all) => all.map((item) => item.id === selectedJourney.id ? { ...item, projectAccepted: true, project: item.project ? { ...item.project, status: "Active" } : undefined } : item));
              notify("Project acceptance changed only in this design preview.");
            } else {
              openInbox();
            }
          }} type="button"><CheckCircle2 size={15} /> {isDesignSample ? "Record project acceptance" : "Review project acceptance"}</button>}
          <button className="uv2-button uv2-button--soft" disabled={selectedJourney.projectAccepted !== true || !selectedJourney.project} onClick={() => {
            if (selectedJourney.project) setLocation(`/product-management?projectId=${encodeURIComponent(selectedJourney.project.id)}`);
          }} type="button"><Sparkles size={15} /> Open project requirements</button>
          {projectType === "Use case" && <button className="uv2-button uv2-button--soft" disabled={selectedJourney.projectAccepted !== true || !selectedJourney.project} onClick={() => {
            if (selectedJourney.project) setLocation(`/project/${encodeURIComponent(selectedJourney.project.id)}?tab=planning`);
          }} type="button"><Eye size={15} /> Open use-case plan</button>}
          {selectedJourney.projectAccepted !== true && <small className="uv2-gate-note">BMAD and POC preview remain locked until the separate human project-acceptance gate.</small>}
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
          <button className="uv2-button uv2-button--soft" onClick={openKpiWorkspace} type="button"><Plus size={15} /> Attach KPI</button>
        </div>
        <div className="uv2-kpi-columns">
          <section className="uv2-kpi-column">
            <div className="uv2-kpi-column-header"><div><Target size={17} /><strong>Business KPIs on this project</strong></div><span className="uv2-count-badge">0 direct links</span></div>
            <div className="uv2-empty-kpi"><div className="uv2-empty-mark"><Target size={18} /></div><strong>No direct project KPI link is recorded</strong><p>Attach an existing business KPI or define a project-level KPI with baseline, target, source, owner and measurement period.</p><button onClick={openKpiWorkspace} type="button">Add project KPI <ArrowRight size={14} /></button></div>
          </section>
          <section className="uv2-kpi-column">
            <div className="uv2-kpi-column-header"><div><Layers size={17} /><strong>Value stream measures</strong></div><span className="uv2-count-badge">{selectedJourney.measures?.length ?? 0} linked</span></div>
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
        <div className="uv2-attachment-empty"><div className="uv2-empty-mark"><Paperclip size={17} /></div><strong>No source document is linked here</strong><p>Documents may be attached to the Project Opportunity and carried into the Business Case review.</p><button className="uv2-button uv2-button--soft" onClick={openOpportunityWorkflow} type="button"><Plus size={15} /> Add an attachment</button></div>
      </section>
    </div>
  );

  const renderHomeLifecycleRail = () => {
    const lifecycleStages: { id: StageId; label: string; view: string; status: string }[] = [
      { id: "discover", label: "Discover", view: "Project Opportunity", status: !selectedJourney.opportunity ? "Paused" : selectedJourney.approvalTraceAvailable ? "Complete" : "In Progress" },
      { id: "plan", label: "Plan", view: "Business Case", status: !selectedJourney.businessCase ? "Paused" : selectedJourney.fundingApproved ? "Complete" : "In Progress" },
      { id: "execute", label: "Execute", view: "Project", status: !selectedJourney.project ? "Paused" : selectedJourney.projectAccepted ? "Complete" : "In Progress" },
      { id: "measure", label: "Measure", view: "KPIs & value", status: selectedJourney.measures?.length ? "In Progress" : "Paused" },
      { id: "optimize", label: "Optimize", view: "Skills & review", status: "Paused" },
    ];
    const goToStage = (stage: StageId) => {
      setActiveStage(stage);
      if (stage === "discover") { setActiveNav("opportunities"); setWorkTab("overview"); }
      if (stage === "plan") { setActiveNav("cases"); setWorkTab("overview"); }
      if (stage === "execute") { setActiveNav("projects"); setWorkTab("overview"); }
      if (stage === "measure") { setActiveNav("kpis"); setWorkTab("kpis"); }
      if (stage === "optimize") { setActiveNav("inbox"); setInboxMode("oversight"); setAgentTab("inbox"); setWorkTab("overview"); }
    };
    return <section className="uv2-home-lifecycle" aria-label="Value realization lifecycle">
      <div className="uv2-home-lifecycle-heading"><span className="uv2-eyebrow">CONNECTED VALUE LIFECYCLE</span><span>Human review gates each hand-off</span></div>
      <div className="uv2-home-rail" role="tablist" aria-label="Discover, Plan, Execute, Measure and Optimize">
        <span className="uv2-home-rail-line" aria-hidden="true" />
        {lifecycleStages.map((stage, index) => <button key={stage.id} className={`uv2-home-stage ${activeStage === stage.id ? "is-current" : ""}`} role="tab" aria-selected={activeStage === stage.id} onClick={() => goToStage(stage.id)} type="button">
          <span className="uv2-home-stage-index">{String(index + 1).padStart(2, "0")}</span>
          <span className="uv2-home-stage-label">{stage.label}</span>
          <span className={`uv2-home-stage-status uv2-home-stage-status--${stage.status.toLowerCase().replace(" ", "-")}`}>{stage.status}</span>
          <small>{stage.view}</small>
        </button>)}
      </div>
    </section>;
  };

  const renderOptimizeStage = () => (
    <div className="uv2-optimize-view">
      <div className="uv2-optimize-banner">
        <span className="uv2-optimize-icon"><Sparkles size={17} /></span>
        <div><span className="uv2-eyebrow">VALUE AGENT · PORTFOLIO SIGNAL</span><h3>Inspect the critical project before changing the stream forecast</h3><p>{insight.title} is marked {insight.status} in this value stream. Compare its delivery indicators with the approved Business Case and linked KPIs before proposing a change.</p></div>
        <span className={`uv2-status uv2-status--${statusTone(insight.status)}`}>{insight.status}</span>
      </div>
      <div className="uv2-optimize-detail">
        <div><span className="uv2-eyebrow">AGENT TRACE</span><strong>Inputs checked</strong><p>Project status · segment · stream · delivery indicators · Business Case link</p></div>
        <div><span className="uv2-eyebrow">BOUNDARY</span><strong>Proposal only</strong><p>Agent analysis does not edit a project, change an approved assumption or create an approval.</p></div>
        <button className="uv2-button uv2-button--primary" onClick={openInbox} type="button"><Inbox size={15} /> Review in Action Inbox</button>
      </div>
      <div className="uv2-recommendation-row"><Lightbulb size={16} /><span><strong>Recommended next step:</strong> review project-level KPI mapping, then decide whether a scenario should be simulated in an isolated copy.</span><button onClick={() => setWorkTab("kpis")} type="button">Open KPI mapping <ArrowRight size={14} /></button></div>
    </div>
  );

  const renderProgramManagement = () => {
    const projectJourneys = journeys.filter((journey) => journey.project);
    const filtered = projectJourneys.filter((journey) => {
      const status = journey.project?.status.toLowerCase() ?? "";
      if (programFilter === "Draft") return status.includes("draft");
      if (programFilter === "Pending Approval") return status.includes("pending");
      if (programFilter === "Returned") return status.includes("return") || status.includes("defer");
      if (programFilter === "Rejected") return status.includes("reject");
      if (programFilter === "Active") return status.includes("on track") || status.includes("critical") || status.includes("active") || status.includes("risk");
      return true;
    });
    return (
      <div className="uv2-program-view">
        <div className="uv2-program-head">
          <div><span className="uv2-eyebrow">PROGRAM MANAGEMENT · PROJECT OVERSIGHT</span><h3>Project starts and delivery at a glance</h3><p>Use cases and standard projects retain their type, segment and approval state.</p></div>
          <button className="uv2-button uv2-button--soft" onClick={() => setProgramFilter("All projects")} type="button"><FolderKanban size={15} /> View all projects</button>
        </div>
        <div className="uv2-program-filters" role="tablist" aria-label="Filter projects by status">
          {["Draft", "Pending Approval", "Returned", "Rejected", "Active", "All projects"].map((filter) => <button key={filter} className={programFilter === filter ? "is-selected" : ""} onClick={() => setProgramFilter(filter)} type="button">{filter}{filter === "Draft" && <b>{projectJourneys.filter((journey) => /draft/i.test(journey.project?.status ?? "")).length}</b>}{filter === "Pending Approval" && <b>{projectJourneys.filter((journey) => /pending/i.test(journey.project?.status ?? "")).length}</b>}</button>)}
        </div>
        {filtered.length === 0 ? (
          <div className="uv2-program-empty"><div className="uv2-empty-mark"><FolderKanban size={18} /></div><div><strong>No {programFilter.toLowerCase()} project records are linked here</strong><p>Filter results reflect the statuses present in this selected portfolio context. No status is inferred from missing approval history.</p></div><button className="uv2-button uv2-button--soft" onClick={() => setProgramFilter("All projects")} type="button">View all projects <ArrowRight size={14} /></button></div>
        ) : (
          <div className="uv2-pmo-project-grid">
            {filtered.map((journey) => <article className="uv2-pmo-project" key={journey.id}>
              <div className="uv2-pmo-project-top"><span className="uv2-project-type-pill">{journey.project?.projectType || "Type not classified"}</span><span className={`uv2-status uv2-status--${statusTone(journey.project?.status)}`}>{journey.project?.status}</span></div>
              <h4>{journey.title}</h4><p>{journey.description}</p>
              <div className="uv2-pmo-project-meta"><span><Building2 size={12} />{journey.segment}</span><span><Lightbulb size={12} />{journey.opportunity?.id || "Opportunity not linked"}</span><span><FileText size={12} />{journey.businessCase?.id || "No linked case"}</span></div>
              <div className="uv2-pmo-health"><span>Delivery health</span><b>{journey.project?.status === "Critical" ? "Critical" : journey.project?.status === "At Risk" ? "At risk" : journey.project?.status === "Planning" ? "Not yet rated" : "On track"}</b><span className="uv2-pmo-health-track"><i style={{ width: journey.project?.status === "Critical" ? "28%" : journey.project?.status === "At Risk" ? "53%" : "76%" }} /></span></div>
              <button onClick={() => { setSelectedJourneyId(journey.id); setActiveNav("projects"); setActiveStage("execute"); setWorkTab("overview"); }} type="button">Open project record <ArrowRight size={13} /></button>
            </article>)}
          </div>
        )}
        <div className="uv2-program-footnote"><ShieldCheck size={14} /> Value stream is cross-cutting. Project records retain their own segment, case link and approval state.</div>
      </div>
    );
  };

  const openJourney = (id: string, screen = "projects") => {
    setSelectedJourneyId(id);
    setProjectType(journeys.find((item) => item.id === id)?.project?.projectType || "Not classified");
    setActiveNav(screen);
    setActiveStage(screen === "cases" ? "plan" : screen === "opportunities" ? "discover" : "execute");
    setWorkTab("overview");
  };

  const renderPortfolio = (explore = false) => {
    const sampleObjective = isDesignSample;
    const streams = sourceValueStreams.map((name) => {
      const projects = journeys.filter((journey) => journey.stream === name && journey.project);
      const categories = [...new Set(projects.map((journey) => journey.category).filter(Boolean))];
      const propositions: Record<string, string> = Object.fromEntries(data.streams.map((stream) => [stream.name, stream.proposition]));
      return {
        id: name,
        name,
        proposition: propositions[name] ?? "Value proposition not supplied in this source record set.",
        projects,
        categories,
        measureCount: projects.reduce((count, project) => count + (project.measures?.length ?? 0), 0),
      };
    });
    const projectCount = streams.reduce((count, stream) => count + stream.projects.length, 0);
    const widgets = [
      { id: "stream-health", title: "Named value streams", subtitle: "With linked source projects", value: String(streams.length), foot: `${projectCount} projects across ${streams.length} named streams`, icon: <Activity size={16} /> },
      { id: "financial-benefit", title: "Finance-validated actual", subtitle: "Value realized", value: "Not supplied", foot: "No actual is attributed to a stream", icon: <Landmark size={16} /> },
      { id: "project-count", title: "Linked projects", subtitle: "Source portfolio records", value: String(projectCount), foot: `${streams.map((stream) => stream.projects.length).join(" · ")} by listed stream`, icon: <FolderKanban size={16} /> },
      { id: "projects-to-start", title: "Projects to start next", subtitle: "Selected eligible records", value: `${selectedProjects.length} / 3`, foot: "Created Draft or Pending Approval projects only", icon: <FolderKanban size={16} /> },
      { id: "selected-measures", title: "Selected measures", subtitle: "User-chosen KPIs", value: String(selectedMeasures.length), foot: "Current and target values retain source periods", icon: <Activity size={16} /> },
      { id: "operational-quality", title: "Stream benefit targets", subtitle: "Targets present in source", value: `0 / ${streams.length}`, foot: "Stream targets: Not set", icon: <ShieldCheck size={16} /> },
      { id: "ai-unit", title: "Objective allocation", subtitle: sampleObjective ? "$39M cost-out by stream" : "Five VRO objectives", value: sampleObjective ? "Not established" : "See objective view", foot: sampleObjective ? "Source data does not support a split" : "Review objective scorecards above", icon: <Sparkles size={16} /> },
    ];
    const objectiveTitle = sampleObjective ? "A $39.0M cost-out objective" : "VRO value outcomes and portfolio alignment";
    const objectiveDescription = sampleObjective
      ? "The $39M figure is a portfolio objective. Its allocation to named value streams is not established in the available source data."
      : "The five VRO objectives and their linked measures are shown above. No group target is inferred from missing source data.";
    return <div className="uv2-portfolio-view">
      <div className="uv2-portfolio-topline">
        <div><span className="uv2-eyebrow">{explore ? "EXPLORE PORTFOLIO · SOURCE VALUE STREAMS" : sampleObjective ? "PORTFOLIO OBJECTIVE · COST REDUCTION" : "ALLIANZ VRO OBJECTIVES"}</span>
          <h2>{explore ? "Named value streams & linked work" : objectiveTitle}</h2>
          <p>{explore ? "Expand a stream to inspect its source projects and linked delivery measures." : objectiveDescription}</p></div>
        {!explore && <button className="uv2-button uv2-button--soft" onClick={openWidgetDialog} type="button"><SlidersHorizontal size={15} /> Customize widgets</button>}
      </div>
      {!explore && <section className="uv2-value-progression" aria-label="Portfolio strategic objective and stream attribution">
        <div className="uv2-progression-title"><div><span className="uv2-eyebrow">STRATEGIC OBJECTIVE · COST REDUCTION</span><strong>Portfolio objective &amp; source attribution</strong></div><button className="uv2-text-action" title="The available source records do not provide stream-level cost-out targets, forecasts, or Finance-validated actuals." onClick={() => setAgentTab("math")} type="button"><Eye size={14} /> Explain basis</button></div>
        <div className="uv2-progression-track">
            <div><small>{sampleObjective ? "Portfolio cost-out objective" : "VRO objective scorecards"}</small><strong>{sampleObjective ? "$39.0M" : "Five objectives"}</strong><span>{sampleObjective ? "Strategic objective · not a stream target" : "Open Explore Portfolio for current objective measures"}</span></div>
          <div><small>Stream allocation</small><strong>Not established</strong><span>Not attributable from supplied records</span></div>
          <div><small>Forecast</small><strong>Not supplied</strong><span>No stream-level forecast recorded</span></div>
          <div><small>Finance-validated actual</small><strong>Not supplied</strong><span>No stream-level actual recorded</span></div>
        </div>
        <div className="uv2-allocation-note"><ShieldCheck size={14} /> {sampleObjective ? "Stream-level benefit targets are Not set. Project delivery KPIs are operational measures, not financial benefit realization." : "Project delivery KPIs are operational measures, not financial benefit realization. Review all five objectives in Explore Portfolio."}</div>
      </section>}
      {!explore && <div className={`uv2-widget-grid uv2-widget-grid--${visibleWidgets.length}`}>
        {widgets.filter((widget) => visibleWidgets.includes(widget.id)).map((widget) => <article key={widget.id} className="uv2-cockpit-widget">
          <div className="uv2-widget-icon">{widget.icon}</div><div className="uv2-widget-copy"><span>{widget.title}</span><small>{widget.subtitle}</small></div>
          <strong>{widget.value}</strong><p>{widget.foot}</p>
        </article>)}
      </div>}
      {!explore && visibleWidgets.includes("projects-to-start") && <section className="uv2-detail-section uv2-home-selection">
        <div className="uv2-section-heading"><div><span className="uv2-eyebrow">PROJECT SHORTLIST · HUMAN-SELECTED</span><h3>Projects to start next</h3></div><span>{selectedProjects.length} / 3</span></div>
        {selectedProjects.length
          ? <div className="uv2-template-list">{selectedProjects.map((journey) => {
            const project = journey.project!;
            return <button key={project.id} onClick={() => {
              setSelectedJourneyId(journey.id);
              setActiveNav("projects");
              setActiveStage("execute");
              setWorkTab("overview");
            }} type="button">
              <span className="uv2-template-mark"><FolderKanban size={15} /></span>
              <span><strong>{journey.title}</strong><small>{project.status} · {journey.segment}{project.owner ? ` · ${project.owner}` : ""}</small>
                <small>{project.note ?? "No delivery indicator or start date recorded."}</small></span>
              <ChevronRight size={16} />
            </button>;
          })}</div>
          : <p className="uv2-help-copy">No projects are selected. Only created Draft or Pending Approval project records are eligible. <button className="uv2-inline-button" onClick={openWidgetDialog} type="button">Choose projects</button></p>}
      </section>}
      {!explore && visibleWidgets.includes("selected-measures") && <section className="uv2-detail-section uv2-home-selection">
        <div className="uv2-section-heading"><div><span className="uv2-eyebrow">SELECTED MEASURES · SOURCE-LINKED</span><h3>Individual KPIs</h3></div><span>{selectedMeasures.length} selected</span></div>
        {selectedMeasures.length
          ? <div className="uv2-template-list">{selectedMeasures.map((kpi) => <button key={kpi.id} onClick={() => { setSelectedKpi(kpi.id); setActiveNav("kpis"); }} type="button">
            <span className="uv2-template-mark uv2-template-mark--blue"><Activity size={15} /></span>
            <span><strong>{kpi.name}</strong><small>{kpi.current} current · target {kpi.target} · {kpi.period}</small>
              <small>{kpi.source} · {kpi.scope} · {kpi.projects.length ? `${kpi.projects.length} linked projects` : "No project link recorded"}</small></span>
            <ChevronRight size={16} />
          </button>)}</div>
          : <p className="uv2-help-copy">No individual KPIs are selected. <button className="uv2-inline-button" onClick={openWidgetDialog} type="button">Choose measures</button></p>}
      </section>}
      <div className="uv2-stream-list-heading"><div><span className="uv2-eyebrow">VALUE STREAMS · SOURCE RECORDS</span><h3>Named propositions, projects &amp; linked delivery KPIs</h3></div><span className="uv2-count-badge">{streams.length} streams · {projectCount} projects</span></div>
      <div className="uv2-stream-cards">{streams.map((stream, index) => <article className="uv2-stream-card" key={stream.id}>
        <div className="uv2-stream-card-main">
          <div className="uv2-stream-card-heading"><span className="uv2-stream-index">0{index + 1}</span><div><span className="uv2-stream-type">VALUE STREAM · {stream.projects.length} PROJECTS</span><strong>{stream.name}</strong></div><button type="button" className="uv2-stream-expand-toggle" aria-expanded={streamExpanded && expandedStreamId === stream.id} aria-label={`Toggle ${stream.name} detail`} onClick={() => { setStreamExpanded((open) => !(open && expandedStreamId === stream.id)); setExpandedStreamId(stream.id); }}>{streamExpanded && expandedStreamId === stream.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button></div>
          <p className="uv2-stream-proposition">{stream.proposition}</p>
          <div className="uv2-stream-value-types"><small>Value types in linked records</small>{stream.categories.map((category) => <span key={category}>{category}</span>)}</div>
          <div className="uv2-stream-values"><span><small>Benefit target</small><b>Not set</b></span><span><small>Forecast</small><b>Not supplied</b></span><span><small>Finance-validated actual</small><b>Not supplied</b></span><span><small>Project delivery KPIs</small><b>{stream.measureCount}</b></span></div>
          <div className="uv2-stream-meta"><span>{stream.projects.length} linked projects</span><span>Stream allocation: Not established</span></div>
        </div>
        {streamExpanded && expandedStreamId === stream.id && <div className="uv2-stream-expanded">
          <div><b>Stream benefit evidence</b><span>Benefit target: Not set · forecast and Finance-validated actual: Not supplied.</span><small>Linked delivery KPIs describe project performance only; they are not benefit forecasts or realized value.</small></div>
          <div className="uv2-stream-project-links"><b>Linked projects &amp; delivery KPIs</b>{stream.projects.map((item) => <button key={item.id} onClick={() => openJourney(item.id)} type="button"><FolderKanban size={14} /><span>{item.title}<small>{item.segment} · {item.category ?? "Value type not supplied"} · {item.project?.status}</small><span className="uv2-stream-kpi-list">{item.measures?.map((measure) => <i key={measure.label}>{measure.label}: {measure.value}</i>)}</span></span><ChevronRight size={14} /></button>)}<button className="uv2-kpi-link" onClick={() => { setActiveNav("kpis"); setActiveStage("measure"); }} type="button"><Target size={13} /> Open KPI workspace · {stream.measureCount} project measures</button></div>
        </div>}
      </article>)}</div>
      <div className="uv2-illustrative-caption">{data.portfolioCaption}</div>
    </div>;
  };

  const renderOpportunities = () => <div className="uv2-screen-view">
    <div className="uv2-screen-heading"><div><span className="uv2-eyebrow">VALUE REALIZATION · OPPORTUNITY INTAKE</span><h2>Opportunity pipeline</h2><p>Project Opportunity → Business Case / Investment Case → Project. Human review gates remain explicit.</p></div><button className="uv2-button uv2-button--primary" onClick={() => setNewOpportunityOpen(true)} type="button"><Plus size={15} /> New opportunity</button></div>
    <div className="uv2-pipeline">
      {[["Draft intake", journeys.filter((j) => j.opportunity?.status.toLowerCase().includes("draft")).length], ["Discovery", journeys.filter((j) => j.opportunity && !j.opportunity.status.toLowerCase().includes("draft")).length], ["Business case", journeys.filter((j) => j.businessCase).length], ["Project", journeys.filter((j) => j.project).length]].map(([label, count]) => <div key={label}><small>{label}</small><strong>{count}</strong></div>)}
    </div>
    <div className="uv2-screen-split"><div className="uv2-record-cards">{journeys.filter((j) => j.opportunity).map((journey) => <button key={journey.id} className={`uv2-record-card ${selectedJourney.id === journey.id ? "is-selected" : ""}`} onClick={() => setSelectedJourneyId(journey.id)} type="button"><div><span className={`uv2-status uv2-status--${statusTone(journey.opportunity?.status)}`}>{journey.opportunity?.status}</span><span className="uv2-opportunity-type">{journey.category || "Opportunity"}</span></div><strong>{journey.title}</strong><p>{journey.description}</p><small>{journey.segment} · {journey.opportunity?.id}</small></button>)}</div>
      <section className="uv2-detail-section uv2-selected-record"><div className="uv2-section-heading"><div><span className="uv2-eyebrow">SELECTED OPPORTUNITY</span><h3>{selectedJourney.title}</h3></div><Lightbulb size={18} /></div><dl className="uv2-field-list"><div><dt>Segment</dt><dd>{selectedJourney.segment}</dd></div><div><dt>Type</dt><dd>{selectedJourney.category || "Not supplied"}</dd></div><div><dt>Indicative investment</dt><dd>{selectedJourney.opportunityInputs?.indicativeInvestment || "Not supplied"}</dd></div><div><dt>Value stream</dt><dd>{selectedJourney.stream}</dd></div></dl><div className="uv2-human-gate"><ShieldCheck size={16} /><span><b>Human opportunity review</b><small>{selectedJourney.approvalTraceAvailable ? `Human ${selectedJourney.opportunity?.status} decision recorded in this preview.` : "No reviewer decision is recorded. Business Case stays gated."}</small></span></div>
        {selectedJourney.opportunity && <div className="uv2-decision-actions"><span>Record a local reviewer decision:</span><button onClick={() => { setJourneys((all) => all.map((item) => item.id === selectedJourney.id ? { ...item, opportunity: { ...item.opportunity!, status: "GO · human review" }, approvalTraceAvailable: true } : item)); notify("Human GO decision recorded in this local preview only."); }} type="button">GO</button><button onClick={() => { setJourneys((all) => all.map((item) => item.id === selectedJourney.id ? { ...item, opportunity: { ...item.opportunity!, status: "Hold · human review" }, approvalTraceAvailable: true } : item)); notify("Human hold recorded in this local preview only."); }} type="button">Hold</button><button onClick={() => { setJourneys((all) => all.map((item) => item.id === selectedJourney.id ? { ...item, opportunity: { ...item.opportunity!, status: "No-Go · human review" }, approvalTraceAvailable: true } : item)); notify("Human no-go recorded in this local preview only."); }} type="button">No-Go</button></div>}
        <div className="uv2-action-row"><button className="uv2-button uv2-button--soft" onClick={() => { setActiveNav("inbox"); setInboxMode("approvals"); }} type="button"><Inbox size={14} /> Open review</button><button className="uv2-button uv2-button--primary" disabled={!selectedJourney.opportunity || !selectedJourney.approvalTraceAvailable || !selectedJourney.opportunity.status.toLowerCase().includes("go")} onClick={createBusinessCaseFromOpportunity} type="button"><FileText size={14} /> Create Business Case</button></div><small className="uv2-gate-note">Enabled only after a human GO decision on the linked opportunity.</small></section></div>
  </div>;

  const renderCases = () => <div className="uv2-screen-view">
    <div className="uv2-screen-heading"><div><span className="uv2-eyebrow">VALUE REALIZATION · INVESTMENT DECISION</span><h2>Business &amp; Investment Cases</h2><p>Investment economics, Go / No-Go criteria and stakeholder review travel together.</p></div><span className="uv2-status uv2-status--neutral">Linked records · {journeys.filter((j) => j.businessCase).length}</span></div>
    <div className="uv2-case-layout"><div className="uv2-case-list">{journeys.filter((j) => j.businessCase).map((item) => <button key={item.id} className={`uv2-case-card ${selectedJourney.id === item.id ? "is-selected" : ""}`} onClick={() => { setSelectedJourneyId(item.id); setInvestmentTab("Investment"); }} type="button"><span className={`uv2-status uv2-status--${statusTone(item.businessCase?.status)}`}>{item.businessCase?.status}</span><strong>{item.title}</strong><p>{item.description}</p><span className="uv2-case-card-meta">{item.segment} · {item.businessCase?.id}</span></button>)}<button className="uv2-case-create" disabled={!selectedJourney.opportunity?.status.toLowerCase().includes("go") || !selectedJourney.approvalTraceAvailable || !!selectedJourney.businessCase} onClick={createBusinessCaseFromOpportunity} type="button"><Plus size={14} /> Start from reviewed opportunity</button></div>
      <section className="uv2-case-detail"><div className="uv2-case-detail-title"><div><span className="uv2-eyebrow">INVESTMENT CASE</span><h3>{selectedJourney.title}</h3><p>Sponsor: {selectedJourney.sponsor ?? selectedJourney.project?.owner ?? "Not supplied"} · Segment: {selectedJourney.segment}</p></div><span className={`uv2-status uv2-status--${statusTone(selectedJourney.businessCase?.status)}`}>{selectedJourney.businessCase?.status || "Not created"}</span></div>
        <div className="uv2-case-tabs" role="tablist" aria-label="Investment Case sections">{["Investment", "Go / No-Go", "Stakeholders"].map((tab) => <button role="tab" aria-selected={investmentTab === tab} className={investmentTab === tab ? "is-selected" : ""} key={tab} onClick={() => setInvestmentTab(tab)} type="button">{tab}</button>)}<span className="uv2-tab-divider" />{["Pipeline", "AI Insights", "AIOps"].map((tab) => <button className={`uv2-optional-tab ${investmentTab === tab ? "is-selected" : ""}`} key={tab} onClick={() => setInvestmentTab(tab)} type="button">{tab}<small>Optional</small></button>)}</div>
        {investmentTab === "Investment" && <div className="uv2-case-section"><div className="uv2-case-summary-grid"><div><small>Investment request</small><strong>{selectedJourney.project?.budget || selectedJourney.opportunityInputs?.indicativeInvestment || "Not supplied"}</strong></div><div><small>NPV planning</small><strong>Not supplied</strong></div><div><small>ROI planning</small><strong>Not supplied</strong></div><div><small>Payback</small><strong>Not supplied</strong></div></div><h4>Investment breakdown</h4><div className="uv2-breakdown"><span>Implementation / change</span><b>Not supplied</b><span>Annual operating cost</span><b>Not supplied</b><span>Benefit timing &amp; assumptions</span><b>Planning required</b></div><p className="uv2-small-note">No missing financial inputs are inferred. Finance-validated realized value remains separate from forecast and approved benefit plan.</p></div>}
        {investmentTab === "Go / No-Go" && <div className="uv2-case-section"><h4>Decision criteria</h4>{[["Strategic fit & investment objective","35%"],["Financial & total-cost case","35%"],["Customer, resilience or regulatory outcomes","30%"]].map(([label, weight]) => <div className="uv2-criteria-row" key={label}><span><b>{label}</b><small>Score and evidence not supplied</small></span><strong>{weight}</strong><span className="uv2-mini-state">Not assessed</span></div>)}<div className="uv2-human-gate"><ShieldCheck size={16} /><span><b>Funding approval is a separate human gate</b><small>{selectedJourney.fundingApproved ? "Funding decision recorded in this preview; project approval remains separate." : "No funding decision is inferred from the linked case status."}</small></span></div><div className="uv2-funding-actions"><button className="uv2-button uv2-button--primary" onClick={() => recordFundingDecision("approve")} type="button"><Check size={14} /> Approve funding &amp; create Draft project</button><button className="uv2-button uv2-button--soft" onClick={() => recordFundingDecision("return")} type="button">Return for review</button><button className="uv2-button uv2-button--soft" onClick={() => recordFundingDecision("reject")} type="button">Reject funding</button></div><small className="uv2-gate-note">These controls record explicit reviewer choices locally; no decision is represented as a live Allianz approval.</small></div>}
        {investmentTab === "Stakeholders" && <div className="uv2-case-section"><h4>Stakeholder reviews</h4>{[["Business sponsor",selectedJourney.sponsor ?? selectedJourney.project?.owner ?? "Not supplied","Review not recorded"],["Finance","Value Office Finance","Review not recorded"],["Business segment owner",selectedJourney.segment,"Review not recorded"]].map(([role, owner, status]) => <div className="uv2-stakeholder-row" key={role}><span className="uv2-person-mark">{role.slice(0,1)}</span><span><b>{role}</b><small>{owner}</small></span><em>{status}</em></div>)}</div>}
        {!["Investment","Go / No-Go","Stakeholders"].includes(investmentTab) && <div className="uv2-optional-panel"><Sparkles size={18} /><div><b>{investmentTab} · optional context</b><p>This secondary view supports assessment; it does not replace the required Investment, Go / No-Go or Stakeholders sections.</p></div></div>}
      </section></div>
  </div>;

  const renderKpis = () => {
    const kpis = data.kpis;
    const selected = kpis.find((item) => item.id === selectedKpi) || kpis[0];
    return <div className="uv2-screen-view">
      <div className="uv2-screen-heading"><div><span className="uv2-eyebrow">MEASURE · KPI TRACKING &amp; PROJECT MAPPING</span><h2>KPIs with their mapped work in view</h2><p>Enterprise, segment and project tracking levels remain distinct; a project may contribute to multiple KPIs.</p></div><button className="uv2-button uv2-button--soft" onClick={() => notify("KPI creation is a local prototype action; no KPI record is changed.")} type="button"><Plus size={14} /> Add KPI</button></div>
      <div className="uv2-kpi-screen-grid"><div className="uv2-kpi-cards">{kpis.map((item) => <button key={item.id} className={`uv2-kpi-screen-card ${selectedKpi === item.id ? "is-selected" : ""}`} onClick={() => setSelectedKpi(item.id)} type="button"><div className="uv2-kpi-card-top"><span className="uv2-kpi-category">{item.category}</span><span className="uv2-kpi-state">{item.status}</span></div><strong>{item.name}</strong><div className="uv2-kpi-values"><span><small>Current</small><b>{item.current}</b></span><span><small>Target</small><b>{item.target}</b></span><i>{item.direction}</i></div><p>{item.interpretation}</p><div className="uv2-kpi-foot"><span>{item.level} level</span><span>{item.period} · {item.source}</span></div></button>)}</div>
        <section className="uv2-kpi-mapped"><span className="uv2-eyebrow">MAPPED PROJECTS · {selected.level.toUpperCase()} KPI</span><h3>{selected.name}</h3><p>{selected.scope} · {selected.period} · Source: {selected.source}</p><div className="uv2-mapped-projects">{selected.projects.map((projectName, idx) => { const item = journeys.find((journey) => journey.title === projectName); return <button key={projectName} onClick={() => item && openJourney(item.id)} type="button"><span className="uv2-mapped-icon"><FolderKanban size={15} /></span><span><b>{projectName}</b><small>{item?.segment || "Property & Casualty"} · {item?.project?.status || "Linked project"}</small></span><span className={`uv2-link-kind ${idx === 0 ? "is-direct" : ""}`}>{idx === 0 ? "Direct" : "Indirect"}</span><ChevronRight size={14} /></button>; })}</div><div className="uv2-kpi-accessible">Project links open the linked project record. Link type: direct KPI ownership or indirect contribution.</div></section>
      </div></div>;
  };

  const renderSkills = () => <div className="uv2-screen-view">
    <div className="uv2-screen-heading"><div><span className="uv2-eyebrow">VALUE REALIZATION · SKILLS LIBRARY</span><h2>Skills catalog</h2><p>Versioned, human-confirmed templates for opportunity discovery, investment assurance and project delivery.</p></div><button className="uv2-button uv2-button--soft" onClick={() => isDesignSample ? notify("Skill template changes are held locally in this preview.") : configId ? setLocation(`/ecc-dashboard?configId=${encodeURIComponent(configId)}`) : notify("Company context is unavailable; Skills Studio was not opened.")} type="button">{isDesignSample ? <><Plus size={14} /> Add template</> : <><ArrowUpRight size={14} /> Open Skills Studio</>}</button></div>
    <div className="uv2-skills-list">{data.skills.map(([name, purpose, phase, agent, source, state, version]) => <article className="uv2-skill-card" key={name}><div className="uv2-skill-card-top"><span className="uv2-skill-mark"><Sparkles size={16} /></span><div><strong>{name}</strong><small>{phase}</small></div><span className={`uv2-status uv2-status--${state.includes("editable") ? "positive" : "neutral"}`}>{state}</span></div><p>{skillEdits[name] || purpose}</p><div className="uv2-skill-meta"><span><small>Using agent</small><b>{agent}</b></span><span><small>Owner / contact</small><b>Value Office · team contact</b></span><span><small>Technical source</small><b>{source}</b></span><span><small>Version / evaluation</small><b>{version} · human-controlled</b></span></div><div className="uv2-skill-actions"><button disabled={!isDesignSample} title={!isDesignSample ? "Managed by the versioned Skills Studio; this view is read-only." : undefined} onClick={() => setSkillEditor({ name, purpose: skillEdits[name] || purpose })} type="button">Edit template</button><button onClick={() => isDesignSample ? notify(`${name} · ${version} · ${source}`) : configId ? setLocation(`/ecc-dashboard?configId=${encodeURIComponent(configId)}`) : notify("Company context is unavailable; Skills Studio was not opened.")} type="button">Version details <ArrowRight size={13} /></button></div></article>)}</div>
    <div className="uv2-illustrative-caption">{data.skillsCaption}</div>
  </div>;

  const renderInboxScreen = () => <div className="uv2-screen-view">
    <div className="uv2-screen-heading"><div><span className="uv2-eyebrow">VALUE REALIZATION · HUMAN CONTROL</span><h2>Action Inbox</h2><p>Human approval and oversight are first-class workflow destinations.</p></div><span className="uv2-status uv2-status--pending">{data.reviewCount} gates to inspect</span></div>
    <div className="uv2-inbox-screen-tabs" role="tablist" aria-label="Action Inbox views"><button className={inboxMode === "approvals" ? "is-selected" : ""} onClick={() => setInboxMode("approvals")} type="button"><ShieldCheck size={15} /> Approvals</button><button className={inboxMode === "oversight" ? "is-selected" : ""} onClick={() => setInboxMode("oversight")} type="button"><Eye size={15} /> Oversight</button></div>
    {inboxMode === "approvals" ? <div className="uv2-approval-list">
      <article className="uv2-approval-card"><span className="uv2-approval-icon"><Lightbulb size={17} /></span><div><span className="uv2-eyebrow">OPPORTUNITY GATE · HUMAN REVIEW</span><h3>Opportunity GO / hold / no-go</h3><p>Review the selected intake, assessment answers and supporting evidence before permitting Business Case creation.</p><small>{selectedJourney.title} · {selectedJourney.opportunity?.status || "No linked opportunity"}</small></div><button className="uv2-button uv2-button--soft" onClick={() => { setActiveNav("opportunities"); setActiveStage("discover"); }} type="button">Review opportunity <ArrowRight size={13} /></button></article>
      <article className="uv2-approval-card"><span className="uv2-approval-icon is-funding"><Landmark size={17} /></span><div><span className="uv2-eyebrow">FUNDING GATE · SEPARATE DECISION</span><h3>Investment / funding approval</h3><p>Funding decision is independent of sponsor and opportunity review. An approved funded case may create its linked project.</p><small>{selectedJourney.businessCase?.id || "No selected Business Case"} · decision not inferred</small></div><button className="uv2-button uv2-button--soft" onClick={() => { setActiveNav("cases"); setActiveStage("plan"); }} type="button">Review case <ArrowRight size={13} /></button></article>
      <article className="uv2-approval-card"><span className="uv2-approval-icon"><FolderKanban size={17} /></span><div><span className="uv2-eyebrow">PROJECT ACCEPTANCE</span><h3>Project approval / activation</h3><p>Draft or pending project status remains separate from funded Business Case status and requires its own human review.</p><small>Project acceptance precedes the BMAD launch action.</small></div><button className="uv2-button uv2-button--soft" onClick={() => { setActiveNav("program"); setProgramFilter("Pending Approval"); }} type="button">Open Program Management <ArrowRight size={13} /></button></article>
    </div> : <div className="uv2-oversight-screen"><h3>Oversight queue</h3><div className="uv2-oversight-entry"><Sparkles size={16} /><span><b>Agent recommendations</b><small>Advisory output only; no source record changes or decisions.</small></span><span className="uv2-mini-state">Review</span></div><div className="uv2-oversight-entry"><Activity size={16} /><span><b>Benefit evidence &amp; source trace</b><small>Inspect formula, baseline, assumptions, source and validation state.</small></span><button onClick={() => setAgentTab("math")} type="button">Inspect</button></div><div className="uv2-oversight-entry"><Clock3 size={16} /><span><b>Delivery flow signals</b><small>Cycle time, WIP and flow efficiency inform delivery health, not benefit realization.</small></span><span className="uv2-mini-state">Monitor</span></div></div>}
  </div>;

  const renderStageContent = () => {
    if (!isDesignSample) {
      if (workTab === "evidence") {
        return <div className="uv2-gate-panel">
          <div className="uv2-gate-icon"><Paperclip size={19} /></div>
          <div><span className="uv2-eyebrow">SOURCE EVIDENCE</span><h3>Open the linked source record</h3>
            <p>Project and Business Case attachments stay in their governed record workflows.</p>
            <button className="uv2-button uv2-button--primary" onClick={openSelectedProject} type="button">Open linked record <ArrowRight size={14} /></button>
          </div>
        </div>;
      }
      if (activeStage === "discover") return <BusinessCaseLifecycle view="opportunities" />;
      if (activeStage === "plan") return <BusinessCaseLifecycle view="business-cases" />;
      if (activeStage === "measure") return <KPIAttributionPanel workbench />;
      if (activeStage === "optimize") {
        return <div className="uv2-gate-panel">
          <div className="uv2-gate-icon"><Inbox size={19} /></div>
          <div><span className="uv2-eyebrow">OPTIMIZE · HUMAN REVIEW</span><h3>Recommendations do not approve records</h3>
            <p>Review proposed changes and record decisions in the Action Inbox.</p>
            <button className="uv2-button uv2-button--primary" onClick={openInbox} type="button">Open Action Inbox <ArrowRight size={14} /></button>
          </div>
        </div>;
      }
      if (selectedJourney.project) {
        const project = selectedJourney.project;
        return <div className="uv2-content-grid">
          <section className="uv2-detail-section">
            <div className="uv2-section-heading"><div><span className="uv2-eyebrow">EXECUTE · PROJECT RECORD</span><h3>{selectedJourney.title}</h3></div><span className={`uv2-status uv2-status--${statusTone(project.status)}`}>{project.status}</span></div>
            <p className="uv2-help-copy">{selectedJourney.description}</p>
            <dl className="uv2-field-list">
              <div><dt>Project ID</dt><dd>{project.id}</dd></div>
              <div><dt>Business segment</dt><dd>{selectedJourney.segment}</dd></div>
              <div><dt>Value stream</dt><dd>{selectedJourney.stream}</dd></div>
              <div><dt>Project type</dt><dd>{project.projectType ?? "Not classified"}</dd></div>
              <div><dt>Project owner</dt><dd>{project.owner ?? "Not assigned"}</dd></div>
              <div><dt>Opportunity</dt><dd>{selectedJourney.opportunity?.id ?? "Not linked"}</dd></div>
              <div><dt>Business Case</dt><dd>{selectedJourney.businessCase?.id ?? "Not linked"}</dd></div>
              <div><dt>Delivery indicator / note</dt><dd>{project.note ?? "No delivery indicator or start date recorded"}</dd></div>
            </dl>
            <div className="uv2-action-row">
              <button className="uv2-button uv2-button--primary" onClick={openSelectedProject} type="button">Open source project record <ArrowRight size={14} /></button>
              <button className="uv2-button uv2-button--soft" disabled={selectedJourney.projectAccepted !== true} onClick={openSelectedProject} type="button">Open project record for BMAD / use-case v0</button>
            </div>
            {selectedJourney.projectAccepted !== true && <small className="uv2-gate-note">BMAD and use-case v0 remain explicit post-acceptance project actions.</small>}
          </section>
          <section className="uv2-detail-section">
            <div className="uv2-section-heading"><div><span className="uv2-eyebrow">LINKED DELIVERY MEASURES</span><h3>Project KPIs</h3></div><Activity size={18} /></div>
            {selectedJourney.measures?.length
              ? <div className="uv2-template-list">{selectedJourney.measures.map((measure) => <div key={`${measure.label}-${measure.value}`}>
                <span className="uv2-template-mark uv2-template-mark--blue"><Activity size={15} /></span>
                <span><strong>{measure.label}</strong><small>{measure.value} · {measure.kind === "value" ? "value measure" : "delivery indicator"}</small></span>
              </div>)}</div>
              : <p className="uv2-help-copy">No KPI is linked to this project in the available workbench records.</p>}
            <button className="uv2-button uv2-button--soft" onClick={() => setActiveNav("kpis")} type="button">Open KPI tracking <ArrowRight size={14} /></button>
          </section>
        </div>;
      }
      return <div className="uv2-gate-panel">
        <div className="uv2-gate-icon"><FolderKanban size={19} /></div>
        <div><span className="uv2-eyebrow">EXECUTE · PROJECT</span><h3>Project delivery workspace</h3>
          <p>Open the linked project record to review its live plan, owner, status and approval history.</p>
          <button className="uv2-button uv2-button--primary" onClick={openSelectedProject} type="button">Open project record <ArrowRight size={14} /></button>
        </div>
      </div>;
    }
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
          <span className="uv2-eyebrow">EXPLAINABLE DRILL-DOWN · VALUE DRIVER TREE</span>
          <h3>Value Driver Tree</h3>
          <div className="uv2-vdt-tree" aria-label="Value driver tree from Group Operating Profit through Net Underwriting Result to operational drivers">
            <div className="uv2-vdt-root"><b>Group Operating Profit</b><small>Value: Not set</small></div>
            <span className="uv2-vdt-connector" aria-hidden="true" />
            <div className="uv2-vdt-node"><b>Net Underwriting Result</b><small>Value: Not set</small></div>
            <span className="uv2-vdt-connector" aria-hidden="true" />
            <div className="uv2-vdt-equation"><b>Earned Premiums − (Claims Costs + Operating Expenses)</b><small>Calculation inputs: Not set</small></div>
            <div className="uv2-vdt-driver-heading"><GitBranch size={13} /><span>Operational driver leaves</span><small>Each value is Not set</small></div>
            <div className="uv2-vdt-drivers">{["Automation rate", "Unit cost / FTE", "Claim settlement SLA", "Vendor contract compliance", "OpEx per policy", "Tech / cloud / AI run-cost per unit"].map((driver) => <button key={driver} onClick={() => { setActiveNav("kpis"); setActiveStage("measure"); setWorkTab("kpis"); }} type="button"><span>{driver}</span><b>Not set</b></button>)}</div>
          </div>
          <div className="uv2-vdt-integrity"><ShieldCheck size={14} /><span><b>Operating-driver estimates are not realized value.</b> Finance-validated realized value: Not supplied.</span></div>
          <button className="uv2-text-action" type="button" onClick={() => { setActiveNav("kpis"); setActiveStage("measure"); setWorkTab("kpis"); }}>Open linked KPI workspace <ArrowRight size={14} /></button>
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
          <div className="uv2-insight-card-top"><span className="uv2-insight-tag"><CircleAlert size={12} /> DELIVERY SIGNAL</span><button aria-label="More insight actions" type="button" onClick={openInbox}><MoreHorizontal size={17} /></button></div>
          <strong>{insight.title}</strong>
          <p>{insight.status} project status in the {insight.stream}.</p>
          <div className="uv2-insight-separator" />
          <p>Compare delivery indicators with the case baseline and linked KPIs before updating portfolio forecasts.</p>
          <button className="uv2-text-action" onClick={() => { setSelectedJourneyId(insight.journeyId); setActiveStage("optimize"); }} type="button">Inspect project drivers <ArrowRight size={14} /></button>
        </div>
        <div className="uv2-agent-skill">
          <div><Sparkles size={15} /><strong>Applied skill</strong></div>
          <span>{data.appliedSkill}</span>
          <small>Meaningful changes only · recommendation routed to human review</small>
        </div>
        <div className="uv2-agent-footer">
          <button className="uv2-button uv2-button--primary uv2-button--wide" onClick={openInbox} type="button"><Inbox size={15} /> Open Action Inbox</button>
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
        <button className="uv2-inbox-trigger" onClick={openInbox} type="button"><Inbox size={16} /><span>Action Inbox</span></button>
        <button className="uv2-top-icon" aria-label="Open Action Inbox" title="Open Action Inbox" onClick={openInbox} type="button"><Bell size={17} /></button>
        <div className="uv2-account-menu">
          <button
            className="uv2-avatar"
            aria-label="Open admin menu"
            aria-haspopup="menu"
            aria-expanded={adminMenuOpen}
            title="Admin menu"
            onClick={() => setAdminMenuOpen((open) => !open)}
            type="button"
          >VO</button>
          {adminMenuOpen && <div className="uv2-admin-popover" role="menu" aria-label="Admin menu">
            <span className="uv2-admin-popover-label">Administration</span>
            <button role="menuitem" onClick={() => { setAdminMenuOpen(false); setLocation("/white-label/switch"); }} type="button"><ArrowLeftRight size={15} />Switch Company</button>
            <button role="menuitem" onClick={() => { setAdminMenuOpen(false); setLocation("/settings?from=value-office"); }} type="button"><Settings size={15} />Settings</button>
          </div>}
        </div>
      </header>

      <div className={`uv2-workspace ${isFullScreenView ? "uv2-workspace--screen" : ""} ${["opportunities", "cases"].includes(activeNav) ? "uv2-workspace--record" : ""}`}>
        <aside className="uv2-records-panel">
          <div className="uv2-stream-context">
            <button className="uv2-stream-context-toggle" aria-expanded={streamExpanded} onClick={() => setStreamExpanded((open) => !open)} type="button"><span className="uv2-eyebrow">VALUE STREAM · CROSS-CUTTING</span>{streamExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</button>
            <h2>{selectedStream?.name ?? selectedJourney.stream}</h2>
            <p>{selectedStream?.summary ?? "No value stream is linked to this record."}</p>
            <div className="uv2-stream-health"><span className={`uv2-status uv2-status--${selectedStream?.health.tone ?? "neutral"}`}>{selectedStream?.health.label ?? "Not rated"}</span><small>Stream health</small></div>
            <div className="uv2-stream-stats"><span><b>{selectedStreamJourneys.filter((item) => item.project).length}</b> projects</span><span><b>{selectedStreamCases.length}</b> cases</span><span><b>{selectedStreamMeasures}</b> KPI types</span></div>
            {streamExpanded && <div className="uv2-context-expansion"><b>Linked projects · {selectedJourney.stream}</b>{selectedStreamJourneys.filter((item) => item.project).slice(0, 4).map((item) => <button key={item.id} onClick={() => openJourney(item.id)} type="button"><FolderKanban size={13} />{item.title}</button>)}<button onClick={() => { setActiveNav("kpis"); setActiveStage("measure"); }} type="button"><Target size={13} /> View {selectedStreamMeasures} KPI types</button></div>}
          </div>

          <div className="uv2-record-list-head">
            <div><span className="uv2-eyebrow">IN THIS WORKSPACE</span><h3>Linked work</h3></div>
            <button aria-label="More record options" onClick={() => setPaletteOpen(true)} type="button"><MoreHorizontal size={18} /></button>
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
          <button className="uv2-new-opportunity" onClick={openOpportunityWorkflow} type="button"><Plus size={15} /><span>Create Project Opportunity</span><kbd>⌘ N</kbd></button>
          <section className="uv2-project-starts" aria-label="Projects preparing to start">
            <div className="uv2-project-starts-heading"><span><FolderKanban size={14} /> Projects preparing to start</span><b>{projectStartCount}</b></div>
            {projectStarts.length ? <div className="uv2-project-starts-list">{projectStarts.slice(0, 3).map((journey) => <button key={journey.id} onClick={() => { setSelectedJourneyId(journey.id); setActiveNav("projects"); setActiveStage("execute"); setWorkTab("overview"); }} type="button"><span>{journey.title}<small>{journey.project?.status} · {journey.segment}</small></span><ArrowRight size={13} /></button>)}</div>
              : <div className="uv2-project-starts-empty"><p>No Draft or Pending Approval Project records. Opportunities and Business Cases are not counted as projects.</p><button onClick={() => { const approved = journeys.find((journey) => journey.businessCase?.status.toLowerCase().includes("approved")); if (approved) setSelectedJourneyId(approved.id); setActiveNav("cases"); setActiveStage("plan"); setInvestmentTab("Go / No-Go"); }} type="button">Review approved cases <ArrowRight size={12} /></button></div>}
          </section>
        </aside>

        <main className={`uv2-main-work ${isFullScreenView ? "uv2-main-work--screen" : ""}`}>
          <div className="uv2-main-header">
            <div>
              <span className="uv2-eyebrow">ALLIANZ VALUE OFFICE · UNIFIED WORKBENCH</span>
              <h1>{activeNav === "overview" ? "Portfolio cockpit" : activeNav === "explore" ? "Explore Portfolio" : activeNav === "opportunities" ? "Opportunities" : activeNav === "cases" ? "Business / Investment Cases" : activeNav === "kpis" ? "KPI Tracking & Project Mapping" : activeNav === "skills" ? "Skills Library" : activeNav === "inbox" ? "Action Inbox" : activeNav === "program" ? "Program Management" : activeNav === "projects" ? "Project workspace" : "Unified value realization"}</h1>
              <p>Connected work, linked records and human decisions in one shared context.</p>
            </div>
            <div className="uv2-main-header-actions">
              <button className="uv2-health-chip" onClick={() => { if (isDesignSample) { setActiveNav("inbox"); setInboxMode("oversight"); } else openInbox(); }} type="button"><span className="uv2-health-dot" /> Review queue <b>{data.reviewCount}</b></button>
              <button className="uv2-more-button" aria-label="Workspace actions" onClick={() => setPaletteOpen(true)} type="button"><MoreHorizontal size={18} /></button>
            </div>
          </div>
          {activeNav === "overview" && renderHomeLifecycleRail()}
          {["projects", "program"].includes(activeNav) && <>
          <section className="uv2-lifecycle">
            <div className="uv2-lifecycle-heading"><div><span className="uv2-eyebrow">ONE JOURNEY · PROGRESSIVE GATES</span><strong>Lifecycle</strong></div><button onClick={() => setAgentTab("insights")} type="button"><Sparkles size={14} /> Skills + process</button></div>
            <div className="uv2-stage-track" role="tablist" aria-label="Lifecycle stages">
              {stages.map((stage, index) => (
                <div className="uv2-stage-unit" key={stage.id}>
                  <button
                    className={`uv2-stage-button ${activeStage === stage.id ? "is-active" : ""}`}
                    title={stage.skill}
                    onClick={() => getStageForCommand(stage.id)}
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
          </>}
          {activeNav === "overview" && (isDesignSample
            ? renderPortfolio()
            : <div className="uv2-connected-view"><VroObjectivesPanel workbench />{renderPortfolio()}</div>)}
          {activeNav === "explore" && renderPortfolio(true)}
          {activeNav === "opportunities" && (isDesignSample
            ? renderOpportunities()
            : <BusinessCaseLifecycle view="opportunities" workbench />)}
          {activeNav === "cases" && (isDesignSample
            ? renderCases()
            : <BusinessCaseLifecycle view="business-cases" workbench />)}
          {activeNav === "kpis" && (isDesignSample
            ? renderKpis()
            : <KPIAttributionPanel workbench />)}
          {activeNav === "skills" && renderSkills()}
          {activeNav === "inbox" && (isDesignSample ? renderInboxScreen() : <ValueOperationsPage embedded />)}
          {activeNav === "program" && <div className="uv2-screen-view">{isDesignSample
            ? renderProgramManagement()
            : <AllianzPmoWorkspace onDrillDown={(type, id) => {
              const journey = journeys.find((item) => item.id === id || item.project?.id === id);
              if (journey) openJourney(journey.id, "projects");
              else notify(`No linked project is available for this ${type} record.`);
            }} />}</div>}
          {activeNav === "projects" && <>
          <section className="uv2-record-workspace">
            <div className="uv2-record-workspace-head">
              <div className="uv2-record-title">
                <div className="uv2-record-stage-icon">{activeStage === "discover" ? <Lightbulb size={17} /> : activeStage === "plan" ? <FileText size={17} /> : activeStage === "execute" ? <FolderKanban size={17} /> : activeStage === "measure" ? <Target size={17} /> : <Sparkles size={17} />}</div>
                <div><span className="uv2-eyebrow">{stageLabel[activeStage]} · {stages.find((stage) => stage.id === activeStage)?.recordType}</span><h2>{currentTitle}</h2></div>
              </div>
              <div className="uv2-record-actions">
                {currentStatus && <span className={`uv2-status uv2-status--${statusTone(currentStatus)}`}>{currentStatus}</span>}
                {activeStage === "discover" && <button className="uv2-button uv2-button--primary" onClick={openOpportunityWorkflow} type="button"><Plus size={14} /> New opportunity</button>}
                {activeStage === "plan" && (selectedJourney.businessCase
                  ? <button className="uv2-button uv2-button--primary" onClick={() => setWorkTab("overview")} type="button"><FileText size={14} /> Open Business Case</button>
                  : <button className="uv2-button uv2-button--primary" disabled={!selectedJourney.opportunity || !selectedJourney.approvalTraceAvailable || !selectedJourney.opportunity.status.toLowerCase().includes("go")} onClick={createBusinessCaseFromOpportunity} type="button"><Plus size={14} /> Create Business Case</button>)}
                {activeStage === "execute" && (selectedJourney.project
                  ? <button className="uv2-button uv2-button--soft" onClick={() => setWorkTab("overview")} type="button"><FolderKanban size={14} /> Open project</button>
                  : <button className="uv2-button uv2-button--soft" disabled={!selectedJourney.businessCase || !selectedJourney.businessCase.status.toLowerCase().includes("approved")} onClick={() => {
                    if (selectedJourney.businessCase) setLocation(unifiedWorkbenchRecordPath("case", selectedJourney.businessCase.id));
                  }} type="button"><Plus size={14} /> Continue project conversion</button>)}
                <button className="uv2-icon-button" aria-label="More selected-record actions" onClick={() => setPaletteOpen(true)} type="button"><MoreHorizontal size={18} /></button>
              </div>
            </div>
            {renderRecordLineage()}
            <div className="uv2-work-tabs" role="tablist" aria-label="Record details">
              <button className={workTab === "overview" ? "is-selected" : ""} onClick={() => setWorkTab("overview")} type="button">Overview</button>
              <button className={workTab === "kpis" ? "is-selected" : ""} onClick={() => { setWorkTab("kpis"); setActiveStage("measure"); setActiveNav("kpis"); }} type="button">KPI mapping <span>{selectedJourney.measures?.length ?? 0}</span></button>
              <button className={workTab === "evidence" ? "is-selected" : ""} onClick={() => setWorkTab("evidence")} type="button">Evidence &amp; history</button>
              <div className="uv2-tab-spacer" />
              <button className="uv2-button uv2-button--small" onClick={openInbox} type="button"><Inbox size={14} /> Review in Action Inbox</button>
            </div>
            <div className="uv2-work-content">
              {renderStageContent()}
            </div>
            <div className="uv2-record-footer"><span><ShieldCheck size={14} /> Source data, forecasts and realized outcomes remain separate.</span><button onClick={() => setWorkTab("evidence")} type="button">View record history <ArrowRight size={13} /></button></div>
          </section>
          </>}
        </main>

        <aside className="uv2-agent-dock">
          <div className="uv2-agent-dock-head"><div><span className="uv2-agent-spark"><Sparkles size={16} /></span><div><strong>Value Agent</strong><small>Findings · not approvals</small></div></div><button aria-label="Agent options" onClick={() => { setActiveNav("skills"); setActiveStage("optimize"); }} type="button"><MoreHorizontal size={18} /></button></div>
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

      <nav className="uv2-bottom-menu" aria-label="Unified Workbench navigation">
        {menuGroup && <div className="uv2-bottom-panel">
          <div className="uv2-bottom-section">
            <button className="uv2-bottom-section-head" aria-expanded={menuGroup === "value"} onClick={() => setMenuGroup("value")} type="button"><span><Layers size={16} />Value Realization</span>{menuGroup === "value" ? <ChevronDown size={15} /> : <ChevronUp size={15} />}</button>
            {menuGroup === "value" && <div className="uv2-bottom-section-items">
              {([
              ["overview", "measure", "Value Realization Overview"],
              ["opportunities", "discover", "Opportunities"],
              ["cases", "plan", "Business / Investment Cases"],
              ["explore", "measure", "Explore Portfolio"],
            ] as const).map(([id, stage, label]) => <button key={label} className={activeNav === id ? "is-active" : ""} onClick={() => go(id, stage)} type="button">{label}</button>)}
            </div>}
          </div>
          <div className="uv2-bottom-section">
            <button className="uv2-bottom-section-head" aria-expanded={menuGroup === "connected"} onClick={() => setMenuGroup("connected")} type="button"><span><GitBranch size={16} />Connected work</span>{menuGroup === "connected" ? <ChevronDown size={15} /> : <ChevronUp size={15} />}</button>
            {menuGroup === "connected" && <div className="uv2-bottom-section-items">
              {([
              ["projects", "execute", "Projects", <FolderKanban size={16} />],
              ["kpis", "measure", "KPIs", <Target size={16} />],
              ["program", "execute", "Program Management", <BriefcaseBusiness size={16} />],
              ["skills", "optimize", "Skills Library", <Sparkles size={16} />],
            ] as const).map(([id, stage, label, icon]) => <button key={label} className={activeNav === id ? "is-active" : ""} onClick={() => go(id, stage)} type="button">{icon}{label}</button>)}
            </div>}
          </div>
        </div>}
        <div className="uv2-bottom-bar">
          <button className={`uv2-bottom-item ${activeNav === "overview" ? "is-active" : ""}`} onClick={() => go("overview", "measure")} type="button"><Gauge size={17} /><span>Overview</span></button>
          <button className={`uv2-bottom-item ${["opportunities", "cases", "explore"].includes(activeNav) ? "is-active" : ""}`} aria-expanded={menuGroup === "value"} onClick={() => setMenuGroup((g) => g === "value" ? null : "value")} type="button"><Layers size={17} /><span>Value Realization</span>{menuGroup === "value" ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</button>
          <button className={`uv2-bottom-item ${["projects", "kpis", "program", "skills"].includes(activeNav) ? "is-active" : ""}`} aria-expanded={menuGroup === "connected"} onClick={() => setMenuGroup((g) => g === "connected" ? null : "connected")} type="button"><GitBranch size={17} /><span>Connected work</span>{menuGroup === "connected" ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</button>
          <span className="uv2-bottom-spacer" />
          <button className={`uv2-bottom-item ${activeNav === "inbox" ? "is-active" : ""}`} onClick={() => { setMenuGroup(null); openInbox(); }} type="button"><Inbox size={17} /><span>Action Inbox</span><b>{data.reviewCount}</b></button>
          <button className="uv2-bottom-item" onClick={() => setLocation("/settings?from=value-office")} type="button"><Settings size={17} /><span>Settings</span></button>
        </div>
      </nav>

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
      {widgetDialogOpen && <div className="uv2-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setWidgetDialogOpen(false); }}>
        <section className="uv2-widget-dialog" role="dialog" aria-modal="true" aria-labelledby="uv2-widget-dialog-title">
          <div className="uv2-dialog-head"><div><span className="uv2-eyebrow">PORTFOLIO COCKPIT</span><h2 id="uv2-widget-dialog-title">Customize your widgets</h2><p>{isDesignSample
            ? "Choose the measures shown in the cockpit. This layout applies to this preview session."
            : widgetLayout.isAuthenticated
              ? "Choose the measures shown in the cockpit. Apply saves this layout to your account and company."
              : "Choose the measures shown in the cockpit. This layout applies to this session; sign in to save it."}</p></div><button aria-label="Close widget customization" onClick={() => setWidgetDialogOpen(false)} type="button"><X size={18} /></button></div>
          <div className="uv2-widget-options">{[
            ["stream-health", "Named value streams", "Source-linked streams and project counts"],
            ["financial-benefit", "Finance-validated actual", "Available stream-level realized value"],
            ["project-count", "Linked projects", "Projects assigned to named source streams"],
            ["projects-to-start", "Projects to start next", "Select up to three created Draft or Pending Approval projects"],
            ["selected-measures", "Selected measures", "Choose individual existing KPIs for the home"],
            ["operational-quality", "Stream benefit targets", "Targets present in source records"],
            ["ai-unit", "Objective allocation", isDesignSample ? "$39M portfolio cost-out allocation by stream" : "Portfolio objective allocation across value streams"],
          ].map(([id, label, detail]) => <label key={id}><input type="checkbox" checked={widgetDraft.includes(id)} onChange={(event) => setWidgetDraft((all) => event.target.checked ? [...all, id] : all.filter((item) => item !== id))} /><span><b>{label}</b><small>{detail}</small></span></label>)}</div>
          <div className="uv2-widget-options">
            <div className="uv2-section-heading"><div><span className="uv2-eyebrow">PROJECT SHORTLIST</span><h3>Projects to start next</h3><p>Choose up to three existing Draft or Pending Approval project records.</p></div><span>{featuredProjectDraft.length} / 3</span></div>
            {eligibleProjects.length === 0
              ? <p className="uv2-help-copy">No eligible created projects are available. Opportunities and Business Cases are not included.</p>
              : eligibleProjects.map((journey) => {
                const project = journey.project!;
                const checked = featuredProjectDraft.includes(project.id);
                return <label key={project.id}>
                  <input type="checkbox" checked={checked} disabled={!checked && featuredProjectDraft.length >= 3} onChange={(event) => setFeaturedProjectDraft((all) => event.target.checked ? [...all, project.id].slice(0, 3) : all.filter((id) => id !== project.id))} />
                  <span><b>{journey.title}</b><small>{project.status} · {journey.segment}{project.owner ? ` · ${project.owner}` : ""}</small></span>
                  {checked && <span className="uv2-project-order-controls">
                    <button aria-label={`Move ${journey.title} earlier`} disabled={featuredProjectDraft[0] === project.id} onClick={(event) => { event.preventDefault(); event.stopPropagation(); moveFeaturedProject(project.id, -1); }} type="button"><ChevronUp size={14} /></button>
                    <button aria-label={`Move ${journey.title} later`} disabled={featuredProjectDraft[featuredProjectDraft.length - 1] === project.id} onClick={(event) => { event.preventDefault(); event.stopPropagation(); moveFeaturedProject(project.id, 1); }} type="button"><ChevronDown size={14} /></button>
                  </span>}
                </label>;
              })}
          </div>
          <div className="uv2-widget-options">
            <div className="uv2-section-heading"><div><span className="uv2-eyebrow">MEASURE SELECTION</span><h3>Individual KPIs</h3><p>Selected current and target values keep their existing source and reporting period.</p></div><span>{selectedMeasureDraft.length} selected</span></div>
            {data.kpis.length === 0
              ? <p className="uv2-help-copy">No source-linked KPIs are available for this workbench.</p>
              : data.kpis.map((kpi) => {
                const checked = selectedMeasureDraft.includes(kpi.id);
                return <label key={kpi.id}>
                  <input type="checkbox" checked={checked} disabled={!checked && selectedMeasureDraft.length >= 100} onChange={(event) => setSelectedMeasureDraft((all) => event.target.checked ? [...all, kpi.id].slice(0, 100) : all.filter((id) => id !== kpi.id))} />
                  <span><b>{kpi.name}</b><small>{kpi.current} current · target {kpi.target} · {kpi.period} · {kpi.source}</small></span>
                </label>;
              })}
          </div>
          <div className="uv2-dialog-footer"><span>{widgetDraft.length} widgets selected</span><div><button className="uv2-button uv2-button--soft" onClick={() => setWidgetDialogOpen(false)} type="button">Cancel</button><button className="uv2-button uv2-button--primary" onClick={() => { void applyWidgetLayout(); }} disabled={widgetLayout.isAuthenticated && widgetLayout.isSaving} type="button"><Check size={14} /> Apply layout</button></div></div>
        </section>
      </div>}
      {skillEditor && <div className="uv2-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setSkillEditor(null); }}>
        <form className="uv2-widget-dialog" onSubmit={(event) => { event.preventDefault(); setSkillEdits((all) => ({ ...all, [skillEditor.name]: skillEditor.purpose })); notify(`${skillEditor.name} template updated locally.`); setSkillEditor(null); }}>
          <div className="uv2-dialog-head"><div><span className="uv2-eyebrow">SKILLS LIBRARY · LOCAL TEMPLATE</span><h2>Edit {skillEditor.name}</h2><p>Changes apply to this prototype session only.</p></div><button aria-label="Close skill editor" onClick={() => setSkillEditor(null)} type="button"><X size={18} /></button></div>
          <div className="uv2-skill-edit-form"><label>Skill purpose<textarea required value={skillEditor.purpose} onChange={(event) => setSkillEditor({ ...skillEditor, purpose: event.target.value })} rows={4} /></label><div className="uv2-skill-edit-note"><ShieldCheck size={14} /> Skill execution, approvals and runtime configuration are not changed here.</div></div>
          <div className="uv2-dialog-footer"><span>Template-based configuration</span><div><button className="uv2-button uv2-button--soft" onClick={() => setSkillEditor(null)} type="button">Cancel</button><button className="uv2-button uv2-button--primary" type="submit"><Check size={14} /> Save template</button></div></div>
        </form>
      </div>}
    </div>
  );
}
