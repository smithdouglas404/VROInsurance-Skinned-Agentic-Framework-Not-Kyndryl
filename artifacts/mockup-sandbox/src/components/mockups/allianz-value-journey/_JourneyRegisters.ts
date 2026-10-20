import type { CatalogSkill } from "./_SkillCatalog";
import type { KpiMeasure } from "./_KpiWorkspace";

type MeasureInput = { id: string; kpi: string; objective: string; baseline: number; target: number; current: number; unit: string; owner: string };
type ProjectInput = { id: string; name: string; segment: string; stream: string; owner: string; caseId: string; measures: MeasureInput[] };
type CaseInput = { id: string; name: string; opportunityId?: string };

export function createJourneyKpis(projects: ProjectInput[], cases: CaseInput[]): KpiMeasure[] {
  return projects.flatMap(project => project.measures.map(measure => {
    const businessCase = cases.find(item => item.id === project.caseId);
    return {
      id: `kpi:${project.id}:${measure.id}`, name: measure.kpi, objective: measure.objective,
      category: "Value realization", trackingLevel: "Project" as const,
      scope: "Project" as const, scopeId: project.id, scopeName: project.name,
      segment: project.segment, stream: project.stream, projectId: project.id,
      businessCaseId: businessCase?.id, opportunityId: businessCase?.opportunityId,
      associations: [
        { id: project.id, name: project.name, kind: "Project" as const, segment: project.segment, stream: project.stream },
        ...(businessCase ? [{ id: businessCase.id, name: businessCase.name, kind: "Business Case" as const }] : []),
      ],
      baseline: measure.baseline, target: measure.target, current: measure.current, unit: measure.unit,
      direction: measure.target < measure.baseline ? "Lower is better" as const : "Higher is better" as const,
      period: "FY2026", owner: measure.owner, description: measure.objective,
    };
  }));
}

const definitions = [
  {
    id: "value-discovery", name: "Value Case Discovery", version: "1.2",
    category: "Opportunity & value", ownerRole: "Value Office lead",
    description: "Turns an initial idea into an assessable opportunity: the operating problem, alternatives, sponsor, segment and measurable outcome are collected before an investment is proposed.",
    businessValue: "Reduces incomplete handoffs and makes the proposed connection between operating improvement and business value inspectable.",
    agents: ["Opportunity assessment agent", "Business Case agent"],
    stages: ["Opportunity assessment", "Business Case review"],
    inputs: ["Problem and operating baseline", "Sponsor and accountable owner", "Alternatives", "Segment and value stream"],
    rules: ["Ask for missing operating facts rather than inventing them.", "Separate proposed benefits from approved funding and measured outcomes."],
  },
  {
    id: "technology-assurance", name: "Technology & Architecture Review", version: "1.1",
    category: "Technology assurance", ownerRole: "Enterprise architecture lead",
    description: "Reviews platform dependencies, integration choices, operational capacity and support requirements for technology-enabled investments.",
    businessValue: "Surfaces feasibility and dependency risks before funds are committed.",
    agents: ["Technology assurance agent"], stages: ["Opportunity assessment", "Business Case review", "Project delivery"],
    inputs: ["Technology scope", "Dependencies", "Service constraints", "Architecture alternatives"],
    rules: ["Apply when technology scope or technology classification is selected.", "Identify unresolved architecture and operating-capacity decisions."],
  },
  {
    id: "privacy-review", name: "Personal Data Review", version: "2.0",
    category: "Privacy & compliance", ownerRole: "Data protection lead",
    description: "Checks the handling of personal information and prompts for purpose, access boundaries, retention and required review.",
    businessValue: "Makes privacy responsibilities visible during assessment, not after delivery starts.",
    agents: ["Risk & compliance agent"], stages: ["Opportunity assessment", "Business Case review"],
    inputs: ["Personal-data scope", "Processing purpose", "Access and retention approach"],
    rules: ["Apply when the opportunity or case processes personal information.", "Recommend human review for unresolved privacy requirements."],
  },
  {
    id: "insurance-controls", name: "Insurance Operations Rules", version: "1.4",
    category: "Segment standards", ownerRole: "Insurance operations lead",
    description: "Checks customer, underwriting and servicing controls for insurance operations without equating efficiency gains with permission to change decision authority.",
    businessValue: "Keeps operating improvements aligned with the segment's customer and control obligations.",
    agents: ["Segment assurance agent"], stages: ["Opportunity assessment", "Business Case review", "Project delivery"],
    inputs: ["Insurance segment", "Customer journey", "Decision authority", "Quality guardrails"],
    rules: ["Apply to Property & Casualty and Commercial & Specialty investments.", "Retain explicit human accountability for regulated decisions."],
  },
  {
    id: "strategic-outcomes", name: "Strategic Outcome Assessment", version: "1.0",
    category: "Strategy", ownerRole: "Strategy lead",
    description: "Connects a strategic investment to a business objective, measurable key results and the value proposition of its stream.",
    businessValue: "Distinguishes strategic contribution from activity volume.",
    agents: ["Strategy alignment agent"], stages: ["Opportunity assessment", "Business Case review"],
    inputs: ["Strategic objective", "Expected outcomes", "Segment", "Value proposition"],
    rules: ["Apply to strategic-growth investments.", "Ask for measurable outcomes and accountable ownership."],
  },
  {
    id: "regulatory-evidence", name: "Regulatory Evidence Mapping", version: "1.3",
    category: "Regulatory assurance", ownerRole: "Risk & compliance lead",
    description: "Maps a regulatory investment to the obligations, controls and supporting evidence that reviewers need to evaluate it.",
    businessValue: "Makes missing evidence and review dependencies visible before a go/no-go decision.",
    agents: ["Risk & compliance agent"], stages: ["Opportunity assessment", "Business Case review"],
    inputs: ["Applicable obligations", "Control mapping", "Evidence", "Risk owner"],
    rules: ["Apply to regulatory investments.", "Explain evidence gaps; do not present regulatory advice as a funding approval."],
  },
  {
    id: "opportunity-gate", name: "Opportunity Go / No-Go", version: "1.0",
    category: "Intake governance", ownerRole: "Opportunity review lead",
    description: "Checks intake readiness, explains missing requirements and supports the human decision to progress, hold or decline an opportunity.",
    businessValue: "Prevents an unassessed idea from becoming an apparently approved investment.",
    agents: ["Opportunity assessment agent"], stages: ["Opportunity assessment"],
    inputs: ["Assessment answers", "Applicable Skill findings", "Decision rationale"],
    rules: ["Require current assessment answers and a decision note for GO.", "GO creates a Business Case, not a funded project.", "Retain holds and NO-GO decisions with their reasons."],
  },
  {
    id: "investment-governance", name: "Investment Governance Review", version: "1.1",
    category: "Funding governance", ownerRole: "Finance governance lead",
    description: "Supports executive review followed by a distinct CFO funding decision, keeping criteria, comments, budget and indicative pipeline date together.",
    businessValue: "Gives Finance a traceable investment proposal and preserves the distinction between endorsement and authorized funding.",
    agents: ["Business Case agent", "Finance review agent"], stages: ["Business Case review"],
    inputs: ["Investment and benefit assumptions", "Go/no-go evidence", "Executive decision", "Funding amount", "Pipeline date"],
    rules: ["Executive approval advances to CFO review without creating a project.", "CFO funding approval creates one linked project.", "Material changes reopen review; prior decisions remain visible."],
  },
  {
    id: "value-realization", name: "Value Realization Contract", version: "1.0",
    category: "Value monitoring", ownerRole: "Value realization lead",
    description: "Connects project delivery, operating measures, outcomes and benefit assumptions, helping an agent explain changes and possible value leakage.",
    businessValue: "Shows whether delivery contributes to the value stream's intended business outcome.",
    agents: ["Value monitoring agent"], stages: ["Project delivery"],
    inputs: ["Approved case", "Project metrics", "OKRs and KPIs", "Benefit assumptions", "Meaningful change events"],
    rules: ["Recalculate metrics when their inputs change.", "Generate agent analysis for meaningful changes, not each keystroke.", "Keep scenarios separate from approved assumptions."],
  },
] as const;

export const initialJourneyCatalog: CatalogSkill[] = definitions.map(item => ({
  id: item.id, name: item.name, version: item.version, category: item.category,
  description: item.description, businessValue: item.businessValue,
  businessOutcomes: [item.businessValue], agents: [...item.agents], stages: [...item.stages],
  recordTypes: ["Opportunity", "Business case", "Project"],
  segments: ["Enterprise", "Property & Casualty", "Commercial & Specialty", "Corporate and Other"],
  owner: item.ownerRole, ownerRole: item.ownerRole,
  instructions: `${item.description}\n\nExplain which inputs support each finding, identify missing information and recommend the next human action. Do not grant approval authority.`,
  rules: [...item.rules], requiredInputs: [...item.inputs],
  outputs: ["Requirements and evidence gaps", "Assumptions and findings", "Recommended next action", "Skill/version reference"],
  useGuidance: ["Apply at the relevant lifecycle stage.", "Review the underlying record and evidence.", "Retain human decisions separately from agent findings."],
  strengths: [item.businessValue, "Reusable checks across related investments."],
  limitations: ["Catalog instructions are guidance, not authenticated approval authority.", "Publishing a prototype revision does not execute native Claude Skills or change enforced controls."],
  history: [],
}));
