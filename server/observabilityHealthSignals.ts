/**
 * Deterministic observability HEALTH-SIGNAL generator (credit-free, replay-safe).
 * =============================================================================
 * `observabilityGenerator.ts` builds each tenant a service + dependency + SOP
 * catalog, but every service is created `status:"healthy"` and NO incidents or
 * deploy gates are ever produced. The result: the Operational Health page's
 * blast-radius simulator is all-green and the Predictive Risk panel — which is
 * REAL compute over `incidents` / `deploy_gates` / service status — shows all
 * zeros for every tenant except Tokio Marine (whose curated seed has signals).
 *
 * This module gives EVERY tenant the same kind of signals Tokio's seed has, but
 * derived deterministically from that tenant's OWN services / dependencies /
 * projects — no AI, no fabricated company facts, just simulated operational
 * telemetry (latency / error-rate / saturation incidents and deploy gates).
 *
 * Deterministic per `config_id` (seeded RNG over a stable hash), so a purge +
 * reseed REPLAYS the same picks. Replay-safe & idempotent: gated by a
 * `healthSignalsSeededAt` marker in `grounded_facts`. Until the marker is set it
 * RECONCILES to the deterministic plan — adding only the missing statuses
 * (promoting only still-`healthy` services), incidents (deduped by
 * serviceId+title) and gates (deduped by serviceId+changeRef) — then sets the
 * marker after a clean pass, so an interrupted run resumes instead of being
 * skipped forever. Curated seeds opt out by setting the marker themselves. Pure
 * planner (`planHealthSignals`) is unit-tested.
 */
import { storage } from "./storage";
import { getGroundedFacts, saveGroundedFacts, emptyGroundedFacts } from "./documentGrounding";
import type { Service, ServiceDependency, Project } from "@shared/schema";

export interface PlannedIncident {
  serviceSlug: string;
  title: string;
  severity: "sev1" | "sev2" | "sev3";
  status: "open" | "mitigating" | "resolved";
  symptom: string;
  rootCause: string;
  hoursAgo: number;
}
export interface PlannedGate {
  serviceSlug: string;
  changeRef: string;
  decision: "proceed" | "hold" | "block";
  riskScore: number;
  rationale: string;
  signals: Array<{ name: string; status: "pass" | "warn" | "fail"; detail: string; weight: number }>;
}
export interface HealthPlan {
  statusBySlug: Record<string, "degraded" | "down">;
  incidents: PlannedIncident[];
  gates: PlannedGate[];
}

// --- deterministic RNG (mulberry32 over a stable string hash) ---------------
function hashSeed(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TIER_RANK: Record<string, number> = { "tier-0": 0, "tier-1": 1, "tier-2": 2, "tier-3": 3 };

const pick = <T,>(arr: T[], rng: () => number): T => arr[Math.floor(rng() * arr.length) % arr.length];

// Generic, parameterized operational templates. These are SIMULATED telemetry —
// never company facts. {name} is substituted with the service's own name.
const INCIDENT_TEMPLATES: Array<{
  title: (n: string) => string;
  symptom: string;
  rootCause: string;
  severity: PlannedIncident["severity"];
}> = [
  { title: (n) => `${n} — p95 latency breach`, severity: "sev2",
    symptom: "p95 latency 3.1x SLO; client timeouts climbing.", rootCause: "Connection-pool saturation after recent deploy." },
  { title: (n) => `${n} — elevated error rate`, severity: "sev2",
    symptom: "5xx error rate above SLO budget for >20 min.", rootCause: "Downstream dependency returning intermittent 503s." },
  { title: (n) => `${n} — availability dip below SLO`, severity: "sev1",
    symptom: "Availability dropped under the monthly SLO floor.", rootCause: "Single-AZ node failure; failover lagged." },
  { title: (n) => `${n} — request queue backlog`, severity: "sev3",
    symptom: "Work queue depth growing; processing lag rising.", rootCause: "Throughput below arrival rate during peak window." },
  { title: (n) => `${n} — cache hit-rate collapse`, severity: "sev3",
    symptom: "Cache hit-rate fell sharply; origin load doubled.", rootCause: "Cache eviction storm after config rollout." },
];

function gateSignals(decision: PlannedGate["decision"], risk: number): PlannedGate["signals"] {
  if (decision === "block") {
    return [
      { name: "Backtest / regression", status: "fail", detail: "Material divergence vs baseline.", weight: 4 },
      { name: "Test coverage", status: "warn", detail: "Below the 85% threshold.", weight: 1 },
      { name: "Sign-off", status: "fail", detail: "Required approver sign-off missing.", weight: 3 },
    ];
  }
  if (decision === "hold") {
    return [
      { name: "Test coverage", status: "pass", detail: "Above threshold on changed files.", weight: 1 },
      { name: "Recent incident on dependents", status: "fail", detail: "Open incident on a dependent service.", weight: 3 },
      { name: "Change-control approval", status: "warn", detail: "CAB approval pending peer sign-off.", weight: 2 },
    ];
  }
  return [
    { name: "Test coverage", status: "pass", detail: "Full coverage on touched files.", weight: 1 },
    { name: "Tier check", status: "pass", detail: "Change approved for this tier.", weight: 1 },
    { name: "Rollback drill", status: "pass", detail: "Rollback verified under 90s.", weight: 1 },
  ];
}

/**
 * Pure: decide which services degrade/go-down and what incidents/gates exist,
 * deterministically from `configId` + the tenant's own catalog. No DB, no AI.
 */
export function planHealthSignals(
  configId: string,
  services: Service[],
  deps: ServiceDependency[],
  projects: Project[],
): HealthPlan {
  const empty: HealthPlan = { statusBySlug: {}, incidents: [], gates: [] };
  if (services.length === 0) return empty;

  const rng = mulberry32(hashSeed(configId));

  // Stable ordering so picks are reproducible across purge + reseed (ids change,
  // slugs are deterministic from names).
  const ordered = [...services].sort((a, b) => a.slug.localeCompare(b.slug));

  // Count downstream dependents per service (a down node with dependents makes a
  // visible blast radius). Prefer those for the "down" pick.
  const dependentCount = new Map<string, number>();
  for (const d of deps) dependentCount.set(d.upstreamId, (dependentCount.get(d.upstreamId) ?? 0) + 1);

  // How many to mark unhealthy: ~20% degraded (2..5) and exactly 1 down once the
  // catalog is large enough for the "down" node to have something downstream.
  const degradedCount = Math.min(5, Math.max(2, Math.round(ordered.length * 0.2)));
  const wantDown = ordered.length >= 8 ? 1 : 0;

  // "down" candidate: a tier-1/tier-2 service WITH downstream dependents, else
  // the one with the most dependents.
  const downCandidates = [...ordered]
    .filter((s) => (dependentCount.get(s.id) ?? 0) > 0)
    .sort((a, b) => (dependentCount.get(b.id) ?? 0) - (dependentCount.get(a.id) ?? 0));
  const statusBySlug: HealthPlan["statusBySlug"] = {};
  const usedSlugs = new Set<string>();
  if (wantDown && downCandidates.length) {
    const downSvc = downCandidates[0];
    statusBySlug[downSvc.slug] = "down";
    usedSlugs.add(downSvc.slug);
  }

  // degraded picks: weight toward higher tiers (tier-0/1) for impact, but
  // deterministic. Walk a tier-sorted list and sample with the seeded rng.
  const degradedPool = ordered
    .filter((s) => !usedSlugs.has(s.slug))
    .sort((a, b) => (TIER_RANK[a.tier] ?? 2) - (TIER_RANK[b.tier] ?? 2));
  let guard = 0;
  while (Object.keys(statusBySlug).length - (wantDown ? 1 : 0) < degradedCount && degradedPool.length && guard++ < 200) {
    const idx = Math.floor(rng() * Math.min(degradedPool.length, Math.max(4, degradedCount * 2)));
    const cand = degradedPool[idx % degradedPool.length];
    if (!cand || usedSlugs.has(cand.slug)) continue;
    statusBySlug[cand.slug] = "degraded";
    usedSlugs.add(cand.slug);
  }

  // Incidents: one per unhealthy service (down -> open/sev-high; degraded ->
  // open/mitigating), plus 1-2 RESOLVED historical incidents on healthy tier-0
  // services so the timeline isn't only live fires.
  const bySlug = new Map(ordered.map((s) => [s.slug, s] as const));
  const incidents: PlannedIncident[] = [];
  const unhealthySlugs = Object.keys(statusBySlug);
  for (const slug of unhealthySlugs) {
    const svc = bySlug.get(slug)!;
    const isDown = statusBySlug[slug] === "down";
    const tpl = isDown
      ? INCIDENT_TEMPLATES[2] // availability dip (sev1)
      : pick(INCIDENT_TEMPLATES.slice(0, 2).concat(INCIDENT_TEMPLATES.slice(3)), rng);
    incidents.push({
      serviceSlug: slug,
      title: `MODELED SCENARIO — ${tpl.title(svc.name)}`,
      severity: isDown ? "sev1" : tpl.severity,
      status: isDown ? "open" : rng() < 0.5 ? "open" : "mitigating",
      symptom: `Synthetic planning signal; not observed production telemetry. ${tpl.symptom}`,
      rootCause: `Scenario assumption only; not a verified incident cause. ${tpl.rootCause}`,
      hoursAgo: 1 + Math.floor(rng() * 12),
    });
  }
  const healthyTier0 = ordered.filter((s) => !usedSlugs.has(s.slug) && s.tier === "tier-0");
  const resolvedCount = Math.min(2, healthyTier0.length);
  for (let i = 0; i < resolvedCount; i++) {
    const svc = healthyTier0[i];
    const tpl = INCIDENT_TEMPLATES[(i + 3) % INCIDENT_TEMPLATES.length];
    incidents.push({
      serviceSlug: svc.slug,
      title: `MODELED SCENARIO — ${tpl.title(svc.name)}`,
      severity: tpl.severity,
      status: "resolved",
      symptom: `Synthetic planning signal; not observed production telemetry. ${tpl.symptom}`,
      rootCause: `Scenario assumption only; not a verified incident cause. ${tpl.rootCause}`,
      hoursAgo: 24 + Math.floor(rng() * 72),
    });
  }

  // Deploy gates: prefer services linked to a project. Produce a mix of
  // block / hold / proceed so the gate panel isn't uniform.
  const projectIds = new Set(projects.map((p) => p.id));
  const gateCandidates = ordered.filter((s) => s.projectId && projectIds.has(s.projectId));
  const gatePool = gateCandidates.length ? gateCandidates : ordered.filter((s) => statusBySlug[s.slug]);
  const gateDecisions: Array<PlannedGate["decision"]> = ["block", "hold", "proceed", "proceed"];
  const gates: PlannedGate[] = [];
  const wantGates = Math.min(4, gatePool.length);
  const gateSlugsUsed = new Set<string>();
  let gIdx = 0;
  let gGuard = 0;
  while (gates.length < wantGates && gGuard++ < 200) {
    const svc = gatePool[Math.floor(rng() * gatePool.length) % gatePool.length];
    if (!svc || gateSlugsUsed.has(svc.slug)) continue;
    gateSlugsUsed.add(svc.slug);
    const decision = gateDecisions[gIdx++ % gateDecisions.length];
    const riskScore = decision === "block" ? 72 + Math.floor(rng() * 22)
      : decision === "hold" ? 45 + Math.floor(rng() * 22)
      : 8 + Math.floor(rng() * 22);
    gates.push({
      serviceSlug: svc.slug,
      changeRef: `MODELED-CHANGE-${4000 + Math.floor(rng() * 1500)}`,
      decision,
      riskScore,
      rationale: decision === "block"
        ? "MODELED deployment-gate scenario—not a real change record. Regression vs baseline is assumed unresolved; do not treat this as a production block."
        : decision === "hold"
          ? "MODELED deployment-gate scenario—not a real change record. A dependent-service incident is assumed; hold pending validation."
          : "MODELED deployment-gate scenario—not a real change record. Low-risk conditions are assumed; no production gate was evaluated.",
      signals: gateSignals(decision, riskScore),
    });
  }

  return { statusBySlug, incidents, gates };
}

/** Gate on the "fully applied" marker only — mirrors the sibling passes. */
export function shouldSeedHealthSignals(facts: { healthSignalsSeededAt?: string } | null): boolean {
  return !facts?.healthSignalsSeededAt;
}

/** Stable dedup key for an incident (deterministic title per service). */
const incidentKey = (serviceId: string | null | undefined, title: string) => `${serviceId ?? ""}::${title}`;
/** Stable dedup key for a deploy gate (deterministic changeRef per service). */
const gateKey = (serviceId: string | null | undefined, changeRef: string | null | undefined) => `${serviceId ?? ""}::${changeRef ?? ""}`;

/**
 * Ensure a tenant has Tokio-like observability health signals. Credit-free,
 * deterministic, per-config-scoped, and REPLAY-SAFE:
 *
 *  - Skips entirely once `grounded_facts.healthSignalsSeededAt` is set (fully
 *    done — also how curated seeds like Tokio opt out).
 *  - Otherwise RECONCILES to the deterministic plan: it adds only the missing
 *    statuses / incidents / gates (deduped by stable key), so a run interrupted
 *    half-way is completed on the next pass instead of being skipped forever.
 *  - Marks the tenant done only after a clean, complete reconcile.
 */
export async function ensureObservabilityHealthSignals(
  configId: string,
): Promise<{ degraded: number; down: number; incidents: number; gates: number }> {
  const zero = { degraded: 0, down: 0, incidents: 0, gates: 0 };

  const facts = await getGroundedFacts(configId);
  if (!shouldSeedHealthSignals(facts)) return zero; // already fully applied / curated

  const [services, deps, incidents, gates, projects] = await Promise.all([
    storage.getServices(configId),
    storage.getServiceDependencies(configId),
    storage.getIncidents(undefined, configId),
    storage.getDeployGates(configId),
    storage.getProjects(configId),
  ]);
  // No catalog yet → do NOT set the marker, so signals get seeded once the
  // observability catalog exists.
  if (services.length === 0) return zero;

  const plan = planHealthSignals(configId, services, deps, projects);
  const tenant = storage.scoped(configId);
  const bySlug = new Map(services.map((s) => [s.slug, s] as const));
  const statusById = new Map(services.map((s) => [s.id, s.status] as const));
  const existingIncidents = new Set(incidents.map((i) => incidentKey(i.serviceId, i.title)));
  const existingGates = new Set(gates.map((g) => gateKey(g.serviceId, g.changeRef)));

  let degraded = 0, down = 0;
  for (const [slug, status] of Object.entries(plan.statusBySlug)) {
    const svc = bySlug.get(slug);
    if (!svc) continue;
    // Only promote a service that is still healthy — never override an existing
    // degraded/down (or an operator-resolved) status.
    if (statusById.get(svc.id) === "healthy") {
      await tenant.updateServiceStatus(svc.id, status);
      if (status === "down") down++; else degraded++;
    }
  }

  let incCount = 0;
  for (const inc of plan.incidents) {
    const svc = bySlug.get(inc.serviceSlug);
    if (!svc) continue;
    if (existingIncidents.has(incidentKey(svc.id, inc.title))) continue; // already present
    const startedAt = new Date(Date.now() - inc.hoursAgo * 60 * 60 * 1000);
    await tenant.createIncident({
      serviceId: svc.id,
      serviceName: svc.name,
      title: inc.title,
      severity: inc.severity,
      status: inc.status,
      symptom: inc.symptom,
      rootCause: inc.rootCause,
      startedAt,
      timeline: [{ ts: startedAt.toISOString(), actor: "AIOps", action: "detected", detail: inc.symptom }],
      assignedAgents: ["sre-on-call", "service-owner"],
    });
    incCount++;
  }

  let gateCount = 0;
  for (const g of plan.gates) {
    const svc = bySlug.get(g.serviceSlug);
    if (!svc || !svc.projectId) continue;
    if (existingGates.has(gateKey(svc.id, g.changeRef))) continue; // already present
    await tenant.createDeployGate({
      projectId: svc.projectId,
      serviceId: svc.id,
      changeRef: g.changeRef,
      decision: g.decision,
      riskScore: g.riskScore,
      rationale: g.rationale,
      signals: g.signals,
      evaluatedBy: "observability",
    });
    gateCount++;
  }

  // Reconcile completed cleanly → mark fully applied so future runs skip the work.
  await saveGroundedFacts(configId, {
    ...(facts ?? emptyGroundedFacts()),
    healthSignalsSeededAt: new Date().toISOString(),
  });

  console.log(
    `[HealthSignals] ${configId}: +${degraded} degraded, +${down} down, +${incCount} incidents, +${gateCount} gates (marked applied)`,
  );
  return { degraded, down, incidents: incCount, gates: gateCount };
}
