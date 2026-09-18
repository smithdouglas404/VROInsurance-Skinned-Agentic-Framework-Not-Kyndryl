// Task #27 — Deterministic per-tenant AIOps simulator.
//
// Implements `IAiopsSource` by deriving synthetic-but-realistic metrics from
// the existing tenant-scoped tables (services, incidents, deploy_gates,
// projects, valueStreams). All randomness is seeded from `(configId, key)` so
// the same tenant always sees the same numbers, which keeps the demo
// reproducible and tests deterministic.
//
// No writes; no caching layer. Endpoints are thin wrappers over these
// methods so a future real observability provider can drop in without UI
// changes.

import { storage } from './storage';
import type { IAiopsSource } from './aiopsSource';
import type {
  AiopsResourceAllocation,
  AiopsAutomation,
  AiopsValueManagement,
  AiopsGovernance,
  AiopsCrossPageSummary,
  AiopsUtilizationCell,
  AiopsScalingCallout,
  AiopsAutomatedTask,
  AiopsServiceHealthRow,
  AiopsAdjustment,
  AiopsValueStreamFlow,
  AiopsValueStreamHealthChip,
  AiopsGovernanceTile,
  AiopsTriggeredAgentAction,
  AiopsAgentId,
  Service,
  Incident,
  DeployGate,
  Project,
} from '@shared/schema';

// ── Agent handoff helper (Task #29) ─────────────────────────────────────────
// Build a deterministic deep-link to the specific action queued in a
// downstream agent's backlog. `actionId` is derived from the signal so the
// same signal always points to the same action row across re-fetches.
const AGENT_BASE_HREF: Record<AiopsAgentId, string> = {
  pmo:      '/dashboard/pmo',
  tmo:      '/dashboard/tmo',
  finops:   '/dashboard/finops',
  okr:      '/dashboard/okr',
  vro:      '/vro-framework',
  ocm:      '/dashboard/ocm',
  gov:      '/dashboard/governance',
  planning: '/dashboard/planning',
  risk:     '/dashboard/risk',
};
// Task #35 — Carry the plain-English label and originating section through
// the URL so the destination dashboard can show "you were sent here because…"
// using the AIOps-authored label (not a slugified action id) and so the
// Back-to-AIOps link can scroll back to the right section.
// Task #38 — Also carry the originating *signal title* (the AIOps card the
// user clicked from, e.g. "Over-provisioned compute on payments-api") so the
// destination banner can show "<signal> → <action>" instead of just the
// agent-action label.
function handoff(
  agentId: AiopsAgentId,
  actionId: string,
  label: string,
  section?: AiopsSection,
  signal?: string,
): AiopsTriggeredAgentAction {
  const params = new URLSearchParams();
  params.set('action', actionId);
  params.set('from', label);
  if (section) params.set('src', section);
  if (signal) params.set('signal', signal);
  return {
    agentId,
    actionId,
    href: `${AGENT_BASE_HREF[agentId]}?${params.toString()}`,
    label,
  };
}

// AIOps page sections — used as the `src` query param so the destination
// banner's Back-to-AIOps link can include `#section-<src>`.
type AiopsSection = 'resource-allocation' | 'automation' | 'value-management' | 'governance';

// ── Deterministic PRNG (mulberry32 + djb2-ish hash) ─────────────────────────
function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6D2B79F5) >>> 0;
    let r = t;
    r = Math.imul(r ^ (r >>> 15), r | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
function rng(configId: string, key: string): () => number {
  return mulberry32(hashString(`${configId}::${key}`));
}

const ENVIRONMENTS = ['prod', 'staging', 'dev'] as const;
const TIER_BASE_CPU: Record<string, number> = { 'tier-0': 68, 'tier-1': 54, 'tier-2': 38, 'tier-3': 22 };
const RESOURCE_ALLOCATION_PROVENANCE = {
  kind: 'simulated',
  scope: 'production',
  currency: 'USD',
  description: 'Modeled scenario only: utilization across production, staging, and development and team-efficiency trends are illustrative, not live or historical telemetry. Financial estimates cover production scaling recommendations only and use illustrative monthly baselines of tier-0 $4,200, tier-1 $2,400, tier-2 $1,200, and tier-3 $600, with modeled scale-down fractions of 40–100% and scale-up fractions of 60–110%. Amounts are USD estimates, not real billing rates.',
} as const;

// ── Resource Allocation ─────────────────────────────────────────────────────
function buildUtilization(configId: string, services: Service[]): AiopsUtilizationCell[] {
  const cells: AiopsUtilizationCell[] = [];
  for (const svc of services) {
    for (const env of ENVIRONMENTS) {
      const r = rng(configId, `util:${svc.id}:${env}`);
      const baseCpu = TIER_BASE_CPU[svc.tier] ?? 35;
      const envFactor = env === 'prod' ? 1 : env === 'staging' ? 0.55 : 0.25;
      const statusBoost = svc.status === 'down' ? 22 : svc.status === 'degraded' ? 12 : 0;
      // Per-service "shape": some workloads are memory-bound, some network-bound,
      // some CPU-bound — decouples the three dimensions so they don't track 1:1.
      const shape = rng(configId, `shape:${svc.id}`);
      const memProfile = 0.55 + shape() * 0.95; // 0.55 .. 1.50 of CPU
      const netProfile = 0.25 + shape() * 1.10; // 0.25 .. 1.35 of CPU
      const burst = (r() * 50 - 22); // wider swing: -22..+28
      const cpuPct = Math.max(2, Math.min(99, Math.round(baseCpu * envFactor + burst + statusBoost)));
      // Independent jitter on memory/network so they don't lockstep with CPU.
      const memJitter = (r() * 24 - 10);
      const netJitter = (r() * 30 - 12);
      const memoryPct = Math.max(2, Math.min(99, Math.round(cpuPct * memProfile + memJitter)));
      const networkPct = Math.max(1, Math.min(99, Math.round(cpuPct * netProfile + netJitter)));
      let status: AiopsUtilizationCell['status'];
      if (cpuPct >= 80 || memoryPct >= 85) status = 'under-provisioned';
      else if (cpuPct < 25 && memoryPct < 30 && env === 'prod') status = 'over-provisioned';
      else if (cpuPct < 15) status = 'over-provisioned';
      else status = 'optimal';
      cells.push({
        serviceId: svc.id,
        serviceName: svc.name,
        tier: svc.tier,
        environment: env,
        cpuPct,
        memoryPct,
        networkPct,
        status,
      });
    }
  }
  return cells;
}

function buildScalingCallouts(configId: string, services: Service[], cells: AiopsUtilizationCell[]): AiopsScalingCallout[] {
  const out: AiopsScalingCallout[] = [];
  const byService = new Map<string, AiopsUtilizationCell[]>();
  for (const c of cells) {
    const arr = byService.get(c.serviceId) ?? [];
    arr.push(c);
    byService.set(c.serviceId, arr);
  }
  for (const svc of services) {
    const svcCells = byService.get(svc.id) ?? [];
    const prod = svcCells.find(c => c.environment === 'prod');
    if (!prod) continue;
    const r = rng(configId, `callout:${svc.id}`);
    const tierMultiplier = svc.tier === 'tier-0' ? 4200 : svc.tier === 'tier-1' ? 2400 : svc.tier === 'tier-2' ? 1200 : 600;
    if (prod.status === 'under-provisioned') {
      const signal = `Under-provisioned compute on ${svc.name}`;
      out.push({
        serviceId: svc.id,
        serviceName: svc.name,
        recommendation: 'scale-up',
        rationale: `Modeled production scenario: CPU ${prod.cpuPct}% / memory ${prod.memoryPct}% suggests tightening SLO headroom.`,
        // Negative savings = additional spend, expressed as negative value.
        estimatedMonthlySavingsUsd: -Math.round(tierMultiplier * (0.6 + r() * 0.5)),
        triggeredAgentActions: [
          handoff('finops',   `finops-capacity-add-${svc.id}`,    'FinOps: budget capacity uplift', 'resource-allocation', signal),
          handoff('planning', `planning-capacity-${svc.id}`,      'Planning: re-baseline capacity plan', 'resource-allocation', signal),
          handoff('risk',     `risk-slo-breach-${svc.id}`,        'Risk: SLO breach risk register', 'resource-allocation', signal),
        ],
      });
    } else if (prod.status === 'over-provisioned') {
      const signal = `Over-provisioned compute on ${svc.name}`;
      out.push({
        serviceId: svc.id,
        serviceName: svc.name,
        recommendation: 'scale-down',
        rationale: `Modeled production scenario: CPU ${prod.cpuPct}% / memory ${prod.memoryPct}% suggests over-provisioning and a scale-down opportunity.`,
        estimatedMonthlySavingsUsd: Math.round(tierMultiplier * (0.4 + r() * 0.6)),
        triggeredAgentActions: [
          handoff('finops',   `finops-reserve-shortfall-${svc.id}`, 'FinOps: reserve-shortfall intervention', 'resource-allocation', signal),
          handoff('pmo',      `pmo-cost-savings-${svc.id}`,         'PMO: log cost-savings benefit', 'resource-allocation', signal),
          handoff('planning', `planning-rightsize-${svc.id}`,       'Planning: right-size in next PI', 'resource-allocation', signal),
        ],
      });
    }
  }
  // Surface capacity risks first, with the most critical service tiers leading
  // each recommendation group. Return every production recommendation so the
  // financial totals always reconcile to the visible callouts.
  const tierRank = new Map(services.map(svc => {
    const rank = Number(svc.tier.replace('tier-', ''));
    return [svc.id, Number.isFinite(rank) ? rank : 4] as const;
  }));
  return out.sort((a, b) => {
    const recommendationRank = (a.recommendation === 'scale-up' ? 0 : 1) - (b.recommendation === 'scale-up' ? 0 : 1);
    if (recommendationRank !== 0) return recommendationRank;
    const criticalityRank = (tierRank.get(a.serviceId) ?? 4) - (tierRank.get(b.serviceId) ?? 4);
    if (criticalityRank !== 0) return criticalityRank;
    return Math.abs(b.estimatedMonthlySavingsUsd) - Math.abs(a.estimatedMonthlySavingsUsd);
  });
}

function buildTeamEfficiency(configId: string, incidents: Incident[]) {
  const r = rng(configId, 'team-eff');
  const sev1 = incidents.filter(i => i.severity === 'sev1').length;
  const sev2 = incidents.filter(i => i.severity === 'sev2').length;
  const baseToil = Math.min(70, 22 + sev1 * 5 + sev2 * 2 + r() * 14);
  const toilPct = Math.round(baseToil);
  const projectWorkPct = 100 - toilPct;
  // 12-week trend with realistic week-on-week noise (±5–7%) plus an occasional
  // "bad sprint" spike instead of a smooth monotonic decline.
  const trend: { week: string; toilPct: number }[] = [];
  const startToil = Math.min(78, baseToil + 14);
  for (let i = 11; i >= 0; i--) {
    const ramp = (11 - i) / 11;
    const drift = r() * 12 - 6;                       // ±6%
    const sprintSpike = r() < 0.18 ? Math.round(r() * 14) : 0;  // ~2 of 12 weeks
    const wk = Math.round(startToil - (startToil - toilPct) * ramp + drift + sprintSpike);
    trend.push({ week: `W-${i.toString().padStart(2, '0')}`, toilPct: Math.max(5, Math.min(88, wk)) });
  }
  const summary = toilPct > 50
    ? `Modeled team scenario: toil load is elevated (${toilPct}%); consider offloading routine ops to AIOps automation.`
    : `Modeled team scenario: project work is ${projectWorkPct}%; automation could reclaim engineering hours.`;
  return { toilPct, projectWorkPct, trend, summary };
}

async function getResourceAllocation(configId: string): Promise<AiopsResourceAllocation> {
  const [services, incidents] = await Promise.all([
    storage.getServices(configId),
    storage.getIncidents(undefined, configId),
  ]);
  if (services.length === 0) {
    return {
      provenance: {
        ...RESOURCE_ALLOCATION_PROVENANCE,
        description: `${RESOURCE_ALLOCATION_PROVENANCE.description} No services are registered, so this response is explicitly empty and all financial totals are zero.`,
      },
      utilization: [],
      callouts: [],
      teamEfficiency: { toilPct: 0, projectWorkPct: 100, trend: [], summary: 'No services registered yet — seed observability to populate utilization.' },
      totals: {
        underProvisioned: 0,
        overProvisioned: 0,
        optimal: 0,
        estimatedMonthlySavingsUsd: 0,
        additionalMonthlyCostUsd: 0,
        netMonthlySavingsUsd: 0,
      },
      empty: true,
    };
  }
  const utilization = buildUtilization(configId, services);
  const callouts = buildScalingCallouts(configId, services, utilization);
  const teamEfficiency = buildTeamEfficiency(configId, incidents);
  const prodCells = utilization.filter(c => c.environment === 'prod');
  const estimatedMonthlySavingsUsd = callouts.reduce((sum, callout) =>
    sum + Math.max(0, callout.estimatedMonthlySavingsUsd), 0);
  const additionalMonthlyCostUsd = callouts.reduce((sum, callout) =>
    sum + Math.max(0, -callout.estimatedMonthlySavingsUsd), 0);
  const totals = {
    underProvisioned: prodCells.filter(c => c.status === 'under-provisioned').length,
    overProvisioned: prodCells.filter(c => c.status === 'over-provisioned').length,
    optimal: prodCells.filter(c => c.status === 'optimal').length,
    estimatedMonthlySavingsUsd,
    additionalMonthlyCostUsd,
    netMonthlySavingsUsd: estimatedMonthlySavingsUsd - additionalMonthlyCostUsd,
  };
  return {
    provenance: RESOURCE_ALLOCATION_PROVENANCE,
    utilization,
    callouts,
    teamEfficiency,
    totals,
    empty: false,
  };
}

// ── Automation & Real-time Insights ─────────────────────────────────────────
const AUTOMATION_TEMPLATES: Array<Pick<AiopsAutomatedTask, 'title' | 'category' | 'agentSource'>> = [
  { title: 'Project status auto-rollup',         category: 'status-update',     agentSource: 'planning' },
  { title: 'Sprint progress sync to PPM',        category: 'progress-sync',     agentSource: 'planning' },
  { title: 'Incident auto-routing to on-call',   category: 'incident-routing',  agentSource: 'observability' },
  { title: 'Deploy-gate evidence capture',       category: 'gate-eval',         agentSource: 'governance' },
  { title: 'Cost anomaly tagging in FinOps',     category: 'data-entry',        agentSource: 'finops' },
  { title: 'KPI back-fill from telemetry',       category: 'data-entry',        agentSource: 'observability' },
  { title: 'Risk register auto-update',          category: 'status-update',     agentSource: 'risk' },
];

function buildAutomatedTasks(configId: string): AiopsAutomatedTask[] {
  const r = rng(configId, 'automation');
  const now = Date.now();
  return AUTOMATION_TEMPLATES.map((t, i) => {
    // Wide spread by category — incident-routing fires constantly, KPI back-fill
    // runs nightly, status-rollups several times a day. Real automations vary
    // by 1-2 orders of magnitude in volume.
    const volumeFactor = t.category === 'incident-routing' ? 3.2
      : t.category === 'gate-eval' ? 0.4
      : t.category === 'data-entry' ? 1.6
      : 1.0;
    const runs = Math.max(12, Math.round((40 + r() * 720) * volumeFactor));
    // minutes-per-run also varies by task type and has long-tail outliers.
    const minBase = t.category === 'incident-routing' ? 2 : t.category === 'gate-eval' ? 14 : 5;
    const minutesPerRun = Math.max(1, Math.round(minBase + r() * 22 + (r() < 0.15 ? r() * 18 : 0)));
    const hours = Math.round((runs * minutesPerRun) / 60);
    const failed = r() < 0.12;
    const paused = !failed && r() < 0.08;
    const id = `aiops-task-${i}`;
    // Map the task's source to the downstream agent that owns its backlog.
    const agentMap: Record<string, AiopsAgentId> = {
      planning: 'planning', finops: 'finops', governance: 'gov',
      observability: 'pmo', risk: 'risk', ocm: 'ocm', tmo: 'tmo',
    };
    const primary = agentMap[t.agentSource] ?? 'pmo';
    // Each automation deep-links to the surface that OWNS it (its agentSource),
    // NOT the generic command center. Observability-run automations (incident
    // routing, KPI back-fill) live on Operational Health.
    const href = t.agentSource === 'observability'
      ? '/operational-health'
      : `${AGENT_BASE_HREF[primary]}?from=${encodeURIComponent(t.title)}`;
    const signal = failed ? `Automation failure: ${t.title}` : t.title;
    const triggeredAgentActions: AiopsTriggeredAgentAction[] = [
      handoff(primary, `${primary}-automation-${id}`, `${t.title} → ${primary} backlog`, 'automation', signal),
    ];
    if (failed) {
      // Failed automations escalate to TMO for tooling triage.
      triggeredAgentActions.push(handoff('tmo', `tmo-automation-failure-${id}`, 'TMO: triage failed automation', 'automation', signal));
    }
    return {
      id,
      title: t.title,
      category: t.category,
      status: failed ? 'failed' : paused ? 'paused' : 'running',
      runsThisMonth: runs,
      hoursSavedThisMonth: hours,
      lastRunAt: new Date(now - Math.round(r() * 90 * 60_000)).toISOString(),
      agentSource: t.agentSource,
      href,
      triggeredAgentActions,
    } satisfies AiopsAutomatedTask;
  });
}

function buildServiceHealth(configId: string, services: Service[], incidents: Incident[]): AiopsServiceHealthRow[] {
  const recentByService = new Map<string, number>();
  const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
  for (const inc of incidents) {
    const t = inc.startedAt ? new Date(inc.startedAt).getTime() : 0;
    if (t < cutoff || !inc.serviceId) continue;
    recentByService.set(inc.serviceId, (recentByService.get(inc.serviceId) ?? 0) + 1);
  }
  return services.map(svc => {
    const r = rng(configId, `health:${svc.id}`);
    const slo = (svc.slo as Record<string, number> | null) ?? {};
    const latencyTargetMs = Number(slo.latencyMs ?? 300);
    const errorRateTarget = Number(slo.errorRate ?? 0.01);
    const availabilityTarget = Number(slo.availability ?? 0.999);
    // Bimodal healthy distribution: ~70% of healthy services run comfortably
    // under SLO (0.30..0.75 of target), ~30% sit near the budget (0.85..1.20).
    // Real production fleets cluster this way, not in a tight band around 1.0.
    const healthyMul = r() < 0.7 ? (0.30 + r() * 0.45) : (0.85 + r() * 0.35);
    const mul = svc.status === 'down' ? (3.6 + r() * 1.4)
      : svc.status === 'degraded' ? (1.4 + r() * 0.9)
      : healthyMul;
    const latencyJitter = 1 + (r() * 0.30 - 0.15); // ±15% on top of mul
    const latencyMs = Math.max(8, Math.round(latencyTargetMs * mul * latencyJitter));
    // Error rate is independent of latency in real systems (DB hot-spot vs CPU).
    const errorMul = svc.status === 'down' ? (3.0 + r() * 2.5)
      : svc.status === 'degraded' ? (1.3 + r() * 1.4)
      : (0.10 + r() * 1.30);
    const errorRate = Number((errorRateTarget * errorMul).toFixed(5));
    const availDrop = svc.status === 'down' ? (0.025 + r() * 0.045)
      : svc.status === 'degraded' ? (0.002 + r() * 0.008)
      : r() * 0.0008;
    const availability = Number((availabilityTarget - availDrop).toFixed(5));
    const recentIncidents = recentByService.get(svc.id) ?? 0;
    const anomaly = svc.status !== 'healthy' || latencyMs > latencyTargetMs * 1.5 || recentIncidents > 0;
    return {
      serviceId: svc.id,
      serviceName: svc.name,
      tier: svc.tier,
      status: (svc.status as 'healthy' | 'degraded' | 'down') ?? 'healthy',
      latencyMs,
      latencyTargetMs,
      errorRate,
      errorRateTarget,
      availability,
      availabilityTarget,
      anomaly,
      href: `/operational-health?service=${encodeURIComponent(svc.id)}`,
    } satisfies AiopsServiceHealthRow;
  }).sort((a, b) => Number(b.anomaly) - Number(a.anomaly) || a.tier.localeCompare(b.tier));
}

async function getAutomation(configId: string): Promise<AiopsAutomation> {
  const [services, incidents] = await Promise.all([
    storage.getServices(configId),
    storage.getIncidents(undefined, configId),
  ]);
  const tasks = buildAutomatedTasks(configId);
  const health = buildServiceHealth(configId, services, incidents);
  const totals = {
    runsThisMonth: tasks.reduce((s, t) => s + t.runsThisMonth, 0),
    hoursSavedThisMonth: tasks.reduce((s, t) => s + t.hoursSavedThisMonth, 0),
    runningCount: tasks.filter(t => t.status === 'running').length,
    failedCount: tasks.filter(t => t.status === 'failed').length,
  };
  return { tasks, totals, health, empty: services.length === 0 };
}

// ── Value Management ────────────────────────────────────────────────────────
function buildEfficiencyCard(configId: string, incidents: Incident[]) {
  const r = rng(configId, 'efficiency');
  const days: { day: string; mttrMinutes: number }[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let baseMttr = 95 + Math.round(r() * 60);
  // Real MTTR data has weekly cyclicality + occasional spikes (post-incident
  // weeks land high). Combine smooth ramp with weekly sine + sparse outliers.
  for (let i = 89; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 24 * 60 * 60 * 1000);
    const ramp = (89 - i) / 89; // 0..1, today = 1
    const target = baseMttr - 35 * ramp; // improve by ~35 minutes over the window
    const weekly = Math.sin(((89 - i) / 7) * Math.PI * 2) * 8;
    const noise = (r() * 32 - 16);
    const spike = r() < 0.07 ? Math.round(40 + r() * 60) : 0; // ~7% of days hit a spike
    const mttrMinutes = Math.max(15, Math.round(target + weekly + noise + spike));
    days.push({ day: d.toISOString().slice(0, 10), mttrMinutes });
  }
  const currentMttrMinutes = days[days.length - 1].mttrMinutes;
  const startMttr = days[0].mttrMinutes;
  const mttrDeltaPct = startMttr === 0 ? 0 : Math.round(((currentMttrMinutes - startMttr) / startMttr) * 100);
  // Savings scale with incident count and tenant size.
  const incidentVolume = Math.max(8, incidents.length);
  const operationalOverheadSavedUsd = Math.round((40_000 + r() * 80_000) + incidentVolume * 1500);
  const optimizedUtilizationSavedUsd = Math.round(60_000 + r() * 140_000);
  return {
    mttrTrend: days,
    currentMttrMinutes,
    mttrDeltaPct,
    operationalOverheadSavedUsd,
    optimizedUtilizationSavedUsd,
  };
}

function buildAdjustments(configId: string, projects: Project[], incidents: Incident[]): AiopsAdjustment[] {
  const r = rng(configId, 'adjustments');
  const out: AiopsAdjustment[] = [];
  // Drive recommendations off real project status for plausibility.
  const candidates = [...projects].sort((a, b) => {
    const order = (s: string | null) => (s === 'critical' ? 0 : s === 'at-risk' ? 1 : s === 'delayed' ? 2 : 3);
    return order(a.status) - order(b.status);
  }).slice(0, 6);
  const kinds: AiopsAdjustment['kind'][] = ['scope-cut', 'resource-reallocation', 'schedule-shift'];
  candidates.forEach((p, i) => {
    const kind = kinds[i % kinds.length];
    const sev1 = incidents.filter(inc => inc.severity === 'sev1').length;
    const signal = (p.status === 'critical' || p.status === 'at-risk')
      ? `Linked services breaching SLO; ${sev1} Sev-1 in last 30d`
      : 'Predictability < 60% on linked epics';
    const adjId = `aiops-adj-${i}-${p.id.slice(0, 8)}`;
    const adjTitle = kind === 'scope-cut'
      ? `Defer non-critical scope on ${p.name}`
      : kind === 'resource-reallocation'
        ? `Rebalance squad capacity for ${p.name}`
        : `Shift release window for ${p.name}`;
    // Each adjustment kind queues a different specialized-agent action.
    const triggeredAgentActions: AiopsTriggeredAgentAction[] = kind === 'scope-cut' ? [
      handoff('planning', `planning-scope-cut-${p.id}`, 'Planning: defer non-critical scope', 'value-management', adjTitle),
      handoff('okr',      `okr-realign-${p.id}`,        'OKR: realign KRs to trimmed scope', 'value-management', adjTitle),
      handoff('pmo',      `pmo-scope-change-${p.id}`,   'PMO: log scope-change request', 'value-management', adjTitle),
    ] : kind === 'resource-reallocation' ? [
      handoff('planning', `planning-rebalance-${p.id}`, 'Planning: rebalance squad capacity', 'value-management', adjTitle),
      handoff('tmo',      `tmo-staffing-${p.id}`,       'TMO: confirm staffing move', 'value-management', adjTitle),
      handoff('ocm',      `ocm-team-change-${p.id}`,    'OCM: comms for team change', 'value-management', adjTitle),
    ] : [
      handoff('pmo',      `pmo-release-shift-${p.id}`,  'PMO: shift release milestone', 'value-management', adjTitle),
      handoff('gov',      `gov-release-gate-${p.id}`,   'Governance: re-evaluate release gate', 'value-management', adjTitle),
      handoff('risk',     `risk-residual-${p.id}`,      'Risk: residual-risk register update', 'value-management', adjTitle),
    ];
    out.push({
      id: adjId,
      kind,
      title: adjTitle,
      rationale: kind === 'scope-cut'
        ? 'Trim 18% of scope to land within the operational risk envelope.'
        : kind === 'resource-reallocation'
          ? 'Move 2 engineers from supporting workstream to fortify the at-risk path.'
          : 'Push GA by 2 weeks to absorb residual incident risk; pre-prod rehearsal added.',
      triggeringSignal: signal,
      projectId: p.id,
      projectName: p.name,
      recommendedAt: new Date(Date.now() - Math.round(r() * 6 * 24 * 60 * 60 * 1000)).toISOString(),
      triggeredAgentActions,
    });
  });
  if (out.length === 0) {
    // Ensure non-empty content even when there are no projects.
    out.push({
      id: 'aiops-adj-default',
      kind: 'schedule-shift',
      title: 'No active initiatives — recommendation queue idle',
      rationale: 'Connect projects to populate proactive adjustments.',
      triggeringSignal: 'no-portfolio-data',
      projectId: null,
      projectName: null,
      recommendedAt: new Date().toISOString(),
      triggeredAgentActions: [],
    });
  }
  return out;
}

function buildIncidentResolution(configId: string, services: Service[], incidents: Incident[]) {
  const r = rng(configId, 'incident-res');
  const proactiveCount = Math.round(8 + r() * 18);
  const reactiveCount = Math.max(0, incidents.length);
  const downtimeMinutesAvoided = Math.round(120 + r() * 480 + proactiveCount * 25);
  const incidentsByService = new Map<string, number>();
  for (const inc of incidents) {
    if (!inc.serviceId) continue;
    incidentsByService.set(inc.serviceId, (incidentsByService.get(inc.serviceId) ?? 0) + (inc.severity === 'sev1' ? 3 : inc.severity === 'sev2' ? 2 : 1));
  }
  const topRiskServices = services.map(svc => {
    const rRisk = rng(configId, `risk:${svc.id}`);
    const tierFactor = svc.tier === 'tier-0' ? 30 : svc.tier === 'tier-1' ? 20 : svc.tier === 'tier-2' ? 10 : 4;
    const statusFactor = svc.status === 'down' ? 35 : svc.status === 'degraded' ? 18 : 0;
    const incidentFactor = Math.min(40, (incidentsByService.get(svc.id) ?? 0) * 6);
    // Per-service "exposure" — change-velocity, blast radius, on-call coverage
    // — varies widely across a real fleet. Add a centred noise term plus an
    // occasional outlier so the distribution isn't a tight cluster.
    const exposure = (rRisk() * 26 - 8); // -8..+18
    const outlier = rRisk() < 0.12 ? Math.round(rRisk() * 22) : 0;
    const riskScore = Math.max(0, Math.min(100, Math.round(tierFactor + statusFactor + incidentFactor + exposure + outlier)));
    return {
      serviceId: svc.id,
      serviceName: svc.name,
      tier: svc.tier,
      riskScore,
      href: `/operational-health?service=${encodeURIComponent(svc.id)}`,
      triggeredAgentActions: (() => {
        const sig = `Elevated incident risk on ${svc.name} (score ${riskScore})`;
        return [
          handoff('risk', `risk-incident-watch-${svc.id}`,  'Risk: open incident-risk register', 'value-management', sig),
          handoff('gov',  `gov-service-review-${svc.id}`,   'Governance: schedule service review', 'value-management', sig),
          handoff('pmo',  `pmo-blocker-${svc.id}`,          'PMO: log blocker on linked initiative', 'value-management', sig),
        ];
      })(),
    };
  }).sort((a, b) => b.riskScore - a.riskScore).slice(0, 5);
  return { proactiveCount, reactiveCount, downtimeMinutesAvoided, topRiskServices };
}

interface MinimalValueStream {
  id: string;
  name: string;
}

// `gateFailureRate` is the share of recent deploy_gates that did not pass for
// the project(s) attached to this stream — it shifts a green stream to amber
// and an amber one to red regardless of incident volume.
function buildValueStreamFlows(
  configId: string,
  valueStreams: MinimalValueStream[],
  projects: Project[],
  incidents: Incident[],
  gateFailureRate: number,
): AiopsValueStreamFlow[] {
  if (valueStreams.length === 0) return [];
  const sev1 = incidents.filter(i => i.severity === 'sev1').length;
  return valueStreams.map((vs, i) => {
    const localR = rng(configId, `vsm:${vs.id}`);
    // Per-stream exposure to global signals — a customer-facing stream is much
    // more sensitive to Sev-1s than an internal-tools stream. Without this each
    // stream gets the same +sev1*1.2+gateFail*14 constant and they cluster.
    const sev1Exposure = 0.3 + localR() * 1.6;     // 0.3 .. 1.9
    const gateExposure = 0.4 + localR() * 1.4;     // 0.4 .. 1.8
    const projectsOnStream = Math.max(1, Math.round(projects.length / Math.max(1, valueStreams.length)) + Math.round(localR() * 4 - 1));
    const leadTimeBase = 6 + localR() * 32;        // 6 .. 38 (was 8..30)
    const leadTimeDays = Math.max(3, Math.round(leadTimeBase + sev1 * sev1Exposure + gateFailureRate * 18 * gateExposure));
    const throughputPerWeek = Math.max(1, Math.round(1 + localR() * 11));
    // MBV scales non-linearly with projects (Pareto: a few streams carry most
    // value) — use a power factor so streams aren't all in the same OOM.
    const valueWeight = Math.pow(0.5 + localR() * 2.5, 1.4);
    const measurableBusinessValueUsd = Math.round(valueWeight * 1_000_000 * Math.max(1, projectsOnStream));
    let health: 'green' | 'amber' | 'red';
    if (leadTimeDays > 28 || (sev1 > 2 && i % 2 === 0) || gateFailureRate > 0.4) health = 'red';
    else if (leadTimeDays > 18 || sev1 > 0 || gateFailureRate > 0.2) health = 'amber';
    else health = 'green';
    const vsSignal = `${vs.name} flow ${health} (lead time ${leadTimeDays}d)`;
    const triggeredAgentActions: AiopsTriggeredAgentAction[] = [
      handoff('vro', `vro-stream-${vs.id}`,    `VRO: review ${vs.name} flow`, 'value-management', vsSignal),
      handoff('okr', `okr-vsm-link-${vs.id}`,  `OKR: link MBV to KRs for ${vs.name}`, 'value-management', vsSignal),
    ];
    if (health !== 'green') {
      triggeredAgentActions.push(handoff('planning', `planning-vsm-${vs.id}`, `Planning: unblock ${vs.name}`, 'value-management', vsSignal));
    }
    return {
      valueStreamId: vs.id,
      name: vs.name,
      leadTimeDays,
      throughputPerWeek,
      measurableBusinessValueUsd,
      health,
      href: `/vro-framework?stream=${encodeURIComponent(vs.id)}`,
      triggeredAgentActions,
    };
  });
}

// A deploy_gate is "failing" when the agent decided to hold or block the
// release (per shared/schema.ts deploy_gates.decision = proceed|hold|block).
// We additionally treat any high-risk proceed (riskScore >= 70) as a "near
// miss" because it would have been a hold under stricter policy.
function computeGateFailureRate(gates: DeployGate[]): number {
  if (gates.length === 0) return 0;
  const failed = gates.filter(g =>
    g.decision === 'hold' || g.decision === 'block' || (g.decision === 'proceed' && (g.riskScore ?? 0) >= 70),
  ).length;
  return failed / gates.length;
}

async function getValueManagement(configId: string): Promise<AiopsValueManagement> {
  const [services, incidents, projects, valueStreams, gates] = await Promise.all([
    storage.getServices(configId),
    storage.getIncidents(undefined, configId),
    storage.getProjects(configId),
    storage.getValueStreams(undefined, configId),
    storage.getDeployGates(configId),
  ]);
  const gateFailureRate = computeGateFailureRate(gates);
  const efficiency = buildEfficiencyCard(configId, incidents);
  const adjustments = buildAdjustments(configId, projects, incidents);
  const incidentResolution = buildIncidentResolution(configId, services, incidents);
  const valueStreamFlows = buildValueStreamFlows(
    configId,
    valueStreams.map(vs => ({ id: vs.id, name: vs.name })),
    projects,
    incidents,
    gateFailureRate,
  );
  return {
    efficiency,
    decisions: { adjustments },
    incidentResolution,
    strategicAlignment: { valueStreams: valueStreamFlows },
    empty: services.length === 0 && projects.length === 0 && incidents.length === 0 && gates.length === 0,
  };
}

// ── Governance tiles ────────────────────────────────────────────────────────
async function getGovernance(configId: string): Promise<AiopsGovernance> {
  const [services, incidents, gates] = await Promise.all([
    storage.getServices(configId),
    storage.getIncidents(undefined, configId),
    storage.getDeployGates(configId),
  ]);
  const gateFailureRate = computeGateFailureRate(gates);
  // Data Quality reuses the existing audit score where available.
  let dqScore = 0;
  let dqEvidence = ['No data-quality audit yet — run the white-label audit to populate this tile.'];
  try {
    const mod = await import('./whiteLabelWizard');
    if (typeof mod.runDataQualityAudit === 'function') {
      const audit = await mod.runDataQualityAudit(configId) as unknown as { score?: number; issues?: Array<{ severity?: string; message?: string }> };
      if (audit && typeof audit.score === 'number') {
        dqScore = Math.round(audit.score);
        const issues = Array.isArray(audit.issues) ? audit.issues : [];
        dqEvidence = issues.slice(0, 3).map(i => i.message || `${i.severity || 'issue'}`);
        if (dqEvidence.length === 0) dqEvidence = [`Data-quality audit score: ${dqScore}/100`];
      }
    }
  } catch {
    // best-effort; fall through with default tile content
  }
  const dqStatus: 'green' | 'amber' | 'red' = dqScore >= 80 ? 'green' : dqScore >= 60 ? 'amber' : 'red';

  // Skill-gap: derive from automation coverage proxy (more services + degraded
  // status implies stretched skill coverage).
  const r = rng(configId, 'gov');
  const degraded = services.filter(s => s.status === 'degraded' || s.status === 'down').length;
  const skillScore = Math.max(20, Math.min(95, Math.round(85 - degraded * 4 - r() * 10)));
  const skillStatus: 'green' | 'amber' | 'red' = skillScore >= 75 ? 'green' : skillScore >= 55 ? 'amber' : 'red';

  // Cultural shift: proxy = recent incident response cadence + deploy-gate
  // discipline. A high gate failure rate means teams are still pushing risky
  // changes despite signals, which dampens cultural-shift score.
  const sev1 = incidents.filter(i => i.severity === 'sev1').length;
  const cultureScore = Math.max(25, Math.min(95, Math.round(80 - sev1 * 5 - gateFailureRate * 25 - r() * 8)));
  const cultureStatus: 'green' | 'amber' | 'red' = cultureScore >= 75 ? 'green' : cultureScore >= 55 ? 'amber' : 'red';

  // Tool sprawl: proxy = service count / typical tooling per tier.
  const sprawlScore = services.length === 0 ? 50 : Math.max(25, Math.min(95, Math.round(95 - Math.max(0, services.length - 12) * 3 - r() * 6)));
  const sprawlStatus: 'green' | 'amber' | 'red' = sprawlScore >= 75 ? 'green' : sprawlScore >= 55 ? 'amber' : 'red';

  const tiles: AiopsGovernanceTile[] = [
    {
      key: 'data-quality',
      label: 'Data Quality',
      status: dqStatus,
      score: dqScore,
      summary: dqScore >= 80 ? 'Telemetry and portfolio inputs are within tolerance.' : 'Audit found data gaps that may bias AIOps signals.',
      evidence: dqEvidence,
      triggeredAgentActions: [
        handoff('gov', `gov-dq-audit-${configId}`,    'Governance: data-quality audit follow-up', 'governance', `Data Quality ${dqStatus} (${dqScore}/100)`),
        handoff('tmo', `tmo-dq-remediation-${configId}`, 'TMO: queue DQ remediation work', 'governance', `Data Quality ${dqStatus} (${dqScore}/100)`),
      ],
    },
    {
      key: 'skill-gap',
      label: 'Skill Gap',
      status: skillStatus,
      score: skillScore,
      summary: skillScore >= 75
        ? 'On-call coverage and SRE runbook ownership are healthy.'
        : 'Service coverage exceeds current SRE bandwidth — schedule training or hire.',
      triggeredAgentActions: [
        handoff('ocm', `ocm-skill-plan-${configId}`,  'OCM: training/hire plan', 'governance', `Skill Gap ${skillStatus} (${skillScore}/100)`),
        handoff('tmo', `tmo-staffing-plan-${configId}`, 'TMO: staffing-gap action', 'governance', `Skill Gap ${skillStatus} (${skillScore}/100)`),
      ],
      evidence: [`${services.length} services in scope`, `${degraded} currently degraded/down`],
    },
    {
      key: 'cultural-shift',
      label: 'Cultural Shift',
      status: cultureStatus,
      score: cultureScore,
      summary: cultureScore >= 75
        ? 'Teams adopting blameless post-mortems and AIOps-first triage.'
        : 'Sev-1 cadence is straining cultural change momentum; revisit comms cadence.',
      evidence: [
        `${sev1} Sev-1 in last window`,
        `${gates.length} deploy gates evaluated, ${Math.round(gateFailureRate * 100)}% blocked or held`,
      ],
      triggeredAgentActions: [
        handoff('ocm', `ocm-culture-program-${configId}`, 'OCM: cultural-shift program update', 'governance', `Cultural Shift ${cultureStatus} (${cultureScore}/100)`),
        handoff('gov', `gov-postmortem-${configId}`,      'Governance: post-mortem policy review', 'governance', `Cultural Shift ${cultureStatus} (${cultureScore}/100)`),
      ],
    },
    {
      key: 'tool-sprawl',
      label: 'Tool Sprawl',
      status: sprawlStatus,
      score: sprawlScore,
      summary: sprawlScore >= 75
        ? 'Tooling stack is consolidated; observability is a single pane.'
        : 'Multiple overlapping tools detected; consolidation opportunity exists.',
      evidence: [`${services.length} services across stack`, 'Consider rationalising APM + logging'],
      triggeredAgentActions: [
        handoff('tmo',    `tmo-tool-rationalize-${configId}`,  'TMO: tool-rationalisation backlog', 'governance', `Tool Sprawl ${sprawlStatus} (${sprawlScore}/100)`),
        handoff('finops', `finops-tool-spend-${configId}`,     'FinOps: tooling-spend review', 'governance', `Tool Sprawl ${sprawlStatus} (${sprawlScore}/100)`),
      ],
    },
  ];
  return { tiles };
}

// ── Cross-page summary ──────────────────────────────────────────────────────
async function getCrossPageSummary(configId: string): Promise<AiopsCrossPageSummary> {
  const [resourceAllocation, valueMgmt] = await Promise.all([
    getResourceAllocation(configId),
    getValueManagement(configId),
  ]);
  const valueStreamHealth: AiopsValueStreamHealthChip[] = valueMgmt.strategicAlignment.valueStreams.map(vs => ({
    valueStreamId: vs.valueStreamId,
    name: vs.name,
    health: vs.health,
    signal: vs.health === 'red'
      ? `Lead time ${vs.leadTimeDays}d exceeds target — incident pressure on linked services`
      : vs.health === 'amber'
        ? `Lead time ${vs.leadTimeDays}d trending late; recent SLO drift`
        : `Flow healthy; throughput ${vs.throughputPerWeek}/wk`,
  }));
  return {
    infrastructureOptimization: {
      callouts: resourceAllocation.callouts,
      estimatedMonthlySavingsUsd: resourceAllocation.totals.estimatedMonthlySavingsUsd,
    },
    proactiveAdjustments: {
      adjustments: valueMgmt.decisions.adjustments,
    },
    valueStreamHealth,
    empty: resourceAllocation.empty && valueMgmt.empty && valueStreamHealth.length === 0,
  };
}

export const aiopsSimulator: IAiopsSource = {
  getResourceAllocation,
  getAutomation,
  getValueManagement,
  getGovernance,
  getCrossPageSummary,
};
