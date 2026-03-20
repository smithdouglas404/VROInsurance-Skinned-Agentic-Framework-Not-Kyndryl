import { getActiveCurrencySymbol } from './utils';
import { pmoProjects, vroPrograms, type SAFePortfolioStage } from './buPrograms';

function cs() { return getActiveCurrencySymbol(); }


export interface ProjectKPI {
  id: string;
  name: string;
  value: number;
  target: number;
  unit: string;
  weight: number;
  trend: 'up' | 'down' | 'stable';
  lastUpdated: Date;
}

export interface KeyResult {
  id: string;
  description: string;
  progress: number;
  target: number;
  unit: string;
  contributingKPIs: string[];
  calculationMethod: string;
}

export interface OKR {
  id: string;
  objective: string;
  keyResults: KeyResult[];
  overallProgress: number;
  strategicPriority: 'critical' | 'high' | 'medium';
  owner: string;
  buAlignment: string[];
}

export interface VROAggregatedMetric {
  id: string;
  name: string;
  currentValue: number;
  targetValue: number;
  unit: string;
  sourceOKRs: string[];
  calculationFormula: string;
  breakdown: { source: string; contribution: number; value: number }[];
  lastUpdated: Date;
}

export const GROUP_FUNCTIONS = [
  'Motor Insurance',
  'Non-Motor Insurance',
  'Health Insurance',
  'Agency Network',
  'Distribution'
] as const;

export type GroupFunction = typeof GROUP_FUNCTIONS[number];

export const SAFE_STAGES: SAFePortfolioStage[] = [
  'funnel',
  'reviewing',
  'analyzing',
  'portfolio-backlog',
  'implementing',
  'done'
];

export const SAFE_STAGE_LABELS: Record<SAFePortfolioStage, string> = {
  'funnel': 'Funnel',
  'reviewing': 'Reviewing',
  'analyzing': 'Analyzing',
  'portfolio-backlog': 'Portfolio Backlog',
  'implementing': 'Implementing',
  'done': 'Done'
};

export const EXPANDED_PMO_PROJECTS = [
  ...pmoProjects,
  {
    id: "pmo-motor-ext-001",
    name: "Motor Fraud Detection AI Platform",
    bu: "Motor Insurance",
    status: "green" as const,
    budget: { spent: 1.4, total: 2.1, unit: `${cs()}m` },
    timeline: { elapsed: 7, total: 11, unit: "months" },
    deliverables: { completed: 9, total: 14 },
    risks: ["Training data bias in claims fraud patterns", "Integration with existing SIU workflow"],
    nextMilestone: "Fraud model production deployment - Week 34",
    safe: {
      velocity: 52,
      predictability: 85,
      flowEfficiency: 72,
      currentPI: "PI 25.1",
      epicId: "EPIC-MOT-103",
      epicName: "Intelligent Fraud Prevention",
      epicProgress: 64,
      okr: { objective: "Reduce motor fraud leakage by 30%", keyResult: "Detect 90% of staged claims within 48 hours", progress: 62 },
      piTrend: [{ pi: "PI 24.2", velocity: 44, predictability: 78 }, { pi: "PI 24.3", velocity: 47, predictability: 80 }, { pi: "PI 24.4", velocity: 50, predictability: 83 }, { pi: "PI 25.1", velocity: 52, predictability: 85 }]
    },
    safeStage: "implementing" as const,
    aiSignals: [
      { type: "opportunity" as const, message: `Network graph analysis identifying 3 new fraud rings — potential ${cs()}4.2m savings`, confidence: 88, dataSource: "Claims fraud analytics" }
    ],
    proactiveActions: [
      { id: "pa-mot-ext-001", action: "Expand fraud model training dataset with 2024 staged collision patterns", impact: "15% improvement in detection accuracy", urgency: "this-week" as const, type: "accelerate" as const }
    ],
    trendData: [{ week: "W28", value: 52 }, { week: "W29", value: 56 }, { week: "W30", value: 60 }, { week: "W31", value: 64 }, { week: "W32", value: 68 }]
  },
  {
    id: "pmo-motor-ext-002",
    name: "Motor Digital Claims FNOL",
    bu: "Motor Insurance",
    status: "green" as const,
    budget: { spent: 0.6, total: 0.9, unit: `${cs()}m` },
    timeline: { elapsed: 5, total: 8, unit: "months" },
    deliverables: { completed: 7, total: 10 },
    risks: ["Mobile app adoption rate uncertainty", "Photo AI damage assessment accuracy for complex collisions"],
    nextMilestone: "Digital FNOL app launch - Week 28",
    safe: {
      velocity: 56,
      predictability: 89,
      flowEfficiency: 76,
      currentPI: "PI 25.2",
      epicId: "EPIC-MOT-104",
      epicName: "Digital-First Claims Journey",
      epicProgress: 70,
      okr: { objective: "Achieve 60% digital FNOL adoption", keyResult: "Reduce average FNOL time from 48h to 4h", progress: 65 },
      piTrend: [{ pi: "PI 24.3", velocity: 48, predictability: 82 }, { pi: "PI 24.4", velocity: 51, predictability: 85 }, { pi: "PI 25.1", velocity: 54, predictability: 87 }, { pi: "PI 25.2", velocity: 56, predictability: 89 }]
    },
    safeStage: "implementing" as const,
    aiSignals: [
      { type: "insight" as const, message: "Photo AI damage assessment achieving 87% accuracy on minor collisions — exceeding target", confidence: 91, dataSource: "Claims AI analytics" }
    ],
    proactiveActions: [
      { id: "pa-mot-ext-002", action: "Expand photo AI training for hail and flood damage scenarios", impact: "Broaden digital FNOL to non-collision events", urgency: "this-month" as const, type: "accelerate" as const }
    ],
    trendData: [{ week: "W22", value: 58 }, { week: "W23", value: 62 }, { week: "W24", value: 66 }, { week: "W25", value: 70 }, { week: "W26", value: 74 }]
  },
  {
    id: "pmo-nonmotor-ext-001",
    name: "Property Parametric Insurance Platform",
    bu: "Non-Motor Insurance",
    status: "amber" as const,
    budget: { spent: 1.8, total: 2.5, unit: `${cs()}m` },
    timeline: { elapsed: 6, total: 10, unit: "months" },
    deliverables: { completed: 6, total: 12 },
    risks: ["Parametric trigger calibration for regional flood/earthquake zones", "Reinsurance treaty alignment with parametric payouts"],
    nextMilestone: "Parametric flood product pilot launch - Week 32",
    safe: {
      velocity: 42,
      predictability: 75,
      flowEfficiency: 62,
      currentPI: "PI 25.1",
      epicId: "EPIC-NM-203",
      epicName: "Parametric Product Innovation",
      epicProgress: 48,
      okr: { objective: "Launch 3 parametric insurance products", keyResult: `Achieve ${cs()}30m GWP from parametric lines within 18 months`, progress: 40 },
      piTrend: [{ pi: "PI 24.2", velocity: 36, predictability: 68 }, { pi: "PI 24.3", velocity: 38, predictability: 70 }, { pi: "PI 24.4", velocity: 40, predictability: 73 }, { pi: "PI 25.1", velocity: 42, predictability: 75 }]
    },
    safeStage: "analyzing" as const,
    aiSignals: [
      { type: "warning" as const, message: "Parametric trigger thresholds for high-risk flood zones require recalibration after 2023 event data", confidence: 85, dataSource: "Catastrophe analytics" }
    ],
    proactiveActions: [
      { id: "pa-nm-ext-001", action: "Commission independent actuarial review of parametric triggers vs 2023 observed losses", impact: "Ensure accurate payout calibration", urgency: "immediate" as const, type: "mitigate" as const }
    ],
    trendData: [{ week: "W26", value: 38 }, { week: "W27", value: 42 }, { week: "W28", value: 45 }, { week: "W29", value: 48 }, { week: "W30", value: 50 }]
  },
  {
    id: "pmo-nonmotor-ext-002",
    name: "SME Cyber Insurance Product Launch",
    bu: "Non-Motor Insurance",
    status: "green" as const,
    budget: { spent: 0.5, total: 0.8, unit: `${cs()}m` },
    timeline: { elapsed: 4, total: 7, unit: "months" },
    deliverables: { completed: 6, total: 9 },
    risks: ["Cyber risk modeling uncertainty for SME segment", "Claims frequency data scarcity"],
    nextMilestone: "Cyber product launch for SME segment - Week 30",
    safe: {
      velocity: 54,
      predictability: 87,
      flowEfficiency: 74,
      currentPI: "PI 25.2",
      epicId: "EPIC-NM-204",
      epicName: "Specialty Lines Expansion",
      epicProgress: 67,
      okr: { objective: "Capture 5% SME cyber insurance market", keyResult: "Onboard 2,000 SME cyber policies in first year", progress: 58 },
      piTrend: [{ pi: "PI 24.3", velocity: 46, predictability: 80 }, { pi: "PI 24.4", velocity: 49, predictability: 83 }, { pi: "PI 25.1", velocity: 52, predictability: 85 }, { pi: "PI 25.2", velocity: 54, predictability: 87 }]
    },
    safeStage: "portfolio-backlog" as const,
    aiSignals: [
      { type: "opportunity" as const, message: "SME cyber insurance market growing 28% YoY — first-mover advantage opportunity", confidence: 82, dataSource: "Market intelligence" }
    ],
    proactiveActions: [
      { id: "pa-nm-ext-002", action: "Partner with cyber security firms for risk assessment integration", impact: "Improve underwriting accuracy and differentiation", urgency: "this-month" as const, type: "accelerate" as const }
    ],
    trendData: [{ week: "W22", value: 48 }, { week: "W23", value: 54 }, { week: "W24", value: 58 }, { week: "W25", value: 62 }, { week: "W26", value: 67 }]
  },
  {
    id: "pmo-health-ext-001",
    name: "AI Wellness & Prevention Platform",
    bu: "Health Insurance",
    status: "green" as const,
    budget: { spent: 0.9, total: 1.4, unit: `${cs()}m` },
    timeline: { elapsed: 5, total: 9, unit: "months" },
    deliverables: { completed: 7, total: 12 },
    risks: ["GDPR compliance for AI-driven health recommendations", "Healthcare provider API integration complexity"],
    nextMilestone: "AI wellness recommendation engine go-live - Week 30",
    safe: {
      velocity: 50,
      predictability: 84,
      flowEfficiency: 70,
      currentPI: "PI 25.1",
      epicId: "EPIC-HI-302",
      epicName: "Preventive Health Intelligence",
      epicProgress: 58,
      okr: { objective: "Reduce health claims frequency by 15% through prevention", keyResult: "Achieve 300,000 active wellness program participants", progress: 52 },
      piTrend: [{ pi: "PI 24.2", velocity: 42, predictability: 76 }, { pi: "PI 24.3", velocity: 45, predictability: 79 }, { pi: "PI 24.4", velocity: 48, predictability: 82 }, { pi: "PI 25.1", velocity: 50, predictability: 84 }]
    },
    safeStage: "implementing" as const,
    aiSignals: [
      { type: "insight" as const, message: "Early participants in wellness program showing 18% lower hospitalization rates — exceeding 15% target", confidence: 89, dataSource: "Health outcomes analytics" }
    ],
    proactiveActions: [
      { id: "pa-hi-ext-001", action: "Fast-track GDPR Data Protection Impact Assessment for AI wellness features", impact: "Avoid 6-week regulatory delay", urgency: "this-week" as const, type: "mitigate" as const }
    ],
    trendData: [{ week: "W24", value: 44 }, { week: "W25", value: 48 }, { week: "W26", value: 52 }, { week: "W27", value: 56 }, { week: "W28", value: 60 }]
  },
  {
    id: "pmo-health-ext-002",
    name: "Telehealth Claims Integration",
    bu: "Health Insurance",
    status: "amber" as const,
    budget: { spent: 0.7, total: 1.1, unit: `${cs()}m` },
    timeline: { elapsed: 4, total: 8, unit: "months" },
    deliverables: { completed: 4, total: 10 },
    risks: ["Telehealth provider onboarding pace", "Real-time claims adjudication complexity for virtual consultations"],
    nextMilestone: "Telehealth claims auto-adjudication pilot - Week 32",
    safe: {
      velocity: 40,
      predictability: 74,
      flowEfficiency: 60,
      currentPI: "PI 24.4",
      epicId: "EPIC-HI-303",
      epicName: "Virtual Care Integration",
      epicProgress: 40,
      okr: { objective: "Achieve 50% telehealth utilization among health platform members", keyResult: "Process 80% of telehealth claims via straight-through processing", progress: 35 },
      piTrend: [{ pi: "PI 24.2", velocity: 34, predictability: 66 }, { pi: "PI 24.3", velocity: 36, predictability: 69 }, { pi: "PI 24.4", velocity: 38, predictability: 72 }, { pi: "PI 25.1", velocity: 40, predictability: 74 }]
    },
    safeStage: "reviewing" as const,
    aiSignals: [
      { type: "warning" as const, message: "Only 35% of target telehealth providers onboarded — acceleration needed to meet launch timeline", confidence: 82, dataSource: "Provider network analytics" }
    ],
    proactiveActions: [
      { id: "pa-hi-ext-002", action: "Deploy dedicated provider onboarding team for top 50 telehealth partners", impact: "Accelerate provider integration by 40%", urgency: "immediate" as const, type: "escalate" as const }
    ],
    trendData: [{ week: "W26", value: 30 }, { week: "W27", value: 34 }, { week: "W28", value: 37 }, { week: "W29", value: 40 }, { week: "W30", value: 42 }]
  },
  {
    id: "pmo-agency-ext-001",
    name: "Agency Performance Analytics Dashboard",
    bu: "Agency Network",
    status: "green" as const,
    budget: { spent: 0.4, total: 0.7, unit: `${cs()}m` },
    timeline: { elapsed: 4, total: 6, unit: "months" },
    deliverables: { completed: 7, total: 9 },
    risks: ["Data integration across 12 legacy agency systems", "Agent privacy concerns with performance tracking"],
    nextMilestone: "Analytics dashboard go-live for all agencies - Week 28",
    safe: {
      velocity: 55,
      predictability: 88,
      flowEfficiency: 75,
      currentPI: "PI 25.2",
      epicId: "EPIC-AN-402",
      epicName: "Agency Intelligence Platform",
      epicProgress: 78,
      okr: { objective: "Improve agency productivity by 25%", keyResult: "100% agency adoption of analytics dashboard", progress: 72 },
      piTrend: [{ pi: "PI 24.3", velocity: 48, predictability: 82 }, { pi: "PI 24.4", velocity: 50, predictability: 84 }, { pi: "PI 25.1", velocity: 52, predictability: 86 }, { pi: "PI 25.2", velocity: 55, predictability: 88 }]
    },
    safeStage: "done" as const,
    aiSignals: [
      { type: "insight" as const, message: "Top-quartile agencies using dashboard showing 32% higher cross-sell rates", confidence: 92, dataSource: "Agency performance analytics" }
    ],
    proactiveActions: [
      { id: "pa-an-ext-001", action: "Document best-practice playbook from top-performing agencies for network-wide rollout", impact: "Scale 32% cross-sell improvement across network", urgency: "this-month" as const, type: "accelerate" as const }
    ],
    trendData: [{ week: "W22", value: 62 }, { week: "W23", value: 68 }, { week: "W24", value: 72 }, { week: "W25", value: 76 }, { week: "W26", value: 80 }]
  },
  {
    id: "pmo-agency-ext-002",
    name: "Agent Mobile App & Digital Toolkit",
    bu: "Agency Network",
    status: "amber" as const,
    budget: { spent: 0.8, total: 1.3, unit: `${cs()}m` },
    timeline: { elapsed: 6, total: 10, unit: "months" },
    deliverables: { completed: 6, total: 12 },
    risks: ["App store approval delays for iOS/Android", "Field agent connectivity in rural areas"],
    nextMilestone: "Mobile app beta launch with 200 pilot agencies - Week 32",
    safe: {
      velocity: 43,
      predictability: 76,
      flowEfficiency: 63,
      currentPI: "PI 25.1",
      epicId: "EPIC-AN-403",
      epicName: "Mobile-First Distribution",
      epicProgress: 50,
      okr: { objective: "Enable 100% mobile policy issuance capability", keyResult: "Achieve 70% agent mobile app adoption within 6 months of launch", progress: 42 },
      piTrend: [{ pi: "PI 24.2", velocity: 36, predictability: 68 }, { pi: "PI 24.3", velocity: 38, predictability: 71 }, { pi: "PI 24.4", velocity: 40, predictability: 73 }, { pi: "PI 25.1", velocity: 43, predictability: 76 }]
    },
    safeStage: "implementing" as const,
    aiSignals: [
      { type: "warning" as const, message: "Offline mode performance degrading for complex policy quotes — UX improvement needed", confidence: 80, dataSource: "App telemetry" }
    ],
    proactiveActions: [
      { id: "pa-an-ext-002", action: "Prioritize offline-first architecture optimization for mobile app", impact: "Enable full functionality in low-connectivity areas", urgency: "this-week" as const, type: "mitigate" as const }
    ],
    trendData: [{ week: "W26", value: 40 }, { week: "W27", value: 44 }, { week: "W28", value: 47 }, { week: "W29", value: 50 }, { week: "W30", value: 52 }]
  },
  {
    id: "pmo-banca-ext-001",
    name: "Distribution Life-Non-Life Cross-Sell Engine",
    bu: "Distribution",
    status: "green" as const,
    budget: { spent: 0.9, total: 1.5, unit: `${cs()}m` },
    timeline: { elapsed: 5, total: 8, unit: "months" },
    deliverables: { completed: 7, total: 11 },
    risks: ["Partner branch staff training on cross-sell workflows", "Data sharing agreements between bank and insurance entities"],
    nextMilestone: "Cross-sell recommendation engine production release - Week 30",
    safe: {
      velocity: 52,
      predictability: 86,
      flowEfficiency: 73,
      currentPI: "PI 25.2",
      epicId: "EPIC-BA-503",
      epicName: "Integrated Distribution Revenue",
      epicProgress: 64,
      okr: { objective: `Achieve ${cs()}120m cross-sell revenue from distribution channel`, keyResult: "Increase policies-per-bank-customer ratio from 1.2 to 2.0", progress: 58 },
      piTrend: [{ pi: "PI 24.3", velocity: 44, predictability: 78 }, { pi: "PI 24.4", velocity: 47, predictability: 81 }, { pi: "PI 25.1", velocity: 50, predictability: 84 }, { pi: "PI 25.2", velocity: 52, predictability: 86 }]
    },
    safeStage: "implementing" as const,
    aiSignals: [
      { type: "opportunity" as const, message: "ML next-best-product model showing 28% higher conversion vs manual branch recommendations", confidence: 87, dataSource: "Distribution analytics" }
    ],
    proactiveActions: [
      { id: "pa-ba-ext-001", action: "Scale ML recommendation engine to all 1,500 partner branches ahead of schedule", impact: `Capture ${cs()}25m additional cross-sell revenue`, urgency: "this-month" as const, type: "accelerate" as const }
    ],
    trendData: [{ week: "W24", value: 50 }, { week: "W25", value: 55 }, { week: "W26", value: 60 }, { week: "W27", value: 64 }, { week: "W28", value: 68 }]
  },
  {
    id: "pmo-banca-ext-002",
    name: "Embedded Insurance for Digital Banking",
    bu: "Distribution",
    status: "amber" as const,
    budget: { spent: 0.3, total: 0.6, unit: `${cs()}m` },
    timeline: { elapsed: 3, total: 8, unit: "months" },
    deliverables: { completed: 3, total: 10 },
    risks: ["Partner digital banking API readiness", "PSD2/Open Banking compliance for embedded flows"],
    nextMilestone: "Embedded travel insurance API integration - Week 34",
    safe: {
      velocity: 38,
      predictability: 72,
      flowEfficiency: 58,
      currentPI: "PI 24.4",
      epicId: "EPIC-BA-504",
      epicName: "Embedded Insurance Distribution",
      epicProgress: 30,
      okr: { objective: "Launch 5 embedded insurance products in partner digital banking", keyResult: "Achieve 15% attachment rate on eligible banking transactions", progress: 25 },
      piTrend: [{ pi: "PI 24.3", velocity: 34, predictability: 66 }, { pi: "PI 24.4", velocity: 36, predictability: 69 }, { pi: "PI 25.1", velocity: 38, predictability: 72 }]
    },
    safeStage: "funnel" as const,
    aiSignals: [
      { type: "insight" as const, message: `European embedded insurance market projected to reach ${cs()}30B by 2028 — strategic opportunity for early positioning`, confidence: 78, dataSource: "Market research" }
    ],
    proactiveActions: [
      { id: "pa-ba-ext-002", action: "Engage partner digital banking team for API readiness assessment", impact: "Unblock integration timeline", urgency: "this-week" as const, type: "investigate" as const }
    ],
    trendData: [{ week: "W28", value: 22 }, { week: "W29", value: 26 }, { week: "W30", value: 30 }]
  },
  {
    id: "pmo-motor-ext-003",
    name: "Motor Reinsurance Optimization",
    bu: "Motor Insurance",
    status: "green" as const,
    budget: { spent: 0.3, total: 0.5, unit: `${cs()}m` },
    timeline: { elapsed: 6, total: 8, unit: "months" },
    deliverables: { completed: 8, total: 10 },
    risks: ["Reinsurer capacity constraints in European motor market"],
    nextMilestone: "Optimized reinsurance treaty finalization - Week 26",
    safe: {
      velocity: 58,
      predictability: 90,
      flowEfficiency: 82,
      currentPI: "PI 25.2",
      epicId: "EPIC-MOT-105",
      epicName: "Reinsurance Portfolio Optimization",
      epicProgress: 80,
      okr: { objective: "Reduce net retention volatility by 20%", keyResult: `Achieve ${cs()}15m annual reinsurance cost savings`, progress: 75 },
      piTrend: [{ pi: "PI 24.3", velocity: 50, predictability: 84 }, { pi: "PI 24.4", velocity: 53, predictability: 86 }, { pi: "PI 25.1", velocity: 55, predictability: 88 }, { pi: "PI 25.2", velocity: 58, predictability: 90 }]
    },
    safeStage: "done" as const,
    aiSignals: [
      { type: "insight" as const, message: `Optimized treaty structure delivering ${cs()}12m savings — on track to exceed ${cs()}15m target`, confidence: 93, dataSource: "Reinsurance analytics" }
    ],
    proactiveActions: [
      { id: "pa-mot-ext-003", action: "Document reinsurance optimization methodology for Non-Motor application", impact: "Extend savings model to property lines", urgency: "this-month" as const, type: "accelerate" as const }
    ],
    trendData: [{ week: "W22", value: 70 }, { week: "W23", value: 74 }, { week: "W24", value: 78 }, { week: "W25", value: 82 }, { week: "W26", value: 85 }]
  },
  {
    id: "pmo-nonmotor-ext-003",
    name: "Regulatory Internal Model Enhancement",
    bu: "Non-Motor Insurance",
    status: "amber" as const,
    budget: { spent: 1.2, total: 1.8, unit: `${cs()}m` },
    timeline: { elapsed: 8, total: 14, unit: "months" },
    deliverables: { completed: 7, total: 16 },
    risks: ["Regulatory internal model approval timeline", "Correlation assumptions for multi-peril scenarios"],
    nextMilestone: "Internal model submission to regulator - Week 36",
    safe: {
      velocity: 40,
      predictability: 73,
      flowEfficiency: 60,
      currentPI: "PI 24.4",
      epicId: "EPIC-NM-205",
      epicName: "Regulatory Capital Optimization",
      epicProgress: 44,
      okr: { objective: "Achieve regulatory approval for enhanced internal model", keyResult: "Reduce SCR by 8% through improved risk calibration", progress: 38 },
      piTrend: [{ pi: "PI 24.1", velocity: 34, predictability: 66 }, { pi: "PI 24.2", velocity: 36, predictability: 68 }, { pi: "PI 24.3", velocity: 38, predictability: 70 }, { pi: "PI 24.4", velocity: 40, predictability: 73 }]
    },
    safeStage: "analyzing" as const,
    aiSignals: [
      { type: "warning" as const, message: "Regulator requesting additional documentation on Nat Cat correlation assumptions — 4-week delay risk", confidence: 84, dataSource: "Regulatory tracker" }
    ],
    proactiveActions: [
      { id: "pa-nm-ext-003", action: "Assign dedicated actuarial team for regulatory documentation requirements", impact: "Prevent 4-week regulatory delay", urgency: "immediate" as const, type: "escalate" as const }
    ],
    trendData: [{ week: "W26", value: 36 }, { week: "W27", value: 38 }, { week: "W28", value: 40 }, { week: "W29", value: 42 }, { week: "W30", value: 44 }]
  }
];

export const PROJECT_KPIS: Record<string, ProjectKPI[]> = {
  "pmo-motor-001": [
    { id: "kpi-mot-001-1", name: "ML Pricing Accuracy (Gini)", value: 0.42, target: 0.48, unit: "coefficient", weight: 0.35, trend: "up", lastUpdated: new Date() },
    { id: "kpi-mot-001-2", name: "Motor Combined Ratio", value: 95.2, target: 93.0, unit: "%", weight: 0.30, trend: "down", lastUpdated: new Date() },
    { id: "kpi-mot-001-3", name: "Claims Frequency Reduction", value: 8, target: 12, unit: "% reduction", weight: 0.20, trend: "up", lastUpdated: new Date() },
    { id: "kpi-mot-001-4", name: "MTPL Portfolio Coverage", value: 68, target: 100, unit: "%", weight: 0.15, trend: "up", lastUpdated: new Date() }
  ],
  "pmo-nonmotor-001": [
    { id: "kpi-nm-001-1", name: "Nat Cat Model Accuracy", value: 72, target: 95, unit: "%", weight: 0.35, trend: "down", lastUpdated: new Date() },
    { id: "kpi-nm-001-2", name: "Damage Assessment Automation", value: 62, target: 85, unit: "%", weight: 0.25, trend: "up", lastUpdated: new Date() },
    { id: "kpi-nm-001-3", name: "Exposure Coverage (High-Risk Flood Zone)", value: 55, target: 90, unit: "%", weight: 0.25, trend: "up", lastUpdated: new Date() },
    { id: "kpi-nm-001-4", name: "Reinsurance Alignment", value: 45, target: 80, unit: "%", weight: 0.15, trend: "up", lastUpdated: new Date() }
  ],
  "pmo-health-001": [
    { id: "kpi-hi-001-1", name: "Active Platform Users", value: 280000, target: 500000, unit: "users", weight: 0.30, trend: "up", lastUpdated: new Date() },
    { id: "kpi-hi-001-2", name: "Provider Integration", value: 1200, target: 2000, unit: "providers", weight: 0.30, trend: "up", lastUpdated: new Date() },
    { id: "kpi-hi-001-3", name: "Claims Frequency Reduction", value: 16, target: 22, unit: "% reduction", weight: 0.25, trend: "up", lastUpdated: new Date() },
    { id: "kpi-hi-001-4", name: "Member Satisfaction (NPS)", value: 42, target: 55, unit: "NPS", weight: 0.15, trend: "up", lastUpdated: new Date() }
  ],
  "pmo-agency-001": [
    { id: "kpi-an-001-1", name: "CRM Adoption Rate", value: 58, target: 85, unit: "%", weight: 0.35, trend: "up", lastUpdated: new Date() },
    { id: "kpi-an-001-2", name: "Policy Issuance Time", value: 22, target: 11, unit: "minutes", weight: 0.25, trend: "down", lastUpdated: new Date() },
    { id: "kpi-an-001-3", name: "Cross-Sell Rate", value: 1.4, target: 2.0, unit: "products/customer", weight: 0.25, trend: "up", lastUpdated: new Date() },
    { id: "kpi-an-001-4", name: "Agent Satisfaction (NPS)", value: 38, target: 60, unit: "NPS", weight: 0.15, trend: "up", lastUpdated: new Date() }
  ],
  "pmo-banca-001": [
    { id: "kpi-ba-001-1", name: "Partner Branch Onboarding", value: 380, target: 1500, unit: "branches", weight: 0.30, trend: "up", lastUpdated: new Date() },
    { id: "kpi-ba-001-2", name: "Non-Life GWP via Distribution", value: 180, target: 500, unit: `${cs()}m`, weight: 0.30, trend: "up", lastUpdated: new Date() },
    { id: "kpi-ba-001-3", name: "Platform Usability (NPS)", value: 52, target: 75, unit: "NPS", weight: 0.20, trend: "up", lastUpdated: new Date() },
    { id: "kpi-ba-001-4", name: "Branch Staff Training Completion", value: 45, target: 90, unit: "%", weight: 0.20, trend: "up", lastUpdated: new Date() }
  ]
};

export const OKRS: OKR[] = [
  {
    id: "okr-001",
    objective: "Achieve Motor Portfolio Profitability Target",
    keyResults: [
      { id: "kr-001-1", description: "Reduce Motor Combined Ratio to 93%", progress: 68, target: 100, unit: "%", contributingKPIs: ["kpi-mot-001-2", "kpi-mot-001-3"], calculationMethod: "Weighted average of CoR improvement and claims frequency reduction" },
      { id: "kr-001-2", description: "Deploy ML pricing to 100% of MTPL portfolio", progress: 68, target: 100, unit: "%", contributingKPIs: ["kpi-mot-001-4"], calculationMethod: "Current MTPL coverage / target coverage * 100" },
      { id: "kr-001-3", description: "Achieve 0.48 Gini coefficient in pricing accuracy", progress: 88, target: 100, unit: "%", contributingKPIs: ["kpi-mot-001-1"], calculationMethod: "Current Gini / target Gini * 100" }
    ],
    overallProgress: 75,
    strategicPriority: "critical",
    owner: "Marco Bianchi",
    buAlignment: ["Motor Insurance"]
  },
  {
    id: "okr-002",
    objective: "Strengthen Non-Motor Risk Intelligence",
    keyResults: [
      { id: "kr-002-1", description: "Recalibrate Nat Cat models to ±5% accuracy", progress: 56, target: 100, unit: "%", contributingKPIs: ["kpi-nm-001-1"], calculationMethod: "Model accuracy improvement / target * 100" },
      { id: "kr-002-2", description: "Achieve 85% automated damage assessment accuracy", progress: 73, target: 100, unit: "%", contributingKPIs: ["kpi-nm-001-2"], calculationMethod: "Current automation / target automation * 100" },
      { id: "kr-002-3", description: "Complete high-risk flood zone exposure mapping to 90%", progress: 61, target: 100, unit: "%", contributingKPIs: ["kpi-nm-001-3"], calculationMethod: "Coverage achieved / target coverage * 100" }
    ],
    overallProgress: 63,
    strategicPriority: "critical",
    owner: "Technical Director",
    buAlignment: ["Non-Motor Insurance"]
  },
  {
    id: "okr-003",
    objective: "Scale Digital Health Ecosystem",
    keyResults: [
      { id: "kr-003-1", description: "Achieve 500,000 active health platform users", progress: 56, target: 100, unit: "%", contributingKPIs: ["kpi-hi-001-1"], calculationMethod: "Current users / target users * 100" },
      { id: "kr-003-2", description: "Integrate 2,000 healthcare providers", progress: 60, target: 100, unit: "%", contributingKPIs: ["kpi-hi-001-2"], calculationMethod: "Current providers / target providers * 100" },
      { id: "kr-003-3", description: "Reduce health claims frequency by 22%", progress: 73, target: 100, unit: "%", contributingKPIs: ["kpi-hi-001-3"], calculationMethod: "Frequency reduction achieved / target * 100" }
    ],
    overallProgress: 63,
    strategicPriority: "high",
    owner: "Health Division CEO",
    buAlignment: ["Health Insurance"]
  },
  {
    id: "okr-004",
    objective: "Transform Distribution Network Performance",
    keyResults: [
      { id: "kr-004-1", description: "Achieve 85% agency CRM adoption", progress: 68, target: 100, unit: "%", contributingKPIs: ["kpi-an-001-1"], calculationMethod: "Current adoption / target adoption * 100" },
      { id: "kr-004-2", description: "Reduce policy issuance time by 50%", progress: 50, target: 100, unit: "%", contributingKPIs: ["kpi-an-001-2"], calculationMethod: "Time improvement towards target" },
      { id: "kr-004-3", description: "Increase cross-sell ratio to 2.0 products/customer", progress: 70, target: 100, unit: "%", contributingKPIs: ["kpi-an-001-3"], calculationMethod: "Current ratio / target ratio * 100" }
    ],
    overallProgress: 63,
    strategicPriority: "high",
    owner: "Distribution Director",
    buAlignment: ["Agency Network"]
  },
  {
    id: "okr-005",
    objective: `Scale Partner Distribution to ${cs()}500m Non-Life GWP`,
    keyResults: [
      { id: "kr-005-1", description: "Onboard 1,500 partner branches on platform", progress: 25, target: 100, unit: "%", contributingKPIs: ["kpi-ba-001-1"], calculationMethod: "Branches onboarded / target branches * 100" },
      { id: "kr-005-2", description: `Achieve ${cs()}500m Non-Life GWP via distribution`, progress: 36, target: 100, unit: "%", contributingKPIs: ["kpi-ba-001-2"], calculationMethod: "Current GWP / target GWP * 100" },
      { id: "kr-005-3", description: "Reach 75+ branch staff platform NPS", progress: 69, target: 100, unit: "%", contributingKPIs: ["kpi-ba-001-3"], calculationMethod: "Current NPS / target NPS * 100" }
    ],
    overallProgress: 43,
    strategicPriority: "critical",
    owner: "Distribution Director",
    buAlignment: ["Distribution"]
  }
];

export function calculateVROMetricsFromProjects(): VROAggregatedMetric[] {
  const allProjects = EXPANDED_PMO_PROJECTS;
  const allActiveProjects = allProjects.filter(p => p.safeStage !== 'done');
  
  const avgPredictability = Math.round(
    allActiveProjects.reduce((sum, p) => sum + p.safe.predictability, 0) / allActiveProjects.length
  );
  
  const avgVelocity = Math.round(
    allActiveProjects.reduce((sum, p) => sum + p.safe.velocity, 0) / allActiveProjects.length
  );
  
  const onTrackCount = allProjects.filter(p => p.status === 'green').length;
  const deliverySuccessRate = Math.round((onTrackCount / allProjects.length) * 100);
  
  const tracedROI = getTracedVROROI();
  const okrProgress = Math.round(OKRS.reduce((sum, okr) => sum + calculateOKRProgress(okr), 0) / OKRS.length);

  return [
    {
      id: "vro-metric-001",
      name: "Strategic ROI",
      currentValue: tracedROI.roi,
      targetValue: 85,
      unit: "%",
      sourceOKRs: OKRS.map(o => o.id),
      calculationFormula: "Weighted average of OKR progress (Critical: 1.5x, High: 1x, Medium: 0.5x)",
      breakdown: tracedROI.breakdown.map(b => ({
        source: b.objective,
        contribution: Math.round(b.weight * 100 / tracedROI.breakdown.reduce((s, x) => s + x.weight, 0)),
        value: b.progress
      })),
      lastUpdated: new Date()
    },
    {
      id: "vro-metric-002",
      name: "Delivery Predictability",
      currentValue: avgPredictability,
      targetValue: 90,
      unit: "%",
      sourceOKRs: ["okr-001", "okr-002", "okr-003", "okr-004", "okr-005"],
      calculationFormula: "Average SAFe Predictability across all active projects",
      breakdown: [
        { source: "Green Projects", contribution: 65, value: Math.round(allProjects.filter(p => p.status === 'green').reduce((s, p) => s + p.safe.predictability, 0) / allProjects.filter(p => p.status === 'green').length) || 0 },
        { source: "Amber Projects", contribution: 25, value: Math.round(allProjects.filter(p => p.status === 'amber').reduce((s, p) => s + p.safe.predictability, 0) / allProjects.filter(p => p.status === 'amber').length) || 0 },
        { source: "Red Projects", contribution: 10, value: Math.round(allProjects.filter(p => p.status === 'red').reduce((s, p) => s + p.safe.predictability, 0) / allProjects.filter(p => p.status === 'red').length) || 0 }
      ],
      lastUpdated: new Date()
    },
    {
      id: "vro-metric-003",
      name: "OKR Achievement",
      currentValue: okrProgress,
      targetValue: 80,
      unit: "%",
      sourceOKRs: OKRS.map(o => o.id),
      calculationFormula: "Average calculated progress across all strategic OKRs (derived from KR → KPI data)",
      breakdown: OKRS.map(okr => ({
        source: okr.objective.substring(0, 30) + "...",
        contribution: Math.round(100 / OKRS.length),
        value: calculateOKRProgress(okr)
      })),
      lastUpdated: new Date()
    },
    {
      id: "vro-metric-004",
      name: "Delivery Success Rate",
      currentValue: deliverySuccessRate,
      targetValue: 85,
      unit: "%",
      sourceOKRs: OKRS.map(o => o.id),
      calculationFormula: "(Projects On Track / Total Projects) × 100",
      breakdown: [
        { source: "Green (On Track)", contribution: onTrackCount, value: onTrackCount },
        { source: "Amber (At Risk)", contribution: allProjects.filter(p => p.status === 'amber').length, value: allProjects.filter(p => p.status === 'amber').length },
        { source: "Red (Critical)", contribution: allProjects.filter(p => p.status === 'red').length, value: allProjects.filter(p => p.status === 'red').length }
      ],
      lastUpdated: new Date()
    },
    {
      id: "vro-metric-005",
      name: "Portfolio Velocity",
      currentValue: avgVelocity,
      targetValue: 55,
      unit: "pts",
      sourceOKRs: ["okr-004"],
      calculationFormula: "Average SAFe velocity across all active projects",
      breakdown: GROUP_FUNCTIONS.slice(0, 5).map(fn => ({
        source: fn,
        contribution: 20,
        value: Math.round(allProjects.filter(p => p.bu === fn).reduce((s, p) => s + p.safe.velocity, 0) / Math.max(1, allProjects.filter(p => p.bu === fn).length))
      })),
      lastUpdated: new Date()
    }
  ];
}

export function getProjectsByStageAndFunction(): Record<SAFePortfolioStage, Record<string, number>> {
  const result: Record<SAFePortfolioStage, Record<string, number>> = {
    'funnel': {},
    'reviewing': {},
    'analyzing': {},
    'portfolio-backlog': {},
    'implementing': {},
    'done': {}
  };
  
  EXPANDED_PMO_PROJECTS.forEach(project => {
    if (!result[project.safeStage][project.bu]) {
      result[project.safeStage][project.bu] = 0;
    }
    result[project.safeStage][project.bu]++;
  });
  
  return result;
}

export function getStageCounts(): Record<SAFePortfolioStage, number> {
  const counts: Record<SAFePortfolioStage, number> = {
    'funnel': 0,
    'reviewing': 0,
    'analyzing': 0,
    'portfolio-backlog': 0,
    'implementing': 0,
    'done': 0
  };
  
  const allProjects = EXPANDED_PMO_PROJECTS;
  allProjects.forEach(project => {
    if (counts[project.safeStage] !== undefined) {
      counts[project.safeStage]++;
    }
  });
  
  return counts;
}

export function getGroupFunctionCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  
  EXPANDED_PMO_PROJECTS.forEach(project => {
    if (!counts[project.bu]) {
      counts[project.bu] = 0;
    }
    counts[project.bu]++;
  });
  
  return counts;
}

export interface PMOOverviewMetrics {
  activeProjects: number;
  onTrack: number;
  atRisk: number;
  critical: number;
  safeStages: number;
  totalBudget: number;
  totalSpent: number;
  avgPredictability: number;
  avgVelocity: number;
}

export interface PMOMetricWithProjects {
  count: number;
  total: number;
  projectIds: string[];
  projects: typeof EXPANDED_PMO_PROJECTS;
}

export interface PMOMetricsDetailed {
  activeProjects: PMOMetricWithProjects;
  onTrack: PMOMetricWithProjects;
  atRisk: PMOMetricWithProjects;
  critical: PMOMetricWithProjects;
  implementing: PMOMetricWithProjects;
  funnel: PMOMetricWithProjects;
  reviewing: PMOMetricWithProjects;
  analyzing: PMOMetricWithProjects;
  portfolioBacklog: PMOMetricWithProjects;
  done: PMOMetricWithProjects;
  totalBudget: number;
  totalSpent: number;
  avgPredictability: number;
  avgVelocity: number;
}

export function getPMOMetricsDetailed(): PMOMetricsDetailed {
  const allProjects = EXPANDED_PMO_PROJECTS;
  
  const onTrackProjects = allProjects.filter(p => p.status === 'green');
  const atRiskProjects = allProjects.filter(p => p.status === 'amber');
  const criticalProjects = allProjects.filter(p => p.status === 'red');
  const implementingProjects = allProjects.filter(p => p.safeStage === 'implementing');
  const funnelProjects = allProjects.filter(p => p.safeStage === 'funnel');
  const reviewingProjects = allProjects.filter(p => p.safeStage === 'reviewing');
  const analyzingProjects = allProjects.filter(p => p.safeStage === 'analyzing');
  const portfolioBacklogProjects = allProjects.filter(p => p.safeStage === 'portfolio-backlog');
  const doneProjects = allProjects.filter(p => p.safeStage === 'done');
  
  const totalBudget = allProjects.reduce((sum, p) => sum + p.budget.total, 0);
  const totalSpent = allProjects.reduce((sum, p) => sum + p.budget.spent, 0);
  
  const avgPredictability = Math.round(
    allProjects.reduce((sum, p) => sum + p.safe.predictability, 0) / allProjects.length
  );
  
  const avgVelocity = Math.round(
    allProjects.reduce((sum, p) => sum + p.safe.velocity, 0) / allProjects.length
  );
  
  return {
    activeProjects: {
      count: allProjects.length,
      total: allProjects.length,
      projectIds: allProjects.map(p => p.id),
      projects: allProjects
    },
    onTrack: {
      count: onTrackProjects.length,
      total: allProjects.length,
      projectIds: onTrackProjects.map(p => p.id),
      projects: onTrackProjects
    },
    atRisk: {
      count: atRiskProjects.length,
      total: allProjects.length,
      projectIds: atRiskProjects.map(p => p.id),
      projects: atRiskProjects
    },
    critical: {
      count: criticalProjects.length,
      total: allProjects.length,
      projectIds: criticalProjects.map(p => p.id),
      projects: criticalProjects
    },
    implementing: {
      count: implementingProjects.length,
      total: allProjects.length,
      projectIds: implementingProjects.map(p => p.id),
      projects: implementingProjects
    },
    funnel: {
      count: funnelProjects.length,
      total: allProjects.length,
      projectIds: funnelProjects.map(p => p.id),
      projects: funnelProjects
    },
    reviewing: {
      count: reviewingProjects.length,
      total: allProjects.length,
      projectIds: reviewingProjects.map(p => p.id),
      projects: reviewingProjects
    },
    analyzing: {
      count: analyzingProjects.length,
      total: allProjects.length,
      projectIds: analyzingProjects.map(p => p.id),
      projects: analyzingProjects
    },
    portfolioBacklog: {
      count: portfolioBacklogProjects.length,
      total: allProjects.length,
      projectIds: portfolioBacklogProjects.map(p => p.id),
      projects: portfolioBacklogProjects
    },
    done: {
      count: doneProjects.length,
      total: allProjects.length,
      projectIds: doneProjects.map(p => p.id),
      projects: doneProjects
    },
    totalBudget,
    totalSpent,
    avgPredictability,
    avgVelocity
  };
}

export function getProjectsByMetricId(metricId: string): typeof EXPANDED_PMO_PROJECTS {
  const allProjects = EXPANDED_PMO_PROJECTS;
  
  switch (metricId) {
    case 'active-projects':
    case 'all-projects':
      return allProjects;
    case 'on-track':
    case 'onTrack':
      return allProjects.filter(p => p.status === 'green');
    case 'at-risk':
    case 'atRisk':
      return allProjects.filter(p => p.status === 'amber');
    case 'critical':
      return allProjects.filter(p => p.status === 'red');
    case 'implementing':
    case 'wip-items':
      return allProjects.filter(p => p.safeStage === 'implementing');
    case 'funnel':
      return allProjects.filter(p => p.safeStage === 'funnel');
    case 'reviewing':
      return allProjects.filter(p => p.safeStage === 'reviewing');
    case 'analyzing':
      return allProjects.filter(p => p.safeStage === 'analyzing');
    case 'portfolio-backlog':
      return allProjects.filter(p => p.safeStage === 'portfolio-backlog');
    case 'done':
      return allProjects.filter(p => p.safeStage === 'done');
    default:
      return [];
  }
}

export function getPMOOverviewMetrics(): PMOOverviewMetrics {
  const allProjects = EXPANDED_PMO_PROJECTS;
  const onTrack = allProjects.filter(p => p.status === 'green').length;
  const atRisk = allProjects.filter(p => p.status === 'amber').length;
  const critical = allProjects.filter(p => p.status === 'red').length;
  
  const totalBudget = allProjects.reduce((sum, p) => sum + p.budget.total, 0);
  const totalSpent = allProjects.reduce((sum, p) => sum + p.budget.spent, 0);
  
  const avgPredictability = Math.round(
    allProjects.reduce((sum, p) => sum + p.safe.predictability, 0) / allProjects.length
  );
  
  const avgVelocity = Math.round(
    allProjects.reduce((sum, p) => sum + p.safe.velocity, 0) / allProjects.length
  );
  
  return {
    activeProjects: allProjects.length,
    onTrack,
    atRisk,
    critical,
    safeStages: 6,
    totalBudget,
    totalSpent,
    avgPredictability,
    avgVelocity
  };
}

export function calculateKeyResultProgress(kpiIds: string[]): number {
  let totalProgress = 0;
  let totalWeight = 0;
  
  kpiIds.forEach(kpiId => {
    for (const projectId in PROJECT_KPIS) {
      const kpi = PROJECT_KPIS[projectId]?.find(k => k.id === kpiId);
      if (kpi) {
        const progress = Math.min(100, (kpi.value / kpi.target) * 100);
        totalProgress += progress * kpi.weight;
        totalWeight += kpi.weight;
        break;
      }
    }
  });
  
  return totalWeight > 0 ? Math.round(totalProgress / totalWeight) : 0;
}

export function calculateOKRProgress(okr: OKR): number {
  if (okr.keyResults.length === 0) return 0;
  
  const totalProgress = okr.keyResults.reduce((sum, kr) => {
    const calculatedProgress = calculateKeyResultProgress(kr.contributingKPIs);
    return sum + (calculatedProgress > 0 ? calculatedProgress : kr.progress);
  }, 0);
  
  return Math.round(totalProgress / okr.keyResults.length);
}

export function getTracedVROROI(): { 
  roi: number; 
  breakdown: { okrId: string; objective: string; progress: number; weight: number; contribution: number }[] 
} {
  const okrBreakdown = OKRS.map(okr => {
    const calculatedProgress = calculateOKRProgress(okr);
    const weight = okr.strategicPriority === 'critical' ? 1.5 : okr.strategicPriority === 'high' ? 1.0 : 0.5;
    return {
      okrId: okr.id,
      objective: okr.objective,
      progress: calculatedProgress,
      weight,
      contribution: calculatedProgress * weight
    };
  });
  
  const totalWeight = okrBreakdown.reduce((sum, o) => sum + o.weight, 0);
  const weightedROI = Math.round(okrBreakdown.reduce((sum, o) => sum + o.contribution, 0) / totalWeight);
  
  return {
    roi: weightedROI,
    breakdown: okrBreakdown
  };
}

export interface TraceableMetricBreakdown {
  level: 'okr' | 'kr' | 'kpi' | 'project';
  id: string;
  name: string;
  value: number;
  contribution: number;
  children?: TraceableMetricBreakdown[];
}

export function getFullTraceabilityChain(okrId: string): TraceableMetricBreakdown | null {
  const okr = OKRS.find(o => o.id === okrId);
  if (!okr) return null;
  
  const krChildren: TraceableMetricBreakdown[] = okr.keyResults.map(kr => {
    const kpiChildren: TraceableMetricBreakdown[] = kr.contributingKPIs.map(kpiId => {
      let foundKPI: ProjectKPI | null = null;
      let foundProjectId = '';
      
      for (const projectId in PROJECT_KPIS) {
        const kpi = PROJECT_KPIS[projectId]?.find(k => k.id === kpiId);
        if (kpi) {
          foundKPI = kpi;
          foundProjectId = projectId;
          break;
        }
      }
      
      if (!foundKPI) return null;
      
      const project = EXPANDED_PMO_PROJECTS.find(p => p.id === foundProjectId);
      
      return {
        level: 'kpi' as const,
        id: kpiId,
        name: foundKPI.name,
        value: foundKPI.value,
        contribution: Math.min(100, (foundKPI.value / foundKPI.target) * 100),
        children: project ? [{
          level: 'project' as const,
          id: project.id,
          name: project.name,
          value: project.safe.epicProgress,
          contribution: project.status === 'green' ? 100 : project.status === 'amber' ? 60 : 30
        }] : undefined
      };
    }).filter(Boolean) as TraceableMetricBreakdown[];
    
    return {
      level: 'kr' as const,
      id: kr.id,
      name: kr.description,
      value: calculateKeyResultProgress(kr.contributingKPIs) || kr.progress,
      contribution: kr.progress,
      children: kpiChildren
    };
  });
  
  return {
    level: 'okr' as const,
    id: okr.id,
    name: okr.objective,
    value: calculateOKRProgress(okr),
    contribution: okr.overallProgress,
    children: krChildren
  };
}
