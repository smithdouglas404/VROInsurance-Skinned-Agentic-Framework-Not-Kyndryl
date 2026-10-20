import type { BusinessCaseIntake } from "./businessCaseLifecycle";

export const VALUE_PROJECT_PLAN_TEMPLATE_IDS = [
  "standard-delivery",
  "sap-erp-transformation",
  "ai-data-delivery",
] as const;

export type ValueProjectPlanTemplateId = typeof VALUE_PROJECT_PLAN_TEMPLATE_IDS[number];

type TaskTemplate = { name: string; description: string; effortHours: number; assignee: string; skills: string[] };
type StoryTemplate = { name: string; description: string; storyPoints: number; assignedTeam: string; tasks: TaskTemplate[] };
type FeatureTemplate = { name: string; description: string; storyPoints: number; priority: string; acceptanceCriteria: string[]; stories: StoryTemplate[] };

export type ValueProjectPlanTemplate = {
  id: ValueProjectPlanTemplateId;
  name: string;
  description: string;
  durationDays: number;
  milestones: { name: string; fraction: number; deliverables: string[] }[];
  resources: { role: string; allocation: number; team: string; skills: string[] }[];
  risks: { name: string; probability: string; impact: string; mitigation: string }[];
  features: FeatureTemplate[];
};

const workstreamFeatures = (prefix: string, teams: [string, string, string]): FeatureTemplate[] => [
  {
    name: `${prefix}: discovery and design`,
    description: "Confirm scope, current state, target operating outcomes and design decisions.",
    storyPoints: 20,
    priority: "high",
    acceptanceCriteria: ["Scope and accountable owners are agreed.", "Design decisions and dependencies are recorded.", "The linked Business Case measures have named owners."],
    stories: [
      { name: "Confirm business scope and baseline", description: "Document in-scope processes, users, baseline and exclusions.", storyPoints: 8, assignedTeam: teams[0], tasks: [
        { name: "Map current process and handoffs", description: "Record the current workflow and control points.", effortHours: 24, assignee: "Business analyst", skills: ["process-analysis", "documentation"] },
        { name: "Confirm baseline and measurement owner", description: "Reconcile the approved case baseline with the accountable measure owner.", effortHours: 16, assignee: "Value lead", skills: ["benefit-measurement", "stakeholder-management"] },
      ] },
      { name: "Approve solution and delivery design", description: "Agree target design, delivery boundaries and acceptance approach.", storyPoints: 12, assignedTeam: teams[1], tasks: [
        { name: "Document target design and dependencies", description: "Record architecture, integrations and external dependencies.", effortHours: 32, assignee: "Solution architect", skills: ["solution-architecture", "dependency-management"] },
        { name: "Define acceptance and control checks", description: "Set testable acceptance conditions and required controls.", effortHours: 20, assignee: "Control lead", skills: ["control-design", "test-planning"] },
      ] },
    ],
  },
  {
    name: `${prefix}: delivery and integration`,
    description: "Build or configure the agreed solution and integrate it with affected operations.",
    storyPoints: 34,
    priority: "high",
    acceptanceCriteria: ["Priority capabilities are delivered against the agreed scope.", "Interfaces and data handoffs pass agreed checks.", "Open defects have owners and resolution dates."],
    stories: [
      { name: "Deliver priority capabilities", description: "Implement the features required for the approved outcome.", storyPoints: 21, assignedTeam: teams[1], tasks: [
        { name: "Configure or build the first release", description: "Deliver the highest-priority capability for review.", effortHours: 40, assignee: "Delivery lead", skills: ["delivery-management", "configuration"] },
        { name: "Complete integration and data checks", description: "Validate interfaces, data mapping and exception handling.", effortHours: 32, assignee: "Integration lead", skills: ["systems-integration", "data-quality"] },
      ] },
      { name: "Prepare operating procedures", description: "Define support, escalation and business operating procedures.", storyPoints: 13, assignedTeam: teams[2], tasks: [
        { name: "Draft support and operating procedures", description: "Document ownership, service boundaries and escalation paths.", effortHours: 20, assignee: "Operations lead", skills: ["service-design", "operating-model"] },
        { name: "Review procedures with business owners", description: "Walk through the procedures and incorporate the review outcome.", effortHours: 12, assignee: "Business owner", skills: ["change-management", "review"] },
      ] },
    ],
  },
  {
    name: `${prefix}: validation and transition`,
    description: "Validate the solution, prepare users and transition into business-as-usual ownership.",
    storyPoints: 21,
    priority: "medium",
    acceptanceCriteria: ["Business acceptance is recorded.", "Support and ownership are assigned.", "The case KPIs have a first post-launch measurement date."],
    stories: [
      { name: "Complete business validation", description: "Run end-to-end testing and record business acceptance.", storyPoints: 13, assignedTeam: teams[0], tasks: [
        { name: "Execute end-to-end scenarios", description: "Test agreed scenarios and record defects or exceptions.", effortHours: 32, assignee: "Test lead", skills: ["test-execution", "quality-assurance"] },
        { name: "Obtain business acceptance", description: "Review results and capture the accountable business decision.", effortHours: 12, assignee: "Business owner", skills: ["business-acceptance", "governance"] },
      ] },
      { name: "Transition and start outcome tracking", description: "Transfer ownership and schedule the first outcome review.", storyPoints: 8, assignedTeam: teams[2], tasks: [
        { name: "Confirm support ownership and readiness", description: "Complete handover and operational-readiness checks.", effortHours: 16, assignee: "Operations lead", skills: ["service-transition", "readiness"] },
        { name: "Schedule the first KPI review", description: "Set the first post-launch measure date with the KPI owner.", effortHours: 8, assignee: "Value lead", skills: ["benefit-measurement", "reporting"] },
      ] },
    ],
  },
];

function makeTemplate(
  id: ValueProjectPlanTemplateId,
  name: string,
  description: string,
  durationDays: number,
  prefix: string,
  teams: [string, string, string],
  milestoneNames: [string, string, string, string],
  risks: ValueProjectPlanTemplate["risks"],
): ValueProjectPlanTemplate {
  return {
    id, name, description, durationDays,
    milestones: [
      { name: milestoneNames[0], fraction: 0.12, deliverables: ["Scope, owners and delivery plan"] },
      { name: milestoneNames[1], fraction: 0.38, deliverables: ["Approved design and first delivery increment"] },
      { name: milestoneNames[2], fraction: 0.72, deliverables: ["Integrated solution and completed validation"] },
      { name: milestoneNames[3], fraction: 1, deliverables: ["Operational handover and first outcome review"] },
    ],
    resources: [
      { role: "Project manager", allocation: 50, team: "Delivery", skills: ["planning", "dependency-management"] },
      { role: "Business owner", allocation: 20, team: "Business", skills: ["decision-making", "business-acceptance"] },
      { role: teams[1], allocation: 60, team: "Technology", skills: ["solution-design", "delivery"] },
      { role: "Change and adoption lead", allocation: 30, team: "Change", skills: ["communications", "training"] },
    ],
    risks,
    features: workstreamFeatures(prefix, teams),
  };
}

export const VALUE_PROJECT_PLAN_TEMPLATES: readonly ValueProjectPlanTemplate[] = [
  makeTemplate(
    "standard-delivery",
    "Business project delivery",
    "A complete plan for a cross-functional business or capital/expense initiative.",
    120,
    "Business delivery",
    ["Business analysis", "Solution delivery", "Operations"],
    ["Initiate and confirm scope", "Design and plan approval", "Build and business validation", "Operational handover"],
    [
      { name: "Scope or dependency changes affect delivery", probability: "medium", impact: "high", mitigation: "Review scope and dependency changes at the regular delivery checkpoint; record an owner and impact before accepting a change." },
      { name: "Business readiness delays adoption", probability: "medium", impact: "medium", mitigation: "Include business owners in acceptance, training and operational-readiness reviews before transition." },
    ],
  ),
  makeTemplate(
    "sap-erp-transformation",
    "SAP / ERP transformation",
    "A phased implementation plan covering process design, configuration, data migration, integration, testing and transition.",
    180,
    "SAP delivery",
    ["Process design", "SAP configuration", "Business operations"],
    ["Mobilize and confirm scope", "Process and solution design", "Configure, migrate and integrate", "Test, deploy and transition"],
    [
      { name: "Data migration defects affect cutover readiness", probability: "medium", impact: "high", mitigation: "Profile source data early, reconcile migration totals and require business sign-off before cutover." },
      { name: "Process decisions or integrations delay configuration", probability: "medium", impact: "high", mitigation: "Maintain a decision log and dependency owners; escalate unresolved design decisions at the delivery checkpoint." },
    ],
  ),
  makeTemplate(
    "ai-data-delivery",
    "AI / data delivery",
    "A governed delivery plan covering data readiness, solution validation, human controls, monitoring and operational adoption.",
    120,
    "AI and data delivery",
    ["Data and business analysis", "AI solution delivery", "Operations"],
    ["Confirm use case and data readiness", "Design controls and solution", "Validate, integrate and pilot", "Operationalize and review outcomes"],
    [
      { name: "Data quality or access limits solution performance", probability: "medium", impact: "high", mitigation: "Profile representative data, document access constraints and define a quality threshold before pilot entry." },
      { name: "Human oversight or monitoring is incomplete", probability: "medium", impact: "high", mitigation: "Define accountable reviewers, escalation routes and ongoing performance monitoring before operational use." },
    ],
  ),
];

export function getValueProjectPlanTemplate(id: string | null | undefined) {
  return VALUE_PROJECT_PLAN_TEMPLATES.find(template => template.id === id) || null;
}

export function instantiateValueProjectPlan(
  templateId: string | null | undefined,
  intake: BusinessCaseIntake,
  approvedAt: Date,
) {
  const template = getValueProjectPlanTemplate(templateId);
  if (!template) throw new Error("Choose a valid project plan template before creating the project.");

  const startDate = new Date(approvedAt);
  const minimumEnd = startDate.getTime() + 30 * 24 * 60 * 60 * 1000;
  const requestedDates = intake.measures
    .map(measure => new Date(`${measure.targetDate}T00:00:00.000Z`))
    .filter(date => Number.isFinite(date.getTime()) && date.getTime() >= minimumEnd);
  const endDate = requestedDates.length
    ? new Date(Math.max(...requestedDates.map(date => date.getTime())))
    : new Date(startDate.getTime() + template.durationDays * 24 * 60 * 60 * 1000);
  const duration = endDate.getTime() - startDate.getTime();
  const milestones = template.milestones.map(milestone => ({
    name: milestone.name,
    targetDate: new Date(startDate.getTime() + Math.round(duration * milestone.fraction)),
    deliverables: milestone.deliverables,
  }));

  return {
    template,
    startDate,
    endDate,
    milestones,
    features: template.features,
    resources: template.resources,
    risks: [
      ...template.risks,
      { name: `Delivery dependencies for ${intake.name}`, probability: "medium", impact: "medium", mitigation: intake.risksAndMitigations },
    ],
  };
}
