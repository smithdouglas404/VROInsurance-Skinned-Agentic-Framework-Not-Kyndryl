import { lazy, Suspense, type FormEvent, type MouseEvent as ReactMouseEvent, type ReactNode, useMemo, useState } from "react";
import { StakeholderCockpit } from "./StakeholderCockpit";
import { ProvidedValueRealizationScreens } from "./ProvidedValueRealizationScreens";
import {
  Activity, ArrowRight, ArrowUpRight, Bell, BookOpen, BrainCircuit, BriefcaseBusiness, Check,
  ChevronDown, ChevronRight, FileQuestion, GitBranch, Layers3,
  ListChecks, Plus, RotateCcw, Scale, ShieldCheck, Sparkles, Target, X,
} from "lucide-react";
import { SourceStreamCard, valuePropositionFor, type SourceStreamData } from "./_SourceStreamCard";
import { SourceCasePanel, SourceCaseWidget, type SourceCaseCardData } from "./_SourceCaseWidgets";
import { PortfolioValueOverview, type PortfolioValueProject } from "./_PortfolioValueOverview";
import { PmoWorkspace, type PmoProject } from "./_PmoWorkspace";
import { ActionInbox, type ApprovalWorkItem, type OversightEntry } from "./_ActionInbox";
import { KpiWorkspace, type KpiAssociation, type KpiAssociationRecord, type KpiMeasure } from "./KpiWorkspace";
import type { SkillUsageRecord } from "./_SkillCatalog";
const EccSkillsPreview = lazy(() => import("./EccSkillsPreview").then(module => ({ default: module.EccSkillsPreview })));
import { AgentChangeWorkflow, AgentOversightEvidence, AgentReviewControls, type AgentDemoFinding } from "./_AgentChangeWorkflow";
import { createJourneyKpis, initialJourneyCatalog } from "./_JourneyRegisters";
import { LifecycleFlow, OutcomePathChart, RollupInspector, StreamLineage, ValueAgentReview, type HomeLifecycleStage, type ValueJourneyProject } from "./ValueRealizationLayers";
import { ValueDriverTree } from "./ValueDriverTree";
import "./_journey.css";
import "./ConnectedJourney.css";

type View = "home" | "opportunities" | "business-cases" | "case" | "projects" | "project" | "stream" | "segment" | "skills" | "pmo" | "action-inbox" | "agents" | "portfolio" | "ma" | "kpis" | "framework" | "inbox";
type Role = "Enterprise" | "Function / OE" | "Finance";
type Category = "Technology" | "Strategic growth" | "Segment operations" | "Capital improvement" | "Regulatory";
type Accounting = "CapEx" | "OpEx" | "Mixed" | "Not classified";
type CaseStatus = "Draft" | "Executive review" | "Funding review" | "Funding returned" | "Funding rejected" | "Rejected" | "Approved";
type CaseTab = "Overview" | "Investment" | "Go / No-Go" | "Stakeholders" | "Pipeline" | "AI Insights" | "AIOps" | "Skills & controls" | "Executive review" | "CFO funding review";
type Question = { id: string; text: string; control: string };
type SkillStage = "Opportunity assessment" | "Business Case review" | "Project delivery";
type Criterion = { label: string; score: number | null; evidence: string; weight?: number; passThreshold?: number };
type PipelinePhase = { id: string; phase: string; plannedStart: string; plannedEnd: string; confidence: number | null; milestoneDetail: string; dependencies: string[]; resourceConflicts: string[]; riskFactors: string[] };
type CaseRecommendation = { id: string; type: "improvement" | "risk" | "opportunity"; text: string; rationale: string; impact: string };
type AIOpsCitation = { id: string; label: string; detail: string };
type DORAAIOps = {
  operationalRiskScore: number; verdict: "proceed" | "re-evaluate" | "redesign"; sev1: number; sev2: number;
  blockedGateRate: number; sloBreaches: number; drivers: string[]; selectionCitations: AIOpsCitation[];
  tightestHeadroom: number; feasibility: "feasible" | "tight" | "infeasible"; headroomRationale: string;
  predictedCapacity: number; affectedServices: { id: string; name: string; tier: string; status: string | null; headroom: number; detail: string }[];
};
type CaseSnapshot = {
  name: string; category: Category; segment: string; stream: string; accounting: Accounting; investment: number; capex: number; opex: number; investmentLabel?: string; costBreakdownLabel?: string;
  roi: number | null; npv: number | null; irr: number | null; payback: number | null; risk: string; focalValue: string;
  whyNow: string; targetOutcome: string; operatingMeasure: string; measureToBenefit: string; alternatives: string; assumptions: string;
  strategicAlignment: string; evidence: string; dependencies: string; regulatoryImpact: string; goNoGoCriteria: Criterion[];
  skillAnswers: Record<string, string>; skills: { id: string; name: string; version: string }[]; pipelineSchedule?: PipelinePhase[];
};
type CaseHistoryEvent = { id: number; timestamp: string; stage: "Stakeholder" | "Executive" | "CFO"; action: string; reviewerName: string; reviewerRole: string; comment: string; caseVersion: number; snapshot?: CaseSnapshot; source?: "Reference screenshot" | "Local prototype input"; fundingAmount?: number; pipelineDate?: string };
type Opportunity = {
  id: string; name: string; description: string; category: Category; segment: string; stream: string;
  technology: boolean; personalData: boolean; accounting: Accounting; risk: string; investment: number;
  sponsor: string; owner: string; strategicAlignment: string; governanceStage: string;
  benefitCategories: string[]; capex: number; opex: number; goNoGoCriteria: Criterion[];
  evidence: string; stakeholderFeedback: string; milestones: string[]; recommendations: string[];
  regulatoryImpact: string; dependencies: string; status: "Assessment" | "HOLD" | "GO" | "NO-GO";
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
  focalValue?: string; whyNow?: string; targetOutcome?: string; operatingMeasure?: string;
  measureToBenefit?: string; alternatives?: string; assumptions?: string;
  caseHistory?: CaseHistoryEvent[]; approvedFunding?: number; indicativePipelineDate?: string;
  investmentLabel?: string; costBreakdownLabel?: string; pipelineSchedule?: PipelinePhase[]; aiRecommendations?: CaseRecommendation[];
  rescopeOf?: string;
};
const snapshotFor = (c: BusinessCase): CaseSnapshot => ({
  name: c.name, category: c.category, segment: c.segment, stream: c.stream, accounting: c.accounting, investment: c.investment, capex: c.capex, opex: c.opex, investmentLabel: c.investmentLabel, costBreakdownLabel: c.costBreakdownLabel,
  roi: c.roi, npv: c.npv, irr: c.irr, payback: c.payback, risk: c.risk, focalValue: c.focalValue ?? "", whyNow: c.whyNow ?? "",
  targetOutcome: c.targetOutcome ?? "", operatingMeasure: c.operatingMeasure ?? "", measureToBenefit: c.measureToBenefit ?? "",
  alternatives: c.alternatives ?? "", assumptions: c.assumptions ?? "", strategicAlignment: c.strategicAlignment, evidence: c.evidence,
  dependencies: c.dependencies, regulatoryImpact: c.regulatoryImpact, goNoGoCriteria: c.goNoGoCriteria.map(criteria => ({ ...criteria })),
  skillAnswers: { ...(c.skillAnswers ?? {}) }, skills: matchingSkills(c, "Business Case review").map(skill => ({ id: skill.id, name: skill.name, version: skill.version })),
  pipelineSchedule: c.pipelineSchedule?.map(phase => ({ ...phase, dependencies: [...phase.dependencies], resourceConflicts: [...phase.resourceConflicts], riskFactors: [...phase.riskFactors] })),
});
type ProjectMeasure = { id: string; objective: string; keyResult: string; kpi: string; baseline: number; target: number; current: number; unit: string; owner: string };
type ProjectAction = { id: string; name: string; owner: string; due: string; state: string };
type Project = PmoProject & { caseId: string; measures: ProjectMeasure[]; actions: ProjectAction[]; approvedBudget?: number; pipelineDate?: string };
type Notice = { id: number; title: string; recordId: string; recordType: "Opportunity" | "Business case" | "Project" | "Skill" | "KPI"; status: "Sent" | "Waiting" | "Completed"; detail: string };
type Intake = Pick<Opportunity, "name" | "description" | "category" | "segment" | "stream" | "technology" | "personalData" | "accounting" | "risk" | "investment" | "sponsor" | "owner" | "strategicAlignment" | "capex" | "opex" | "regulatoryImpact" | "dependencies">;

const POLICY_ID = "bc-policy";
const POLICY_PROJECT = "pr-policy";
const initialCriteria = (): Criterion[] => [
  { label: "Strategic alignment", score: 82, weight: 40, evidence: "Supports the customer service simplification objective." },
  { label: "Value and affordability", score: 76, weight: 35, evidence: "Investment and capacity bridge reviewed against annual operating volume." },
  { label: "Delivery and control readiness", score: 71, weight: 25, evidence: "Underwriting escalation and human review remain in scope." },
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
const skillFingerprint = (r: { name: string; description: string; category: Category; segment: string; stream: string; technology: boolean; personalData: boolean; accounting: Accounting; risk?: string; investment?: number; strategicAlignment?: string; dependencies?: string; regulatoryImpact?: string; answers?: Record<string, string>; evidence?: string; stakeholderFeedback?: string; goNoGoCriteria?: Criterion[]; benefitCategories?: string[]; capex?: number; opex?: number; roi?: number | null; npv?: number | null; irr?: number | null; payback?: number | null; annualCash?: number | null; benefitType?: string; milestones?: string[]; recommendations?: string[]; focalValue?: string; whyNow?: string; targetOutcome?: string; operatingMeasure?: string; measureToBenefit?: string; alternatives?: string; assumptions?: string; pipelineSchedule?: PipelinePhase[]; aiRecommendations?: CaseRecommendation[] }, stage: SkillStage = "Opportunity assessment") => JSON.stringify([
  stage,
  r.name, r.description, r.category, r.segment, r.stream, r.technology, r.personalData, r.accounting,
  r.risk, r.investment, r.strategicAlignment, r.dependencies, r.regulatoryImpact, r.evidence,
  r.stakeholderFeedback, r.goNoGoCriteria, r.benefitCategories, r.capex, r.opex, r.roi, r.npv,
  r.irr, r.payback, r.annualCash, r.benefitType, r.milestones, r.recommendations,
  r.focalValue, r.whyNow, r.targetOutcome, r.operatingMeasure, r.measureToBenefit, r.alternatives, r.assumptions, r.pipelineSchedule, r.aiRecommendations, r.answers ?? {},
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
const goNoGoSummary = (criteria: Criterion[]) => {
  const scored = criteria.filter(c => c.score !== null);
  const totalWeight = scored.reduce((sum, c) => sum + (c.weight ?? 1), 0);
  return {
    met: scored.filter(c => (c.score ?? 0) >= (c.passThreshold ?? 70)).length,
    total: criteria.length,
    weighted: scored.length ? Math.round(scored.reduce((sum, c) => sum + (c.score ?? 0) * (c.weight ?? 1), 0) / totalWeight) : null,
  };
};
const stakeholderReviewRoles = [
  { label: "Finance reviewer", domain: "Finance", prompt: "Review finance acceptance evidence at the next delivery checkpoint." },
  { label: "Operations reviewer", domain: "Operations", prompt: "Review operations acceptance evidence at the next delivery checkpoint." },
  { label: "Risk & compliance reviewer", domain: "Risk", prompt: "Review risk and compliance acceptance evidence at the next delivery checkpoint." },
];
const pendingStakeholderReviews = (item: BusinessCase) => {
  if (!["Draft", "Executive review", "Funding review"].includes(item.status)) return [];
  const decisions = (item.caseHistory ?? []).filter(event => event.stage === "Stakeholder");
  return stakeholderReviewRoles.filter(role => !decisions.some(event => event.reviewerRole.toLowerCase().includes(role.domain.toLowerCase())));
};
const localTimestamp = () => new Date().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const money = (value: number | null) => value === null ? "—" : value >= 1_000_000 ? `€${(value / 1_000_000).toFixed(2).replace(/0$/, "").replace(/\.$/, "")}M` : `€${Math.round(value / 1000)}K`;
const investmentText = (c: BusinessCase) => c.investmentLabel || money(c.investment);
const valueModel = (c: BusinessCase, adoption = 100, conversion = 60) => {
  if (c.id !== POLICY_ID) return null;
  const self = 1_800_000 * adoption / 100, assist = 1_530_000 * adoption / 100, run = 360_000 * adoption / 100;
  const capacity = self + assist - run;
  return { self, assist, run, capacity, cash: capacity * conversion / 100, payback: capacity * conversion > 0 ? c.investment / (capacity * conversion / 100) * 12 : 0 };
};
const blankIntake = (): Intake => ({
  name: "", description: "", category: "Segment operations", segment: "Property & Casualty", stream: "Property-Casualty Claims-to-Settlement",
  technology: false, personalData: false, accounting: "OpEx", risk: "Medium", investment: 300000, sponsor: "", owner: "",
  strategicAlignment: "", capex: 0, opex: 300000, regulatoryImpact: "", dependencies: "",
});
const policyCase: BusinessCase = {
  id: POLICY_ID, name: "Policy Amendment Automation", description: "Streamline selected policy servicing journeys while retaining underwriting review for material coverage changes.",
  category: "Segment operations", segment: "Commercial & Specialty", stream: "Policy servicing", technology: true, personalData: true,
  accounting: "Mixed", status: "Approved", risk: "Medium", investment: 640000, roi: 178, npv: 4_260_000, irr: 38, payback: 4.3,
  sponsor: "Elena Fischer", owner: "Marcus Weber", strategicAlignment: "Simplify customer servicing with controlled human review.",
  governanceStage: "Previously accepted baseline · v3", benefitCategories: ["Capacity released", "Customer turnaround"], capex: 420000, opex: 220000,
  goNoGoCriteria: initialCriteria(), evidence: "Annual contact and handling assumptions · operating model review", stakeholderFeedback: "Underwriting retains escalation authority for material changes.",
  milestones: ["Define scope", "Baseline operating measures", "Plan conversion actions", "Track capacity", "Realize and validate"],
  recommendations: ["Keep workforce roster reset linked to the capacity plan.", "Review privacy controls for personal-data processing."],
  regulatoryImpact: "Personal-data assessment applies to in-scope policy records.", dependencies: "Works-council consultation; workforce and vendor capacity actions.",
  annualCash: 1_782_000, benefitType: "Capacity converted to cash", approvalNote: "Previously accepted baseline; named reviewer and prior decision history not carried into this prototype.", projectId: POLICY_PROJECT, version: 3,
};
type DeliverySeed = {
  id: string; name: string; stream: string; divisionName: string; status: string; budget: number; budgetConsumedPct: number; predictability: number;
  okrAchievementPct: number; wipItems: number; portfolioVelocity: number; cycleTimeDays: number;
  flowEfficiencyPct: number; throughputPerWeek: number; strategicRoiPct: number; deliverySuccessPct: number;
  owner: string; leadTimeHours: number; deploymentsPerWeek: number; changeFailureRatePct: number; restoreTimeHours: number;
  category: Category;
};
const deliverySeeds: DeliverySeed[] = [
  { id: "climate-esg", name: "Western & Southern ESG & Compliance Modernization", stream: "Climate & Resilience Risk Platform", divisionName: "Western & Southern Europe", status: "Planning", budget: 50_000_000, budgetConsumedPct: 0, predictability: 68, okrAchievementPct: 30, wipItems: 45, portfolioVelocity: 150, cycleTimeDays: 22, flowEfficiencyPct: 42, throughputPerWeek: 10, strategicRoiPct: 16, deliverySuccessPct: 42, owner: "ESG & Compliance Office", leadTimeHours: 72, deploymentsPerWeek: 1, changeFailureRatePct: 12, restoreTimeHours: 8, category: "Regulatory" },
  { id: "climate-ai-ops", name: "Western & Southern AI-Powered Operations", stream: "Climate & Resilience Risk Platform", divisionName: "Western & Southern Europe", status: "On Track", budget: 35_000_000, budgetConsumedPct: 37, predictability: 73, okrAchievementPct: 44, wipItems: 50, portfolioVelocity: 190, cycleTimeDays: 18, flowEfficiencyPct: 48, throughputPerWeek: 14, strategicRoiPct: 22, deliverySuccessPct: 54, owner: "Operations Transformation", leadTimeHours: 48, deploymentsPerWeek: 3, changeFailureRatePct: 8, restoreTimeHours: 4, category: "Technology" },
  { id: "climate-cloud", name: "Western & Southern Cloud Modernization", stream: "Climate & Resilience Risk Platform", divisionName: "Western & Southern Europe", status: "On Track", budget: 28_000_000, budgetConsumedPct: 37, predictability: 77, okrAchievementPct: 50, wipItems: 40, portfolioVelocity: 180, cycleTimeDays: 16, flowEfficiencyPct: 52, throughputPerWeek: 16, strategicRoiPct: 20, deliverySuccessPct: 60, owner: "Cloud Platform Office", leadTimeHours: 36, deploymentsPerWeek: 4, changeFailureRatePct: 6, restoreTimeHours: 3, category: "Technology" },
  { id: "climate-alerts", name: "Climate adaptation customer prevention alerts", stream: "Climate & Resilience Risk Platform", divisionName: "Allianz Direct", status: "On Track", budget: 15_000_000, budgetConsumedPct: 37, predictability: 82, okrAchievementPct: 62, wipItems: 35, portfolioVelocity: 170, cycleTimeDays: 14, flowEfficiencyPct: 55, throughputPerWeek: 18, strategicRoiPct: 25, deliverySuccessPct: 68, owner: "Customer Risk Prevention", leadTimeHours: 32, deploymentsPerWeek: 3, changeFailureRatePct: 5, restoreTimeHours: 2, category: "Strategic growth" },
  { id: "climate-catastrophe", name: "Catastrophe claims surge case routing", stream: "Climate & Resilience Risk Platform", divisionName: "Property-Casualty", status: "Critical", budget: 22_000_000, budgetConsumedPct: 63, predictability: 55, okrAchievementPct: 28, wipItems: 55, portfolioVelocity: 145, cycleTimeDays: 31, flowEfficiencyPct: 34, throughputPerWeek: 9, strategicRoiPct: 14, deliverySuccessPct: 38, owner: "Catastrophe Claims Operations", leadTimeHours: 96, deploymentsPerWeek: 1, changeFailureRatePct: 18, restoreTimeHours: 16, category: "Technology" },
  { id: "climate-partner-handoff", name: "Partner protection distribution-to-servicing handoff", stream: "Climate & Resilience Risk Platform", divisionName: "Allianz Partners", status: "Planning", budget: 18_000_000, budgetConsumedPct: 0, predictability: 70, okrAchievementPct: 48, wipItems: 28, portfolioVelocity: 170, cycleTimeDays: 20, flowEfficiencyPct: 44, throughputPerWeek: 12, strategicRoiPct: 19, deliverySuccessPct: 45, owner: "Partner Distribution & Servicing", leadTimeHours: 60, deploymentsPerWeek: 2, changeFailureRatePct: 9, restoreTimeHours: 6, category: "Segment operations" },
  { id: "climate-direct-renewal", name: "Allianz Direct policy self-service and renewal handoff", stream: "Climate & Resilience Risk Platform", divisionName: "Allianz Direct", status: "At Risk", budget: 12_500_000, budgetConsumedPct: 48, predictability: 72.7, okrAchievementPct: 53, wipItems: 40, portfolioVelocity: 164, cycleTimeDays: 19, flowEfficiencyPct: 47, throughputPerWeek: 13, strategicRoiPct: 18, deliverySuccessPct: 52, owner: "Direct Service Operations", leadTimeHours: 54, deploymentsPerWeek: 2, changeFailureRatePct: 11, restoreTimeHours: 7, category: "Segment operations" },
  { id: "claims-modernization", name: "P&C Claims Platform Modernization", stream: "Property-Casualty Claims-to-Settlement", divisionName: "Property-Casualty", status: "On Track", budget: 42_000_000, budgetConsumedPct: 37, predictability: 70, okrAchievementPct: 40, wipItems: 38, portfolioVelocity: 155, cycleTimeDays: 12, flowEfficiencyPct: 41, throughputPerWeek: 12, strategicRoiPct: 12, deliverySuccessPct: 55, owner: "Claims Platform Office", leadTimeHours: 64, deploymentsPerWeek: 2, changeFailureRatePct: 10, restoreTimeHours: 6, category: "Technology" },
  { id: "claims-digital-intake", name: "Digital First Notice of Loss and Intake", stream: "Property-Casualty Claims-to-Settlement", divisionName: "Property-Casualty", status: "On Track", budget: 31_500_000, budgetConsumedPct: 37, predictability: 76, okrAchievementPct: 46, wipItems: 34, portfolioVelocity: 162, cycleTimeDays: 14, flowEfficiencyPct: 44, throughputPerWeek: 15, strategicRoiPct: 18, deliverySuccessPct: 40, owner: "Claims Intake Services", leadTimeHours: 40, deploymentsPerWeek: 3, changeFailureRatePct: 8, restoreTimeHours: 4, category: "Technology" },
  { id: "claims-assignment", name: "Adjuster Assignment and Severity Routing", stream: "Property-Casualty Claims-to-Settlement", divisionName: "Property-Casualty", status: "At Risk", budget: 26_000_000, budgetConsumedPct: 48, predictability: 82, okrAchievementPct: 55, wipItems: 42, portfolioVelocity: 175, cycleTimeDays: 16, flowEfficiencyPct: 53, throughputPerWeek: 14, strategicRoiPct: 25, deliverySuccessPct: 60, owner: "Claims Operations", leadTimeHours: 52, deploymentsPerWeek: 2, changeFailureRatePct: 12, restoreTimeHours: 8, category: "Segment operations" },
  { id: "claims-settlement", name: "Settlement Journey and Payment Controls", stream: "Property-Casualty Claims-to-Settlement", divisionName: "Property-Casualty", status: "Planning", budget: 22_100_000, budgetConsumedPct: 0, predictability: 68, okrAchievementPct: 38, wipItems: 37, portfolioVelocity: 148, cycleTimeDays: 18, flowEfficiencyPct: 38, throughputPerWeek: 16, strategicRoiPct: 16, deliverySuccessPct: 38, owner: "Claims Settlement Office", leadTimeHours: 72, deploymentsPerWeek: 1, changeFailureRatePct: 14, restoreTimeHours: 10, category: "Capital improvement" },
  { id: "claims-provider", name: "Repair Network and Provider Handoff", stream: "Property-Casualty Claims-to-Settlement", divisionName: "Property-Casualty", status: "Critical", budget: 18_000_000, budgetConsumedPct: 63, predictability: 74, okrAchievementPct: 49, wipItems: 45, portfolioVelocity: 160, cycleTimeDays: 20, flowEfficiencyPct: 51, throughputPerWeek: 13, strategicRoiPct: 20, deliverySuccessPct: 44, owner: "Claims Partner Network", leadTimeHours: 38, deploymentsPerWeek: 2, changeFailureRatePct: 16, restoreTimeHours: 12, category: "Segment operations" },
  { id: "claims-analytics", name: "Claims Outcomes and Recovery Analytics", stream: "Property-Casualty Claims-to-Settlement", divisionName: "Property-Casualty", status: "On Track", budget: 21_000_000, budgetConsumedPct: 37, predictability: 75.8, okrAchievementPct: 47, wipItems: 47, portfolioVelocity: 158, cycleTimeDays: 16, flowEfficiencyPct: 49, throughputPerWeek: 15, strategicRoiPct: 23, deliverySuccessPct: 39, owner: "Claims Analytics Office", leadTimeHours: 84, deploymentsPerWeek: 1, changeFailureRatePct: 9, restoreTimeHours: 5, category: "Technology" },
];
const deliveryCases: BusinessCase[] = deliverySeeds.map(seed => {
  const id = `bc-${seed.id}`;
  const opportunityId = seed.id === "climate-alerts" ? "opp-climate-alerts" : undefined;
  return {
    id, opportunityId, name: seed.name, description: `Local portfolio baseline for ${seed.name}; detailed historical approvals are not represented in this prototype.`,
    category: seed.category, segment: "Property & Casualty", stream: seed.stream, technology: seed.category === "Technology", personalData: false,
    accounting: "Not classified", status: "Approved", risk: seed.status === "Critical" || seed.status === "At Risk" ? "High" : "Medium",
    investment: seed.budget, roi: null, npv: null, irr: null, payback: null, sponsor: "Property-Casualty portfolio sponsor", owner: seed.owner,
    strategicAlignment: "Portfolio reference baseline · not revalidated", governanceStage: "Previously accepted baseline · history not carried forward",
    benefitCategories: ["Service outcome", "Operational resilience"], capex: 0, opex: 0, goNoGoCriteria: [], evidence: "Local project record; detailed investment evidence not supplied.",
    stakeholderFeedback: "", milestones: ["Plan", "Deliver", "Measure"], recommendations: [], regulatoryImpact: "", dependencies: "",
    annualCash: null, benefitType: "Service and operational outcomes", approvalNote: "Existing local baseline only. No named historical sign-off, funding decision or realized benefit is fabricated.",
    projectId: `pr-${seed.id}`, version: 1, focalValue: `Improve ${seed.stream === "Climate & Resilience Risk Platform" ? "climate resilience and customer protection" : "claims handling and settlement outcomes"}.`,
    targetOutcome: "Outcome measures require local project validation.", operatingMeasure: "Project-level measures are recorded as explicit local sample inputs.",
  };
});
const deliveryProjects: Project[] = deliverySeeds.map(seed => ({
  id: `pr-${seed.id}`, caseId: `bc-${seed.id}`, name: seed.name, segment: "Property & Casualty", stream: seed.stream, owner: seed.owner,
  delivery: seed.status, completion: "Planning baseline · date not supplied", divisionName: seed.divisionName,
  budget: seed.budget, budgetConsumedPct: seed.budgetConsumedPct,
  predictability: seed.predictability, okrAchievementPct: seed.okrAchievementPct, wipItems: seed.wipItems, portfolioVelocity: seed.portfolioVelocity,
  cycleTimeDays: seed.cycleTimeDays, flowEfficiencyPct: seed.flowEfficiencyPct, throughputPerWeek: seed.throughputPerWeek,
  strategicRoiPct: seed.strategicRoiPct, deliverySuccessPct: seed.deliverySuccessPct,
  dora: { deploymentsPerWeek: seed.deploymentsPerWeek, leadTimeHours: seed.leadTimeHours, changeFailureRatePct: seed.changeFailureRatePct, restoreTimeHours: seed.restoreTimeHours },
  measures: [], actions: [],
}));
const deliveryOpportunities: Opportunity[] = [{
  id: "opp-climate-alerts", name: "Climate adaptation customer prevention alerts", description: "Historical linked intake baseline; named GO reviewer or decision history was not supplied.",
  category: "Strategic growth", segment: "Property & Casualty", stream: "Climate & Resilience Risk Platform", technology: true, personalData: false,
  accounting: "Not classified", risk: "Medium", investment: 15_000_000, sponsor: "Property-Casualty portfolio sponsor", owner: "Customer Risk Prevention",
  strategicAlignment: "Portfolio reference baseline · not revalidated", governanceStage: "GO baseline · reviewer identity not carried forward",
  benefitCategories: ["Prevention", "Climate resilience"], capex: 0, opex: 0, goNoGoCriteria: [], evidence: "No historical intake evidence supplied.",
  stakeholderFeedback: "", milestones: [], recommendations: [], regulatoryImpact: "", dependencies: "", status: "GO",
  note: "Existing lineage only; named historical sign-off and rationale were not supplied.", answers: {}, skillRunFingerprint: "", revision: 1,
  businessCaseId: "bc-climate-alerts",
}];
const initialCases: BusinessCase[] = [
  policyCase,
  { id: "bc-claims", name: "Claims intake triage", description: "Route property claims to the right adjuster sooner without changing settlement authority.", category: "Technology", segment: "Property & Casualty", stream: "Property-Casualty Claims-to-Settlement", technology: true, personalData: true, accounting: "OpEx", status: "Executive review", risk: "Medium", investment: 420000, roi: 64, npv: 860000, irr: 19, payback: 13.2, sponsor: "Nora Klein", owner: "Claims Operations", strategicAlignment: "Improve first-touch service and adjuster utilization.", governanceStage: "Executive review", benefitCategories: ["Cycle time", "Service quality"], capex: 80000, opex: 340000, goNoGoCriteria: initialCriteria(), evidence: "Claims queue baseline and adjuster feedback", stakeholderFeedback: "Liability claims excluded from the first release.", milestones: ["Baseline", "Pilot", "Review"], recommendations: ["Complete severity-routing test set."], regulatoryImpact: "Claims personal data; privacy review required.", dependencies: "Claims taxonomy alignment.", annualCash: null, benefitType: "Service quality and capacity", approvalNote: "", version: 2, focalValue: "Shorten claim assignment time while keeping adjuster authority unchanged.", whyNow: "Queue variability and manual handoffs are limiting first-touch service.", targetOutcome: "More claims routed to the right adjuster on first touch.", operatingMeasure: "Median assignment time by claim severity.", measureToBenefit: "Faster assignment improves service capacity; cash benefit remains unquantified until Finance validates.", alternatives: "Maintain current queue rules; add adjuster capacity; or pilot severity-based routing.", assumptions: "Existing claim taxonomy and queue integration remain available.", skillAnswers: { baseline: "Median assignment time by severity and channel; report monthly.", sponsor: "Claims service design lead owns queue policy.", economics: "€420K annualized plan; compare to current manual queue and added adjuster capacity.", architecture: "Integrate with current claims queue and identity controls.", privacy: "Claimant contact and incident details require privacy review.", underwriting: "Liability and high-severity cases remain human-assigned.", governance: "Business Case approval precedes CFO funding decision.", "financial-review": "ROI and NPV are planning estimates; cash benefit remains unquantified pending Finance." } },
  { id: "bc-broker", name: "Broker onboarding platform", description: "Improve broker onboarding completion and reduce avoidable handoffs.", category: "Technology", segment: "Commercial & Specialty", stream: "Digital distribution", technology: true, personalData: true, accounting: "CapEx", status: "Approved", risk: "Low", investment: 1_250_000, roi: 91, npv: 2_100_000, irr: 24, payback: 20, sponsor: "Jonas Richter", owner: "Distribution Platforms", strategicAlignment: "Grow digital partner distribution with a simpler onboarding path.", governanceStage: "Previously accepted baseline · v2", benefitCategories: ["Digital adoption", "Operating efficiency"], capex: 1_100_000, opex: 150000, goNoGoCriteria: initialCriteria(), evidence: "Broker journey research and channel forecast", stakeholderFeedback: "Regional onboarding teams requested phased migration.", milestones: ["Design", "Build", "Regional launch"], recommendations: ["Sequence rollout by broker cohort."], regulatoryImpact: "Personal-data assessment for broker and contact records.", dependencies: "Identity service and broker master data.", annualCash: 620000, benefitType: "Operating efficiency estimate", approvalNote: "Previously accepted baseline; named reviewer and prior decision history not carried into this prototype.", projectId: "pr-broker", version: 2 },
  { id: "bc-resilience", name: "Commercial property resilience", description: "Strengthen property risk engineering and resilience outcomes in exposed commercial portfolios.", category: "Strategic growth", segment: "Commercial & Specialty", stream: "Resilient underwriting", technology: false, personalData: false, accounting: "CapEx", status: "Draft", risk: "High", investment: 2_400_000, roi: null, npv: null, irr: null, payback: null, sponsor: "Marta Vogel", owner: "Property Risk Engineering", strategicAlignment: "Improve resilience and customer risk quality in priority markets.", governanceStage: "Define outcomes", benefitCategories: ["Risk resilience", "Customer protection"], capex: 2_400_000, opex: 0, goNoGoCriteria: [{ label: "Strategic alignment", score: 88, evidence: "Priority market risk strategy." }, { label: "Resilience outcome", score: 75, evidence: "Target measures in definition." }, { label: "Delivery readiness", score: null, evidence: "" }], evidence: "Exposure segmentation and engineering standards", stakeholderFeedback: "Regional teams requested outcome measures by market.", milestones: ["Define resilience outcome", "Baseline exposure", "Plan deployment"], recommendations: ["Set nonfinancial outcome measures before review."], regulatoryImpact: "No personal-data processing selected.", dependencies: "Regional underwriting participation.", annualCash: null, benefitType: "Nonfinancial resilience outcome", approvalNote: "", version: 1 },
  { id: "bc-ai-controls", name: "Human-led AI controls and role-based reskilling", description: "Propose controls, human accountability and role-based learning for the AI use cases described by Allianz; separate model evaluation from observed business outcomes.", category: "Technology", segment: "Corporate and Other", stream: "AI governance", technology: true, personalData: false, accounting: "Not classified", status: "Draft", risk: "Not assessed", investment: 0, investmentLabel: "Not specified in reference", roi: null, npv: null, irr: null, payback: null, sponsor: "Transformation delivery sponsor", owner: "Enterprise transformation", strategicAlignment: "90% planning signal · validate source and criteria", governanceStage: "Draft · outcome and investment detail pending", benefitCategories: ["Human accountability", "Role-based learning"], capex: 0, opex: 0, costBreakdownLabel: "Not provided in reference", goNoGoCriteria: [{ label: "Positive five-year investment return", score: 25, weight: 30, passThreshold: 75, evidence: "Five-year ROI of -60.8%; benefits of €4.07M against €10.4M cost." }, { label: "Payback within the delivery horizon", score: 20, weight: 20, passThreshold: 75, evidence: "Cash flows do not recover the investment within five years." }, { label: "Predictable delivery and acceptance", score: 80, weight: 20, passThreshold: 75, evidence: "Project status active; delivery predictability 80%." }, { label: "Delivery capacity and workflow readiness", score: 70, weight: 15, passThreshold: 75, evidence: "Flow efficiency 45%; 6 of 9 scope units delivered." }, { label: "Strategic alignment", score: 90, weight: 15, passThreshold: 75, evidence: "90% strategic alignment signal." }], evidence: "", stakeholderFeedback: "", milestones: ["Define human accountability", "Baseline role-based learning needs", "Separate model evaluation from outcomes"], recommendations: [], regulatoryImpact: "", dependencies: "", annualCash: null, benefitType: "Human accountability and role-based learning", approvalNote: "", focalValue: "Keep people accountable for AI-assisted decisions while reskilling affected roles.", whyNow: "The supplied reference calls for human accountability and role-based learning across Allianz AI use cases.", targetOutcome: "Controls and role-based learning plans defined by use case.", operatingMeasure: "Model evaluation and observed business outcomes reported separately.", measureToBenefit: "Controls and capability outcomes; cash realization not stated.", alternatives: "Define use-case guardrails first; stage role-based learning by affected teams.", assumptions: "Applicable AI use cases and role populations require sponsor confirmation.", version: 1 },
  { id: "bc-dora", name: "Digital Operational Resilience Act (DORA) Implementation", description: "Implementation of EU DORA requirements including focused review of third-party provider risks and digital resilience.", category: "Regulatory", segment: "Corporate and Other", stream: "Digital resilience", technology: true, personalData: false, accounting: "Not classified", status: "Rejected", risk: "High", investment: 0, investmentLabel: "Not specified in supplied reference", roi: null, npv: null, irr: null, payback: 22, sponsor: "Business Segment Leader", owner: "Corporate and Other", strategicAlignment: "43% planning signal", governanceStage: "Rejected · Investment Committee", benefitCategories: ["Digital resilience", "Regulatory compliance"], capex: 0, opex: 0, costBreakdownLabel: "Not provided in supplied reference", goNoGoCriteria: [{ label: "Strategic alignment", score: 43, weight: 100, evidence: "43% signal shown in supplied reference." }], evidence: "EU DORA obligations; third-party provider risk and digital resilience review.", stakeholderFeedback: "", milestones: ["Discovery & Business Case Validation", "Design, Architecture & Vendor Selection", "Build, Integration & Testing", "Rollout, Adoption & Benefits Tracking"], recommendations: ["Committee feedback requires tighter scope, a stronger ROI case, resolved resourcing, and risk mitigation before any resubmission."], regulatoryImpact: "EU Digital Operational Resilience Act (DORA) implementation.", dependencies: "Corporate and Other delivery capacity; third-party provider risk review.", annualCash: null, benefitType: "Digital resilience and regulatory compliance", focalValue: "Strengthen digital resilience and address third-party provider risk under DORA.", whyNow: "EU DORA implementation requires focused review of third-party provider risks and digital resilience.", targetOutcome: "DORA-aligned digital operational resilience.", operatingMeasure: "Delivery readiness and resilience measures to be defined.", measureToBenefit: "Regulatory and risk outcomes; ROI/payback are planning estimates, not realized outcomes.", alternatives: "Rescope against competing Corporate and Other priorities before resubmission.", assumptions: "Funding amount and detailed cost breakdown were not present in the supplied reference.", pipelineSchedule: [
    { id: "dora-phase-1", phase: "Discovery & Business Case Validation", plannedStart: "2024-01-01", plannedEnd: "2024-06-13", confidence: 90, milestoneDetail: "Phase title, dates and confidence are transcribed from the supplied reference; detailed milestones not included.", dependencies: [], resourceConflicts: [], riskFactors: [] },
    { id: "dora-phase-2", phase: "Design, Architecture & Vendor Selection", plannedStart: "2024-06-13", plannedEnd: "2025-03-14", confidence: 78, milestoneDetail: "Phase title, dates and confidence are transcribed from the supplied reference; detailed milestones not included.", dependencies: [], resourceConflicts: [], riskFactors: [] },
    { id: "dora-phase-3", phase: "Build, Integration & Testing", plannedStart: "2025-03-14", plannedEnd: "2026-05-26", confidence: 70, milestoneDetail: "Phase title, dates and confidence are transcribed from the supplied reference; detailed milestones not included.", dependencies: [], resourceConflicts: [], riskFactors: [] },
    { id: "dora-phase-4", phase: "Rollout, Adoption & Benefits Tracking", plannedStart: "2026-05-26", plannedEnd: "2026-12-31", confidence: 65, milestoneDetail: "Phase title, dates and confidence are transcribed from the supplied reference; detailed milestones not included.", dependencies: [], resourceConflicts: [], riskFactors: [] },
  ], aiRecommendations: [
    { id: "dora-rescope", type: "improvement", text: "Consider parallelising design and vendor selection to compress the timeline by 6–8 weeks.", rationale: "The Investment Committee rejected the current form; this is a rescope option, not delivery approval.", impact: "Schedule reduction; faster benefits realisation." },
    { id: "dora-capacity", type: "risk", text: "Resolve the resource conflict with other in-flight Corporate and Other initiatives before resubmission.", rationale: "A reviewer called for explicit prioritisation and named capacity resolution.", impact: "Mitigates execution risk and team burnout." },
    { id: "dora-synergy", type: "opportunity", text: "Validate cross-leverage of DORA capabilities for adjacent Corporate and Other initiatives.", rationale: "The reference describes a potential portfolio synergy; Finance should validate it before any new decision.", impact: "Potential 1.4–1.7× portfolio ROI uplift; hypothesis, not realized." },
  ], caseHistory: [
    { id: 9201, timestamp: "2026-09-28", stage: "Stakeholder", action: "Reject", reviewerName: "Oliver Bäte", reviewerRole: "CEO · Enterprise", comment: "Digital Operational Resilience Act (DORA) Implementation does not make the cut against competing Corporate and Other priorities this cycle. Not approving in current form — resubmit with tighter scope and a stronger ROI case.", caseVersion: 1, source: "Reference screenshot" },
    { id: 9202, timestamp: "2026-09-27", stage: "Stakeholder", action: "Reject", reviewerName: "Claire-Marie Coste-Lepoutre", reviewerRole: "CFO · Enterprise", comment: "Financial case does not clear the hurdle — payback of 22 months with unproven benefits. Cannot support capital allocation as presented.", caseVersion: 1, source: "Reference screenshot" },
    { id: 9203, timestamp: "2026-09-26", stage: "Stakeholder", action: "Reject", reviewerName: "Chief Risk Officer", reviewerRole: "CRO · Enterprise", comment: "Risk exposure is outside appetite — unresolved compliance and delivery risks. Recommend rejection pending a full mitigation plan.", caseVersion: 1, source: "Reference screenshot" },
    { id: 9204, timestamp: "2026-09-29", stage: "Stakeholder", action: "Defer", reviewerName: "Business Segment Leader", reviewerRole: "Business Segment Leader · Corporate and Other", comment: "Supportive of the intent, but Corporate and Other cannot commit delivery capacity this cycle. Defer until resourcing and scope are resolved.", caseVersion: 1, source: "Reference screenshot" },
  ], approvalNote: "", version: 1 },
  ...deliveryCases,
];
const initialProjects: Project[] = [
  { id: POLICY_PROJECT, caseId: POLICY_ID, name: policyCase.name, segment: policyCase.segment, stream: policyCase.stream, owner: policyCase.owner, delivery: "Measure & extend", completion: "30 Nov 2026",
    measures: [{ id: "pm-policy-1", objective: "Improve policy service capacity", keyResult: "Raise digital self-service share", kpi: "Digital self-service share", baseline: 41, target: 55, current: 46, unit: "%", owner: "Marcus Weber" }, { id: "pm-policy-2", objective: "Shorten endorsement service cycle", keyResult: "Reduce elapsed time", kpi: "Endorsement turnaround", baseline: 2.8, target: 2.0, current: 2.5, unit: "days", owner: "Elena Fischer" }],
    actions: [{ id: "act-roster", name: "Workforce roster reset", owner: "R. Meier", due: "2026-09-30", state: "Open" }, { id: "act-vendor", name: "Vendor seat-band renegotiation", owner: "L. Novak", due: "2026-10-15", state: "Open" }, { id: "act-council", name: "Works-council consultation", owner: "A. Bauer", due: "2026-09-12", state: "Waiting" }] },
  { id: "pr-broker", caseId: "bc-broker", name: "Broker onboarding platform", segment: "Commercial & Specialty", stream: "Digital distribution", owner: "Distribution Platforms", delivery: "Regional rollout", completion: "31 Mar 2027",
    measures: [{ id: "pm-broker-1", objective: "Improve broker activation", keyResult: "Increase completed digital onboarding", kpi: "Onboarding completion", baseline: 62, target: 78, current: 69, unit: "%", owner: "Distribution Platforms" }],
    actions: [{ id: "act-broker", name: "Regional cohort readiness", owner: "J. Richter", due: "2026-10-28", state: "In progress" }] },
  ...deliveryProjects,
];
const seedOpportunities: Opportunity[] = [
  { id: "opp-claims", name: "Claims intake triage", description: "Improve first-touch routing for property claims with adjuster oversight.", category: "Technology", segment: "Property & Casualty", stream: "Property-Casualty Claims-to-Settlement", technology: true, personalData: true, accounting: "OpEx", risk: "Medium", investment: 420000, sponsor: "Nora Klein", owner: "Claims Operations", strategicAlignment: "Improve first-touch service and adjuster utilization.", governanceStage: "Discovery", benefitCategories: ["Cycle time", "Service quality"], capex: 80000, opex: 340000, goNoGoCriteria: initialCriteria(), evidence: "Claims queue baseline and adjuster feedback", stakeholderFeedback: "Liability claims excluded from the first release.", milestones: ["Baseline", "Pilot", "Review"], recommendations: ["Complete severity-routing test set."], regulatoryImpact: "Claims personal data; privacy review required.", dependencies: "Claims taxonomy alignment.", status: "Assessment", note: "", answers: { baseline: "Median assignment time by severity and channel.", sponsor: "Claims service design lead owns queue policy.", economics: "OpEx estimate includes classification and routing support.", architecture: "Integrate with current claims queue and identity controls.", privacy: "Claimant contact and incident details require privacy review." }, skillRunFingerprint: "", revision: 2 },
  { id: "opp-no-go", name: "Automated property coverage approval", description: "Explore automated approval of high-impact coverage increases.", category: "Technology", segment: "Property & Casualty", stream: "Policy servicing", technology: true, personalData: true, accounting: "Mixed", risk: "High", investment: 780000, sponsor: "Elena Fischer", owner: "Underwriting Operations", strategicAlignment: "Reduce service time while protecting underwriting authority.", governanceStage: "NO-GO retained", benefitCategories: ["Cycle time"], capex: 500000, opex: 280000, goNoGoCriteria: initialCriteria(), evidence: "Scope review", stakeholderFeedback: "Human underwriting authority must remain explicit.", milestones: ["Scope", "Review"], recommendations: ["Retain manual underwriting gate."], regulatoryImpact: "Personal-data review applies.", dependencies: "Underwriting controls.", status: "NO-GO", note: "Automated approval scope exceeds delegated authority.", answers: {}, skillRunFingerprint: "", revision: 1 },
  ...deliveryOpportunities,
];
const streamSeeds = ["Climate & Resilience Risk Platform", "Property-Casualty Claims-to-Settlement", "Policy servicing", "Claims cycle", "Digital distribution", "Resilient underwriting", "Technology foundations", "AI governance", "Digital resilience"];
const doraAIOps: DORAAIOps = {
  operationalRiskScore: 60, verdict: "re-evaluate", sev1: 1, sev2: 0, blockedGateRate: .5, sloBreaches: 1,
  drivers: ["1 Sev-1 incident on linked services in last 90d", "50% deploy-gate block rate", "1 service currently breaching SLO"],
  selectionCitations: [
    { id: "dora-audit-incident", label: "DORA Audit Service · supplied reference", detail: "Reference panel cites a Sev-1 incident on DORA Audit Service. This local example is not connected to incident telemetry." },
    { id: "dora-deploy-gate", label: "Deploy gate · blocked · supplied reference", detail: "Reference panel cites a 50% deploy-gate block rate. Blocked gate evidence is a review signal, not an authorization decision." },
  ],
  tightestHeadroom: .06, feasibility: "infeasible", headroomRationale: "DORA Audit Service (tier-2) at 6% headroom against SLO.",
  predictedCapacity: 1.3,
  affectedServices: [
    { id: "dora-audit", name: "DORA Audit Service", tier: "tier-2", status: "down", headroom: .06, detail: "6% SLO headroom; supplied reference marks the service down." },
    { id: "india-jv", name: "India JV Connector", tier: "tier-3", status: null, headroom: .35, detail: "35% SLO headroom in supplied reference; service status not stated." },
    { id: "data-lake", name: "Data Lake Enterprise", tier: "tier-2", status: null, headroom: .45, detail: "45% SLO headroom in supplied reference; service status not stated." },
    { id: "ml-registry", name: "ML Model Registry", tier: "tier-3", status: null, headroom: .48, detail: "48% SLO headroom in supplied reference; service status not stated." },
    { id: "monitoring-stack", name: "Monitoring & Observability Stack", tier: "tier-3", status: null, headroom: .48, detail: "48% SLO headroom in supplied reference; service status not stated." },
  ],
};

function ConnectedJourneyPrototype() {
  const [opportunities, setOpportunities] = useState(seedOpportunities);
  const [businessCases, setBusinessCases] = useState(initialCases);
  const [projects, setProjects] = useState<Project[]>(() => initialProjects.map(p => ({
    ...p,
    budget: p.budget ?? p.approvedBudget ?? initialCases.find(c => c.id === p.caseId)?.investment,
  })));
  const [kpiRegister, setKpiRegister] = useState<KpiMeasure[]>(() => createJourneyKpis(initialProjects, initialCases));
  const [catalog, setCatalog] = useState(initialJourneyCatalog);
  const [journeyAnchor, setJourneyAnchor] = useState<{ kind: "Opportunity" | "Business case" | "Project"; id: string } | null>(null);
  const [view, setView] = useState<View>("home");
  const [role, setRole] = useState<Role>("Enterprise");
  const [selectedOpportunityId, selectOpportunityId] = useState("opp-claims");
  const [selectedCaseId, selectCaseId] = useState(POLICY_ID);
  const [selectedProjectId, selectProjectId] = useState(POLICY_PROJECT);
  const setSelectedOpportunityId = (id: string) => { selectOpportunityId(id); setJourneyAnchor({ kind: "Opportunity", id }); };
  const setSelectedCaseId = (id: string) => { selectCaseId(id); setJourneyAnchor({ kind: "Business case", id }); };
  const setSelectedProjectId = (id: string) => { selectProjectId(id); setJourneyAnchor({ kind: "Project", id }); };
  const [streamFilter, setStreamFilter] = useState("Policy servicing");
  const [intakeMode, setIntakeMode] = useState<"opportunity" | "business-case" | null>(null);
  const [intake, setIntake] = useState<Intake>(blankIntake());
  const [decisionNote, setDecisionNote] = useState("");
  const [notices, setNotices] = useState<Notice[]>([]);
  const [agentFindings, setAgentFindings] = useState<AgentDemoFinding[]>([]);
  const [toast, setToast] = useState("");
  const [scenario, setScenario] = useState<{ adoption: number; conversion: number } | null>(null);
  const [ask, setAsk] = useState("");
  const [askAnswer, setAskAnswer] = useState("");
  const [lens, setLens] = useState<"Value" | "Delivery">("Value");
  const [caseTab, setCaseTab] = useState<CaseTab>("Overview");
  const [skillDraft, setSkillDraft] = useState("Ask for operating facts, alternatives, expected outcomes and accountable owners. Keep proposed assumptions editable.");
  const [skillRevision, setSkillRevision] = useState(false);
  const [skillAdoptedCase, setSkillAdoptedCase] = useState<string | null>(null);
  const [routineRecord, setRoutineRecord] = useState<string | null>(null);
  const [traceMetric, setTraceMetric] = useState<"annual" | "roi" | "targets" | null>(null);

  const opportunity = opportunities.find(o => o.id === selectedOpportunityId) ?? opportunities[0]!;
  const businessCase = businessCases.find(c => c.id === selectedCaseId) ?? businessCases[0]!;
  const project = projects.find(p => p.id === selectedProjectId) ?? projects[0]!;
  const streams = useMemo(() => [...new Set([...streamSeeds.slice(0, 2), ...businessCases.map(c => c.stream), ...opportunities.map(o => o.stream)])], [businessCases, opportunities]);
  const filteredCases = businessCases.filter(c => c.stream === streamFilter);
  const filteredProjects = projects.filter(p => p.stream === streamFilter);
  const filteredOpportunities = opportunities.filter(o => o.stream === streamFilter);
  const totals = {
    forecast: businessCases.filter(c => c.status === "Approved" && c.projectId).reduce((sum, c) => sum + (c.annualCash ?? 0), 0),
    investment: businessCases.filter(c => c.status !== "Approved").reduce((sum, c) => sum + c.investment, 0),
    projectCount: projects.length,
    caseCount: businessCases.length,
    opportunityCount: opportunities.length,
    cashCaseCount: businessCases.filter(c => c.status === "Approved" && c.projectId && c.annualCash !== null).length,
  };
  const selectedOpportunityQuestions = questionsFor(opportunity, "Opportunity assessment");
  const currentSkillFingerprint = skillFingerprint(opportunity);
  const selectedSkills = matchingSkills(opportunity);
  const skillRunFresh = opportunity.skillRunFingerprint === currentSkillFingerprint;
  const selectedProjectCase = businessCases.find(c => c.id === project.caseId);
  const selectedProjectValue = selectedProjectCase ? valueModel(selectedProjectCase, scenario?.adoption ?? 100, scenario?.conversion ?? 60) : null;
  const anchor = view === "opportunities" ? { kind: "Opportunity", id: opportunity.id }
    : view === "case" ? { kind: "Business case", id: businessCase.id }
    : view === "project" ? { kind: "Project", id: project.id } : journeyAnchor;
  const anchorOpportunity = anchor?.kind === "Opportunity" ? opportunities.find(o => o.id === anchor.id) : undefined;
  const anchorProject = anchor?.kind === "Project" ? projects.find(p => p.id === anchor.id) : undefined;
  const contextCase = anchor?.kind === "Business case" ? businessCases.find(c => c.id === anchor.id)
    : anchorProject ? businessCases.find(c => c.id === anchorProject.caseId)
      : anchorOpportunity ? businessCases.find(c => c.id === anchorOpportunity.businessCaseId || c.opportunityId === anchorOpportunity.id) : undefined;
  const contextOpportunity = anchorOpportunity ?? opportunities.find(o => o.id === contextCase?.opportunityId);
  const contextProject = anchorProject ?? projects.find(p => p.caseId === contextCase?.id);
  const contextRecord = contextProject ?? contextCase ?? contextOpportunity;
  const kpiAssociations: KpiAssociationRecord[] = [
    ...[...new Set([...projects.map(p => p.segment), ...businessCases.map(c => c.segment), ...opportunities.map(o => o.segment)])].map(segment => ({ id: `segment:${segment}`, name: segment, kind: "Segment" as const, segment })),
    ...projects.map(p => ({ id: p.id, name: p.name, kind: "Project" as const, segment: p.segment, stream: p.stream })),
    ...businessCases.map(c => ({ id: c.id, name: c.name, kind: "Business Case" as const, segment: c.segment, stream: c.stream })),
    ...opportunities.map(o => ({ id: o.id, name: o.name, kind: "Opportunity" as const, segment: o.segment, stream: o.stream })),
  ];
  const skillUsage: SkillUsageRecord[] = [
    ...opportunities.map(o => ({ id: o.id, name: o.name, recordType: "Opportunity" as const, segment: o.segment, stage: "Opportunity assessment", status: o.status, skillIds: matchingSkills(o).map(s => s.id) })),
    ...businessCases.map(c => ({ id: c.id, name: c.name, recordType: "Business case" as const, segment: c.segment, stage: "Business Case review", status: c.status, skillIds: matchingSkills(c, "Business Case review").map(s => s.id) })),
    ...projects.flatMap(p => {
      const c = businessCases.find(item => item.id === p.caseId);
      return c ? [{ id: p.id, name: p.name, recordType: "Project" as const, segment: p.segment, stage: "Project delivery", status: p.delivery, skillIds: matchingSkills(c, "Project delivery").map(s => s.id) }] : [];
    }),
  ];
  const contextKpis = kpiRegister.filter(k => [
    { kind: "Project", id: contextProject?.id }, { kind: "Business Case", id: contextCase?.id }, { kind: "Opportunity", id: contextOpportunity?.id },
  ].some(r => r.id && ((k.scope === r.kind && k.scopeId === r.id) || k.associations?.some(a => a.kind === r.kind && a.id === r.id))));
  const showToast = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2800); };
  const notify = (title: string, recordId: string, recordType: Notice["recordType"], status: Notice["status"], detail: string) =>
    setNotices(prev => [{ id: prev.length ? prev[0].id + 1 : Date.now(), title, recordId, recordType, status, detail }, ...prev]);
  const commitProjectMeasureChange = (projectId: string, measureId: string, nextValue: number, source: "Random scenario event" | "Submitted project measure") => {
    const currentProject = projects.find(record => record.id === projectId);
    const currentMeasure = currentProject?.measures.find(record => record.id === measureId);
    if (!currentProject || !currentMeasure || currentMeasure.target === currentMeasure.baseline) {
      showToast("Select a linked project measure with a distinct, saved baseline and target.");
      return false;
    }
    const span = Math.abs(currentMeasure.target - currentMeasure.baseline);
    if (!Number.isFinite(nextValue) || nextValue === currentMeasure.current) {
      showToast("Submit a finite reading that differs from the current saved project measure.");
      return false;
    }
    const progress = (value: number) => ((value - currentMeasure.baseline) / (currentMeasure.target - currentMeasure.baseline)) * 100;
    const beforeProgress = progress(currentMeasure.current);
    const afterProgress = progress(nextValue);
    const changePoints = afterProgress - beforeProgress;
    const material = Math.abs(changePoints) >= 8;
    const linkedCase = businessCases.find(record => record.id === currentProject.caseId);
    const id = Date.now();
    const beforeText = `${currentMeasure.current}${currentMeasure.unit}`;
    const afterText = `${nextValue}${currentMeasure.unit}`;
    const agents: AgentDemoFinding["agents"] = material ? [
      {
        name: "Value Measurement Agent",
        reads: "Saved project KPI, measure owner, baseline and target.",
        finding: `${currentMeasure.kpi} moved ${changePoints < 0 ? "away from" : "toward"} the approved outcome: target progress changed ${beforeProgress.toFixed(1)}% → ${afterProgress.toFixed(1)}% (${changePoints > 0 ? "+" : ""}${changePoints.toFixed(1)} percentage points).`,
        rule: "Value Realization Contract v1.0 · committed outcome shift ≥8 percentage points.",
      },
      {
        name: "Delivery Risk Agent",
        reads: "The same committed change, linked case risk and current project delivery state.",
        finding: `Linked Business Case risk: ${linkedCase?.risk ?? "not supplied"} · delivery: ${currentProject.delivery} · accountable project owner: ${currentMeasure.owner || currentProject.owner}. ${linkedCase ? "Finance-validated benefit is not changed." : "Case context is missing; no case-based conclusion is made."}`,
        rule: "Value Realization Contract v1.0 · downstream project-context check.",
      },
    ] : [];
    const finding: AgentDemoFinding = {
      id, projectId, projectName: currentProject.name, projectOwner: currentMeasure.owner || currentProject.owner,
      measureId, measureName: currentMeasure.kpi, unit: currentMeasure.unit,
      baseline: currentMeasure.baseline, target: currentMeasure.target,
      before: currentMeasure.current, after: nextValue, progressBefore: beforeProgress, progressAfter: afterProgress,
      source, changePoints, createdAt: localTimestamp(), agents, material,
      insight: material
        ? `${currentMeasure.kpi} changed from ${beforeText} to ${afterText}; measured target progress moved ${beforeProgress.toFixed(1)}% → ${afterProgress.toFixed(1)}%. The commitment crossed the 8-point review threshold. This remains an operating observation, not booked or Finance-validated value.`
        : `${currentMeasure.kpi} changed from ${beforeText} to ${afterText}. The committed reading recalculates the portfolio view; its ${Math.abs(changePoints).toFixed(1)}-point move stayed below the 8-point analysis threshold. No agent recommendation or human action was created.`,
      recommendation: changePoints < 0
        ? `Ask ${currentMeasure.owner || currentProject.owner} to verify the source reading, explain the decline and return with a recovery action. Keep the approved baseline, target and Finance-validated benefits unchanged.`
        : `Ask ${currentMeasure.owner || currentProject.owner} to verify the source reading and its cause before treating the improvement as attributable or realized value.`,
      status: material ? "Awaiting human review" : "Observed",
    };
    setProjects(previous => previous.map(projectRecord => projectRecord.id === projectId ? {
      ...projectRecord,
      measures: projectRecord.measures.map(measure => measure.id === measureId ? { ...measure, current: nextValue } : measure),
    } : projectRecord));
    setKpiRegister(previous => previous.map(record => record.id === `kpi:${projectId}:${measureId}` ? { ...record, current: nextValue } : record));
    setAgentFindings(previous => [
      finding,
      ...previous.map(existing => existing.status === "Awaiting human review" && existing.projectId === projectId && existing.measureId === measureId
        ? { ...existing, status: "Superseded" as const, reviewerNote: `Superseded by a newer ${source === "Random scenario event" ? "scenario" : "submitted"} reading for the same project measure. No stale approval is permitted.` }
        : existing),
    ]);
    if (material) {
      notify("Agent finding · human review required", projectId, "Project", "Waiting", `${finding.projectName} · ${currentMeasure.kpi} · ${Math.abs(changePoints).toFixed(1)}-point outcome shift · proposed follow-up awaits review.`);
      showToast("The committed measure recalculated. Value and delivery checks created a traceable human-review item.");
    } else {
      showToast("The measure recalculated. The change was below materiality; no agent analysis or review was triggered.");
    }
    return true;
  };
  const simulateProjectMeasureChange = (projectId: string, measureId: string) => {
    const projectRecord = projects.find(record => record.id === projectId);
    const measure = projectRecord?.measures.find(record => record.id === measureId);
    if (!measure || measure.target === measure.baseline) {
      showToast("Select a linked project measure with a distinct, saved baseline and target.");
      return;
    }
    const span = Math.abs(measure.target - measure.baseline);
    const min = Math.min(measure.target, measure.baseline) - span * .2;
    const max = Math.max(measure.target, measure.baseline) + span * .2;
    const direction = Math.random() < .5 ? -1 : 1;
    const fraction = .08 + Math.random() * .12;
    let nextValue = Number(Math.min(max, Math.max(min, measure.current + direction * span * fraction)).toFixed(2));
    if (nextValue === measure.current) nextValue = Number(Math.min(max, Math.max(min, measure.current - direction * span * fraction)).toFixed(2));
    if (nextValue !== measure.current) commitProjectMeasureChange(projectId, measureId, nextValue, "Random scenario event");
    else showToast("The selected measure has reached its scenario boundary. Restore its starting reading to try another event.");
  };
  const submitProjectMeasure = (projectId: string, measureId: string, value: number) => commitProjectMeasureChange(projectId, measureId, value, "Submitted project measure");
  const decideAgentFinding = (findingId: number, decision: "Approved" | "Rejected", note: string) => {
    const finding = agentFindings.find(record => record.id === findingId);
    if (!finding || finding.status !== "Awaiting human review") {
      showToast("A pending agent proposal and a human rationale of at least eight characters are required.");
      return;
    }
    const currentProject = projects.find(record => record.id === finding.projectId);
    const currentMeasure = currentProject?.measures.find(record => record.id === finding.measureId);
    if (!currentProject || !currentMeasure || currentMeasure.current !== finding.after || currentMeasure.baseline !== finding.baseline || currentMeasure.target !== finding.target) {
      const reason = "The linked measure, baseline or target changed after this proposal. Review closed as superseded; no stale decision was applied.";
      setAgentFindings(previous => previous.map(record => record.id === findingId ? { ...record, status: "Superseded", reviewerNote: reason } : record));
      notify("Agent proposal superseded · record changed", finding.projectId, "Project", "Completed", `${finding.projectName} · ${finding.measureName} · ${reason}`);
      showToast(reason);
      return;
    }
    if (note.trim().length < 8) {
      showToast("Add a human decision rationale of at least eight characters.");
      return;
    }
    if (decision === "Approved") {
      const followUp = {
        id: `agent-follow-up-${finding.id}`,
        name: `Investigate ${finding.measureName} · ${finding.before} → ${finding.after}${finding.unit}`,
        owner: finding.projectOwner,
        due: "Owner to confirm",
        state: "Open",
      };
      patchProject(currentProject.id, {
        actions: currentProject.actions.some(action => action.id === followUp.id)
          ? currentProject.actions
          : [...currentProject.actions, followUp],
      });
    }
    setAgentFindings(previous => previous.map(record => record.id === findingId ? { ...record, status: decision, reviewerNote: note.trim() } : record));
    notify(
      decision === "Approved" ? "Human approved · project follow-up created" : "Human rejected · no project action applied",
      finding.projectId,
      "Project",
      "Completed",
      `${finding.projectName} · ${finding.measureName} · ${decision} · ${note.trim()}${decision === "Approved" ? " · The observed KPI and approved value baseline remain unchanged." : " · Observed KPI remains unchanged; proposed follow-up was not applied."}`,
    );
    showToast(decision === "Approved" ? "Follow-up added to the linked project; the KPI reading and approved baseline were not overwritten." : "Rejection recorded. No action was created and the observed measure remains visible.");
  };
  const restoreScenarioReadings = () => {
    const firstReading = new Map<string, number>();
    [...agentFindings].reverse().forEach(finding => {
      const key = `${finding.projectId}::${finding.measureId}`;
      if (!firstReading.has(key)) firstReading.set(key, finding.before);
    });
    if (!firstReading.size) return;
    setProjects(previous => previous.map(projectRecord => ({
      ...projectRecord,
      measures: projectRecord.measures.map(measure => {
        const original = firstReading.get(`${projectRecord.id}::${measure.id}`);
        return original === undefined ? measure : { ...measure, current: original };
      }),
    })));
    setKpiRegister(previous => previous.map(record => {
      const key = `${record.projectId ?? ""}::${record.id.startsWith("kpi:") ? record.id.split(":").slice(2).join(":") : ""}`;
      const current = firstReading.get(key);
      return current === undefined ? record : { ...record, current };
    }));
    setAgentFindings(previous => previous.map(finding => finding.status === "Awaiting human review" ? {
      ...finding,
      status: "Superseded",
      reviewerNote: "The simulation readings were reset. This earlier proposal was closed; it cannot be approved against the restored measurement.",
    } : finding));
    const projectId = agentFindings.at(-1)?.projectId;
    if (projectId) notify("Scenario readings restored", projectId, "Project", "Completed", "Restored the first pre-simulation observation. Agent reviews, human decisions and project actions remain in history.");
    showToast("Starting KPI readings restored. The review and audit trail remain available.");
  };
  const patchOpportunity = (id: string, change: Partial<Opportunity>) =>
    setOpportunities(prev => prev.map(o => o.id === id ? { ...o, ...change, revision: o.revision + 1 } : o));
  const patchCase = (id: string, change: Partial<BusinessCase>) => {
    const current = businessCases.find(c => c.id === id);
    const materialKeys: (keyof BusinessCase)[] = [
      "name", "description", "category", "segment", "stream", "technology", "personalData", "accounting",
      "risk", "investment", "roi", "npv", "irr", "payback", "sponsor", "owner", "strategicAlignment",
      "benefitCategories", "capex", "opex", "goNoGoCriteria", "evidence", "stakeholderFeedback",
      "milestones", "recommendations", "regulatoryImpact", "dependencies", "annualCash", "benefitType", "skillAnswers",
      "focalValue", "whyNow", "targetOutcome", "operatingMeasure", "measureToBenefit", "alternatives", "assumptions",
      "pipelineSchedule", "aiRecommendations", "investmentLabel", "costBreakdownLabel",
    ];
    const materialEdit = Object.keys(change).some(key => materialKeys.includes(key as keyof BusinessCase));
    const reopenExecutive = Boolean(materialEdit && current && (
      current.status === "Approved" || current.caseHistory?.some(event => event.stage === "Executive" && event.action.startsWith("Approve"))
    ));
    setBusinessCases(prev => prev.map(c => c.id === id ? {
      ...c,
      ...change,
      ...(reopenExecutive ? { status: "Executive review" as CaseStatus, governanceStage: "Executive re-review · material edit", approvedFunding: undefined, indicativePipelineDate: undefined } : {}),
      version: c.version + 1,
    } : c));
    if (current?.projectId) setProjects(prev => prev.map(p => p.caseId === id ? {
      ...p,
      name: change.name ?? p.name,
      segment: change.segment ?? p.segment,
      stream: change.stream ?? p.stream,
      owner: change.owner ?? p.owner,
      ...(reopenExecutive ? { approvedBudget: undefined, pipelineDate: undefined, delivery: "Funding re-review required" } : {}),
    } : p));
  };
  const patchProject = (id: string, change: Partial<Project>) => setProjects(prev => prev.map(p => p.id === id ? { ...p, ...change } : p));
  const openOpportunity = (id: string) => { setSelectedOpportunityId(id); setView("opportunities"); setDecisionNote(""); };
  const openBusinessCase = (id: string, tab: CaseTab = "Overview") => { setSelectedCaseId(id); setCaseTab(tab); setDecisionNote(""); setView("case"); };
  const createRescopeDraft = (id: string) => {
    const source = businessCases.find(c => c.id === id);
    if (!source || source.status !== "Rejected") return;
    const draftId = `rescope-${Date.now()}`;
    const draft: BusinessCase = {
      ...source, id: draftId, status: "Draft", governanceStage: "Rescope draft · source rejection retained",
      opportunityId: undefined, projectId: undefined, rescopeOf: source.id, caseHistory: [],
      approvedFunding: undefined, indicativePipelineDate: undefined, approvalNote: "", version: 1, skillRunFingerprint: "",
    };
    setBusinessCases(prev => [draft, ...prev]);
    notify("Rescope draft created", draft.id, "Business case", "Waiting", `Source rejection remains on ${source.name}. No decision history or project was copied.`);
    setSelectedCaseId(draft.id); setCaseTab("Overview"); setView("case");
    showToast("A separate rescope draft is ready. The source rejection remains unchanged; assessment and all three gates must be completed again.");
  };
  const openProject = (id: string) => { setSelectedProjectId(id); setScenario(null); setAsk(""); setAskAnswer(""); setView("project"); };
  const approvalWorkItems: ApprovalWorkItem[] = [
    ...opportunities.filter(record => record.status === "Assessment" || record.status === "HOLD").map(record => {
      const questions = questionsFor(record);
      const unanswered = questions.filter(question => !record.answers[question.id]?.trim()).length;
      const currentRun = record.skillRunFingerprint === skillFingerprint(record);
      const reason = record.status === "HOLD"
        ? record.note || "Information requested; the Opportunity remains on hold."
        : "Intake assessment is awaiting the existing GO / NO-GO decision.";
      return {
        id: `opportunity-${record.id}`, title: record.name, recordType: "Opportunity" as const, status: record.status,
        routeLabel: "Opportunity assessment", reason,
        context: `${record.segment} · ${record.stream} · ${unanswered} applicable answers missing · Skills ${currentRun ? "current" : "reassessment required"}`,
        open: () => openOpportunity(record.id),
      };
    }),
    ...businessCases.filter(record => ["Executive review", "Funding review", "Funding returned"].includes(record.status)).map(record => {
      const criteriaIncomplete = record.goNoGoCriteria.filter(criteria => criteria.score === null || !criteria.evidence.trim()).length;
      const questions = questionsFor(record, "Business Case review");
      const unanswered = questions.filter(question => !record.skillAnswers?.[question.id]?.trim()).length;
      const skillsFresh = record.skillRunFingerprint === caseSkillFingerprint(record);
      const lastExecutive = [...(record.caseHistory ?? [])].reverse().find(event => event.stage === "Executive");
      const lastFunding = [...(record.caseHistory ?? [])].reverse().find(event => event.stage === "CFO");
      const isFunding = record.status === "Funding review";
      const returned = record.status === "Funding returned";
      const reason = isFunding
        ? `Executive review is recorded${lastExecutive?.comment ? `: ${lastExecutive.comment}` : " without a comment"}; funding confirmation is pending.`
        : returned
          ? `Funding was returned for Executive follow-up${lastFunding?.comment ? `: ${lastFunding.comment}` : "."}`
          : "Executive review is waiting. The existing case screen shows the current criteria, controls, evidence and any readiness gaps.";
      const context = `${record.segment} · ${record.stream} · ${criteriaIncomplete} incomplete criteria · ${unanswered} unanswered Skills questions · Skills ${skillsFresh ? "reassessed" : "need reassessment"}`;
      return {
        id: `case-${record.id}`, title: record.name, recordType: "Business Case" as const, status: record.status,
        routeLabel: isFunding ? "CFO funding review" : "Executive review", reason, context,
        open: () => openBusinessCase(record.id, isFunding ? "CFO funding review" : "Executive review"),
      };
    }),
  ];
  const oversightItems: OversightEntry[] = [
    ...businessCases.flatMap(record => (record.caseHistory ?? []).map(event => ({
      id: `history-${record.id}-${event.id}`, title: `${event.stage} · ${event.action}`, recordType: "Business Case" as const,
      status: record.status, source: event.source === "Reference screenshot" ? "Reference screenshot · not authenticated" : event.source ?? "Local record history",
      timestamp: event.timestamp, detail: `${record.name} · ${event.reviewerRole}${event.comment ? ` · ${event.comment}` : " · No comment recorded."}`,
      open: () => openBusinessCase(record.id, event.stage === "CFO" ? "CFO funding review" : event.stage === "Stakeholder" ? "Stakeholders" : "Executive review"),
    }))),
    ...opportunities.filter(record => record.status === "GO" || record.status === "NO-GO" || record.status === "HOLD").map(record => ({
      id: `opportunity-state-${record.id}`, title: `Current Opportunity state · ${record.status}`, recordType: "Opportunity" as const,
      status: record.status, source: "Current record snapshot · no event timestamp supplied", detail: `${record.name} · ${record.governanceStage}${record.note ? ` · ${record.note}` : ""}`,
      open: () => openOpportunity(record.id),
    })),
    ...agentFindings.map(finding => ({
      id: `agent-${finding.id}`,
      title: `${finding.projectName} · ${finding.measureName}`,
      recordType: "Project" as const,
      status: finding.status,
      source: `Local rule-guided preview · ${finding.agents[0]?.rule ?? "below materiality threshold"}`,
      timestamp: finding.createdAt,
      detail: `${finding.source} · ${finding.insight}${finding.reviewerNote ? ` · ${finding.status}: ${finding.reviewerNote}` : ""}`,
      evidencePanel: <AgentOversightEvidence finding={finding} onOpenProject={openProject} />,
      open: () => openProject(finding.projectId),
    })),
  ];
  const combinedApprovalItems: ApprovalWorkItem[] = [
    ...approvalWorkItems,
    ...agentFindings.filter(finding => finding.status === "Awaiting human review").map(finding => ({
      id: `agent-review-${finding.id}`,
      title: `${finding.projectName} · ${finding.measureName}`,
      recordType: "Project" as const,
      status: finding.status,
      routeLabel: "Project measure recommendation",
      reason: finding.recommendation,
      context: `${finding.projectName} · ${finding.before}${finding.unit} → ${finding.after}${finding.unit} · owner ${finding.projectOwner} · baseline ${finding.baseline}${finding.unit} · target ${finding.target}${finding.unit}`,
      open: () => openProject(finding.projectId),
      reviewPanel: <AgentReviewControls finding={finding} onDecision={decideAgentFinding} onOpenProject={openProject} onOpenRules={() => nav("skills")} />,
    })),
  ];
  const pendingHumanActions = combinedApprovalItems.length;
  const makeQuestions = (r: Opportunity) => questionsFor(r);
  const refreshSkillRun = () => {
    const r = opportunities.find(o => o.id === selectedOpportunityId);
    if (!r) return;
    const fp = skillFingerprint(r);
    patchOpportunity(r.id, { skillRunFingerprint: fp });
    showToast(`Applicable Skills reassessed for ${r.segment} · ${matchingSkills(r).length} packages · local controls only.`);
  };
  const convertOpportunity = (decision: "GO" | "NO-GO" | "HOLD") => {
    const current = opportunities.find(o => o.id === selectedOpportunityId);
    if (!current) return;
    if (decisionNote.trim().length < 8) { showToast("Add a decision note (at least 8 characters) before recording GO / NO-GO."); return; }
    if (decision === "GO" && (!skillRunFresh || !makeQuestions(current).every(q => current.answers[q.id]?.trim()))) {
      showToast("Refresh Skills and complete every applicable question before GO.");
      return;
    }
    if (decision === "HOLD") {
      patchOpportunity(current.id, { status: "HOLD", note: decisionNote.trim(), governanceStage: "On hold · information requested" });
      notify("Opportunity held for information", current.id, "Opportunity", "Waiting", decisionNote.trim());
      showToast("Opportunity on hold. Requested information remains attached; no Business Case or project created.");
      setDecisionNote("");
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
      accounting: current.accounting, status: "Executive review", risk: current.risk, investment: current.investment,
      roi: null, npv: null, irr: null, payback: null, sponsor: current.sponsor, owner: current.owner,
      strategicAlignment: current.strategicAlignment, governanceStage: "Executive review", benefitCategories: current.benefitCategories,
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
        { label: "Strategic alignment", score: null, weight: 40, evidence: "" }, { label: "Value and affordability", score: null, weight: 35, evidence: "" }, { label: "Delivery and control readiness", score: null, weight: 25, evidence: "" },
      ], evidence: "", stakeholderFeedback: "", milestones: ["Define", "Baseline", "Plan", "Track", "Realize and validate"], recommendations: [], status: "Assessment", note: "", answers: {}, skillRunFingerprint: "", revision: 1 };
      setOpportunities(prev => [record, ...prev]); setSelectedOpportunityId(id); setView("opportunities");
      notify("Opportunity intake saved", id, "Opportunity", "Sent", `Sponsor ${record.sponsor} · local inbox only.`);
    } else {
      const id = `bc-direct-${Date.now()}`;
       const record: BusinessCase = { ...intake, id, description: intake.description, status: "Executive review", governanceStage: "Executive review", roi: null, npv: null, irr: null, payback: null, benefitCategories: [], goNoGoCriteria: [
        { label: "Strategic alignment", score: null, weight: 40, evidence: "" }, { label: "Value and affordability", score: null, weight: 35, evidence: "" }, { label: "Delivery and control readiness", score: null, weight: 25, evidence: "" },
      ], evidence: "", stakeholderFeedback: "", milestones: ["Define", "Baseline", "Plan", "Track", "Realize and validate"], recommendations: [], annualCash: null, benefitType: "To be defined", approvalNote: "", version: 1 };
      setBusinessCases(prev => [record, ...prev]); setSelectedCaseId(id); setCaseTab("Overview"); setView("case");
      notify("Direct Business Case created", id, "Business case", "Waiting", "Created without an originating opportunity.");
    }
    setIntakeMode(null); setIntake(blankIntake());
  };
  const submitExecutiveReview = () => {
    patchCase(businessCase.id, { status: "Executive review", governanceStage: "Executive review" });
    notify("Business Case submitted for Executive review", businessCase.id, "Business case", "Waiting", `Current case version v${businessCase.version}.`);
    showToast("Business Case is in Executive review. Funding approval remains a separate gate.");
  };
  const recordExecutiveDecision = (action: "approve" | "approve-comments" | "reject" | "reject-comments", reviewerName: string, reviewerRole: string) => {
    const current = businessCases.find(c => c.id === selectedCaseId);
    if (!current) return;
    if (current.status !== "Executive review") { showToast("Executive decisions are only available at the Executive review gate."); return; }
    if (!reviewerName.trim() || !reviewerRole.trim()) { showToast("Enter the local reviewer name and role; this preview does not authenticate identity."); return; }
    const needsComment = action === "approve-comments" || action === "reject-comments";
    if (needsComment && !decisionNote.trim()) { showToast("This decision option requires a comment."); return; }
    if (action.startsWith("approve")) {
      if (current.goNoGoCriteria.some(c => c.score === null || !c.evidence.trim())) {
        setCaseTab("Go / No-Go"); showToast("Complete all go/no-go scores and evidence before Executive approval."); return;
      }
      const questions = questionsFor(current, "Business Case review");
      if (current.skillRunFingerprint !== caseSkillFingerprint(current) || !questions.every(q => current.skillAnswers?.[q.id]?.trim())) {
        setCaseTab("Skills & controls"); showToast("Complete applicable Skills questions and reassess against the current case before Executive approval."); return;
      }
    }
    const approved = action.startsWith("approve");
    const outcome = action === "approve" ? "Approved for CFO review" : action === "approve-comments" ? "Approved with comments for CFO review" : action === "reject" ? "Rejected" : "Rejected with comments";
    const event: CaseHistoryEvent = { id: Date.now() + (current.caseHistory?.length ?? 0), timestamp: localTimestamp(), stage: "Executive", action: outcome, reviewerName: reviewerName.trim(), reviewerRole: reviewerRole.trim(), comment: decisionNote.trim(), caseVersion: current.version, snapshot: snapshotFor(current), source: "Local prototype input" };
    patchCase(current.id, { status: approved ? "Funding review" : "Rejected", governanceStage: approved ? "Executive approved · CFO funding review" : "Executive rejected", caseHistory: [...(current.caseHistory ?? []), event] });
    notify(approved ? "Executive approved · CFO funding review waiting" : "Executive rejected Business Case", current.id, "Business case", approved ? "Waiting" : "Completed", `${outcome} · v${current.version}${decisionNote.trim() ? ` · ${decisionNote.trim()}` : ""}`);
    setDecisionNote("");
    if (approved) setCaseTab("Executive review");
    showToast(approved ? "Executive decision recorded. No project was created; CFO funding review is next." : "Executive rejection recorded. The case remains tracked and no project was created.");
  };
  const recordCfoDecision = (action: "approve" | "return" | "reject", reviewerName: string, reviewerRole: string) => {
    const current = businessCases.find(c => c.id === selectedCaseId);
    if (!current) return;
    if (current.status !== "Funding review") { showToast("CFO decisions are only available after Executive approval of this case."); return; }
    if (!reviewerName.trim() || !reviewerRole.trim()) { showToast("Enter the local CFO reviewer name and role; this preview does not authenticate identity."); return; }
    if (action !== "approve" && !decisionNote.trim()) { showToast("Add a comment for a funding return or rejection."); return; }
    const fundingAmount = current.approvedFunding ?? current.investment;
    const pipelineDate = current.indicativePipelineDate ?? "";
    if (action === "approve" && (!(fundingAmount > 0) || !pipelineDate)) { showToast("Confirm a positive approved funding amount and indicative pipeline date."); return; }
    const event: CaseHistoryEvent = {
      id: Date.now() + (current.caseHistory?.length ?? 0), timestamp: localTimestamp(), stage: "CFO",
      action: action === "approve" ? "Funding approved" : action === "return" ? "Returned for Executive re-review" : "Funding rejected",
      reviewerName: reviewerName.trim(), reviewerRole: reviewerRole.trim(), comment: decisionNote.trim(), caseVersion: current.version, source: "Local prototype input",
      snapshot: snapshotFor(current),
      ...(action === "approve" ? { fundingAmount, pipelineDate } : {}),
    };
    const newHistory = [...(current.caseHistory ?? []), event];
    if (action === "return") {
      patchCase(current.id, { status: "Executive review", governanceStage: "CFO returned · Executive re-review required", caseHistory: newHistory });
      notify("CFO returned Business Case", current.id, "Business case", "Waiting", decisionNote.trim());
      setDecisionNote(""); setCaseTab("Executive review"); showToast("Returned with comments. The case is tracked for Executive re-review; no project was created."); return;
    }
    if (action === "reject") {
      patchCase(current.id, { status: "Funding rejected", governanceStage: "CFO funding rejected", caseHistory: newHistory });
      notify("CFO rejected funding", current.id, "Business case", "Completed", decisionNote.trim());
      setDecisionNote(""); showToast("Funding rejection recorded. No project was created."); return;
    }
    const projectId = current.projectId ?? `pr-${current.id}`;
    const projectRecord: Project = {
      id: projectId, caseId: current.id, name: current.name, segment: current.segment, stream: current.stream,
      owner: current.owner, delivery: "Plan delivery baseline", completion: "Set by project owner",
      measures: [], actions: [], approvedBudget: fundingAmount, pipelineDate,
    };
    setProjects(prev => prev.some(p => p.caseId === current.id)
      ? prev.map(p => p.caseId === current.id ? { ...p, name: current.name, segment: current.segment, stream: current.stream, owner: current.owner, approvedBudget: fundingAmount, pipelineDate } : p)
      : [projectRecord, ...prev]);
    patchCase(current.id, { status: "Approved", governanceStage: "CFO funding approved · project linked", caseHistory: newHistory, approvedFunding: fundingAmount, indicativePipelineDate: pipelineDate, projectId });
    notify("CFO funding approved · project linked", current.id, "Business case", "Completed", `${money(fundingAmount)} · indicative pipeline ${pipelineDate} · v${current.version}`);
    notify("Project linked", projectId, "Project", "Completed", `Linked to ${current.name} · ${current.segment} · ${current.stream} · ${money(fundingAmount)}`);
    setDecisionNote(""); setSelectedProjectId(projectId); setView("project");
    showToast("CFO funding approved. Exactly one project is linked with its funding amount and pipeline date.");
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
  const nav = (next: View) => { setView(next); setAskAnswer(""); if (next === "home") setJourneyAnchor(null); };
  const openAssociation = (association: KpiAssociation) => {
    if (association.kind === "Project") openProject(association.id);
    else if (association.kind === "Business Case") openBusinessCase(association.id);
    else if (association.kind === "Opportunity") openOpportunity(association.id);
    else nav(association.kind === "Segment" ? "segment" : "home");
  };
  const pageNames: Record<View, string> = { home: "Value overview", "action-inbox": "Action Inbox", opportunities: "Opportunities", "business-cases": "Business cases", case: businessCase?.name ?? "Business case", projects: "Projects", project: project?.name ?? "Project", stream: streamFilter, segment: "Segments", skills: "Skills library", pmo: "PMO Agent", agents: "Value Agents", portfolio: "Portfolio", ma: "M&A", kpis: "KPIs", framework: "VRO Framework", inbox: "Notification Center" };
  const flowSteps: { id: View; step: string; title: string; detail: string; active: boolean; count: number | null }[] = [
    { id: "home", step: "01", title: "Portfolio", detail: "returns & targets", active: view === "home" || view === "stream", count: null },
    { id: "opportunities", step: "02", title: "Opportunity", detail: "intake & GO / NO-GO", active: view === "opportunities", count: totals.opportunityCount },
    { id: "business-cases", step: "03", title: "Business Case", detail: "executive & funding gate", active: view === "business-cases" || view === "case", count: totals.caseCount },
    { id: "projects", step: "04", title: "Project", detail: "segment & delivery", active: view === "projects" || view === "project" || view === "pmo", count: totals.projectCount },
    { id: "kpis", step: "05", title: "Value proof", detail: "streams & project KPIs", active: view === "kpis", count: kpiRegister.length },
    { id: "skills", step: "06", title: "Governance", detail: "skills & agent controls", active: view === "skills" || view === "agents", count: null },
  ];
  const openWorkspace = (next: View, event: ReactMouseEvent<HTMLButtonElement>) => {
    nav(next);
    event.currentTarget.closest("details")?.removeAttribute("open");
  };

  return <div className="allianz-journey">
    <div className="aj-shell">
      <aside className="aj-primary-nav" aria-label="Value office navigation">
        <button className="aj-primary-nav__brand" type="button" onClick={() => nav("home")}>
          <span className="aj-primary-nav__mark">V</span>
          <span>Value office<small>Enterprise portfolio</small></span>
        </button>
        <div className="aj-primary-nav__group">
          <span className="aj-primary-nav__label">Portfolio</span>
          <button type="button" className={view === "home" || view === "stream" ? "is-active" : ""} onClick={() => nav("home")}><Target /> Value overview</button>
          <button type="button" className={view === "opportunities" ? "is-active" : ""} onClick={() => nav("opportunities")}><Sparkles /> Opportunities <i>{totals.opportunityCount}</i></button>
          <button type="button" className={view === "business-cases" || view === "case" ? "is-active" : ""} onClick={() => nav("business-cases")}><BriefcaseBusiness /> Investment cases <i>{totals.caseCount}</i></button>
          <button type="button" className={view === "projects" || view === "project" ? "is-active" : ""} onClick={() => nav("projects")}><Layers3 /> Projects <i>{totals.projectCount}</i></button>
        </div>
        <div className="aj-primary-nav__group">
          <span className="aj-primary-nav__label">Value delivery</span>
          <button type="button" className={view === "kpis" ? "is-active" : ""} onClick={() => nav("kpis")}><Activity /> KPIs & outcomes</button>
          <button type="button" className={view === "pmo" ? "is-active" : ""} onClick={() => nav("pmo")}><ListChecks /> PMO Agent</button>
          <button type="button" className={view === "action-inbox" ? "is-active" : ""} onClick={() => nav("action-inbox")}><ShieldCheck /> Action Inbox <i>{pendingHumanActions}</i></button>
        </div>
        <div className="aj-primary-nav__group">
          <span className="aj-primary-nav__label">Governance</span>
          <button type="button" className={view === "skills" ? "is-active" : ""} onClick={() => nav("skills")}><BookOpen /> Skills Library</button>
          <button type="button" className={view === "agents" ? "is-active" : ""} onClick={() => nav("agents")}><BrainCircuit /> Agent oversight</button>
          <button type="button" className={view === "segment" ? "is-active" : ""} onClick={() => nav("segment")}><Target /> Business segments</button>
          <button type="button" className={view === "portfolio" ? "is-active" : ""} onClick={() => nav("portfolio")}><BriefcaseBusiness /> Portfolio inventory</button>
          <button type="button" className={view === "ma" ? "is-active" : ""} onClick={() => nav("ma")}><Scale /> M&amp;A</button>
          <button type="button" className={view === "framework" ? "is-active" : ""} onClick={() => nav("framework")}><BookOpen /> VRO framework</button>
          <button type="button" className={view === "inbox" ? "is-active" : ""} onClick={() => nav("inbox")}><Bell /> Notifications <i>{notices.filter(item => item.status === "Waiting").length}</i></button>
        </div>
        <div className="aj-primary-nav__foot">Opportunity → Investment case → Project → value evidence</div>
      </aside>
      <div className="aj-main">
        <header className="aj-topbar">
          <button className="aj-cockpit-brand" type="button" onClick={() => nav("home")} aria-label="Allianz Value Office portfolio home">
            <img src="/__mockup/images/allianz-logo.svg" alt="" /><span>Allianz Value<small>Portfolio cockpit</small></span>
          </button>
          <div className="aj-crumb">Allianz Group <span>/</span> <strong>{pageNames[view]}</strong></div>
          <div className="aj-top-actions"><label className="sr-only" htmlFor="aj-role">View portfolio scope</label><select id="aj-role" className="aj-select" value={role} onChange={e => setRole(e.target.value as Role)} aria-label="View portfolio scope"><option>Enterprise</option><option>Function / OE</option><option>Finance</option></select><button className="aj-btn aj-inbox-cta" aria-label={`Open Action Inbox, ${pendingHumanActions} items requiring review`} onClick={() => nav("action-inbox")}><ShieldCheck /><span>Action Inbox</span><b>{pendingHumanActions}</b></button></div>
        </header>
        <nav className="aj-workflow-nav" aria-label="Opportunity-to-value workflow">
          <div className="aj-workflow-path">
            {flowSteps.map((step, index) => <div className="aj-workflow-item" key={step.step}>
              <button type="button" className={step.active ? "aj-workflow-step is-active" : "aj-workflow-step"}
                aria-current={step.active ? "step" : undefined}
                aria-label={`${step.step} ${step.title}${step.count === null ? "" : `, ${step.count} records`}. ${step.detail}`}
                onClick={() => nav(step.id)}>
                <span className="aj-workflow-index">{step.step}</span>
                <span className="aj-workflow-label"><strong>{step.title}{step.count === null ? "" : <i>{step.count}</i>}</strong><small>{step.detail}</small></span>
              </button>
              {index < flowSteps.length - 1 && <ArrowRight className="aj-workflow-arrow" size={15} aria-hidden="true" />}
            </div>)}
          </div>
          <details className="aj-workspace-menu">
            <summary aria-label="Open related workspaces"><Layers3 size={16} /><span>More</span><ChevronDown size={13} /></summary>
            <div className="aj-workspace-menu-panel" role="group" aria-label="Related workspaces">
              <p>CONNECTED WORKSPACES</p>
              <button type="button" onClick={e => openWorkspace("pmo", e)}><Activity />PMO Agent</button>
              <button type="button" onClick={e => openWorkspace("agents", e)}><BrainCircuit />Value Agents</button>
              <button type="button" onClick={e => openWorkspace("segment", e)}><Target />Business Segments</button>
              <button type="button" onClick={e => openWorkspace("portfolio", e)}><BriefcaseBusiness />Portfolio inventory</button>
              <button type="button" onClick={e => openWorkspace("ma", e)}><Scale />M&amp;A</button>
              <button type="button" onClick={e => openWorkspace("framework", e)}><BookOpen />VRO Framework</button>
              <button type="button" onClick={e => openWorkspace("inbox", e)}><Bell />Notification Center<span>{notices.filter(n => n.status === "Waiting").length}</span></button>
            </div>
          </details>
        </nav>
        <main className="aj-page" key={view}>
          {view === "home" && <HomeDashboard
            streams={streams}
            cases={businessCases}
            projects={projects}
            opportunities={opportunities}
            catalog={catalog}
            totals={totals}
            pendingActions={pendingHumanActions}
            findings={agentFindings}
            openCase={openBusinessCase}
            openCaseInsights={id => openBusinessCase(id, "AI Insights")}
            openProject={openProject}
            openOpportunity={openOpportunity}
            openStream={name => { setStreamFilter(name); setView("stream"); }}
            openOpportunities={() => nav("opportunities")}
            openBusinessCases={() => nav("business-cases")}
            openProjects={() => nav("projects")}
            openKpis={() => nav("kpis")}
            openSkills={() => nav("skills")}
            openActionInbox={() => nav("action-inbox")}
            createOpportunity={() => { setIntake(blankIntake()); setIntakeMode("opportunity"); }}
            createBusinessCase={() => { setIntake(blankIntake()); setIntakeMode("business-case"); }}
            traceMetric={traceMetric}
            setTraceMetric={setTraceMetric}
          />}
          {contextRecord && <section className="aj-investment-context" aria-label="Connected investment journey">
            <div><span className="aj-label">Current investment</span><strong>{contextRecord.name}</strong></div>
            <div className="aj-context-path">
              {contextOpportunity ? <button className="aj-link" onClick={() => openOpportunity(contextOpportunity.id)}>Opportunity · {contextOpportunity.status}</button> : <span>Direct Business Case</span>}
              <ChevronRight size={12} />
              {contextCase ? <button className="aj-link" onClick={() => openBusinessCase(contextCase.id)}>Business Case · {contextCase.status}</button> : <span>Awaiting intake GO</span>}
              <ChevronRight size={12} />
              {contextProject ? <button className="aj-link" onClick={() => openProject(contextProject.id)}>Project · {contextProject.delivery}</button> : <span>Project after CFO approval</span>}
              <button className="aj-link" onClick={() => nav("segment")}>Segment · {contextRecord.segment}</button>
              <button className="aj-link" onClick={() => { setStreamFilter(contextRecord.stream); setView("stream"); }}>Value stream · {contextRecord.stream}</button>
              <button className="aj-link" onClick={() => nav("pmo")}>PMO contribution</button>
            </div>
            {contextKpis.length > 0 && <div className="aj-context-measures"><button className="aj-link" onClick={() => nav("kpis")}>{contextKpis.length} linked KPIs</button>{contextKpis.slice(0, 3).map(k => <span key={k.id}>{k.name}: <b>{k.current ?? "—"}{k.unit}</b> / {k.target ?? "—"}{k.unit}</span>)}</div>}
          </section>}
          {view === "opportunities" && <OpportunityWorkspace records={opportunities} selected={opportunity} setSelected={id => { setSelectedOpportunityId(id); setDecisionNote(""); }} onCreate={() => { setIntake(blankIntake()); setIntakeMode("opportunity"); }} onChange={patch => patchOpportunity(opportunity.id, patch)} questions={selectedOpportunityQuestions} skills={selectedSkills} fresh={skillRunFresh} note={decisionNote} setNote={setDecisionNote} onRefreshSkills={refreshSkillRun} onDecision={convertOpportunity} openBusinessCase={id => openBusinessCase(id)} />}
          {view === "business-cases" && <BusinessCaseWorkspace records={businessCases} projects={projects} opportunities={opportunities} selectedId={selectedCaseId} onCreate={() => { setIntake(blankIntake()); setIntakeMode("business-case"); }} openCase={openBusinessCase} openProject={openProject} openOpportunity={openOpportunity} />}
          {view === "case" && <BusinessCaseDetail item={businessCase} setItem={patch => patchCase(businessCase.id, patch)} tab={caseTab} setTab={setCaseTab} note={decisionNote} setNote={setDecisionNote} executiveDecision={recordExecutiveDecision} cfoDecision={recordCfoDecision} submitExecutiveReview={submitExecutiveReview} createRescopeDraft={createRescopeDraft} openProject={openProject} openCase={openBusinessCase} openOpportunity={openOpportunity} origin={opportunities.find(o => o.id === businessCase.opportunityId)} rescopeSource={businessCases.find(c => c.id === businessCase.rescopeOf)} skills={matchingSkills(businessCase, "Business Case review")} reassessSkills={reassessBusinessCaseSkills} notify={notify} />}
          {view === "projects" && <ProjectsWorkspace projects={projects} cases={businessCases} openProject={openProject} />}
          {view === "project" && <ProjectDetail item={project} businessCase={selectedProjectCase} origin={opportunities.find(o => o.id === selectedProjectCase?.opportunityId)} openOpportunity={openOpportunity} lens={lens} setLens={setLens} ask={ask} setAsk={setAsk} answer={askAnswer} askVro={askVro} scenario={scenario} setScenario={setScenario} openCase={openBusinessCase} openSegment={() => nav("segment")} setProject={patch => patchProject(project.id, patch)} postMeasure={(measureId, value) => submitProjectMeasure(project.id, measureId, value)} notify={notify} />}
          {view === "pmo" && <PmoWorkspace projects={projects} cases={businessCases} opportunities={opportunities} patchProject={patchProject} openProject={openProject} openCase={openBusinessCase} openOpportunity={openOpportunity} />}
          {view === "action-inbox" && <ActionInbox approvalItems={combinedApprovalItems} oversightItems={oversightItems} notificationCenter={() => nav("inbox")} />}
          {view === "agents" && <AgentChangeWorkflow projects={projects} findings={agentFindings} onSimulate={simulateProjectMeasureChange} onDecision={decideAgentFinding} onReset={restoreScenarioReadings} onOpenProject={openProject} onOpenRules={() => nav("skills")} />}
          {view === "stream" && <StreamDetail name={streamFilter} cases={filteredCases} projects={filteredProjects} opportunities={filteredOpportunities} openCase={openBusinessCase} openProject={openProject} openOpportunity={openOpportunity} />}
          {view === "segment" && <SegmentWorkspace cases={businessCases} projects={projects} openProject={openProject} />}
          {view === "skills" && <Suspense fallback={<div className="aj-card">Loading the packaged ECC dashboard…</div>}><EccSkillsPreview skills={catalog} usageRecords={skillUsage} /></Suspense>}
          {view === "portfolio" && <PortfolioWorkspace projects={projects} openProject={openProject} routineRecord={routineRecord} setRoutineRecord={setRoutineRecord} />}
          {view === "ma" && <ContextView kind="M&A" goBack={() => nav("home")} />}
          {view === "kpis" && <div className="aj-embedded-kpis"><KpiWorkspace kpis={kpiRegister} associationRecords={kpiAssociations} enterpriseAssociation={{ id: "allianz-group", name: "Allianz Group" }} onOpenAssociation={openAssociation} onSaveKpi={kpi => {
            setKpiRegister(prev => prev.some(k => k.id === kpi.id) ? prev.map(k => k.id === kpi.id ? kpi : k) : [...prev, kpi]);
            notify("KPI saved", kpi.id, "KPI", "Sent", `${kpi.name} · ${kpi.trackingLevel ?? kpi.scope} tracking · ${kpi.associations?.length ?? 1} associations.`);
          }} onDeleteKpi={id => {
            setKpiRegister(prev => prev.filter(k => k.id !== id));
            notify("KPI removed", id, "KPI", "Sent", "The KPI definition was removed from this local register; associated projects and Business Cases remain.");
          }} /></div>}
          {view === "framework" && <ContextView kind="VRO Framework" goBack={() => nav("home")} />}
          {view === "inbox" && <InboxWorkspace items={notices} openRecord={n => {
            if (n.recordType === "Opportunity") openOpportunity(n.recordId);
            else if (n.recordType === "Business case") {
              const record = businessCases.find(c => c.id === n.recordId);
              const tab: CaseTab = record?.status === "Funding review" ? "CFO funding review" : record?.status === "Executive review" || record?.status === "Funding returned" ? "Executive review" : "Overview";
              openBusinessCase(n.recordId, tab);
            } else if (n.recordType === "Skill") nav("skills");
            else if (n.recordType === "KPI") nav("kpis");
            else openProject(n.recordId);
          }} />}
          <div className="aj-footer">Preview perspectives are not authorization. Local decisions stay on this device; no provider execution or external notification is represented.</div>
        </main>
      </div>
    </div>
    {intakeMode && <IntakeDialog mode={intakeMode} value={intake} setValue={setIntake} close={() => setIntakeMode(null)} submit={saveIntake} />}
    {toast && <div className="aj-toast" role="status">{toast}</div>}
  </div>;
}

export function ConnectedJourney() {
  const [destination, setDestination] = useState<"cockpit" | "workflow" | "archive">("workflow");

  if (destination === "cockpit") {
    return <StakeholderCockpit onNavigate={(next) => setDestination(next)} />;
  }

  const archive = destination === "archive";
  const title = archive ? "Earlier uploaded design references" : "Value office";
  const detail = archive
    ? "Original supplied HTML reference screens and the earlier workflow prototype; retained unchanged."
    : "A connected view of opportunities, investment decisions, projects, value streams and outcomes.";

  return (
    <main className="aj-reference-destination">
      <header className="aj-reference-destination__bar">
          <button className="aj-btn aj-btn-primary" onClick={() => setDestination("cockpit")}>Open supplied Value Realization cockpit</button>
        <div>
          <h1>{title}</h1>
          <p>{detail}</p>
        </div>
          <span className="aj-pill">Portfolio workspace</span>
      </header>
      <section className="aj-reference-destination__content">
        {archive
          ? <ProvidedValueRealizationScreens previousPrototype={<ConnectedJourneyPrototype />} />
          : <ConnectedJourneyPrototype />}
      </section>
    </main>
  );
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
function RecordedSnapshot({ snapshot }: { snapshot?: CaseSnapshot }) {
  if (!snapshot) return null;
  return <details className="aj-case-snapshot"><summary>Read recorded case snapshot · current packet</summary>
    <div className="aj-snapshot-content">
      <div className="aj-snapshot-grid"><p><b>Focal value</b>{snapshot.focalValue || "Not stated"}</p><p><b>Why now</b>{snapshot.whyNow || "Not stated"}</p><p><b>Outcome / measure</b>{snapshot.targetOutcome || "Not stated"} · {snapshot.operatingMeasure || "Not stated"}</p><p><b>Measure → benefit</b>{snapshot.measureToBenefit || "Not stated"}</p><p><b>Alternatives</b>{snapshot.alternatives || "Not stated"}</p><p><b>Assumptions</b>{snapshot.assumptions || "Not stated"}</p></div>
      <p><b>Case:</b> {snapshot.name} · {snapshot.category} · {snapshot.segment} / {snapshot.stream} · {snapshot.accounting} · risk {snapshot.risk}</p>
      <p><b>Investment:</b> {snapshot.investmentLabel || money(snapshot.investment)} · CapEx {snapshot.costBreakdownLabel ? "not specified" : money(snapshot.capex)} · OpEx {snapshot.costBreakdownLabel ? "not specified" : money(snapshot.opex)} · ROI {snapshot.roi === null ? "not valued" : `${snapshot.roi}%`} · NPV {snapshot.npv === null ? "not valued" : money(snapshot.npv)} · IRR {snapshot.irr === null ? "not valued" : `${snapshot.irr}%`} · payback {snapshot.payback === null ? "not valued" : `${snapshot.payback} mo`}</p>
      <p><b>Evidence / dependencies / regulatory:</b> {snapshot.evidence || "None"} · {snapshot.dependencies || "None"} · {snapshot.regulatoryImpact || "None"}</p>
      <div className="aj-snapshot-section"><b>Go / No-Go evidence</b>{snapshot.goNoGoCriteria.map(c => <p key={c.label}>{c.label} · weight {c.weight ?? "—"} · score {c.score ?? "not scored"} · {c.evidence || "Evidence not supplied"}</p>)}</div>
      <div className="aj-snapshot-section"><b>Matched Skills and versions</b><p>{snapshot.skills.map(skill => `${skill.name} v${skill.version}`).join(" · ") || "No matched packages"}</p></div>
      <div className="aj-snapshot-section"><b>Recorded Skill answers</b>{Object.entries(snapshot.skillAnswers).map(([id, answer]) => <p key={id}><strong>{id}:</strong> {answer}</p>)}</div>
    </div>
  </details>;
}
function HomeDashboard({ streams, cases, projects, opportunities, catalog, totals, pendingActions, findings, openCase, openCaseInsights, openProject, openOpportunity, openStream, openOpportunities, openBusinessCases, openProjects, openKpis, openSkills, openActionInbox, createOpportunity, createBusinessCase, traceMetric, setTraceMetric }: {
  streams: string[]; cases: BusinessCase[]; projects: Project[]; opportunities: Opportunity[]; totals: { projectCount: number; caseCount: number; opportunityCount: number }; pendingActions: number;
  catalog: typeof initialJourneyCatalog;
  findings: AgentDemoFinding[];
  openCase: (id: string) => void; openCaseInsights: (id: string) => void; openProject: (id: string) => void; openOpportunity: (id: string) => void; openStream: (name: string) => void; openOpportunities: () => void; openBusinessCases: () => void; openProjects: () => void; openKpis: () => void; openSkills: () => void; openActionInbox: () => void; createOpportunity: () => void; createBusinessCase: () => void;
  traceMetric: "annual" | "roi" | "targets" | null; setTraceMetric: (value: "annual" | "roi" | "targets" | null) => void;
}) {
  const homeTabIds = ["value", "streams", "pipeline", "projects", "decisions", "insights"] as const;
  type HomeTabId = typeof homeTabIds[number];
  const [homeTab, setHomeTab] = useState<HomeTabId>(() => {
    const requested = new URLSearchParams(window.location.search).get("section");
    return homeTabIds.includes(requested as HomeTabId) ? requested as HomeTabId : "value";
  });
  const openHomeTab = (tab: HomeTabId) => {
    setHomeTab(tab);
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set("section", tab);
    window.history.replaceState(null, "", nextUrl);
  };
  const [selectedProofProject, setSelectedProofProject] = useState(projects[0]?.id ?? "");
  const [selectedCockpitCaseId, setSelectedCockpitCaseId] = useState("");
  const [auditOpen, setAuditOpen] = useState(true);
  const [expandedStreamProof, setExpandedStreamProof] = useState<string | null>(null);
  const streamCards = useMemo<SourceStreamData[]>(() => streams.map(stream => {
    const streamProjects = projects.filter(project => project.stream === stream);
    const streamCases = cases.filter(record => record.stream === stream);
    const mean = (values: Array<number | undefined>) => {
      const known = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
      return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
    };
    const sum = (values: Array<number | undefined>) => values.reduce<number>((total, value) => total + (value ?? 0), 0);
    const metric = (id: string, name: string, value: number | null, unit: string, role: "primary" | "supporting", domain: "VRO" | "PMO"): SourceStreamData["metrics"][number] => ({ id, name, value, target: null, unit, role, domain });
    const metrics: SourceStreamData["metrics"] = [];
    if (stream === "Climate & Resilience Risk Platform") {
      metrics.push(
        metric("climate-okr", "OKR Achievement", mean(streamProjects.map(p => p.okrAchievementPct)), "%", "primary", "VRO"),
        metric("climate-wip", "WIP Items", sum(streamProjects.map(p => p.wipItems)), " items", "supporting", "PMO"),
        metric("climate-predictability", "Delivery Predictability", mean(streamProjects.map(p => p.predictability)), "%", "supporting", "PMO"),
        metric("climate-velocity", "Portfolio Velocity", mean(streamProjects.map(p => p.portfolioVelocity)), " pts/PI", "supporting", "PMO"),
      );
    } else if (stream === "Property-Casualty Claims-to-Settlement") {
      metrics.push(
        metric("claims-roi", "Strategic ROI", mean(streamProjects.map(p => p.strategicRoiPct)), "%", "primary", "VRO"),
        metric("claims-cycle-time", "Cycle Time", mean(streamProjects.map(p => p.cycleTimeDays)), " days", "supporting", "PMO"),
        metric("claims-success", "Delivery Success Rate", mean(streamProjects.map(p => p.deliverySuccessPct)), "%", "supporting", "PMO"),
        metric("claims-flow", "Flow Efficiency", mean(streamProjects.map(p => p.flowEfficiencyPct)), "%", "supporting", "PMO"),
        metric("claims-throughput", "Throughput", sum(streamProjects.map(p => p.throughputPerWeek)), " items/week", "supporting", "PMO"),
      );
    } else {
      const prediction = mean(streamProjects.map(p => p.predictability));
      const okr = mean(streamProjects.map(p => p.okrAchievementPct));
      if (okr !== null) metrics.push(metric(`${stream}-okr`, "OKR Achievement", okr, "%", "primary", "VRO"));
      if (prediction !== null) metrics.push(metric(`${stream}-predictability`, "Delivery Predictability", prediction, "%", "supporting", "PMO"));
    }
    const health = streamProjects.some(p => p.delivery === "Critical") ? "red" : streamProjects.some(p => p.delivery === "At Risk") ? "amber" : "green";
    return {
      id: stream.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      name: stream, owner: stream === "Climate & Resilience Risk Platform" ? "Sirma Boshnakova" : stream === "Property-Casualty Claims-to-Settlement" ? "Christopher Townsend" : streamCases[0]?.owner, health,
      projects: streamProjects.map(project => {
        const linkedCase = cases.find(record => record.id === project.caseId);
        const linkedOpportunity = linkedCase?.opportunityId ? opportunities.find(record => record.id === linkedCase.opportunityId) : undefined;
        return { id: project.id, name: project.name, status: project.delivery, divisionName: project.divisionName,
          budget: project.budget, predictability: project.predictability, caseId: project.caseId,
          caseName: linkedCase?.name, opportunityId: linkedOpportunity?.id };
      }),
      metrics,
      cases: streamCases.map(record => ({ id: record.id, name: record.name, status: record.status })),
    };
  }), [streams, projects, cases, opportunities]);
  const portfolioValueProjects = projects.map((project): PortfolioValueProject => {
    const linkedCase = cases.find(record => record.id === project.caseId);
    const funded = linkedCase?.status === "Approved" && linkedCase.projectId === project.id;
    return {
      id: project.id,
      name: project.name,
      delivery: project.delivery,
      businessCaseId: linkedCase?.id ?? null,
      predictability: typeof project.predictability === "number" ? project.predictability : null,
      businessCaseRisk: linkedCase?.risk ?? null,
      approvedInvestment: funded ? project.approvedBudget ?? linkedCase.approvedFunding ?? null : null,
      annualBenefitPlan: funded && linkedCase.annualCash !== null ? linkedCase.annualCash : null,
      caseRoi: funded ? linkedCase.roi : null,
      measures: project.measures.map(measure => ({
        id: measure.id, name: measure.kpi, baseline: measure.baseline, current: measure.current, target: measure.target,
      })),
    };
  });
  const skillCoverage = [
    { stage: "Opportunity assessment", count: opportunities.length, ids: new Set(opportunities.flatMap(record => matchingSkills(record, "Opportunity assessment").map(skill => skill.id))) },
    { stage: "Business Case review", count: cases.length, ids: new Set(cases.flatMap(record => matchingSkills(record, "Business Case review").map(skill => skill.id))) },
    { stage: "Project delivery", count: projects.length, ids: new Set(projects.flatMap(project => {
      const linkedCase = cases.find(item => item.id === project.caseId);
      return linkedCase ? matchingSkills(linkedCase, "Project delivery").map(skill => skill.id) : [];
    })) },
  ];
  const stageSections: HomeLifecycleStage[] = [
    {
      id: "opportunities", title: "Opportunities", count: opportunities.length, onAll: openOpportunities,
      rows: opportunities.map(record => ({
        id: record.id, name: record.name, state: record.status, segment: record.segment, stream: record.stream,
        value: `Investment ask ${money(record.investment)} · return estimate ${record.answers.economics ? "in assessment" : "not supplied"}`,
        note: record.businessCaseId ? "Business Case created" : "No Business Case yet",
        open: () => openOpportunity(record.id),
      })),
    },
    {
      id: "cases", title: "Business Cases", count: cases.length, onAll: openBusinessCases,
      rows: cases.map(record => ({
        id: record.id, name: record.name, state: record.status, segment: record.segment, stream: record.stream,
        value: `Investment ${money(record.investment)} · ROI ${record.roi === null ? "not stated" : `${record.roi}%`} · ${record.payback === null ? "payback not stated" : `${record.payback} months`}`,
        note: record.projectId ? "Converted to a project" : "No project until funding approval",
        open: () => openCase(record.id),
      })),
    },
    {
      id: "projects", title: "Projects", count: projects.length, onAll: openProjects,
      rows: projects.map(record => {
        const linkedCase = cases.find(item => item.id === record.caseId);
        const linkedOpportunity = linkedCase?.opportunityId ? opportunities.find(item => item.id === linkedCase.opportunityId) : undefined;
        const coveredMeasures = record.measures.length;
        return {
          id: record.id, name: record.name, state: record.delivery, segment: record.segment, stream: record.stream,
        value: `${record.budget === undefined ? "Budget not stated" : `Project budget recorded ${money(record.budget)}`} · ${coveredMeasures} project measure${coveredMeasures === 1 ? "" : "s"}`,
          note: linkedCase ? `Business Case: ${linkedCase.name}${linkedOpportunity ? ` · from ${linkedOpportunity.name}` : ""}` : "Business Case link not supplied",
          open: () => openProject(record.id),
        };
      }),
    },
  ];
  const projectForProof = projects.find(record => record.id === selectedProofProject) ?? projects[0];
  const onPortfolioMetricClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const tile = (event.target as HTMLElement).closest<HTMLElement>(".pvo-metric");
    if (!tile) return;
    event.preventDefault();
    event.stopPropagation();
    setAuditOpen(true);
    setTraceMetric(tile.classList.contains("pvo-metric-benefit") ? "annual"
      : tile.classList.contains("pvo-metric-return") ? "roi" : "targets");
  };
  const savedAssessmentCount = cases.reduce((total, record) => total + (record.aiRecommendations?.length ?? 0), 0);
  const projectValueProgress = projects.map(project => {
    const measures = project.measures.filter(measure => Number.isFinite(measure.baseline)
      && Number.isFinite(measure.current) && Number.isFinite(measure.target)
      && measure.target !== measure.baseline);
    if (!measures.length) return { project, progress: null as number | null, atTarget: 0, measureCount: 0 };
    const progress = measures.reduce((sum, measure) => sum
      + ((measure.current - measure.baseline) / (measure.target - measure.baseline)) * 100, 0) / measures.length;
    const atTarget = measures.filter(measure => measure.target > measure.baseline
      ? measure.current >= measure.target : measure.current <= measure.target).length;
    return { project, progress, atTarget, measureCount: measures.length };
  }).filter(row => row.progress !== null);
  const selectedCockpitCase = cases.find(record => record.id === selectedCockpitCaseId) ?? cases[0];
  const startingProjects = projects.filter(project => /^(draft|pending approval)$/i.test(project.delivery.trim())).slice(0, 3);
  const startEligibleCount = projects.filter(project => /^(draft|pending approval)$/i.test(project.delivery.trim())).length;
  const measuresProjectCount = projects.filter(project => project.measures.length > 0).length;
  const caseRecommendations = cases.flatMap(record => (record.aiRecommendations ?? []).map(recommendation => ({ record, recommendation }))).slice(0, 3);
  const radarAxes = [
    { label: "Strategic alignment", match: /strategic alignment/i },
    { label: "Value & affordability", match: /value and affordability/i },
    { label: "Delivery readiness", match: /delivery and control readiness/i },
    { label: "Risk controls", match: /risk/i },
    { label: "KPI fit", match: /kpi|measure/i },
  ].map(axis => ({
    ...axis,
    score: selectedCockpitCase?.goNoGoCriteria.find(criterion => axis.match.test(criterion.label))?.score ?? null,
  }));
  const scoredRadarAxes = radarAxes.filter(axis => axis.score !== null);
  const weightedCriteria = selectedCockpitCase?.goNoGoCriteria.filter(criterion => criterion.score !== null) ?? [];
  const weightedCaseScore = weightedCriteria.length
    ? weightedCriteria.reduce((sum, criterion) => sum + (criterion.score ?? 0) * (criterion.weight ?? 1), 0)
      / weightedCriteria.reduce((sum, criterion) => sum + (criterion.weight ?? 1), 0)
    : null;
  const dashboardTabs = [
    { id: "value" as const, label: "Portfolio value", count: 3 },
    { id: "streams" as const, label: "Value streams", count: streams.length },
    { id: "pipeline" as const, label: "Opportunity → Business Case", count: opportunities.length + cases.length },
    { id: "projects" as const, label: "Projects & KPI proof", count: projects.length },
    { id: "decisions" as const, label: "Decision simulator" },
    { id: "insights" as const, label: "Skills & agent controls", count: findings.length + savedAssessmentCount },
  ];
  return <div className={`aj-home-dashboard${homeTab === "decisions" ? " is-decision-focused" : ""}`}>
     {homeTab === "decisions" ? <div className="aj-decision-context-strip">
       <div className="aj-decision-context-path"><button type="button" onClick={() => openHomeTab("value")}>Value realization</button><ChevronRight size={14} /><strong>Decision simulator</strong></div>
       <div className="aj-decision-context-actions"><span><Target size={14} /> KPI scenario · isolated</span><button type="button" onClick={openActionInbox}>Action Inbox <b>{pendingActions}</b></button></div>
     </div> : <>
       <PageHeader kicker="Allianz Group · Value office" title="Value realization" description="Understand returns, verify each number, and follow it to its project and case." action={<div className="aj-header-actions"><button className="aj-btn" onClick={() => openHomeTab("decisions")}><Target /> Test a KPI scenario</button><button className="aj-btn" onClick={createBusinessCase}><Plus /> Create Business Case</button><button className="aj-btn aj-btn-primary" onClick={createOpportunity}><Plus /> Create opportunity</button></div>} />
       <div className="aj-context-bar aj-value-disclosure"><span className="aj-label">Value basis</span><span className="aj-muted">Planning forecasts, project outcomes and Finance validation remain separate.</span><span className="aj-pill aj-value-separation">Forecast ≠ Finance-validated value</span></div>
       <div className="aj-home-summary" aria-label="Portfolio value summary">
         <button className="aj-home-summary-count" onClick={openOpportunities}><span>Opportunities</span><strong>{totals.opportunityCount}</strong></button>
         <button className="aj-home-summary-count" onClick={openBusinessCases}><span>Business Cases</span><strong>{totals.caseCount}</strong></button>
         <button className="aj-home-summary-count" onClick={openProjects}><span>Linked Projects</span><strong>{totals.projectCount}</strong></button>
         <button className="aj-btn aj-btn-primary aj-home-action-link" onClick={openActionInbox}><span>Action Inbox · human decisions</span><b>{pendingActions}</b></button>
       </div>
       <div className="aj-gate-ribbon"><ShieldCheck size={15} /><span><b>People approve; agents advise.</b> Opportunity GO / NO-GO → Executive Business Case review → separate CFO funding.</span><button type="button" onClick={openActionInbox}>Review decisions <ArrowRight size={14} /></button></div>
     </>}
    <nav className="aj-dashboard-tabs" role="tablist" aria-label="Value realization home detail">
      {dashboardTabs.map(tab => <button key={tab.id} type="button" role="tab"
        id={`aj-home-tab-${tab.id}`} aria-selected={homeTab === tab.id}
        aria-controls="aj-home-tabpanel" tabIndex={homeTab === tab.id ? 0 : -1}
        className={homeTab === tab.id ? "aj-dashboard-tab is-active" : "aj-dashboard-tab"}
        onClick={() => openHomeTab(tab.id)}
        onKeyDown={event => {
          const index = dashboardTabs.findIndex(item => item.id === homeTab);
          const nextIndex = event.key === "ArrowRight" ? (index + 1) % dashboardTabs.length
            : event.key === "ArrowLeft" ? (index - 1 + dashboardTabs.length) % dashboardTabs.length
              : event.key === "Home" ? 0 : event.key === "End" ? dashboardTabs.length - 1 : index;
          if (nextIndex === index) return;
          event.preventDefault();
          const next = dashboardTabs[nextIndex]!;
          openHomeTab(next.id);
          requestAnimationFrame(() => document.getElementById(`aj-home-tab-${next.id}`)?.focus());
        }}>
         <span>{tab.label}</span>{tab.count !== undefined && <b>{tab.count}</b>}
      </button>)}
    </nav>
    <div className="aj-dashboard-tabpanel" id="aj-home-tabpanel" role="tabpanel"
      aria-labelledby={`aj-home-tab-${homeTab}`} tabIndex={0}>
    {homeTab === "value" && <>
      <section className="aj-exec-lifecycle" aria-labelledby="aj-exec-lifecycle-title">
        <header className="aj-exec-lifecycle-head">
          <div><span className="aj-label">Portfolio lifecycle</span><h2 id="aj-exec-lifecycle-title">Lifecycle Flow</h2></div>
          <label className="aj-exec-case-picker">Selected case
            <select aria-label="Selected Business Case" value={selectedCockpitCase?.id ?? ""} onChange={event => setSelectedCockpitCaseId(event.target.value)}>
              {cases.length ? cases.map(record => <option value={record.id} key={record.id}>{record.name}</option>) : <option value="">No Business Case yet</option>}
            </select>
          </label>
        </header>
        <div className="aj-exec-lifecycle-track" role="list" aria-label="Discover, plan, execute, measure and optimize">
          {[
            { name: "Discover", entity: "Opportunities", count: opportunities.length, status: opportunities.length ? `${opportunities.filter(record => record.status === "Assessment").length} in assessment` : "No saved opportunities", tab: "pipeline" as const },
            { name: "Plan", entity: "Business Cases", count: cases.length, status: `${cases.filter(record => record.status === "Executive review" || record.status === "Funding review").length} in review`, tab: "pipeline" as const },
            { name: "Execute", entity: "Projects", count: projects.length, status: `${startEligibleCount} draft or pending approval`, tab: "projects" as const },
            { name: "Measure", entity: "Project KPIs", count: measuresProjectCount, status: `${projectValueProgress.length} with baseline and target`, tab: "projects" as const },
            { name: "Optimize", entity: "Portfolio decisions", count: pendingActions, status: pendingActions ? "Human review needed" : "Monitor portfolio", tab: "insights" as const },
          ].map((stage, index, list) => {
            const activeIndex = projectValueProgress.length ? 3 : projects.length ? 2 : cases.length ? 1 : 0;
            const state = index < activeIndex ? "complete" : index === activeIndex ? "current" : "future";
            return <div className={`aj-exec-stage is-${state}`} role="listitem" key={stage.name}>
              <button type="button" className="aj-exec-stage-pill" aria-current={state === "current" ? "step" : undefined} onClick={() => openHomeTab(stage.tab)}>
                <span className="aj-exec-stage-node" aria-hidden="true">{state === "complete" ? <Check size={13} /> : <i />}</span>
                <strong>{stage.name}</strong><b>{stage.count}</b>
              </button>
              <span className="aj-exec-stage-caption">{stage.entity}</span>
              <span className={`aj-exec-stage-status status-${state}`}>{stage.status}</span>
              {index < list.length - 1 && <span className="aj-exec-stage-connector" aria-hidden="true"><i /></span>}
            </div>;
          })}
        </div>
        <div className="aj-exec-lifecycle-context">
          <div className="aj-exec-selected-case">
            <span className="aj-exec-selected-mark" aria-hidden="true" />
            <div><small>Selected Business Case</small><strong>{selectedCockpitCase?.name ?? "No case selected"}</strong></div>
            <span className="aj-exec-status">{selectedCockpitCase?.status ?? "Waiting for an opportunity"}</span>
            {selectedCockpitCase && <button type="button" className="aj-link" onClick={() => openCase(selectedCockpitCase.id)}>Open case <ArrowRight size={13} /></button>}
          </div>
          <p><strong>Opportunity → Business Case → project.</strong> A project is created only after the funding gate. Value streams group projects and their value proposition across the lifecycle; they are not lifecycle stages.</p>
        </div>
      </section>

      <section className="aj-home-vro-summary aj-exec-summary" aria-label="Portfolio value summary">
        <div className="aj-rollup-visual" onClickCapture={onPortfolioMetricClick}>
          <PortfolioValueOverview projects={portfolioValueProjects} openProject={openProject} openBusinessCase={openCase} openKpis={openKpis} />
        </div>
      </section>

      <section className="aj-exec-dashboard" aria-label="Value realization cockpit">
        <div className="aj-exec-main">
          <section className="aj-exec-case-workspace" aria-labelledby="aj-exec-cases-title">
            <header className="aj-exec-section-head"><div><span className="aj-label">Investment portfolio</span><h2 id="aj-exec-cases-title">Value Cases</h2></div>
              <button type="button" className="aj-link" onClick={openBusinessCases}>All Business Cases <ArrowRight size={13} /></button>
            </header>
            <div className="aj-exec-case-columns">
              <div className="aj-exec-case-list" aria-label="Business Case list">
                {cases.slice(0, 5).map(record => <div key={record.id} className={`aj-exec-case-row${selectedCockpitCase?.id === record.id ? " is-selected" : ""}`}>
                  <button type="button" className="aj-exec-case-select" onClick={() => setSelectedCockpitCaseId(record.id)}>
                    <span className="aj-exec-case-name"><strong>{record.name}</strong><small>{record.segment} · {record.stream}</small></span>
                    <span className="aj-exec-case-finance"><strong>{money(record.investment)}</strong><small>{record.roi === null ? "ROI not stated" : `${record.roi}% ROI`}</small></span>
                    <span className={`aj-exec-status ${record.status === "Approved" ? "is-approved" : record.status.toLowerCase().includes("reject") ? "is-risk" : "is-review"}`}>{record.status}</span>
                  </button>
                  <button type="button" className="aj-exec-case-open" onClick={() => openCase(record.id)}>Open</button>
                </div>)}
                {!cases.length && <div className="aj-exec-empty">No Business Cases yet. Create an opportunity first; it can move into a case after its review gate.</div>}
              </div>
              <section className="aj-exec-radar" aria-label="Selected case alignment">
                <header><div><span className="aj-label">Selected case</span><h3>Go / No-Go alignment</h3></div><strong>{weightedCaseScore === null ? "—" : `${weightedCaseScore.toFixed(0)}%`}</strong></header>
                {selectedCockpitCase && scoredRadarAxes.length >= 3 ? <svg viewBox="0 0 200 200" role="img" aria-label={`Weighted Go / No-Go score ${weightedCaseScore?.toFixed(0) ?? "not available"} percent`}>
                  {[25, 50, 75].map(radius => <polygon key={radius} points={radarAxes.map((_, index) => {
                    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / radarAxes.length;
                    return `${100 + Math.cos(angle) * radius},${100 + Math.sin(angle) * radius}`;
                  }).join(" ")} />)}
                  {radarAxes.map((axis, index) => {
                    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / radarAxes.length;
                    return <line key={axis.label} x1="100" y1="100" x2={100 + Math.cos(angle) * 78} y2={100 + Math.sin(angle) * 78} />;
                  })}
                  <polygon className="aj-exec-radar-value" points={radarAxes.map((axis, index) => {
                    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / radarAxes.length;
                    const radius = axis.score === null ? 0 : 22 + axis.score * .48;
                    return `${100 + Math.cos(angle) * radius},${100 + Math.sin(angle) * radius}`;
                  }).join(" ")} />
                </svg> : <div className="aj-exec-empty">Score and evidence are not yet complete.</div>}
                <div className="aj-exec-radar-legend">{radarAxes.map(axis => <span key={axis.label}><i />{axis.label}<b>{axis.score === null ? "—" : `${axis.score}%`}</b></span>)}</div>
              </section>
              <section className="aj-exec-kpi" aria-label="Project KPI progress">
                <header><div><span className="aj-label">Project KPIs</span><h3>Progress to target</h3></div><button type="button" className="aj-link" onClick={openKpis}>Open KPIs <ArrowRight size={12} /></button></header>
                {projectValueProgress.slice(0, 3).map(({ project, progress, atTarget, measureCount }) => <button type="button" className="aj-exec-kpi-row" key={project.id} onClick={() => openProject(project.id)}>
                  <span><strong>{project.name}</strong><small>{atTarget}/{measureCount} at target · {project.segment}</small></span>
                  <i><b style={{ width: `${Math.max(0, Math.min(100, progress ?? 0))}%` }} /></i><strong>{progress?.toFixed(0)}%</strong>
                </button>)}
                {!projectValueProgress.length && <div className="aj-exec-empty">Project KPIs will appear here once a project has a baseline and target.</div>}
              </section>
            </div>
          </section>

          <section className="aj-exec-starts" aria-labelledby="aj-exec-starts-title">
            <header><div><span className="aj-label">Created projects · Draft or Pending Approval</span><h2 id="aj-exec-starts-title">Starting next</h2></div>
              <span className="aj-exec-start-count">{startEligibleCount} ready for project review</span>
            </header>
            {startingProjects.length ? <div className="aj-exec-start-list">{startingProjects.map(project => {
              const linkedCase = cases.find(record => record.id === project.caseId);
              return <button type="button" key={project.id} className="aj-exec-start-row" onClick={() => openProject(project.id)}>
                <span className="aj-exec-start-state"><i />{project.delivery}</span>
                <span><strong>{project.name}</strong><small>{project.segment} · {project.stream}</small></span>
                <span className="aj-exec-start-link">{linkedCase?.name ?? "Business Case link unavailable"}<ArrowRight size={13} /></span>
              </button>;
            })}</div> : <div className="aj-exec-empty">No projects are currently in Draft or Pending Approval.</div>}
          </section>

          <section className="aj-exec-streams" aria-labelledby="aj-exec-streams-title">
            <header className="aj-exec-section-head"><div><span className="aj-label">Cross-cutting portfolio grouping</span><h2 id="aj-exec-streams-title">Value streams</h2></div>
              <button type="button" className="aj-link" onClick={() => openHomeTab("streams")}>Explore all <ArrowRight size={13} /></button>
            </header>
            <p className="aj-exec-stream-note">Each value stream carries its value proposition and rolls up its linked projects, cases and outcome measures.</p>
            <div className="aj-cockpit-stream-list">
              {streamCards.slice(0, 4).map(stream => {
                const budgeted = stream.projects.filter(project => typeof project.budget === "number");
                const budget = budgeted.reduce((sum, project) => sum + (project.budget ?? 0), 0);
                const tone = stream.health === "red" ? "critical" : stream.health === "amber" ? "risk" : "steady";
                return <button type="button" className="aj-cockpit-stream-row" key={stream.id} onClick={() => openStream(stream.name)}>
                  <span className={`aj-cockpit-stream-dot is-${tone}`} />
                  <span className="aj-cockpit-stream-main"><strong>{stream.name}</strong><small>{stream.projects.length} projects · {stream.cases?.length ?? 0} Business Cases · {stream.metrics.length} linked measures</small></span>
                  <span className="aj-cockpit-stream-budget"><small>Project budget</small><strong>{budgeted.length ? money(budget) : "—"}</strong></span>
                  <span className={`aj-cockpit-stream-health is-${tone}`}>{tone === "critical" ? "Critical" : tone === "risk" ? "At risk" : "On track"}</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>;
              })}
              {!streamCards.length && <div className="aj-exec-empty">No value streams are available.</div>}
            </div>
            <p className="aj-cockpit-footnote">Project budgets are delivery context, not realized benefits. Stream totals follow linked project records.</p>
          </section>
        </div>

        <aside className="aj-exec-side" aria-label="AI insights and mathematical audit">
          <section className="aj-exec-ai">
            <header><div><span className="aj-label">AI Copilot Insights</span><h2>Reviewable recommendations</h2></div><Sparkles size={17} /></header>
            {caseRecommendations.length ? caseRecommendations.map(({ record, recommendation }) => <article key={`${record.id}:${recommendation.id}`}>
              <span>{recommendation.type} · {record.name}</span><p>{recommendation.text}</p><small>{recommendation.rationale}</small>
              <button type="button" className="aj-link" onClick={() => openCaseInsights(record.id)}>Review case insight <ArrowRight size={12} /></button>
            </article>) : findings.slice(0, 2).map(finding => <article key={finding.id}>
              <span>{finding.status} · {finding.projectName}</span><p>{finding.insight}</p><small>Proposed next step: {finding.recommendation}</small>
              <button type="button" className="aj-link" onClick={() => openProject(finding.projectId)}>Review project finding <ArrowRight size={12} /></button>
            </article>)}
            {!caseRecommendations.length && !findings.length && <div className="aj-exec-empty">No saved insights are awaiting review.</div>}
            <button type="button" className="aj-exec-inbox-link" onClick={openActionInbox}>Open Action Inbox <span>{pendingActions}</span><ArrowRight size={13} /></button>
            <p className="aj-exec-human-note">Agents advise. People review and apply changes.</p>
          </section>

          <section className="aj-exec-math">
            <header><div><span className="aj-label">Traceable calculations</span><h2>Mathematical Audit</h2></div></header>
            <div className="aj-exec-audit-tabs" aria-label="Choose calculation">
              <button type="button" aria-pressed={traceMetric === "annual"} onClick={() => { setTraceMetric("annual"); setAuditOpen(true); }}>Benefits</button>
              <button type="button" aria-pressed={traceMetric === "roi" || traceMetric === null} onClick={() => { setTraceMetric("roi"); setAuditOpen(true); }}>ROI</button>
              <button type="button" aria-pressed={traceMetric === "targets"} onClick={() => { setTraceMetric("targets"); setAuditOpen(true); }}>KPI progress</button>
            </div>
            {auditOpen ? <RollupInspector metric={traceMetric ?? "roi"} projects={portfolioValueProjects} cases={cases} sourceProjects={projects as ValueJourneyProject[]} openCase={openCase} openProject={openProject} openKpis={openKpis} onClose={() => { setTraceMetric(null); setAuditOpen(false); }} /> : <button type="button" className="aj-exec-audit-open" onClick={() => setAuditOpen(true)}>Open calculation and source records <ArrowRight size={13} /></button>}
          </section>
        </aside>
      </section>
    </>}
    {homeTab === "streams" && <>
    <section className="aj-section aj-stream-section" aria-labelledby="aj-stream-heading">
      <div className="aj-section-top aj-stream-heading"><div><p className="aj-label">Value proposition → investment → linked delivery</p><h2 className="aj-section-title" id="aj-stream-heading">Value stream portfolio</h2></div>
        <span className="aj-muted">Compare streams across the row; expand any stream to inspect linked records.</span></div>
      <div className="aj-stream-grid">{streamCards.map(stream => <div className="aj-stream-proof-wrap" key={stream.id}>
        <SourceStreamCard vs={stream} openProject={openProject} openCase={openCase} openOpportunity={openOpportunity} openStream={() => openStream(stream.name)} />
        <details className="aj-stream-lineage" open={expandedStreamProof === stream.id}
          onToggle={event => setExpandedStreamProof(event.currentTarget.open ? stream.id : expandedStreamProof === stream.id ? null : expandedStreamProof)}>
          <summary><GitBranch size={13} />Trace this stream's measures to the linked project records</summary>
          <StreamLineage stream={stream} projects={projects} cases={cases} openProject={openProject} openCase={openCase} />
        </details>
      </div>)}</div>
    </section>
    </>}
    {homeTab === "pipeline" && <LifecycleFlow stages={stageSections.slice(0, 2)} />}
    {homeTab === "projects" && <>
    <section className="aj-outcome-section" aria-label="Project KPI baseline and target">
      <OutcomePathChart project={projectForProof} projects={projects as ValueJourneyProject[]} cases={cases} opportunities={opportunities} selectedId={selectedProofProject} onSelect={setSelectedProofProject} openProject={openProject} openCase={openCase} openOpportunity={openOpportunity} openStream={openStream} />
    </section>
    <ValueDriverTree projects={projects as ValueJourneyProject[]} openKpis={openKpis} openProject={openProject} />
    <LifecycleFlow stages={stageSections.slice(2)} />
    </>}
    {homeTab === "decisions" && <ValueDecisionSimulator
      projects={projects}
      cases={cases}
      opportunities={opportunities}
      selectedProjectId={selectedProofProject}
      onSelectProject={setSelectedProofProject}
      openProject={openProject}
      openCase={openCase}
      openOpportunity={openOpportunity}
      openStream={openStream}
      openInbox={openActionInbox}
      openSkills={openSkills}
      openKpis={openKpis}
    />}
    {homeTab === "insights" && <>
    <section className="aj-skill-coverage" aria-labelledby="aj-skill-coverage-heading">
      <div className="aj-section-top"><div><p className="aj-label">Quality controls at each gate</p><h2 className="aj-section-title" id="aj-skill-coverage-heading">Value-realization skills</h2></div>
        <button type="button" className="aj-link" onClick={openSkills}>Open Skills Library <ArrowRight size={13} /></button></div>
      <p className="aj-skill-explainer">Skills tell an agent what evidence to test and why. They guide people; they do not grant approval or validate a result by themselves.</p>
      <div className="aj-skill-grid">{skillCoverage.map(group => <article className="aj-skill-stage" key={group.stage}>
        <span className="aj-label">{group.stage} · {group.count} records</span>
        <div>{catalog.filter(skill => group.ids.has(skill.id)).map(skill => <span className="aj-skill-tag" title={`${skill.businessValue} Agents: ${skill.agents.join(", ")}`} key={skill.id}><ShieldCheck size={13} />{skill.name} <small>v{skill.version}</small></span>)}</div>
        <button type="button" className="aj-link" onClick={openSkills}>Review skill rules <ArrowRight size={12} /></button>
      </article>)}</div>
    </section>
    <ValueAgentReview findings={findings} cases={cases} projects={projects as ValueJourneyProject[]} openProject={openProject} openCase={openCaseInsights} onOpenWorkflow={() => openActionInbox()} />
    </>}
    </div>
  </div>;
}

function ValueDecisionSimulator({ projects, cases, opportunities, selectedProjectId, onSelectProject, openProject, openCase, openOpportunity, openStream, openInbox, openSkills, openKpis }: {
  projects: Project[];
  cases: BusinessCase[];
  opportunities: Opportunity[];
  selectedProjectId: string;
  onSelectProject: (id: string) => void;
  openProject: (id: string) => void;
  openCase: (id: string) => void;
  openOpportunity: (id: string) => void;
  openStream: (name: string) => void;
  openInbox: () => void;
  openSkills: () => void;
  openKpis: () => void;
}) {
  const [measureId, setMeasureId] = useState("");
  const [gapShare, setGapShare] = useState(25);
  const scenarioProjects = projects.filter(project => project.measures.some(measure => measure.target !== measure.baseline));
  const selectedProject = scenarioProjects.find(project => project.id === selectedProjectId) ?? scenarioProjects[0];
  const availableMeasures = selectedProject?.measures.filter(measure => measure.target !== measure.baseline) ?? [];
  const selectedMeasure = availableMeasures.find(measure => measure.id === measureId) ?? availableMeasures[0];
  const selectedCase = selectedProject ? cases.find(record => record.id === selectedProject.caseId) : undefined;
  const selectedOpportunity = selectedCase?.opportunityId ? opportunities.find(record => record.id === selectedCase.opportunityId) : undefined;
  const formatMeasure = (value: number, unit: string) =>
    `${Number.isInteger(value) ? value.toLocaleString() : value.toFixed(1)}${unit ? ` ${unit}` : ""}`;
  const targetProgress = (measure: ProjectMeasure, value: number) =>
    measure.target === measure.baseline ? null : ((value - measure.baseline) / (measure.target - measure.baseline)) * 100;
  const forecastValue = selectedMeasure
    ? selectedMeasure.current + ((selectedMeasure.target - selectedMeasure.current) * gapShare / 100)
    : null;
  const remainingGap = selectedMeasure && selectedMeasure.target !== selectedMeasure.current
    ? Math.abs(selectedMeasure.target - selectedMeasure.current)
    : 0;
  if (!selectedProject || !selectedMeasure) {
    return <section className="aj-decision-empty">
      <div className="aj-decision-empty-mark"><Target size={25} /></div>
      <div><span className="aj-decision-eyebrow">VALUE DECISION SIMULATOR</span><h2>Start with a measured project outcome</h2>
        <p>There are no linked project KPIs with a saved baseline and target to model yet. Add or link a KPI first; then compare a bounded scenario without changing its source record.</p>
        <button type="button" className="aj-decision-primary" onClick={openKpis}>Open KPIs <ArrowRight size={15} /></button>
      </div>
    </section>;
  }

  const levels = Array.from(new Set([0, gapShare, Math.min(100, Math.round(gapShare * 1.6))]));
  const linkedEvidence: { label: string; value: string; action?: () => void }[] = [
    { label: "Project", value: selectedProject.name, action: () => openProject(selectedProject.id) },
    ...(selectedCase ? [{ label: "Business Case", value: selectedCase.name, action: () => openCase(selectedCase.id) }] : []),
    ...(selectedOpportunity ? [{ label: "Project Opportunity", value: selectedOpportunity.name, action: () => openOpportunity(selectedOpportunity.id) }] : []),
    { label: "Business segment", value: selectedProject.segment },
    { label: "Value stream", value: selectedProject.stream, action: () => openStream(selectedProject.stream) },
  ];

  return <section className="aj-decision-workspace" aria-labelledby="aj-decision-title">
    <header className="aj-decision-heading">
      <div><span className="aj-decision-eyebrow"><Target size={13} /> VALUE DECISION SIMULATOR</span>
        <h2 id="aj-decision-title">Test a value scenario. Keep the source intact.</h2>
        <p>Explore how a project measure could move toward its saved target. This isolated what-if does not edit a KPI, project, approval, or Finance value.</p>
      </div>
      <div className="aj-decision-mode"><span className="aj-decision-mode-dot" /> Scenario copy <span>·</span> not applied</div>
    </header>

    <div className="aj-decision-grid">
      <div className="aj-decision-main">
        <article className="aj-scenario-card">
          <div className="aj-scenario-card-head">
            <div><span className="aj-decision-eyebrow">01 / SELECT A PROJECT MEASURE</span>
              <h3>Outcome pathway</h3></div>
            <button type="button" className="aj-decision-text-button" onClick={() => { setGapShare(25); setMeasureId(""); }}>
              <RotateCcw size={13} /> Reset scenario
            </button>
          </div>
          <div className="aj-scenario-selects">
            <label>Linked project
              <select value={selectedProject.id} onChange={event => { onSelectProject(event.target.value); setMeasureId(""); }}>
                {scenarioProjects.map(project => <option value={project.id} key={project.id}>{project.name}</option>)}
              </select>
            </label>
            <label>Project KPI
              <select value={selectedMeasure.id} onChange={event => setMeasureId(event.target.value)}>
                {availableMeasures.map(measure => <option value={measure.id} key={measure.id}>{measure.kpi}</option>)}
              </select>
            </label>
          </div>
          <div className="aj-measure-triplet" aria-label="Saved project measure">
            <div><span>Baseline</span><strong>{formatMeasure(selectedMeasure.baseline, selectedMeasure.unit)}</strong></div>
            <div className="aj-measure-current"><span>Current record</span><strong>{formatMeasure(selectedMeasure.current, selectedMeasure.unit)}</strong></div>
            <div><span>Saved target</span><strong>{formatMeasure(selectedMeasure.target, selectedMeasure.unit)}</strong></div>
          </div>
          <div className="aj-gap-control">
            <div><label htmlFor="aj-gap-share">Assumed share of remaining KPI gap closed</label><strong>{gapShare}%</strong></div>
            <input id="aj-gap-share" type="range" min="0" max="100" step="5" value={gapShare} onChange={event => setGapShare(Number(event.target.value))} />
            <div className="aj-gap-scale"><span>0 · hold current</span><span>100 · reach target</span></div>
          </div>
          <div className="aj-scenario-compare">
            {levels.map((level, index) => {
              const value = selectedMeasure.current + ((selectedMeasure.target - selectedMeasure.current) * level / 100);
              const progressAtLevel = targetProgress(selectedMeasure, value);
              const titles = level === 0 ? "Hold current" : level === gapShare ? "Selected scenario" : "Higher closure";
              return <article className={`aj-scenario-result ${level === gapShare && level !== 0 ? "is-selected" : ""}`} key={`${index}-${level}`}>
                <span className="aj-scenario-result-label">{titles}</span>
                <strong>{formatMeasure(value, selectedMeasure.unit)}</strong>
                <span>{progressAtLevel === null ? "Target progress unavailable" : `${Math.max(0, progressAtLevel).toFixed(1)}% of baseline-to-target path`}</span>
                <div className="aj-scenario-track" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, progressAtLevel ?? 0))}%` }} /></div>
                <small>{level}% of today's remaining gap · scenario assumption</small>
              </article>;
            })}
          </div>
          <div className="aj-scenario-boundary"><ShieldCheck size={16} /><span><strong>Measure-only comparison.</strong> The scenario calculates a KPI reading from the saved baseline, current value and target. It does not forecast cash, ROI, delivery dates, or Finance-validated benefits.</span></div>
        </article>

      </div>

      <aside className="aj-decision-side">
        <article className="aj-vds-summary">
          <span className="aj-decision-eyebrow"><GitBranch size={13} /> SCENARIO READOUT</span>
          <div className="aj-decision-readout">
            <span className="aj-readout-caption">At {gapShare}% gap closure</span>
            <strong>{formatMeasure(forecastValue ?? selectedMeasure.current, selectedMeasure.unit)}</strong>
            <span>illustrative KPI reading</span>
          </div>
          <div className="aj-readout-row"><span>Saved value now</span><strong>{formatMeasure(selectedMeasure.current, selectedMeasure.unit)}</strong></div>
          <div className="aj-readout-row"><span>Target</span><strong>{formatMeasure(selectedMeasure.target, selectedMeasure.unit)}</strong></div>
          <div className="aj-readout-row"><span>Remaining KPI gap</span><strong>{formatMeasure(remainingGap, selectedMeasure.unit)}</strong></div>
        </article>
        <article className="aj-scenario-card aj-scenario-lineage">
          <div className="aj-scenario-card-head">
            <div><span className="aj-decision-eyebrow">VALUE CHAIN</span><h3>Linked evidence</h3></div>
            <span className="aj-decision-count">{linkedEvidence.length} records</span>
          </div>
          <div className="aj-lineage-list">{linkedEvidence.map((record, index) => <div className="aj-lineage-item" key={`${record.label}-${record.value}`}>
            <span className="aj-lineage-index">{String(index + 1).padStart(2, "0")}</span><span className="aj-lineage-label">{record.label}</span>
            {record.action ? <button type="button" onClick={record.action}>{record.value}<ArrowUpRight size={13} /></button> : <strong>{record.value}</strong>}
          </div>)}</div>
        </article>
        <article className="aj-decision-evidence">
          <span className="aj-decision-eyebrow">EVIDENCE &amp; HUMAN CONTROL</span>
          <h3>Nothing is approved by this simulation.</h3>
          <p>Agents can assess committed changes and suggest follow-up. A person reviews each material proposal in the Action Inbox; they—not this simulator—decide whether a change is applied.</p>
          <button type="button" className="aj-decision-primary" onClick={openInbox}>Open Action Inbox <ArrowRight size={15} /></button>
          <button type="button" className="aj-decision-secondary" onClick={openSkills}>Inspect the bound skill <ArrowUpRight size={14} /></button>
        </article>
        <article className="aj-no-cash-note">
          <span className="aj-decision-eyebrow">FINANCIAL ATTRIBUTION</span>
          <strong>€ value remains separate</strong>
          <p>No monetary KPI conversion is stored on this record. Forecast, observed, attributed, Finance-validated, and sustained benefit are not inferred from this what-if.</p>
          <span>Linked Business Case investment · context only: {selectedCase ? money(selectedCase.investment) : "No linked case"}</span>
        </article>
      </aside>
    </div>
  </section>;
}

function OpportunityWorkspace({ records, selected, setSelected, onCreate, onChange, questions, skills, fresh, note, setNote, onRefreshSkills, onDecision, openBusinessCase }: {
  records: Opportunity[]; selected: Opportunity; setSelected: (id: string) => void; onCreate: () => void; onChange: (patch: Partial<Opportunity>) => void;
  questions: Question[]; skills: ReturnType<typeof matchingSkills>; fresh: boolean; note: string; setNote: (s: string) => void; onRefreshSkills: () => void; onDecision: (d: "GO" | "NO-GO" | "HOLD") => void; openBusinessCase: (id: string) => void;
}) {
  const intakeFields = (key: keyof Opportunity, v: string) => onChange({ [key]: v } as Partial<Opportunity>);
  return <>
    <PageHeader kicker="Opportunity intake · before the case" title="Opportunities" description="Independent intake and go/no-go assessment. A GO creates a Business Case; it never creates a project." action={<button className="aj-btn aj-btn-primary" onClick={onCreate}><Plus /> New opportunity</button>} />
    <div className="aj-record-layout">
      <aside className="aj-card aj-record-list"><SectionHeading title="Opportunity records" action={<span className="aj-pill">{records.length}</span>} />{records.map(r => <button className={`aj-record-select ${r.id === selected.id ? "selected" : ""}`} key={r.id} onClick={() => setSelected(r.id)}><strong>{r.name}</strong><small>{r.segment} · {r.category}</small><span>{r.status}{r.businessCaseId ? " · Case linked" : ""}</span></button>)}</aside>
      <section className="aj-record-content">
       <div className="source-case-surface"><SourceCasePanel name={selected.name} description={selected.description} sponsor={selected.sponsor} division={selected.segment} strategicAlignment={selected.strategicAlignment}>
        <div className="aj-detail-heading"><div><div className="aj-kicker">Opportunity · {selected.id} · revision {selected.revision}</div><div className="aj-label">Intake &amp; go/no-go assessment · Business Case only after GO</div></div><CasePill gold={selected.status !== "GO"}>{selected.status}</CasePill></div>
          {selected.status !== "Assessment" && <div className="aj-notice">Decision snapshot is retained. Continue editing the linked Business Case after GO; a NO-GO record stays preserved.</div>}
          <fieldset className="aj-edit-fieldset" disabled={selected.status !== "Assessment"}>
          <div className="aj-fields aj-record-fields">
            <Field label="Opportunity name" value={selected.name} onChange={v => intakeFields("name", v)} />
            <Field label="Executive sponsor" value={selected.sponsor} onChange={v => intakeFields("sponsor", v)} />
            <Field label="Business owner" value={selected.owner} onChange={v => intakeFields("owner", v)} />
            <SelectField label="Business segment" value={selected.segment} options={["Enterprise", "Corporate and Other", "Commercial & Specialty", "Property & Casualty", "Health", "Life", "Group Finance", "Technology"]} onChange={v => intakeFields("segment", v)} />
            <SelectField label="Investment category" value={selected.category} options={["Technology", "Strategic growth", "Segment operations", "Capital improvement", "Regulatory"]} onChange={v => intakeFields("category", v)} />
            <SelectField label="Accounting treatment" value={selected.accounting} options={["CapEx", "OpEx", "Mixed", "Not classified"]} onChange={v => intakeFields("accounting", v as Accounting)} />
            <SelectField label="Value stream" value={selected.stream} options={streamSeeds} onChange={v => intakeFields("stream", v)} />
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
          {selected.status === "HOLD" && <div className="aj-review-callout"><b>On hold · information requested</b><p>{selected.note}</p><button className="aj-btn" onClick={() => onChange({ status: "Assessment", governanceStage: "Assessment resumed · information review", skillRunFingerprint: "" })}>Resume assessment</button></div>}
          {selected.status === "Assessment" && <button className="aj-btn" onClick={() => onDecision("HOLD")}>Hold · request information</button>}
          <div className="aj-inline-actions"><button className="aj-btn aj-btn-danger" disabled={selected.status === "NO-GO" || selected.status === "GO"} onClick={() => onDecision("NO-GO")}>Record NO-GO</button><button className="aj-btn aj-btn-primary" disabled={Boolean(selected.businessCaseId) || selected.status === "NO-GO"} onClick={() => onDecision("GO")}><Check /> GO · create Business Case</button></div>
        </div>
       </SourceCasePanel></div>
      </section>
    </div>
  </>;
}

function BusinessCaseWorkspace({ records, projects, opportunities, selectedId, onCreate, openCase, openProject, openOpportunity }: {
  records: BusinessCase[]; projects: Project[]; opportunities: Opportunity[]; selectedId: string;
  onCreate: () => void; openCase: (id: string) => void; openProject: (id: string) => void; openOpportunity: (id: string) => void;
}) {
  const [filter, setFilter] = useState("All");
  const shown = records.filter(c => filter === "All" || c.status === filter || (filter === "Rejected" && c.status === "Funding rejected") || (filter === "Returned" && (c.status === "Funding returned" || c.governanceStage.toLowerCase().includes("returned"))));
  return <>
    <div className="source-case-surface">
      <PageHeader kicker="Investment assessments" title="Business Cases" description="Discoverable decision records—whether created from an opportunity or directly. Executive approval advances to a separate CFO funding gate; only funded cases enter project delivery." action={<button className="aj-btn aj-btn-primary" onClick={onCreate}><Plus /> Create Business Case</button>} />
      <div className="aj-filter-row">{["All", "Draft", "Executive review", "Funding review", "Approved", "Returned", "Rejected"].map(f => <button className={filter === f ? "active" : ""} key={f} onClick={() => setFilter(f)}>{f} <b>{f === "All" ? records.length : shownCount(records, f)}</b></button>)}</div>
      <div className="source-case-widget-grid">
        {shown.map(c => {
          const summary = goNoGoSummary(c.goNoGoCriteria);
          const stakeholderHistory = (c.caseHistory ?? []).filter(event => event.stage === "Stakeholder");
          const card: SourceCaseCardData = {
            id: c.id, name: c.name, description: c.description, status: c.status, division: c.segment,
            score: summary.weighted, scoreLabel: "Go / No-Go",
            investment: investmentText(c), roi: c.roi === null ? "—" : `${c.roi}%`,
            npv: c.npv === null ? "—" : money(c.npv), payback: c.payback === null ? "—" : `${c.payback} mo`,
            irr: c.irr === null ? "—" : `${c.irr}%`, risk: c.risk,
            weightedScore: summary.weighted, metCount: summary.met, totalCount: summary.total,
            votes: {
              approvals: stakeholderHistory.filter(event => event.action === "Approve").length,
              defers: stakeholderHistory.filter(event => event.action === "Defer").length,
              rejects: stakeholderHistory.filter(event => event.action === "Reject").length,
              pending: pendingStakeholderReviews(c).length,
            },
            ...((c.id === "bc-dora" || c.rescopeOf === "bc-dora") ? { operationalRisk: { verdict: doraAIOps.verdict, score: doraAIOps.operationalRiskScore } } : {}),
          };
          const origin = opportunities.find(opportunity => opportunity.id === c.opportunityId);
          const linkedProject = projects.find(project => project.id === c.projectId);
          return <SourceCaseWidget key={c.id} item={card} selected={selectedId === c.id} onOpen={() => openCase(c.id)}>
            <div className="source-case-card-extra"><span>{c.sponsor} · {c.category}</span><span>{c.accounting} · {c.stream}</span></div>
            {origin && <button className="source-case-record-link" onClick={() => openOpportunity(origin.id)}>Opportunity · {origin.name}</button>}
            {linkedProject && <button className="source-case-record-link" onClick={() => openProject(linkedProject.id)}>Project · {linkedProject.name}</button>}
          </SourceCaseWidget>;
        })}
      </div>
    </div>
  </>;
}
function shownCount(records: BusinessCase[], filter: string) {
  if (filter === "Rejected") return records.filter(c => c.status === "Rejected" || c.status === "Funding rejected").length;
  if (filter === "Returned") return records.filter(c => c.status === "Funding returned" || c.governanceStage.toLowerCase().includes("returned")).length;
  return records.filter(c => c.status === filter).length;
}

function BusinessCaseDetail({ item, setItem, tab, setTab, note, setNote, executiveDecision, cfoDecision, submitExecutiveReview, createRescopeDraft, openProject, openCase, openOpportunity, origin, rescopeSource, skills, reassessSkills, notify }: {
  item: BusinessCase; setItem: (patch: Partial<BusinessCase>) => void; tab: CaseTab; setTab: (t: CaseTab) => void; note: string; setNote: (s: string) => void;
  executiveDecision: (action: "approve" | "approve-comments" | "reject" | "reject-comments", name: string, role: string) => void;
  cfoDecision: (action: "approve" | "return" | "reject", name: string, role: string) => void; submitExecutiveReview: () => void; createRescopeDraft: (id: string) => void;
  openProject: (id: string) => void; openCase: (id: string) => void; openOpportunity: (id: string) => void; origin?: Opportunity; rescopeSource?: BusinessCase; skills: ReturnType<typeof matchingSkills>; reassessSkills: () => void;
  notify: (title: string, id: string, type: Notice["recordType"], status: Notice["status"], detail: string) => void;
}) {
  const questions = questionsFor(item, "Business Case review");
  const skillsFresh = item.skillRunFingerprint === caseSkillFingerprint(item);
  const answers = item.skillAnswers ?? {};
  const history = item.caseHistory ?? [];
  const summary = goNoGoSummary(item.goNoGoCriteria);
  const [reviewerName, setReviewerName] = useState("");
  const [reviewerRole, setReviewerRole] = useState("");
  const [cfoName, setCfoName] = useState("");
  const [cfoRole, setCfoRole] = useState("");
  const [contributorName, setContributorName] = useState("");
  const [contributorRole, setContributorRole] = useState("");
  const [contributionType, setContributionType] = useState("Comment");
  const [contributionComment, setContributionComment] = useState("");
  const [insightVotes, setInsightVotes] = useState<Record<string, "up" | "down">>({});
  const [aiopsEvidenceId, setAiopsEvidenceId] = useState<string | null>(null);
  const [moreCaseTabsOpen, setMoreCaseTabsOpen] = useState(false);
  const operationalEvidence = item.id === "bc-dora" || item.rescopeOf === "bc-dora" ? doraAIOps : null;
  const stakeholderEvents = history.filter(e => e.stage === "Stakeholder");
  const pendingReviewers = pendingStakeholderReviews(item);
  const stakeholderCount = (action: string) => stakeholderEvents.filter(event => event.action === action).length;
  const selectedOpsEvidence = operationalEvidence
    ? [...operationalEvidence.selectionCitations, ...operationalEvidence.affectedServices.map(service => ({ id: service.id, label: service.name, detail: service.detail }))].find(evidence => evidence.id === aiopsEvidenceId)
    : undefined;
  const insights = item.aiRecommendations ?? item.recommendations.map((text, index) => ({
    id: `saved-${index}`, type: "improvement" as const, text,
    rationale: item.evidence ? `Case evidence to validate: ${item.evidence}${item.assumptions ? ` · assumption: ${item.assumptions}` : ""}` : "No evidence reference is attached; validate the rationale with the accountable owner.",
    impact: item.annualCash === null ? `${item.benefitType}; impact is not quantified in this case record.` : `Planning estimate ${money(item.annualCash)} annual cash; not yet realized.`,
  }));
  const pipelinePhases = item.pipelineSchedule ?? item.milestones.map((phase, index) => ({
    id: `milestone-${item.id}-${index}`, phase, plannedStart: "", plannedEnd: "", confidence: null,
    milestoneDetail: "Phase detail and date range not yet recorded.", dependencies: [], resourceConflicts: [], riskFactors: [],
  }));
  const updatePipelinePhase = (index: number, patch: Partial<PipelinePhase>) => setItem({ pipelineSchedule: pipelinePhases.map((phase, position) => position === index ? { ...phase, ...patch } : phase) });
  const appendContribution = () => {
    if (!contributorName.trim() || !contributorRole.trim() || !contributionComment.trim()) {
      notify("Contribution not saved", item.id, "Business case", "Waiting", "Add a local name, role and comment before contributing."); return;
    }
    const event: CaseHistoryEvent = { id: Date.now() + history.length, timestamp: localTimestamp(), stage: "Stakeholder", action: contributionType, reviewerName: contributorName.trim(), reviewerRole: contributorRole.trim(), comment: contributionComment.trim(), caseVersion: item.version, source: "Local prototype input" };
    setItem({ caseHistory: [...history, event] });
    setContributionComment("");
    notify("Stakeholder contribution added", item.id, "Business case", "Completed", `${contributorName.trim()} · ${contributionType}`);
  };
  return <div className="source-case-surface">
    <SourceCasePanel name={item.name} description={item.description} sponsor={item.sponsor} division={item.segment} strategicAlignment={item.strategicAlignment}>
    <div className="source-case-detail-meta"><span>Business Case · {item.id} · v{item.version}</span><CasePill gold={item.status !== "Approved"}>{item.status}</CasePill><span>{item.category} · {item.accounting} · {item.stream}</span></div>
     <div className="aj-lineage aj-lineage-record">{origin ? <button className="aj-link" onClick={() => openOpportunity(origin.id)}>Opportunity · GO · {origin.name}</button> : rescopeSource ? <button className="aj-link" onClick={() => openCase(rescopeSource.id)}>Rescope from · {rescopeSource.name}</button> : <span>Direct Business Case</span>}<ArrowRight /><span>Business Case · {item.name}</span><ArrowRight />{item.projectId ? <button className="aj-link" onClick={() => openProject(item.projectId!)}>Linked Project</button> : <span>{item.status === "Executive review" ? "Executive approval · CFO funding review next" : item.status === "Funding review" ? "Executive approved · CFO funding review" : item.status === "Approved" ? "Previously accepted baseline" : item.status}</span>}</div>
    <div className="source-case-tabs" role="tablist" aria-label="Business Case views">{(["Investment", "Go / No-Go", "Stakeholders", "Pipeline", "AI Insights", "AIOps"] as const).map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>)}<div className="source-case-tab-more"><button type="button" aria-haspopup="true" aria-expanded={moreCaseTabsOpen} aria-pressed={tab === "Overview" || tab === "Skills & controls" || tab === "Executive review" || tab === "CFO funding review"} onClick={() => setMoreCaseTabsOpen(value => !value)}>More <ChevronDown size={12} /></button>{moreCaseTabsOpen && <div className="source-case-tab-menu" role="group" aria-label="Additional Business Case views">{(["Overview", "Skills & controls", "Executive review", "CFO funding review"] as const).map(t => <button key={t} type="button" aria-pressed={tab === t} onClick={() => { setTab(t); setMoreCaseTabsOpen(false); }}>{t === "Overview" ? "Case overview" : t}</button>)}{item.projectId && <button type="button" onClick={() => { setMoreCaseTabsOpen(false); openProject(item.projectId!); }}>Linked project <ArrowUpRight size={12} /></button>}</div>}</div></div>
    {tab === "Overview" && <section className="source-case-summary-grid" aria-label="Business Case summary">
      <article className="source-case-summary-tile"><span>Investment</span><strong>{investmentText(item)}</strong><small>{item.accounting}</small></article>
      <article className="source-case-summary-tile"><span>ROI · NPV</span><strong>{item.roi === null ? "—" : `${item.roi}%`} · {item.npv === null ? "—" : money(item.npv)}</strong><small>Payback {item.payback === null ? "—" : `${item.payback} mo`}</small></article>
      <article className="source-case-summary-tile"><span>Risk</span><strong>{item.risk}</strong><small>{item.category}</small></article>
      <article className="source-case-summary-tile"><span>Go / No-Go</span><strong>{summary.weighted === null ? "—" : `${summary.weighted}%`}</strong><small>{summary.met}/{summary.total} met</small></article>
      <article className="source-case-summary-tile"><span>Stakeholder decisions</span><strong>{stakeholderCount("Approve")} / {stakeholderCount("Defer")} / {stakeholderCount("Reject")}</strong><small>Approve · Defer · Reject · {pendingReviewers.length} pending</small></article>
      <article className="source-case-summary-tile"><span>Sponsor · placement</span><strong>{item.sponsor}</strong><small>{item.segment} · {item.stream}</small></article>
    </section>}
    {item.status === "Approved" && !history.length && <div className="aj-notice aj-baseline-note">Previously accepted baseline · no named reviewer or decision history is carried into this local preview.</div>}
    {item.status === "Executive review" && item.governanceStage.includes("re-review") && <div className="aj-notice aj-baseline-note">A material edit reopened Executive review. Any earlier acceptance remains historical and does not approve the current case version.</div>}
    {tab === "Overview" && <div className="aj-columns">
      <section className="aj-card"><SectionHeading title="Business Case details" action={<span className="aj-label">Editable planning record</span>} /><div className="aj-fields aj-record-fields">
        <Field label="Case name" value={item.name} onChange={v => setItem({ name: v })} /><Field label="Sponsor" value={item.sponsor} onChange={v => setItem({ sponsor: v })} />
        <Field label="Business owner" value={item.owner} onChange={v => setItem({ owner: v })} />
        <SelectField label="Segment" value={item.segment} options={["Enterprise", "Corporate and Other", "Commercial & Specialty", "Property & Casualty", "Health", "Life", "Group Finance", "Technology"]} onChange={v => setItem({ segment: v })} />
        <SelectField label="Value stream" value={item.stream} options={streamSeeds} onChange={v => setItem({ stream: v })} />
        <SelectField label="Category" value={item.category} options={["Technology", "Strategic growth", "Segment operations", "Capital improvement", "Regulatory"]} onChange={v => setItem({ category: v as Category })} />
        <SelectField label="Accounting treatment" value={item.accounting} options={["CapEx", "OpEx", "Mixed", "Not classified"]} onChange={v => setItem({ accounting: v as Accounting })} />
        <SelectField label="Risk" value={item.risk} options={["Low", "Medium", "High"]} onChange={v => setItem({ risk: v })} />
        <Field label="Implementation investment · EUR" type="number" value={item.investmentLabel ? "" : item.investment} onChange={v => setItem({ investment: Number(v), investmentLabel: undefined })} />
        <Field label="Description" area value={item.description} onChange={v => setItem({ description: v })} />
        <Field label="Focal value narrative" area value={item.focalValue ?? ""} onChange={v => setItem({ focalValue: v })} />
        <Field label="Why now" area value={item.whyNow ?? ""} onChange={v => setItem({ whyNow: v })} />
        <Field label="Expected outcome" area value={item.targetOutcome ?? ""} onChange={v => setItem({ targetOutcome: v })} />
        <Field label="Operating measure / baseline" area value={item.operatingMeasure ?? ""} onChange={v => setItem({ operatingMeasure: v })} />
        <Field label="Measure → benefit logic" area value={item.measureToBenefit ?? ""} onChange={v => setItem({ measureToBenefit: v })} />
        <Field label="Alternatives, including do-nothing" area value={item.alternatives ?? ""} onChange={v => setItem({ alternatives: v })} />
        <Field label="Assumptions" area value={item.assumptions ?? ""} onChange={v => setItem({ assumptions: v })} />
        <Field label="Strategic alignment" area value={item.strategicAlignment} onChange={v => setItem({ strategicAlignment: v })} />
        <Field label="Dependencies" area value={item.dependencies} onChange={v => setItem({ dependencies: v })} />
        <Field label="Regulatory impact" area value={item.regulatoryImpact} onChange={v => setItem({ regulatoryImpact: v })} />
        <label className="aj-check"><input type="checkbox" checked={item.technology} onChange={e => setItem({ technology: e.target.checked })} />Technology classification</label>
        <label className="aj-check"><input type="checkbox" checked={item.personalData} onChange={e => setItem({ personalData: e.target.checked })} />Personal-data processing applies</label>
      </div><div className="aj-finance-split"><label>CapEx EUR <input type="number" value={item.costBreakdownLabel ? "" : item.capex} onChange={e => setItem({ capex: Number(e.target.value), costBreakdownLabel: undefined })} /></label><label>OpEx EUR <input type="number" value={item.costBreakdownLabel ? "" : item.opex} onChange={e => setItem({ opex: Number(e.target.value), costBreakdownLabel: undefined })} /></label><label>Benefit categories <input value={item.benefitCategories.join(", ")} onChange={e => setItem({ benefitCategories: e.target.value.split(",").map(x => x.trim()).filter(Boolean) })} /></label></div>
      <div className="aj-finance-metrics"><Field label="ROI · %" type="number" value={item.roi ?? ""} onChange={v => setItem({ roi: v === "" ? null : Number(v) })} /><Field label="NPV · EUR" type="number" value={item.npv ?? ""} onChange={v => setItem({ npv: v === "" ? null : Number(v) })} /><Field label="IRR · %" type="number" value={item.irr ?? ""} onChange={v => setItem({ irr: v === "" ? null : Number(v) })} /><Field label="Payback · months" type="number" value={item.payback ?? ""} onChange={v => setItem({ payback: v === "" ? null : Number(v) })} /><Field label="Annual cash benefit · EUR (optional)" type="number" value={item.annualCash ?? ""} onChange={v => setItem({ annualCash: v === "" ? null : Number(v) })} /><Field label="Benefit / outcome type" value={item.benefitType} onChange={v => setItem({ benefitType: v })} /></div>
        <Field label="Stakeholder feedback" area value={item.stakeholderFeedback} onChange={v => setItem({ stakeholderFeedback: v })} />
      </section>
      <aside className="aj-card"><div className="aj-label">Financial & outcome profile</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>Investment case</h2><div className="aj-detail-list">
        <p><span>ROI</span><b>{item.roi === null ? "To assess" : `${item.roi}%`}</b></p><p><span>NPV</span><b>{item.npv === null ? "To assess" : money(item.npv)}</b></p><p><span>IRR</span><b>{item.irr === null ? "To assess" : `${item.irr}%`}</b></p><p><span>Payback</span><b>{item.payback === null ? "To assess" : `${item.payback} months`}</b></p>
        <p><span>Annual cash benefit</span><b>{item.annualCash === null ? "Not quantified" : money(item.annualCash)}</b></p><p><span>Nonfinancial outcome</span><b>{item.benefitType}</b></p>
      </div><div className="aj-label">Applicable Skills</div><div className="aj-skill-chips">{skills.map(s => <CasePill key={s.id}>{s.name} · v{s.version}</CasePill>)}</div><div className="aj-review-callout"><div className="aj-label">Pipeline milestones</div><p>{item.milestones.join(" → ")}</p></div>
      </aside>
    </div>}
    {tab === "Investment" && <div className="aj-columns">
      <section className="aj-card">
        <div className="aj-label">Focal value · executive read</div>
        <h2 className="aj-section-title aj-value-headline">{item.focalValue || item.targetOutcome || item.benefitType}</h2>
        <div className="aj-narrative-grid">
          <article><span>Why now</span><p>{item.whyNow || "Not yet stated"}</p></article>
          <article><span>Expected outcome</span><p>{item.targetOutcome || item.benefitType || "To be defined"}</p></article>
          <article><span>Operating measure</span><p>{item.operatingMeasure || "Baseline and period to be defined"}</p></article>
          <article><span>Measure → benefit</span><p>{item.measureToBenefit || "Evidence bridge to be completed and validated"}</p></article>
          <article><span>Alternatives / do nothing</span><p>{item.alternatives || "Alternatives not yet recorded"}</p></article>
          <article><span>Assumptions</span><p>{item.assumptions || "Assumptions not yet recorded"}</p></article>
        </div>
        <div className="aj-review-callout"><span className="aj-label">Evidence and dependencies</span><p>{item.evidence || "No evidence reference yet."}</p><p>{item.dependencies || "Dependencies not yet recorded."}</p></div>
      </section>
      <aside className="aj-card">
        <div className="aj-label">Investment · planning estimates</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Cost and return profile</h2>
        <div className="source-case-investment-grid">
          <article><span>Total investment</span><strong>{investmentText(item)}</strong><small>{item.accounting}</small></article>
          <article><span>CapEx</span><strong>{item.costBreakdownLabel || money(item.capex)}</strong></article>
          <article><span>Annual OpEx</span><strong>{item.costBreakdownLabel || money(item.opex)}</strong></article>
          <article><span>ROI</span><strong>{item.roi === null ? "—" : `${item.roi}%`}</strong></article>
          <article><span>NPV</span><strong>{item.npv === null ? "—" : money(item.npv)}</strong></article>
          <article><span>IRR</span><strong>{item.irr === null ? "—" : `${item.irr}%`}</strong></article>
          <article><span>Payback</span><strong>{item.payback === null ? "—" : `${item.payback} months`}</strong></article>
          <article><span>Annual cash benefit</span><strong>{item.annualCash === null ? "—" : money(item.annualCash)}</strong></article>
        </div>
        <div className="aj-label">Benefit categories</div><div className="aj-skill-chips">{item.benefitCategories.length ? item.benefitCategories.map(b => <CasePill key={b}>{b}</CasePill>) : <span className="aj-muted" style={{ fontSize: 10 }}>To be assessed</span>}</div>
        <p className="aj-muted" style={{ fontSize: 9, lineHeight: 1.55 }}>ROI, NPV, IRR and payback remain planning estimates. Non-cash outcomes stay distinct from validated cash realization.</p>
      </aside>
    </div>}
    {tab === "Go / No-Go" && <div className="aj-columns" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}>
       <section className="aj-card"><SectionHeading title="Weighted go / no-go criteria" action={<CasePill>{summary.total} criteria</CasePill>} />
         <div className="aj-gng-summary" data-outcome={summary.weighted === null ? "incomplete" : summary.weighted >= 50 ? "conditional" : "no-go"}><strong>{summary.weighted === null ? "ASSESSMENT INCOMPLETE" : summary.weighted >= 50 ? "CONDITIONAL GO" : "NO-GO"}</strong><span>{summary.weighted === null ? `${summary.total} criteria awaiting scores` : `${summary.weighted}% weighted · ${summary.met} of ${summary.total} criteria met · Executive decision remains separate`}</span></div>
         {item.goNoGoCriteria.map((c, i) => <div className="aj-criterion-row" data-result={c.score === null ? "pending" : c.score >= (c.passThreshold ?? 70) ? "met" : c.score >= 50 ? "watch" : "gap"} key={c.label}><div><b>{c.label}</b><small>{c.weight ?? Math.round(100 / Math.max(1, item.goNoGoCriteria.length))}% weighting · score ≥{c.passThreshold ?? 70} counts as met</small></div><input aria-label={`${c.label} score`} type="number" min={0} max={100} value={c.score ?? ""} onChange={e => setItem({ goNoGoCriteria: item.goNoGoCriteria.map((x, ix) => ix === i ? { ...x, score: e.target.value === "" ? null : Number(e.target.value) } : x) })} /><input aria-label={`${c.label} evidence`} value={c.evidence} placeholder="Evidence and rationale" onChange={e => setItem({ goNoGoCriteria: item.goNoGoCriteria.map((x, ix) => ix === i ? { ...x, evidence: e.target.value } : x) })} /></div>)}
        <Field label="Supporting evidence references" area value={item.evidence} onChange={v => setItem({ evidence: v })} />
        <Field label="Pipeline milestones · one per line" area value={item.milestones.join("\n")} onChange={v => setItem({ milestones: v.split("\n").filter(Boolean) })} />
        <Field label="Recommendations · one per line" area value={item.recommendations.join("\n")} onChange={v => setItem({ recommendations: v.split("\n").filter(Boolean) })} />
      </section>
       <aside className="aj-card"><div className="aj-label">Recommendations</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>Assessment findings</h2>{item.recommendations.map((r, i) => <div className="aj-inbox-item" key={`${i}-${r}`}><i /><p>{r}</p></div>)}<button className="aj-link" onClick={() => setTab("Skills & controls")}>Skills &amp; controls <ArrowRight size={12} /></button><button className="aj-btn" onClick={() => setItem({ recommendations: [...item.recommendations, "Owner to confirm supporting evidence before approval."] })}><Plus /> Add recommendation</button></aside>
    </div>}
    {tab === "Skills & controls" && <div className="aj-columns">
      <section className="aj-card"><SectionHeading title="Stage-specific matched Skills" action={<CasePill gold={!skillsFresh}>{skillsFresh ? "Current" : "Reassessment needed"}</CasePill>} /><div className="aj-skill-matches">{skills.map(s => <div key={s.id}><span className="aj-skill-version">v{s.version}</span><b>{s.name}</b><small>{s.reason} · Business Case assessment</small></div>)}</div><div className="aj-control-box"><div className="aj-label">Underlying controls in scope</div>{skills.map(s => <div className="aj-control-row" key={s.id}><ShieldCheck size={13} /><span>{s.name}</span><small>{s.id === "insurance-controls" ? "Material coverage changes retain underwriting review." : s.id === "privacy-review" ? "Confirm purpose, retention and access for selected personal data." : s.id === "technology-assurance" ? "Architecture, security boundary and integration review." : s.id === "strategic-outcomes" ? "Name a strategic outcome and leading indicator." : s.id === "regulatory-evidence" ? "Map obligation, deadline and evidence owner." : s.id === "investment-governance" ? "Approval note and linked project are separate from opportunity decision." : "Document alternatives, costs, outcomes and accountable owners."}</small></div>)}</div><button className="aj-btn" onClick={reassessSkills}><RotateCcw /> Reassess case Skills</button>
        <div className="aj-questions"><div className="aj-label">Business Case questions · edit to flag assessment stale</div>{questions.map((q, i) => <div className="aj-question-row" key={q.id}><span className="aj-qnum">0{i + 1}</span><div><b>{q.text}</b><small>Control · {q.control}</small><textarea className="aj-textarea" value={answers[q.id] ?? ""} aria-label={q.text} onChange={e => setItem({ skillAnswers: { ...answers, [q.id]: e.target.value } })} /></div></div>)}</div>
      </section>
       <aside className="aj-card"><div className="aj-label">Assessment readiness</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>{questions.filter(q => answers[q.id]?.trim()).length} / {questions.length} questions answered</h2><p className="aj-muted" style={{ fontSize: 10 }}>Changes to segment, category, technology, data scope, accounting, investment, dependencies, regulatory impact or answers require reassessment.</p><div className="aj-review-callout"><b>{skillsFresh ? "Assessment current" : "Assessment stale or not yet run"}</b><p>Applicable package versions and controls update with the selected case fields. Reassessment is a local deterministic preview.</p></div><button className="aj-link" onClick={() => setTab("Executive review")}>Executive review <ArrowRight size={12} /></button></aside>
    </div>}
    {tab === "Stakeholders" && <div className="aj-columns" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}>
      <section className="aj-card"><SectionHeading title="Stakeholders" action={<span className="aj-pill">{stakeholderEvents.length} local contributions</span>} />
        <div className="aj-stakeholder-counts" aria-label="Stakeholder response totals">
          <div className="aj-stakeholder-count" data-outcome="approve"><strong>{stakeholderCount("Approve")}</strong><span>Approve</span></div>
          <div className="aj-stakeholder-count" data-outcome="defer"><strong>{stakeholderCount("Defer")}</strong><span>Defer</span></div>
          <div className="aj-stakeholder-count" data-outcome="reject"><strong>{stakeholderCount("Reject")}</strong><span>Reject</span></div>
          <div className="aj-stakeholder-count" data-outcome="pending"><strong>{pendingReviewers.length}</strong><span>Pending</span></div>
        </div>
        {item.stakeholderFeedback && <div className="aj-review-callout"><span className="aj-label">Existing stakeholder feedback</span><p>{item.stakeholderFeedback}</p></div>}
        <div className="aj-notice">Review roles are pending planning slots, not completed or verified votes. Contributions append locally and inform review; they do not authorize funding. Reference screenshot entries are illustrative source data, not authenticated sign-offs.</div>
        <div className="aj-history-list">
          {pendingReviewers.map(role => <article className="aj-history-item aj-reviewer-card aj-stakeholder-pending" key={role.label}><div><b>{role.label}</b><span><span className="aj-reviewer-status" data-status="pending">Pending</span> · {role.domain}</span></div><p>{role.prompt}</p><small>Review scheduled · reviewer identity not assigned</small></article>)}
          {stakeholderEvents.map(e => <article className="aj-history-item aj-reviewer-card" key={e.id}><div><b>{e.reviewerName}</b><span><span className="aj-reviewer-status" data-status={e.action === "Approve" ? "approved" : e.action === "Defer" ? "deferred" : e.action === "Reject" ? "rejected" : "pending"}>{e.action}</span> · {e.reviewerRole}</span></div><p>{e.comment}</p><small>{e.timestamp} · case v{e.caseVersion} · {e.source === "Reference screenshot" ? "supplied reference data · not authenticated" : "local contribution · not an approval gate"}</small></article>)}
        </div>
        {!stakeholderEvents.length && !pendingReviewers.length && <div className="aj-empty">No named reviewer history is carried forward for this previously accepted baseline.</div>}
        <div className="aj-fields aj-record-fields"><Field label="Your local name" value={contributorName} onChange={setContributorName} /><Field label="Your role / segment" value={contributorRole} onChange={setContributorRole} /><SelectField label="Perspective" value={contributionType} options={["Comment", "Approve", "Defer", "Reject"]} onChange={setContributionType} /><Field label="Contribution" area value={contributionComment} onChange={setContributionComment} /></div>
        <button className="aj-btn aj-btn-primary" onClick={appendContribution}><Plus /> Add reviewer contribution</button>
      </section>
      <aside className="aj-card"><div className="aj-label">Contribution integrity</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Advisory, never authorization</h2><div className="aj-detail-list"><p><span>Approve</span><b>{stakeholderCount("Approve")}</b></p><p><span>Defer</span><b>{stakeholderCount("Defer")}</b></p><p><span>Reject</span><b>{stakeholderCount("Reject")}</b></p><p><span>Comments</span><b>{stakeholderCount("Comment")}</b></p><p><span>Pending slots</span><b>{pendingReviewers.length}</b></p></div><div className="aj-notice">Names and roles are typed by the prototype user and are not authenticated. Executive and CFO decisions remain separate gates.</div></aside>
    </div>}
    {tab === "Pipeline" && <div className="aj-columns aj-pipeline-case-columns" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}>
      <section className="aj-card"><SectionHeading title="Pipeline phases" action={<span className="aj-label">Dates, confidence and milestone detail</span>} />
        {item.status === "Rejected" && <div className="aj-notice">This is a reference schedule only. Rejection remains in force; phase dates are not delivery authorization.</div>}
        <div className="aj-pipeline-accordion">{pipelinePhases.map((phase, index) => <details className="aj-pipeline-phase" key={phase.id} open={index === 0 && item.id === "bc-dora"}><summary><b>{phase.phase}</b><span>{phase.plannedStart || "start unset"} → {phase.plannedEnd || "end unset"}</span><CasePill gold={phase.confidence === null || phase.confidence < 70}>{phase.confidence === null ? "Confidence unset" : `${phase.confidence}% confidence`}</CasePill></summary>
          <div className="aj-fields"><Field label="Phase" value={phase.phase} onChange={v => updatePipelinePhase(index, { phase: v })} /><Field label="Confidence · %" type="number" value={phase.confidence ?? ""} onChange={v => updatePipelinePhase(index, { confidence: v === "" ? null : Number(v) })} /><Field label="Planned start" type="date" value={phase.plannedStart} onChange={v => updatePipelinePhase(index, { plannedStart: v })} /><Field label="Planned end" type="date" value={phase.plannedEnd} onChange={v => updatePipelinePhase(index, { plannedEnd: v })} /><Field label="Milestone detail" area value={phase.milestoneDetail} onChange={v => updatePipelinePhase(index, { milestoneDetail: v })} /><Field label="Dependencies · one per line" area value={phase.dependencies.join("\n")} onChange={v => updatePipelinePhase(index, { dependencies: v.split("\n").filter(Boolean) })} /><Field label="Resource conflicts · one per line" area value={phase.resourceConflicts.join("\n")} onChange={v => updatePipelinePhase(index, { resourceConflicts: v.split("\n").filter(Boolean) })} /><Field label="Risk factors · one per line" area value={phase.riskFactors.join("\n")} onChange={v => updatePipelinePhase(index, { riskFactors: v.split("\n").filter(Boolean) })} /></div>
        </details>)}</div>
        <button className="aj-btn" onClick={() => setItem({ pipelineSchedule: [...pipelinePhases, { id: `phase-${Date.now()}`, phase: "New phase", plannedStart: "", plannedEnd: "", confidence: null, milestoneDetail: "", dependencies: [], resourceConflicts: [], riskFactors: [] }] })}><Plus /> Add pipeline phase</button>
        <Field label="Recommendations / response plan · one per line" area value={item.recommendations.join("\n")} onChange={v => setItem({ recommendations: v.split("\n").filter(Boolean) })} />
      </section>
      <aside className="aj-card"><div className="aj-label">Dependencies and risk</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Delivery context</h2><div className="aj-detail-list"><p><span>Risk</span><b>{item.risk}</b></p><p><span>Dependencies</span><b>{item.dependencies || "Not recorded"}</b></p><p><span>Regulatory impact</span><b>{item.regulatoryImpact || "No specific regulatory impact recorded"}</b></p><p><span>Indicative funding pipeline date</span><b>{item.indicativePipelineDate || "CFO review required"}</b></p></div>
        <div className="aj-review-callout"><div className="aj-label">Linked projects</div>{item.projectId ? <button className="aj-link" onClick={() => openProject(item.projectId!)}>{item.name} · {item.projectId} <ArrowRight size={12} /></button> : <p>{item.status === "Rejected" ? "No project linked; rejection cannot create a delivery record." : "No linked project until separate CFO funding approval."}</p>}</div>
      </aside>
    </div>}
    {tab === "AI Insights" && <div className="aj-columns" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}>
      <section className="aj-card"><SectionHeading title="AI Insights" action={<span className="aj-label">Case recommendations</span>} /><div className="aj-notice">This prototype surfaces saved recommendations and deterministic completeness signals only. No model is called and no output is represented as verified analysis.</div>
        {item.status === "Rejected" && <div className="aj-review-callout"><b>Rejected · rescope and review only</b><p>Recommendations are options to address objections and prepare a new review. They do not change the rejection, authorize execution, or create a project.</p></div>}
        {item.status === "Funding review" && <div className="aj-review-callout"><b>Funding review in progress</b><p>Recommendations inform funding scrutiny; they do not imply funding approval.</p></div>}
        {item.status === "Approved" && <div className="aj-review-callout"><b>Approved baseline</b><p>Recommendations remain subject to linked-project ownership and approved funding. No action is triggered here.</p></div>}
        <div className="aj-history-list">{insights.map((recommendation, index) => { const voteKey = `${item.id}:${recommendation.id}`; return <article className="aj-review-box aj-ai-recommendation" key={voteKey}><div className="aj-inline-actions aj-insight-vote"><b>{recommendation.type} · {index + 1}</b><span><button className="aj-btn" aria-pressed={insightVotes[voteKey] === "up"} onClick={() => setInsightVotes(prev => ({ ...prev, [voteKey]: "up" }))}>Useful</button> <button className="aj-btn" aria-pressed={insightVotes[voteKey] === "down"} onClick={() => setInsightVotes(prev => ({ ...prev, [voteKey]: "down" }))}>Not useful</button></span></div><p><b>Recommendation:</b> {recommendation.text}</p><p><b>Rationale:</b> {recommendation.rationale}</p><p><b>Expected impact:</b> {recommendation.impact}</p>{insightVotes[voteKey] && <small>Local feedback recorded · {insightVotes[voteKey]}</small>}</article>; })}</div>
        {!insights.length && <div className="aj-empty">No saved recommendations for this Business Case yet. Complete the case detail and add recommendations on the Pipeline tab.</div>}
        <Field label="Edit saved recommendations · one per line" area value={item.recommendations.join("\n")} onChange={v => setItem({ recommendations: v.split("\n").filter(Boolean) })} />
      </section>
      <aside className="aj-card"><div className="aj-label">Factual completeness signals</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Items for reviewer attention</h2>
        {!item.focalValue && <div className="aj-inbox-item"><i /><p>Focal value narrative is not yet recorded.</p></div>}
        {!item.evidence && <div className="aj-inbox-item"><i /><p>Evidence references are missing.</p></div>}
        {item.roi === null && item.npv === null && item.annualCash === null && <div className="aj-inbox-item"><i /><p>Financial returns are not quantified. Preserve outcomes that are not cash benefits.</p></div>}
        {!item.alternatives && <div className="aj-inbox-item"><i /><p>Alternatives and the do-nothing case are not yet stated.</p></div>}
        {item.focalValue && item.evidence && item.alternatives && <div className="aj-review-callout"><b>Core narrative fields present</b><p>Presence is not validation; reviewers should inspect the recorded evidence and assumptions.</p></div>}
        {operationalEvidence && <div className="aj-review-callout"><b>AIOps review signal · DORA reference</b><p>Re-evaluate · risk {operationalEvidence.operationalRiskScore}/100 · {Math.round(operationalEvidence.blockedGateRate * 100)}% blocked gate rate · {operationalEvidence.sloBreaches} SLO breach · tightest headroom {Math.round(operationalEvidence.tightestHeadroom * 100)}% · capacity {operationalEvidence.predictedCapacity.toFixed(2)}×. Resolve operational blockers before resubmission; this does not change the rejection.</p></div>}
      </aside>
    </div>}
    {tab === "AIOps" && <div className="aj-columns aj-aiops-columns" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}>
      {!operationalEvidence ? <section className="aj-card"><SectionHeading title="AIOps · operational feasibility" action={<CasePill gold>No case-specific evidence</CasePill>} /><div className="aj-empty">No AIOps reference evidence is linked to this Business Case. DORA incidents, deploy-gate rates, service headroom and capacity estimates are not reused for other cases.</div><p className="aj-muted">No telemetry API, provider, incidents or service signals are queried in this local prototype.</p></section>
        : <>
          <section className="aj-card aj-aiops-selection"><SectionHeading title="Data-Driven Selection" action={<CasePill gold>{operationalEvidence.verdict.replace("-", " ").toUpperCase()}</CasePill>} />
            <div className="aj-notice">Operating review window · 90 days · incidents, deployment gates and service objectives.</div>
            <div className="aj-aiops-risk"><span>Operational risk score</span><b>{operationalEvidence.operationalRiskScore}<small> /100</small></b></div>
            <div className="aj-aiops-metrics">
              <div><strong>{operationalEvidence.sev1}</strong><span>Sev-1 (90d)</span></div><div><strong>{operationalEvidence.sev2}</strong><span>Sev-2 (90d)</span></div>
              <div><strong>{Math.round(operationalEvidence.blockedGateRate * 100)}%</strong><span>Gate block rate</span></div><div><strong>{operationalEvidence.sloBreaches}</strong><span>SLO breaches</span></div>
            </div>
            <h3>Why this verdict</h3><ul className="aj-aiops-drivers">{operationalEvidence.drivers.map(driver => <li key={driver}>{driver}</li>)}</ul>
            <div className="aj-label">Evidence · opens local reference details</div><div className="aj-aiops-evidence">{operationalEvidence.selectionCitations.map(citation => <button className="aj-pill" key={citation.id} onClick={() => setAiopsEvidenceId(citation.id)}>{citation.label}</button>)}</div>
          </section>
          <section className="aj-card aj-aiops-resource"><SectionHeading title="Resource Impact Assessment" action={<CasePill gold>{operationalEvidence.feasibility.toUpperCase()}</CasePill>} />
            <div className="aj-aiops-headroom"><span>SLO headroom · tightest service</span><strong>{Math.round(operationalEvidence.tightestHeadroom * 100)}%</strong></div>
            <div className="aj-aiops-headroom-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(operationalEvidence.tightestHeadroom * 100)}><i style={{ width: `${Math.round(operationalEvidence.tightestHeadroom * 100)}%` }} /></div>
            <p>{operationalEvidence.headroomRationale}</p>
            <div className="aj-aiops-metrics"><div><strong>No supplied series</strong><span>Utilization trend · not plotted</span></div><div><strong>{operationalEvidence.predictedCapacity.toFixed(2)}×</strong><span>Predicted capacity required · +30%</span></div></div>
            <h3>Affected services</h3><div className="aj-aiops-services">{operationalEvidence.affectedServices.map(service => <button className="aj-aiops-service" key={service.id} onClick={() => setAiopsEvidenceId(service.id)}><span>{service.tier}</span><b>{service.name}</b><small>{service.status ?? "Status not stated"} · {Math.round(service.headroom * 100)}% headroom</small></button>)}</div>
            <div className="aj-label">Evidence · opens local reference details</div><div className="aj-aiops-evidence"><button className="aj-pill" onClick={() => setAiopsEvidenceId("dora-audit")}>DORA Audit Service · supplied reference</button></div>
            {selectedOpsEvidence && <div className="aj-review-callout"><b>{selectedOpsEvidence.label}</b><p>{selectedOpsEvidence.detail}</p></div>}
          </section>
          <div className="aj-notice">Operational findings inform case-specific review and rescope options. They are not a human decision, funding authorization or project trigger. This DORA case remains rejected.</div>
        </>}
    </div>}
    {tab === "Executive review" && <div className="aj-columns">
      <section className="aj-card"><SectionHeading title="Business Case Executive review" action={<CasePill gold={item.status !== "Funding review" && item.status !== "Approved"}>{item.status}</CasePill>} />
        <div className="aj-notice">Executive approval is gate two: it moves this case to CFO funding review only. It does not authorize or create a project.</div>
        <div className="aj-review-box"><div className="aj-label">Decision snapshot · current case v{item.version}</div><h3>{item.focalValue || item.targetOutcome || item.name}</h3><p><b>Why now:</b> {item.whyNow || "Not yet stated"}</p><p><b>Outcome / measure:</b> {item.targetOutcome || "To be defined"} · {item.operatingMeasure || "Baseline to be defined"}</p><p><b>Measure → benefit:</b> {item.measureToBenefit || "Evidence bridge to be completed"}</p><p><b>Alternatives:</b> {item.alternatives || "Not yet recorded"} · <b>Assumptions:</b> {item.assumptions || "Not yet recorded"}</p><p><b>Investment:</b> {investmentText(item)} · CapEx {item.costBreakdownLabel || money(item.capex)} · OpEx {item.costBreakdownLabel || money(item.opex)} · risk {item.risk}</p><p><b>Go / No-Go:</b> {summary.weighted === null ? "Not assessed" : `${summary.weighted}% weighted · ${summary.met}/${summary.total} criteria met`} · <b>Evidence:</b> {item.evidence || "Not recorded"}</p><p><b>Dependencies:</b> {item.dependencies || "Not recorded"}</p></div>
        {item.status === "Draft" && <button className="aj-btn" onClick={submitExecutiveReview}>Submit for Executive review</button>}
        {item.status === "Executive review" && <div className="aj-review-inputs"><div className="aj-fields"><Field label="Local reviewer name" value={reviewerName} onChange={setReviewerName} /><Field label="Role" value={reviewerRole} onChange={setReviewerRole} /><Field label="Decision comment · optional except ‘with comments’" area value={note} onChange={setNote} /></div><div className="aj-inline-actions">
          <button className="aj-btn aj-btn-primary" onClick={() => executiveDecision("approve", reviewerName, reviewerRole)}>Approve for CFO review</button>
          <button className="aj-btn" onClick={() => executiveDecision("approve-comments", reviewerName, reviewerRole)}>Approve with comments</button>
          <button className="aj-btn aj-btn-danger" onClick={() => executiveDecision("reject", reviewerName, reviewerRole)}>Reject Business Case</button>
          <button className="aj-btn aj-btn-danger" onClick={() => executiveDecision("reject-comments", reviewerName, reviewerRole)}>Reject with comments</button>
        </div></div>}
        {item.status === "Funding review" && <div className="aj-review-callout"><b>Executive approved · CFO funding review is now waiting.</b><p>No project exists until the separate CFO decision.</p><button className="aj-link" onClick={() => setTab("CFO funding review")}>CFO funding review <ArrowRight size={12} /></button></div>}
        {item.status === "Approved" && !history.some(e => e.stage === "Executive") && <div className="aj-notice">Previously accepted baseline. No named Executive decision is carried into this prototype.</div>}
        {item.status === "Rejected" && <><div className="aj-review-callout"><b>{item.governanceStage.includes("Investment Committee") ? "Investment Committee rejection retained" : "Executive rejection retained"}</b><p>This case remains rejected; reviewer concerns should be addressed through explicit rescope and review. No project was created.</p></div><button className="aj-btn" onClick={() => createRescopeDraft(item.id)}>Create rescope draft</button></>}
      </section>
      <aside className="aj-card"><div className="aj-label">Append-only case history</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Executive decisions & rationale</h2><div className="aj-history-list">{history.filter(e => e.stage === "Executive" || e.stage === "CFO").map(e => <article className="aj-history-item" key={e.id}><div><b>{e.stage} · {e.action}</b><span>{e.reviewerName} · {e.reviewerRole}</span></div><p>{e.comment || "No comment supplied."}</p><small>{e.timestamp} · case v{e.caseVersion} · {e.source === "Reference screenshot" ? "reference data · not authenticated" : e.source}</small><RecordedSnapshot snapshot={e.snapshot} /></article>)}</div>{!history.some(e => e.stage === "Executive" || e.stage === "CFO") && <div className="aj-empty">{item.status === "Approved" ? "Baseline accepted previously; reviewer identity and decision notes were not carried over." : item.status === "Rejected" ? "Rejected at the recorded governance stage. No Executive/CFO sign-off history is represented here." : "No Executive decision recorded yet."}</div>}</aside>
    </div>}
    {tab === "CFO funding review" && <div className="aj-columns">
      <section className="aj-card"><SectionHeading title="CFO funding review" action={<CasePill gold={item.status !== "Approved"}>{item.status}</CasePill>} />
        <div className="aj-notice">Funding gate three · requires Executive approval of the current Business Case version. Only CFO funding approval creates or updates the linked project.</div>
        <div className="aj-review-box"><div className="aj-label">Read the Executive snapshot · Business Case v{item.version}</div><h3>{item.name}</h3><p><b>Focal value:</b> {item.focalValue || item.targetOutcome || item.benefitType}</p><p><b>Executive rationale:</b> {history.filter(e => e.stage === "Executive" && e.action.startsWith("Approve")).slice(-1).map(e => e.comment || "Approved without comment.").join("") || "No Executive approval on this case version."}</p><p><b>Go / No-Go:</b> {summary.weighted === null ? "Not assessed" : `${summary.weighted}% weighted · ${summary.met}/${summary.total} met`} · <b>Risk:</b> {item.risk}</p><p><b>Requested:</b> {investmentText(item)} · <b>CapEx:</b> {item.costBreakdownLabel || money(item.capex)} · <b>OpEx:</b> {item.costBreakdownLabel || money(item.opex)} · <b>ROI / NPV / payback:</b> {item.roi === null ? "not valued" : `${item.roi}%`} / {item.npv === null ? "not valued" : money(item.npv)} / {item.payback === null ? "not valued" : `${item.payback} mo`}</p><p><b>Benefit bridge:</b> {item.measureToBenefit || item.benefitType} · <b>Evidence:</b> {item.evidence || "Not recorded"} · <b>Dependencies:</b> {item.dependencies || "Not recorded"}</p></div>
        <div className="aj-funding-fields"><Field label="Confirmed funding amount · EUR" type="number" value={item.approvedFunding ?? item.investment} onChange={v => setItem({ approvedFunding: Number(v) })} /><Field label="Indicative pipeline date" type="date" value={item.indicativePipelineDate ?? ""} onChange={v => setItem({ indicativePipelineDate: v })} /></div>
        <div className="aj-fields"><Field label="Local CFO reviewer name" value={cfoName} onChange={setCfoName} /><Field label="Role" value={cfoRole} onChange={setCfoRole} /><Field label="CFO comment · required for return/reject" area value={note} onChange={setNote} /></div>
        {item.status === "Funding review" ? <div className="aj-inline-actions"><button className="aj-btn aj-btn-primary" onClick={() => cfoDecision("approve", cfoName, cfoRole)}>Approve funding · create project</button><button className="aj-btn" onClick={() => cfoDecision("return", cfoName, cfoRole)}>Return with comments</button><button className="aj-btn aj-btn-danger" onClick={() => cfoDecision("reject", cfoName, cfoRole)}>Reject funding with comments</button></div>
          : item.status === "Approved" ? <div className="aj-review-callout"><b>Previously accepted baseline</b><p>{item.projectId ? "Project remains linked; original reviewer identity and funding decision history are not fabricated." : "No local project exists for this baseline."}</p>{item.projectId && <button className="aj-link" onClick={() => openProject(item.projectId!)}>Open linked project <ArrowRight size={12} /></button>}</div>
          : <div className="aj-empty">CFO action is unavailable until Executive approval for the current case. Current stage: {item.governanceStage}.</div>}
      </section>
      <aside className="aj-card"><div className="aj-label">Funding-stage history</div><h2 className="aj-section-title" style={{ marginTop: 5 }}>Executive → CFO → project</h2><div className="aj-history-list">{history.filter(e => e.stage === "Executive" || e.stage === "CFO").map(e => <article className="aj-history-item" key={e.id}><div><b>{e.stage} · {e.action}</b><span>{e.reviewerName} · {e.reviewerRole}</span></div><p>{e.comment || "No comment supplied."}{e.fundingAmount !== undefined ? ` · ${money(e.fundingAmount)} · pipeline ${e.pipelineDate}` : ""}</p><small>{e.timestamp} · case v{e.caseVersion}</small><RecordedSnapshot snapshot={e.snapshot} /></article>)}</div>{!history.some(e => e.stage === "Executive" || e.stage === "CFO") && <div className="aj-empty">No named review history is carried for the previous baseline.</div>}</aside>
      </div>}
    </SourceCasePanel>
  </div>;
}

function ProjectsWorkspace({ projects, cases, openProject }: { projects: Project[]; cases: BusinessCase[]; openProject: (id: string) => void }) {
  return <><PageHeader kicker="Delivery & value operations" title="Projects" description="Every project opens its own value contract, delivery lens, outcome measures and conversion actions." action={<span className="aj-pill">{projects.length} linked projects</span>} /><section className="aj-card"><SectionHeading title="Project inventory" action={<span className="aj-label">Segment + value stream placement</span>} />{projects.map(p => { const c = cases.find(x => x.id === p.caseId); return <div className="aj-project-row" key={p.id}><div><button className="aj-row-title" onClick={() => openProject(p.id)}>{p.name}</button><small>{p.segment} · {p.stream} · owner {p.owner}</small></div><span>{p.measures.length} measures</span><CasePill>{c?.status ?? "Linked"}</CasePill><button className="aj-btn" onClick={() => openProject(p.id)}>Open project <ArrowRight /></button></div>; })}</section></>;
}

function ProjectDetail({ item, businessCase, origin, openOpportunity, lens, setLens, ask, setAsk, answer, askVro, scenario, setScenario, openCase, openSegment, setProject, postMeasure, notify }: {
  item: Project; businessCase?: BusinessCase; origin?: Opportunity; openOpportunity: (id: string) => void; lens: "Value" | "Delivery"; setLens: (l: "Value" | "Delivery") => void; ask: string; setAsk: (s: string) => void; answer: string; askVro: () => void;
  scenario: { adoption: number; conversion: number } | null; setScenario: (s: { adoption: number; conversion: number } | null) => void; openCase: (id: string) => void; openSegment: () => void; setProject: (p: Partial<Project>) => void; postMeasure: (measureId: string, value: number) => boolean; notify: (title: string, id: string, type: Notice["recordType"], status: Notice["status"], detail: string) => void;
}) {
  const model = businessCase ? valueModel(businessCase, scenario?.adoption ?? 100, scenario?.conversion ?? 60) : null;
  const deliverySkills = businessCase ? matchingSkills(businessCase, "Project delivery") : [];
  const [readingDrafts, setReadingDrafts] = useState<Record<string, string>>({});
  const editMeasure = (id: string, patch: Partial<ProjectMeasure>) => setProject({ measures: item.measures.map(m => m.id === id ? { ...m, ...patch } : m) });
  const addMeasure = () => setProject({ measures: [...item.measures, { id: `metric-${Date.now()}`, objective: "New outcome objective", keyResult: "Define key result", kpi: "New project KPI", baseline: 0, target: 1, current: 0, unit: "%", owner: item.owner }] });
  const addAction = () => setProject({ actions: [...item.actions, { id: `action-${Date.now()}`, name: "New conversion action", owner: item.owner, due: "2026-12-15", state: "Open" }] });
  return <>
    <PageHeader kicker={`Project · ${item.id} · ${item.segment} / ${item.stream}`} title={item.name} description="Value follows the benefit and measurement contract. Delivery follows schedule, cost, owners and dependencies." action={<div className="aj-inline-actions">{businessCase && <button className="aj-btn" onClick={() => openCase(businessCase.id)}>Business Case v{businessCase.version} <ArrowUpRight /></button>}{origin && <button className="aj-btn" onClick={() => openOpportunity(origin.id)}>Originating Opportunity <ArrowUpRight /></button>}</div>} />
    <div className="aj-context-bar"><span className="aj-label">{item.segment}</span><span className="aj-muted" style={{ fontSize: 10 }}>Value stream · {item.stream} · project owner · {item.owner}</span><button className="aj-link" onClick={openSegment}>Open segment context <ArrowRight size={12} /></button></div>
    <div className="aj-project-funding"><span><small>Project budget input · CFO-approved funding</small><b>{item.budget == null ? "Budget not supplied" : money(item.budget)} · {item.approvedBudget == null ? "approval history not carried" : money(item.approvedBudget)}</b></span><span><small>Indicative pipeline date</small><b>{item.pipelineDate || "Previous baseline · not recorded"}</b></span><span><small>Lineage</small><b>{businessCase?.name} · Business Case v{businessCase?.version}</b></span></div>
    <div className="aj-tabs" role="tablist" aria-label="Project lenses">{(["Value", "Delivery"] as const).map(l => <button key={l} role="tab" aria-selected={lens === l} onClick={() => setLens(l)}>{l}</button>)}</div>
    {lens === "Value" ? <div className="aj-columns">
      <section className="aj-card"><div className="aj-label">Value · outcomes and benefit</div>{model && businessCase ? <>
        <h2 className="aj-section-title" style={{ marginTop: 5 }}>Capacity → conversion → cash</h2><div className="aj-bridge"><div className="aj-bridge-item"><div className="aj-label">Self-service</div><strong>{money(model.self)}</strong><small>Annual capacity</small></div><div className="aj-bridge-item"><div className="aj-label">Agent assist</div><strong>{money(model.assist)}</strong><small>Annual capacity</small></div><div className="aj-bridge-item"><div className="aj-label">AI run cost</div><strong>−{money(model.run)}</strong><small>Annual operating cost</small></div><div className="aj-bridge-item"><div className="aj-label">Net capacity</div><strong>{money(model.capacity)}</strong><small>Not cash validation</small></div></div>
        <div className="aj-detail-list"><p><span>Scenario cash</span><b>{money(model.cash)} annual</b></p><p><span>Approved baseline cash</span><b>{money(businessCase.annualCash)}</b></p><p><span>Implementation investment</span><b>{money(businessCase.investment)}</b></p><p><span>Payback basis</span><b>{model.payback.toFixed(1)} months on modeled cash</b></p></div>
        <div className="aj-scenario-controls"><Slider label="Adoption scenario" value={scenario?.adoption ?? 100} min={35} max={100} onChange={v => setScenario({ adoption: v, conversion: scenario?.conversion ?? 60 })} /><Slider label="Capacity-to-cash conversion" value={scenario?.conversion ?? 60} min={20} max={80} onChange={v => setScenario({ adoption: scenario?.adoption ?? 100, conversion: v })} /><button className="aj-link" onClick={() => setScenario(null)}><RotateCcw size={12} /> Reset to saved scenario</button></div>
        <details className="aj-details"><summary>Calculation inputs</summary><p>2.0M annual contacts; 15% containment; remaining 1.7M contacts at 15% AHT reduction; AI runs 300K × €1.20. €1.80M self-service + €1.53M assisted capacity − €0.36M run cost = €2.97M net annual capacity. At 60% conversion, modeled cash is €1.782M. Implementation investment is shown separately.</p></details>
      </> : <><h2 className="aj-section-title" style={{ marginTop: 5 }}>Outcome contract</h2><p className="aj-muted" style={{ fontSize: 10 }}>This project's case carries {businessCase?.benefitType ?? "outcome measures to be defined"}. Cash forecast is not inferred from its ROI or budget; add project-owned outcome measures below.</p></>}
        <div className="aj-project-measures"><SectionHeading title="Project outcomes & KPI measures" action={<button className="aj-link" onClick={addMeasure}><Plus size={12} /> Add measure</button>} />
           {item.measures.map(m => <div className="aj-metric-edit" key={m.id}><div className="aj-metric-head"><b>{m.kpi}</b><span>{m.current}{m.unit} / target {m.target}{m.unit}</span></div><div className="aj-fields"><Field label="Objective" value={m.objective} onChange={v => editMeasure(m.id, { objective: v })} /><Field label="Key result" value={m.keyResult} onChange={v => editMeasure(m.id, { keyResult: v })} /><Field label="KPI" value={m.kpi} onChange={v => editMeasure(m.id, { kpi: v })} /><Field label="Measure owner" value={m.owner} onChange={v => editMeasure(m.id, { owner: v })} /><Field label="Baseline" type="number" value={m.baseline} onChange={v => editMeasure(m.id, { baseline: Number(v) })} /><Field label="Target" type="number" value={m.target} onChange={v => editMeasure(m.id, { target: Number(v) })} /><Field label="Current reading · post to agents" type="number" value={readingDrafts[m.id] ?? m.current} onChange={v => setReadingDrafts(prev => ({ ...prev, [m.id]: v }))} /><Field label="Unit" value={m.unit} onChange={v => editMeasure(m.id, { unit: v })} /></div><div className="aj-inline-actions" style={{ marginTop: 8 }}><button className="aj-btn aj-btn-primary" onClick={() => { const value = Number(readingDrafts[m.id] ?? m.current); if (Number.isFinite(value) && postMeasure(m.id, value)) setReadingDrafts(prev => { const next = { ...prev }; delete next[m.id]; return next; }); }}>Post measure &amp; run material-change checks</button></div></div>)}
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
  return <><PageHeader kicker="Value stream" title={name} description={valuePropositionFor(name)} action={<span className="aj-pill">{cases.length} Business Cases · {projects.length} projects</span>} />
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
  return <><PageHeader kicker="Device-local notifications" title="Notification Center" description="Sent, waiting and completed notices, each linked back to its current local record." /><div className="aj-columns"><section className="aj-card"><SectionHeading title="Sent · waiting · completed" action={<span className="aj-pill">{items.length} records</span>} />{items.length ? items.map(n => <div className="aj-inbox-row" key={n.id}><i className={n.status === "Waiting" ? "waiting" : ""} /><div><b>{n.title}</b><p>{n.detail}</p><small>{n.status} · {n.recordType} · {n.recordId}</small></div><button className="aj-link" onClick={() => openRecord(n)}>Open record <ArrowRight size={12} /></button></div>) : <div className="aj-empty">No local notifications yet. This area is separate from approvals in the Action Inbox.</div>}</section><section className="aj-card"><div className="aj-label">Prototype boundary</div><h2 className="aj-section-title" style={{ marginTop: 6 }}>No email or external reviewer</h2><p className="aj-muted" style={{ fontSize: 10 }}>Notices exist only in this local preview. They do not authenticate a reviewer or authorize a provider action.</p></section></div></>;
}

function IntakeDialog({ mode, value, setValue, close, submit }: { mode: "opportunity" | "business-case"; value: Intake; setValue: (v: Intake) => void; close: () => void; submit: (e: FormEvent<HTMLFormElement>) => void }) {
  const update = <K extends keyof Intake>(key: K, raw: string) => setValue({ ...value, [key]: (key === "investment" || key === "capex" || key === "opex" ? Number(raw) : raw) as Intake[K] });
  return <div className="aj-modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}><form className="aj-modal aj-intake-modal" onSubmit={submit}>
    <div className="aj-section-top"><div><div className="aj-kicker">{mode === "opportunity" ? "New opportunity" : "Direct business case"}</div><h2 className="aj-section-title">{mode === "opportunity" ? "Start with the investment question" : "Create a Business Case directly"}</h2></div><button type="button" className="aj-btn aj-btn-quiet" aria-label="Close intake" onClick={close}><X /></button></div>
    <p className="aj-muted aj-modal-intro">{mode === "opportunity" ? "Assessment produces a GO / NO-GO decision. GO creates a separate Business Case, not a project." : "A Business Case can begin directly without an originating opportunity. Case approval remains a separate human decision."}</p>
    <div className="aj-fields aj-record-fields">
      <Field label="Name" value={value.name} onChange={v => update("name", v)} required /><Field label="Sponsor" value={value.sponsor} onChange={v => update("sponsor", v)} required /><Field label="Business owner" value={value.owner} onChange={v => update("owner", v)} required />
      <SelectField label="Business segment" value={value.segment} options={["Enterprise", "Corporate and Other", "Commercial & Specialty", "Property & Casualty", "Health", "Life", "Group Finance", "Technology"]} onChange={v => update("segment", v)} />
      <SelectField label="Investment category" value={value.category} options={["Technology", "Strategic growth", "Segment operations", "Capital improvement", "Regulatory"]} onChange={v => update("category", v)} />
      <SelectField label="Accounting treatment" value={value.accounting} options={["CapEx", "OpEx", "Mixed", "Not classified"]} onChange={v => update("accounting", v as Accounting)} />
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
