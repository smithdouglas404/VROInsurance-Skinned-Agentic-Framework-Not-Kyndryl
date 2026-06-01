import { storage } from "./storage";
import type { TenantScopedStorage } from "./storage";
import { getGroundedFacts, saveGroundedFacts, emptyGroundedFacts } from "./documentGrounding";

const TOKIO_CFG = "46a7ab82-d8f9-4efa-9cfa-ae043321960c";

interface SvcSeedX {
  slug: string;
  name: string;
  tier: "tier-0" | "tier-1" | "tier-2" | "tier-3";
  domain: string;
  owner: string;
  region: string;
  status?: "healthy" | "degraded" | "down";
  description?: string;
  slo?: { latencyMs: number; errorRate: number; availability: number };
  linkedProjectKeyword?: string[];
}

const SERVICES: SvcSeedX[] = [
  { slug: "tmnl-life-portal", name: "TMNL Life Member Portal", tier: "tier-0", domain: "domestic-life", owner: "TMNL Digital", region: "tokyo",
    description: "Direct-to-consumer life insurance portal for ~5M domestic Japan life policyholders.",
    slo: { latencyMs: 350, errorRate: 0.005, availability: 0.999 },
    linkedProjectKeyword: ["TMNL", "Domestic Life", "Five Priority"] },
  { slug: "tmnf-quoting", name: "TMNF Auto & Fire Quoting", tier: "tier-0", domain: "domestic-nonlife", owner: "TMNF Digital", region: "tokyo",
    status: "degraded",
    description: "Tokio Marine & Nichido Fire quoting, bind, and policy issuance for auto + fire personal lines.",
    slo: { latencyMs: 300, errorRate: 0.005, availability: 0.999 },
    linkedProjectKeyword: ["TMNF", "Domestic", "Auto", "Combined Ratio"] },
  { slug: "drive-agent-telematics", name: "Drive Agent Telematics Edge", tier: "tier-0", domain: "telematics", owner: "Drive Agent Eng", region: "tokyo",
    description: "Real-time connected-car telematics ingestion + behavioural pricing for Drive Agent Personal.",
    slo: { latencyMs: 200, errorRate: 0.005, availability: 0.999 },
    linkedProjectKeyword: ["Drive Agent", "Telematics"] },
  { slug: "phly-customer360", name: "PHLY Customer-360 Hub", tier: "tier-0", domain: "us-specialty", owner: "PHLY Eng", region: "us-east",
    description: "Unified customer view across PHLY, HCC, and DFG US subsidiaries.",
    slo: { latencyMs: 400, errorRate: 0.005, availability: 0.998 },
    linkedProjectKeyword: ["PHLY", "Customer-360", "HCC", "DFG"] },
  { slug: "kiln-specialty-wb", name: "Kiln Specialty Workbench", tier: "tier-0", domain: "lloyds-specialty", owner: "Kiln Underwriting", region: "london",
    description: "Lloyd's Syndicate 510 specialty + cyber + cat-bond underwriting workbench.",
    slo: { latencyMs: 500, errorRate: 0.005, availability: 0.998 },
    linkedProjectKeyword: ["Kiln", "Specialty", "TMR"] },

  { slug: "tmr-re-pricing", name: "Tokio Marine Re Pricing Engine", tier: "tier-1", domain: "reinsurance", owner: "TM Re Pricing", region: "london",
    status: "degraded",
    description: "Climate-conditioned reinsurance pricing engine; serves treaty + facultative.",
    slo: { latencyMs: 600, errorRate: 0.005, availability: 0.998 },
    linkedProjectKeyword: ["Reinsurance", "Pricing", "Climate"] },
  { slug: "cat-model-gpu", name: "Catastrophe Modelling GPU Platform", tier: "tier-1", domain: "cat-modeling", owner: "Cat Risk Eng", region: "tokyo",
    status: "down",
    description: "GPU MLOps cat-modelling platform, real-time inference for typhoon / earthquake / flood scenarios.",
    slo: { latencyMs: 800, errorRate: 0.01, availability: 0.997 },
    linkedProjectKeyword: ["Catastrophe", "Cat", "GPU"] },
  { slug: "tmnf-uw-platform", name: "TMNF Underwriting & Pricing Platform", tier: "tier-1", domain: "domestic-nonlife", owner: "TMNL Pricing IT", region: "tokyo",
    description: "AI-powered underwriting + pricing engine for Tokio domestic non-life lines.",
    slo: { latencyMs: 500, errorRate: 0.005, availability: 0.998 },
    linkedProjectKeyword: ["Underwriting", "Pricing", "TMNL Domestic"] },
  { slug: "claims-stp", name: "Claims Straight-Through Processing", tier: "tier-1", domain: "claims", owner: "TMNF Claims Eng", region: "tokyo",
    status: "degraded",
    description: "Automated claims adjudication + STP for auto/fire; integrates GenAI claims copilot.",
    slo: { latencyMs: 700, errorRate: 0.01, availability: 0.998 },
    linkedProjectKeyword: ["Claims", "CSTP", "GenAI Claims"] },
  { slug: "group-iam", name: "Group Identity & SSO", tier: "tier-1", domain: "platform", owner: "Group Cyber", region: "global",
    description: "OIDC + workforce/customer SSO + step-up MFA. Floor for every Tokio customer-facing surface.",
    slo: { latencyMs: 150, errorRate: 0.001, availability: 0.9995 },
    linkedProjectKeyword: ["Identity", "Cyber", "Internal Control"] },
  { slug: "alm-platform", name: "Asset-Liability Management Platform", tier: "tier-1", domain: "finance", owner: "TMNL Finance IT", region: "tokyo",
    status: "degraded",
    description: "ALM scenario engine for IFRS-17 alignment; feeds capital + solvency reporting.",
    slo: { latencyMs: 800, errorRate: 0.01, availability: 0.998 },
    linkedProjectKeyword: ["Asset Liability", "ALM", "IFRS"] },

  { slug: "aiops-group", name: "Group IT AIOps Platform", tier: "tier-2", domain: "platform", owner: "Group IT Ops", region: "global",
    description: "Cloud + mainframe AIOps observability hub feeding every SRE on-call rotation.",
    linkedProjectKeyword: ["AiOps", "Group IT", "Observability", "SRE"] },
  { slug: "mlops-uw", name: "MLOps Underwriting & Claims Models", tier: "tier-2", domain: "data-ai", owner: "Asia/SME Data", region: "singapore",
    status: "degraded",
    description: "Model registry + serving for underwriting/claims models across Asia + SME book.",
    linkedProjectKeyword: ["MLOps", "Asia", "SME"] },
  { slug: "climate-risk-engine", name: "Climate Risk Modeling Engine", tier: "tier-2", domain: "climate", owner: "Climate Risk Office", region: "global",
    description: "Climate scenario modelling for underwriting + disclosure (TCFD / ISSB).",
    linkedProjectKeyword: ["Climate", "Disaster"] },
  { slug: "solvency-vault", name: "Solvency II / IFRS Reporting Vault", tier: "tier-2", domain: "governance", owner: "Group Risk & Capital", region: "london",
    description: "Solvency II + IFRS-17 reporting evidence store; feeds FRDA / FSA disclosure flows.",
    linkedProjectKeyword: ["Solvency", "IFRS", "FRDA", "Disclosure"] },
  { slug: "platform-edge-idp", name: "Platform Edge Internal Developer Platform", tier: "tier-2", domain: "platform", owner: "TMNL Platform Edge", region: "tokyo",
    description: "Internal developer platform — golden paths, K8s tenants, CI/CD, paved-road services.",
    linkedProjectKeyword: ["Platform Engineering", "Internal Developer", "IDP"] },
  { slug: "notify-svc", name: "Tokio Notification Service", tier: "tier-2", domain: "platform", owner: "Platform Eng", region: "global",
    description: "Email/SMS/push for member, agent, and broker communications.",
    linkedProjectKeyword: ["Distribution", "Notification"] },

  { slug: "internal-control", name: "Internal Control Reporting Portal", tier: "tier-3", domain: "governance", owner: "Group Internal Audit", region: "tokyo",
    description: "Internal-control + governance evidence portal (J-SOX aligned).",
    linkedProjectKeyword: ["Internal Control", "Governance"] },
  { slug: "frda-board-pack", name: "FRDA Board-Pack Generator", tier: "tier-3", domain: "governance", owner: "Group Risk & Governance", region: "tokyo",
    description: "Funded reinsurance disclosure agent — board-pack automation for FSA / Solvency II.",
    linkedProjectKeyword: ["FRDA", "Funded Reinsurance"] },
];

const DEPENDENCIES: Array<[string, string, "critical" | "high" | "medium" | "low"]> = [
  ["group-iam", "tmnl-life-portal", "critical"],
  ["group-iam", "tmnf-quoting", "critical"],
  ["group-iam", "drive-agent-telematics", "critical"],
  ["group-iam", "phly-customer360", "critical"],
  ["group-iam", "kiln-specialty-wb", "critical"],
  ["group-iam", "internal-control", "medium"],
  ["tmnf-uw-platform", "tmnf-quoting", "critical"],
  ["tmnf-uw-platform", "drive-agent-telematics", "high"],
  ["tmr-re-pricing", "kiln-specialty-wb", "critical"],
  ["tmr-re-pricing", "tmnf-uw-platform", "high"],
  ["cat-model-gpu", "tmr-re-pricing", "critical"],
  ["cat-model-gpu", "tmnf-uw-platform", "high"],
  ["cat-model-gpu", "climate-risk-engine", "medium"],
  ["claims-stp", "tmnf-quoting", "high"],
  ["claims-stp", "tmnl-life-portal", "high"],
  ["alm-platform", "solvency-vault", "critical"],
  ["alm-platform", "frda-board-pack", "high"],
  ["mlops-uw", "tmnf-uw-platform", "high"],
  ["mlops-uw", "claims-stp", "high"],
  ["climate-risk-engine", "tmr-re-pricing", "high"],
  ["climate-risk-engine", "kiln-specialty-wb", "medium"],
  ["aiops-group", "tmnl-life-portal", "low"],
  ["aiops-group", "tmnf-quoting", "low"],
  ["aiops-group", "tmr-re-pricing", "low"],
  ["platform-edge-idp", "tmnf-uw-platform", "medium"],
  ["platform-edge-idp", "claims-stp", "medium"],
  ["notify-svc", "tmnl-life-portal", "low"],
  ["notify-svc", "tmnf-quoting", "low"],
  ["notify-svc", "phly-customer360", "low"],
  ["solvency-vault", "frda-board-pack", "high"],
];

const INCIDENT_SEEDS: Array<{
  slugForService: string;
  title: string;
  severity: "sev1" | "sev2" | "sev3";
  status: "open" | "mitigating" | "resolved";
  symptom: string;
  rootCause?: string;
  hoursAgo: number;
}> = [
  { slugForService: "tmnf-quoting", title: "Auto quoting latency spike — Tokyo region", severity: "sev2", status: "mitigating",
    symptom: "p95 latency 2.3s vs 300ms SLO; ~12% timeout rate on auto bind submissions.",
    rootCause: "TMNF UW Platform DB connection pool exhaustion after Friday deploy.", hoursAgo: 2 },
  { slugForService: "cat-model-gpu", title: "Cat Model GPU pool degraded — typhoon-window scenario backlog", severity: "sev2", status: "open",
    symptom: "Inference queue depth >5k; treaty pricing runs queued >45min.",
    rootCause: "GPU node failure in tokyo-az-1; failover to dublin-az-2 lagging.", hoursAgo: 1 },
  { slugForService: "drive-agent-telematics", title: "Telematics ingest lag from Honshu region carriers", severity: "sev3", status: "resolved",
    symptom: "Trip-event ingestion 8min behind real-time for ~6% of devices.",
    rootCause: "Carrier-side MQTT broker maintenance window.", hoursAgo: 18 },
  { slugForService: "phly-customer360", title: "Customer-360 search returning stale data — US East", severity: "sev2", status: "resolved",
    symptom: "Search results 6h stale post-replication failure.",
    rootCause: "OpenSearch indexer crash loop; replication caught up after manual rebuild.", hoursAgo: 30 },
  { slugForService: "claims-stp", title: "GenAI claims copilot rate-limited — domestic non-life", severity: "sev3", status: "mitigating",
    symptom: "Anthropic 429s on 18% of claim adjudications; manual queue growing.",
    rootCause: "Quota burst on claude-haiku tier; throttling backoff insufficient.", hoursAgo: 5 },
  { slugForService: "tmnl-life-portal", title: "Member portal login errors — degraded SSO step-up", severity: "sev1", status: "resolved",
    symptom: "~22% of MFA challenges failed for ~14 minutes; retry succeeded.",
    rootCause: "Group IAM cert rotation race; rolled back.", hoursAgo: 72 },
  { slugForService: "tmr-re-pricing", title: "Treaty pricing run divergence — climate conditioning model v2.3", severity: "sev3", status: "open",
    symptom: "v2.3 climate-conditioned outputs differ from v2.2 by ±8% in EU windstorm bands.",
    rootCause: "Possible feature-drift in ERA5 climate inputs; under investigation.", hoursAgo: 8 },
];

const DEPLOY_GATE_SEEDS: Array<{
  slugForService: string;
  projectKeyword: string[];
  changeRef: string;
  decision: "proceed" | "hold" | "block";
  riskScore: number;
  rationale: string;
  signals: Array<{ name: string; status: "pass" | "warn" | "fail"; detail: string; weight: number }>;
}> = [
  { slugForService: "tmnf-uw-platform", projectKeyword: ["Underwriting", "Pricing"],
    changeRef: "PR #4821", decision: "hold", riskScore: 62,
    rationale: "Tier-0 pricing engine; recent incident in dependent quoting service. Hold pending follow-up validation.",
    signals: [
      { name: "Test coverage", status: "pass", detail: "92% line coverage on changed files", weight: 1 },
      { name: "Recent incident on dependents", status: "fail", detail: "TMNF Quoting sev2 in last 6h", weight: 3 },
      { name: "Change-control approval", status: "warn", detail: "CAB approval pending peer sign-off", weight: 2 },
    ] },
  { slugForService: "claims-stp", projectKeyword: ["Claims", "CSTP"],
    changeRef: "PR #4805", decision: "proceed", riskScore: 22,
    rationale: "Low-risk config change; all gates passed.",
    signals: [
      { name: "Test coverage", status: "pass", detail: "100% coverage on touched files", weight: 1 },
      { name: "Tier check", status: "pass", detail: "Tier-1; CAB async approved", weight: 2 },
      { name: "Rollback drill", status: "pass", detail: "rollback timing < 90s", weight: 1 },
    ] },
  { slugForService: "tmr-re-pricing", projectKeyword: ["Reinsurance", "Pricing", "Climate"],
    changeRef: "PR #4794", decision: "block", riskScore: 81,
    rationale: "v2.3 climate model still showing divergence vs v2.2 baseline; do not roll forward.",
    signals: [
      { name: "Backtest divergence", status: "fail", detail: "±8% in EU windstorm bands", weight: 4 },
      { name: "Test coverage", status: "warn", detail: "76% (below 85% threshold)", weight: 1 },
      { name: "Sign-off", status: "fail", detail: "Chief Actuary sign-off missing", weight: 3 },
    ] },
  { slugForService: "platform-edge-idp", projectKeyword: ["Platform"],
    changeRef: "PR #4830", decision: "proceed", riskScore: 14,
    rationale: "Internal-tier change; no customer impact.",
    signals: [
      { name: "Tier check", status: "pass", detail: "Tier-2 platform service", weight: 1 },
      { name: "Test coverage", status: "pass", detail: "94%", weight: 1 },
      { name: "Sign-off", status: "pass", detail: "Platform CAB approved", weight: 1 },
    ] },
];

export async function seedTokioObservability(): Promise<{
  servicesInserted: number;
  depsInserted: number;
  incidentsInserted: number;
  gatesInserted: number;
}> {
  const cfgId = TOKIO_CFG;
  const tenant: TenantScopedStorage = storage.scoped(cfgId);

  const existingServices = await storage.getServices(cfgId);
  const projects = await storage.getProjects(cfgId);

  const matchProject = (kws?: string[]) => {
    if (!kws || projects.length === 0) return null;
    for (const kw of kws) {
      const hit = projects.find(p => p.name.toLowerCase().includes(kw.toLowerCase()));
      if (hit) return hit.id;
    }
    return null;
  };

  const slugToId = new Map<string, string>();
  for (const s of existingServices) slugToId.set(s.slug, s.id);

  let servicesInserted = 0;
  if (existingServices.length === 0) {
    for (const s of SERVICES) {
      const projectId = matchProject(s.linkedProjectKeyword);
      const created = await tenant.createService({
        name: s.name, slug: s.slug, tier: s.tier, domain: s.domain,
        owner: s.owner, region: s.region, status: s.status || "healthy",
        slo: s.slo || { latencyMs: 300, errorRate: 0.01, availability: 0.999 },
        description: s.description,
        ...(projectId ? { projectId } : {}),
      });
      slugToId.set(s.slug, created.id);
      servicesInserted++;
    }
  }

  let depsInserted = 0;
  const existingDeps = await storage.getServiceDependencies(cfgId);
  if (existingDeps.length === 0) {
    for (const [up, down, crit] of DEPENDENCIES) {
      const upId = slugToId.get(up);
      const downId = slugToId.get(down);
      if (!upId || !downId) continue;
      await tenant.createServiceDependency({
        upstreamId: upId, downstreamId: downId, callType: "sync", criticality: crit,
      });
      depsInserted++;
    }
  }

  let incidentsInserted = 0;
  const existingIncidents = await storage.getIncidents(undefined, cfgId);
  if (existingIncidents.length === 0) {
    for (const inc of INCIDENT_SEEDS) {
      const svcId = slugToId.get(inc.slugForService);
      const svcName = SERVICES.find(s => s.slug === inc.slugForService)?.name;
      if (!svcId) continue;
      await tenant.createIncident({
        serviceId: svcId,
        serviceName: svcName,
        title: inc.title,
        severity: inc.severity,
        status: inc.status,
        symptom: inc.symptom,
        rootCause: inc.rootCause,
        startedAt: new Date(Date.now() - inc.hoursAgo * 60 * 60 * 1000),
        timeline: [
          { ts: new Date(Date.now() - inc.hoursAgo * 60 * 60 * 1000).toISOString(), actor: "AIOps", action: "detected", detail: inc.symptom },
        ],
        assignedAgents: ["sre-on-call", "service-owner"],
      });
      incidentsInserted++;
    }
  }

  let gatesInserted = 0;
  const existingGates = await storage.getDeployGates(cfgId);
  if (existingGates.length === 0) {
    for (const g of DEPLOY_GATE_SEEDS) {
      const svcId = slugToId.get(g.slugForService);
      const proj = matchProject(g.projectKeyword);
      if (!proj) continue;
      await tenant.createDeployGate({
        projectId: proj,
        serviceId: svcId,
        changeRef: g.changeRef,
        decision: g.decision,
        riskScore: g.riskScore,
        rationale: g.rationale,
        signals: g.signals,
        evaluatedBy: "observability",
      });
      gatesInserted++;
    }
  }

  // Mark health signals fully applied so the deterministic generator
  // (ensureObservabilityHealthSignals) never layers its own plan on top of this
  // curated reference seed.
  const facts = await getGroundedFacts(cfgId);
  await saveGroundedFacts(cfgId, {
    ...(facts ?? emptyGroundedFacts()),
    healthSignalsSeededAt: new Date().toISOString(),
  });

  return { servicesInserted, depsInserted, incidentsInserted, gatesInserted };
}
