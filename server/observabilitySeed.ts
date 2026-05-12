// Task #20 — Tokio Marine demo seed for the Observability/AIOps showcase.
//
// Idempotent: skips if any service already exists for the active tenant.
// Produces a small but realistic insurance-platform topology: customer-facing
// channels, core policy/claims systems, shared platform services, and a few
// internal tools — wired together with criticality-tagged dependencies.

import { storage, getActiveConfigId } from "./storage";
import type { TenantScopedStorage } from "./storage";

interface SvcSeed {
  slug: string;
  name: string;
  tier: 'tier-0' | 'tier-1' | 'tier-2' | 'tier-3';
  domain: string;
  owner: string;
  region: string;
  status?: 'healthy' | 'degraded' | 'down';
  description?: string;
  slo?: { latencyMs: number; errorRate: number; availability: number };
}

const SERVICES: SvcSeed[] = [
  // Tier-0: revenue / customer-facing
  { slug: 'broker-portal',     name: 'Broker Portal',           tier: 'tier-0', domain: 'distribution', owner: 'Distribution Eng', region: 'tokyo',
    description: 'Primary broker quoting + bind workflow. Handles ~12k bind transactions/day.',
    slo: { latencyMs: 350, errorRate: 0.005, availability: 0.999 } },
  { slug: 'quoting-engine',    name: 'Quoting Engine',          tier: 'tier-0', domain: 'pricing',      owner: 'Underwriting Eng',  region: 'tokyo',
    description: 'Real-time premium pricing for motor, fire, liability, marine.',
    slo: { latencyMs: 200, errorRate: 0.005, availability: 0.999 } },
  { slug: 'claims-fnol',       name: 'Claims FNOL',             tier: 'tier-0', domain: 'claims',       owner: 'Claims Eng',        region: 'tokyo',
    description: 'First-notice-of-loss intake for customers and brokers.',
    slo: { latencyMs: 400, errorRate: 0.005, availability: 0.999 } },
  { slug: 'mobile-bff',        name: 'Mobile BFF',              tier: 'tier-0', domain: 'distribution', owner: 'Mobile Eng',        region: 'tokyo',
    description: 'Backend-for-frontend serving the customer iOS/Android apps.',
    slo: { latencyMs: 300, errorRate: 0.01,  availability: 0.999 } },

  // Tier-1: core platform
  { slug: 'policy-admin',      name: 'Policy Admin System',     tier: 'tier-1', domain: 'core',         owner: 'Core Platform',     region: 'tokyo',
    description: 'System of record for in-force policies. Mainframe-fronted.',
    slo: { latencyMs: 500, errorRate: 0.005, availability: 0.998 } },
  { slug: 'claims-core',       name: 'Claims Core',             tier: 'tier-1', domain: 'claims',       owner: 'Claims Eng',        region: 'tokyo',
    description: 'Adjudication, reserves, payments engine.',
    slo: { latencyMs: 600, errorRate: 0.01,  availability: 0.998 } },
  { slug: 'identity-iam',      name: 'Identity / IAM',          tier: 'tier-1', domain: 'platform',     owner: 'Security Eng',      region: 'tokyo',
    description: 'OIDC + broker SSO. Used by every customer-facing app.',
    slo: { latencyMs: 150, errorRate: 0.001, availability: 0.9995 } },
  { slug: 'payments-gateway',  name: 'Payments Gateway',        tier: 'tier-1', domain: 'finance',      owner: 'FinTech Eng',       region: 'tokyo',
    description: 'Premium collection + claims disbursement; integrates JCB, Visa, Mizuho.',
    slo: { latencyMs: 700, errorRate: 0.01,  availability: 0.998 } },
  { slug: 'doc-service',       name: 'Document Service',        tier: 'tier-1', domain: 'platform',     owner: 'Platform Eng',      region: 'tokyo',
    description: 'Policy/claims document generation + e-signature.',
    slo: { latencyMs: 800, errorRate: 0.01,  availability: 0.997 } },

  // Tier-2: shared services
  { slug: 'rating-tables',     name: 'Rating Tables Service',   tier: 'tier-2', domain: 'pricing',      owner: 'Underwriting Eng',  region: 'tokyo',
    description: 'Versioned actuarial rating tables. Read-mostly.' },
  { slug: 'fraud-ml',          name: 'Fraud ML Scoring',        tier: 'tier-2', domain: 'risk',         owner: 'Data Science',      region: 'tokyo',
    description: 'Real-time fraud scoring on claims and quotes.' },
  { slug: 'notification-svc',  name: 'Notification Service',    tier: 'tier-2', domain: 'platform',     owner: 'Platform Eng',      region: 'tokyo',
    description: 'Email/SMS/push to customers, brokers, adjusters.' },
  { slug: 'analytics-stream',  name: 'Analytics Streaming',     tier: 'tier-2', domain: 'data',         owner: 'Data Platform',     region: 'tokyo',
    description: 'Kafka pipeline → data lake; powers real-time dashboards.' },

  // Tier-3: internal tools
  { slug: 'broker-onboard',    name: 'Broker Onboarding Tool',  tier: 'tier-3', domain: 'distribution', owner: 'Distribution Eng',  region: 'tokyo',
    description: 'Internal tool used by broker-relations team.' },
  { slug: 'reporting-portal',  name: 'Internal Reporting Portal', tier: 'tier-3', domain: 'data',       owner: 'Finance IT',        region: 'tokyo',
    description: 'Finance + actuarial self-service dashboards.' },
];

// upstream → [downstream, criticality]
const DEPENDENCIES: Array<[string, string, 'critical' | 'high' | 'medium' | 'low']> = [
  // identity is the floor
  ['identity-iam', 'broker-portal',      'critical'],
  ['identity-iam', 'mobile-bff',         'critical'],
  ['identity-iam', 'claims-fnol',        'critical'],
  ['identity-iam', 'broker-onboard',     'medium'],
  ['identity-iam', 'reporting-portal',   'medium'],
  // quoting
  ['quoting-engine', 'broker-portal',    'critical'],
  ['quoting-engine', 'mobile-bff',       'high'],
  ['rating-tables',  'quoting-engine',   'critical'],
  ['fraud-ml',       'quoting-engine',   'high'],
  // claims
  ['claims-fnol',    'mobile-bff',       'high'],
  ['claims-core',    'claims-fnol',      'critical'],
  ['claims-core',    'payments-gateway', 'high'],
  ['fraud-ml',       'claims-core',      'high'],
  ['doc-service',    'claims-core',      'medium'],
  // policy
  ['policy-admin',   'broker-portal',    'critical'],
  ['policy-admin',   'mobile-bff',       'high'],
  ['policy-admin',   'claims-core',      'critical'],
  ['doc-service',    'policy-admin',     'medium'],
  // payments + comms
  ['payments-gateway', 'broker-portal',  'high'],
  ['payments-gateway', 'mobile-bff',     'medium'],
  ['notification-svc', 'broker-portal',  'low'],
  ['notification-svc', 'mobile-bff',     'low'],
  ['notification-svc', 'claims-fnol',    'medium'],
  // analytics (downstream consumers)
  ['analytics-stream', 'reporting-portal','medium'],
  ['policy-admin',     'analytics-stream','low'],
  ['claims-core',      'analytics-stream','low'],
];

export async function seedObservability(configId?: string): Promise<{ inserted: number }> {
  const cfgId = configId ?? await getActiveConfigId();
  const existing = await storage.getServices(cfgId);
  if (existing.length > 0) {
    return { inserted: 0 };
  }
  const tenant: TenantScopedStorage = storage.scoped(cfgId);
  const slugToId = new Map<string, string>();
  for (const s of SERVICES) {
    const created = await tenant.createService({
      name: s.name, slug: s.slug, tier: s.tier, domain: s.domain,
      owner: s.owner, region: s.region, status: s.status || 'healthy',
      slo: s.slo || { latencyMs: 300, errorRate: 0.01, availability: 0.999 },
      description: s.description,
    });
    slugToId.set(s.slug, created.id);
  }
  for (const [up, down, crit] of DEPENDENCIES) {
    const upId = slugToId.get(up);
    const downId = slugToId.get(down);
    if (!upId || !downId) continue;
    await tenant.createServiceDependency({
      upstreamId: upId, downstreamId: downId, callType: 'sync', criticality: crit,
    });
  }
  return { inserted: SERVICES.length };
}
