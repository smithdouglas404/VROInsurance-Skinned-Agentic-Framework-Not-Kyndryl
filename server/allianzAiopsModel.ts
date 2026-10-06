import type { Incident, Project } from "@shared/schema";

export const PLANNING_AIOPS_NOTICE =
  "Synthetic planning AIOps data — service associations, SLO targets and telemetry are modeled, not observed production monitoring.";
export const ALLIANZ_AIOPS_NOTICE = PLANNING_AIOPS_NOTICE;

export function aiopsHash(value: string): number {
  let hash = 2166136261;
  for (const character of value) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return hash >>> 0;
}

export function buildSyntheticIncidentResolution(
  incident: Pick<Incident, "id" | "startedAt" | "timeline">,
  now: Date,
) {
  if (!incident.startedAt || incident.startedAt.getTime() >= now.getTime()) return null;
  const timeline = incident.timeline ?? [];
  const recorded = timeline.find(event => /resolv/i.test(String(event.action ?? "")) &&
    Number.isFinite(new Date(String(event.ts)).getTime()));
  const modeledTime = incident.startedAt.getTime() + (45 + aiopsHash(incident.id) % 136) * 60000;
  const resolvedAt = recorded ? new Date(String(recorded.ts)) : new Date(Math.min(modeledTime, now.getTime()));
  if (resolvedAt < incident.startedAt || resolvedAt > now) return null;
  return {
    resolvedAt,
    timeline: recorded ? timeline : [...timeline, {
      ts: resolvedAt.toISOString(), actor: "AIOps (simulated)", action: "resolved",
      detail: "Synthetic demo resolution event; duration is a modeled scenario, not observed incident history.",
    }],
  };
}

// Primary associations for the existing synthetic catalog, following the
// service.projectId pattern used by Prudential and the curated tenant seeds.
export const ALLIANZ_CATALOG_PROJECTS: Readonly<Record<string, string>> = {
  "lifeportal-online": "Asia Pacific (Life/Health) Digital Transformation Program",
  "claims-pred-engine": "Human-reviewed P&C claims document triage",
  "esg-compliance-hub": "Global Insurance Lines, ESG & Compliance Modernization",
  "iam-manager": "Global Insurance Lines, Cybersecurity & Resilience Uplift",
  "premium-underwriting-api": "P&C renewal underwriting referral workbench",
  "policyflow-platform": "Global Insurance Lines, Customer Experience Reinvention",
};

function domainFor(name: string): { domain: string; label: string } {
  const rules: Array<[RegExp, string, string]> = [
    [/claim/i, "claims", "Claims Workflow Service"],
    [/underwrit/i, "underwriting", "Underwriting Decision Service"],
    [/premium|reconciliation|contribution|arrears|settlement/i, "payments", "Settlement & Reconciliation Service"],
    [/cyber|resilien|third-party|security/i, "resilience", "Resilience Control Service"],
    [/data|analytics|lineage|emissions/i, "data", "Data & Analytics Service"],
    [/investment|asset management/i, "investment", "Investment Operations Service"],
    [/climate|esg|compliance|low-carbon/i, "governance", "Risk & Compliance Service"],
    [/cloud|platform/i, "platform", "Platform Operations Service"],
    [/customer|policy|adviser|beneficiary|distribution|servicing|handoff/i, "digital", "Digital Journey Service"],
    [/ai|automation|operations/i, "automation", "Automation Workflow Service"],
  ];
  const match = rules.find(([pattern]) => pattern.test(name));
  return match ? { domain: match[1], label: match[2] } : { domain: "workflow", label: "Delivery Workflow Service" };
}

/** Shared planning-service construction; the legacy export below is an alias. */
export function buildPlanningProjectService(
  configId: string,
  project: Pick<Project, "id" | "name"> & Partial<Pick<Project, "status">>,
) {
  const suffix = aiopsHash(project.id).toString(36);
  const proposed = project.status === "planning" || (project.status == null && project.id.includes("-modeled-work-"));
  const domain = domainFor(project.name);
  const health = aiopsHash(`${project.id}:health`) % 100;
  const syntheticPackage = project.id.includes("-modeled-work-");
  const status = proposed ? "healthy" : project.status === "critical" || project.status === "blocked"
    ? "down" : syntheticPackage && project.status != null
    ? project.status === "at-risk" || project.status === "delayed"
      ? "degraded"
      : "healthy"
    : health < 82 ? "healthy" : health < 99 ? "degraded" : "down";
  const region = /asia pacific/i.test(project.name) ? "asia-pacific"
    : /german|western.*southern/i.test(project.name) ? "europe"
    : /usa/i.test(project.name) ? "us" : "global";
  return {
    id: `${configId}-aiops-project-${suffix}`,
    configId,
    projectId: project.id,
    name: `${domain.label} — ${project.name}`,
    slug: `project-${domain.domain}-${suffix}`,
    tier: /customer|policy|claim|underwrit|adviser|servicing|distribution/i.test(project.name) ? "tier-1" : "tier-2",
    domain: domain.domain,
    owner: "Modeled project service owner",
    region,
    status,
    slo: {
      latencyMs: 160 + aiopsHash(`${project.id}:latency`) % 341,
      errorRate: Number((0.002 + (aiopsHash(`${project.id}:error`) % 70) / 10000).toFixed(4)),
      availability: Number((0.995 + (aiopsHash(`${project.id}:availability`) % 50) / 10000).toFixed(4)),
      source: "simulated",
      observed: false,
    },
    description: `${proposed
      ? "Modeled target service for a proposed work package; this does not indicate deployment or delivery completion."
      : `Illustrative operating service for ${project.name}.`} ${PLANNING_AIOPS_NOTICE}`,
  };
}

export const buildAllianzProjectService = buildPlanningProjectService;
