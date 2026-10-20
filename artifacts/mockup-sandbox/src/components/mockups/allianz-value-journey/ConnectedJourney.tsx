import { type FormEvent, type ReactNode, useMemo, useState } from "react";
import {
  Activity, ArrowRight, ArrowUpRight, Bell, BookOpen, BriefcaseBusiness, Check,
  ChevronRight, FileQuestion, GitBranch, Layers3,
  ListChecks, Plus, RotateCcw, Scale, ShieldCheck, Sparkles, Target, X,
} from "lucide-react";
import "./_journey.css";

type View = "home" | "opportunities" | "business-cases" | "case" | "projects" | "project" | "stream" | "segment" | "skills" | "portfolio" | "ma" | "kpis" | "framework" | "inbox";
type Role = "Enterprise" | "Function / OE" | "Finance";
type Category = "Technology" | "Strategic growth" | "Segment operations" | "Capital improvement" | "Regulatory";
type Accounting = "CapEx" | "OpEx" | "Mixed";
type CaseStatus = "Draft" | "Investment review" | "Approved" | "Returned";
type Question = { id: string; text: string; control: string };
type SkillStage = "Opportunity assessment" | "Business Case review" | "Project delivery";
type Criterion = { label: string; score: number | null; evidence: string };
type Opportunity = {
  id: string; name: string; description: string; category: Category; segment: string; stream: string;
  technology: boolean; personalData: boolean; accounting: Accounting; risk: string; investment: number;
  sponsor: string; owner: string; strategicAlignment: string; governanceStage: string;
  benefitCategories: string[]; capex: number; opex: number; goNoGoCriteria: Criterion[];
  evidence: string; stakeholderFeedback: string; milestones: string[]; recommendations: string[];
  regulatoryImpact: string; dependencies: string; status: "Assessment" | "GO" | "NO-GO";
  note: string; answers: Record<string, string>; skillRunFingerprint: string; revision: number; businessCaseId?: string;
};
type BusinessCase = {
  id: string; opportunityId?: string; name: string; description: string; category: Category;
  segment: string; stream: string; technology: boolean; personalData: boolean; accounting: Accounting;
  status: CaseStatus; risk: string; investment: number; roi: number | null; npv: number | null;
  irr: number | null; payback: number | null; sponsor: string; owner: string; strategicAlignment: string;
  governanceStage: string; benefitCategories: string[]; capex: number; opex: number;
  goNoGoCriteria: Criterion[]; evidence: string; stakeholderFeedback: string; milestones: string[];
  recommendations: string[]; regulatoryImpact: string; dependencies: string; annualCash: number | null;
  benefitType: string; approvalNote: string; projectId?: string; version: number;
  skillAnswers?: Record<string, string>; skillRunFingerprint?: string;
};
type ProjectMeasure = { id: string; objective: string; keyResult: string; kpi: string; baseline: number; target: number; current: number; unit: string; owner: string };
type ProjectAction = { id: string; name: string; owner: string; due: string; state: string };
type Project = { id: string; caseId: string; name: string; segment: string; stream: string; owner: string; delivery: string; completion: string; measures: ProjectMeasure[]; actions: ProjectAction[] };
type Notice = { id: number; title: string; recordId: string; recordType: "Opportunity" | "Business case" | "Project"; status: "Sent" | "Waiting" | "Completed"; detail: string };
type Intake = Pick<Opportunity, "name" | "description" | "category" | "segment" | "stream" | "technology" | "personalData" | "accounting" | "risk" | "investment" | "sponsor" | "owner" | "strategicAlignment" | "capex" | "opex" | "regulatoryImpact" | "dependencies">;

const POLICY_ID = "bc-policy";
const POLICY_PROJECT = "pr-policy";
const initialCriteria = (): Criterion[] => [
  { label: "Strategic alignment", score: 82, evidence: "Supports the customer service simplification objective." },
  { label: "Value and affordability", score: 76, evidence: "Investment and capacity bridge reviewed against annual operating volume." },
  { label: "Delivery and control readiness", score: 71, evidence: "Underwriting escalation and human review remain in scope." },
];
const questionsFor = (record: Pick<Intake, "category" | "segment" | "technology" | "personalData" | "accounting">, stage: SkillStage = "Opportunity assessment"): Question[] => {
  const questions: Question[] = [
    { id: "baseline", text: stage === "Project delivery" ? "What are this project's measure baseline, target, current value, unit and owner?" : "What operating baseline, target and reporting period define success?", control: "Outcome measurement contract" },
    { id: "sponsor", text: "Who owns the outcome and can deliver the stated dependencies?", control: "Named accountable sponsor and owner" },
    { id: "economics", text: `What is included in the ${record.accounting} investment and what is the do-nothing alternative?`, control: "Total-cost and alternative assessment" },
  ];
  if (record.technology || record.category === "Technology") questions.push({ id: "architecture", text: "Which architecture, data flows and security boundaries are in scope?", control: "Technology architecture and security review" });
  if (record.personalData) questions.push({ id: "privacy", text: "Which personal-data categories are processed, and what privacy assessment is required?", control: "Personal data protection and retention assessment" });
  if (record.segment === "Commercial & Specialty" || record.segment === "Property & Casualty") questions.push({ id: "underwriting", text: "Which changes require underwriting review rather than straight-through servicing?", control: "Insurance coverage-change escalation rule" });
  if (record.category === "Strategic growth") questions.push({ id: "growth", text: "Which strategic growth outcome and leading indicator will be measured?", control: "Strategic outcome and market adoption review" });
  if (record.category === "Regulatory") questions.push({ id: "regulatory", text: "Which regulatory obligation or remediation deadline is the investment addressing?", control: "Regulatory obligation and evidence mapping" });
  if (stage === "Business Case review") questions.push({ id: "governance", text: "Which governance stage, approval route and decision evidence apply to this investment?", control: "Investment governance and delegated approval record" });
  if (stage === "Business Case review") questions.push({ id: "financial-review", text: "Which ROI, NPV, IRR or payback measures are supportable, and which outcomes remain non-cash?", control: "Finance review of stated measures and assumptions" });
  return questions;
};
const skillFingerprint = (r: { name: string; description: string; category: Category; segment: string; stream: string; technology: boolean; personalData: boolean; accounting: Accounting; risk?: string; investment?: number; strategicAlignment?: string; dependencies?: string; regulatoryImpact?: string; answers?: Record<string, string>; evidence?: string; stakeholderFeedback?: string; goNoGoCriteria?: Criterion[]; benefitCategories?: string[]; capex?: number; opex?: number; roi?: number | null; npv?: number | null; irr?: number | null; payback?: number | null; annualCash?: number | null; benefitType?: string; milestones?: string[]; recommendations?: string[] }, stage: SkillStage = "Opportunity assessment") => JSON.stringify([
  stage,
  r.name, r.description, r.category, r.segment, r.stream, r.technology, r.personalData, r.accounting,
  r.risk, r.investment, r.strategicAlignment, r.dependencies, r.regulatoryImpact, r.evidence,
  r.stakeholderFeedback, r.goNoGoCriteria, r.benefitCategories, r.capex, r.opex, r.roi, r.npv,
  r.irr, r.payback, r.annualCash, r.benefitType, r.milestones, r.recommendations, r.answers ?? {},
]);
const caseSkillFingerprint = (c: BusinessCase) => skillFingerprint({ ...c, answers: c.skillAnswers ?? {} }, "Business Case review");
const matchingSkills = (r: Pick<Intake, "category" | "segment" | "technology" | "personalData">, stage: SkillStage = "Opportunity assessment") => [
  { id: "value-discovery", name: "Value Case Discovery", version: "1.2", applies: true, reason: "Core opportunity facts, alternatives and outcomes" },
  { id: "technology-assurance", name: "Technology & Architecture Review", version: "1.1", applies: r.technology || r.category === "Technology", reason: "Technology classification or platform scope" },
  { id: "privacy-review", name: "Personal Data Review", version: "2.0", applies: r.personalData, reason: "Selected personal-data processing scope" },
  { id: "insurance-controls", name: "Insurance Operations Rules", version: "1.4", applies: r.segment === "Commercial & Specialty" || r.segment === "Property & Casualty", reason: "Insurance business segment" },
  { id: "strategic-outcomes", name: "Strategic Outcome Assessment", version: "1.0", applies: r.category === "Strategic growth", reason: "Strategic growth investment classification" },
  { id: "regulatory-evidence", name: "Regulatory Evidence Mapping", version: "1.3", applies: r.category === "Regulatory", reason: "Regulatory investment classification" },
  { id: "opportunity-gate", name: "Opportunity Go / No-Go", version: "1.0", applies: stage === "Opportunity assessment", reason: "Opportunity decision stage" },
  { id: "investment-governance", name: "Investment Governance Review", version: "1.1", applies: stage === "Business Case review", reason: "Business Case approval stage" },
  { id: "value-realization", name: "Value Realization Contract", version: "1.0", applies: stage === "Project delivery", reason: "Approved project delivery and benefit stage" },
].filter(skill => skill.applies);
const money = (value: number | null) => value === null ? "—" : value >= 1_000_000 ? `€${(value / 1_000_000).toFixed(2).replace(/0$/, "").replace(/\.$/, "")}M` : `€${Math.round(value / 1000)}K`;
const valueModel = (c: BusinessCase, adoption = 100, conversion = 60) => {
  if (c.id !== POLICY_ID) return null;
  const self = 1_800_000 * adoption / 100, assist = 1_530_000 * adoption / 100, run = 360_000 * adoption / 100;
  const capacity = self + assist - run;
  return { self, assist, run, capacity, cash: capacity * conversion / 100, payback: capacity * conversion > 0 ? c.investment / (capacity * conversion / 100) * 12 : 0 };
};
const blankIntake = (): Intake => ({
  name: "", description: "", category: "Segment operations", segment: "Commercial & Specialty", stream: "Policy servicing",
  technology: false, personalData: false, accounting: "OpEx", risk: "Medium", investment: 300000, sponsor: "", owner: "",
  strategicAlignment: "", capex: 0, opex: 300000, regulatoryImpact: "", dependencies: "",
});
const policyCase: BusinessCase = {
  id: POLICY_ID, name: "Policy Amendment Automation", description: "Streamline selected policy servicing journeys while retaining underwriting review for material coverage changes.",
  category: "Segment operations", segment: "Commercial & Specialty", stream: "Policy servicing", technology: true, personalData: true,
  accounting: "Mixed", status: "Approved", risk: "Medium", investment: 640000, roi: 178, npv: 4_260_000, irr: 38, payback: 4.3,
  sponsor: "Elena Fischer", owner: "Marcus Weber", strategicAlignment: "Simplify customer servicing with controlled human review.",
  governanceStage: "Approved baseline · v3", benefitCategories: ["Capacity released", "Customer turnaround"], capex: 420000, opex: 220000,
  goNoGoCriteria: initialCriteria(), evidence: "Annual contact and handling assumptions · operating model review", stakeholderFeedback: "Underwriting retains escalation authority for material changes.",
  milestones: ["Define scope", "Baseline operating measures", "Plan conversion actions", "Track capacity", "Realize and validate"],
  recommendations: ["Keep workforce roster reset linked to the capacity plan.", "Review privacy controls for personal-data processing."],
  regulatoryImpact: "Personal-data assessment applies to in-scope policy records.", dependencies: "Works-council consultation; workforce and vendor capacity actions.",
  annualCash: 1_782_000, benefitType: "Capacity converted to cash", approvalNote: "Existing linked case snapshot · review packet retained in the prototype.", projectId: POLICY_PROJECT, version: 3,
};
const initialCases: BusinessCase[] = [
  policyCase,
  { id: "bc-claims", name: "Claims intake triage", description: "Route property claims to the right adjuster sooner without changing settlement authority.", category: "Technology", segment: "Property & Casualty", stream: "Claims cycle", technology: true, personalData: true, accounting: "OpEx", status: "Investment review", risk: "Medium", investment: 420000, roi: 64, npv: 860000, irr: 19, payback: 13.2, sponsor: "Nora Klein", owner: "Claims Operations", strategicAlignment: "Improve first-touch service and adjuster utilization.", governanceStage: "Investment review", benefitCategories: ["Cycle time", "Service quality"], capex: 80000, opex: 340000, goNoGoCriteria: initialCriteria(), evidence: "Claims queue baseline and adjuster feedback", stakeholderFeedback: "Liability claims excluded from the first release.", milestones: ["Baseline", "Pilot", "Review"], recommendations: ["Complete severity-routing test set."], regulatoryImpact: "Claims personal data; privacy review required.", dependencies: "Claims taxonomy alignment.", annualCash: null, benefitType: "Service quality and capacity", approvalNote: "", version: 2 },
  { id: "bc-broker", name: "Broker onboarding platform", description: "Improve broker onboarding completion and reduce avoidable handoffs.", category: "Technology", segment: "Commercial & Specialty", stream: "Digital distribution", technology: true, personalData: true, accounting: "CapEx", status: "Approved", risk: "Low", investment: 1_250_000, roi: 91, npv: 2_100_000, irr: 24, payback: 20, sponsor: "Jonas Richter", owner: "Distribution Platforms", strategicAlignment: "Grow digital partner distribution with a simpler onboarding path.", governanceStage: "Approved baseline · v2", benefitCategories: ["Digital adoption", "Operating efficiency"], capex: 1_100_000, opex: 150000, goNoGoCriteria: initialCriteria(), evidence: "Broker journey research and channel forecast", stakeholderFeedback: "Regional onboarding teams requested phased migration.", milestones: ["Design", "Build", "Regional launch"], recommendations: ["Sequence rollout by broker cohort."], regulatoryImpact: "Personal-data assessment for broker and contact records.", dependencies: "Identity service and broker master data.", annualCash: 620000, benefitType: "Operating efficiency estimate", approvalNote: "Approved in this local preview record.", projectId: "pr-broker", version: 2 },
  { id: "bc-resilience", name: "Commercial property resilience", description: "Strengthen property risk engineering and resilience outcomes in exposed commercial portfolios.", category: "Strategic growth", segment: "Commercial & Specialty", stream: "Resilient underwriting", technology: false, personalData: false, accounting: "CapEx", status: "Draft", risk: "High", investment: 2_400_000, roi: null, npv: null, irr: null, payback: null, sponsor: "Marta Vogel", owner: "Property Risk Engineering", strategicAlignment: "Improve resilience and customer risk quality in priority markets.", governanceStage: "Define outcomes", benefitCategories: ["Risk resilience", "Customer protection"], capex: 2_400_000, opex: 0, goNoGoCriteria: [{ label: "Strategic alignment", score: 88, evidence: "Priority market risk strategy." }, { label: "Resilience outcome", score: 75, evidence: "Target measures in definition." }, { label: "Delivery readiness", score: null, evidence: "" }], evidence: "Exposure segmentation and engineering standards", stakeholderFeedback: "Regional teams requested outcome measures by market.", milestones: ["Define resilience outcome", "Baseline exposure", "Plan deployment"], recommendations: ["Set nonfinancial outcome measures before review."], regulatoryImpact: "No personal-data processing selected.", dependencies: "Regional underwriting participation.", annualCash: null, benefitType: "Nonfinancial resilience outcome", approvalNote: "", version: 1 },
];
const initialProjects: Project[] = [
  { id: POLICY_PROJECT, caseId: POLICY_ID, name: policyCase.name, segment: policyCase.segment, stream: policyCase.stream, owner: policyCase.owner, delivery: "Measure & extend", completion: "30 Nov 2026",
    measures: [{ id: "pm-policy-1", objective: "Improve policy service capacity", keyResult: "Raise digital self-service share", kpi: "Digital self-service share", baseline: 41, target: 55, current: 46, unit: "%", owner: "Marcus Weber" }, { id: "pm-policy-2", objective: "Shorten endorsement service cycle", keyResult: "Reduce elapsed time", kpi: "Endorsement turnaround", baseline: 2.8, target: 2.0, current: 2.5, unit: "days", owner: "Elena Fischer" }],
    actions: [{ id: "act-roster", name: "Workforce roster reset", owner: "R. Meier", due: "2026-09-30", state: "Open" }, { id: "act-vendor", name: "Vendor seat-band renegotiation", owner: "L. Novak", due: "2026-10-15", state: "Open" }, { id: "act-council", name: "Works-council consultation", owner: "A. Bauer", due: "2026-09-12", state: "Waiting" }] },
  { id: "pr-broker", caseId: "bc-broker", name: "Broker onboarding platform", segment: "Commercial & Specialty", stream: "Digital distribution", owner: "Distribution Platforms", delivery: "Regional rollout", completion: "31 Mar 2027",
    measures: [{ id: "pm-broker-1", objective: "Improve broker activation", keyResult: "Increase completed digital onboarding", kpi: "Onboarding completion", baseline: 62, target: 78, current: 69, unit: "%", owner: "Distribution Platforms" }],
    actions: [{ id: "act-broker", name: "Regional cohort readiness", owner: "J. Richter", due: "2026-10-28", state: "In progress" }] },
];
const seedOpportunities: Opportunity[] = [
  { id: "opp-claims", name: "Claims intake triage", description: "Improve first-touch routing for property claims with adjuster oversight.", category: "Technology", segment: "Property & Casualty", stream: "Claims cycle", technology: true, personalData: true, accounting: "OpEx", risk: "Medium", investment: 420000, sponsor: "Nora Klein", owner: "Claims Operations", strategicAlignment: "Improve first-touch service and adjuster utilization.", governanceStage: "Discovery", benefitCategories: ["Cycle time", "Service quality"], capex: 80000, opex: 340000, goNoGoCriteria: initialCriteria(), evidence: "Claims queue baseline and adjuster feedback", stakeholderFeedback: "Liability claims excluded from the first release.", milestones: ["Baseline", "Pilot", "Review"], recommendations: ["Complete severity-routing test set."], regulatoryImpact: "Claims personal data; privacy review required.", dependencies: "Claims taxonomy alignment.", status: "Assessment", note: "", answers: { baseline: "Median assignment time by severity and channel.", sponsor: "Claims service design lead owns queue policy.", economics: "OpEx estimate includes classification and routing support.", architecture: "Integrate with current claims queue and identity controls.", privacy: "Claimant contact and incident details require privacy review." }, skillRunFingerprint: "", revision: 2 },
  { id: "opp-no-go", name: "Automated property coverage approval", description: "Explore automated approval of high-impact coverage increases.", category: "Technology", segment: "Property & Casualty", stream: "Policy servicing", technology: true, personalData: true, accounting: "Mixed", risk: "High", investment: 780000, sponsor: "Elena Fischer", owner: "Underwriting Operations", strategicAlignment: "Reduce service time while protecting underwriting authority.", governanceStage: "NO-GO retained", benefitCategories: ["Cycle time"], capex: 500000, opex: 280000, goNoGoCriteria: initialCriteria(), evidence: "Scope review", stakeholderFeedback: "Human underwriting authority must remain explicit.", milestones: ["Scope", "Review"], recommendations: ["Retain manual underwriting gate."], regulatoryImpact: "Personal-data review applies.", dependencies: "Underwriting controls.", status: "NO-GO", note: "Automated approval scope exceeds delegated authority.", answers: {}, skillRunFingerprint: "", revision: 1 },
];
const streamSeeds = ["Policy servicing", "Claims cycle", "Digital distribution", "Resilient underwriting", "Technology foundations"];

export function ConnectedJourney() {
  const [opportunities, setOpportunities] = useState(seedOpportunities);
  const [businessCases, setBusinessCases] = useState(initialCases);
  const [projects, setProjects] = useState(initialProjects);
  const [view, setView] = useState<View>("home");
  const [role, setRole] = useState<Role>("Enterprise");
  const [selectedOpportunityId, setSelectedOpportunityId] = useState("opp-claims");
  const [selectedCaseId, setSelectedCaseId] = useState(POLICY_ID);
  const [selectedProjectId, setSelectedProjectId] = useState(POLICY_PROJECT);
  const [streamFilter, setStreamFilter] = useState("Policy servicing");
  const [intakeMode, setIntakeMode] = useState<"opportunity" | "business-case" | null>(null);
  const [intake, setIntake] = useState<Intake>(blankIntake());
  const [decisionNote, setDecisionNote] = useState("");
  const [notices, setNotices] = useState<Notice[]>([]);
  const [toast, setToast] = useState("");
  const [scenario, setScenario] = useState<{ adoption: number; conversion: number } | null>(null);
  const [ask, setAsk] = useState("");
  const [askAnswer, setAskAnswer] = useState("");
  const [lens, setLens] = useState<"Value" | "Delivery">("Value");
  const [caseTab, setCaseTab] = useState<"Overview" | "Criteria & evidence" | "Skills & controls" | "Review">("Overview");
  const [skillDraft, setSkillDraft] = useState("Ask for operating facts, alternatives, expected outcomes and accountable owners. Keep proposed assumptions editable.");
  const [skillRevision, setSkillRevision] = useState(false);
  const [skillAdoptedCase, setSkillAdoptedCase] = useState<string | null>(null);
  const [routineRecord, setRoutineRecord] = useState<string | null>(null);

  const opportunity = opportunities.find(o => o.id === selectedOpportunityId) ?? opportunities[0]!;
  const businessCase = businessCases.find(c => c.id === selectedCaseId) ?? businessCases[0]!;
  const project = projects.find(p => p.id === selectedProjectId) ?? projects[0]!;
  const streams = useMemo(() => [...new Set([...streamSeeds, ...businessCases.map(c => c.stream), ...opportunities.map(o => o.stream)])], [businessCases, opportunities]);
  const filteredCases = businessCases.filter(c => c.stream === streamFilter);
  const filteredProjects = projects.filter(p => p.stream === streamFilter);
  const filteredOpportunities = opportunities.filter(o => o.stream === streamFilter);
  const totals = {
    forecast: businessCases.filter(c => c.status === "Approved" && c.projectId).reduce((sum, c) => sum + (c.annualCash ?? 0), 0),
    investment: businessCases.filter(c => c.status !== "Approved").reduce((sum, c) => sum + c.investment, 0),
    projectCount: projects.length,
    caseCount: businessCases.length,
    opportunityCount: opportunities.length,
  };
  const selectedOpportunityQuestions = questionsFor(opportunity, "Opportunity assessment");
  const currentSkillFingerprint = skillFingerprint(opportunity);
  const selectedSkills = matchingSkills(opportunity);
  const skillRunFresh = opportunity.skillRunFingerprint === currentSkillFingerprint;
  const selectedProjectCase = businessCases.find(c => c.id === project.caseId);
  const selectedProjectValue = selectedProjectCase ? valueModel(selectedProjectCase, scenario?.adoption ?? 100, scenario?.conversion ?? 60) : null;
  const showToast = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2800); };
  const notify = (title: string, recordId: string, recordType: Notice["recordType"], status: Notice["status"], detail: string) =>
    setNotices(prev => [{ id: prev.length ? prev[0].id + 1 : Date.now(), title, recordId, recordType, status, detail }, ...prev]);
  const patchOpportunity = (id: string, change: Partial<Opportunity>) =>
    setOpportunities(prev => prev.map(o => o.id === id ? { ...o, ...change, revision: o.revision + 1 } : o));
  const patchCase = (id: string, change: Partial<BusinessCase>) => {
    const current = businessCases.find(c => c.id === id);
    setBusinessCases(prev => prev.map(c => c.id === id ? { ...c, ...change, version: c.version + 1 } : c));
    if (current?.projectId) setProjects(prev => prev.map(p => p.caseId === id ? {
      ...p,
      name: change.name ?? p.name,
      segment: change.segment ?? p.segment,
      stream: change.stream ?? p.stream,
      owner: change.owner ?? p.owner,
    } : p));
  };
  const patchProject = (id: string, change: Partial<Project>) => setProjects(prev => prev.map(p => p.id === id ? { ...p, ...change } : p));
  const openOpportunity = (id: string) => { setSelectedOpportunityId(id); setView("opportunities"); setDecisionNote(""); };
  const openBusinessCase = (id: string, tab: "Overview" | "Criteria & evidence" | "Review" = "Overview") => { setSelectedCaseId(id); setCaseTab(tab); setDecisionNote(""); setView("case"); };
  const openProject = (id: string) => { setSelectedProjectId(id); setScenario(null); setAsk(""); setAskAnswer(""); setView("project"); };
  const makeQuestions = (r: Opportunity) => questionsFor(r);
  const refreshSkillRun = () => {
    const r = opportunities.find(o => o.id === selectedOpportunityId);
    if (!r) return;
    const fp = skillFingerprint(r);
    patchOpportunity(r.id, { skillRunFingerprint: fp });
    showToast(`Applicable Skills reassessed for ${r.segment} · ${matchingSkills(r).length} packages · local controls only.`);
  };
  const convertOpportunity = (decision: "GO" | "NO-GO") => {
    const current = opportunities.find(o => o.id === selectedOpportunityId);
    if (!current) return;
    if (decisionNote.trim().length < 8) { showToast("Add a decision note (at least 8 characters) before recording GO / NO-GO."); return; }
    if (decision === "GO" && (!skillRunFresh || !makeQuestions(current).every(q => current.answers[q.id]?.trim()))) {
      showToast("Refresh Skills and complete every applicable question before GO.");
      return;
    }
    if (decision === "NO-GO") {
      patchOpportunity(current.id, { status: "NO-GO", note: decisionNote.trim(), governanceStage: "NO-GO retained" });
      notify("Opportunity marked NO-GO", current.id, "Opportunity", "Completed", decisionNote.trim());
      setDecisionNote("");
      showToast("NO-GO recorded. Opportunity and rationale remain available.");
      return;
    }
    const alreadyLinkedCase = businessCases.find(c => c.id === current.businessCaseId || c.opportunityId === current.id);
    if (alreadyLinkedCase) {
      patchOpportunity(current.id, { status: "GO", note: decisionNote.trim(), governanceStage: "GO · Business Case linked", businessCaseId: alreadyLinkedCase.id });
      notify("Opportunity GO · existing Business Case linked", current.id, "Opportunity", "Completed", decisionNote.trim());
      setDecisionNote("");
      setSelectedCaseId(alreadyLinkedCase.id); setView("case");
      showToast("This opportunity already links to one Business Case; no duplicate was created.");
      return;
    }
    const id = `bc-${current.id}`;
    const nextCase: BusinessCase = {
      id, opportunityId: current.id, name: current.name, description: current.description, category: current.category,
      segment: current.segment, stream: current.stream, technology: current.technology, personalData: current.personalData,
      accounting: current.accounting, status: "Draft", risk: current.risk, investment: current.investment,
      roi: null, npv: null, irr: null, payback: null, sponsor: current.sponsor, owner: current.owner,
      strategicAlignment: current.strategicAlignment, governanceStage: "Draft business case", benefitCategories: current.benefitCategories,
      capex: current.capex, opex: current.opex, goNoGoCriteria: current.goNoGoCriteria, evidence: current.evidence,
      stakeholderFeedback: current.stakeholderFeedback, milestones: current.milestones, recommendations: current.recommendations,
      regulatoryImpact: current.regulatoryImpact, dependencies: current.dependencies, annualCash: null,
      benefitType: current.benefitCategories.join(", ") || "Outcome to be defined", approvalNote: "", version: 1,
      skillAnswers: current.answers, skillRunFingerprint: "",
    };
    setBusinessCases(prev => prev.some(c => c.opportunityId === current.id) ? prev : [nextCase, ...prev]);
    patchOpportunity(current.id, { status: "GO", note: decisionNote.trim(), governanceStage: "GO · Business Case created", businessCaseId: id });
    notify("Opportunity GO · Business Case created", current.id, "Opportunity", "Completed", `Decision note recorded · ${nextCase.name}`);
    notify("Business Case drafted", id, "Business case", "Waiting", "Opportunity decision preserved · case assessment continues.");
    setSelectedCaseId(id); setCaseTab("Overview"); setDecisionNote(""); setView("case");
    showToast("GO recorded. A separate Business Case is ready for assessment; no project was created.");
  };
  const saveIntake = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!intake.name.trim() || !intake.description.trim() || !intake.sponsor.trim() || !intake.owner.trim()) return;
    if (intakeMode === "opportunity") {
      const id = `opp-${Date.now()}`;
      const record: Opportunity = { ...intake, id, governanceStage: "Intake", benefitCategories: [], goNoGoCriteria: [
        { label: "Strategic alignment", score: null, evidence: "" }, { label: "Value and affordability", score: null, evidence: "" }, { label: "Delivery and control readiness", score: null, evidence: "" },
      ], evidence: "", stakeholderFeedback: "", milestones: ["Define", "Baseline", "Plan", "Track", "Realize and validate"], recommendations: [], status: "Assessment", note: "", answers: {}, skillRunFingerprint: "", revision: 1 };
      setOpportunities(prev => [record, ...prev]); setSelectedOpportunityId(id); setView("opportunities");
      notify("Opportunity intake saved", id, "Opportunity", "Sent", `Sponsor ${record.sponsor} · local inbox only.`);
    } else {
      const id = `bc-direct-${Date.now()}`;
      const record: BusinessCase = { ...intake, id, description: intake.description, status: "Draft", governanceStage: "Draft business case", roi: null, npv: null, irr: null, payback: null, benefitCategories: [], goNoGoCriteria: [
        { label: "Strategic alignment", score: null, evidence: "" }, { label: "Value and affordability", score: null, evidence: "" }, { label: "Delivery and control readiness", score: null, evidence: "" },
      ], evidence: "", stakeholderFeedback: "", milestones: ["Define", "Baseline", "Plan", "Track", "Realize and validate"], recommendations: [], annualCash: null, benefitType: "To be defined", approvalNote: "", version: 1 };
      setBusinessCases(prev => [record, ...prev]); setSelectedCaseId(id); setCaseTab("Overview"); setView("case");
      notify("Direct Business Case created", id, "Business case", "Waiting", "Created without an originating opportunity.");
    }
    setIntakeMode(null); setIntake(blankIntake());
  };
  const approveBusinessCase = () => {
    if (decisionNote.trim().length < 8) { showToast("Add a decision note before approving this Business Case."); return; }
    if (businessCase.goNoGoCriteria.some(c => c.score === null || !c.evidence.trim())) {
      showToast("Score every go/no-go criterion and attach its evidence before investment approval.");
      setCaseTab("Criteria & evidence");
      return;
    }
    const questions = questionsFor(businessCase, "Business Case review");
    if (businessCase.skillRunFingerprint !== caseSkillFingerprint(businessCase) || !questions.every(q => businessCase.skillAnswers?.[q.id]?.trim())) {
      showToast("Complete this case’s applicable Skill questions and reassess after the latest edits before approval.");
      setCaseTab("Skills & controls");
      return;
    }
    if (businessCase.projectId) { openProject(businessCase.projectId); showToast("This Business Case already links to one project."); return; }
    const projectId = `pr-${businessCase.id}`;
    const projectRecord: Project = {
      id: projectId, caseId: businessCase.id, name: businessCase.name, segment: businessCase.segment, stream: businessCase.stream,
      owner: businessCase.owner, delivery: "Plan delivery baseline", completion: "Set by project owner",
      measures: [], actions: [],
    };
    setProjects(prev => prev.some(p => p.caseId === businessCase.id) ? prev : [projectRecord, ...prev]);
    patchCase(businessCase.id, { status: "Approved", governanceStage: "Approved · project linked", approvalNote: decisionNote.trim(), projectId });
    notify("Business Case approved · project created", businessCase.id, "Business case", "Completed", `Packet v${businessCase.version} · ${decisionNote.trim()}`);
    notify("Project linked", projectId, "Project", "Completed", `Linked to ${businessCase.name} · ${businessCase.segment} · ${businessCase.stream}`);
    setDecisionNote(""); setSelectedProjectId(projectId); setView("project");
    showToast("Business Case approved. Exactly one project was linked under its selected segment and stream.");
  };
  const reassessBusinessCaseSkills = () => {
    const current = businessCases.find(c => c.id === selectedCaseId);
    if (!current) return;
    patchCase(current.id, { skillRunFingerprint: caseSkillFingerprint(current) });
    notify("Business Case Skills reassessed", current.id, "Business case", "Completed", `${matchingSkills(current, "Business Case review").length} applicable packages · local assessment.`);
    showToast("Applicable case Skills reassessed against current fields and answers.");
  };
  const askVro = () => {
    if (!ask.trim()) return;
    const linkedCase = selectedProjectCase;
    if (!linkedCase) return;
    if (linkedCase.id === POLICY_ID) {
      setAskAnswer(`For ${project.name}, €1.80M self-service capacity + €1.53M assisted capacity − €0.36M AI run cost = €2.97M net annual capacity. At ${scenario?.conversion ?? 60}% conversion the scenario cash is ${money(selectedProjectValue?.cash ?? 1_782_000)}; the €${Math.round(linkedCase.investment / 1000)}K implementation investment implies ${selectedProjectValue?.payback.toFixed(1)} months on modeled annual cash. Finance validation remains a separate human review. Local deterministic response; no provider was called.`);
    } else {
      const measure = project.measures[0];
      setAskAnswer(measure ? `${project.name}: ${measure.kpi} is ${measure.current}${measure.unit} against a baseline of ${measure.baseline}${measure.unit} and target ${measure.target}${measure.unit}. Accountable owner: ${measure.owner}. This answer uses the selected project's measure only; no provider was called.` : `${project.name} has no project measures attached yet. Add an outcome measure with an owner, baseline, target and unit before requesting a value assessment. This deterministic local response uses the selected project; no provider was called.`);
    }
  };
  const nav = (next: View) => { setView(next); setAskAnswer(""); };
  const navItems = [
    { id: "home" as View, label: "Value overview", icon: Activity },
    { id: "opportunities" as View, label: "Opportunities", icon: GitBranch },
    { id: "business-cases" as View, label: "Business cases", icon: FileQuestion },
    { id: "projects" as View, label: "Projects", icon: BriefcaseBusiness },
    { id: "segment" as View, label: "Segments", icon: Target },
    { id: "skills" as View, label: "Skills library", icon: Layers3 },
  ];
  const pageNames: Record<View, string> = { home: "Value overview", opportunities: "Opportunities", "business-cases": "Business cases", case: businessCase?.name ?? "Business case", projects: "Projects", project: project?.name ?? "Project", stream: streamFilter, segment: "Segments", skills: "Skills library", portfolio: "Portfolio", ma: "M&A", kpis: "KPIs", framework: "VRO Framework", inbox: "Review inbox" };

  return <div className="allianz-journey">
    <div className="aj-shell">
      <aside className="aj-side" aria-label="Allianz workspace navigation">
        <div className="aj-brand"><img className="aj-brand-logo" src="/__mockup/images/allianz-logo.svg" alt="Allianz" /><div className="aj-brandname">Value office<span>Opportunity to value</span></div></div>
        <div className="aj-nav-label">Investment lifecycle</div>
        <nav className="aj-nav">{navItems.map(item => { const Icon = item.icon; return <button key={item.id} type="button" aria-label={item.label} aria-current={view === item.id ? "page" : undefined} onClick={() => nav(item.id)}><Icon aria-hidden="true" /><span>{item.label}</span></button>; })}
          <div className="aj-nav-label">Context</div>
          <button type="button" aria-label="Portfolio" onClick={() => nav("portfolio")}><BriefcaseBusiness /><span>Portfolio</span></button>
          <button type="button" aria-label="M&A" onClick={() => nav("ma")}><Scale /><span>M&A</span></button>
          <button type="button" aria-label="KPIs" onClick={() => nav("kpis")}><ListChecks /><span>KPIs</span></button>
          <button type="button" aria-label="VRO Framework" onClick={() => nav("framework")}><BookOpen /><span>VRO Framework</span></button>
          <div className="aj-nav-label">Activity</div><button type="button" aria-label="Review inbox" aria-current={view === "inbox" ? "page" : undefined} onClick={() => nav("inbox")}><Bell /><span>Review inbox</span><span className="aj-nav-count">{notices.filter(n => n.status === "Waiting").length}</span></button>
        </nav>
        <div className="aj-side-foot">Connected record chain · Opportunity → Business Case → Project → Value</div>
      </aside>
      <div className="aj-main">
        <header className="aj-topbar"><div className="aj-crumb">Allianz Group <span>/</span> <strong>{pageNames[view]}</strong></div><div className="aj-top-actions"><span className="aj-proto"><i /> Prototype · device-local</span><label className="sr-only" htmlFor="aj-role">Preview perspective</label><select id="aj-role" className="aj-select" value={role} onChange={e => setRole(e.target.value as Role)} aria-label="Preview perspective"><option>Enterprise</option><option>Function / OE</option><option>Finance</option></select><button className="aj-btn aj-btn-quiet" aria-label="Open review inbox" onClick={() => nav("inbox")}><Bell /><span>{notices.filter(n => n.status === "Waiting").length}</span></button></div></header>
        <main className="aj-page" key={view}>
          {view === "home" && <HomeDashboard role={role} streams={streams} cases={businessCases} projects={projects} opportunities={opportunities} totals={totals} openStream={s => { setStreamFilter(s); setView("stream"); }} openCase={openBusinessCase} openProject={openProject} openOpportunities={() => nav("opportunities")} openBusinessCases={() => nav("business-cases")} createOpportunity={() => setIntakeMode("opportunity")} createBusinessCase={() => setIntakeMode("business-case")} notices={notices} />}
          {view === "opportunities" && <OpportunityWorkspace records={opportunities} selected={opportunity} setSelected={id => { setSelectedOpportunityId(id); setDecisionNote(""); }} onCreate={() => { setIntake(blankIntake()); setIntakeMode("opportunity"); }} onChange={patch => patchOpportunity(opportunity.id, patch)} questions={selectedOpportunityQuestions} skills={selectedSkills} fresh={skillRunFresh} note={decisionNote} setNote={setDecisionNote} onRefreshSkills={refreshSkillRun} onDecision={convertOpportunity} openBusinessCase={id => openBusinessCase(id)} />}
          {view === "business-cases" && <BusinessCaseWorkspace records={businessCases} projects={projects} onCreate={() => { setIntake(blankIntake()); setIntakeMode("business-case"); }} openCase={openBusinessCase} openProject={openProject} />}
          {view === "case" && <BusinessCaseDetail item={businessCase} setItem={patch => patchCase(businessCase.id, patch)} tab={caseTab} setTab={setCaseTab} note={decisionNote} setNote={setDecisionNote} approve={approveBusinessCase} openProject={openProject} origin={opportunities.find(o => o.id === businessCase.opportunityId)} skills={matchingSkills(businessCase, "Business Case review")} reassessSkills={reassessBusinessCaseSkills} notify={notify} />}
          {view === "projects" && <ProjectsWorkspace projects={projects} cases={businessCases} openProject={openProject} />}
          {view === "project" && <ProjectDetail item={project} businessCase={selectedProjectCase} lens={lens} setLens={setLens} ask={ask} setAsk={setAsk} answer={askAnswer} askVro={askVro} scenario={scenario} setScenario={setScenario} openCase={openBusinessCase} openSegment={() => nav("segment")} setProject={patch => patchProject(project.id, patch)} notify={notify} />}
          {view === "stream" && <StreamDetail name={streamFilter} cases={filteredCases} projects={filteredProjects} opportunities={filteredOpportunities} openCase={openBusinessCase} openProject={openProject} openOpportunity={openOpportunity} />}
          {view === "segment" && <SegmentWorkspace cases={businessCases} projects={projects} openProject={openProject} />}
          {view === "skills" && <SkillsLibrary item={opportunity} revision={skillRevision} setRevision={setSkillRevision} draft={skillDraft} setDraft={setSkillDraft} adopted={skillAdoptedCase === selectedCaseId} setAdopted={v => setSkillAdoptedCase(v ? selectedCaseId : null)} />}
          {view === "portfolio" && <PortfolioWorkspace projects={projects} openProject={openProject} routineRecord={routineRecord} setRoutineRecord={setRoutineRecord} />}
          {view === "ma" && <ContextView kind="M&A" goBack={() => nav("home")} />}
          {view === "kpis" && <ContextView kind="KPIs" goBack={() => nav("segment")} />}
          {view === "framework" && <ContextView kind="VRO Framework" goBack={() => nav("home")} />}
          {view === "inbox" && <InboxWorkspace items={notices} openRecord={n => n.recordType === "Opportunity" ? openOpportunity(n.recordId) : n.recordType === "Business case" ? openBusinessCase(n.recordId, "Review") : openProject(n.recordId)} />}
          <div className="aj-footer">Preview perspectives are not authorization. Local decisions stay on this device; no provider execution or external notification is represented.</div>
        </main>
      </div>
    </div>
    {intakeMode && <IntakeDialog mode={intakeMode} value={intake} setValue={setIntake} close={() => setIntakeMode(null)} submit={saveIntake} />}
    {toast && <div className="aj-toast" role="status">{toast}</div>}
  </div>;
}

function PageHeader({ kicker, title, description, action }: { kicker: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="aj-headrow"><div><div className="aj-kicker">{kicker}</div><h1 className="aj-title">{title}</h1>{description && <p className="aj-subtitle">{description}</p>}</div>{action}</div>;
}
function SectionHeading({ title, action }: { title: string; action?: ReactNode }) { return <div className="aj-section-top"><h2 className="aj-section-title">{title}</h2>{action}</div>; }
function Field({ label, value, onChange, area = false, type = "text", required = false }: { label: string; value: string | number; onChange: (v: string) => void; area?: boolean; type?: string; required?: boolean }) {
  return <label className="aj-field"><span>{label}</span>{area ? <textarea value={value} onChange={e => onChange(e.target.value)} required={required} /> : <input type={type} value={value} onChange={e => onChange(e.target.value)} required={required} />}</label>;
}
function SelectField({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return <label className="aj-field"><span>{label}</span><select value={value} onChange={e => onChange(e.target.value)}>{options.map(o => <option key={o}>{o}</option>)}</select></label>;
}
function CasePill({ children, gold = false }: { children: ReactNode; gold?: boolean }) { return <span className={`aj-pill ${gold ? "aj-pill-gold" : ""}`}>{children}</span>; }
function HomeDashboard({ role, streams, cases, projects, opportunities, totals, openStream, openCase, openProject, openOpportunities, openBusinessCases, createOpportunity, createBusinessCase, notices }: {
  role: Role; streams: string[]; cases: BusinessCase[]; projects: Project[]; opportunities: Opportunity[]; totals: { forecast: number; investment: number; projectCount: number; caseCount: number; opportunityCount: number };
  openStream: (s: string) => void; openCase: (id: string) => void; openProject: (id: string) => void; openOpportunities: () => void; openBusinessCases: () => void; createOpportunity: () => void; createBusinessCase: () => void; notices: Notice[];
}) {
  const perspective = role === "Enterprise" ? "Portfolio exposure, investment gates and cross-stream value" : role === "Function / OE" ? "Segment measures, accountable owners and delivery actions" : "Approved investment, benefit basis and review state";
  return <>
    <PageHeader kicker="Allianz Group · Value office" title="Value, connected to the work" description="See how opportunities become investment cases, projects and outcomes across the business—not only one capability." action={<div className="aj-header-actions"><button className="aj-btn" onClick={createBusinessCase}><Plus /> Create Business Case</button><button className="aj-btn aj-btn-primary" onClick={createOpportunity}><Plus /> Create opportunity</button></div>} />
    <div className="aj-context-bar"><span className="aj-label">{role} perspective</span><span className="aj-muted" style={{ fontSize: 10 }}>{perspective}</span><span className="aj-pill">Same linked records</span></div>
    <div className="aj-stat-ribbon">
      <button onClick={openOpportunities}><span>Opportunities</span><strong>{totals.opportunityCount}</strong><small>Independent GO / NO-GO intake</small></button>
      <button onClick={openBusinessCases}><span>Business cases</span><strong>{totals.caseCount}</strong><small>Draft through approved</small></button>
      <button onClick={() => projects[0] && openProject(projects[0].id)}><span>Linked projects</span><strong>{totals.projectCount}</strong><small>In segment and value stream</small></button>
      <div><span>Approved modeled cash</span><strong>{money(totals.forecast)}</strong><small>Approved cases linked to projects</small></div>
      <div><span>Investment under review</span><strong>{money(totals.investment)}</strong><small>Across current Business Cases</small></div>
    </div>
    <div className="aj-section-top aj-stream-heading"><div><div className="aj-kicker">Connected value streams</div><h2 className="aj-section-title">Business context → case → project</h2></div><span className="aj-muted" style={{ fontSize: 10 }}>Counts derive from linked local records</span></div>
    <div className="aj-stream-grid">{streams.map((stream, i) => {
      const cs = cases.filter(c => c.stream === stream), ps = projects.filter(p => p.stream === stream), os = opportunities.filter(o => o.stream === stream);
      const cash = cs.filter(c => c.status === "Approved" && c.projectId).reduce((sum, c) => sum + (c.annualCash ?? 0), 0);
      return <button className="aj-stream-card" key={stream} onClick={() => openStream(stream)}><div className="aj-stream-overline"><span>0{i + 1}</span><ChevronRight size={15} /></div><h3>{stream}</h3><div className="aj-stream-metrics"><span><b>{os.length}</b> opportunities</span><span><b>{cs.length}</b> cases</span><span><b>{ps.length}</b> projects</span></div><div className="aj-stream-footer"><span>Approved modeled cash</span><strong>{money(cash)}</strong></div></button>;
    })}</div>
    <div className="aj-columns aj-home-columns">
      <section className="aj-card"><SectionHeading title="Connected investments" action={<button className="aj-link" onClick={openBusinessCases}>All Business Cases <ArrowRight size={12} /></button>} />
        {cases.slice(0, 4).map(c => <div className="aj-case-row" key={c.id}><div><button className="aj-row-title" onClick={() => openCase(c.id)}>{c.name}</button><div className="aj-row-meta">{c.segment} · {c.stream} · {c.sponsor}</div></div><CasePill gold={c.status !== "Approved"}>{c.status}</CasePill></div>)}
      </section>
      <section className="aj-card"><SectionHeading title="Record chain" action={<button className="aj-link" onClick={openOpportunities}>Open opportunities <ArrowRight size={12} /></button>} />
        <div className="aj-lineage aj-home-lineage"><span>Opportunity</span><ArrowRight /><span>Business Case</span><ArrowRight /><span>Project</span><ArrowRight /><span>Outcomes</span></div>
        <div className="aj-review-callout"><div className="aj-label">Recent local human activity</div>{notices.length ? <p><b>{notices[0].title}</b><small>{notices[0].status} · {notices[0].detail}</small></p> : <p>No local review decisions yet. Reviewer actions require a note and explicit click.</p>}</div>
        <div className="aj-inline-actions"><button className="aj-btn" onClick={createOpportunity}>Start with opportunity</button><button className="aj-btn" onClick={createBusinessCase}>Start direct Business Case</button></div>
      </section>
    </div>
    <p className="aj-note-line">Routine projects remain in Portfolio and segment views; Opportunity and Business Case are separate records. Not every approved investment originates in an opportunity.</p>
    {projects.length > 1 && <div className="aj-recent-projects"><span className="aj-label">Project drill-in</span>{projects.slice(0, 3).map(p => <button className="aj-link" key={p.id} onClick={() => openProject(p.id)}>{p.name} <ArrowUpRight size={12} /></button>)}</div>}
  </>;
}

function OpportunityWorkspace({ records, selected, setSelected, onCreate, onChange, questions, skills, fresh, note, setNote, onRefreshSkills, onDecision, openBusinessCase }: {
  records: Opportunity[]; selected: Opportunity; setSelected: (id: string) => void; onCreate: () => void; onChange: (patch: Partial<Opportunity>) => void;
  questions: Question[]; skills: ReturnType<typeof matchingSkills>; fresh: boolean; note: string; setNote: (s: string) => void; onRefreshSkills: () => void; onDecision: (d: "GO" | "NO-GO") => void; openBusinessCase: (id: string) => void;
}) {
  const intakeFields = (key: keyof Opportunity, v: string) => onChange({ [key]: v } as Partial<Opportunity>);
  return <>
    <PageHeader kicker="Opportunity intake · before the case" title="Opportunities" description="Independent intake and go/no-go assessment. A GO creates a Business Case; it never creates a project." action={<button className="aj-btn aj-btn-primary" onClick={onCreate}><Plus /> New opportunity</button>} />
    <div className="aj-record-layout">
      <aside className="aj-card aj-record-list"><SectionHeading title="Opportunity records" action={<span className="aj-pill">{records.length}</span>} />{records.map(r => <button className={`aj-record-select ${r.id === selected.id ? "selected" : ""}`} key={r.id} onClick={() => setSelected(r.id)}><strong>{r.name}</strong><small>{r.segment} · {r.category}</small><span>{r.status}{r.businessCaseId ? " · Case linked" : ""}</span></button>)}</aside>
      <section className="aj-record-content">
        <div className="aj-card"><div className="aj-detail-heading"><div><div className="aj-kicker">Opportunity · {selected.id} · revision {selected.revision}</div><h2 className="aj-section-title">{selected.name}</h2><p className="aj-subtitle">{selected.description}</p></div><CasePill gold={selected.status !== "GO"}>{selected.status}</CasePill></div>
          {selected.status !== "Assessment" && <div className="aj-notice">Decision snapshot is retained. Continue editing the linked Business Case after GO; a NO-GO record stays preserved.</div>}
          <fieldset className="aj-edit-fieldset" disabled={selected.status !== "Assessment"}>
          <div className="aj-fields aj-record-fields">
            <Field label="Opportunity name" value={selected.name} onChange={v => intakeFields("name", v)} />
            <Field label="Executive sponsor" value={selected.sponsor} onChange={v => intakeFields("sponsor", v)} />
            <Field label="Business owner" value={selected.owner} onChange={v => intakeFields("owner", v)} />
            <SelectField label="Business segment" value={selected.segment} options={["Commercial & Specialty", "Property & Casualty", "Health", "Life", "Group Finance", "Technology"]} onChange={v => intakeFields("segment", v)} />
            <SelectField label="Investment category" value={selected.category} options={["Technology", "Strategic growth", "Segment operations", "Capital improvement", "Regulatory"]} onChange={v => intakeFields("category", v)} />
            <SelectField label="Accounting treatment" value={selected.accounting} options={["CapEx", "OpEx", "Mixed"]} onChange={v => intakeFields("accounting", v)} />
            <SelectField label="Value stream" value={selected.stream} options={[...streamSeeds, "Claims cycle", "Digital distribution"]} onChange={v => intakeFields("stream", v)} />
            <SelectField label="Risk" value={selected.risk} options={["Low", "Medium", "High"]} onChange={v => intakeFields("risk", v)} />
            <Field label="Implementation investment · EUR" type="number" value={selected.investment} onChange={v => onChange({ investment: Number(v) })} />
            <Field label="Strategic alignment" value={selected.strategicAlignment} onChange={v => intakeFields("strategicAlignment", v)} />
            <Field label="Problem / description" area value={selected.description} onChange={v => intakeFields("description", v)} />
            <Field label="Dependencies" area value={selected.dependencies} onChange={v => intakeFields("dependencies", v)} />
            <label className="aj-check"><input type="checkbox" checked={selected.technology} onChange={e => onChange({ technology: e.target.checked })} />Technology scope</label>
            <label className="aj-check"><input type="checkbox" checked={selected.personalData} onChange={e => onChange({ personalData: e.target.checked })} />Personal-data processing in scope</label>
            <Field label="Regulatory impact (if applicable)" value={selected.regulatoryImpact} onChange={v => intakeFields("regulatoryImpact", v)} />
          </div>
          <div className="aj-finance-split"><label>CapEx EUR <input type="number" value={selected.capex} onChange={e => onChange({ capex: Number(e.target.value) })} /></label><label>OpEx EUR <input type="number" value={selected.opex} onChange={e => onChange({ opex: Number(e.target.value) })} /></label><span>Investment total <b>{money(selected.investment)}</b></span></div>
          <details className="aj-details" open><summary>Additional business-case detail · progressive assessment</summary><div className="aj-fields aj-record-fields">
            <Field label="Benefit categories" value={selected.benefitCategories.join(", ")} onChange={v => onChange({ benefitCategories: v.split(",").map(x => x.trim()).filter(Boolean) })} />
            <Field label="Supporting evidence" area value={selected.evidence} onChange={v => intakeFields("evidence" as keyof Opportunity, v)} />
            <Field label="Stakeholder feedback" area value={selected.stakeholderFeedback} onChange={v => intakeFields("stakeholderFeedback" as keyof Opportunity, v)} />
            <Field label="Pipeline milestones · one per line" area value={selected.milestones.join("\n")} onChange={v => onChange({ milestones: v.split("\n").filter(Boolean) })} />
            <Field label="Recommendations · one per line" area value={selected.recommendations.join("\n")} onChange={v => onChange({ recommendations: v.split("\n").filter(Boolean) })} />
          </div><div className="aj-criteria-edit">{selected.goNoGoCriteria.map((c, index) => <div className="aj-criterion-row" key={c.label}><div><b>{c.label}</b><small>Assessment criterion</small></div><input aria-label={`${c.label} score`} type="number" min={0} max={100} value={c.score ?? ""} onChange={e => onChange({ goNoGoCriteria: selected.goNoGoCriteria.map((x, ix) => ix === index ? { ...x, score: e.target.value === "" ? null : Number(e.target.value) } : x) })} /><input aria-label={`${c.label} evidence`} value={c.evidence} placeholder="Evidence" onChange={e => onChange({ goNoGoCriteria: selected.goNoGoCriteria.map((x, ix) => ix === index ? { ...x, evidence: e.target.value } : x) })} /></div>)}</div></details>
          </fieldset>
        </div>
        <div className="aj-card"><SectionHeading title="Matched Skills & controls" action={<span className={`aj-pill ${fresh ? "" : "aj-pill-gold"}`}>{fresh ? "Current inputs assessed" : "Inputs changed · rerun"}</span>} />
          <div className="aj-skill-matches">{skills.map(s => <div key={s.id}><span className="aj-skill-version">v{s.version}</span><b>{s.name}</b><small>{s.reason}</small></div>)}</div>
          <div className="aj-control-box"><div className="aj-label">Relevant control rules</div>{skills.map(s => <div className="aj-control-row" key={s.id}><ShieldCheck size={13} /><span>{s.name}</span><small>{s.id === "insurance-controls" ? "Escalate material coverage changes to underwriting." : s.id === "privacy-review" ? "Assess purpose, retention and access for selected personal data." : s.id === "technology-assurance" ? "Review architecture, security boundary and integration." : s.id === "regulatory-evidence" ? "Map obligation, deadline and evidence owner." : s.id === "opportunity-gate" ? "Decision note required; GO links a Business Case only." : "Record alternatives, outcomes and accountable owner."}</small></div>)}</div>
          <button className="aj-btn" disabled={selected.status !== "Assessment"} onClick={onRefreshSkills}><RotateCcw /> Reassess matched Skills</button>
          <div className="aj-questions"><div className="aj-label">Applicable assessment questions · answer history saved on this record</div>{questions.map((q, i) => <div className="aj-question-row" key={q.id}><span className="aj-qnum">0{i + 1}</span><div><b>{q.text}</b><small>Control · {q.control}</small><textarea className="aj-textarea" aria-label={q.text} disabled={selected.status !== "Assessment"} value={selected.answers[q.id] ?? ""} onChange={e => onChange({ answers: { ...selected.answers, [q.id]: e.target.value } })} /></div></div>)}</div>
        </div>
        <div className="aj-card"><SectionHeading title="Go / no-go decision" action={<span className="aj-label">Human decision · version-bound</span>} />
          <div className="aj-fields"><Field label="Decision note · required" area value={note} onChange={setNote} /><div className="aj-decision-summary"><div><span>Matched Skills</span><b>{skills.length}</b></div><div><span>Question readiness</span><b>{questions.filter(q => selected.answers[q.id]?.trim()).length}/{questions.length}</b></div><div><span>Readiness</span><b>{fresh && questions.every(q => selected.answers[q.id]?.trim()) ? "Ready for decision" : "Complete questions & reassess"}</b></div></div></div>
          {selected.businessCaseId && <div className="aj-review-callout"><b>GO already created one linked Business Case.</b><button className="aj-link" onClick={() => openBusinessCase(selected.businessCaseId!)}>Open linked Business Case <ArrowRight size={12} /></button></div>}
          {selected.status === "NO-GO" && <div className="aj-review-callout"><b>NO-GO retained</b><p>{selected.note}</p></div>}
          <div className="aj-inline-actions"><button className="aj-btn aj-btn-danger" disabled={selected.status === "NO-GO" || selected.status === "GO"} onClick={() => onDecision("NO-GO")}>Record NO-GO</button><button className="aj-btn aj-btn-primary" disabled={Boolean(selected.businessCaseId) || selected.status === "NO-GO"} onClick={() => onDecision("GO")}><Check /> GO · create Business Case</button></div>
        </div>
      </section>
    </div>
  </>;
}

function BusinessCaseWorkspace({ records, projects, onCreate, openCase, openProject }: { records: BusinessCase[]; projects: Project[]; onCreate: () => void; openCase: (id: string) => void; openProject: (id: string) => void }) {
  const [filter, setFilter] = useState("All");
  const shown = records.filter(c => filter === "All" || c.status === filter);
  return <>
    <PageHeader kicker="Investment assessments" title="Business Cases" description="Discoverable decision records—whether created from an opportunity or directly. Approval is separate from opportunity GO and creates one linked project." action={<button className="aj-btn aj-btn-primary" onClick={onCreate}><Plus /> Create Business Case</button>} />
    <div className="aj-filter-row">{["All", "Draft", "Investment review", "Approved", "Returned"].map(f => <button className={filter === f ? "active" : ""} key={f} onClick={() => setFilter(f)}>{f} <b>{f === "All" ? records.length : records.filter(c => c.status === f).length}</b></button>)}</div>
    <div className="aj-case-table">
      <div className="aj-case-table-head"><span>Business Case / sponsor</span><span>Segment / stream</span><span>Class / treatment</span><span>Investment / benefit</span><span>Decision / project</span></div>
      {shown.map(c => <button className="aj-case-table-row" key={c.id} onClick={() => openCase(c.id)}><span><b>{c.name}</b><small>{c.sponsor} · {c.governanceStage}</small></span><span><b>{c.segment}</b><small>{c.stream}</small></span><span><b>{c.category}</b><small>{c.accounting} · {c.technology ? "Technology" : "Non-technology"}</small></span><span><b>{money(c.investment)}</b><small>{c.annualCash === null ? c.benefitType : `Benefit ${money(c.annualCash)}`}</small></span><span><CasePill gold={c.status !== "Approved"}>{c.status}</CasePill><small>{c.projectId ? <span role="button" className="aj-inline-link" onClick={e => { e.stopPropagation(); openProject(c.projectId!); }}>{projects.find(p => p.id === c.projectId)?.name ?? "Linked project"}</span> : c.opportunityId ? "Opportunity GO · no project yet" : "Direct case · no opportunity"}</small></span></button>)}
    </div>
  </>;
}

function BusinessCaseDetail({ item, setItem, tab, setTab, note, setNote, approve, openProject, origin, skills, reassessSkills, notify }: { item: BusinessCase; setItem: (patch: Partial<BusinessCase>) => void; tab: "Overview" | "Criteria & evidence" | "Skills & controls" | "Review"; setTab: (t: "Overview" | "Criteria & evidence" | "Skills & controls" | "Review") => void; note: string; setNote: (s: string) => void; approve: () => void; openProject: (id: string) => void; origin?: Opportunity; skills: ReturnType<typeof matchingSkills>; reassessSkills: () => void; notify: (title: string, id: string, type: Notice["recordType"], status: Notice["status"], detail: string) => void }) {
  const questions = questionsFor(item, "Business Case review");
  const skillsFresh = item.skillRunFingerprint === caseSkillFingerprint(item);
  const answers = item.skillAnswers ?? {};
  const returnForRevision = () => {
    if (note.trim().length < 8) { notify("Return not recorded", item.id, "Business case", "Waiting", "Add a decision note of at least 8 characters."); return; }
    setItem({ status: "Returned", governanceStage: "Returned for revision", approvalNote: note.trim() });
    notify("Business Case returned for revision", item.id, "Business case", "Sent", note.trim());
  };
  return <>
    <PageHeader kicker={`Business Case · ${item.id} · v${item.version}`} title={item.name} description={`${item.segment} · ${item.stream} · ${item.accounting} · ${item.category}`} action={<CasePill gold={item.status !== "Approved"}>{item.status}</CasePill>} />
    <div className="aj-lineage aj-lineage-record"><span>{origin ? "Opportunity · GO" : "Direct Business Case"}</span><ArrowRight /><span>Business Case · {item.name}</span><ArrowRight /><span>{item.projectId ? "Linked Project" : "Awaiting separate case approval"}</span></div>
    <div className="aj-tabs" role="tablist" aria-label="Business Case views">{(["Overview", "Criteria & evidence", "Skills & controls", "Review"] as const).map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>)}{item.projectId && <button role="tab" aria-selected={false} onClick={() => openProject(item.projectId!)}>Linked project <ArrowUpRight size={12} /></button>}</div>
    <section className="aj-card aj-case-summary"><div className="aj-case-summary-grid"><div><div className="aj-label">Sponsor</div><b>{item.sponsor}</b></div><div><div className="aj-label">Segment / stream</div><b>{item.segment} · {item.stream}</b></div><div><div className="aj-label">Investment</div><b>{money(item.investment)} · {item.accounting}</b></div><div><div className="aj-label">Risk / governance</div><b>{item.risk} · {item.governanceStage}</b></div><div><div className="aj-label">Benefit / outcome</div><b>{item.benefitType}</b></div><div><div className="aj-label">Origin</div><b>{origin ? `${origin.name} · ${origin.status}` : "Direct case"}</b></div></div></section>
    {tab === "Overview" && <div className="aj-columns">
      <section className="aj-card"><SectionHeading title="Business Case details" action={<span className="aj-label">Editable planning record</span>} /><div className="aj-fields aj-record-fields">
        <Field label="Case name" value={item.name} onChange={v => setItem({ name: v })} /><Field label="Sponsor" value={item.sponsor} onChange={v => setItem({ sponsor: v })} />
        <Field label="Business owner" value={item.owner} onChange={v => setItem({ owner: v })} />
        <SelectField label="Segment" value={item.segment} options={["Commercial & Specialty", "Property & Casualty", "Health", "Life", "Group Finance", "Technology"]} onChange={v => setItem({ segment: v })} />
        <SelectField label="Value stream" value={item.stream} options={streamSeeds} onChange={v => setItem({ stream: v })} />
        <SelectField label="Category" value={item.category} options={["Technology", "Strategic growth", "Segment operations", "Capital improvement", "Regulatory"]} onChange={v => setItem({ category: v as Category })} />
        <SelectField label="Accounting treatment" value={item.accounting} options={["CapEx", "OpEx", "Mixed"]} onChange={v => setItem({ accounting: v as Accounting })} />
        <SelectField label="Risk" value={item.risk} options={["Low", "Medium", "High"]} onChange={v => setItem({ risk: v })} />
        <Field label="Implementation investment · EUR" type="number" value={item.investment} onChange={v => setItem({ investment: Number(v) })} />
        <Field label="Description" area value={item.description} onChange={v => setItem({ description: v })} />
        <Field label="Strategic alignment" area value={item.strategicAlignment} onChange={v => setItem({ strategicAlignment: v })} />
        <Field label="Dependencies" area value={item.dependencies} onChange={v => setItem({ dependencies: v })} />
        <Field label="Regulatory impact" area value={item.regulatoryImpact} onChange={v => setItem({ regulatoryImpact: v })} />
        <label className="aj-check"><input type="checkbox" checked={item.technology} onChange={e => setItem({ technology: e.target.checked })} />Technology classification</label>
        <label className="aj-check"><input type="checkbox" checked={item.personalData} onChange={e => setItem({ personalData: e.target.checked })} />Personal-data processing applies</label>
      </div><div className="aj-finance-split"><label>CapEx EUR <input type="number" value={item.capex} onChange={e => setItem({ capex: Number(e.target.value) })} /></label><label>OpEx EUR <input type="number" value={item.opex} onChange={e => setItem({ opex: Number(e.target.value) })} /></label><label>Benefit categories <input value={item.benefitCategories.join(", ")} onChange={e => setItem({ benefitCategories: e.target.value.split(",").map(x => x.trim()).filter(Boolean) })} /></label></div>
      <div className="aj-finance-metrics"><Field label="ROI · %" type="number" value={item.roi ?? ""} onChange={v => setItem({ roi: v === "" ? null : Number(v) })} /><Field label="NPV · EUR" type="number" value={item.npv ?? ""} onChange={v => setItem({ npv: v === "" ? null : Number(v) })} /><Field label="IRR · %" type="number" value={item.irr ?? ""} onChange={v => setItem({ irr: v === "" ? null : Number(v) })} /><Field label="Payback · months" type="number" value={item.payback ?? ""} onChange={v => setItem({ payback: v === "" ? null : Number(v) })} /><Field label="Annual cash benefit · EUR (optional)" type="number" value={item.annualCash ?? ""} onChange={v => setItem({ annualCash: v === "" ? null : Number(v) })} /><Field label="Benefit / outcome type" value={item.benefitType} onChange={v => setItem({ benefitType: v })} /></div>
        <Field label="Stakeholder feedback" area value={item.stakeholderFeedback} onChange={v => setItem({ stakeholderFeedback: v })} />
      </section>
      <aside className="aj-card"><div className="aj-label">Financial & outcome profile</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>Investment case</h2><div className="aj-detail-list">
        <p><span>ROI</span><b>{item.roi === null ? "To assess" : `${item.roi}%`}</b></p><p><span>NPV</span><b>{item.npv === null ? "To assess" : money(item.npv)}</b></p><p><span>IRR</span><b>{item.irr === null ? "To assess" : `${item.irr}%`}</b></p><p><span>Payback</span><b>{item.payback === null ? "To assess" : `${item.payback} months`}</b></p>
        <p><span>Annual cash benefit</span><b>{item.annualCash === null ? "Not quantified" : money(item.annualCash)}</b></p><p><span>Nonfinancial outcome</span><b>{item.benefitType}</b></p>
      </div><div className="aj-label">Applicable Skills</div><div className="aj-skill-chips">{skills.map(s => <CasePill key={s.id}>{s.name} · v{s.version}</CasePill>)}</div><div className="aj-review-callout"><div className="aj-label">Pipeline milestones</div><p>{item.milestones.join(" → ")}</p></div>
      </aside>
    </div>}
    {tab === "Criteria & evidence" && <div className="aj-columns">
      <section className="aj-card"><SectionHeading title="Go / no-go criteria" action={<span className="aj-label">Scored evidence snapshot</span>} />{item.goNoGoCriteria.map((c, i) => <div className="aj-criterion-row" key={c.label}><div><b>{c.label}</b><small>Weighting captured in investment policy</small></div><input aria-label={`${c.label} score`} type="number" min={0} max={100} value={c.score ?? ""} onChange={e => setItem({ goNoGoCriteria: item.goNoGoCriteria.map((x, ix) => ix === i ? { ...x, score: e.target.value === "" ? null : Number(e.target.value) } : x) })} /><input aria-label={`${c.label} evidence`} value={c.evidence} placeholder="Evidence and rationale" onChange={e => setItem({ goNoGoCriteria: item.goNoGoCriteria.map((x, ix) => ix === i ? { ...x, evidence: e.target.value } : x) })} /></div>)}
        <Field label="Supporting evidence references" area value={item.evidence} onChange={v => setItem({ evidence: v })} />
        <Field label="Pipeline milestones · one per line" area value={item.milestones.join("\n")} onChange={v => setItem({ milestones: v.split("\n").filter(Boolean) })} />
        <Field label="Recommendations · one per line" area value={item.recommendations.join("\n")} onChange={v => setItem({ recommendations: v.split("\n").filter(Boolean) })} />
      </section>
      <aside className="aj-card"><div className="aj-label">Recommendations</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>Assessment findings</h2>{item.recommendations.map((r, i) => <div className="aj-inbox-item" key={`${i}-${r}`}><i /><p>{r}</p></div>)}<button className="aj-btn" onClick={() => setItem({ recommendations: [...item.recommendations, "Owner to confirm supporting evidence before approval."] })}><Plus /> Add recommendation</button></aside>
    </div>}
    {tab === "Skills & controls" && <div className="aj-columns">
      <section className="aj-card"><SectionHeading title="Stage-specific matched Skills" action={<CasePill gold={!skillsFresh}>{skillsFresh ? "Current" : "Reassessment needed"}</CasePill>} /><div className="aj-skill-matches">{skills.map(s => <div key={s.id}><span className="aj-skill-version">v{s.version}</span><b>{s.name}</b><small>{s.reason} · Business Case assessment</small></div>)}</div><div className="aj-control-box"><div className="aj-label">Underlying controls in scope</div>{skills.map(s => <div className="aj-control-row" key={s.id}><ShieldCheck size={13} /><span>{s.name}</span><small>{s.id === "insurance-controls" ? "Material coverage changes retain underwriting review." : s.id === "privacy-review" ? "Confirm purpose, retention and access for selected personal data." : s.id === "technology-assurance" ? "Architecture, security boundary and integration review." : s.id === "strategic-outcomes" ? "Name a strategic outcome and leading indicator." : s.id === "regulatory-evidence" ? "Map obligation, deadline and evidence owner." : s.id === "investment-governance" ? "Approval note and linked project are separate from opportunity decision." : "Document alternatives, costs, outcomes and accountable owners."}</small></div>)}</div><button className="aj-btn" onClick={reassessSkills}><RotateCcw /> Reassess case Skills</button>
        <div className="aj-questions"><div className="aj-label">Business Case questions · edit to flag assessment stale</div>{questions.map((q, i) => <div className="aj-question-row" key={q.id}><span className="aj-qnum">0{i + 1}</span><div><b>{q.text}</b><small>Control · {q.control}</small><textarea className="aj-textarea" value={answers[q.id] ?? ""} aria-label={q.text} onChange={e => setItem({ skillAnswers: { ...answers, [q.id]: e.target.value } })} /></div></div>)}</div>
      </section>
      <aside className="aj-card"><div className="aj-label">Assessment readiness</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>{questions.filter(q => answers[q.id]?.trim()).length} / {questions.length} questions answered</h2><p className="aj-muted" style={{ fontSize: 10 }}>Changes to segment, category, technology, data scope, accounting, investment, dependencies, regulatory impact or answers require reassessment.</p><div className="aj-review-callout"><b>{skillsFresh ? "Assessment current" : "Assessment stale or not yet run"}</b><p>Applicable package versions and controls update with the selected case fields. Reassessment is a local deterministic preview.</p></div></aside>
    </div>}
    {tab === "Review" && <section className="aj-card"><SectionHeading title="Business Case investment approval" action={<CasePill gold={item.status !== "Approved"}>{item.status}</CasePill>} /><div className="aj-notice">This is separate from Opportunity GO. A local human decision with a note is required; changing preview perspective does not grant authority.</div>
      <div className="aj-review-grid"><div className="aj-review-box"><div className="aj-label">Decision packet · v{item.version}</div><h3>Investment recommendation</h3><p>{item.name} · {item.segment} · {item.stream} · {money(item.investment)} · {item.accounting}</p><p>Go/no-go criteria scored: {item.goNoGoCriteria.filter(c => c.score !== null).length}/{item.goNoGoCriteria.length}. Evidence: {item.evidence || "Add supporting evidence on Criteria & evidence."}</p>{item.approvalNote && <p><b>Decision note:</b> {item.approvalNote}</p>}</div>
        <div className="aj-review-box"><div className="aj-label">Project placement</div><h3>{item.projectId ? "One linked project" : "Approval creates project"}</h3><p>Segment <b>{item.segment}</b> · Value stream <b>{item.stream}</b>. Accounting treatment remains separate from strategic classification.</p>{item.projectId ? <button className="aj-btn" onClick={() => openProject(item.projectId!)}>Open linked project <ArrowRight /></button> : <p>Project is created only after explicit Business Case approval.</p>}</div></div>
      {!item.projectId && item.status !== "Approved" && <><Field label="Approval / return note · required" area value={note} onChange={setNote} /><div className="aj-inline-actions"><button className="aj-btn" onClick={returnForRevision}>Return for revision</button><button className="aj-btn aj-btn-primary" onClick={approve}><ShieldCheck /> Approve Business Case · create project</button></div></>}
      {item.projectId && <div className="aj-review-callout"><b>Approved Business Case → {item.projectId}</b><p>Repeated approval cannot create a second linked project.</p></div>}
    </section>}
  </>;
}

function ProjectsWorkspace({ projects, cases, openProject }: { projects: Project[]; cases: BusinessCase[]; openProject: (id: string) => void }) {
  return <><PageHeader kicker="Delivery & value operations" title="Projects" description="Every project opens its own value contract, delivery lens, outcome measures and conversion actions." action={<span className="aj-pill">{projects.length} linked projects</span>} /><section className="aj-card"><SectionHeading title="Project inventory" action={<span className="aj-label">Segment + value stream placement</span>} />{projects.map(p => { const c = cases.find(x => x.id === p.caseId); return <div className="aj-project-row" key={p.id}><div><button className="aj-row-title" onClick={() => openProject(p.id)}>{p.name}</button><small>{p.segment} · {p.stream} · owner {p.owner}</small></div><span>{p.measures.length} measures</span><CasePill>{c?.status ?? "Linked"}</CasePill><button className="aj-btn" onClick={() => openProject(p.id)}>Open project <ArrowRight /></button></div>; })}</section></>;
}

function ProjectDetail({ item, businessCase, lens, setLens, ask, setAsk, answer, askVro, scenario, setScenario, openCase, openSegment, setProject, notify }: {
  item: Project; businessCase?: BusinessCase; lens: "Value" | "Delivery"; setLens: (l: "Value" | "Delivery") => void; ask: string; setAsk: (s: string) => void; answer: string; askVro: () => void;
  scenario: { adoption: number; conversion: number } | null; setScenario: (s: { adoption: number; conversion: number } | null) => void; openCase: (id: string) => void; openSegment: () => void; setProject: (p: Partial<Project>) => void; notify: (title: string, id: string, type: Notice["recordType"], status: Notice["status"], detail: string) => void;
}) {
  const model = businessCase ? valueModel(businessCase, scenario?.adoption ?? 100, scenario?.conversion ?? 60) : null;
  const deliverySkills = businessCase ? matchingSkills(businessCase, "Project delivery") : [];
  const editMeasure = (id: string, patch: Partial<ProjectMeasure>) => setProject({ measures: item.measures.map(m => m.id === id ? { ...m, ...patch } : m) });
  const addMeasure = () => setProject({ measures: [...item.measures, { id: `metric-${Date.now()}`, objective: "New outcome objective", keyResult: "Define key result", kpi: "New project KPI", baseline: 0, target: 1, current: 0, unit: "%", owner: item.owner }] });
  const addAction = () => setProject({ actions: [...item.actions, { id: `action-${Date.now()}`, name: "New conversion action", owner: item.owner, due: "2026-12-15", state: "Open" }] });
  return <>
    <PageHeader kicker={`Project · ${item.id} · ${item.segment} / ${item.stream}`} title={item.name} description="Value follows the benefit and measurement contract. Delivery follows schedule, cost, owners and dependencies." action={<button className="aj-btn" onClick={() => businessCase && openCase(businessCase.id)}>Business Case v{businessCase?.version} <ArrowUpRight /></button>} />
    <div className="aj-context-bar"><span className="aj-label">{item.segment}</span><span className="aj-muted" style={{ fontSize: 10 }}>Value stream · {item.stream} · project owner · {item.owner}</span><button className="aj-link" onClick={openSegment}>Open segment context <ArrowRight size={12} /></button></div>
    <div className="aj-tabs" role="tablist" aria-label="Project lenses">{(["Value", "Delivery"] as const).map(l => <button key={l} role="tab" aria-selected={lens === l} onClick={() => setLens(l)}>{l}</button>)}</div>
    {lens === "Value" ? <div className="aj-columns">
      <section className="aj-card"><div className="aj-label">Value · outcomes and benefit</div>{model && businessCase ? <>
        <h2 className="aj-section-title" style={{ marginTop: 5 }}>Capacity → conversion → cash</h2><div className="aj-bridge"><div className="aj-bridge-item"><div className="aj-label">Self-service</div><strong>{money(model.self)}</strong><small>Annual capacity</small></div><div className="aj-bridge-item"><div className="aj-label">Agent assist</div><strong>{money(model.assist)}</strong><small>Annual capacity</small></div><div className="aj-bridge-item"><div className="aj-label">AI run cost</div><strong>−{money(model.run)}</strong><small>Annual operating cost</small></div><div className="aj-bridge-item"><div className="aj-label">Net capacity</div><strong>{money(model.capacity)}</strong><small>Not cash validation</small></div></div>
        <div className="aj-detail-list"><p><span>Scenario cash</span><b>{money(model.cash)} annual</b></p><p><span>Approved baseline cash</span><b>{money(businessCase.annualCash)}</b></p><p><span>Implementation investment</span><b>{money(businessCase.investment)}</b></p><p><span>Payback basis</span><b>{model.payback.toFixed(1)} months on modeled cash</b></p></div>
        <div className="aj-scenario-controls"><Slider label="Adoption scenario" value={scenario?.adoption ?? 100} min={35} max={100} onChange={v => setScenario({ adoption: v, conversion: scenario?.conversion ?? 60 })} /><Slider label="Capacity-to-cash conversion" value={scenario?.conversion ?? 60} min={20} max={80} onChange={v => setScenario({ adoption: scenario?.adoption ?? 100, conversion: v })} /><button className="aj-link" onClick={() => setScenario(null)}><RotateCcw size={12} /> Reset to saved scenario</button></div>
        <details className="aj-details"><summary>Calculation inputs</summary><p>2.0M annual contacts; 15% containment; remaining 1.7M contacts at 15% AHT reduction; AI runs 300K × €1.20. €1.80M self-service + €1.53M assisted capacity − €0.36M run cost = €2.97M net annual capacity. At 60% conversion, modeled cash is €1.782M. Implementation investment is shown separately.</p></details>
      </> : <><h2 className="aj-section-title" style={{ marginTop: 5 }}>Outcome contract</h2><p className="aj-muted" style={{ fontSize: 10 }}>This project's case carries {businessCase?.benefitType ?? "outcome measures to be defined"}. Cash forecast is not inferred from its ROI or budget; add project-owned outcome measures below.</p></>}
        <div className="aj-project-measures"><SectionHeading title="Project outcomes & KPI measures" action={<button className="aj-link" onClick={addMeasure}><Plus size={12} /> Add measure</button>} />
          {item.measures.map(m => <div className="aj-metric-edit" key={m.id}><div className="aj-metric-head"><b>{m.kpi}</b><span>{m.current}{m.unit} / target {m.target}{m.unit}</span></div><div className="aj-fields"><Field label="Objective" value={m.objective} onChange={v => editMeasure(m.id, { objective: v })} /><Field label="Key result" value={m.keyResult} onChange={v => editMeasure(m.id, { keyResult: v })} /><Field label="KPI" value={m.kpi} onChange={v => editMeasure(m.id, { kpi: v })} /><Field label="Measure owner" value={m.owner} onChange={v => editMeasure(m.id, { owner: v })} /><Field label="Baseline" type="number" value={m.baseline} onChange={v => editMeasure(m.id, { baseline: Number(v) })} /><Field label="Target" type="number" value={m.target} onChange={v => editMeasure(m.id, { target: Number(v) })} /><Field label="Current" type="number" value={m.current} onChange={v => editMeasure(m.id, { current: Number(v) })} /><Field label="Unit" value={m.unit} onChange={v => editMeasure(m.id, { unit: v })} /></div></div>)}
          {!item.measures.length && <div className="aj-empty">No project measures yet. Add an outcome, baseline, target, current value, unit and owner.</div>}
        </div>
      </section>
      <aside className="aj-card"><div className="aj-label">Contextual Ask VRO</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Ask about this project</h2><div className="aj-ask-row"><input aria-label="Ask VRO about this project" value={ask} onChange={e => setAsk(e.target.value)} onKeyDown={e => { if (e.key === "Enter") askVro(); }} placeholder="What measure is behind the current outlook?" /><button className="aj-btn" onClick={askVro}><Sparkles /> Ask</button></div>{answer && <div className="aj-answer-box"><p>{answer}</p></div>}<div className="aj-review-callout"><span className="aj-label">Linked Business Case</span><p><b>{businessCase?.name}</b><small>{businessCase?.segment} · {businessCase?.stream} · {businessCase?.accounting}</small></p><button className="aj-link" onClick={() => businessCase && openCase(businessCase.id)}>Open case <ArrowRight size={12} /></button></div><div className="aj-review-callout"><span className="aj-label">Project delivery Skills</span><p>{deliverySkills.map(s => `${s.name} v${s.version}`).join(" · ")}</p></div></aside>
    </div> : <div className="aj-columns">
      <section className="aj-card"><div className="aj-label">Delivery · schedule, cost, resources, risks</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Execution plan</h2><div className="aj-detail-list"><p><span>Delivery stage</span><b>{item.delivery}</b></p><p><span>Planned completion</span><b>{item.completion}</b></p><p><span>Investment</span><b>{money(businessCase?.investment ?? 0)}</b></p><p><span>Project owner</span><b>{item.owner}</b></p></div><Field label="Delivery stage" value={item.delivery} onChange={v => setProject({ delivery: v })} /><Field label="Planned completion" value={item.completion} onChange={v => setProject({ completion: v })} /><div className="aj-notice">Delivery progress and benefit validation are separate milestones. Editing project status does not book cash.</div></section>
      <section className="aj-card"><SectionHeading title="Owned conversion / delivery actions" action={<button className="aj-link" onClick={addAction}><Plus size={12} /> Add action</button>} />{item.actions.map(a => <div className="aj-action-row" key={a.id}><div><strong>{a.name}</strong><small>{a.owner} · due {a.due}</small></div><select aria-label={`${a.name} status`} value={a.state} onChange={e => { setProject({ actions: item.actions.map(x => x.id === a.id ? { ...x, state: e.target.value } : x) }); notify("Project action updated", item.id, "Project", "Waiting", `${a.name} · ${e.target.value}`); }}><option>Open</option><option>Waiting</option><option>In progress</option><option>Completed</option></select></div>)}
        {!item.actions.length && <div className="aj-empty">No conversion or delivery actions yet. Add a named owner and due date.</div>}
      </section>
    </div>}
  </>;
}

function StreamDetail({ name, cases, projects, opportunities, openCase, openProject, openOpportunity }: { name: string; cases: BusinessCase[]; projects: Project[]; opportunities: Opportunity[]; openCase: (id: string) => void; openProject: (id: string) => void; openOpportunity: (id: string) => void }) {
  return <><PageHeader kicker="Value stream" title={name} description="Explore the connected records in this stream before opening their project details." action={<span className="aj-pill">{cases.length} Business Cases · {projects.length} projects</span>} />
    <div className="aj-columns"><section className="aj-card"><SectionHeading title="Business Cases" />{cases.length ? cases.map(c => <RecordRow key={c.id} title={c.name} meta={`${c.segment} · ${c.category} · ${c.accounting}`} state={c.status} click={() => openCase(c.id)} />) : <div className="aj-empty">No Business Cases currently linked to this stream.</div>}</section>
      <section className="aj-card"><SectionHeading title="Projects" />{projects.length ? projects.map(p => <RecordRow key={p.id} title={p.name} meta={`${p.segment} · ${p.owner}`} state={p.delivery} click={() => openProject(p.id)} />) : <div className="aj-empty">No projects linked to this stream.</div>}</section>
    </div><section className="aj-card" style={{ marginTop: 14 }}><SectionHeading title="Opportunities" />{opportunities.length ? opportunities.map(o => <RecordRow key={o.id} title={o.name} meta={`${o.segment} · ${o.sponsor}${o.businessCaseId ? " · Business Case linked" : ""}`} state={o.status} click={() => openOpportunity(o.id)} />) : <div className="aj-empty">No open opportunities in this stream.</div>}</section>
  </>;
}
function RecordRow({ title, meta, state, click }: { title: string; meta: string; state: string; click: () => void }) { return <div className="aj-case-row"><div><button className="aj-row-title" onClick={click}>{title}</button><div className="aj-row-meta">{meta}</div></div><CasePill gold={!["Approved", "GO", "Value tracking"].includes(state)}>{state}</CasePill></div>; }

function SegmentWorkspace({ cases, projects, openProject }: { cases: BusinessCase[]; projects: Project[]; openProject: (id: string) => void }) {
  const segments = [...new Set([...cases.map(c => c.segment), ...projects.map(p => p.segment)])];
  return <><PageHeader kicker="Business-unit context" title="Segments" description="Segment-owned measures and targets remain independent. Inspect contributing projects and navigate to the same linked project record." />
    <div className="aj-segment-cards">{segments.map(segment => {
      const scases = cases.filter(c => c.segment === segment), sprojs = projects.filter(p => p.segment === segment);
      const measure = sprojs.flatMap(p => p.measures).find(m => m.kpi);
      return <section className="aj-card" key={segment}><div className="aj-section-top"><div><div className="aj-label">Business segment</div><h2 className="aj-section-title">{segment}</h2></div><span className="aj-pill">{sprojs.length} projects</span></div><div className="aj-segment-owned"><div><span>Linked case alignment</span><b>{scases[0]?.strategicAlignment || "Strategic objective to be defined"}</b></div><div><span>Linked project KPI</span><b>{measure ? `${measure.kpi}: ${measure.current}${measure.unit} / ${measure.target}${measure.unit}` : "No outcome measure linked yet"}</b></div></div><div className="aj-label" style={{ marginTop: 14 }}>Projects contributing to this segment</div>{sprojs.length ? sprojs.map(p => <RecordRow key={p.id} title={p.name} meta={`${p.stream} · ${p.measures.length} project measures`} state={p.delivery} click={() => openProject(p.id)} />) : <p className="aj-muted" style={{ fontSize: 10 }}>No linked projects currently recorded.</p>}<div className="aj-label" style={{ marginTop: 12 }}>Business Cases · {scases.length}</div>{scases.map(c => <div className="aj-segment-case" key={c.id}><span>{c.name}</span><CasePill gold={c.status !== "Approved"}>{c.status}</CasePill></div>)}</section>;
    })}</div>
  </>;
}

function SkillsLibrary({ item, revision, setRevision, draft, setDraft, adopted, setAdopted }: { item: Opportunity; revision: boolean; setRevision: (v: boolean) => void; draft: string; setDraft: (s: string) => void; adopted: boolean; setAdopted: (v: boolean) => void }) {
  const skills = matchingSkills(item);
  return <><PageHeader kicker="Reusable, governed expertise" title="Skills library" description="Inspect applicable package versions, questions and controls. Applicability follows technology, strategic classification, segment, regulatory scope and stage." action={<span className="aj-pill">{skills.length} matched to selected opportunity</span>} />
    <div className="aj-columns"><section className="aj-card"><SectionHeading title="Applicable packages" />{skills.map(s => <div className="aj-skill-detail" key={s.id}><span>v{s.version}</span><div><b>{s.name}</b><small>{s.reason}</small></div><CasePill>Active</CasePill></div>)}
      <div className="aj-skill-actions"><button className="aj-btn" onClick={() => setRevision(true)}><GitBranch /> {revision ? "Draft revision open" : "Create revision"}</button><button className="aj-btn" disabled={!revision} onClick={() => setAdopted(!adopted)}>{adopted ? "Adopted by this case" : "Explicitly adopt revision"}</button></div>
      {revision && <label className="aj-field aj-skill-editor"><span>Draft package instructions</span><textarea value={draft} onChange={e => { setDraft(e.target.value); setAdopted(false); }} /></label>}
      <details className="aj-details"><summary>Package governance and version history</summary><p>Package instructions guide assessment. Deterministic controls define boundaries. Authorized human decisions remain independent. Revisions require explicit adoption; the selected opportunity remains pinned to its recorded package version.</p><p>Reference set: business-case intake fields, selected regulatory context, measurement and evidence requirements.</p></details>
    </section>
    <section className="aj-card"><div className="aj-label">Designed schematic</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Inputs → controls → review</h2><div className="aj-schematic">{[
      ["01","Inputs","Segment, investment type, technology and data scope."],["02","Questions","Only the selected applicability questions."],["03","Controls","Relevant rules and evidence gates."],["04","Human review","GO / NO-GO, then separate case approval."],["05","Outputs","Case assessment and linked outcome measures."],
    ].map(([n,title,text]) => <article key={n}><em>{n}</em><b>{title}</b><p>{text}</p></article>)}</div><p className="aj-note-line">Prototype answers are local scripted records. No native provider Skill run is claimed.</p></section></div>
  </>;
}

function PortfolioWorkspace({ projects, openProject, routineRecord, setRoutineRecord }: { projects: Project[]; openProject: (id: string) => void; routineRecord: string | null; setRoutineRecord: (id: string | null) => void }) {
  const routine = [{ id: "routine-claims-mail", name: "Claims correspondence refresh", segment: "Property & Casualty", owner: "Claims Operations", status: "In delivery" }, { id: "routine-finance-data", name: "Finance reporting data mart", segment: "Group Finance", owner: "Finance Data", status: "Planning" }];
  return <><PageHeader kicker="Broader work inventory" title="Portfolio" description="Routine delivery remains discoverable outside the strategic opportunity and Business Case flows." />
    <section className="aj-card"><SectionHeading title="Linked strategic projects" />{projects.map(p => <RecordRow key={p.id} title={p.name} meta={`${p.segment} · ${p.stream} · ${p.owner}`} state={p.delivery} click={() => openProject(p.id)} />)}</section>
    <section className="aj-card" style={{ marginTop: 14 }}><SectionHeading title="Routine project inventory" action={<span className="aj-label">Independent of opportunity origin</span>} />{routine.map(r => <RecordRow key={r.id} title={r.name} meta={`${r.segment} · ${r.owner}`} state={r.status} click={() => setRoutineRecord(r.id)} />)}{routineRecord && <div className="aj-review-callout"><b>{routine.find(r => r.id === routineRecord)?.name}</b><p>Routine project record · available in portfolio context · not automatically reclassified as a strategic Business Case.</p><button className="aj-btn" onClick={() => setRoutineRecord(null)}>Close detail</button></div>}</section>
  </>;
}

function ContextView({ kind, goBack }: { kind: "M&A" | "KPIs" | "VRO Framework"; goBack: () => void }) {
  return <><PageHeader kicker="Contextual destination" title={kind} description={kind === "VRO Framework" ? "The VRO Framework remains a separate presentation destination, not the operating home." : `${kind} remains an adjacent workspace; this prototype keeps its context reachable without replacing its existing application destination.`} action={<button className="aj-btn" onClick={goBack}>Back to connected value <ArrowRight /></button>} /><section className="aj-card aj-context-destination"><div className="aj-destination-mark">{kind === "M&A" ? <Scale /> : kind === "KPIs" ? <Target /> : <BookOpen />}</div><div><div className="aj-label">{kind}</div><h2 className="aj-section-title">{kind === "VRO Framework" ? "Presentation layer stays distinct" : `${kind} destination retained`}</h2><p className="aj-muted" style={{ fontSize: 11, lineHeight: 1.6 }}>The sandbox preserves contextual navigation and does not route outside this preview. Existing application destinations remain authoritative.</p></div></section></>;
}
function InboxWorkspace({ items, openRecord }: { items: Notice[]; openRecord: (n: Notice) => void }) {
  return <><PageHeader kicker="Device-local human action history" title="Review inbox" description="Open a notification to return to its exact Opportunity, Business Case or Project." /><div className="aj-columns"><section className="aj-card"><SectionHeading title="Sent · waiting · completed" action={<span className="aj-pill">{items.length} records</span>} />{items.length ? items.map(n => <div className="aj-inbox-row" key={n.id}><i className={n.status === "Waiting" ? "waiting" : ""} /><div><b>{n.title}</b><p>{n.detail}</p><small>{n.status} · {n.recordType} · {n.recordId}</small></div><button className="aj-link" onClick={() => openRecord(n)}>Open record <ArrowRight size={12} /></button></div>) : <div className="aj-empty">No local decisions have been made.</div>}</section><section className="aj-card"><div className="aj-label">Prototype boundary</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>No email or external reviewer</h2><p className="aj-muted" style={{ fontSize: 10 }}>Inbox entries exist only in this local preview. They do not authenticate a reviewer or authorize a provider action.</p></section></div></>;
}

function IntakeDialog({ mode, value, setValue, close, submit }: { mode: "opportunity" | "business-case"; value: Intake; setValue: (v: Intake) => void; close: () => void; submit: (e: FormEvent<HTMLFormElement>) => void }) {
  const update = <K extends keyof Intake>(key: K, raw: string) => setValue({ ...value, [key]: (key === "investment" || key === "capex" || key === "opex" ? Number(raw) : raw) as Intake[K] });
  return <div className="aj-modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}><form className="aj-modal aj-intake-modal" onSubmit={submit}>
    <div className="aj-section-top"><div><div className="aj-kicker">{mode === "opportunity" ? "New opportunity" : "Direct business case"}</div><h2 className="aj-section-title">{mode === "opportunity" ? "Start with the investment question" : "Create a Business Case directly"}</h2></div><button type="button" className="aj-btn aj-btn-quiet" aria-label="Close intake" onClick={close}><X /></button></div>
    <p className="aj-muted aj-modal-intro">{mode === "opportunity" ? "Assessment produces a GO / NO-GO decision. GO creates a separate Business Case, not a project." : "A Business Case can begin directly without an originating opportunity. Case approval remains a separate human decision."}</p>
    <div className="aj-fields aj-record-fields">
      <Field label="Name" value={value.name} onChange={v => update("name", v)} required /><Field label="Sponsor" value={value.sponsor} onChange={v => update("sponsor", v)} required /><Field label="Business owner" value={value.owner} onChange={v => update("owner", v)} required />
      <SelectField label="Business segment" value={value.segment} options={["Commercial & Specialty", "Property & Casualty", "Health", "Life", "Group Finance", "Technology"]} onChange={v => update("segment", v)} />
      <SelectField label="Investment category" value={value.category} options={["Technology", "Strategic growth", "Segment operations", "Capital improvement", "Regulatory"]} onChange={v => update("category", v)} />
      <SelectField label="Accounting treatment" value={value.accounting} options={["CapEx", "OpEx", "Mixed"]} onChange={v => update("accounting", v)} />
      <SelectField label="Value stream" value={value.stream} options={streamSeeds} onChange={v => update("stream", v)} />
      <Field label="Implementation investment · EUR" type="number" value={value.investment} onChange={v => update("investment", v)} />
      <Field label="Description / problem" area value={value.description} onChange={v => update("description", v)} required />
      <Field label="Strategic alignment / outcome" area value={value.strategicAlignment} onChange={v => update("strategicAlignment", v)} />
      <Field label="CapEx breakdown · EUR" type="number" value={value.capex} onChange={v => update("capex", v)} />
      <Field label="OpEx breakdown · EUR" type="number" value={value.opex} onChange={v => update("opex", v)} />
      <Field label="Dependencies" area value={value.dependencies} onChange={v => update("dependencies", v)} />
      <Field label="Regulatory impact (where relevant)" area value={value.regulatoryImpact} onChange={v => update("regulatoryImpact", v)} />
      <label className="aj-check"><input type="checkbox" checked={value.technology} onChange={e => setValue({ ...value, technology: e.target.checked })} />Technology scope</label>
      <label className="aj-check"><input type="checkbox" checked={value.personalData} onChange={e => setValue({ ...value, personalData: e.target.checked })} />Personal data in scope</label>
    </div>
    <div className="aj-modal-actions"><button type="button" className="aj-btn" onClick={close}>Cancel</button><button className="aj-btn aj-btn-primary" type="submit"><Plus /> {mode === "opportunity" ? "Save opportunity" : "Create Business Case"}</button></div>
  </form></div>;
}
function Slider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) { return <label className="aj-project-slider"><span>{label}</span><input type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} /><output>{value}%</output></label>; }
