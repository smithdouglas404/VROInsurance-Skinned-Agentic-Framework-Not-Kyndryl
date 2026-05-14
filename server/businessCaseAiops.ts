// Task #26 — AIOps Intelligence on Business Cases.
//
// Pure, deterministic computation of an "operational risk" view for a single
// business case. Reads (within one tenant) the AIOps tables seeded by Task #20
// (services, incidents, deploy_gates) and the project portfolio. No writes.
//
// Linkage strategy:
//   1. business_cases.linked_projects[] holds project NAMES (legacy).
//   2. We resolve those names to project IDs within the same configId.
//   3. We pull services whose service.projectId matches.
//   4. We pull incidents/deploy_gates that reference those services.
//
// Fallback (when no service rows match — a real condition for several demo
// tenants whose observability data was misfiled under blast-dlg-* configIds):
// derive a "portfolio-modeled" risk view from project status/predictability/
// flow_efficiency so the panel still renders something honest. The response
// is tagged `source: 'portfolio-modeled'` so the UI can label it accurately.

import type { Project, Service, Incident, DeployGate, BusinessCaseAiops } from '@shared/schema';

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

interface ComputeInput {
  businessCaseId: string;
  linkedProjectNames: string[];
  projects: Project[];
  services: Service[];
  incidents: Incident[];
  deployGates: DeployGate[];
}

function clamp(n: number, lo = 0, hi = 100): number {
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

function pctToNumber(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = String(s).match(/(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return Number.isFinite(n) ? n : null;
}

function verdictForScore(score: number): BusinessCaseAiops['selection']['verdict'] {
  if (score >= 65) return 'redesign';
  if (score >= 30) return 're-evaluate';
  return 'proceed';
}

function feasibilityForHeadroom(h: number): BusinessCaseAiops['resource']['feasibility'] {
  if (h >= 0.4) return 'feasible';
  if (h >= 0.15) return 'tight';
  return 'infeasible';
}

function serviceHeadroom(svc: Service): number {
  // SLO blob: { availability: 0.999, latencyMs: 350, errorRate: 0.005 }
  const slo = (svc.slo as Record<string, unknown> | null) ?? {};
  const avail = typeof slo.availability === 'number' ? slo.availability : 0.99;
  const errRate = typeof slo.errorRate === 'number' ? slo.errorRate : 0.01;
  // Headroom proxy: how far is current SLO from saturation, downgraded by
  // current status. Healthy tier-0 with strong avail → ~0.5 headroom; degraded
  // → ~0.15; down → ~0.05.
  const base = clamp((avail - 0.99) * 50 + (0.02 - errRate) * 25, 0, 1) as number;
  const statusFactor = svc.status === 'down' ? 0.1 : svc.status === 'degraded' ? 0.5 : 1;
  return Math.max(0, Math.min(1, base * statusFactor));
}

export function computeBusinessCaseAiops(input: ComputeInput): BusinessCaseAiops {
  const { businessCaseId, linkedProjectNames, projects, services, incidents, deployGates } = input;

  // Match linked_projects (case-insensitive name → project) to find project IDs.
  const nameSet = new Set(linkedProjectNames.map(n => n.trim().toLowerCase()).filter(Boolean));
  const matchedProjects = projects.filter(p => nameSet.has((p.name || '').trim().toLowerCase()));
  const projectIds = new Set(matchedProjects.map(p => p.id));

  // Services whose projectId matches one of the linked projects.
  const linkedServices = services.filter(s => s.projectId && projectIds.has(s.projectId));
  const linkedServiceIds = new Set(linkedServices.map(s => s.id));

  // ── Path A: real telemetry available ─────────────────────────────────────
  if (linkedServices.length > 0) {
    const cutoff = Date.now() - NINETY_DAYS_MS;
    const recentIncidents = incidents.filter(i => {
      const t = i.startedAt ? new Date(i.startedAt).getTime() : 0;
      return t >= cutoff && (i.serviceId ? linkedServiceIds.has(i.serviceId) : false);
    });
    const sev1 = recentIncidents.filter(i => i.severity === 'sev1').length;
    const sev2 = recentIncidents.filter(i => i.severity === 'sev2').length;
    const sev3 = recentIncidents.filter(i => i.severity === 'sev3').length;

    const linkedGates = deployGates.filter(g =>
      g.serviceId ? linkedServiceIds.has(g.serviceId) : projectIds.has(g.projectId),
    );
    const blockedGates = linkedGates.filter(g => g.decision === 'block' || g.decision === 'hold').length;
    const blockedRate = linkedGates.length === 0 ? 0 : blockedGates / linkedGates.length;

    // SLO breaches: services currently degraded/down count as breach signals.
    const sloBreaches = linkedServices.filter(s => s.status === 'degraded' || s.status === 'down').length;

    const score = clamp(sev1 * 30 + sev2 * 15 + sev3 * 5 + blockedRate * 40 + sloBreaches * 10);
    const drivers: string[] = [];
    if (sev1 > 0) drivers.push(`${sev1} Sev-1 incident${sev1 === 1 ? '' : 's'} on linked services in last 90d`);
    if (sev2 > 0) drivers.push(`${sev2} Sev-2 incident${sev2 === 1 ? '' : 's'} on linked services`);
    if (blockedRate > 0.2) drivers.push(`${Math.round(blockedRate * 100)}% deploy-gate block rate`);
    if (sloBreaches > 0) drivers.push(`${sloBreaches} service${sloBreaches === 1 ? '' : 's'} currently breaching SLO`);
    if (drivers.length === 0) drivers.push('No material incidents or deploy-gate failures in the last 90 days');

    const headrooms = linkedServices.map(serviceHeadroom);
    const minHeadroom = headrooms.length ? Math.min(...headrooms) : 0;
    const tightest = linkedServices[headrooms.indexOf(minHeadroom)];
    const headroomRationale = tightest
      ? `Tightest constraint: ${tightest.name} (${tightest.tier}) at ${(minHeadroom * 100).toFixed(0)}% headroom against SLO`
      : 'No service-level SLO data available';

    return {
      businessCaseId,
      hasLinkedServices: true,
      source: 'telemetry',
      selection: {
        operationalRiskScore: Math.round(score),
        verdict: verdictForScore(score),
        sev1Count: sev1,
        sev2Count: sev2,
        sev3Count: sev3,
        blockedDeployRate: Number(blockedRate.toFixed(3)),
        sloBreaches,
        drivers,
      },
      resource: {
        sloHeadroom: Number(minHeadroom.toFixed(3)),
        feasibility: feasibilityForHeadroom(minHeadroom),
        headroomRationale,
        affectedServices: linkedServices
          .map(s => ({
            id: s.id,
            name: s.name,
            tier: s.tier,
            status: s.status ?? null,
            headroom: Number(serviceHeadroom(s).toFixed(3)),
          }))
          .sort((a, b) => a.headroom - b.headroom)
          .slice(0, 8),
      },
    };
  }

  // ── Path B: fallback portfolio model ─────────────────────────────────────
  // We have no telemetry for these projects; derive a credible operational
  // risk signal from project health/predictability/flow so the demo still
  // tells a story. Tagged `source: 'portfolio-modeled'` for honesty.
  if (matchedProjects.length === 0) {
    return {
      businessCaseId,
      hasLinkedServices: false,
      source: 'none',
      selection: {
        operationalRiskScore: 0,
        verdict: 'proceed',
        sev1Count: 0,
        sev2Count: 0,
        sev3Count: 0,
        blockedDeployRate: 0,
        sloBreaches: 0,
        drivers: ['No linked projects or services — connect this business case to projects in the portfolio to compute operational risk.'],
      },
      resource: {
        sloHeadroom: 0,
        feasibility: 'feasible',
        headroomRationale: 'No linked services',
        affectedServices: [],
      },
    };
  }

  // Map project status to synthetic incident counts (modeled).
  let sev1 = 0, sev2 = 0, sev3 = 0, sloBreaches = 0, blockedNumer = 0, blockedDenom = 0;
  const drivers: string[] = [];
  for (const p of matchedProjects) {
    const status = (p.status || '').toLowerCase();
    const pred = pctToNumber(p.predictability) ?? 70;
    const flow = pctToNumber(p.flowEfficiency) ?? 70;
    blockedDenom += 1;
    if (status === 'critical' || status === 'red') {
      sev1 += 1; sloBreaches += 1; blockedNumer += 1;
    } else if (status === 'at-risk' || status === 'amber') {
      sev2 += 1; sloBreaches += 1; blockedNumer += 0.5;
    } else if (status === 'delayed') {
      sev3 += 1; blockedNumer += 0.3;
    }
    if (pred < 40) sev2 += 1;
    if (flow < 40) sev3 += 1;
  }
  const blockedRate = blockedDenom === 0 ? 0 : blockedNumer / blockedDenom;
  const score = clamp(sev1 * 30 + sev2 * 15 + sev3 * 5 + blockedRate * 40 + sloBreaches * 10);

  const critical = matchedProjects.filter(p => (p.status || '').toLowerCase() === 'critical');
  const atRisk = matchedProjects.filter(p => ['at-risk', 'amber'].includes((p.status || '').toLowerCase()));
  if (critical.length) drivers.push(`${critical.length} linked project${critical.length === 1 ? ' is' : 's are'} in critical status (modeled as Sev-1 risk)`);
  if (atRisk.length) drivers.push(`${atRisk.length} linked project${atRisk.length === 1 ? ' is' : 's are'} at-risk (modeled as Sev-2 risk)`);
  const lowPred = matchedProjects.filter(p => (pctToNumber(p.predictability) ?? 70) < 40);
  if (lowPred.length) drivers.push(`${lowPred.length} linked project${lowPred.length === 1 ? '' : 's'} below 40% predictability`);
  if (drivers.length === 0) drivers.push('Linked projects are healthy with stable predictability — no telemetry-grade signals available');

  // Headroom proxy: average of (predictability * flow) / 10000, dampened.
  const headroomVals = matchedProjects.map(p => {
    const pred = pctToNumber(p.predictability) ?? 70;
    const flow = pctToNumber(p.flowEfficiency) ?? 70;
    return Math.max(0, Math.min(1, (pred / 100) * (flow / 100)));
  });
  const minHeadroom = headroomVals.length ? Math.min(...headroomVals) : 0;
  const tightest = matchedProjects[headroomVals.indexOf(minHeadroom)];

  return {
    businessCaseId,
    hasLinkedServices: false,
    source: 'portfolio-modeled',
    selection: {
      operationalRiskScore: Math.round(score),
      verdict: verdictForScore(score),
      sev1Count: sev1,
      sev2Count: sev2,
      sev3Count: sev3,
      blockedDeployRate: Number(blockedRate.toFixed(3)),
      sloBreaches,
      drivers,
    },
    resource: {
      sloHeadroom: Number(minHeadroom.toFixed(3)),
      feasibility: feasibilityForHeadroom(minHeadroom),
      headroomRationale: tightest
        ? `Modeled from portfolio: tightest constraint is ${tightest.name} (predictability × flow = ${(minHeadroom * 100).toFixed(0)}%)`
        : 'Modeled from portfolio status; no service-level telemetry available',
      affectedServices: [], // empty by definition in fallback mode
    },
  };
}
