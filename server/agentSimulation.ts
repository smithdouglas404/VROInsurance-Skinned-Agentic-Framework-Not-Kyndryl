import { storage, getActiveConfigId } from "./storage";
import type { InsertAgentActivityLog, InsertIntervention } from "@shared/schema";
import { db } from "./db";
import { vroMetrics, enterpriseRisks } from "@shared/schema";
import { eq, sql } from "drizzle-orm";

const AGENTS = [
  { id: 'finops', name: 'FinOps Agent', focus: 'budget, cost, CPI, spending, financial', autonomy: 'full' },
  { id: 'tmo', name: 'TMO Agent', focus: 'schedule, timeline, SPI, velocity, sprints', autonomy: 'full' },
  { id: 'governance', name: 'Governance Agent', focus: 'compliance, approvals, escalations, policies', autonomy: 'supervised' },
  { id: 'planning', name: 'Planning Agent', focus: 'dependencies, roadmap, capacity, resources', autonomy: 'supervised' },
  { id: 'ocm', name: 'OCM Agent', focus: 'change management, adoption, training, communication', autonomy: 'full' },
  { id: 'integrated', name: 'Integrated Management Agent', focus: 'quality, testing, defects, coverage', autonomy: 'full' },
  { id: 'risk', name: 'Risk Agent', focus: 'risks, mitigation, contingency, threats', autonomy: 'supervised' },
];

const PROJECTS = [
  'Motor Insurance Claims Platform Modernization',
  'Non-Motor Insurance Digital Underwriting',
  'Health Insurance Portal Transformation',
  'Agency Network Management System',
  'Bancassurance Integration Platform',
  'UnipolSai Telematics & IoT Platform',
  'Unipol Cybersecurity Enhancement',
  'Customer 360 Data Platform',
];

const WORKFLOW_TEMPLATES = {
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

const METRICS = ['Combined Ratio', 'Solvency II ratio', 'loss ratio', 'claims frequency', 'reserve adequacy', 'telematics penetration', 'GWP growth', 'Nat Cat exposure', 'DORA compliance score', 'premium retention rate'];
const ISSUES = ['loss ratio drift', 'reserve shortfall', 'IVASS compliance gap', 'reinsurance treaty renewal delay', 'Solvency II capital buffer erosion', 'claims processing backlog', 'DORA remediation delay', 'Nat Cat model recalibration needed'];
const ACTIONS = ['reserve strengthening', 'reinsurance placement', 'IVASS filing preparation', 'capital optimization', 'claims triage acceleration', 'underwriting guideline update', 'Solvency II SCR recalculation', 'premium adequacy review', 'Nat Cat exposure rebalancing'];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateMessage(template: string): { message: string; primaryAgent: typeof AGENTS[0]; secondaryAgent?: typeof AGENTS[0] } {
  const primaryAgent = pickRandom(AGENTS);
  let secondaryAgent: typeof AGENTS[0] | undefined;
  
  if (template.includes('{target}') || template.includes('{source}')) {
    secondaryAgent = pickRandom(AGENTS.filter(a => a.id !== primaryAgent.id));
  }

  let message = template
    .replace('{agent}', primaryAgent.name)
    .replace('{target}', secondaryAgent?.name || 'System')
    .replace('{source}', secondaryAgent?.name || 'System')
    .replace('{project}', pickRandom(PROJECTS))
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
  { action: 'Recalibrated Motor CoR forecast model', impact: 'Improved forecast accuracy by 0.3pp — now projecting 93.8% vs 94.2% actual' },
  { action: 'Automated IVASS Reg. 40 reporting data extraction', impact: 'Reduced reporting preparation time from 5 days to 8 hours' },
  { action: 'Rebalanced claims handler capacity across Motor and Non-Motor', impact: 'Reduced average claims settlement time by 1.2 days' },
  { action: 'Updated Solvency II SCR internal model parameters', impact: 'Optimized capital buffer calculation — €45m capital efficiency gain identified' },
  { action: 'Triggered automated reinsurance treaty renewal reminder', impact: 'Ensured timely placement of XoL program renewal 90 days ahead' },
  { action: 'Sent Combined Ratio improvement milestone to Steering Committee', impact: 'Non-Motor CoR reached 92.9% — 0.1pp ahead of 93% target' },
  { action: 'Notified CUO of telematics penetration milestone', impact: 'Unibox adoption reached 40% of Motor portfolio — on trajectory to 45% by Q4' },
  { action: 'Generated IVASS quarterly supervisory report draft', impact: 'Pre-populated 85% of IVASS submission fields from automated data feeds' },
  { action: 'Coordinated cross-BU loss ratio review', impact: 'Identified €12m reserve strengthening need in Health bodily injury claims' },
  { action: 'Shared Nat Cat model recalibration results', impact: 'Updated Po Valley flood risk factors following 2024 event data integration' },
  { action: 'Validated IFRS 17 CSM amortization calculations', impact: 'Confirmed Life segment CSM release aligned with services rendered pattern' },
  { action: 'Automated DORA ICT incident classification', impact: 'Reduced incident triage time by 65% across Group entities' },
  { action: 'Initiated proactive reserve adequacy review', impact: 'Motor bodily injury reserves adequate at 95th percentile confidence' },
  { action: 'Pre-emptively escalated BPER integration timeline risk', impact: 'Bancassurance product onboarding accelerated by 3 weeks' },
  { action: 'Updated TCFD/SFDR climate disclosure data', impact: 'ESG reporting aligned with 2025 CSRD requirements ahead of deadline' },
];

const PENDING_ALERTS = [
  { title: 'Motor Combined Ratio Drift', description: 'Motor CoR trending to 94.5% — 2.5pp above 92% target. Pricing adequacy review recommended.', severity: 'high', type: 'budget' },
  { title: 'IVASS Reg. 40 Filing Deadline', description: 'IVASS quarterly supervisory filing due in 3 weeks. Data validation 72% complete.', severity: 'critical', type: 'timeline' },
  { title: 'Claims Reserve Adequacy Warning', description: 'Health bodily injury reserves trending below 90th percentile confidence. Actuarial review triggered.', severity: 'high', type: 'quality' },
  { title: 'Solvency II Capital Buffer Erosion', description: 'Solvency II ratio declined 5pp to 215%. SCR recalculation in progress.', severity: 'high', type: 'budget' },
  { title: 'Reinsurance Treaty Renewal Risk', description: 'XoL program renewal 60 days out. Market conditions hardening — early placement recommended.', severity: 'medium', type: 'risk' },
  { title: 'DORA Compliance Gap', description: 'ICT third-party risk assessment 62% complete. January deadline at risk without acceleration.', severity: 'critical', type: 'quality' },
  { title: 'Nat Cat Exposure Concentration', description: 'Po Valley flood exposure exceeding aggregate limit by 8%. Geographic rebalancing needed.', severity: 'high', type: 'risk' },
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
  const allMetrics = [...DASHBOARD_METRICS.vro, ...DASHBOARD_METRICS.pmo];
  for (const m of allMetrics) {
    const existing = await db.select().from(vroMetrics).where(eq(vroMetrics.metricKey, m.metricKey)).limit(1);
    if (existing.length === 0) {
      await db.insert(vroMetrics).values({
        metricKey: m.metricKey,
        label: m.label,
        value: m.value,
        unit: m.unit,
        color: m.target,
        source: m.source,
        category: m.category,
        sortOrder: m.sortOrder,
        isActive: true,
      });
    }
  }
}

let metricsUpdateCounter = 0;

async function updateDashboardMetrics(): Promise<void> {
  metricsUpdateCounter++;
  if (metricsUpdateCounter % 3 !== 0) return;

  const allDefs = [...DASHBOARD_METRICS.vro, ...DASHBOARD_METRICS.pmo];
  const dbMetrics = await db.select().from(vroMetrics)
    .where(eq(vroMetrics.isActive, true));

  const dashMetrics = dbMetrics.filter(m => m.category === 'dashboard-vro' || m.category === 'dashboard-pmo');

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
          .where(eq(vroMetrics.id, metric.id));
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
      console.log(`[AgentSimulation] Risk ESCALATED: "${escalate.name}" → high/${newTrend}`);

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
      console.log(`[AgentSimulation] Risk DE-ESCALATED: "${deescalate.name}" → trend now ${newTrend}`);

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
      console.log(`[AgentSimulation] Risk DOWNGRADED: "${shift.name}" → medium/improving`);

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
  const project = pickRandom(PROJECTS);
  const alertTemplate = pickRandom(PENDING_ALERTS);
  const cfgId = await getActiveConfigId();
  
  const intervention: InsertIntervention = {
    type: alertTemplate.type,
    severity: alertTemplate.severity as 'critical' | 'high' | 'medium' | 'low',
    title: alertTemplate.title,
    description: `${alertTemplate.description} Detected in ${project}.`,
    projectId: `proj-${project.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    projectName: project,
    confidence: String((0.75 + Math.random() * 0.2).toFixed(2)),
    suggestedAction: `Review and address ${alertTemplate.type} issue`,
    impact: `Potential impact to ${project} delivery`,
    status: 'pending',
    agentSource: agent.name,
    isAutonomous: 'true',
    selfApproved: 'false',
    triggerSource: 'metric_breach',
    configId: cfgId,
  };
  
  try {
    await storage.createIntervention(intervention);
    console.log(`[AgentSimulation] Created PENDING alert: ${agent.name} - ${alertTemplate.title}`);
  } catch (error) {
    console.error('[AgentSimulation] Error creating pending alert:', error);
  }
}

async function maybeCreateSelfApprovedIntervention(): Promise<void> {
  selfApprovedCounter++;
  if (selfApprovedCounter % 5 !== 0) return; // Create one every 5 cycles (every minute)
  
  const fullAutonomyAgents = AGENTS.filter(a => a.autonomy === 'full');
  const agent = pickRandom(fullAutonomyAgents);
  const project = pickRandom(PROJECTS);
  const actionTemplate = pickRandom(SELF_APPROVED_ACTIONS);
  const interventionType = pickRandom(INTERVENTION_TYPES);
  
  const cfgId2 = await getActiveConfigId();
  const intervention: InsertIntervention = {
    type: interventionType,
    severity: 'low',
    title: `[Agent Self Approved] ${actionTemplate.action}`,
    description: `${agent.name} autonomously executed this action based on continuous monitoring.`,
    projectId: `proj-${project.toLowerCase().replace(/\s+/g, '-')}`,
    projectName: project,
    confidence: String((0.88 + Math.random() * 0.1).toFixed(2)),
    suggestedAction: actionTemplate.action,
    impact: actionTemplate.impact,
    status: 'approved',
    agentSource: agent.name,
    isAutonomous: 'true',
    selfApproved: 'true',
    triggerSource: 'agent_detection',
    approvedBy: `${agent.name} (Autonomous)`,
    configId: cfgId2,
  };
  
  try {
    await storage.createIntervention(intervention);
    console.log(`[AgentSimulation] Created self-approved action: ${agent.name} - ${actionTemplate.action}`);
  } catch (error) {
    console.error('[AgentSimulation] Error creating self-approved intervention:', error);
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
    await seedDashboardMetrics();
    console.log('[AgentSimulation] Dashboard metrics seeded/verified in DB');
  } catch (error) {
    console.error('[AgentSimulation] Error seeding dashboard metrics:', error);
  }

  const generateActivity = async () => {
    try {
      const activity = generateWorkflowActivity();
      await storage.createAgentActivityLog(activity);
      console.log(`[AgentSimulation] Generated: ${activity.summary}`);
      
      await maybeCreateSelfApprovedIntervention();
      await maybeCreatePendingAlert();
      await updateDashboardMetrics();
      await rotateEnterpriseRisks();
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
