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

// WTW-aligned service catalog. Names + owners map to the platforms WTW
// actually runs (LifeSight retirement platform, Cushon ISA/SIPP API,
// Newfront broker quoting, Radar 5 actuarial, Global Benefits Connect /
// GBC, Zero-Trust Identity Hub, Risk IQ analytics, etc.). The
// `linkedProjectKeyword` lets the seeder link each service to a matching
// active WTW project so blast-radius rollups have plausible owners.
interface SvcSeedX extends SvcSeed { linkedProjectKeyword?: string[] }
const SERVICES: SvcSeedX[] = [
  // Tier-0: revenue / customer-facing
  { slug: 'lifesight-portal',  name: 'LifeSight Member Portal',     tier: 'tier-0', domain: 'retirement',     owner: 'LifeSight Eng',          region: 'london',
    description: 'Master-trust member portal serving ~340k UK retirement members.',
    slo: { latencyMs: 350, errorRate: 0.005, availability: 0.999 },
    linkedProjectKeyword: ['LifeSight', 'Master Trust', 'Retirement'] },
  { slug: 'cushon-api',        name: 'Cushon ISA/SIPP API',         tier: 'tier-0', domain: 'wealth',         owner: 'Cushon Eng',             region: 'london',
    description: 'Public API powering Cushon workplace savings + ISA/SIPP transactions.',
    slo: { latencyMs: 250, errorRate: 0.005, availability: 0.999 },
    linkedProjectKeyword: ['Cushon', 'Wealth', 'Workplace Savings'] },
  { slug: 'newfront-quoting',  name: 'Newfront Quoting Workbench',  tier: 'tier-0', domain: 'broking',        owner: 'Newfront Platform',      region: 'us-east',
    description: 'Modern broker quoting + bind UI for the Newfront acquisition.',
    slo: { latencyMs: 300, errorRate: 0.005, availability: 0.999 },
    linkedProjectKeyword: ['Newfront', 'Broker', 'Acquisition'] },
  { slug: 'gbc-portal',        name: 'Global Benefits Connect',     tier: 'tier-0', domain: 'health-benefits',owner: 'H&B Platform',           region: 'london',
    description: 'Multinational benefits management portal used by 1,800+ corporate clients.',
    slo: { latencyMs: 400, errorRate: 0.005, availability: 0.999 },
    linkedProjectKeyword: ['GBC', 'Benefits', 'Health'] },
  { slug: 'embark-portal',     name: 'Embark D2C Platform',         tier: 'tier-0', domain: 'wealth',         owner: 'Embark Eng',             region: 'london',
    description: 'Direct-to-consumer SIPP/GIA experience post-Embark divestiture transition.',
    slo: { latencyMs: 350, errorRate: 0.01,  availability: 0.998 },
    linkedProjectKeyword: ['Embark', 'D2C', 'Divestiture'] },

  // Tier-1: core platform
  { slug: 'radar-5',           name: 'Radar 5 Pricing Engine',      tier: 'tier-1', domain: 'pricing',        owner: 'ICT Pricing Eng',        region: 'london',
    description: 'Actuarial pricing + portfolio management used by 350+ insurer clients.',
    slo: { latencyMs: 600, errorRate: 0.005, availability: 0.998 },
    linkedProjectKeyword: ['Radar', 'Pricing', 'ICT'] },
  { slug: 'unify',             name: 'Unify Underwriting Platform', tier: 'tier-1', domain: 'broking',        owner: 'CRB Platform',           region: 'london',
    description: 'Global commercial-risk-broking placement and submission workflow.',
    slo: { latencyMs: 500, errorRate: 0.005, availability: 0.998 },
    linkedProjectKeyword: ['Unify', 'CRB', 'Commercial Risk'] },
  { slug: 'iam-zero-trust',    name: 'Zero-Trust Identity Hub',     tier: 'tier-1', domain: 'platform',       owner: 'Cyber & Identity',       region: 'global',
    description: 'OIDC + workforce/customer SSO + step-up MFA. Used by every WTW app.',
    slo: { latencyMs: 150, errorRate: 0.001, availability: 0.9995 },
    linkedProjectKeyword: ['Zero-Trust', 'Identity', 'Cyber'] },
  { slug: 'tranzact-fulfil',   name: 'TRANZACT Fulfillment',        tier: 'tier-1', domain: 'consumer',       owner: 'Consumer Eng',           region: 'us-east',
    description: 'Health-insurance lead routing + fulfillment for the divesting TRANZACT segment.',
    slo: { latencyMs: 700, errorRate: 0.01,  availability: 0.998 },
    linkedProjectKeyword: ['TRANZACT', 'Divestiture', 'Consumer'] },
  { slug: 'global-payroll',    name: 'Global Payroll Hub',          tier: 'tier-1', domain: 'finance',        owner: 'WTW Finance IT',         region: 'global',
    description: 'Workforce payroll + benefits disbursement integrated with Workday.',
    slo: { latencyMs: 800, errorRate: 0.01,  availability: 0.998 },
    linkedProjectKeyword: ['Workday', 'Payroll', 'Total Rewards'] },

  // Tier-2: shared services
  { slug: 'risk-iq',           name: 'Risk IQ Analytics',           tier: 'tier-2', domain: 'data',           owner: 'Data Platform',          region: 'global',
    description: 'Snowflake-backed analytics serving Radar 5, GBC, LifeSight dashboards.',
    linkedProjectKeyword: ['Analytics', 'Data Platform', 'Snowflake'] },
  { slug: 'docu-svc',          name: 'Document Generation Service', tier: 'tier-2', domain: 'platform',       owner: 'Platform Eng',           region: 'global',
    description: 'Policy + benefits document generation, e-sig (DocuSign), archival.',
    linkedProjectKeyword: ['Document', 'Platform'] },
  { slug: 'notify-svc',        name: 'WTW Notification Service',    tier: 'tier-2', domain: 'platform',       owner: 'Platform Eng',           region: 'global',
    description: 'Email/SMS/push for member, broker, and corporate communications.',
    linkedProjectKeyword: ['Notification', 'Comms'] },
  { slug: 'gdpr-vault',        name: 'EU GDPR / DORA Vault',        tier: 'tier-2', domain: 'governance',     owner: 'Privacy & Compliance',   region: 'london',
    description: 'PII tokenisation + DORA-aligned ICT incident evidence store.',
    linkedProjectKeyword: ['GDPR', 'DORA', 'Privacy'] },

  // Tier-3: internal tools
  { slug: 'broker-onboard',    name: 'Broker Onboarding Workbench', tier: 'tier-3', domain: 'broking',        owner: 'CRB Operations',         region: 'london',
    description: 'Internal tool used by broker-relations to onboard new commercial brokers.' },
  { slug: 'finance-reporting', name: 'Finance Reporting Portal',    tier: 'tier-3', domain: 'finance',        owner: 'WTW Finance IT',         region: 'global',
    description: 'Self-service finance + actuarial dashboards for the CFO office.' },
];

// upstream → [downstream, criticality]
const DEPENDENCIES: Array<[string, string, 'critical' | 'high' | 'medium' | 'low']> = [
  // identity is the floor for every customer-facing surface
  ['iam-zero-trust',  'lifesight-portal',  'critical'],
  ['iam-zero-trust',  'cushon-api',        'critical'],
  ['iam-zero-trust',  'newfront-quoting',  'critical'],
  ['iam-zero-trust',  'gbc-portal',        'critical'],
  ['iam-zero-trust',  'embark-portal',     'critical'],
  ['iam-zero-trust',  'broker-onboard',    'medium'],
  ['iam-zero-trust',  'finance-reporting', 'medium'],
  // Radar 5 prices the broking + benefits surfaces
  ['radar-5',         'newfront-quoting',  'critical'],
  ['radar-5',         'unify',             'critical'],
  ['radar-5',         'gbc-portal',        'high'],
  // Unify feeds Newfront broker workflow
  ['unify',           'newfront-quoting',  'high'],
  // Wealth platforms
  ['cushon-api',      'embark-portal',     'high'],
  ['global-payroll',  'cushon-api',        'high'],
  ['global-payroll',  'lifesight-portal',  'critical'],
  // Benefits + consumer
  ['gbc-portal',      'lifesight-portal',  'medium'],
  ['tranzact-fulfil', 'gbc-portal',        'high'],
  // Shared platform services
  ['docu-svc',        'lifesight-portal',  'medium'],
  ['docu-svc',        'gbc-portal',        'medium'],
  ['docu-svc',        'newfront-quoting',  'medium'],
  ['notify-svc',      'lifesight-portal',  'low'],
  ['notify-svc',      'cushon-api',        'low'],
  ['notify-svc',      'gbc-portal',        'low'],
  ['notify-svc',      'tranzact-fulfil',   'medium'],
  ['gdpr-vault',      'lifesight-portal',  'high'],
  ['gdpr-vault',      'gbc-portal',        'high'],
  ['gdpr-vault',      'cushon-api',        'high'],
  // Analytics consumers
  ['risk-iq',         'finance-reporting', 'medium'],
  ['radar-5',         'risk-iq',           'low'],
  ['gbc-portal',      'risk-iq',           'low'],
  ['lifesight-portal','risk-iq',           'low'],
];

// Three demo SOPs the agents reference during incidents and deploy gates.
const SOPS: Array<{ code: string; title: string; category: string; regulator: string; summary: string; steps: Array<{order: number; action: string; owner: string}>; triggers: string[] }> = [
  {
    code: 'SOP-DORA-019',
    title: 'DORA Art. 19 — Major ICT-Related Incident Reporting',
    category: 'regulatory',
    regulator: 'DORA',
    summary: 'EU Digital Operational Resilience Act major-incident notification flow: initial within 4h, intermediate within 72h, final within 1 month.',
    steps: [
      { order: 1, action: 'Classify severity against DORA major-incident criteria',  owner: 'Risk & Governance' },
      { order: 2, action: 'Open regulator notification draft (Initial — T+4h)',      owner: 'Risk & Governance' },
      { order: 3, action: 'Engage Crisis Management Team and start customer-comms', owner: 'Operations' },
      { order: 4, action: 'Escalate to Board if revenue impact > €5M or SLAs breach', owner: 'Executive Sponsor' },
    ],
    triggers: ['sev1', 'tier-0', 'data-exfil', 'cloud-region-outage'],
  },
  {
    code: 'SOP-SOX-CHG-01',
    title: 'SOX Production Change Control',
    category: 'change-control',
    regulator: 'SOX',
    summary: 'All financially material changes require CAB review, peer-approved test evidence, and an audit-trail record. Emergency overrides need VP approval.',
    steps: [
      { order: 1, action: 'Attach risk score and test evidence to the change record',  owner: 'Engineering' },
      { order: 2, action: 'CAB review (or async approval if score < 40 / non-tier-0)',  owner: 'Change Advisory Board' },
      { order: 3, action: 'Capture VP approval for any override into audit trail',      owner: 'Engineering Manager' },
      { order: 4, action: 'Post-deploy verification + rollback drill',                  owner: 'Engineering' },
    ],
    triggers: ['deploy', 'tier-0', 'tier-1', 'override'],
  },
  {
    code: 'SOP-OPS-014',
    title: 'Tokyo Region Cross-Region Failover',
    category: 'failover',
    regulator: 'internal',
    summary: 'Active-active failover playbook for tier-0 customer-facing services from tokyo-az-1 to dublin-az-2. Pre-warmed standby; expected RTO 12 min, RPO < 30 s.',
    steps: [
      { order: 1, action: 'Health-check standby region; verify replication lag < 60 s', owner: 'SRE on-call' },
      { order: 2, action: 'Drain primary; flip global LB weight to standby',           owner: 'SRE on-call' },
      { order: 3, action: 'Notify FinOps of surge spend; capture ROI calc',            owner: 'FinOps' },
      { order: 4, action: 'Schedule failback or stay-in-region after stability window', owner: 'Service Owner' },
    ],
    triggers: ['sev1', 'tier-0', 'cloud-region-outage'],
  },
];

export async function seedObservability(configId?: string): Promise<{ inserted: number; sopsInserted: number }> {
  const cfgId = configId ?? await getActiveConfigId();
  const existing = await storage.getServices(cfgId);
  const tenant: TenantScopedStorage = storage.scoped(cfgId);
  let inserted = 0;
  if (existing.length === 0) {
    // Best-effort link each WTW service to an active project name match so
    // blast-radius rollups attribute to a real WTW initiative.
    const tenantProjects = await storage.getProjects(cfgId);
    const matchProject = (kws?: string[]) => {
      if (!kws || tenantProjects.length === 0) return null;
      for (const kw of kws) {
        const hit = tenantProjects.find(p => p.name.toLowerCase().includes(kw.toLowerCase()));
        if (hit) return hit.id;
      }
      return null;
    };
    const slugToId = new Map<string, string>();
    for (const s of SERVICES) {
      const projectId = matchProject(s.linkedProjectKeyword);
      const created = await tenant.createService({
        name: s.name, slug: s.slug, tier: s.tier, domain: s.domain,
        owner: s.owner, region: s.region, status: s.status || 'healthy',
        slo: s.slo || { latencyMs: 300, errorRate: 0.01, availability: 0.999 },
        description: s.description,
        ...(projectId ? { projectId } : {}),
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
    inserted = SERVICES.length;
  }
  const existingSops = await storage.getSops(cfgId);
  let sopsInserted = 0;
  if (existingSops.length === 0) {
    for (const sop of SOPS) {
      await tenant.createSop({
        code: sop.code, title: sop.title, category: sop.category, regulator: sop.regulator,
        summary: sop.summary, steps: sop.steps, triggers: sop.triggers,
      });
      sopsInserted++;
    }
  }
  return { inserted, sopsInserted };
}
