import { storage, getActiveConfigId } from "./storage";
import type { InsertAgentActivityLog, InsertIntervention } from "@shared/schema";
import { db } from "./db";
import { vroMetrics, enterpriseRisks, climateMetrics } from "@shared/schema";
import { and, eq, sql } from "drizzle-orm";

export function simulationProjectReference(project: { id: string; name: string }) {
  // Display names are not identifiers. Slugging them creates orphan links and
  // cannot survive project renames or tenant switches.
  return { projectId: project.id, projectName: project.name };
}

export function isModeledSimulationSource(source: string | null | undefined): boolean {
  return /\b(modeled|simulation|synthetic|demo)\b/i.test(source || "");
}

// Tenant scoping (Task #121): this module runs as a background simulator
// driven by `setInterval`, with no Express request context. All
// `getActiveConfigId()` calls below resolve to the *globally* active
// white-label config (the most recently applied tenant). That is the
// intentional contract — when a different tenant is being served per request
// at the API layer, the simulator continues to populate data for whichever
// tenant the operator most recently switched into. To target a specific
// tenant, swap the global resolver for a concrete configId at the call site.

export const AGENTS = [
  { id: 'finops', name: 'FinOps Agent', focus: 'budget, cost, CPI, spending, financial', autonomy: 'full' },
  { id: 'tmo', name: 'TMO Agent', focus: 'schedule, timeline, SPI, velocity, sprints', autonomy: 'full' },
  { id: 'governance', name: 'Governance Agent', focus: 'compliance, approvals, escalations, policies', autonomy: 'supervised' },
  { id: 'planning', name: 'Planning Agent', focus: 'dependencies, roadmap, capacity, resources', autonomy: 'supervised' },
  { id: 'ocm', name: 'OCM Agent', focus: 'change management, adoption, training, communication', autonomy: 'full' },
  { id: 'integrated', name: 'Integrated Management Agent', focus: 'quality, testing, defects, coverage', autonomy: 'full' },
  { id: 'risk', name: 'Risk Agent', focus: 'risks, mitigation, contingency, threats', autonomy: 'supervised' },
];

const projectCache = new Map<string, { names: string[]; time: number }>();
let cachedProjectNames: string[] = [];

async function getProjectNames(): Promise<string[]> {
  const now = Date.now();
  const cfgId = await getActiveConfigId();
  const cached = projectCache.get(cfgId);
  if (cached && cached.names.length > 0 && now - cached.time < 60000) {
    cachedProjectNames = cached.names;
    return cached.names;
  }
  try {
    const projects = await storage.getProjects(cfgId);
    if (projects.length > 0) {
      const names = projects.map(p => p.name);
      projectCache.set(cfgId, { names, time: now });
      cachedProjectNames = names;
      return names;
    }
  } catch (e) {}
  const fallback = ['Enterprise Transformation Initiative'];
  cachedProjectNames = fallback;
  return fallback;
}

function getProjectNamesSync(): string[] {
  return cachedProjectNames.length > 0 ? cachedProjectNames : ['Enterprise Transformation Initiative'];
}

export const WORKFLOW_TEMPLATES = {
  scan: [
    '{agent} initiated portfolio scan across {count} projects...',
    '{agent} analyzing {metric} trends for {project}...',
    '{agent} reviewing {count} open items in backlog...',
    '{agent} checking threshold compliance for {project}...',
    '{agent} processing latest sprint data from {project}...',
  ],
  detection: [
    '{agent} detected {metric} anomaly in {project}',
    '{agent} flagged potential {issue} in {project}',
    '{agent} identified {count} items requiring attention',
    '{agent} found variance in {metric} for {project}',
  ],
  request: [
    '{agent} requesting approval from {target} for {action}',
    '{agent} sent escalation to {target}: {issue}',
    '{agent} awaiting response from {target} on {action}',
    '{agent} submitted {action} request to {target}',
  ],
  waiting: [
    '{agent} waiting for {target} to complete {action}...',
    '{agent} pending approval from {target}',
    '{agent} holding for dependency resolution from {target}',
    '{agent} queued behind {target} review cycle',
  ],
  received: [
    '{agent} received confirmation from {target}',
    '{agent} got approval from {target} for {action}',
    '{agent} acknowledged response from {target}',
    '{agent} processed input from {target}',
  ],
  approved: [
    '{agent} approved {action} for {project}',
    '{agent} authorized {action} - proceeding to execution',
    '{agent} cleared {action} request from {source}',
    '{agent} signed off on {action}',
  ],
  alert: [
    'Alert sent to {target}: {issue}',
    '{agent} notified {target} of {issue}',
    'Cross-team alert: {agent} → {target} regarding {issue}',
    '{agent} triggered {target} notification for {project}',
  ],
  action: [
    '{agent} executing {action} for {project}',
    '{agent} initiated automated {action}',
    '{agent} applied {action} to {project}',
    '{agent} completed {action} autonomously',
  ],
  // Positive communications and celebrations
  celebration: [
    '{agent} sent milestone celebration to team: {project} on track!',
    '{agent} recognized team achievement in {project}',
    '{agent} shared success story from {project} with stakeholders',
    '{agent} announced early delivery forecast for {project}',
  ],
  communication: [
    '{agent} scheduled alignment meeting with {target}',
    '{agent} prepared executive summary for {project}',
    '{agent} shared best practices with {target}',
    '{agent} coordinated retrospective for {project}',
    '{agent} distributed weekly progress report',
  ],
  optimization: [
    '{agent} optimized resource allocation for {project}',
    '{agent} automated {count} routine tasks',
    '{agent} streamlined workflow between teams',
    '{agent} improved {metric} by consolidating processes',
  ],
};

const METRICS = ['Combined Ratio', 'Solvency Ratio', 'loss ratio', 'claims frequency', 'reserve adequacy', 'digital adoption', 'premium growth', 'risk exposure', 'compliance score', 'retention rate'];
const ISSUES = ['loss ratio drift', 'reserve shortfall', 'regulatory compliance gap', 'contract renewal delay', 'capital buffer erosion', 'processing backlog', 'remediation delay', 'risk model recalibration needed'];
const ACTIONS = ['reserve strengthening', 'contract placement', 'regulatory filing preparation', 'capital optimization', 'claims triage acceleration', 'underwriting guideline update', 'capital recalculation', 'premium adequacy review', 'exposure rebalancing'];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateMessage(template: string): { message: string; primaryAgent: typeof AGENTS[0]; secondaryAgent?: typeof AGENTS[0] } {
  const primaryAgent = pickRandom(AGENTS);
  let secondaryAgent: typeof AGENTS[0] | undefined;
  
  if (template.includes('{target}') || template.includes('{source}')) {
    secondaryAgent = pickRandom(AGENTS.filter(a => a.id !== primaryAgent.id));
  }

  let message = template
    .replace('{agent}', primaryAgent.name)
    .replace('{target}', secondaryAgent?.name || 'System')
    .replace('{source}', secondaryAgent?.name || 'System')
    .replace('{project}', pickRandom(getProjectNamesSync()))
    .replace('{metric}', pickRandom(METRICS))
    .replace('{issue}', pickRandom(ISSUES))
    .replace('{action}', pickRandom(ACTIONS))
    .replace('{count}', String(Math.floor(Math.random() * 20) + 3));

  return { message, primaryAgent, secondaryAgent };
}

function generateWorkflowActivity(): InsertAgentActivityLog {
  const workflowTypes = Object.keys(WORKFLOW_TEMPLATES) as (keyof typeof WORKFLOW_TEMPLATES)[];
  const workflowType = pickRandom(workflowTypes);
  const templates = WORKFLOW_TEMPLATES[workflowType];
  const template = pickRandom(templates);
  
  const { message, primaryAgent, secondaryAgent } = generateMessage(template);
  
  let eventType: 'detection' | 'autonomous_action' | 'agent_to_agent' | 'approval_executed';
  
  if (workflowType === 'scan' || workflowType === 'detection') {
    eventType = 'detection';
  } else if (workflowType === 'request' || workflowType === 'waiting' || workflowType === 'received' || workflowType === 'alert') {
    eventType = 'agent_to_agent';
  } else if (workflowType === 'approved') {
    eventType = 'approval_executed';
  } else {
    eventType = 'autonomous_action';
  }

  return {
    eventType,
    primaryAgentId: primaryAgent.id,
    primaryAgentName: primaryAgent.name,
    secondaryAgentId: secondaryAgent?.id,
    secondaryAgentName: secondaryAgent?.name,
    summary: message,
  };
}

const INTERVENTION_TYPES: string[] = ['budget', 'timeline', 'resource', 'quality', 'dependency'];
const SELF_APPROVED_ACTIONS = [
  { action: 'Recalibrated Combined Ratio forecast model', impact: 'Improved forecast accuracy by 0.3pp — projecting within target range' },
  { action: 'Automated regulatory reporting data extraction', impact: 'Reduced reporting preparation time from 5 days to 8 hours' },
  { action: 'Rebalanced claims handler capacity across divisions', impact: 'Reduced average claims settlement time by 1.2 days' },
  { action: 'Updated solvency capital requirement parameters', impact: 'Optimized capital buffer calculation — significant capital efficiency gain identified' },
  { action: 'Triggered automated contract renewal reminder', impact: 'Ensured timely placement of program renewal 90 days ahead' },
  { action: 'Sent Combined Ratio improvement milestone to Steering Committee', impact: 'Combined Ratio reached target — ahead of quarterly goal' },
  { action: 'Generated quarterly supervisory report draft', impact: 'Pre-populated 85% of regulatory submission fields from automated data feeds' },
  { action: 'Coordinated cross-division loss ratio review', impact: 'Identified reserve strengthening need in bodily injury claims segment' },
  { action: 'Validated IFRS 17 CSM amortization calculations', impact: 'Confirmed CSM release aligned with services rendered pattern' },
  { action: 'Automated ICT incident classification', impact: 'Reduced incident triage time by 65% across group entities' },
  { action: 'Initiated proactive reserve adequacy review', impact: 'Reserves adequate at 95th percentile confidence level' },
  { action: 'Pre-emptively escalated partner integration timeline risk', impact: 'Product onboarding accelerated by 3 weeks' },
  { action: 'Updated ESG/climate disclosure data', impact: 'ESG reporting aligned with current regulatory requirements ahead of deadline' },
  { action: 'Shared risk model recalibration results', impact: 'Updated risk factors following latest event data integration' },
  { action: 'Notified leadership of digital adoption milestone', impact: 'Digital channel adoption rate trending above target trajectory' },
];

const PENDING_ALERTS = [
  { title: 'Combined Ratio Drift', description: 'Combined Ratio trending above target. Pricing adequacy review recommended.', severity: 'high', type: 'budget' },
  { title: 'Regulatory Filing Deadline', description: 'Quarterly supervisory filing due in 3 weeks. Data validation 72% complete.', severity: 'critical', type: 'timeline' },
  { title: 'Claims Reserve Adequacy Warning', description: 'Bodily injury reserves trending below 90th percentile confidence. Actuarial review triggered.', severity: 'high', type: 'quality' },
  { title: 'Capital Buffer Erosion', description: 'Solvency ratio declining. Capital recalculation in progress.', severity: 'high', type: 'budget' },
  { title: 'Contract Renewal Risk', description: 'Program renewal approaching deadline. Market conditions hardening — early placement recommended.', severity: 'medium', type: 'risk' },
  { title: 'Compliance Gap Detected', description: 'Third-party risk assessment 62% complete. Deadline at risk without acceleration.', severity: 'critical', type: 'quality' },
  { title: 'Risk Exposure Concentration', description: 'Geographic exposure exceeding aggregate limit. Rebalancing needed.', severity: 'high', type: 'risk' },
  { title: 'OKR Quarterly Target Drift', description: 'Key Results showing variance from target trajectory. Corrective action recommended.', severity: 'medium', type: 'quality' },
];

const DASHBOARD_METRICS = {
  vro: [
    { metricKey: 'dash-strategic-roi', label: 'Strategic ROI', value: '66', unit: '%', target: '85', source: 'VRO Analytics', category: 'dashboard-vro', sortOrder: 10, minVal: 55, maxVal: 88, bias: 0.6 },
    { metricKey: 'dash-delivery-predictability', label: 'Delivery Predictability', value: '79', unit: '%', target: '90', source: 'VRO Analytics', category: 'dashboard-vro', sortOrder: 11, minVal: 65, maxVal: 95, bias: 0.65 },
    { metricKey: 'dash-okr-achievement', label: 'OKR Achievement', value: '70', unit: '%', target: '80', source: 'VRO Analytics', category: 'dashboard-vro', sortOrder: 12, minVal: 55, maxVal: 85, bias: 0.6 },
    { metricKey: 'dash-delivery-success', label: 'Delivery Success Rate', value: '48', unit: '%', target: '85', source: 'VRO Analytics', category: 'dashboard-vro', sortOrder: 13, minVal: 35, maxVal: 70, bias: 0.55 },
    { metricKey: 'dash-portfolio-velocity', label: 'Portfolio Velocity', value: '49', unit: 'pts', target: '55', source: 'VRO Analytics', category: 'dashboard-vro', sortOrder: 14, minVal: 38, maxVal: 60, bias: 0.6 },
  ],
  pmo: [
    { metricKey: 'dash-cycle-time', label: 'Cycle Time', value: '19', unit: 'days', target: '10', source: 'PMO Flow Metrics', category: 'dashboard-pmo', sortOrder: 20, minVal: 10, maxVal: 30, bias: 0.4 },
    { metricKey: 'dash-flow-efficiency', label: 'Flow Efficiency', value: '69', unit: '%', target: '50', source: 'Lean/Agile Metrics', category: 'dashboard-pmo', sortOrder: 21, minVal: 45, maxVal: 85, bias: 0.6 },
    { metricKey: 'dash-throughput', label: 'Throughput', value: '11', unit: 'items/week', target: '25', source: 'Sprint Analytics', category: 'dashboard-pmo', sortOrder: 22, minVal: 6, maxVal: 20, bias: 0.6 },
    { metricKey: 'dash-wip-items', label: 'WIP Items', value: '9', unit: '/12', target: '8', source: 'Kanban Board', category: 'dashboard-pmo', sortOrder: 23, minVal: 5, maxVal: 14, bias: 0.4 },
  ]
};

async function seedDashboardMetrics(): Promise<void> {
  const cfgId = await getActiveConfigId();
  const allMetrics = [...DASHBOARD_METRICS.vro, ...DASHBOARD_METRICS.pmo];
  for (const m of allMetrics) {
    // metric_key is globally unique in the persisted table; including configId
    // here misses a row owned by another tenant and makes the insert fail.
    const existing = await db.select().from(vroMetrics).where(eq(vroMetrics.metricKey, m.metricKey)).limit(1);
    if (existing.length === 0) {
      await db.insert(vroMetrics).values({
        metricKey: m.metricKey,
        label: m.label,
        value: m.value,
        unit: m.unit,
        color: m.target,
        source: `Modeled simulation: ${m.source}`,
        configId: cfgId,
        category: m.category,
        sortOrder: m.sortOrder,
        isActive: true,
      }).onConflictDoNothing();
    }
  }
}

let metricsUpdateCounter = 0;

async function updateDashboardMetrics(): Promise<void> {
  metricsUpdateCounter++;
  if (metricsUpdateCounter % 3 !== 0) return;

  const allDefs = [...DASHBOARD_METRICS.vro, ...DASHBOARD_METRICS.pmo];
  const cfgId = await getActiveConfigId();
  const dbMetrics = await db.select().from(vroMetrics)
    .where(and(eq(vroMetrics.configId, cfgId), eq(vroMetrics.isActive, true)));

  const dashMetrics = dbMetrics.filter(m => isModeledSimulationSource(m.source) &&
    (m.category === 'dashboard-vro' || m.category === 'dashboard-pmo'));

  for (const metric of dashMetrics) {
    const def = allDefs.find(d => d.metricKey === metric.metricKey);
    if (!def) continue;

    if (Math.random() > 0.4) {
      const currentVal = parseFloat(metric.value) || 0;
      const direction = Math.random() < def.bias ? 1 : -1;
      const delta = (Math.random() * 2 + 0.5) * direction;
      let newVal = Math.round(currentVal + delta);
      newVal = Math.max(def.minVal, Math.min(def.maxVal, newVal));

      if (newVal !== currentVal) {
        await db.update(vroMetrics)
          .set({ value: String(newVal), updatedAt: new Date() })
          .where(and(eq(vroMetrics.id, metric.id), eq(vroMetrics.configId, cfgId)));
      }
    }
  }
}

let simulationInterval: NodeJS.Timeout | null = null;
let isRunning = false;
let selfApprovedCounter = 0;
let pendingAlertCounter = 0;
let riskRotationCounter = 0;

async function rotateEnterpriseRisks(): Promise<void> {
  riskRotationCounter++;
  if (riskRotationCounter % 8 !== 0) return;

  try {
    const cfgId = await getActiveConfigId();
    const allRisks = await db.select().from(enterpriseRisks).where(eq(enterpriseRisks.configId, cfgId));
    if (allRisks.length === 0) return;

    const allHighRisks = allRisks.filter(r => r.severity === 'high');
    const highRisks = allHighRisks.filter(r => r.trend === 'worsening' || r.trend === 'volatile');
    const mediumRisks = allRisks.filter(r => r.severity === 'medium');
    const stableHighRisks = allHighRisks.filter(r => r.trend !== 'worsening' && r.trend !== 'volatile');

    const MAX_HIGH = Math.ceil(allRisks.length * 0.6);
    const MIN_MEDIUM = Math.floor(allRisks.length * 0.25);

    if (Math.random() < 0.5 && mediumRisks.length > MIN_MEDIUM && allHighRisks.length < MAX_HIGH) {
      const escalate = pickRandom(mediumRisks);
      const newTrend = pickRandom(['worsening', 'volatile']);
      await db.update(enterpriseRisks)
        .set({ severity: 'high', trend: newTrend })
        .where(eq(enterpriseRisks.id, escalate.id));

      const activity: InsertAgentActivityLog = {
        eventType: 'detection',
        primaryAgentId: 'risk',
        primaryAgentName: 'Risk Agent',
        summary: `Risk Agent detected escalating threat: ${escalate.name} — severity raised to HIGH, trend ${newTrend}`,
      };
      await storage.createAgentActivityLog(activity);
    }

    if (Math.random() < 0.4 && highRisks.length > 3) {
      const deescalate = pickRandom(highRisks);
      const newTrend = pickRandom(['improving', 'stable']);
      await db.update(enterpriseRisks)
        .set({ trend: newTrend })
        .where(eq(enterpriseRisks.id, deescalate.id));

      const activity: InsertAgentActivityLog = {
        eventType: 'observation',
        primaryAgentId: 'risk',
        primaryAgentName: 'Risk Agent',
        summary: `Risk Agent de-escalated "${deescalate.name}" — trend improved to ${newTrend}`,
      };
      await storage.createAgentActivityLog(activity);
    }

    if (Math.random() < 0.3 && stableHighRisks.length > 2) {
      const shift = pickRandom(stableHighRisks);
      await db.update(enterpriseRisks)
        .set({ severity: 'medium', trend: 'improving' })
        .where(eq(enterpriseRisks.id, shift.id));

      const activity: InsertAgentActivityLog = {
        eventType: 'autonomous_action',
        primaryAgentId: 'risk',
        primaryAgentName: 'Risk Agent',
        summary: `Risk Agent downgraded "${shift.name}" to MEDIUM — mitigation measures showing results`,
      };
      await storage.createAgentActivityLog(activity);
    }

  } catch (error) {
    console.error('[AgentSimulation] Error rotating enterprise risks:', error);
  }
}

async function maybeCreatePendingAlert(): Promise<void> {
  pendingAlertCounter++;
  if (pendingAlertCounter % 8 !== 0) return; // Create pending alert every ~96 seconds
  
  const agent = pickRandom(AGENTS);
  const cfgId = await getActiveConfigId();
  const ownedProjects = await storage.getProjects(cfgId);
  if (!ownedProjects.length) return;
  const projectRow = pickRandom(ownedProjects);
  const project = projectRow.name;
  const alertTemplate = pickRandom(PENDING_ALERTS);
  
  const intervention: InsertIntervention = {
    type: alertTemplate.type,
    severity: alertTemplate.severity as 'critical' | 'high' | 'medium' | 'low',
    title: `[Simulation] ${alertTemplate.title} — ${project}`,
    description: `Modeled planning scenario, not a reported incident: ${alertTemplate.description} Project: ${project}.`,
    ...simulationProjectReference(projectRow),
    confidence: String((0.75 + Math.random() * 0.2).toFixed(2)),
    suggestedAction: `Review "${alertTemplate.title}" on ${project} and assign an owner to resolve the ${alertTemplate.type} signal`,
    impact: `Potential impact to ${project} delivery`,
    status: 'pending',
    agentSource: agent.name,
    isAutonomous: 'true',
    selfApproved: 'false',
    triggerSource: 'metric_breach',
    configId: cfgId,
  };
  
  try {
    await storage.scoped(cfgId).createIntervention(intervention);
  } catch (error) {
    console.error('[AgentSimulation] Error creating pending alert:', error);
  }
}

async function maybeCreateSelfApprovedIntervention(): Promise<void> {
  selfApprovedCounter++;
  if (selfApprovedCounter % 5 !== 0) return; // Create one every 5 cycles (every minute)
  
  const fullAutonomyAgents = AGENTS.filter(a => a.autonomy === 'full');
  const agent = pickRandom(fullAutonomyAgents);
  const cfgId2 = await getActiveConfigId();
  const ownedProjects = await storage.getProjects(cfgId2);
  if (!ownedProjects.length) return;
  const projectRow = pickRandom(ownedProjects);
  const project = projectRow.name;
  const actionTemplate = pickRandom(SELF_APPROVED_ACTIONS);
  const interventionType = pickRandom(INTERVENTION_TYPES);
  
  const intervention: InsertIntervention = {
    type: interventionType,
    severity: 'low',
    title: `[Simulation — Agent Self Approved] ${actionTemplate.action} — ${project}`,
    description: `Modeled planning scenario, not an action performed at the company: ${agent.name} simulated this action on ${project}.`,
    ...simulationProjectReference(projectRow),
    confidence: String((0.88 + Math.random() * 0.1).toFixed(2)),
    suggestedAction: `${actionTemplate.action} on ${project}`,
    impact: `${actionTemplate.impact} — ${project}`,
    status: 'approved',
    agentSource: agent.name,
    isAutonomous: 'true',
    selfApproved: 'true',
    triggerSource: 'agent_detection',
    approvedBy: `${agent.name} (Autonomous)`,
    configId: cfgId2,
  };
  
  try {
    await storage.scoped(cfgId2).createIntervention(intervention);
  } catch (error) {
    console.error('[AgentSimulation] Error creating self-approved intervention:', error);
  }
}

// Real DB-mutating climate drift: every tick, picks 1-2 climate_metrics rows for
// the active config and applies a small, bounded random walk to value/progress.
// This makes the Sustainability page widgets reflect live DB reality instead of
// static disclosure snapshots, while keeping values inside ±0.5 of a sensible
// band (we never exceed targetValue or drop below 0).
// Domain guards: only drift rows whose unit is a percentage, € amount, or temperature.
// Excludes year-like, ordinal/scale, ratings, and absolute emissions (which would be noise).
const DRIFTABLE_UNITS = /^(%|°C|€bn|€m|€M|MWh|GWh)$/i;
const NON_DRIFTABLE_NAME = /(year|rating|score|count|index|level|stage|tier)/i;

async function driftClimateMetrics(): Promise<void> {
  try {
    const cfgId = await getActiveConfigId();
    const rows = await db.select().from(climateMetrics).where(eq(climateMetrics.configId, cfgId));

    const candidates = rows.filter(r =>
      isModeledSimulationSource(r.source) &&
      r.value != null &&
      ['headline', 'targets', 'operational'].includes(r.category) &&
      DRIFTABLE_UNITS.test(r.unit || '') &&
      !NON_DRIFTABLE_NAME.test(r.metricName || '')
    );
    if (candidates.length === 0) return;

    // Sample WITHOUT replacement: at most min(2, candidates) distinct rows per tick
    const shuffled = [...candidates].sort(() => Math.random() - 0.5);
    const driftCount = Math.min(shuffled.length, 1 + Math.floor(Math.random() * 2));

    for (let i = 0; i < driftCount; i++) {
      const row = shuffled[i];
      const current = Number(row.value);
      const unit = (row.unit || '').toLowerCase();

      // Per-unit magnitude — keep deltas semantically reasonable
      let magnitude = 0.3;
      if (unit === '%') magnitude = 0.4;
      else if (unit === '°c') magnitude = 0.02;
      else if (unit.startsWith('€')) magnitude = Math.max(0.1, Math.abs(current) * 0.005);

      const delta = (Math.random() - 0.45) * magnitude * 2; // slight upward bias
      let next = +(current + delta).toFixed(2);

      // Domain caps
      if (row.targetValue != null) next = Math.min(next, Number(row.targetValue));
      if (next < 0) next = 0;
      if (unit === '%') next = Math.min(next, 100);
      if (unit === '°c') next = Math.min(Math.max(next, 0.5), 5); // physical-plausibility band
      if (next === current) continue;

      await db.update(climateMetrics)
        .set({ value: next })
        .where(eq(climateMetrics.id, row.id));
    }
  } catch (error) {
    console.error('[AgentSimulation] Error drifting climate metrics:', error);
  }
}

export async function startAgentSimulation(intervalMs: number = 12000): Promise<void> {
  if (isRunning) {
    console.log('[AgentSimulation] Already running');
    return;
  }

  isRunning = true;
  console.log(`[AgentSimulation] Starting continuous simulation (interval: ${intervalMs}ms)`);

  try {
    await getProjectNames();
    console.log(`[AgentSimulation] Loaded ${cachedProjectNames.length} project names from active config`);
    await seedDashboardMetrics();
    console.log('[AgentSimulation] Dashboard metrics seeded/verified in DB');
  } catch (error) {
    console.error('[AgentSimulation] Error seeding dashboard metrics:', error);
  }

  const generateActivity = async () => {
    try {
      const activity = generateWorkflowActivity();
      await storage.createAgentActivityLog(activity);
      
      await maybeCreateSelfApprovedIntervention();
      await maybeCreatePendingAlert();
      await updateDashboardMetrics();
      await rotateEnterpriseRisks();
      await driftClimateMetrics();
    } catch (error) {
      console.error('[AgentSimulation] Error generating activity:', error);
    }
  };

  await generateActivity();
  
  simulationInterval = setInterval(generateActivity, intervalMs);
}

export function stopAgentSimulation(): void {
  if (simulationInterval) {
    clearInterval(simulationInterval);
    simulationInterval = null;
    isRunning = false;
    console.log('[AgentSimulation] Stopped');
  }
}

export function isSimulationRunning(): boolean {
  return isRunning;
}
