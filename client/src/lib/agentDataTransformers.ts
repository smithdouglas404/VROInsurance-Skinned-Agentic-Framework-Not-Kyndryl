import { getActiveCurrencySymbol } from './utils';
import { DataMode, SimulationMultipliers } from '../contexts/SimulationContext';
import { formatValueInMillions, formatValueWithUnit } from './formatters';
import { aggregateProjectBudgets, formatBudgetAggregate } from '@shared/projectBudget';
import type { PlanningScenario } from '@shared/planningAssumptions';

export function aggregateAgentBudgets(projects: AgentProject[]) {
  return aggregateProjectBudgets(projects.map(p => ({ id: p.id, budgetTotal: p.budget.total, budgetSpent: p.budget.spent, budgetUnit: p.budget.unit })));
}

function cs() { return getActiveCurrencySymbol(); }


export type { DataMode, SimulationMultipliers };

export interface AgentDashboardData {
  divisions: AgentDivision[];
  projects: AgentProject[];
  milestones: AgentMilestone[];
  risks: AgentRisk[];
  financials: AgentFinancial[];
  companyOverview: AgentCompanyOverview;
  projectMetrics: AgentProjectMetric[];
  okrs: AgentOkr[];
  // Per-tenant, deck-derived OCM engagement journey (e.g. GuideWell's QBR
  // slide-7 Clementine narrative). Null/absent for tenants without one.
  ocmJourney?: OcmJourney | null;
  planningScenario?: PlanningScenario;
}

export interface OcmJourney {
  title: string;
  vision: string;
  persona: { name: string; age: number; profile: string[] };
  stages: { step: number; name: string; detail: string }[];
  outcomes: string[];
  source: string;
}

export interface AgentDivision {
  id: string;
  name: string;
  level?: string;
  parentId?: string | null;
  profit2024: number | null;
  profitProvenance?: { status: "verified"; disclosure: string; source: string } | { status: "unverified"; disclosure: string };
  color: string;
  ceo: string;
  kpis: { id: string; name: string; value: string; unit: string; target: string; trend: string; category: string }[];
  okrs: { id: string; objective: string; keyResults: { id: string; result: string; progress: number; target: string; unit: string }[] }[];
  risks: { id: string; description: string; level: string; mitigation: string; category: string }[];
  projectCount: number;
}

export interface AgentProject {
  id: string;
  name: string;
  status: string;
  priority: string;
  description: string;
  division: string;
  budget: { spent: number | null; total: number | null; unit?: string | null };
  expectedROI: string;
  progress: number;
}

export interface AgentMilestone {
  id: string;
  name: string;
  projectId: string;
  status: string;
  targetDate: string;
  deliverables: string[];
}

export interface AgentRisk {
  id: string;
  name: string;
  projectId: string;
  severity: string;
  status: string;
  description: string;
  mitigation: string;
}

export interface AgentFinancial {
  projectId: string;
  totalBudget: number | null;
  spent: number | null;
  npv: number | null;
  irr: number | null;
  paybackMonths: number | null;
}

export interface AgentCompanyOverview {
  companyName: string;
  employees: number;
  ceo: string;
  cfo: string;
  cro: string;
  adjustedOperatingProfit: number;
  assetsUnderManagement: number;
}

export interface AgentProjectMetric {
  id: string;
  projectId: string;
  metricName: string;
  currentValue: number;
  targetValue: number;
  unit: string;
}

export interface AgentOkr {
  id: string;
  name: string;
  description: string;
  owner?: string;
  usesMeasuredResults?: boolean;
  fiscalYear?: string;
  keyResults: {
    id: string;
    name: string;
    currentValue: number | null;
    targetValue: number | null;
    unit: string;
    status: string;
    progress?: number;
    lastMeasuredDate?: string | null;
  }[];
}

const VRO_MULTIPLIERS: SimulationMultipliers = {
  forecastEfficiency: 0.96,
  savingsRate: 0.08,
  confidenceBoost: 35,
  completionBoost: 30,
  adoptionBoost: 25,
  readinessBoost: 20,
  progressBoost: 15
};

const PMO_MULTIPLIERS: SimulationMultipliers = {
  forecastEfficiency: 1.15,
  savingsRate: 0.02,
  confidenceBoost: 0,
  completionBoost: 0,
  adoptionBoost: 0,
  readinessBoost: 0,
  progressBoost: -15
};

export function getMultipliers(mode: DataMode): SimulationMultipliers {
  return mode === 'VRO' ? VRO_MULTIPLIERS : PMO_MULTIPLIERS;
}

export interface TransformedCostCategory {
  name: string;
  budget: number | null;
  spent: number | null;
  budgetSummary: ReturnType<typeof aggregateProjectBudgets>;
  forecast: number | null;
  variance: number | null;
  division: string;
  savings: number | null;
  aiInsight: string;
}

export function getCostCategoriesFromDivisions(mode: DataMode, data: AgentDashboardData): TransformedCostCategory[] {
  const mult = mode === 'VRO' ? VRO_MULTIPLIERS : PMO_MULTIPLIERS;

  return data.divisions.map((div, i) => {
    const divProjects = data.projects.filter(p => p.division === div.name);
    const budgetSummary = aggregateAgentBudgets(divProjects);
    const budget = budgetSummary.totalBudget;
    const spent = budgetSummary.totalSpent;
    const forecast = null;
    const variance = null;
    const savings = null;

    const kpiCount = div.kpis.length;
    const projectCount = divProjects.length;

    return {
      name: div.name,
      budget,
      spent,
      budgetSummary,
      forecast,
      variance,
      division: div.ceo,
      savings,
      aiInsight: `${projectCount} projects. Budget: ${formatBudgetAggregate(budgetSummary)}. Forecast and savings figures are synthetic planning scenarios; approved actuals remain separate.`
    };
  });
}

export interface TransformedSavingsOpportunity {
  area: string;
  potential: number;
  confidence: number;
  status: 'validated' | 'in-progress' | 'pending';
  aiInsight: string;
  division: string;
  roi: number;
  paybackMonths: number;
}

export function getSavingsOpportunitiesFromProjects(mode: DataMode, data: AgentDashboardData): TransformedSavingsOpportunity[] {
  // Expected ROI percentages and IRR are not validated monetary savings.
  return [];
}

export interface TransformedGovernanceItem {
  title: string;
  type: 'decision' | 'approval' | 'review' | 'compliance';
  status: 'complete' | 'in-review' | 'pending';
  priority: 'high' | 'medium' | 'low';
  dueDate: string;
  owner: string;
  aiStatus: string;
  completionTime: string;
  relatedRisks: number;
}

export function getGovernanceItemsFromRiskData(mode: DataMode, data: AgentDashboardData): TransformedGovernanceItem[] {
  const today = new Date();
  const co = data.companyOverview;

  const highRiskCount = data.risks.filter(r => r.severity === 'high' || r.severity === 'critical').length;
  const totalRisks = data.risks.length;

  const companyName = co.companyName || 'the company';
  const isBurns = (companyName || '').toLowerCase().includes('burns');

  const insuranceItems = [
    {
      title: 'Regulatory Solvency Attestation',
      type: 'compliance' as const,
      owner: co.cro || 'CRO',
      priority: 'high' as const,
      daysOffset: mode === 'VRO' ? -5 : 10,
      aiStatusVRO: `AI validated solvency ratio against regulatory threshold. ${totalRisks} risks monitored across ${companyName} portfolio.`,
      aiStatusPMO: `Manual compilation of regulatory returns from ${data.divisions.length} entities. Solvency ratio calculation pending actuarial sign-off.`,
      completionVRO: '2 days ahead of schedule',
      completionPMO: 'On schedule',
      statusVRO: 'complete' as const,
      statusPMO: 'in-review' as const,
      relatedRisks: Math.min(highRiskCount, 6)
    },
    {
      title: 'Regulatory Product Filing',
      type: 'approval' as const,
      owner: co.ceo || 'CEO',
      priority: 'high' as const,
      daysOffset: mode === 'VRO' ? -2 : 15,
      aiStatusVRO: `Product filing prepared with AI-driven risk assessment. Pricing models validated. ${data.projects.length} projects tracked across ${companyName}.`,
      aiStatusPMO: 'Product design document pending legal review. Risk mapping being consolidated from reinsurance partners.',
      completionVRO: '1 day ahead of schedule',
      completionPMO: 'Delayed 6 days',
      statusVRO: 'complete' as const,
      statusPMO: 'pending' as const,
      relatedRisks: Math.min(highRiskCount + 1, 8)
    },
    {
      title: 'ICT Risk Framework Review',
      type: 'review' as const,
      owner: co.cfo || 'CFO',
      priority: 'medium' as const,
      daysOffset: mode === 'VRO' ? 1 : 20,
      aiStatusVRO: `Digital operational resilience compliance dashboard live. ICT risk training tracked across ${data.divisions.length} divisions. Third-party ICT provider registry 92% complete.`,
      aiStatusPMO: `ICT risk gap analysis report in progress. Incident register awaiting manual reconciliation across ${data.divisions.length} IT departments.`,
      completionVRO: 'On schedule',
      completionPMO: 'Delayed 9 days',
      statusVRO: 'complete' as const,
      statusPMO: 'pending' as const,
      relatedRisks: 3
    },
    {
      title: 'Distribution Compliance Audit',
      type: 'decision' as const,
      owner: 'Compliance',
      priority: 'medium' as const,
      daysOffset: mode === 'VRO' ? 4 : 25,
      aiStatusVRO: `Distribution compliance across agency and partner networks. Product suitability monitoring live for all channels. No conduct breaches detected.`,
      aiStatusPMO: 'Manual compliance reports being consolidated from distribution network partners. Regulatory filing data pending legal team review.',
      completionVRO: 'On schedule',
      completionPMO: 'Delayed 12 days',
      statusVRO: 'in-review' as const,
      statusPMO: 'pending' as const,
      relatedRisks: 2
    }
  ];

  // Burns & McDonnell — engineering / ESOP / federal-program governance items
  const burnsItems = [
    {
      title: 'Annual ESOP Trustee Valuation Cycle',
      type: 'compliance' as const,
      owner: co.cfo || 'CFO',
      priority: 'high' as const,
      daysOffset: mode === 'VRO' ? -7 : 14,
      aiStatusVRO: `AI-assisted ESOP fair-market valuation rollup complete. Backlog conversion, project gross margin and utilization assumptions validated against trailing 4 quarters across ${data.divisions.length} global practices. Independent trustee review on schedule.`,
      aiStatusPMO: `Manual roll-up of practice P&Ls underway. Backlog conversion assumptions awaiting reconciliation between commercial and project controls. Trustee model still pending finance sign-off.`,
      completionVRO: '3 days ahead of schedule',
      completionPMO: 'On schedule',
      statusVRO: 'complete' as const,
      statusPMO: 'in-review' as const,
      relatedRisks: Math.min(highRiskCount, 5)
    },
    {
      title: 'NERC CIP / TSA Cybersecurity Compliance Attestation',
      type: 'approval' as const,
      owner: co.cro || 'VP, Enterprise Risk & Compliance',
      priority: 'high' as const,
      daysOffset: mode === 'VRO' ? -3 : 12,
      aiStatusVRO: `Continuous control monitoring live across substation, transmission and pipeline programs. NERC CIP-013 supply-chain controls and TSA Pipeline Security Directives validated for all active client engagements.`,
      aiStatusPMO: `Compliance team consolidating control evidence from project teams. Several engagements still awaiting documentation refresh from prior delivery phase.`,
      completionVRO: '2 days ahead of schedule',
      completionPMO: 'Delayed 8 days',
      statusVRO: 'complete' as const,
      statusPMO: 'pending' as const,
      relatedRisks: Math.min(highRiskCount + 1, 7)
    },
    {
      title: 'Federal Program ATO & DPA Title III Sourcing Review',
      type: 'review' as const,
      owner: 'VP, Federal Programs',
      priority: 'high' as const,
      daysOffset: mode === 'VRO' ? 2 : 22,
      aiStatusVRO: `ATO posture monitored across active federal client programs. Defense Production Act Title III domestic-source verification automated for battery, transformer and switchgear long-leads. Cherry Point microgrid pursuit correctly flagged as gated until domestic cell capacity online.`,
      aiStatusPMO: `Authority-to-Operate evidence packages compiled manually for each federal program. Long-lead sourcing risks under review per project; no enterprise-level visibility yet.`,
      completionVRO: 'On schedule',
      completionPMO: 'Delayed 11 days',
      statusVRO: 'in-review' as const,
      statusPMO: 'pending' as const,
      relatedRisks: 4
    },
    {
      title: 'USACE Section 408 / NEPA Permitting Stage-Gate Review',
      type: 'decision' as const,
      owner: 'VP, Federal Permitting',
      priority: 'medium' as const,
      daysOffset: mode === 'VRO' ? 5 : 27,
      aiStatusVRO: `USACE Section 408 and NEPA stage-gate decisions for Houston Ship Channel Drainage and Mid-Atlantic HVDC pre-cleared by AI permit-precedent analysis. Critical-path interface with USACE districts active.`,
      aiStatusPMO: `Permitting status being collected manually from project leads. Houston Ship Channel and HVDC schedule risk not yet escalated through normal governance cadence.`,
      completionVRO: 'On schedule',
      completionPMO: 'Delayed 14 days',
      statusVRO: 'in-review' as const,
      statusPMO: 'pending' as const,
      relatedRisks: 3
    },
    {
      title: 'Enterprise Project Investment Committee — Quarterly Capital Allocation',
      type: 'approval' as const,
      owner: co.ceo || 'CEO',
      priority: 'high' as const,
      daysOffset: mode === 'VRO' ? -1 : 18,
      aiStatusVRO: `AI-prepared business case scorecards across 8 active investment cases. Two pursuits (Cherry Point Microgrid, Pipeline AI Predictive Maintenance) correctly recommended REJECT — combined $192M capital re-direction protects ESOP per-share value. ML talent re-deployment to Substation Digital Twin pre-staged.`,
      aiStatusPMO: `Business cases compiled in spreadsheets from individual practice owners. Capital allocation decisions still rely on qualitative narrative; no portfolio-level NPV/IRR roll-up yet.`,
      completionVRO: '1 day ahead of schedule',
      completionPMO: 'Delayed 5 days',
      statusVRO: 'complete' as const,
      statusPMO: 'in-review' as const,
      relatedRisks: 2
    },
    {
      title: 'Self-Perform Craft Safety & TRIR Quarterly Review',
      type: 'review' as const,
      owner: 'VP, Construction Services',
      priority: 'high' as const,
      daysOffset: mode === 'VRO' ? 3 : 24,
      aiStatusVRO: `TRIR trending at 0.62 vs 0.45 target across 8.4M annual self-perform craft hours. AI leading-indicator program (near-miss + behavior-based safety + heat-stress) actively reducing recordables on mega-project sites.`,
      aiStatusPMO: `TRIR rollup compiled from monthly site reports. Leading indicators not yet integrated into central safety dashboard; trend response is reactive.`,
      completionVRO: 'On schedule',
      completionPMO: 'Delayed 7 days',
      statusVRO: 'complete' as const,
      statusPMO: 'in-review' as const,
      relatedRisks: 5
    }
  ];

  const uniqueItemData = isBurns ? burnsItems : insuranceItems;

  return uniqueItemData.map((item) => {
    const dueDate = new Date(today);
    dueDate.setDate(dueDate.getDate() + item.daysOffset);

    return {
      title: item.title,
      type: item.type,
      status: mode === 'VRO' ? item.statusVRO : item.statusPMO,
      priority: item.priority,
      dueDate: dueDate.toLocaleDateString('en-GB', { month: 'short', day: 'numeric', year: 'numeric' }),
      owner: item.owner,
      aiStatus: mode === 'VRO' ? item.aiStatusVRO : item.aiStatusPMO,
      completionTime: mode === 'VRO' ? item.completionVRO : item.completionPMO,
      relatedRisks: item.relatedRisks
    };
  });
}

export function getRiskMetricsFromDivisions(mode: DataMode, data: AgentDashboardData) {
  const allDivRisks = data.divisions.flatMap(d => d.risks);
  const unassessedRisks = allDivRisks.filter(r => r.level.toLowerCase() === 'not-assessed');
  const assessedDivRisks = allDivRisks.filter(r => r.level.toLowerCase() !== 'not-assessed');
  const allProjectRisks = data.risks;
  const combinedCount = assessedDivRisks.length + allProjectRisks.length;
  const highRisks = assessedDivRisks.filter(r => r.level.toLowerCase() === 'high').length + allProjectRisks.filter(r => r.severity === 'high' || r.severity === 'critical').length;
  const mediumRisks = assessedDivRisks.filter(r => r.level.toLowerCase() === 'medium').length + allProjectRisks.filter(r => r.severity === 'medium').length;
  const lowRisks = combinedCount - highRisks - mediumRisks;

  const baseCompliance = 100 - (highRisks * 3 + mediumRisks * 1);

  return {
    total: combinedCount,
    unassessed: unassessedRisks.length,
    high: highRisks,
    medium: mediumRisks,
    low: lowRisks,
    complianceScore: mode === 'VRO' ? Math.min(100, baseCompliance + 10) : Math.max(50, baseCompliance - 10),
    trend: mode === 'VRO' ? 'improving' : 'stable'
  };
}

export interface TransformedReadinessMetric {
  category: string;
  score: number;
  target: number;
  description: string;
  aiInsight: string;
  trend: number;
}

export function getChangeReadinessFromDivisions(mode: DataMode, data: AgentDashboardData): TransformedReadinessMetric[] {
  const categories = ['Awareness', 'Desire', 'Knowledge', 'Ability', 'Reinforcement'];
  const descriptions = [
    'Understanding of change purpose',
    'Willingness to participate',
    'Training completion',
    'Skill proficiency',
    'Sustainment practices'
  ];
  const targets = [90, 80, 85, 75, 70];

  const vroScores = [82, 74, 68, 58, 52];
  const pmoScores = [65, 55, 48, 38, 32];

  const divCount = data.divisions.length;

  const isBurns = (data.companyOverview.companyName || '').toLowerCase().includes('burns');
  const unitLabel = isBurns ? 'global practices' : 'divisions';

  // Burns & McDonnell — ESOP-firm flavored ADKAR insights focused on AI Project Delivery Platform rollout
  const burnsInsightsVRO = [
    `Employee-owners across ${divCount} global practices understand why the AI Project Delivery Platform protects ESOP per-share value — town halls and trustee briefings landed`,
    `${divCount}-practice change-champion network actively pulling the AI Platform forward; resistance pockets concentrated in 2 senior craft cohorts`,
    `Targeted role-based training paths live for engineers, project managers and craft supervisors — adoption telemetry feeding back into curriculum`,
    `Productivity uplift measurable on instrumented design tasks (+12% vs baseline); deeper craft and federal-program adoption still maturing`,
    `Quarterly ESOP-value-driver review tying utilization, gross margin and platform usage into sustainment cadence`,
  ];
  const burnsInsightsPMO = [
    `Awareness uneven across ${divCount} practices — federal and craft cohorts under-served by current comms cadence`,
    `Desire lagging where AI tools are perceived as billable-hour threats; needs ESOP-fiduciary framing`,
    `Training delivered as classroom workshops; no role-based pathways yet`,
    `Skill proficiency reported subjectively by practice leads; no telemetry`,
    `No formal sustainment program; relying on local champions`,
  ];

  return categories.map((cat, i) => {
    const score = mode === 'VRO' ? vroScores[i] : pmoScores[i];

    let aiInsight: string;
    if (isBurns) {
      aiInsight = mode === 'VRO' ? burnsInsightsVRO[i] : burnsInsightsPMO[i];
    } else {
      aiInsight = mode === 'VRO'
        ? `AI-driven ${cat.toLowerCase()} optimization tracking ${divCount} ${unitLabel}`
        : `Manual ${cat.toLowerCase()} tracking across ${divCount} ${unitLabel}`;
    }

    return {
      category: cat,
      score,
      target: targets[i],
      description: descriptions[i],
      aiInsight,
      trend: mode === 'VRO' ? 8 + i * 2 : 2 + i
    };
  });
}

export interface TransformedStakeholderGroup {
  name: string;
  sentiment: 'positive' | 'neutral' | 'mixed' | 'negative';
  engagement: number;
  count: number;
  aiActions: string;
  division: string;
}

export function getStakeholderGroupsFromDivisions(mode: DataMode, data: AgentDashboardData): TransformedStakeholderGroup[] {
  const totalEmployees = data.companyOverview.employees || 16000;
  const divCount = data.divisions.length || 1;
  const baseStaff = Math.round(totalEmployees / divCount);

  const isBurns = (data.companyOverview.companyName || '').toLowerCase().includes('burns');

  return data.divisions.map((div, i) => {
    const staff = Math.round(baseStaff * (0.7 + (i % 3) * 0.3));
    const vroBase = 70 + ((i * 7) % 25);
    const pmoBase = 42 + ((i * 5) % 25);
    const engagement = mode === 'VRO' ? vroBase : pmoBase;

    const sentiment: 'positive' | 'neutral' | 'mixed' | 'negative' =
      engagement > 82 ? 'positive' : engagement > 70 ? 'neutral' : engagement > 55 ? 'mixed' : 'negative';

    let aiActions: string;
    if (isBurns) {
      aiActions = mode === 'VRO'
        ? `AI Project Delivery Platform rollout sequenced for ${div.name}; ESOP-fiduciary framing reinforced quarterly with practice leadership`
        : `Standard email cascades to ${div.name}; AI Platform adoption reported subjectively, no role-based pathway`;
    } else {
      aiActions = mode === 'VRO'
        ? `AI-personalized change support with ${div.kpis.length} KPI alignment points`
        : `Standard communication channels, ${div.kpis.length} KPIs tracked manually`;
    }

    return {
      name: div.name,
      sentiment,
      engagement,
      count: staff,
      aiActions,
      division: div.name
    };
  });
}

export interface TransformedTrainingProgram {
  name: string;
  enrolled: number;
  completed: number;
  satisfaction: number;
  format: string;
  duration: string;
  division: string;
}

export function getTrainingProgramsFromOKRs(mode: DataMode, data: AgentDashboardData): TransformedTrainingProgram[] {
  const divNames = data.divisions.map(d => d.name);
  const isBurns = (data.companyOverview.companyName || '').toLowerCase().includes('burns');

  const insuranceCatalog = [
    { name: 'GenAI & LLM for Business Operations', enrolled: 1240, baseCompletion: 0.82, division: divNames[0] || 'Operations', vrSatisfaction: 4.6, pmoSatisfaction: 3.8 },
    { name: 'ICT Risk Management Certification', enrolled: 890, baseCompletion: 0.91, division: divNames[1] || 'Risk & Compliance', vrSatisfaction: 4.3, pmoSatisfaction: 3.5 },
    { name: 'Advanced Data Analytics & Automation', enrolled: 760, baseCompletion: 0.74, division: divNames[2] || 'Technology', vrSatisfaction: 4.5, pmoSatisfaction: 3.6 },
    { name: 'Regulatory Compliance & Reporting', enrolled: 1580, baseCompletion: 0.88, division: divNames[0] || 'Operations', vrSatisfaction: 4.4, pmoSatisfaction: 3.4 },
    { name: 'ESG & Climate Risk Assessment', enrolled: 620, baseCompletion: 0.69, division: divNames[1] || 'Risk & Compliance', vrSatisfaction: 4.2, pmoSatisfaction: 3.3 },
    { name: 'Distribution Channel Optimization', enrolled: 950, baseCompletion: 0.78, division: divNames[2] || 'Distribution', vrSatisfaction: 4.1, pmoSatisfaction: 3.2 },
    { name: 'SAFe 6.0 Agile Delivery', enrolled: 420, baseCompletion: 0.85, division: divNames[0] || 'Operations', vrSatisfaction: 4.7, pmoSatisfaction: 3.9 },
  ];

  // Burns & McDonnell — ESOP firm / engineering / craft / federal-program training
  const burnsCatalog = [
    { name: 'Employee-Owner Onboarding & ESOP Fundamentals', enrolled: 2840, baseCompletion: 0.94, division: divNames[0] || 'Enterprise', vrSatisfaction: 4.7, pmoSatisfaction: 4.0 },
    { name: 'AI Project Delivery Platform — Engineer Adoption', enrolled: 1860, baseCompletion: 0.78, division: divNames[1] || 'Power', vrSatisfaction: 4.6, pmoSatisfaction: 3.7 },
    { name: 'NERC CIP-013 Supply-Chain Cybersecurity Certification', enrolled: 720, baseCompletion: 0.86, division: divNames[1] || 'Power', vrSatisfaction: 4.4, pmoSatisfaction: 3.5 },
    { name: 'Self-Perform Craft Apprenticeship & OSHA 30 Pathway', enrolled: 1420, baseCompletion: 0.82, division: divNames[2] || 'Construction Services', vrSatisfaction: 4.5, pmoSatisfaction: 3.8 },
    { name: 'NEPA & USACE Section 408 Permitting Mastery', enrolled: 380, baseCompletion: 0.74, division: divNames[3] || 'Federal & Military', vrSatisfaction: 4.5, pmoSatisfaction: 3.6 },
    { name: 'Climate Resilience & Scenario Modeling for Engineers', enrolled: 540, baseCompletion: 0.71, division: divNames[2] || 'Water', vrSatisfaction: 4.4, pmoSatisfaction: 3.4 },
    { name: 'Mass-Timber & Low-Carbon Materials for Building Engineering', enrolled: 290, baseCompletion: 0.68, division: divNames[3] || 'Manufacturing & Industrial', vrSatisfaction: 4.3, pmoSatisfaction: 3.3 },
    { name: 'SAFe for Engineering — Mega-Project Program Increment Planning', enrolled: 610, baseCompletion: 0.83, division: divNames[0] || 'Enterprise', vrSatisfaction: 4.6, pmoSatisfaction: 3.7 },
  ];

  const trainingCatalog = isBurns ? burnsCatalog : insuranceCatalog;

  return trainingCatalog.slice(0, 5).map(prog => ({
    name: prog.name,
    enrolled: prog.enrolled,
    completed: Math.round(prog.enrolled * prog.baseCompletion),
    satisfaction: mode === 'VRO' ? prog.vrSatisfaction : prog.pmoSatisfaction,
    format: mode === 'VRO' ? 'AI-adaptive' : 'Classroom',
    duration: mode === 'VRO' ? '45 min avg' : '3 hours',
    division: prog.division,
  }));
}

export interface TransformedMilestone {
  name: string;
  status: 'complete' | 'in-progress' | 'upcoming' | 'at-risk' | 'planned';
  startDate: string;
  endDate: string;
  progress: number;
  deliverables: string[];
  aiInsight: string;
  budget: { planned: number | null; actual: number | null };
  division: string;
}

export function getMilestonesFromProjects(mode: DataMode, data: AgentDashboardData): TransformedMilestone[] {
  const mult = mode === 'VRO' ? VRO_MULTIPLIERS : PMO_MULTIPLIERS;

  const phases = ['Foundation', 'Development', 'Rollout', 'Optimization'];

  const milestonesByPhase = phases.map((phase, i) => {
    const phaseMilestones = data.milestones.filter((_, j) => j % 4 === i);
    const relatedProjects = data.projects.filter((_, j) => j % 4 === i).slice(0, 3);

    const completedCount = phaseMilestones.filter(m => m.status === 'completed' || m.status === 'complete').length;
    const totalCount = phaseMilestones.length || 1;
    const rawProgress = Math.round((completedCount / totalCount) * 100);
    const progress = Math.min(100, Math.max(0, rawProgress + mult.progressBoost));


    const phaseStatus: 'complete' | 'in-progress' | 'upcoming' | 'at-risk' | 'planned' = mode === 'VRO'
      ? (progress >= 90 ? 'complete' : progress > 0 ? 'in-progress' : 'upcoming')
      : (progress >= 90 ? 'complete' : progress > 0 ? 'at-risk' : 'planned');

    return {
      name: `Phase ${i + 1}: ${phase}`,
      status: phaseStatus,
      startDate: `Q${i + 1} 2025`,
      endDate: `Q${Math.min(i + 2, 4)} 2025`,
      progress,
      deliverables: relatedProjects.map(p => p.name),
      aiInsight: mode === 'VRO'
        ? `AI analysis: ${90 + i * 2}% on-time probability with ${relatedProjects.length} deliverables`
        : `Manual tracking: ${relatedProjects.length} deliverables ${i > 0 ? 'at risk' : 'on track'}`,
      budget: {
        planned: null,
        actual: null
      },
      division: relatedProjects[0]?.division || 'Group'
    };
  });

  return milestonesByPhase;
}

export interface TransformedDeadline {
  task: string;
  date: string;
  owner: string;
  status: 'complete' | 'on-track' | 'at-risk' | 'pending';
  division: string;
  aiPrediction: string;
}

export function getDeadlinesFromProjects(mode: DataMode, data: AgentDashboardData): TransformedDeadline[] {
  const upcomingMilestones = data.milestones
    .filter(m => m.targetDate && m.status !== 'completed' && m.status !== 'complete')
    .sort((a, b) => new Date(a.targetDate).getTime() - new Date(b.targetDate).getTime())
    .slice(0, 6);

  const projectMap = new Map(data.projects.map(p => [p.id, p]));
  const divisionCeoMap = new Map(data.divisions.map(d => [d.name, d.ceo]));

  if (upcomingMilestones.length > 0) {
    return upcomingMilestones.map((m, i) => {
      const project = projectMap.get(m.projectId);
      const divName = project?.division || 'Group';
      const owner = divisionCeoMap.get(divName) || 'PMO';
      const dueDate = m.targetDate ? new Date(m.targetDate) : new Date();

      const vroStatus = m.status === 'completed' ? 'complete' : 'on-track';
      const pmoStatus = m.status === 'completed' ? 'complete' : m.status === 'at-risk' ? 'at-risk' : 'pending';
      const onTimeProb = mode === 'VRO' ? 92 + i : 50 + i * 5;

      return {
        task: m.name,
        date: dueDate.toLocaleDateString('en-GB', { month: 'short', day: 'numeric', year: 'numeric' }),
        owner,
        status: (mode === 'VRO' ? vroStatus : pmoStatus) as TransformedDeadline['status'],
        division: divName,
        aiPrediction: mode === 'VRO'
          ? `${onTimeProb}% on-time confidence`
          : project?.priority === 'critical' ? 'High priority - risk of delay' : 'Standard tracking'
      };
    });
  }

  const today = new Date();
  return data.projects.slice(0, 6).map((project, i) => {
    const dueDate = new Date(today);
    dueDate.setDate(dueDate.getDate() + (mode === 'VRO' ? 10 + i * 7 : 20 + i * 10));
    const owner = divisionCeoMap.get(project.division) || 'PMO';
    const vroStatus = project.status === 'green' ? 'on-track' : 'on-track';
    const pmoStatus = project.priority === 'critical' ? 'at-risk' : 'pending';
    const onTimeProb = mode === 'VRO' ? 92 + i : 50 + i * 5;

    return {
      task: project.name,
      date: dueDate.toLocaleDateString('en-GB', { month: 'short', day: 'numeric', year: 'numeric' }),
      owner,
      status: (mode === 'VRO' ? vroStatus : pmoStatus) as TransformedDeadline['status'],
      division: project.division,
      aiPrediction: mode === 'VRO'
        ? `${onTimeProb}% on-time confidence`
        : project.priority === 'critical' ? 'High priority - risk of delay' : 'Standard tracking'
    };
  });
}

export interface TransformedAdoptionMetric {
  division: string;
  adoption: number;
  target: number;
  users: number;
  trend: string;
  aiInsight: string;
  color: string;
}

export function getAdoptionMetricsFromDivisions(mode: DataMode, data: AgentDashboardData): TransformedAdoptionMetric[] {
  // Only show top-level segments (HWC, R&B, Corporate & Enterprise) so child
  // divisions aren't double-counted as siblings of their parent. Fall back to
  // every division if no segment-level rows exist (older configs).
  const segments = data.divisions.filter(d => d.level === 'segment');
  const rows = segments.length > 0 ? segments : data.divisions;

  const totalEmployees = data.companyOverview.employees || 16000;
  // Sum employees across child divisions of each segment when available.
  const childCountByParent = new Map<string, number>();
  for (const d of data.divisions) {
    if (d.parentId) {
      childCountByParent.set(d.parentId, (childCountByParent.get(d.parentId) ?? 0) + 1);
    }
  }
  const totalChildren = Array.from(childCountByParent.values()).reduce((a, b) => a + b, 0) || rows.length;

  return rows.map((div, i) => {
    const vroAdopt = 65 + ((i * 7 + 20) % 30);
    const pmoAdopt = 38 + ((i * 5 + 6) % 28);
    const adoption = mode === 'VRO' ? vroAdopt : pmoAdopt;
    const childCount = childCountByParent.get(div.id) ?? 1;
    const employees = Math.round(totalEmployees * (childCount / Math.max(1, totalChildren)));
    const trendValue = mode === 'VRO' ? 8 + i * 2 : 2 + i;

    return {
      division: div.name,
      adoption,
      target: 90,
      users: employees,
      trend: `+${trendValue}%`,
      aiInsight: '',
      color: div.color
    };
  });
}

export interface TransformedInitiative {
  id: string;
  name: string;
  description: string;
  phase: string;
  progress: number;
  impactedUsers: number;
  status: 'on-track' | 'at-risk' | 'complete';
  division: string;
  owner: string;
  startDate: string;
  targetDate: string;
  valueImpact: { costSavings: number | null; revenueImpact: number | null; efficiencyGain: number };
  okrMappings: {
    objectiveId: string;
    objectiveName: string;
    keyResults: { name: string; contribution: number }[];
    valueImpact: string;
  }[];
  collaboratingAgents: {
    agentId: string;
    agentName: string;
    role: string;
    lastSync: string;
    status: 'active' | 'pending' | 'complete';
  }[];
  milestones: { name: string; date: string; status: 'complete' | 'in-progress' | 'pending' }[];
  risks: { description: string; severity: 'low' | 'medium' | 'high'; mitigation: string }[];
}

export function getInitiativesFromDivisions(mode: DataMode, data: AgentDashboardData): TransformedInitiative[] {
  const mult = mode === 'VRO' ? VRO_MULTIPLIERS : PMO_MULTIPLIERS;
  const divisionCeoMap = new Map(data.divisions.map(d => [d.name, d.ceo]));
  const divisionOkrMap = new Map(data.divisions.map(d => [d.name, d.okrs]));
  const divisionRiskMap = new Map(data.divisions.map(d => [d.name, d.risks]));
  const financialMap = new Map(data.financials.map(f => [f.projectId, f]));

  const agents = [
    { agentId: 'integrated-management', agentName: 'Integrated Management Agent', role: 'Value & Delivery' },
    { agentId: 'ocm', agentName: 'OCM Agent', role: 'Change management' },
    { agentId: 'finops', agentName: 'FinOps Agent', role: 'Cost monitoring' },
    { agentId: 'okr', agentName: 'OKR Agent', role: 'Alignment tracking' }
  ];

  const totalEmpInit = data.companyOverview.employees || 16000;
  const divCountInit = data.divisions.length || 1;
  const baseStaffInit = Math.round(totalEmpInit / divCountInit);

  return data.projects.map((project, i) => {
    const fin = financialMap.get(project.id);
    const roiMatch = project.expectedROI.match(/[\d.]+/);
    const roiValue = roiMatch ? parseFloat(roiMatch[0]) : 25;

    const baseProgress = project.progress > 0 ? project.progress : (project.status === 'green' ? 60 : project.status === 'amber' ? 35 : 10);
    const progress = Math.min(100, Math.max(0, baseProgress + mult.progressBoost));

    const estimatedUsers = Math.round(baseStaffInit * (0.7 + (i % 3) * 0.3));
    const divOkrs = divisionOkrMap.get(project.division) || [];
    const divRisks = divisionRiskMap.get(project.division) || [];
    const owner = divisionCeoMap.get(project.division) || 'PMO';

    // Normalize all known status vocabularies onto the on-track/at-risk/complete tri-state.
    // DB project.status values used today: 'active' | 'at-risk' | 'delayed' | 'completed'
    // Legacy seed values: 'green' | 'amber' | 'red'
    const rawStatus = (project.status || '').toLowerCase();
    const isComplete = rawStatus === 'completed' || rawStatus === 'complete' || progress >= 100;
    const isHealthy = rawStatus === 'active' || rawStatus === 'green' || rawStatus === 'on-track';
    const isCaution = rawStatus === 'amber' || rawStatus === 'caution';
    const isAtRisk = rawStatus === 'at-risk' || rawStatus === 'delayed' || rawStatus === 'red' || rawStatus === 'blocked';

    const initiativeStatus: 'on-track' | 'at-risk' | 'complete' = isComplete
      ? 'complete'
      : mode === 'VRO'
        // VRO mode is tolerant: only true at-risk/delayed flags as at-risk
        ? (isAtRisk ? 'at-risk' : 'on-track')
        // PMO mode is stricter: anything not clearly healthy is at-risk
        : (isHealthy ? 'on-track' : isCaution ? 'on-track' : 'at-risk');

    const projectMilestones = data.milestones.filter(m => m.projectId === project.id).slice(0, 4);
    const projectRisks = data.risks.filter(r => r.projectId === project.id).slice(0, 3);

    return {
      id: project.id,
      name: project.name,
      description: project.description,
      phase: progress >= 90 ? 'Complete' : progress >= 40 ? 'Development' : 'Planning',
      progress,
      impactedUsers: estimatedUsers,
      status: initiativeStatus,
      division: project.division,
      owner,
      startDate: 'Oct 2024',
      targetDate: mode === 'VRO' ? 'Jun 2025' : 'Dec 2025',
      valueImpact: {
        costSavings: null,
        revenueImpact: null,
        efficiencyGain: mode === 'VRO' ? 35 + i * 5 : 10 + i * 3
      },
      okrMappings: divOkrs.slice(0, 2).map((okr, j) => ({
        objectiveId: okr.id,
        objectiveName: okr.objective,
        keyResults: okr.keyResults.slice(0, 2).map((kr, k) => ({
          name: kr.result,
          contribution: mode === 'VRO' ? 20 + j * 10 + k * 5 : 5 + j * 2 + k
        })),
        valueImpact: 'Awaiting entry'
      })),
      collaboratingAgents: mode === 'VRO'
        ? agents.slice(0, 3 + (i % 3)).map((a, j) => ({
            ...a,
            lastSync: `${5 + j * 3} min ago`,
            status: 'active' as 'active' | 'pending' | 'complete'
          }))
        : [{ ...agents[1], lastSync: '3 days ago', status: 'pending' as 'active' | 'pending' | 'complete' }],
      milestones: projectMilestones.length > 0
        ? projectMilestones.map(m => ({
            name: m.name,
            date: m.targetDate ? new Date(m.targetDate).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '—',
            status: (m.status === 'completed' || m.status === 'complete' ? 'complete' : m.status === 'in-progress' ? 'in-progress' : 'pending') as 'complete' | 'in-progress' | 'pending'
          }))
        : [
            { name: 'Requirements', date: 'Nov 2024', status: 'complete' as 'complete' | 'in-progress' | 'pending' },
            { name: 'Development', date: 'Feb 2025', status: (mode === 'VRO' ? 'complete' : 'in-progress') as 'complete' | 'in-progress' | 'pending' },
            { name: 'Testing', date: 'Apr 2025', status: (mode === 'VRO' ? 'in-progress' : 'pending') as 'complete' | 'in-progress' | 'pending' },
            { name: 'Rollout', date: 'Jun 2025', status: 'pending' as 'complete' | 'in-progress' | 'pending' }
          ],
      risks: projectRisks.length > 0
        ? projectRisks.map(r => ({
            description: r.description || r.name,
            severity: (r.severity === 'critical' ? 'high' : r.severity || 'medium') as 'low' | 'medium' | 'high',
            mitigation: r.mitigation || ''
          }))
        : divRisks.slice(0, 2).map(r => ({
            description: r.description,
            severity: r.level as 'low' | 'medium' | 'high',
            mitigation: r.mitigation
          }))
    };
  });
}

export interface TransformedObjective {
  id: string;
  title: string;
  owner: string;
  division: string;
  progress: number;
  status: 'on-track' | 'at-risk' | 'ahead';
  keyResults: {
    title: string;
    progress: number;
    target: string;
    current: string;
    linkedInitiatives: {
      id: string;
      name: string;
      division: string;
      contribution: number;
      status: 'on-track' | 'at-risk' | 'complete';
      valueImpact: string;
      phase: string;
    }[];
  }[];
  collaboratingAgents: {
    agentId: string;
    agentName: string;
    contribution: string;
    lastSync: string;
  }[];
  totalValueImpact: { costSavings: number | null; revenueImpact: number | null };
}

// QBR deck themes (slide 5 strategic goals + slide 8 North Star). Only owners
// matching this set surface as theme badges, so other tenants — whose `owner`
// is a person/team name — render unchanged.
const QBR_STRATEGY_THEMES = [
  'Commercial & Individual',
  'Government',
  'Engagement',
  'Operations',
  'Health Services',
  'Shared Services',
  'North Star',
] as const;

export interface TransformedEnterpriseOkr {
  id: string;
  name: string;
  description: string;
  /** QBR deck theme (e.g. "Operations", "North Star") or null for non-QBR tenants. */
  theme: string | null;
  /** True when this is the North Star operating-model OKR (slide 8). */
  isNorthStar: boolean;
  usesMeasuredResults?: boolean;
  fiscalYear?: string;
  keyResults: {
    id: string;
    name: string;
    currentValue: number | null;
    targetValue: number | null;
    unit: string;
    status: string;
    progress: number;
    hasMeasuredProgress: boolean;
    lastMeasuredDate?: string | null;
  }[];
  overallProgress: number;
  hasMeasuredProgress: boolean;
  status: 'on-track' | 'at-risk' | 'ahead' | null;
}

export function getEnterpriseOkrs(mode: DataMode, data: AgentDashboardData): TransformedEnterpriseOkr[] {
  const mult = mode === 'VRO' ? VRO_MULTIPLIERS : PMO_MULTIPLIERS;

  return data.okrs.map(okr => {
    const usesMeasuredResults = okr.usesMeasuredResults === true;
    const krs = okr.keyResults.map(kr => {
      const hasMeasuredProgress = kr.currentValue != null && kr.targetValue != null && kr.targetValue > 0;
      const rawProgress = usesMeasuredResults
        ? (kr.progress ?? 0)
        : kr.targetValue != null && kr.targetValue > 0 && kr.currentValue != null
          ? Math.round((kr.currentValue / kr.targetValue) * 100 + mult.progressBoost)
          : Math.round(mult.progressBoost);
      const progress = Math.min(100, Math.max(0, rawProgress));
      const status = usesMeasuredResults && !hasMeasuredProgress
        ? ''
        : kr.status || (progress > 85 ? 'ahead' : progress > 50 ? 'on-track' : 'at-risk');
      return { ...kr, status, progress, hasMeasuredProgress };
    });
    const progressKrs = usesMeasuredResults ? krs.filter(kr => kr.hasMeasuredProgress) : krs;
    const avgProgress = progressKrs.length > 0
      ? Math.round(progressKrs.reduce((sum, kr) => sum + kr.progress, 0) / progressKrs.length)
      : 0;
    const hasMeasuredProgress = usesMeasuredResults
      ? progressKrs.length > 0
      : krs.length > 0;
    const status: 'on-track' | 'at-risk' | 'ahead' | null = usesMeasuredResults
      ? hasMeasuredProgress
        ? avgProgress > 85 ? 'ahead' : avgProgress > 50 ? 'on-track' : 'at-risk'
        : null
      : avgProgress > 85 ? 'ahead' : avgProgress > 50 ? 'on-track' : 'at-risk';
    const theme = okr.owner && (QBR_STRATEGY_THEMES as readonly string[]).includes(okr.owner)
      ? okr.owner
      : null;
    return {
      id: okr.id,
      name: okr.name,
      description: okr.description,
      theme,
      isNorthStar: theme === 'North Star',
      usesMeasuredResults,
      fiscalYear: okr.fiscalYear,
      keyResults: krs,
      overallProgress: avgProgress,
      hasMeasuredProgress,
      status,
    };
  });
}

export function getObjectivesFromDivisions(mode: DataMode, data: AgentDashboardData): TransformedObjective[] {
  const mult = mode === 'VRO' ? VRO_MULTIPLIERS : PMO_MULTIPLIERS;

  const divisionOkrs = data.divisions.flatMap(d =>
    d.okrs.map(okr => ({
      ...okr,
      division: d.name,
      ceo: d.ceo,
      profit: d.profit2024 || 0,
      profitProvenance: d.profitProvenance ?? { status: "unverified", disclosure: "Recorded profit fields, potentially including historical estimates; not substantiated reported actuals." },
      projects: data.projects.filter(p => p.division === d.name)
    }))
  );

  const agents = [
    { agentId: 'integrated-management', agentName: 'Integrated Management Agent', contribution: 'Value & Delivery' },
    { agentId: 'finops', agentName: 'FinOps Agent', contribution: 'Cost optimization' },
    { agentId: 'tmo', agentName: 'TMO Agent', contribution: 'Change management' },
    { agentId: 'governance', agentName: 'Governance Agent', contribution: 'Compliance oversight' },
    { agentId: 'planning', agentName: 'Strategic Planning Agent', contribution: 'Roadmap alignment' }
  ];

  return divisionOkrs.map((okr, i) => {
    const avgKrProgress = okr.keyResults.reduce((sum, kr) => sum + kr.progress, 0) / (okr.keyResults.length || 1);
    const progress = Math.min(100, Math.max(0, Math.round(avgKrProgress + mult.progressBoost)));

    const status = progress > 85 ? 'ahead' : progress > 60 ? 'on-track' : 'at-risk';
    const relatedProjects = okr.projects.slice(0, 3);

    return {
      id: okr.id,
      title: okr.objective,
      owner: okr.ceo,
      division: okr.division,
      progress,
      status: status as 'on-track' | 'at-risk' | 'ahead',
      keyResults: okr.keyResults.map((kr, j) => {
        const krProgress = Math.min(100, Math.max(0, kr.progress + mult.progressBoost));
        const formatWithUnit = (value: number, unit: string): string => {
          if (unit === `${cs()}m` || unit === `${cs()}M` || unit === '$m' || unit === '$M') {
            return `${cs()}${value}M`;
          } else if (unit.startsWith(`${cs()}`) || unit.startsWith('$')) {
            return `${cs()}${value}${unit.slice(1).toUpperCase()}`;
          }
          return `${value}${unit}`;
        };
        return {
          title: kr.result,
          progress: Math.round(krProgress),
          target: formatWithUnit(Number(kr.target) || 0, kr.unit),
          current: formatWithUnit(kr.progress, kr.unit),
          linkedInitiatives: relatedProjects.map((p, k) => {
            const initStatus: 'on-track' | 'at-risk' | 'complete' = mode === 'VRO'
              ? (p.status === 'green' ? 'on-track' : p.status === 'amber' ? 'on-track' : 'at-risk')
              : 'at-risk';
            return {
              id: p.id,
              name: p.name,
              division: okr.division,
              contribution: mode === 'VRO' ? 25 + j * 10 + k * 5 : 5 + j * 2 + k,
              status: initStatus,
              valueImpact: p.expectedROI,
              phase: p.progress >= 90 ? 'Complete' : p.progress >= 40 ? 'Development' : 'Planning'
            };
          })
        };
      }),
      collaboratingAgents: mode === 'VRO'
        ? agents.slice(0, 3 + i % 2).map((a, j) => ({
            ...a,
            lastSync: `${5 + j * 5} min ago`
          }))
        : [{ ...agents[0], lastSync: '1 week ago' }],
      totalValueImpact: {
        costSavings: null,
        revenueImpact: null
      }
    };
  });
}

export function getCompanyMetrics(data: AgentDashboardData) {
  return {
    totalProfit: data.divisions.reduce((sum, d) => sum + (d.profit2024 || 0), 0),
    profitProvenance: { status: "unverified", disclosure: "Aggregate of unverified recorded profit fields, potentially including historical estimates; not substantiated reported actuals." },
    totalEmployees: data.companyOverview.employees,
    aum: data.companyOverview.assetsUnderManagement,
    divisions: data.divisions.length,
    ceo: data.companyOverview.ceo,
    cfo: data.companyOverview.cfo,
    cro: data.companyOverview.cro
  };
}
