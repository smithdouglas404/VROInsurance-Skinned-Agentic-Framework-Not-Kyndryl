import type { VroAccountingPolicy, VroObjectiveProject } from "./vroObjectives";

export type VroServiceCatalogProject = Pick<
  VroObjectiveProject,
  | "projectId"
  | "name"
  | "divisionId"
  | "divisionName"
  | "valueStreamId"
  | "cases"
  | "annualTechRunEuros"
  | "annualAmortizationEuros"
  | "workloadUnits"
  | "annualVolume"
  | "slaHours"
  | "slaTargetHours"
  | "qualityPercent"
  | "qualityTargetPercent"
  | "investmentEuros"
>;

export interface VroServiceCatalogEntry {
  id: string;
  name: string;
  purpose: string;
  itilActivities: string[];
  serviceHub: string;
  operatingEntity: string;
  provider: string;
  projects: {
    id: string;
    name: string;
    valueStreamId: string | null;
    businessCases: { id: string; name: string }[];
    annualTechnologyCostEuros: number;
    workloadUnits: { unit: string; annualVolume: number; costPerUnitEuros: number }[];
    slaHours?: number;
    slaTargetHours?: number;
    qualityPercent?: number;
    qualityTargetPercent?: number;
  }[];
  annualTechnologyCostEuros: number;
}

const ITIL_SERVICE_VALUE_CHAIN = [
  "Plan",
  "Improve",
  "Engage",
  "Design & transition",
  "Obtain / build",
  "Deliver & support",
];

const SERVICE_TYPES = [
  {
    id: "claims",
    name: "Claims processing",
    purpose: "Handle claims intake, triage, assessment and settlement work.",
    provider: "Claims service partner",
    matches: /\bclaims?\b|settlement|claim triage/i,
    activities: ["Engage", "Design & transition", "Deliver & support", "Improve"],
  },
  {
    id: "policy",
    name: "Policy and renewal servicing",
    purpose: "Process policy applications, renewals, endorsements and servicing requests.",
    provider: "Group Shared Services",
    matches: /\bpolicy\b|renewal|endorsement|application/i,
    activities: ["Engage", "Design & transition", "Deliver & support", "Improve"],
  },
  {
    id: "documents",
    name: "Document and data services",
    purpose: "Extract, validate, route and remediate operational documents and records.",
    provider: "Document processing provider",
    matches: /document|extraction|records?|data remediation/i,
    activities: ["Plan", "Engage", "Obtain / build", "Deliver & support", "Improve"],
  },
  {
    id: "risk-controls",
    name: "Risk and control services",
    purpose: "Operate compliance, resilience, risk review and control-testing workflows.",
    provider: "Group Risk & Controls",
    matches: /\bDORA\b|risk|control|compliance|resilience|audit/i,
    activities: ["Plan", "Engage", "Design & transition", "Deliver & support", "Improve"],
  },
  {
    id: "technology",
    name: "Digital and AI platform services",
    purpose: "Build and operate shared digital, cloud, analytics and AI capabilities.",
    provider: "Cloud and AI platform providers",
    matches: /\bAI\b|digital|cloud|platform|analytics|automation|technology/i,
    activities: ["Plan", "Design & transition", "Obtain / build", "Deliver & support", "Improve"],
  },
  {
    id: "operations",
    name: "Business operations services",
    purpose: "Support measurable business operations where a more specific service type does not apply.",
    provider: "Group Shared Services",
    matches: /.*/,
    activities: [...ITIL_SERVICE_VALUE_CHAIN],
  },
];

function serviceType(project: VroServiceCatalogProject) {
  const text = `${project.name} ${project.cases.map(item => item.name).join(" ")}`;
  return SERVICE_TYPES.find(candidate => candidate.matches.test(text)) ?? SERVICE_TYPES[SERVICE_TYPES.length - 1];
}

export function buildVroServiceCatalog(
  projects: VroServiceCatalogProject[],
  policy: VroAccountingPolicy,
): VroServiceCatalogEntry[] {
  const unique = [...new Map(projects.map(project => [project.projectId, project])).values()];
  const entries = new Map<string, VroServiceCatalogEntry>();
  for (const project of unique) {
    const type = serviceType(project);
    const operatingEntity = project.divisionName?.trim() || "Group";
    const serviceHub = project.divisionName?.trim()
      ? `${project.divisionName.trim()} Service Hub`
      : "Group Service Hub";
    const id = `${type.id}:${project.divisionId ?? "group"}`;
    const projectAmortization = project.investmentEuros *
      policy.capitalizableImplementationPercent / 100 / policy.capitalizationYears;
    const projectCost = project.annualTechRunEuros + projectAmortization;
    const workloadUnits = project.workloadUnits ?? [{ unit: "work items", annualVolume: project.annualVolume }];
    const unambiguousUnits = workloadUnits.length === 1
      ? [{
        unit: workloadUnits[0].unit,
        annualVolume: workloadUnits[0].annualVolume,
        costPerUnitEuros: workloadUnits[0].annualVolume > 0 ? projectCost / workloadUnits[0].annualVolume : 0,
      }]
      : [];
    const mappedProject = {
      id: project.projectId,
      name: project.name,
      valueStreamId: project.valueStreamId,
      businessCases: project.cases,
      annualTechnologyCostEuros: projectCost,
      workloadUnits: unambiguousUnits,
      ...(project.slaHours !== undefined ? { slaHours: project.slaHours } : {}),
      ...(project.slaTargetHours !== undefined ? { slaTargetHours: project.slaTargetHours } : {}),
      ...(project.qualityPercent !== undefined ? { qualityPercent: project.qualityPercent } : {}),
      ...(project.qualityTargetPercent !== undefined ? { qualityTargetPercent: project.qualityTargetPercent } : {}),
    };
    const entry = entries.get(id) ?? {
      id,
      name: type.name,
      purpose: type.purpose,
      itilActivities: type.activities,
      serviceHub,
      operatingEntity,
      provider: type.provider,
      projects: [],
      annualTechnologyCostEuros: 0,
    };
    entry.projects.push(mappedProject);
    entry.annualTechnologyCostEuros += projectCost;
    entries.set(id, entry);
  }
  return [...entries.values()].sort((a, b) => a.name.localeCompare(b.name) || a.operatingEntity.localeCompare(b.operatingEntity));
}

