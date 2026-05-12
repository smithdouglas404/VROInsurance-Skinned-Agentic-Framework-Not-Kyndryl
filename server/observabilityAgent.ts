// Task #20 — Observability Agent + AIOps demo backend.
//
// Pure simulation. No real connectors. Telemetry is deterministic per service
// (seeded by service slug) so the same service always shows the same baseline,
// but incidents and gates layer dynamic state on top.
//
// Public surface:
//   - generateTelemetry(service, hours): synthetic time series for the UI.
//   - computeBlastRadius(serviceId, services, deps): downstream services +
//     cascade impact (users/revenue at risk, weighted by tier + dep criticality).
//   - runPreDeployGate(input): mock evaluation across 5 signals.
//   - composeWarRoom(incident, blast): scripts a multi-agent dialogue
//     (observability → finops → governance → ack) persisted as agent_messages.
//
// All persistence uses storage.scoped(cfgId) at the call site (see routes.ts).

import type { Service, ServiceDependency, Incident, AgentMessage, Sop } from "@shared/schema";

// ── Provider seam ──────────────────────────────────────────────────────────
// Real adapters (Datadog, Splunk, Dynatrace, ServiceNow ITSM, PagerDuty)
// will implement this interface in a follow-up task. The simulated
// implementation lives entirely inside this file.
export type AttackType =
  | 'service-outage'
  | 'ransomware'
  | 'ddos'
  | 'data-exfil'
  | 'cloud-region-outage';

export interface IObservabilityProvider {
  generateTelemetry(svc: Service, hours?: number): TelemetrySeries;
  computeBlastRadius(rootServiceId: string, services: Service[], deps: ServiceDependency[], attack?: AttackType): BlastRadius;
  runPreDeployGate(opts: PreDeployGateInput): GateResult;
  composeWarRoom(opts: WarRoomInput): AgentTurn[];
  composeDeployGateDialogue(opts: DeployGateDialogueInput): AgentTurn[];
}

// ── Deterministic PRNG (mulberry32) ────────────────────────────────────────
function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Telemetry ──────────────────────────────────────────────────────────────
export interface TelemetryPoint {
  ts: number;       // epoch ms
  latencyMs: number;
  errorRate: number; // 0–1
  rps: number;
}
export interface TelemetrySeries {
  serviceId: string;
  serviceName: string;
  baseline: { latencyMs: number; errorRate: number; rps: number };
  points: TelemetryPoint[];
}
export function generateTelemetry(svc: Service, hours: number = 6): TelemetrySeries {
  const rand = mulberry32(hashString(svc.slug || svc.id));
  const slo = (svc.slo as any) || { latencyMs: 200, errorRate: 0.01, availability: 0.999 };
  const baseLatency = Math.max(50, Math.round(slo.latencyMs * (0.45 + rand() * 0.7)));
  const baseError = Math.max(0.0005, slo.errorRate * (0.2 + rand() * 0.9));
  const baseRps = Math.round(50 + rand() * 950);
  const points: TelemetryPoint[] = [];
  const now = Date.now();
  const stepMs = 5 * 60_000; // 5-min buckets
  const total = Math.max(12, Math.round((hours * 60) / 5));
  // status-driven multipliers
  const mul = svc.status === 'down' ? { l: 4.5, e: 35, r: 0.3 }
            : svc.status === 'degraded' ? { l: 1.9, e: 6, r: 0.85 }
            : { l: 1, e: 1, r: 1 };
  for (let i = total; i >= 0; i--) {
    const t = now - i * stepMs;
    const wobble = 0.85 + rand() * 0.3;
    points.push({
      ts: t,
      latencyMs: Math.round(baseLatency * mul.l * wobble),
      errorRate: Math.min(0.99, baseError * mul.e * wobble),
      rps: Math.max(0, Math.round(baseRps * mul.r * wobble)),
    });
  }
  return { serviceId: svc.id, serviceName: svc.name, baseline: { latencyMs: baseLatency, errorRate: baseError, rps: baseRps }, points };
}

// ── Blast radius ───────────────────────────────────────────────────────────
const TIER_WEIGHT: Record<string, number> = { 'tier-0': 1.0, 'tier-1': 0.6, 'tier-2': 0.25, 'tier-3': 0.08 };
const CRIT_WEIGHT: Record<string, number> = { critical: 1.0, high: 0.7, medium: 0.4, low: 0.15 };

export interface BlastRadiusNode {
  id: string;
  name: string;
  tier: string;
  hops: number;             // 1 = direct, 2 = 2nd-degree, ...
  impactScore: number;      // 0..1
  estUsers: number;
  estRevenuePerHour: number;
}
export interface BlastRadius {
  rootServiceId: string;
  rootServiceName: string;
  affected: BlastRadiusNode[];
  totals: { services: number; users: number; revenuePerHour: number; criticalCount: number };
}

// Attack-type modifiers shape the simulated impact (revenue/users) without
// changing the BFS topology. Keeps the demo deterministic per (service, attack).
const ATTACK_PROFILE: Record<AttackType, { rev: number; users: number; label: string }> = {
  'service-outage':       { rev: 1.0,  users: 1.0,  label: 'Service outage' },
  'ransomware':           { rev: 1.4,  users: 1.2,  label: 'Ransomware encryption event' },
  'ddos':                 { rev: 0.9,  users: 1.6,  label: 'Distributed denial-of-service' },
  'data-exfil':           { rev: 0.6,  users: 0.8,  label: 'Data exfiltration in progress' },
  'cloud-region-outage':  { rev: 1.6,  users: 1.5,  label: 'Cloud region failure' },
};

export function computeBlastRadius(
  rootServiceId: string,
  servicesIn: Service[],
  deps: ServiceDependency[],
  attack: AttackType = 'service-outage',
): BlastRadius {
  const profile = ATTACK_PROFILE[attack] ?? ATTACK_PROFILE['service-outage'];
  const byId = new Map(servicesIn.map(s => [s.id, s]));
  const root = byId.get(rootServiceId);
  if (!root) {
    return {
      rootServiceId,
      rootServiceName: 'Unknown',
      affected: [],
      totals: { services: 0, users: 0, revenuePerHour: 0, criticalCount: 0 },
    };
  }
  // BFS: who depends (transitively) on root? edge: upstream -> downstream
  // i.e. when `root` (upstream) breaks, every `downstream` is affected.
  const visited = new Map<string, { hops: number; edgeCrit: number }>();
  const queue: Array<{ id: string; hops: number; carriedCrit: number }> = [{ id: root.id, hops: 0, carriedCrit: 1.0 }];
  while (queue.length) {
    const cur = queue.shift()!;
    const out = deps.filter(d => d.upstreamId === cur.id);
    for (const e of out) {
      if (visited.has(e.downstreamId)) continue;
      const crit = CRIT_WEIGHT[(e.criticality as string) || 'medium'] ?? 0.4;
      const carried = cur.carriedCrit * crit;
      visited.set(e.downstreamId, { hops: cur.hops + 1, edgeCrit: carried });
      queue.push({ id: e.downstreamId, hops: cur.hops + 1, carriedCrit: carried });
    }
  }
  const affected: BlastRadiusNode[] = [];
  for (const [id, meta] of visited) {
    const s = byId.get(id);
    if (!s) continue;
    const tierW = TIER_WEIGHT[s.tier] ?? 0.25;
    const impact = Math.max(0.05, Math.min(1, tierW * meta.edgeCrit * (1 / Math.max(1, meta.hops * 0.6))));
    // Demo dollar/users heuristic: tier-0 ~ 50k users, $80k/hr; scale down by tier.
    const users = Math.round(50_000 * tierW * impact * profile.users);
    const revenue = Math.round(80_000 * tierW * impact * profile.rev);
    affected.push({ id, name: s.name, tier: s.tier, hops: meta.hops, impactScore: impact, estUsers: users, estRevenuePerHour: revenue });
  }
  affected.sort((a, b) => b.impactScore - a.impactScore);
  const totals = affected.reduce(
    (acc, n) => ({
      services: acc.services + 1,
      users: acc.users + n.estUsers,
      revenuePerHour: acc.revenuePerHour + n.estRevenuePerHour,
      criticalCount: acc.criticalCount + (n.tier === 'tier-0' || n.tier === 'tier-1' ? 1 : 0),
    }),
    { services: 0, users: 0, revenuePerHour: 0, criticalCount: 0 },
  );
  return { rootServiceId: root.id, rootServiceName: root.name, affected, totals };
}

// ── Pre-deployment gate ────────────────────────────────────────────────────
export interface GateSignal {
  name: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  weight: number; // 0..1
}
export interface GateResult {
  decision: 'proceed' | 'hold' | 'block';
  riskScore: number; // 0..100, higher = riskier
  signals: GateSignal[];
  rationale: string;
}

export interface PreDeployGateInput {
  projectId: string;
  service?: Service;
  changeRef?: string;
  recentIncidentCount?: number;
}

export function runPreDeployGate(opts: PreDeployGateInput): GateResult {
  const seed = hashString(`${opts.projectId}:${opts.changeRef || ''}:${Date.now() / (60_000 * 7) | 0}`);
  const rand = mulberry32(seed);
  const tier = opts.service?.tier || 'tier-2';
  const tierW = TIER_WEIGHT[tier] ?? 0.25;

  const errBudget = rand();    // 0..1, lower = more burned
  const testCov   = 0.5 + rand() * 0.5;
  const depFanout = Math.floor(rand() * 9);
  const recentInc = opts.recentIncidentCount ?? Math.floor(rand() * 3);
  const cobwHrs   = 6 + Math.floor(rand() * 18); // change-of-business window

  const signals: GateSignal[] = [
    {
      name: 'SLO error budget',
      status: errBudget > 0.5 ? 'pass' : errBudget > 0.2 ? 'warn' : 'fail',
      detail: `${Math.round(errBudget * 100)}% of monthly budget remaining`,
      weight: 0.30,
    },
    {
      name: 'Test coverage delta',
      status: testCov > 0.8 ? 'pass' : testCov > 0.65 ? 'warn' : 'fail',
      detail: `${Math.round(testCov * 100)}% on changed lines`,
      weight: 0.15,
    },
    {
      name: 'Dependency fan-out',
      status: depFanout < 3 ? 'pass' : depFanout < 6 ? 'warn' : 'fail',
      detail: `${depFanout} downstream services depend on this`,
      weight: 0.20,
    },
    {
      name: 'Recent incident proximity',
      status: recentInc === 0 ? 'pass' : recentInc < 2 ? 'warn' : 'fail',
      detail: `${recentInc} incident(s) on this service in last 7 days`,
      weight: 0.20,
    },
    {
      name: 'Change-of-business window',
      status: cobwHrs > 12 ? 'pass' : cobwHrs > 6 ? 'warn' : 'fail',
      detail: `${cobwHrs}h until next freeze window`,
      weight: 0.15,
    },
  ];

  // weighted risk score: fail=1, warn=0.5, pass=0; scale by tier criticality.
  let raw = 0;
  let totalW = 0;
  for (const s of signals) {
    const v = s.status === 'fail' ? 1 : s.status === 'warn' ? 0.5 : 0;
    raw += v * s.weight;
    totalW += s.weight;
  }
  const baseScore = (raw / totalW) * 100;
  const riskScore = Math.min(100, Math.round(baseScore * (0.6 + tierW * 0.8)));

  let decision: GateResult['decision'];
  if (riskScore >= 70) decision = 'block';
  else if (riskScore >= 40) decision = 'hold';
  else decision = 'proceed';

  const fails = signals.filter(s => s.status === 'fail').map(s => s.name);
  const warns = signals.filter(s => s.status === 'warn').map(s => s.name);
  const rationale = decision === 'proceed'
    ? `Low aggregate risk (${riskScore}/100). All critical signals pass${warns.length ? ` (warnings on ${warns.join(', ')})` : ''}. Cleared to deploy.`
    : decision === 'hold'
    ? `Moderate risk (${riskScore}/100). Holding for a human approver — fails: ${fails.join(', ') || 'none'}; warns: ${warns.join(', ') || 'none'}.`
    : `High risk (${riskScore}/100) on a ${tier} service. Blocking until: ${fails.join(', ')}.`;

  return { decision, riskScore, signals, rationale };
}

// ── War-room agent dialogue ────────────────────────────────────────────────
export type AgentStance = 'support' | 'object' | 'neutral' | 'escalate';
export interface AgentTurn {
  fromAgent: string;
  toAgent?: string | null;
  intent: 'observe' | 'propose' | 'ack' | 'decline' | 'escalate' | 'resolve';
  stance: AgentStance;
  confidence: number; // 0-100
  content: string;
  refs?: Array<{ type: string; id: string; label?: string }>;
}

export interface WarRoomInput {
  incident: Incident;
  blast: BlastRadius;
  sopName?: string;
  attack?: AttackType;
}

export function composeWarRoom(opts: WarRoomInput): AgentTurn[] {
  const sop = opts.sopName || 'SOP-OPS-014: Service-Down Failover';
  const top3 = opts.blast.affected.slice(0, 3).map(a => a.name);
  const fmtMoney = (n: number) =>
    n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M` : `$${Math.round(n / 1000)}k`;
  const fmtUsers = (n: number) =>
    n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n);

  // Confidence is a function of signal strength: more affected services and
  // a tier-0/1 root produce higher confidence in the assertion.
  const baseConf = Math.min(95, 60 + opts.blast.totals.services * 4 + opts.blast.totals.criticalCount * 6);
  return [
    {
      fromAgent: 'observability',
      intent: 'observe',
      stance: 'neutral',
      confidence: baseConf,
      content:
        `Detected ${opts.incident.severity.toUpperCase()} on **${opts.incident.serviceName}** — ${opts.incident.symptom || opts.incident.title}. ` +
        `Blast radius: ${opts.blast.totals.services} downstream services, est. ${fmtUsers(opts.blast.totals.users)} users impacted. ` +
        (top3.length ? `Top exposure: ${top3.join(', ')}.` : ''),
    },
    {
      fromAgent: 'observability',
      toAgent: 'finops',
      intent: 'propose',
      stance: 'support',
      confidence: Math.min(90, baseConf - 5),
      content:
        `Quantify revenue exposure and recommend a cap. My estimate is **${fmtMoney(opts.blast.totals.revenuePerHour)}/hr** on direct downstream services.`,
    },
    {
      fromAgent: 'finops',
      toAgent: 'observability',
      intent: 'ack',
      stance: 'support',
      confidence: Math.min(92, baseConf),
      content:
        `Confirmed exposure ~${fmtMoney(opts.blast.totals.revenuePerHour)}/hr. Recommend authorising the active-active failover spend (~$${(8 + Math.floor((opts.blast.totals.revenuePerHour / 80_000)) * 4)}k/hr surge cost) — ROI positive after 28 minutes of outage.`,
    },
    {
      fromAgent: 'observability',
      toAgent: 'governance',
      intent: 'propose',
      stance: 'support',
      confidence: Math.min(88, baseConf - 8),
      content:
        `Failover would route traffic across regions. Please confirm regulatory + customer-comms posture.`,
    },
    {
      fromAgent: 'governance',
      toAgent: 'observability',
      intent: 'ack',
      stance: opts.incident.severity === 'sev1' ? 'escalate' : 'support',
      confidence: opts.incident.severity === 'sev1' ? 96 : 84,
      content:
        opts.incident.severity === 'sev1'
          ? `${sop} authorises tier-0 cross-region failover. DORA Art. 19 incident clock started; major-incident notice to regulator queued for **+4h** if not resolved. Customer comms template ready.`
          : `${sop} permits the proposed action without external notification. Internal stakeholder alert sent.`,
    },
    {
      fromAgent: 'observability',
      intent: 'resolve',
      stance: 'support',
      confidence: Math.min(94, baseConf + 3),
      content:
        `Proceeding with cross-region failover. Telemetry will be re-checked in 5 min; auto-rollback armed if error rate > 2% sustained.`,
    },
  ];
}

// ── Joint deploy-gate dialogue ─────────────────────────────────────────────
// The pre-deploy gate is not just an Observability call — FinOps overlays
// cost-of-downtime on top of the risk score and Governance checks the SOP.
// All three perspectives are scripted as agent_messages on `gate:<id>`.
export interface DeployGateDialogueInput {
  gateId: string;
  projectId: string;
  projectName?: string;
  service?: Service;
  result: GateResult;
  changeRef?: string;
}

export function composeDeployGateDialogue(opts: DeployGateDialogueInput): AgentTurn[] {
  const { result, service, projectName, changeRef } = opts;
  const tier = service?.tier ?? 'tier-2';
  const fails = result.signals.filter(s => s.status === 'fail');
  const warns = result.signals.filter(s => s.status === 'warn');
  const tierWeight = TIER_WEIGHT[tier] ?? 0.25;
  // Cost-of-downtime sketch: tier-0 ~ $80k/hr exposure on a 30-min outage.
  const downtimeCost = Math.round(80_000 * tierWeight * 0.5);
  const sopRef = tier === 'tier-0' || tier === 'tier-1'
    ? 'SOP-SOX-CHG-01: Production Change Control'
    : 'SOP-CHG-STD-04: Standard Change';

  // Confidence reflects gate certainty: low risk + few warns = high confidence.
  const obsConf = Math.max(60, Math.min(98, 100 - result.riskScore));
  const finopsStance: AgentStance = result.decision === 'proceed' ? 'support' : 'object';
  const govStance: AgentStance = result.decision === 'block' ? 'object' : result.decision === 'hold' ? 'escalate' : 'support';
  return [
    {
      fromAgent: 'observability',
      intent: 'observe',
      stance: result.decision === 'proceed' ? 'support' : result.decision === 'hold' ? 'escalate' : 'object',
      confidence: obsConf,
      content:
        `Pre-deploy gate for **${projectName || opts.projectId}** ${changeRef ? `(${changeRef}) ` : ''}— ` +
        `risk **${result.riskScore}/100**, decision **${result.decision.toUpperCase()}**. ` +
        (fails.length ? `Fails: ${fails.map(f => f.name).join(', ')}. ` : '') +
        (warns.length ? `Warns: ${warns.map(w => w.name).join(', ')}.` : ''),
    },
    {
      fromAgent: 'finops',
      toAgent: 'observability',
      intent: result.decision === 'proceed' ? 'ack' : 'propose',
      stance: finopsStance,
      confidence: result.decision === 'proceed' ? 88 : 75,
      content: result.decision === 'proceed'
        ? `Cost-of-downtime acceptable: ~$${(downtimeCost/1000).toFixed(0)}k exposure on a 30-min worst-case rollback for a ${tier} service. No FinOps objection.`
        : `Cost-of-downtime if this ships and we roll back: ~$${(downtimeCost/1000).toFixed(0)}k. Recommend deferring to next change window or splitting the change.`,
    },
    {
      fromAgent: 'governance',
      toAgent: 'observability',
      intent: result.decision === 'block' ? 'decline' : 'ack',
      stance: govStance,
      confidence: result.decision === 'block' ? 95 : result.decision === 'hold' ? 80 : 90,
      content: result.decision === 'block'
        ? `${sopRef} mandates a CAB review when fail signals include high-criticality controls. Cannot waive — please re-submit after remediation.`
        : result.decision === 'hold'
        ? `${sopRef}: hold is consistent with policy; an emergency-change override is available with VP approval and an audit-trail entry.`
        : `${sopRef}: standard change permitted. No additional approvals required.`,
    },
    {
      fromAgent: 'observability',
      intent: 'resolve',
      stance: result.decision === 'proceed' ? 'support' : result.decision === 'hold' ? 'escalate' : 'object',
      confidence: obsConf,
      content: result.decision === 'proceed'
        ? `Joint verdict: **PROCEED**. Telemetry will watch the change window; auto-rollback armed.`
        : result.decision === 'hold'
        ? `Joint verdict: **HOLD** — awaiting human approver. Override would be captured to the audit trail.`
        : `Joint verdict: **BLOCK** — change is denied by policy until remediation lands.`,
    },
  ];
}

// ── DORA metrics (per project, deterministic) ──────────────────────────────
export interface DoraMetrics {
  projectId: string;
  deploymentFrequencyPerWeek: number; // higher is better
  leadTimeForChangesHours: number;    // lower is better
  changeFailureRatePct: number;       // 0–100, lower is better
  meanTimeToRestoreMinutes: number;   // lower is better
  band: 'elite' | 'high' | 'medium' | 'low';
  source: 'simulated';
}

export function generateDoraMetrics(projectId: string): DoraMetrics {
  const rand = mulberry32(hashString(`dora:${projectId}`));
  const deploymentFrequencyPerWeek = +(2 + rand() * 28).toFixed(1);
  const leadTimeForChangesHours    = +(2 + rand() * 90).toFixed(1);
  const changeFailureRatePct       = +(2 + rand() * 28).toFixed(1);
  const meanTimeToRestoreMinutes   = +(15 + rand() * 600).toFixed(0);
  // Crude band derivation; not a real DORA classifier, just enough for UI.
  const score =
    (deploymentFrequencyPerWeek > 14 ? 3 : deploymentFrequencyPerWeek > 5 ? 2 : 1) +
    (leadTimeForChangesHours    < 24 ? 3 : leadTimeForChangesHours < 48 ? 2 : 1) +
    (changeFailureRatePct       < 10 ? 3 : changeFailureRatePct < 20 ? 2 : 1) +
    (meanTimeToRestoreMinutes   < 60 ? 3 : meanTimeToRestoreMinutes < 240 ? 2 : 1);
  const band: DoraMetrics['band'] = score >= 11 ? 'elite' : score >= 9 ? 'high' : score >= 6 ? 'medium' : 'low';
  return { projectId, deploymentFrequencyPerWeek, leadTimeForChangesHours, changeFailureRatePct, meanTimeToRestoreMinutes, band, source: 'simulated' };
}

// ── Default simulated provider ─────────────────────────────────────────────
export const simulatedObservabilityProvider: IObservabilityProvider = {
  generateTelemetry,
  computeBlastRadius,
  runPreDeployGate,
  composeWarRoom,
  composeDeployGateDialogue,
};
