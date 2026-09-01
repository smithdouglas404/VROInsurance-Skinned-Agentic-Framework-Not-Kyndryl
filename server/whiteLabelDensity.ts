/**
 * White-Label Density Enforcement
 * ===============================
 * Makes every freshly applied (or re-applied) tenant self-level to the flagship
 * DENSITY bar instead of coming out of the wizard as a thin skeleton.
 *
 * The wizard seeds whatever research/grounded-facts happen to provide; that is
 * usually BELOW the per-project ratios documented in
 * `docs/WHITE_LABEL_ONBOARDING_PROMPT.md` §12. This pass runs a per-project
 * audit and DETERMINISTICALLY backfills only the deficit for the volume tables
 * (features+stories, resources, milestones, dependencies, interventions) so the
 * portfolio matches the reference flagships (AXA, Burns & McDonnell, WTW, Tokio
 * Marine).
 *
 * Properties:
 *  - CREDIT-FREE: pure deterministic generators, no AI calls (the executive-
 *    insight trigger is the one optional AI step and is tightly gated).
 *  - IDEMPOTENT: counts existing rows per project and only adds the shortfall,
 *    using deterministic ids + ON CONFLICT DO NOTHING, so a second run is a
 *    no-op. (Re-applies purge+reseed first, so it simply re-levels the fresh
 *    rows.)
 *  - CURRENCY-AWARE: monetary fields use the tenant's configured currency symbol.
 *  - NON-BLOCKING + gated off in tests/CI via SKIP_DENSITY_FILL=1 (also honors
 *    the existing SKIP_STRATEGY_RESEARCH=1 master test off-switch).
 */
import { and, eq, like, sql } from "drizzle-orm";
import { db } from "./db";
import {
  whiteLabelConfigs,
  divisions as divisionsTable,
  projects as projectsTable,
  projectFinancials as projectFinancialsTable,
  features as featuresTable,
  stories as storiesTable,
  resources as resourcesTable,
  milestones as milestonesTable,
  dependencies as dependenciesTable,
  interventions as interventionsTable,
} from "@shared/schema";
import { getActiveConfigId, getCurrencySymbolForCode } from "./storage";
import { projectDatesForStatus } from "./whiteLabelEnrichment";

// ---------------------------------------------------------------------------
// Portfolio breadth target: every OPERATING (leaf) division must anchor at
// least this many projects. Top-level segments and other container divisions
// (those that are a parent of another division) are skipped — in the flagship
// data model projects attach to the leaf operating units, not the segment
// containers, and each leaf already sits at ~3–5 projects.
// ---------------------------------------------------------------------------
export const PROJECTS_PER_DIVISION_FLOOR = 3;

// ---------------------------------------------------------------------------
// Density targets (§12 bar). `min` is the floor below which we backfill; when a
// project is below the floor we top it up to `target` (the mid-band).
// ---------------------------------------------------------------------------
export const DENSITY_TARGETS = {
  features: { min: 3, target: 4 },
  storiesPerFeature: 3,
  resources: { min: 6, target: 7 },
  milestones: { min: 3, target: 4 },
  dependencies: { min: 2, target: 3 },
  interventions: { min: 12, target: 15 },
} as const;

/**
 * Pure: how many rows to add for one project given what it already has. Returns
 * 0 when the project already meets the floor; otherwise the count needed to
 * reach `target`. Unit-tested.
 */
export function densityTopUp(current: number, min: number, target: number): number {
  if (current >= min) return 0;
  return Math.max(0, target - current);
}

export interface CompleteProjectMetricsInput {
  id: string;
  status?: string | null;
  budgetTotal?: string | null;
  budgetSpent?: string | null;
  expectedRoi?: string | null;
  roiValue?: string | null;
  scopeTotal?: number | null;
  scopeDelivered?: number | null;
  deliverablesTotal?: number | null;
  deliverablesDone?: number | null;
  velocity?: string | null;
  predictability?: string | null;
  flowEfficiency?: string | null;
}

export interface CompleteProjectMetricsResult {
  budgetTotal: number;
  budgetSpent: number;
  expectedRoi: number;
  realizedRoi: number;
  scopeTotal: number;
  scopeDelivered: number;
  deliverablesTotal: number;
  deliverablesDone: number;
  velocity: number;
  predictability: number;
  flowEfficiency: number;
  capitalex: number;
  opex: number;
  contingency: number;
  npv: number;
  irr: number;
  paybackMonths: number;
}

/**
 * Pure: given a tenant's divisions, return the ids of the LEAF operating units —
 * divisions that are NOT a parent of any other division. Projects anchor here,
 * not on the segment/container rows. A flat company (no parent links) returns
 * every division as a leaf. Unit-tested.
 */
export function leafDivisionIds(
  divs: { id: string; parentId: string | null }[],
): Set<string> {
  const parents = new Set<string>();
  for (const d of divs) if (d.parentId) parents.add(d.parentId);
  return new Set(divs.filter((d) => !parents.has(d.id)).map((d) => d.id));
}

// ---------------------------------------------------------------------------
// Deterministic pseudo-randomness — stable for a given (projectId, kind, index)
// so re-runs produce identical rows (idempotent) without any global RNG state.
// ---------------------------------------------------------------------------
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
const pick = <T>(arr: readonly T[], seed: string): T => arr[hashStr(seed) % arr.length];
const numFrom = (seed: string, lo: number, hi: number): number =>
  lo + (hashStr(seed) % (hi - lo + 1));
const decimalFrom = (seed: string, loTenths: number, hiTenths: number): number =>
  numFrom(seed, loTenths, hiTenths) / 10;

const positiveNumber = (value: unknown): number | null => {
  const parsed = Number.parseFloat(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};
const plausibleNumber = (value: unknown, min: number, max: number): number | null => {
  const parsed = positiveNumber(value);
  return parsed != null && parsed >= min && parsed <= max ? parsed : null;
};

/**
 * Produce a complete, non-zero, internally consistent modeled metric set for a
 * project. Existing plausible values win; only missing/zero values are filled.
 * The project id makes every generated value stable while avoiding repeated
 * cookie-cutter numbers across rows.
 */
export function completeProjectMetrics(
  project: CompleteProjectMetricsInput,
): CompleteProjectMetricsResult {
  const seed = project.id;
  const status = (project.status || "active").toLowerCase().trim();
  const baseProgress =
    status === "completed"
      ? numFrom(`${seed}:progress`, 94, 100)
      : status === "planning"
        ? numFrom(`${seed}:progress`, 8, 24)
        : status === "at-risk" || status === "delayed" || status === "critical"
          ? numFrom(`${seed}:progress`, 28, 52)
          : numFrom(`${seed}:progress`, 42, 76);
  const progress = baseProgress / 100;

  const budgetTotal = plausibleNumber(project.budgetTotal, 0.5, 500) ?? decimalFrom(`${seed}:budget`, 65, 1450);
  const currentSpent = plausibleNumber(project.budgetSpent, 0.1, budgetTotal);
  const budgetSpent = Math.min(
    budgetTotal,
    currentSpent ?? Math.max(0.1, budgetTotal * progress * decimalFrom(`${seed}:burn`, 88, 106) / 10),
  );
  const expectedRoi = plausibleNumber(project.expectedRoi, 3, 80) ?? decimalFrom(`${seed}:expected-roi`, 115, 385);
  const currentRealizedRoi = plausibleNumber(
    project.roiValue,
    0.1,
    expectedRoi * (status === "completed" ? 1.2 : 1),
  );
  const realizedRoi = Math.min(
    expectedRoi * (status === "completed" ? 1.08 : 0.92),
    currentRealizedRoi ?? Math.max(0.1, expectedRoi * progress * decimalFrom(`${seed}:roi-progress`, 62, 88) / 10),
  );

  const scopeTotal = Math.round(
    plausibleNumber(project.scopeTotal, 5, 5000) ?? numFrom(`${seed}:scope`, 72, 420),
  );
  const currentScopeDelivered = plausibleNumber(project.scopeDelivered, 1, scopeTotal);
  const scopeDelivered = Math.min(
    scopeTotal,
    Math.max(1, Math.round(currentScopeDelivered ?? scopeTotal * progress)),
  );
  const deliverablesTotal = Math.round(
    plausibleNumber(project.deliverablesTotal, 2, 200) ?? numFrom(`${seed}:deliverables`, 8, 24),
  );
  const currentDeliverablesDone = plausibleNumber(project.deliverablesDone, 1, deliverablesTotal);
  const deliverablesDone = Math.min(
    deliverablesTotal,
    Math.max(1, Math.round(currentDeliverablesDone ?? deliverablesTotal * progress)),
  );

  const capitalex = budgetTotal * numFrom(`${seed}:capex-share`, 48, 62) / 100;
  const contingency = budgetTotal * numFrom(`${seed}:contingency-share`, 7, 12) / 100;
  const opex = Math.max(0.1, budgetTotal - capitalex - contingency);

  return {
    budgetTotal: Math.round(budgetTotal * 10) / 10,
    budgetSpent: Math.round(budgetSpent * 10) / 10,
    expectedRoi: Math.round(expectedRoi * 10) / 10,
    realizedRoi: Math.round(realizedRoi * 10) / 10,
    scopeTotal,
    scopeDelivered,
    deliverablesTotal,
    deliverablesDone,
    velocity: plausibleNumber(project.velocity, 5, 200) ?? numFrom(`${seed}:velocity`, 24, 62),
    predictability: plausibleNumber(project.predictability, 35, 100) ?? numFrom(`${seed}:predictability`, status === "at-risk" ? 58 : 68, status === "at-risk" ? 76 : 94),
    flowEfficiency: plausibleNumber(project.flowEfficiency, 15, 85) ?? numFrom(`${seed}:flow`, status === "at-risk" ? 28 : 38, status === "at-risk" ? 46 : 66),
    capitalex: Math.round(capitalex * 10) / 10,
    opex: Math.round(opex * 10) / 10,
    contingency: Math.round(contingency * 10) / 10,
    npv: Math.round(budgetTotal * (expectedRoi / 100) * decimalFrom(`${seed}:npv-horizon`, 18, 32) * 10) / 10,
    irr: Math.round(decimalFrom(`${seed}:irr`, 118, 342) * 10) / 10,
    paybackMonths: numFrom(`${seed}:payback`, 16, 46),
  };
}

// ---------------------------------------------------------------------------
// Content pools (mirror the flagship distributions). Templated but varied —
// the same shapes the reference tenants use.
// ---------------------------------------------------------------------------
const ROLE_POOL = [
  "Solution Architect",
  "Release Train Engineer",
  "Scrum Master",
  "Senior Developer",
  "Business Analyst",
  "DevOps Engineer",
  "QA Engineer",
  "Product Owner",
  "Data Engineer",
  "UX Designer",
  "Change Manager",
  "Technical Lead",
] as const;
const ROLE_SKILLS: Record<string, string[]> = {
  "Solution Architect": ["Architecture", "Cloud", "Integration", "SAFe"],
  "Release Train Engineer": ["SAFe", "PI Planning", "Facilitation", "Lean-Agile"],
  "Scrum Master": ["Scrum", "Facilitation", "Coaching", "Jira"],
  "Senior Developer": ["TypeScript", "APIs", "Testing", "CI/CD"],
  "Business Analyst": ["Requirements", "Process Mapping", "Stakeholder Mgmt"],
  "DevOps Engineer": ["CI/CD", "Kubernetes", "Observability", "IaC"],
  "QA Engineer": ["Test Automation", "Quality", "Regression", "Performance"],
  "Product Owner": ["Product Strategy", "Backlog", "User Stories", "Prioritization"],
  "Data Engineer": ["ETL", "SQL", "Data Modeling", "Pipelines"],
  "UX Designer": ["User Research", "Prototyping", "Design Systems"],
  "Change Manager": ["OCM", "Adoption", "Comms", "Training"],
  "Technical Lead": ["Architecture", "Mentoring", "Code Review", "Delivery"],
};
const ALLOCATIONS = ["100%", "80%", "75%", "60%", "50%"] as const;

const MILESTONE_POOL = [
  { name: "Discovery & Architecture Complete", deliverable: "Solution design & roadmap baselined" },
  { name: "PI Planning Complete", deliverable: "Program increment objectives committed" },
  { name: "MVP Release", deliverable: "Minimum viable product live to pilot users" },
  { name: "Integration & UAT", deliverable: "End-to-end integration verified, UAT signed off" },
  { name: "Go-Live / Production Release", deliverable: "Production cutover & hypercare started" },
  { name: "Value Realization Review", deliverable: "Benefits tracked against business case" },
] as const;

const DEP_POOL = [
  { name: "Shared platform integration", type: "technical", impact: "Blocks downstream delivery if platform APIs slip" },
  { name: "Cross-team resource sharing", type: "resource", impact: "Delivery slows if shared specialists are unavailable" },
  { name: "Data migration handoff", type: "data", impact: "Reporting/analytics blocked until data is migrated" },
  { name: "Vendor delivery milestone", type: "vendor", impact: "Timeline at risk if vendor milestone is late" },
  { name: "Security & compliance sign-off", type: "compliance", impact: "Go-live blocked without compliance approval" },
  { name: "Upstream API contract", type: "technical", impact: "Integration rework if contract changes late" },
] as const;
const DEP_STATUS = ["green", "green", "amber", "amber", "red"] as const;

// Context handed to each intervention builder so the generated title /
// description / action / impact reference THIS project (its short name, its
// team, one of its real features, and a deterministic constrained discipline)
// instead of reusing one verbatim template across every project. All inputs
// are real portfolio artifacts — this grounds the agent recommendation, it
// does not fabricate company-specific facts.
type IntvCtx = {
  shortName: string;
  team: string;
  feature: string;
  discipline: string;
};
type IntvContent = { title: string; description: string; action: string; impact: string };
type IntvKind = { type: string; agent: string; build: (c: IntvCtx) => IntvContent };

// Constrained skill referenced by capacity / risk recommendations. Picked
// deterministically per intervention so even repeated kinds within one project
// read differently.
const DISCIPLINE_POOL = [
  "backend engineering",
  "data engineering",
  "QA automation",
  "UX design",
  "DevOps",
  "integration architecture",
  "business analysis",
  "change management",
  "security engineering",
  "product ownership",
] as const;

export const INTERVENTION_KINDS: readonly IntvKind[] = [
  {
    type: "budget",
    agent: "Budget Agent",
    build: (c) => ({
      title: `Budget variance on ${c.shortName}`,
      description: `Forecast spend on ${c.shortName} is trending above the approved baseline for this period.`,
      action: `Re-baseline the ${c.shortName} budget and review ${c.feature} scope for low-value workstreams.`,
      impact: `Protects margin on ${c.shortName} and avoids an end-of-quarter overrun.`,
    }),
  },
  {
    type: "timeline",
    agent: "Schedule Agent",
    build: (c) => ({
      title: `Schedule slippage on ${c.shortName}`,
      description: `Critical-path milestones for ${c.feature} are drifting beyond their committed dates.`,
      action: `Resequence ${c.feature} on ${c.shortName} and add a focused recovery sprint for the ${c.team}.`,
      impact: `Recovers the ${c.shortName} go-live date and protects its committed PI objectives.`,
    }),
  },
  {
    type: "resource",
    agent: "Resource Agent",
    build: (c) => ({
      title: `Capacity gap on ${c.shortName}`,
      description: `${c.team} capacity in ${c.discipline} is below the demand needed to hit ${c.shortName} sprint goals.`,
      action: `Rebalance ${c.discipline} allocations on ${c.shortName} and onboard a contractor for the gap.`,
      impact: `Restores ${c.team} velocity and reduces burnout risk on ${c.shortName}.`,
    }),
  },
  {
    type: "dependency",
    agent: "Dependency Agent",
    build: (c) => ({
      title: `Cross-team dependency risk on ${c.shortName}`,
      description: `An upstream dependency for ${c.feature} is amber and threatens the ${c.shortName} plan.`,
      action: `Escalate the ${c.feature} dependency for ${c.shortName} at the ART sync and agree a firm hand-off date.`,
      impact: `Prevents a cascade delay from ${c.shortName} into dependent value streams.`,
    }),
  },
  {
    type: "quality",
    agent: "Quality Agent",
    build: (c) => ({
      title: `Quality threshold breach on ${c.shortName}`,
      description: `Defect escape rate and rework on ${c.feature} are above the quality guardrail.`,
      action: `Add automated regression coverage for ${c.feature} on ${c.shortName} and a hardening sprint.`,
      impact: `Reduces production incidents on ${c.shortName} and rework cost.`,
    }),
  },
  {
    type: "risk",
    agent: "Risk Agent",
    build: (c) => ({
      title: `Emerging delivery risk on ${c.shortName}`,
      description: `A new risk on ${c.shortName} could impact ${c.feature} scope or compliance.`,
      action: `Assign a mitigation owner for ${c.shortName} and track ${c.discipline} exposure to closure.`,
      impact: `Keeps ${c.shortName} risk exposure within the agreed appetite.`,
    }),
  },
] as const;
const SEVERITY = ["medium", "medium", "medium", "high", "high", "critical"] as const;
const INTV_STATUS = ["pending", "pending", "approved", "approved", "dismissed", "executing"] as const;

const FEATURE_THEMES = [
  { suffix: "Platform Foundation", crit: "Core platform capabilities are available and stable" },
  { suffix: "Integration Layer", crit: "Key systems are integrated with verified data flow" },
  { suffix: "Reporting & Analytics", crit: "Stakeholders have accurate, self-serve reporting" },
  { suffix: "Process Automation", crit: "Manual steps are automated end-to-end" },
  { suffix: "Governance & Controls", crit: "Controls and audit trails meet policy requirements" },
] as const;
const STORY_STEPS = [
  "Define requirements & acceptance",
  "Implement core capability",
  "Integration & end-to-end testing",
  "Documentation & handoff",
] as const;
const FEATURE_STATUS = ["backlog", "in-progress", "in-progress", "done"] as const;
const STORY_STATUS = ["backlog", "in-progress", "done"] as const;
const PRIORITY = ["high", "medium", "medium", "low"] as const;

const themeOf = (name: string): string => name.split(" ").slice(0, 3).join(" ").trim() || name;
const teamOf = (name: string): string => `${name.split(" ").slice(0, 2).join(" ")} Team`;

// Industry-typical transformation initiatives used to bring an operating
// division up to the project floor. Templated against the division name and
// labelled in the description so they read as plausible portfolio work (never
// fabricated company-specific facts). Distinct theme per index so a division
// that needs several does not get duplicates.
const INITIATIVE_POOL = [
  {
    suffix: "Digital Transformation Program",
    status: "active",
    objective: "Modernize core operations and digital channels",
    outcome: "Faster cycle times and improved customer experience",
  },
  {
    suffix: "AI-Powered Operations",
    status: "active",
    objective: "Embed AI/automation into day-to-day operations",
    outcome: "Lower operating cost and higher productivity",
  },
  {
    suffix: "Cloud Modernization",
    status: "at-risk",
    objective: "Migrate legacy platforms to a scalable cloud foundation",
    outcome: "Resilient, elastic, lower-TCO platform",
  },
  {
    suffix: "Data & Analytics Platform",
    status: "active",
    objective: "Establish trusted, self-serve data and reporting",
    outcome: "Faster, evidence-based decisions",
  },
  {
    suffix: "Customer Experience Reinvention",
    status: "planning",
    objective: "Redesign key customer journeys end-to-end",
    outcome: "Higher satisfaction and retention",
  },
  {
    suffix: "Process Automation Initiative",
    status: "active",
    objective: "Automate high-volume manual processes",
    outcome: "Reduced rework and processing time",
  },
  {
    suffix: "Cybersecurity & Resilience Uplift",
    status: "active",
    objective: "Strengthen security posture and operational resilience",
    outcome: "Reduced risk exposure and audit findings",
  },
  {
    suffix: "ESG & Compliance Modernization",
    status: "planning",
    objective: "Modernize controls and ESG/regulatory reporting",
    outcome: "Stronger compliance and transparent reporting",
  },
] as const;
const INSURANCE_INITIATIVE_POOL = [
  {
    suffix: "Underwriting Workbench Modernization",
    status: "active",
    objective: "Unify risk selection, pricing evidence and referral workflows",
    outcome: "Faster underwriting decisions with stronger portfolio controls",
  },
  {
    suffix: "Broker Quote-to-Bind Enablement",
    status: "active",
    objective: "Streamline broker submission, quote and bind journeys",
    outcome: "Higher digital placement conversion and lower handling effort",
  },
  {
    suffix: "Claims Intake & Triage Transformation",
    status: "active",
    objective: "Digitize first notice of loss and automate claims triage",
    outcome: "Shorter claims cycle time and improved customer outcomes",
  },
  {
    suffix: "Policy Servicing Automation",
    status: "active",
    objective: "Automate endorsements, renewals and policy servicing controls",
    outcome: "Reduced rework and faster broker and customer service",
  },
  {
    suffix: "Pricing & Exposure Analytics",
    status: "active",
    objective: "Improve pricing insight and accumulation monitoring",
    outcome: "Stronger risk-adjusted growth and portfolio visibility",
  },
  {
    suffix: "Fraud & Claims Leakage Reduction",
    status: "at-risk",
    objective: "Strengthen fraud detection and claims leakage controls",
    outcome: "Lower avoidable claims cost with fair customer treatment",
  },
  {
    suffix: "Regulatory Reporting Controls",
    status: "planning",
    objective: "Automate evidence, lineage and regulatory reporting workflows",
    outcome: "More reliable compliance reporting and audit readiness",
  },
  {
    suffix: "Customer Self-Service & Retention",
    status: "active",
    objective: "Improve digital servicing and retention journeys",
    outcome: "Higher self-service adoption and customer retention",
  },
  {
    suffix: "Core Platform Resilience",
    status: "at-risk",
    objective: "Modernize core insurance platforms and resilience controls",
    outcome: "More reliable change delivery and lower operational risk",
  },
  {
    suffix: "Insurance Data & AI Enablement",
    status: "planning",
    objective: "Establish governed insurance data products and AI services",
    outcome: "Faster analytics delivery with controlled AI adoption",
  },
] as const;
const PROJ_PRIORITY = ["high", "high", "medium", "medium", "low"] as const;
const safeStageFor = (status: string): string =>
  status === "completed"
    ? "done"
    : status === "planning"
      ? "analyzing"
      : status === "at-risk" || status === "delayed"
        ? "implementing"
        : "implementing";

type ProjectRow = typeof projectsTable.$inferSelect;

function statusProgressFraction(status: string | null): number {
  switch ((status || "").toLowerCase().trim()) {
    case "completed":
      return 1;
    case "delayed":
    case "at-risk":
      return 0.4;
    case "planning":
      return 0.1;
    default:
      return 0.55;
  }
}

// Count existing rows per project (one grouped query per table).
async function countByProject(
  table: typeof resourcesTable | typeof milestonesTable | typeof dependenciesTable | typeof featuresTable,
  configId: string,
): Promise<Map<string, number>> {
  const rows = await db
    .select({ pid: table.projectId, c: sql<number>`count(*)::int` })
    .from(table as any)
    .where(eq(table.configId, configId))
    .groupBy(table.projectId);
  return new Map(rows.map((r) => [r.pid as string, Number(r.c)]));
}

async function countInterventionsByProject(configId: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ pid: interventionsTable.projectId, c: sql<number>`count(*)::int` })
    .from(interventionsTable)
    .where(eq(interventionsTable.configId, configId))
    .groupBy(interventionsTable.projectId);
  const m = new Map<string, number>();
  for (const r of rows) if (r.pid) m.set(r.pid as string, Number(r.c));
  return m;
}

// Count existing stories per FEATURE (so we can top up wizard-seeded features
// that have features-at-floor but few/no stories — story depth is independent of
// whether THIS run created the feature).
async function countStoriesByFeature(configId: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ fid: storiesTable.featureId, c: sql<number>`count(*)::int` })
    .from(storiesTable)
    .where(eq(storiesTable.configId, configId))
    .groupBy(storiesTable.featureId);
  const m = new Map<string, number>();
  for (const r of rows) if (r.fid) m.set(r.fid as string, Number(r.c));
  return m;
}

export interface DensityResult {
  resources: number;
  milestones: number;
  dependencies: number;
  features: number;
  stories: number;
  interventions: number;
  insightsTriggered: boolean;
}

/**
 * Audit a tenant against the §12 density bar and deterministically backfill any
 * per-project shortfall. Credit-free, idempotent, currency-aware. Gated off in
 * tests/CI. Non-blocking failures are swallowed by the caller.
 */
export async function ensureTenantDensity(
  configId: string,
  opts?: { skipAi?: boolean },
): Promise<DensityResult> {
  const empty: DensityResult = {
    resources: 0,
    milestones: 0,
    dependencies: 0,
    features: 0,
    stories: 0,
    interventions: 0,
    insightsTriggered: false,
  };

  if (process.env.SKIP_DENSITY_FILL === "1" || process.env.SKIP_STRATEGY_RESEARCH === "1") {
    return empty;
  }

  const cfg = await db
    .select({ currency: whiteLabelConfigs.currency })
    .from(whiteLabelConfigs)
    .where(eq(whiteLabelConfigs.id, configId));
  const sym = getCurrencySymbolForCode(cfg[0]?.currency ?? "USD");

  const projects = await db
    .select()
    .from(projectsTable)
    .where(eq(projectsTable.configId, configId));
  if (!projects.length) return empty;
  const projectIds = projects.map((p) => p.id);

  const [resCounts, msCounts, depCounts, featCounts, intvCounts, storyCounts, existingFeatures] =
    await Promise.all([
      countByProject(resourcesTable, configId),
      countByProject(milestonesTable, configId),
      countByProject(dependenciesTable, configId),
      countByProject(featuresTable, configId),
      countInterventionsByProject(configId),
      countStoriesByFeature(configId),
      db
        .select({
          id: featuresTable.id,
          name: featuresTable.name,
          projectId: featuresTable.projectId,
          status: featuresTable.status,
        })
        .from(featuresTable)
        .where(eq(featuresTable.configId, configId)),
    ]);

  // Pre-existing (wizard-seeded) features grouped by project, so we can raise
  // their story depth even when the project's feature count is already at floor.
  const featuresByProject = new Map<string, typeof existingFeatures>();
  for (const f of existingFeatures) {
    if (!f.projectId) continue;
    const arr = featuresByProject.get(f.projectId) ?? [];
    arr.push(f);
    featuresByProject.set(f.projectId, arr);
  }

  const result: DensityResult = { ...empty };

  for (let pi = 0; pi < projects.length; pi++) {
    const p = projects[pi];
    const theme = themeOf(p.name);
    const team = teamOf(p.name);
    const progress = statusProgressFraction(p.status);

    // --- Resources -------------------------------------------------------
    const resHave = resCounts.get(p.id) ?? 0;
    const resAdd = densityTopUp(resHave, DENSITY_TARGETS.resources.min, DENSITY_TARGETS.resources.target);
    for (let i = 0; i < resAdd; i++) {
      const idx = resHave + i;
      const role = ROLE_POOL[idx % ROLE_POOL.length];
      const seed = `${p.id}:res:${idx}`;
      await db
        .insert(resourcesTable)
        .values({
          id: `${p.id}-dfres-${idx}`,
          projectId: p.id,
          name: `${role} - ${p.name.split(" ")[0]}`,
          role,
          allocation: pick(ALLOCATIONS, seed),
          team,
          skills: JSON.stringify(ROLE_SKILLS[role] ?? ["Domain Expertise"]),
          costRate: `${sym}${numFrom(seed, 8, 14) * 100}/day`,
          configId,
        })
        .onConflictDoNothing();
      result.resources++;
    }

    // --- Milestones ------------------------------------------------------
    const msHave = msCounts.get(p.id) ?? 0;
    const msAdd = densityTopUp(msHave, DENSITY_TARGETS.milestones.min, DENSITY_TARGETS.milestones.target);
    const start = p.startDate ? new Date(p.startDate) : new Date();
    const end = p.endDate ? new Date(p.endDate) : new Date(Date.now() + 1000 * 60 * 60 * 24 * 365);
    const span = Math.max(1, end.getTime() - start.getTime());
    const totalMs = msHave + msAdd;
    for (let i = 0; i < msAdd; i++) {
      const idx = msHave + i;
      const tmpl = MILESTONE_POOL[idx % MILESTONE_POOL.length];
      const frac = (idx + 1) / (totalMs + 1);
      const targetDate = new Date(start.getTime() + span * frac);
      const status = frac <= progress ? "completed" : frac - progress < 0.25 ? "on-track" : "pending";
      await db
        .insert(milestonesTable)
        .values({
          id: `${p.id}-dfms-${idx}`,
          projectId: p.id,
          name: `${theme} — ${tmpl.name}`,
          targetDate,
          deliverables: tmpl.deliverable,
          piNumber: `PI-${idx + 1}`,
          status,
          configId,
        })
        .onConflictDoNothing();
      result.milestones++;
    }

    // --- Dependencies ----------------------------------------------------
    const depHave = depCounts.get(p.id) ?? 0;
    const depAdd = densityTopUp(depHave, DENSITY_TARGETS.dependencies.min, DENSITY_TARGETS.dependencies.target);
    for (let i = 0; i < depAdd; i++) {
      const idx = depHave + i;
      const tmpl = DEP_POOL[idx % DEP_POOL.length];
      const seed = `${p.id}:dep:${idx}`;
      // Point at a different project in the portfolio when one exists.
      const targetProjectId =
        projectIds.length > 1 ? projectIds[(pi + idx + 1) % projectIds.length] : null;
      await db
        .insert(dependenciesTable)
        .values({
          id: `${p.id}-dfdep-${idx}`,
          projectId: p.id,
          name: tmpl.name,
          dependencyType: tmpl.type,
          status: pick(DEP_STATUS, seed),
          description: `${tmpl.name} required for ${theme}.`,
          targetProjectId: targetProjectId === p.id ? null : targetProjectId,
          impactIfDelayed: tmpl.impact,
          configId,
        })
        .onConflictDoNothing();
      result.dependencies++;
    }

    // --- Features (+ stories) -------------------------------------------
    // Names of features created in this pass, so the intervention context below
    // can reference a real feature even for projects that started with none.
    const addedFeatNames: string[] = [];
    const featHave = featCounts.get(p.id) ?? 0;
    const featAdd = densityTopUp(featHave, DENSITY_TARGETS.features.min, DENSITY_TARGETS.features.target);
    for (let i = 0; i < featAdd; i++) {
      const idx = featHave + i;
      const t = FEATURE_THEMES[idx % FEATURE_THEMES.length];
      const seed = `${p.id}:feat:${idx}`;
      const status = pick(FEATURE_STATUS, seed);
      const pts = numFrom(seed, 8, 34);
      const done = status === "done" ? pts : status === "in-progress" ? Math.floor(pts * 0.5) : 0;
      const featureId = `${p.id}-dffeat-${idx}`;
      addedFeatNames.push(`${theme} ${t.suffix}`);
      await db
        .insert(featuresTable)
        .values({
          id: featureId,
          projectId: p.id,
          name: `${theme} ${t.suffix}`,
          description: `${t.suffix} for ${p.name}.`,
          status,
          storyPoints: String(pts),
          completedPoints: String(done),
          priority: pick(PRIORITY, seed),
          targetPi: `PI-${(idx % 4) + 1}`,
          acceptanceCriteria: t.crit,
          wsjfScore: String(numFrom(seed, 5, 25)),
          configId,
        })
        .onConflictDoNothing();
      result.features++;

      // Stories for each backfilled feature.
      for (let s = 0; s < DENSITY_TARGETS.storiesPerFeature; s++) {
        const sSeed = `${featureId}:story:${s}`;
        const step = STORY_STEPS[s % STORY_STEPS.length];
        const sStatus =
          status === "done" ? "done" : s === 0 ? "done" : pick(STORY_STATUS, sSeed);
        await db
          .insert(storiesTable)
          .values({
            id: `${featureId}-dfst-${s}`,
            featureId,
            projectId: p.id,
            name: `${step} — ${t.suffix}`,
            description: `${step} for ${theme} ${t.suffix}.`,
            status: sStatus,
            storyPoints: String(numFrom(sSeed, 2, 8)),
            sprint: `Sprint ${numFrom(sSeed, 1, 12)}`,
            assignedTeam: team,
            acceptanceCriteria: t.crit,
            configId,
          })
          .onConflictDoNothing();
        result.stories++;
      }
    }

    // --- Stories on PRE-EXISTING features --------------------------------
    // New features above already ship with `storiesPerFeature` stories. Wizard-
    // seeded features can be at the feature floor yet have few/no stories, so
    // raise each existing feature to the story floor independently.
    const existing = featuresByProject.get(p.id) ?? [];
    for (const f of existing) {
      const sHave = storyCounts.get(f.id) ?? 0;
      const sAdd = densityTopUp(
        sHave,
        DENSITY_TARGETS.storiesPerFeature,
        DENSITY_TARGETS.storiesPerFeature,
      );
      const fname = f.name || `${theme} Feature`;
      const featDone = (f.status || "").toLowerCase() === "done";
      for (let j = 0; j < sAdd; j++) {
        const idx = sHave + j;
        const sSeed = `${f.id}:story:${idx}`;
        const step = STORY_STEPS[idx % STORY_STEPS.length];
        const sStatus = featDone ? "done" : idx === 0 ? "done" : pick(STORY_STATUS, sSeed);
        await db
          .insert(storiesTable)
          .values({
            id: `${f.id}-dfst-${idx}`,
            featureId: f.id,
            projectId: p.id,
            name: `${step} — ${fname}`,
            description: `${step} for ${fname}.`,
            status: sStatus,
            storyPoints: String(numFrom(sSeed, 2, 8)),
            sprint: `Sprint ${numFrom(sSeed, 1, 12)}`,
            assignedTeam: team,
            acceptanceCriteria: `${fname} meets its acceptance criteria.`,
            configId,
          })
          .onConflictDoNothing();
        result.stories++;
      }
    }

    // --- Interventions ---------------------------------------------------
    // Each density intervention's text is built from THIS project's context
    // (short name, team, one of its own features, a deterministic discipline)
    // so the "Proactive Actions" / "AI Agent" cards never read identically
    // across projects — and repeated kinds within a project differ too.
    // Feature names this project can reference: pre-existing + any just created.
    const projFeatureNames = [
      ...(featuresByProject.get(p.id) ?? [])
        .map((f) => f.name)
        .filter((n): n is string => !!n),
      ...addedFeatNames,
    ];
    const buildIntvCtx = (idx: number): IntvCtx => {
      const ctxSeed = `${p.id}:intv:${idx}`;
      const feature = projFeatureNames.length
        ? pick(projFeatureNames, `${ctxSeed}:feat`)
        : theme;
      // shortName is the FULL project name (unique within a tenant) so every
      // builder's title/action/impact differs across projects — guarding against
      // same-prefix collisions a truncated label would allow.
      return {
        shortName: p.name,
        team,
        feature,
        discipline: pick(DISCIPLINE_POOL, `${ctxSeed}:disc`),
      };
    };

    // Refresh any pre-existing density interventions so a re-apply / backfill
    // differentiates them per project. Touches ONLY our `-dfintv-` rows, and on
    // those updates ONLY the presentational fields that drive the cards —
    // type/title/description/suggestedAction/impact and agentSource (the "AI
    // Agent" label). Stateful fields (status, approval, severity, confidence,
    // triggerSource) and every non-density (wizard / curated / simulation) row
    // are left intact.
    const existingDf = await db
      .select({ id: interventionsTable.id })
      .from(interventionsTable)
      .where(
        and(
          eq(interventionsTable.configId, configId),
          like(interventionsTable.id, `${p.id}-dfintv-%`),
        ),
      );
    for (const row of existingDf) {
      const m = /-dfintv-(\d+)$/.exec(row.id);
      if (!m) continue;
      const idx = parseInt(m[1], 10);
      const kind = INTERVENTION_KINDS[idx % INTERVENTION_KINDS.length];
      const c = kind.build(buildIntvCtx(idx));
      await db
        .update(interventionsTable)
        .set({
          type: kind.type,
          title: c.title,
          description: c.description,
          suggestedAction: c.action,
          impact: c.impact,
          agentSource: kind.agent,
        })
        .where(eq(interventionsTable.id, row.id));
    }

    const intvHave = intvCounts.get(p.id) ?? 0;
    const intvAdd = densityTopUp(intvHave, DENSITY_TARGETS.interventions.min, DENSITY_TARGETS.interventions.target);
    for (let i = 0; i < intvAdd; i++) {
      const idx = intvHave + i;
      const kind = INTERVENTION_KINDS[idx % INTERVENTION_KINDS.length];
      const seed = `${p.id}:intv:${idx}`;
      const severity = pick(SEVERITY, seed);
      const status = pick(INTV_STATUS, `${seed}:status`);
      const now = new Date();
      const approvedAt = status === "approved" ? now : null;
      const dismissedAt = status === "dismissed" ? now : null;
      const c = kind.build(buildIntvCtx(idx));
      await db
        .insert(interventionsTable)
        .values({
          id: `${p.id}-dfintv-${idx}`,
          type: kind.type,
          severity,
          title: c.title,
          description: c.description,
          projectId: p.id,
          projectName: p.name,
          confidence: `0.${numFrom(seed, 78, 96)}`,
          suggestedAction: c.action,
          impact: c.impact,
          status,
          agentSource: kind.agent,
          isAutonomous: "false",
          selfApproved: "false",
          triggerSource: idx % 2 === 0 ? "agent_detection" : "metric_breach",
          approvedBy: status === "approved" ? "Portfolio Lead" : null,
          approvedAt,
          dismissedBy: status === "dismissed" ? "Portfolio Lead" : null,
          dismissedAt,
          configId,
        })
        .onConflictDoNothing();
      result.interventions++;
    }
  }

  // Executive insights — generated only when this tenant is the ACTIVE config
  // (generateExecutiveInsights resolves the active config internally), so a
  // freshly applied company gets its first insight without contaminating other
  // tenants. Tightly gated + non-blocking; one AI call at most.
  if (!opts?.skipAi) {
    try {
      const active = await getActiveConfigId();
      if (active === configId) {
        const { generateExecutiveInsights } = await import("./executiveInsights");
        await generateExecutiveInsights(true);
        result.insightsTriggered = true;
      }
    } catch (e: any) {
      console.warn(`[Density] executive-insight trigger skipped (non-blocking): ${e.message}`);
    }
  }

  const total =
    result.resources +
    result.milestones +
    result.dependencies +
    result.features +
    result.stories +
    result.interventions;
  console.log(
    `[Density] tenant ${configId.substring(0, 8)} leveled to §12 bar: +${result.resources} resources, +${result.milestones} milestones, +${result.dependencies} dependencies, +${result.features} features, +${result.stories} stories, +${result.interventions} interventions (${total} rows; insights=${result.insightsTriggered})`,
  );
  return result;
}

export interface ProjectFloorResult {
  projects: number;
  divisionsTopUp: number;
}

/**
 * Ensure every project has complete non-zero delivery and financial metrics.
 * Values are explicitly modeled portfolio telemetry: deterministic, varied by
 * project, currency-aware, and internally consistent.
 */
export async function ensureProjectDataCompleteness(
  configId: string,
): Promise<{ projectsUpdated: number; financialsUpserted: number; generatedProjectsRenamed: number }> {
  if (process.env.SKIP_DENSITY_FILL === "1" || process.env.SKIP_STRATEGY_RESEARCH === "1") {
    return { projectsUpdated: 0, financialsUpserted: 0, generatedProjectsRenamed: 0 };
  }

  return db.transaction(async (tx) => {
    const rows = await tx.select().from(projectsTable).where(eq(projectsTable.configId, configId));
    const existingFinancials = await tx
      .select()
      .from(projectFinancialsTable)
      .where(eq(projectFinancialsTable.configId, configId));
    const financialByProject = new Map(existingFinancials.map((row) => [row.projectId, row]));
    const divisions = await tx
      .select({ id: divisionsTable.id, name: divisionsTable.name })
      .from(divisionsTable)
      .where(eq(divisionsTable.configId, configId));
    const divisionNames = new Map(divisions.map((division) => [division.id, division.name]));
    const config = await tx
      .select({ industry: whiteLabelConfigs.industry })
      .from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.id, configId));
    const initiativePool = /insurance|insurer|property.*casualty/i.test(config[0]?.industry ?? "")
      ? INSURANCE_INITIATIVE_POOL
      : INITIATIVE_POOL;
    let projectsUpdated = 0;
    let financialsUpserted = 0;
    let generatedProjectsRenamed = 0;
    const usedGeneratedNames = new Set<string>();

    for (const project of [...rows].sort((a, b) => a.id.localeCompare(b.id))) {
      const generatedMatch = project.id.match(/-segproj-(\d+)$/);
      let generatedProjectCopy: { name: string; description: string } | undefined;
      if (generatedMatch && project.divisionId) {
        const divisionName = divisionNames.get(project.divisionId) ?? "Enterprise";
        const namePrefix = themeOf(divisionName);
        const offset = hashStr(`${project.id}:initiative-offset`) % initiativePool.length;
        let initiative = initiativePool[offset];
        let candidateName = `${namePrefix} ${initiative.suffix}`;
        for (let step = 0; step < initiativePool.length; step++) {
          const candidate = initiativePool[(offset + step) % initiativePool.length];
          const nextName = `${namePrefix} ${candidate.suffix}`;
          if (!usedGeneratedNames.has(nextName.toLowerCase())) {
            initiative = candidate;
            candidateName = nextName;
            break;
          }
        }
        if (usedGeneratedNames.has(candidateName.toLowerCase())) {
          const sameDivisionCount = [...usedGeneratedNames].filter((name) =>
            name.startsWith(`${namePrefix.toLowerCase()} `),
          ).length;
          candidateName = `${candidateName} — Wave ${Math.floor(sameDivisionCount / initiativePool.length) + 2}`;
          while (usedGeneratedNames.has(candidateName.toLowerCase())) {
            candidateName = `${candidateName}A`;
          }
        }
        generatedProjectCopy = {
          name: candidateName,
          description: `${initiative.objective} for ${divisionName}. Modeled portfolio initiative; financial and delivery values are planning telemetry, not reported company results.`,
        };
        usedGeneratedNames.add(generatedProjectCopy.name.toLowerCase());
        generatedProjectsRenamed++;
      }
      // Generated floor projects contain modeled telemetry by definition. Rebuild
      // their metrics from the stable project id so legacy repeated seed values do
      // not survive remediation. Curated/researched projects preserve good values.
      const modeled = completeProjectMetrics(
        generatedMatch
          ? {
              id: project.id,
              status: project.status,
            }
          : project,
      );
      await tx
        .update(projectsTable)
        .set({
          ...generatedProjectCopy,
          budgetTotal: String(modeled.budgetTotal),
          budgetSpent: String(modeled.budgetSpent),
          expectedRoi: `${modeled.expectedRoi}%`,
          roiValue: `${modeled.realizedRoi}%`,
          scopeTotal: modeled.scopeTotal,
          scopeDelivered: modeled.scopeDelivered,
          deliverablesTotal: modeled.deliverablesTotal,
          deliverablesDone: modeled.deliverablesDone,
          velocity: String(modeled.velocity),
          predictability: `${modeled.predictability}%`,
          flowEfficiency: `${modeled.flowEfficiency}%`,
        })
        .where(and(eq(projectsTable.id, project.id), eq(projectsTable.configId, configId)));
      projectsUpdated++;

      const existingFinancial = generatedMatch ? undefined : financialByProject.get(project.id);
      const existingCapex = positiveNumber(existingFinancial?.capitalex);
      const existingOpex = positiveNumber(existingFinancial?.opex);
      const existingContingency = positiveNumber(existingFinancial?.contingency);
      const existingCostTotal = (existingCapex ?? 0) + (existingOpex ?? 0) + (existingContingency ?? 0);
      const existingCostMixIsPlausible =
        existingCapex != null &&
        existingOpex != null &&
        existingContingency != null &&
        existingCostTotal >= modeled.budgetTotal * 0.97 &&
        existingCostTotal <= modeled.budgetTotal * 1.03 &&
        existingCapex / existingCostTotal >= 0.2 &&
        existingCapex / existingCostTotal <= 0.8 &&
        existingContingency / existingCostTotal >= 0.03 &&
        existingContingency / existingCostTotal <= 0.2;
      const existingNpv = positiveNumber(existingFinancial?.npv);
      const existingIrr = positiveNumber(existingFinancial?.irr);
      const existingPayback = positiveNumber(existingFinancial?.paybackMonths);
      const financialValues = {
        projectId: project.id,
        configId,
        capitalex: String(existingCostMixIsPlausible ? existingCapex : modeled.capitalex),
        opex: String(existingCostMixIsPlausible ? existingOpex : modeled.opex),
        contingency: String(existingCostMixIsPlausible ? existingContingency : modeled.contingency),
        npv: String(existingNpv != null && existingNpv <= modeled.budgetTotal * 4 ? existingNpv : modeled.npv),
        irr: `${existingIrr != null && existingIrr >= 5 && existingIrr <= 60 ? existingIrr : modeled.irr}%`,
        paybackMonths: String(existingPayback != null && existingPayback >= 6 && existingPayback <= 84 ? existingPayback : modeled.paybackMonths),
      };
      await tx
        .insert(projectFinancialsTable)
        .values(financialValues)
        .onConflictDoUpdate({
          target: projectFinancialsTable.projectId,
          set: {
            capitalex: financialValues.capitalex,
            opex: financialValues.opex,
            contingency: financialValues.contingency,
            npv: financialValues.npv,
            irr: financialValues.irr,
            paybackMonths: financialValues.paybackMonths,
            configId,
          },
        });
      financialsUpserted++;
    }

    return { projectsUpdated, financialsUpserted, generatedProjectsRenamed };
  });
}

/**
 * Ensure every OPERATING (leaf) division anchors at least
 * `PROJECTS_PER_DIVISION_FLOOR` projects, generating the deficit as
 * deterministic, currency-aware, industry-typical transformation initiatives.
 *
 * Runs BEFORE the realism + depth passes so the generated projects pick up
 * realistic numbers and full feature/story/resource/milestone depth like any
 * other project. Credit-free, idempotent (deterministic ids + ON CONFLICT DO
 * NOTHING), multi-tenant safe, gated off in tests/CI. Container/segment rows
 * (a parent of another division) are skipped — projects anchor on leaves.
 */
export async function ensureSegmentProjectFloor(
  configId: string,
  floor: number = PROJECTS_PER_DIVISION_FLOOR,
): Promise<ProjectFloorResult> {
  const empty: ProjectFloorResult = { projects: 0, divisionsTopUp: 0 };
  if (process.env.SKIP_DENSITY_FILL === "1" || process.env.SKIP_STRATEGY_RESEARCH === "1") {
    return empty;
  }

  const divs = await db
    .select({ id: divisionsTable.id, name: divisionsTable.name, parentId: divisionsTable.parentId })
    .from(divisionsTable)
    .where(eq(divisionsTable.configId, configId));
  if (!divs.length) return empty;

  const leaves = leafDivisionIds(divs);

  const cfg = await db
    .select({ currency: whiteLabelConfigs.currency, industry: whiteLabelConfigs.industry })
    .from(whiteLabelConfigs)
    .where(eq(whiteLabelConfigs.id, configId));
  const sym = getCurrencySymbolForCode(cfg[0]?.currency ?? "USD");
  const initiativePool = /insurance|insurer|property.*casualty/i.test(cfg[0]?.industry ?? "")
    ? INSURANCE_INITIATIVE_POOL
    : INITIATIVE_POOL;

  // Existing project counts per division.
  const projRows = await db
    .select({ divisionId: projectsTable.divisionId, c: sql<number>`count(*)::int` })
    .from(projectsTable)
    .where(eq(projectsTable.configId, configId))
    .groupBy(projectsTable.divisionId);
  const projByDiv = new Map<string, number>();
  for (const r of projRows) if (r.divisionId) projByDiv.set(r.divisionId, Number(r.c));

  const result: ProjectFloorResult = { ...empty };

  for (const d of [...divs].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!leaves.has(d.id)) continue; // skip segment/container divisions
    const have = projByDiv.get(d.id) ?? 0;
    const add = densityTopUp(have, floor, floor);
    if (add <= 0) continue;
    result.divisionsTopUp++;

    for (let i = 0; i < add; i++) {
      const idx = have + i;
      const divisionOffset = hashStr(`${d.id}:initiative-offset`) % initiativePool.length;
      const tmpl = initiativePool[(divisionOffset + idx) % initiativePool.length];
      const seed = `${d.id}:proj:${idx}`;
      const status = tmpl.status;
      const projectId = `${d.id}-segproj-${idx}`;
      const { startDate, endDate } = projectDatesForStatus(status);
      const budgetTotal = numFrom(seed, 8, 60);
      const progress = statusProgressFraction(status);
      const budgetSpent = Math.round(budgetTotal * progress);
      const expectedRoi = numFrom(`${seed}:roi`, 15, 45);
      const scopeTotal = numFrom(`${seed}:scope`, 60, 220);
      const scopeDelivered = Math.round(scopeTotal * progress);

      await db
        .insert(projectsTable)
        .values({
          id: projectId,
          name: `${themeOf(d.name)} ${tmpl.suffix}`,
          description: `${tmpl.objective} for ${d.name}. Modeled portfolio initiative; financial and delivery values are planning telemetry, not reported company results.`,
          status,
          divisionId: d.id,
          priority: pick(PROJ_PRIORITY, seed),
          startDate,
          endDate,
          safeStage: safeStageFor(status),
          expectedRoi: `${expectedRoi}%`,
          budgetTotal: String(budgetTotal),
          budgetSpent: String(budgetSpent),
          budgetUnit: `${sym}m`,
          okrObjective: tmpl.objective,
          okrKeyResult: tmpl.outcome,
          okrProgress: Math.round(progress * 100),
          scopeTotal,
          scopeDelivered,
          scopeUnit: "story points",
          keyOutcomes: tmpl.outcome,
          configId,
        })
        .onConflictDoNothing();

      // Exactly one financials row per project (the §12 bar).
      await db
        .insert(projectFinancialsTable)
        .values({
          projectId,
          capitalex: String(Math.round(budgetTotal * 0.6)),
          opex: String(Math.round(budgetTotal * 0.4)),
          contingency: String(Math.max(1, Math.round(budgetTotal * 0.1))),
          npv: String(Math.round(budgetTotal * (expectedRoi / 100))),
          irr: `${numFrom(`${seed}:irr`, 9, 22)}%`,
          paybackMonths: String(numFrom(`${seed}:pb`, 12, 36)),
          configId,
        })
        .onConflictDoNothing();

      result.projects++;
    }
  }

  console.log(
    `[Density] tenant ${configId.substring(0, 8)} project floor (>=${floor}/leaf division): +${result.projects} projects across ${result.divisionsTopUp} divisions`,
  );
  return result;
}
