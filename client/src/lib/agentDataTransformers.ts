import { 
  divisions, 
  lgCompanyOverview, 
  riskData 
} from './lgData';
import { DataMode, SimulationMultipliers } from '../contexts/SimulationContext';
import { formatValueInMillions } from './formatters';

export type { DataMode, SimulationMultipliers };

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
  budget: number;
  spent: number;
  forecast: number;
  variance: number;
  division: string;
  savings: number;
  aiInsight: string;
}

export function getCostCategoriesFromDivisions(mode: DataMode): TransformedCostCategory[] {
  const mult = mode === 'VRO' ? VRO_MULTIPLIERS : PMO_MULTIPLIERS;
  
  return divisions.map((div, i) => {
    const budget = Math.round(div.profit2024 * 0.12);
    const spent = Math.round(budget * (0.75 + (i * 0.03)));
    const forecast = Math.round(budget * mult.forecastEfficiency);
    const variance = Math.round(((forecast - budget) / budget) * 100 * 10) / 10;
    const savings = Math.round(budget * mult.savingsRate);
    
    const kpiCount = div.kpis.length;
    const projectCount = div.potentialProjects.length;
    
    return {
      name: div.name,
      budget,
      spent,
      forecast,
      variance,
      division: div.ceo,
      savings,
      aiInsight: mode === 'VRO' 
        ? `AI analysis of ${kpiCount} KPIs identified ${formatValueInMillions(savings)} optimization across ${projectCount} projects`
        : `Manual review of ${kpiCount} KPIs pending. ${projectCount} projects require assessment.`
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

export function getSavingsOpportunitiesFromProjects(mode: DataMode): TransformedSavingsOpportunity[] {
  const mult = mode === 'VRO' ? VRO_MULTIPLIERS : PMO_MULTIPLIERS;
  
  const allProjects = divisions.flatMap(d => 
    d.potentialProjects.map(p => ({ ...p, division: d.name }))
  );
  
  return allProjects.slice(0, 6).map((project, i) => {
    const roiMatch = project.expectedROI.match(/\$?(\d+(?:\.\d+)?)/);
    const baseRoi = roiMatch ? parseFloat(roiMatch[1]) : 5 + i * 2;
    
    const baseConfidence = 50 + (project.status === 'completed' ? 40 : project.status === 'in-progress' ? 20 : 0);
    const confidence = Math.min(100, baseConfidence + mult.confidenceBoost);
    
    const statusMap: Record<string, 'validated' | 'in-progress' | 'pending'> = {
      'completed': 'validated',
      'in-progress': 'in-progress',
      'proposed': 'pending'
    };
    
    return {
      area: project.name,
      potential: mode === 'VRO' ? baseRoi : Math.round(baseRoi * 0.4 * 10) / 10,
      confidence: Math.round(confidence),
      status: mode === 'VRO' 
        ? statusMap[project.status] || 'pending'
        : 'pending',
      aiInsight: project.aiRecommendation || project.description.slice(0, 80),
      division: project.division,
      roi: mode === 'VRO' ? 3.5 + (i * 0.3) : 1.2 + (i * 0.1),
      paybackMonths: mode === 'VRO' ? 6 + i * 2 : 18 + i * 3
    };
  });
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

export function getGovernanceItemsFromRiskData(mode: DataMode): TransformedGovernanceItem[] {
  const today = new Date();
  
  const uniqueItemData = [
    {
      title: 'IVASS Solvency II Annual Attestation',
      type: 'compliance' as const,
      owner: lgCompanyOverview.cro,
      priority: 'high' as const,
      daysOffset: mode === 'VRO' ? -5 : 10,
      aiStatusVRO: 'AI validated Solvency II ratio at 220% (Group consolidated, 9M25) against 150% threshold. Own Funds €9.4bn confirmed. All quantitative reporting templates auto-populated with 99.2% accuracy.',
      aiStatusPMO: 'Manual compilation of QRTs from 4 legal entities. Spreadsheet-based Solvency II ratio calculation pending actuarial sign-off.',
      completionVRO: '2 days ahead of schedule',
      completionPMO: 'On schedule',
      statusVRO: 'complete' as const,
      statusPMO: 'in-review' as const,
      relatedRisks: 4
    },
    {
      title: 'DDL 1182 Nat Cat Product Filing',
      type: 'approval' as const,
      owner: lgCompanyOverview.ceo,
      priority: 'high' as const,
      daysOffset: mode === 'VRO' ? -2 : 15,
      aiStatusVRO: 'Mandatory Nat Cat product filing prepared. AI-driven risk maps covering 71% of Italian municipalities. Pricing models validated against satellite imagery and ISTAT data.',
      aiStatusPMO: 'Nat Cat product design document pending legal review. Municipality risk mapping spreadsheets being consolidated from 3 reinsurance partners.',
      completionVRO: '1 day ahead of schedule',
      completionPMO: 'Delayed 6 days',
      statusVRO: 'complete' as const,
      statusPMO: 'pending' as const,
      relatedRisks: 5
    },
    {
      title: 'DORA ICT Risk Framework Review',
      type: 'review' as const,
      owner: lgCompanyOverview.cfo,
      priority: 'medium' as const,
      daysOffset: mode === 'VRO' ? 1 : 20,
      aiStatusVRO: 'Digital Operational Resilience Act compliance dashboard live. 680 of 1,200 employees completed ICT risk training. Third-party ICT provider registry 92% complete.',
      aiStatusPMO: 'DORA gap analysis report in progress. ICT incident register awaiting manual reconciliation across 6 IT departments.',
      completionVRO: 'On schedule',
      completionPMO: 'Delayed 9 days',
      statusVRO: 'complete' as const,
      statusPMO: 'pending' as const,
      relatedRisks: 3
    },
    {
      title: 'IDD Distribution Compliance Audit',
      type: 'decision' as const,
      owner: 'Compliance',
      priority: 'medium' as const,
      daysOffset: mode === 'VRO' ? 4 : 25,
      aiStatusVRO: 'Insurance Distribution Directive compliance across 2,400 agencies and BPER bank network. Product suitability monitoring live for bancassurance channel. No conduct breaches detected.',
      aiStatusPMO: 'Manual IDD compliance reports being consolidated from agency network and bancassurance partners. IVASS filing data pending legal team review.',
      completionVRO: 'On schedule',
      completionPMO: 'Delayed 12 days',
      statusVRO: 'in-review' as const,
      statusPMO: 'pending' as const,
      relatedRisks: 2
    }
  ];
  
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

export function getRiskMetricsFromDivisions(mode: DataMode) {
  const allRisks = divisions.flatMap(d => d.risks);
  const highRisks = allRisks.filter(r => r.level === 'high').length;
  const mediumRisks = allRisks.filter(r => r.level === 'medium').length;
  const lowRisks = allRisks.filter(r => r.level === 'low').length;
  
  const baseCompliance = 100 - (highRisks * 3 + mediumRisks * 1);
  
  return {
    total: allRisks.length,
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

export function getChangeReadinessFromDivisions(mode: DataMode): TransformedReadinessMetric[] {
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
  
  return categories.map((cat, i) => {
    const score = mode === 'VRO' ? vroScores[i] : pmoScores[i];
    
    return {
      category: cat,
      score,
      target: targets[i],
      description: descriptions[i],
      aiInsight: mode === 'VRO'
        ? `AI-driven ${cat.toLowerCase()} optimization tracking ${divisions.length} divisions`
        : `Manual ${cat.toLowerCase()} tracking across ${divisions.length} divisions`,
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

export function getStakeholderGroupsFromDivisions(mode: DataMode): TransformedStakeholderGroup[] {
  const segmentProfiles: Record<string, { staff: number; vroEngagement: number; pmoEngagement: number }> = {
    'Motor Insurance':       { staff: 4200, vroEngagement: 88, pmoEngagement: 62 },
    'Non-Motor Insurance':   { staff: 2800, vroEngagement: 72, pmoEngagement: 48 },
    'Health Insurance':      { staff: 1650, vroEngagement: 81, pmoEngagement: 55 },
    'Life Insurance':        { staff: 2100, vroEngagement: 76, pmoEngagement: 51 },
    'Agency Network':        { staff: 3400, vroEngagement: 84, pmoEngagement: 59 },
    'Bancassurance':         { staff: 950,  vroEngagement: 68, pmoEngagement: 42 },
    'Corporate & Holding':   { staff: 1100, vroEngagement: 91, pmoEngagement: 65 },
  };

  return divisions.map((div) => {
    const profile = segmentProfiles[div.name] || { staff: 1200, vroEngagement: 70, pmoEngagement: 45 };
    const engagement = mode === 'VRO' ? profile.vroEngagement : profile.pmoEngagement;

    const sentiment: 'positive' | 'neutral' | 'mixed' | 'negative' =
      engagement > 82 ? 'positive' : engagement > 70 ? 'neutral' : engagement > 55 ? 'mixed' : 'negative';
    
    return {
      name: div.name,
      sentiment,
      engagement,
      count: profile.staff,
      aiActions: mode === 'VRO'
        ? `AI-personalized change support with ${div.kpis.length} KPI alignment points`
        : `Standard communication channels, ${div.kpis.length} KPIs tracked manually`,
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

export function getTrainingProgramsFromOKRs(mode: DataMode): TransformedTrainingProgram[] {
  const trainingCatalog = [
    { name: 'GenAI & LLM for Insurance Underwriting', enrolled: 1240, baseCompletion: 0.82, division: 'Tech & Digital Transformation', vrSatisfaction: 4.6, pmoSatisfaction: 3.8 },
    { name: 'DORA ICT Risk Management Certification', enrolled: 890, baseCompletion: 0.91, division: 'Compliance & Risk', vrSatisfaction: 4.3, pmoSatisfaction: 3.5 },
    { name: 'Telematics Data Analytics & Smart Move', enrolled: 760, baseCompletion: 0.74, division: 'Motor Insurance', vrSatisfaction: 4.5, pmoSatisfaction: 3.6 },
    { name: 'DDL 1182 Nat Cat Mandatory Insurance', enrolled: 1580, baseCompletion: 0.88, division: 'Non-Motor Insurance', vrSatisfaction: 4.4, pmoSatisfaction: 3.4 },
    { name: 'ESG Underwriting & Climate Risk Assessment', enrolled: 620, baseCompletion: 0.69, division: 'Sustainability', vrSatisfaction: 4.2, pmoSatisfaction: 3.3 },
    { name: 'Bancassurance Sales & BPER Integration', enrolled: 950, baseCompletion: 0.78, division: 'Bancassurance', vrSatisfaction: 4.1, pmoSatisfaction: 3.2 },
    { name: 'SAFe 6.0 Agile for Insurance Delivery', enrolled: 420, baseCompletion: 0.85, division: 'Tech & Digital Transformation', vrSatisfaction: 4.7, pmoSatisfaction: 3.9 },
  ];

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
  budget: { planned: number; actual: number };
  division: string;
}

export function getMilestonesFromProjects(mode: DataMode): TransformedMilestone[] {
  const mult = mode === 'VRO' ? VRO_MULTIPLIERS : PMO_MULTIPLIERS;
  
  const allProjects = divisions.flatMap(d => 
    d.potentialProjects.map(p => ({ ...p, division: d.name }))
  );
  
  const phases = ['Foundation', 'Development', 'Rollout', 'Optimization'];
  const quarters = ['Q4 2024', 'Q1 2025', 'Q2 2025', 'Q3 2025'];
  
  return phases.map((phase, i) => {
    const relatedProjects = allProjects.filter((p, j) => j % 4 === i).slice(0, 3);
    
    const baseProgress = i === 0 ? 100 : i === 1 ? 45 : 0;
    const progress = Math.min(100, Math.max(0, baseProgress + mult.progressBoost));
    
    const plannedBudget = 15 + i * 12;
    const actualMultiplier = mode === 'VRO' ? 0.92 : (i === 1 ? 1.18 : 1);
    
    const phaseStatus: 'complete' | 'in-progress' | 'upcoming' | 'at-risk' | 'planned' = mode === 'VRO'
      ? (progress === 100 ? 'complete' : progress > 0 ? 'in-progress' : 'upcoming')
      : (progress === 100 ? 'complete' : progress > 0 ? 'at-risk' : 'planned');
    
    return {
      name: `Phase ${i + 1}: ${phase}`,
      status: phaseStatus,
      startDate: quarters[i].replace('Q', 'Jan ').replace(' 2', ', 2'),
      endDate: quarters[i].replace('Q', 'Mar ').replace(' 2', ', 2'),
      progress,
      deliverables: relatedProjects.map(p => p.name),
      aiInsight: mode === 'VRO'
        ? `AI analysis: ${90 + i * 2}% on-time probability with ${relatedProjects.length} deliverables`
        : `Manual tracking: ${relatedProjects.length} deliverables ${i > 0 ? 'at risk' : 'on track'}`,
      budget: {
        planned: plannedBudget,
        actual: Math.round(plannedBudget * actualMultiplier * 10) / 10
      },
      division: relatedProjects[0]?.division || 'Group'
    };
  });
}

export interface TransformedDeadline {
  task: string;
  date: string;
  owner: string;
  status: 'complete' | 'on-track' | 'at-risk' | 'pending';
  division: string;
  aiPrediction: string;
}

export function getDeadlinesFromProjects(mode: DataMode): TransformedDeadline[] {
  const allProjects = divisions.flatMap(d => 
    d.potentialProjects.map(p => ({ ...p, division: d.name, ceo: d.ceo }))
  );
  
  const today = new Date();
  
  return allProjects.slice(0, 6).map((project, i) => {
    const dueDate = new Date(today);
    dueDate.setDate(dueDate.getDate() + (mode === 'VRO' ? 10 + i * 7 : 20 + i * 10));
    
    const vroStatus = project.status === 'completed' ? 'complete' : 'on-track';
    const pmoStatus = project.status === 'completed' ? 'complete' : project.priority === 'high' ? 'at-risk' : 'pending';
    
    const onTimeProb = mode === 'VRO' ? 92 + i : 50 + i * 5;
    
    return {
      task: project.name,
      date: dueDate.toLocaleDateString('en-GB', { month: 'short', day: 'numeric', year: 'numeric' }),
      owner: project.ceo,
      status: (mode === 'VRO' ? vroStatus : pmoStatus) as TransformedDeadline['status'],
      division: project.division,
      aiPrediction: mode === 'VRO'
        ? `${onTimeProb}% on-time confidence`
        : project.priority === 'high' ? 'High priority - risk of delay' : 'Standard tracking'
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

export function getAdoptionMetricsFromDivisions(mode: DataMode): TransformedAdoptionMetric[] {
  const adoptionProfiles: Record<string, { vroAdopt: number; pmoAdopt: number; users: number }> = {
    'Motor Insurance':       { vroAdopt: 85, pmoAdopt: 58, users: 4200 },
    'Non-Motor Insurance':   { vroAdopt: 71, pmoAdopt: 44, users: 2800 },
    'Health Insurance':      { vroAdopt: 78, pmoAdopt: 52, users: 1650 },
    'Life Insurance':        { vroAdopt: 74, pmoAdopt: 49, users: 2100 },
    'Agency Network':        { vroAdopt: 82, pmoAdopt: 56, users: 3400 },
    'Bancassurance':         { vroAdopt: 65, pmoAdopt: 38, users: 950 },
    'Corporate & Holding':   { vroAdopt: 89, pmoAdopt: 63, users: 1100 },
  };

  return divisions.map((div, i) => {
    const profile = adoptionProfiles[div.name] || { vroAdopt: 70, pmoAdopt: 45, users: 1200 };
    const adoption = mode === 'VRO' ? profile.vroAdopt : profile.pmoAdopt;
    const trendValue = mode === 'VRO' ? 8 + i * 2 : 2 + i;
    
    return {
      division: div.name,
      adoption,
      target: 90,
      users: profile.users,
      trend: `+${trendValue}%`,
      aiInsight: mode === 'VRO'
        ? `AI-driven onboarding achieving ${adoption + 5}% activation rate`
        : `Standard training rollout with ${div.kpis.length} KPIs tracked`,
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
  valueImpact: { costSavings: number; revenueImpact: number; efficiencyGain: number };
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

export function getInitiativesFromDivisions(mode: DataMode): TransformedInitiative[] {
  const mult = mode === 'VRO' ? VRO_MULTIPLIERS : PMO_MULTIPLIERS;
  
  const allProjects = divisions.flatMap(d => 
    d.potentialProjects.map(p => ({ ...p, division: d.name, ceo: d.ceo, divisionOkrs: d.okrs, divisionRisks: d.risks }))
  );
  
  const agents = [
    { agentId: 'integrated-management', agentName: 'Integrated Management Agent', role: 'Value & Delivery' },
    { agentId: 'ocm', agentName: 'OCM Agent', role: 'Change management' },
    { agentId: 'finops', agentName: 'FinOps Agent', role: 'Cost monitoring' },
    { agentId: 'okr', agentName: 'OKR Agent', role: 'Alignment tracking' }
  ];
  
  return allProjects.map((project, i) => {
    const roiMatch = project.expectedROI.match(/\$?(\d+(?:\.\d+)?)/);
    const roiValue = roiMatch ? parseFloat(roiMatch[1]) : 25;
    
    const baseProgress = project.status === 'completed' ? 100 : project.status === 'in-progress' ? 50 : 10;
    const progress = Math.min(100, Math.max(0, baseProgress + mult.progressBoost));
    
    const staffLookup: Record<string, number> = {
      'Motor Insurance': 4200, 'Non-Motor Insurance': 2800, 'Health Insurance': 1650,
      'Life Insurance': 2100, 'Agency Network': 3400, 'Bancassurance': 950, 'Corporate & Holding': 1100,
    };
    const estimatedUsers = staffLookup[project.division] || 1200;
    
    const initiativeStatus: 'on-track' | 'at-risk' | 'complete' = mode === 'VRO'
      ? (project.status === 'completed' ? 'complete' : 'on-track')
      : (project.status === 'completed' ? 'complete' : 'at-risk');
    
    return {
      id: `init-${i + 1}`,
      name: project.name,
      description: project.description,
      phase: project.status === 'completed' ? 'Complete' : project.status === 'in-progress' ? 'Development' : 'Planning',
      progress,
      impactedUsers: estimatedUsers,
      status: initiativeStatus,
      division: project.division,
      owner: project.ceo,
      startDate: 'Oct 2024',
      targetDate: mode === 'VRO' ? 'Jun 2025' : 'Dec 2025',
      valueImpact: {
        costSavings: mode === 'VRO' ? Math.round(roiValue * 0.4) : Math.round(roiValue * 0.15),
        revenueImpact: mode === 'VRO' ? Math.round(roiValue * 0.8) : Math.round(roiValue * 0.25),
        efficiencyGain: mode === 'VRO' ? 35 + i * 5 : 10 + i * 3
      },
      okrMappings: project.divisionOkrs.slice(0, 2).map((okr, j) => ({
        objectiveId: `okr-${i}-${j}`,
        objectiveName: okr.objective,
        keyResults: okr.keyResults.slice(0, 2).map((kr, k) => ({
          name: kr.result,
          contribution: mode === 'VRO' ? 20 + j * 10 + k * 5 : 5 + j * 2 + k
        })),
        valueImpact: mode === 'VRO' ? `+${formatValueInMillions(Math.round(roiValue * 0.3))} value` : 'TBD'
      })),
      collaboratingAgents: mode === 'VRO' 
        ? agents.slice(0, 3 + (i % 3)).map((a, j) => ({
            ...a,
            lastSync: `${5 + j * 3} min ago`,
            status: 'active' as 'active' | 'pending' | 'complete'
          }))
        : [{ ...agents[1], lastSync: '3 days ago', status: 'pending' as 'active' | 'pending' | 'complete' }],
      milestones: [
        { name: 'Requirements', date: 'Nov 2024', status: 'complete' as 'complete' | 'in-progress' | 'pending' },
        { name: 'Development', date: 'Feb 2025', status: (mode === 'VRO' ? 'complete' : 'in-progress') as 'complete' | 'in-progress' | 'pending' },
        { name: 'Testing', date: 'Apr 2025', status: (mode === 'VRO' ? 'in-progress' : 'pending') as 'complete' | 'in-progress' | 'pending' },
        { name: 'Rollout', date: 'Jun 2025', status: 'pending' as 'complete' | 'in-progress' | 'pending' }
      ],
      risks: project.divisionRisks.slice(0, 2).map(r => ({
        description: r.description,
        severity: r.level,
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
  totalValueImpact: { costSavings: number; revenueImpact: number };
}

export function getObjectivesFromDivisions(mode: DataMode): TransformedObjective[] {
  const mult = mode === 'VRO' ? VRO_MULTIPLIERS : PMO_MULTIPLIERS;
  
  const divisionOkrs = divisions.flatMap(d => 
    d.okrs.map(okr => ({
      ...okr,
      division: d.name,
      ceo: d.ceo,
      projects: d.potentialProjects,
      profit: d.profit2024
    }))
  );
  
  const agents = [
    { agentId: 'integrated-management', agentName: 'Integrated Management Agent', contribution: 'Value & Delivery' },
    { agentId: 'finops', agentName: 'FinOps Agent', contribution: 'Cost optimization' },
    { agentId: 'tmo', agentName: 'TMO Agent', contribution: 'Change management' },
    { agentId: 'governance', agentName: 'Governance Agent', contribution: 'Compliance oversight' },
    { agentId: 'planning', agentName: 'Planning Agent', contribution: 'Roadmap alignment' }
  ];
  
  return divisionOkrs.slice(0, 4).map((okr, i) => {
    const avgKrProgress = okr.keyResults.reduce((sum, kr) => sum + kr.progress, 0) / (okr.keyResults.length || 1);
    const progress = Math.min(100, Math.max(0, Math.round(avgKrProgress + mult.progressBoost)));
    
    const status = progress > 85 ? 'ahead' : progress > 60 ? 'on-track' : 'at-risk';
    const relatedProjects = okr.projects.slice(0, 2);
    
    return {
      id: `okr-${i + 1}`,
      title: okr.objective,
      owner: okr.ceo,
      division: okr.division,
      progress,
      status: status as 'on-track' | 'at-risk' | 'ahead',
      keyResults: okr.keyResults.map((kr, j) => {
        const krProgress = Math.min(100, Math.max(0, kr.progress + mult.progressBoost));
        const formatWithUnit = (value: number, unit: string): string => {
          if (unit === '€m' || unit === '€M' || unit === '$m' || unit === '$M') {
            return `€${value}M`;
          } else if (unit.startsWith('€') || unit.startsWith('$')) {
            return `€${value}${unit.slice(1).toUpperCase()}`;
          }
          return `${value}${unit}`;
        };
        return {
          title: kr.result,
          progress: Math.round(krProgress),
          target: formatWithUnit(kr.target, kr.unit),
          current: formatWithUnit(kr.progress, kr.unit),
          linkedInitiatives: relatedProjects.map((p, k) => {
            const initStatus: 'on-track' | 'at-risk' | 'complete' = mode === 'VRO' 
              ? (p.status === 'completed' ? 'complete' : 'on-track')
              : 'at-risk';
            return {
              id: `init-${i}-${j}-${k}`,
              name: p.name,
              division: okr.division,
              contribution: mode === 'VRO' ? 25 + j * 10 + k * 5 : 5 + j * 2 + k,
              status: initStatus,
              valueImpact: p.expectedROI,
              phase: p.status === 'completed' ? 'Complete' : p.status === 'in-progress' ? 'Development' : 'Planning'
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
        costSavings: mode === 'VRO' ? Math.round(okr.profit * 0.05) : Math.round(okr.profit * 0.015),
        revenueImpact: mode === 'VRO' ? Math.round(okr.profit * 0.12) : Math.round(okr.profit * 0.03)
      }
    };
  });
}

export function getCompanyMetrics() {
  return {
    totalProfit: divisions.reduce((sum, d) => sum + d.profit2024, 0),
    totalEmployees: lgCompanyOverview.employees,
    aum: lgCompanyOverview.assetsUnderManagement,
    divisions: divisions.length,
    ceo: lgCompanyOverview.ceo,
    cfo: lgCompanyOverview.cfo,
    cro: lgCompanyOverview.cro
  };
}
