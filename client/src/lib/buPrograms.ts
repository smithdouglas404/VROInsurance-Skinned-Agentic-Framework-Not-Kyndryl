// ============================================================================
// UNIPOL ASSICURAZIONI BUSINESS UNIT PROGRAMS - PMO vs VRO DIFFERENTIATION
// Source: Unipol Consolidated Interim Financial Report H1 2025, Risk Management Supplement, Climate Report
// ============================================================================

// PMO = Traditional Project Management: timelines, budgets, deliverables
// VRO = Value Realization Office: outcomes, ROI, strategic impact, predictions

export interface ProactiveAction {
  id: string;
  action: string;
  impact: string;
  urgency: "immediate" | "this-week" | "this-month";
  type: "mitigate" | "accelerate" | "investigate" | "escalate";
  isAutonomous?: boolean;
}

export interface AISignal {
  type: "warning" | "opportunity" | "insight" | "prediction";
  message: string;
  confidence: number; // 0-100
  dataSource: string;
}

export interface TrendPoint {
  week: string;
  value: number;
}

export interface SAFeMetrics {
  velocity: number;
  predictability: number; // 0-100%
  flowEfficiency: number; // 0-100%
  currentPI: string;
  epicId: string;
  epicName: string;
  epicProgress: number; // 0-100%
  okr?: { objective: string; keyResult: string; progress: number };
  piTrend: { pi: string; velocity: number; predictability: number }[];
  // Full SAFe context from database
  portfolio?: {
    id: string;
    name: string;
    strategicTheme?: string;
    lpmCadence?: string;
    budgetTotal?: string;
    budgetAllocated?: string;
  };
  valueStream?: {
    id: string;
    name: string;
    type?: string;
    owner?: string;
    flowEfficiency?: string;
    leadTime?: string;
  };
  art?: {
    id: string;
    name: string;
    releaseTrainEngineer?: string;
    productManager?: string;
    systemArchitect?: string;
    piCadence?: string;
    teamCount?: string;
    velocity?: string;
    predictability?: string;
  };
  team?: {
    id: string;
    name: string;
    type?: string;
    scrumMaster?: string;
    productOwner?: string;
    techLead?: string;
    memberCount?: string;
    capacity?: string;
    velocity?: string;
  };
  programIncrement?: {
    id: string;
    name: string;
    piNumber?: string;
    startDate?: string;
    endDate?: string;
    status?: string;
    committedPoints?: string;
    deliveredPoints?: string;
    predictability?: string;
  };
}

// SAFe 6.0 Portfolio Stages
export type SAFePortfolioStage = "funnel" | "reviewing" | "analyzing" | "portfolio-backlog" | "implementing" | "done";

export interface PMOProject {
  id: string;
  name: string;
  bu: string;
  status: "green" | "amber" | "red";
  budget: { spent: number; total: number; unit: string };
  timeline: { elapsed: number; total: number; unit: string };
  deliverables: { completed: number; total: number };
  scope?: { delivered: number; total: number; unit: string };
  milestones?: { name: string; date: string; status: string }[];
  risks: string[];
  nextMilestone: string;
  // SAFe 6.0 Metrics
  safe: SAFeMetrics;
  // SAFe 6.0 Portfolio Stage
  safeStage: SAFePortfolioStage;
  // AI Enhancement fields
  aiSignals: AISignal[];
  proactiveActions: ProactiveAction[];
  trendData: TrendPoint[];
}

export interface VROProgram {
  id: string;
  name: string;
  bu: string;
  valueStatus: "accelerating" | "on-track" | "at-risk" | "blocked";
  expectedROI: string;
  roiValue: number; // in millions
  valueRealized: number; // in millions
  strategicAlignment: number; // 0-100%
  aiInsight: string;
  prediction: string;
  keyOutcomes: { outcome: string; progress: number; target: number; unit: string }[];
  collaborators: string[];
  riskMitigation: string;
  // SAFe 6.0 Metrics
  safe: SAFeMetrics;
  // AI Enhancement fields
  aiSignals: AISignal[];
  proactiveActions: ProactiveAction[];
  trendData: TrendPoint[];
}

// ============================================================================
// PMO VIEW - Traditional delivery tracking (What the CFO doesn't want)
// ============================================================================

export const pmoProjects: PMOProject[] = [
  {
    id: "pmo-motor-001",
    name: "Motor ML Pricing Engine",
    bu: "Motor Insurance",
    status: "amber",
    budget: { spent: 1.9, total: 2.8, unit: "€m" },
    timeline: { elapsed: 8, total: 12, unit: "months" },
    deliverables: { completed: 7, total: 14 },
    risks: ["IVASS regulatory timeline uncertainty for ML-based pricing", "Telematics data quality below 90% threshold", "Legacy tariff engine decommissioning complexity"],
    nextMilestone: "MTPL ML model UAT sign-off - Week 36",
    safe: {
      velocity: 46,
      predictability: 79,
      flowEfficiency: 66,
      currentPI: "PI 25.1",
      epicId: "EPIC-MOT-101",
      epicName: "Motor Pricing Transformation",
      epicProgress: 52,
      okr: { objective: "Achieve 95% Motor CoR", keyResult: "Deploy ML pricing to 100% of MTPL portfolio", progress: 46 },
      piTrend: [{ pi: "PI 24.2", velocity: 38, predictability: 72 }, { pi: "PI 24.3", velocity: 41, predictability: 75 }, { pi: "PI 24.4", velocity: 44, predictability: 77 }, { pi: "PI 25.1", velocity: 46, predictability: 79 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "warning", message: "IVASS consultation paper on ML pricing due Q2 — may require model explainability documentation before go-live", confidence: 84, dataSource: "Regulatory intelligence" },
      { type: "opportunity", message: "Telematics data enrichment could improve loss-ratio prediction accuracy by 8%", confidence: 78, dataSource: "Data science analytics" },
      { type: "insight", message: "Competitor Generali deploying similar ML engine — first-mover advantage window closing", confidence: 72, dataSource: "Market intelligence" }
    ],
    proactiveActions: [
      { id: "pa-001", action: "Prepare IVASS model explainability documentation in parallel with development", impact: "Avoid 3-month regulatory delay", urgency: "immediate", type: "mitigate" },
      { id: "pa-002", action: "Escalate telematics data quality remediation to IT infrastructure team", impact: "Unlock 8% accuracy improvement", urgency: "this-week", type: "escalate" },
      { id: "pa-003", action: "Commission competitive pricing benchmark vs Generali ML engine", impact: "Validate pricing competitiveness", urgency: "this-month", type: "investigate" }
    ],
    trendData: [{ week: "W30", value: 38 }, { week: "W31", value: 41 }, { week: "W32", value: 44 }, { week: "W33", value: 46 }, { week: "W34", value: 48 }]
  },
  {
    id: "pmo-motor-002",
    name: "Telematics Platform Rollout",
    bu: "Motor Insurance",
    status: "green",
    budget: { spent: 0.8, total: 1.2, unit: "€m" },
    timeline: { elapsed: 5, total: 9, unit: "months" },
    deliverables: { completed: 7, total: 10 },
    risks: ["OBD-II device supplier lead time for scaled deployment", "Mobile app store approval delays for companion app"],
    nextMilestone: "IoT device pilot launch with 10,000 policies - Week 28",
    safe: {
      velocity: 54,
      predictability: 91,
      flowEfficiency: 79,
      currentPI: "PI 25.2",
      epicId: "EPIC-MOT-102",
      epicName: "Connected Insurance IoT",
      epicProgress: 70,
      okr: { objective: "Achieve 200,000 connected policies", keyResult: "Reduce claims frequency 12% for telematics policyholders", progress: 63 },
      piTrend: [{ pi: "PI 24.2", velocity: 45, predictability: 84 }, { pi: "PI 24.3", velocity: 48, predictability: 87 }, { pi: "PI 24.4", velocity: 51, predictability: 89 }, { pi: "PI 25.2", velocity: 54, predictability: 91 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "insight", message: "Early pilot data shows 15% fewer claims among telematics users — exceeding 12% target", confidence: 92, dataSource: "Claims analytics" },
      { type: "opportunity", message: "UBI pricing model could attract younger demographic segment with 25% premium discount", confidence: 81, dataSource: "Actuarial modeling" }
    ],
    proactiveActions: [
      { id: "pa-004", action: "Expand pilot to 25,000 policies ahead of schedule based on positive claims data", impact: "Accelerate value realization by 2 months", urgency: "this-week", type: "accelerate" },
      { id: "pa-005", action: "Negotiate volume discount with OBD-II device supplier for scaled rollout", impact: "€0.3m device cost savings", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W22", value: 58 }, { week: "W23", value: 63 }, { week: "W24", value: 68 }, { week: "W25", value: 72 }, { week: "W26", value: 76 }]
  },
  {
    id: "pmo-nonmotor-001",
    name: "Nat Cat Model Recalibration",
    bu: "Non-Motor Insurance",
    status: "red",
    budget: { spent: 3.8, total: 3.5, unit: "€m" },
    timeline: { elapsed: 14, total: 16, unit: "months" },
    deliverables: { completed: 10, total: 18 },
    risks: ["Post-2023 Emilia-Romagna flood data calibration incomplete", "Reinsurance treaty renegotiation pending new model outputs", "Vendor dependency on catastrophe model provider", "Budget overrun of €0.3m — projected to widen without scope control"],
    nextMilestone: "Catastrophe model validation with 2023 flood data - Week 32",
    safe: {
      velocity: 35,
      predictability: 62,
      flowEfficiency: 48,
      currentPI: "PI 24.4",
      epicId: "EPIC-NM-201",
      epicName: "Nat Cat Risk Intelligence",
      epicProgress: 38,
      okr: { objective: "Recalibrate Nat Cat models to ±5% accuracy", keyResult: "Achieve 85% automated damage assessment accuracy", progress: 32 },
      piTrend: [{ pi: "PI 24.1", velocity: 46, predictability: 78 }, { pi: "PI 24.2", velocity: 42, predictability: 72 }, { pi: "PI 24.3", velocity: 39, predictability: 67 }, { pi: "PI 24.4", velocity: 35, predictability: 62 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "warning", message: "Nat Cat exposure concentrated in Po Valley — €2.8B aggregate exposure without adequate model coverage", confidence: 93, dataSource: "Exposure analytics" },
      { type: "warning", message: "Model calibration drift detected — flood severity estimates 18% below observed 2023 losses", confidence: 88, dataSource: "Actuarial validation" },
      { type: "prediction", message: "Budget projected to overrun by additional €0.5m without immediate scope control", confidence: 91, dataSource: "Financial tracking" }
    ],
    proactiveActions: [
      { id: "pa-006", action: "Escalate to CUO — executive steering on Nat Cat model scope and budget", impact: "Contain further overrun", urgency: "immediate", type: "escalate" },
      { id: "pa-007", action: "Commission independent model validation using 2023 Emilia-Romagna flood data", impact: "Close 18% calibration gap", urgency: "immediate", type: "mitigate" },
      { id: "pa-008", action: "Identify alternative catastrophe model vendor for backup", impact: "Reduce single-vendor risk", urgency: "this-week", type: "investigate" }
    ],
    trendData: [{ week: "W28", value: 50 }, { week: "W29", value: 46 }, { week: "W30", value: 43 }, { week: "W31", value: 40 }, { week: "W32", value: 38 }]
  },
  {
    id: "pmo-nonmotor-002",
    name: "Non-Motor Product Design Platform",
    bu: "Non-Motor Insurance",
    status: "green",
    budget: { spent: 0.6, total: 0.9, unit: "€m" },
    timeline: { elapsed: 4, total: 10, unit: "months" },
    deliverables: { completed: 5, total: 12 },
    risks: ["Integration with legacy policy admin system", "Product configuration complexity for property/casualty lines"],
    nextMilestone: "Modular home insurance product launch - Week 30",
    safe: {
      velocity: 53,
      predictability: 87,
      flowEfficiency: 74,
      currentPI: "PI 25.1",
      epicId: "EPIC-NM-202",
      epicName: "Modular Product Factory",
      epicProgress: 42,
      okr: { objective: "Launch 12 new modular insurance products", keyResult: "Achieve 30% faster time-to-market for new products", progress: 40 },
      piTrend: [{ pi: "PI 24.2", velocity: 44, predictability: 79 }, { pi: "PI 24.3", velocity: 47, predictability: 82 }, { pi: "PI 24.4", velocity: 50, predictability: 85 }, { pi: "PI 25.1", velocity: 53, predictability: 87 }]
    },
    safeStage: "portfolio-backlog",
    aiSignals: [
      { type: "opportunity", message: "Parametric insurance products could capture €45m new market segment", confidence: 79, dataSource: "Market research" },
      { type: "insight", message: "API-first architecture enabling 40% faster product configuration than legacy", confidence: 91, dataSource: "Platform analytics" }
    ],
    proactiveActions: [
      { id: "pa-009", action: "Prioritize parametric Nat Cat product as first modular launch", impact: "€45m new revenue opportunity", urgency: "this-month", type: "accelerate" },
      { id: "pa-010", action: "Engage legacy system team for API integration sprint", impact: "Avoid 4-week delay", urgency: "this-week", type: "mitigate" }
    ],
    trendData: [{ week: "W20", value: 28 }, { week: "W21", value: 34 }, { week: "W22", value: 38 }, { week: "W23", value: 42 }, { week: "W24", value: 46 }]
  },
  {
    id: "pmo-health-001",
    name: "UniSalute Health Platform Expansion",
    bu: "Health Insurance",
    status: "green",
    budget: { spent: 1.1, total: 1.8, unit: "€m" },
    timeline: { elapsed: 6, total: 12, unit: "months" },
    deliverables: { completed: 7, total: 14 },
    risks: ["Healthcare provider network integration complexity", "GDPR health data processing compliance for expanded ecosystem"],
    nextMilestone: "Digital health ecosystem go-live with 1,500 providers - Week 34",
    safe: {
      velocity: 50,
      predictability: 86,
      flowEfficiency: 72,
      currentPI: "PI 25.1",
      epicId: "EPIC-HI-301",
      epicName: "UniSalute Digital Health Ecosystem",
      epicProgress: 52,
      okr: { objective: "Achieve 500,000 active health platform users", keyResult: "Integrate 2,000 healthcare providers on platform", progress: 48 },
      piTrend: [{ pi: "PI 24.2", velocity: 42, predictability: 78 }, { pi: "PI 24.3", velocity: 45, predictability: 81 }, { pi: "PI 24.4", velocity: 48, predictability: 84 }, { pi: "PI 25.1", velocity: 50, predictability: 86 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "insight", message: "Users engaging with wellness features show 22% lower claims frequency — value case strengthening", confidence: 88, dataSource: "Health analytics" },
      { type: "opportunity", message: "Telehealth feature demand spiking 35% — accelerate virtual care module for UniSalute", confidence: 82, dataSource: "User analytics" }
    ],
    proactiveActions: [
      { id: "pa-011", action: "Fast-track GDPR health data processing impact assessment for expanded platform", impact: "Avoid regulatory launch delay", urgency: "this-week", type: "mitigate" },
      { id: "pa-012", action: "Prioritize telehealth module in next PI to capture growing demand", impact: "Capture 35% demand spike", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W24", value: 40 }, { week: "W25", value: 45 }, { week: "W26", value: 50 }, { week: "W27", value: 54 }, { week: "W28", value: 58 }]
  },
  {
    id: "pmo-agency-001",
    name: "Agency CRM Modernization",
    bu: "Agency Network",
    status: "amber",
    budget: { spent: 1.5, total: 2.5, unit: "€m" },
    timeline: { elapsed: 8, total: 14, unit: "months" },
    deliverables: { completed: 8, total: 16 },
    risks: ["Agent adoption resistance to new CRM across 2,500 agencies", "Data migration from 12 legacy systems", "Training rollout logistics across distributed agency network"],
    nextMilestone: "CRM rollout to first 500 agencies - Week 32",
    safe: {
      velocity: 41,
      predictability: 73,
      flowEfficiency: 59,
      currentPI: "PI 24.4",
      epicId: "EPIC-AN-401",
      epicName: "Distribution Digital Backbone",
      epicProgress: 50,
      okr: { objective: "Achieve 85% agency CRM adoption", keyResult: "Reduce policy issuance time by 50%", progress: 45 },
      piTrend: [{ pi: "PI 24.1", velocity: 34, predictability: 66 }, { pi: "PI 24.2", velocity: 36, predictability: 69 }, { pi: "PI 24.3", velocity: 39, predictability: 71 }, { pi: "PI 24.4", velocity: 41, predictability: 73 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "warning", message: "Agent adoption survey: only 58% positive sentiment — change management acceleration needed", confidence: 89, dataSource: "Agent survey analytics" },
      { type: "insight", message: "Top-performing 20% of agencies already using mobile CRM features — create champion network", confidence: 85, dataSource: "Usage analytics" },
      { type: "prediction", message: "Data migration from legacy systems projected to take 6 weeks longer without additional ETL resources", confidence: 82, dataSource: "Migration analytics" }
    ],
    proactiveActions: [
      { id: "pa-013", action: "Launch agency champion program with top-performing agents as ambassadors", impact: "Increase adoption from 58% to 80%+", urgency: "immediate", type: "accelerate" },
      { id: "pa-014", action: "Request additional ETL development resources for data migration", impact: "Avoid 6-week delay", urgency: "this-week", type: "escalate" },
      { id: "pa-015", action: "Deploy in-app training and guided walkthroughs to reduce classroom sessions", impact: "Cut training time by 40%", urgency: "this-month", type: "mitigate" }
    ],
    trendData: [{ week: "W26", value: 40 }, { week: "W27", value: 43 }, { week: "W28", value: 45 }, { week: "W29", value: 47 }, { week: "W30", value: 50 }]
  },
  {
    id: "pmo-banca-001",
    name: "BPER Bancassurance Integration",
    bu: "Bancassurance",
    status: "amber",
    budget: { spent: 2.8, total: 4.0, unit: "€m" },
    timeline: { elapsed: 10, total: 16, unit: "months" },
    deliverables: { completed: 10, total: 18 },
    risks: ["BPER IT integration timeline dependency for 1,500 branches", "Non-Life product shelf configuration complexity", "Bank branch staff training readiness across distributed network"],
    nextMilestone: "Uniport pilot launch at 50 BPER branches - Week 34",
    safe: {
      velocity: 44,
      predictability: 76,
      flowEfficiency: 63,
      currentPI: "PI 25.1",
      epicId: "EPIC-BA-501",
      epicName: "Bancassurance Scaling Engine",
      epicProgress: 46,
      okr: { objective: "Achieve €500m Non-Life GWP via bancassurance", keyResult: "Onboard 1,500 BPER branches on Uniport platform", progress: 40 },
      piTrend: [{ pi: "PI 24.2", velocity: 37, predictability: 70 }, { pi: "PI 24.3", velocity: 39, predictability: 72 }, { pi: "PI 24.4", velocity: 42, predictability: 74 }, { pi: "PI 25.1", velocity: 44, predictability: 76 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "warning", message: "BPER IT integration timeline at risk — API gateway delivery slipping 3 weeks", confidence: 86, dataSource: "Integration monitoring" },
      { type: "opportunity", message: "Home insurance bundling at bank mortgage origination could drive €80m additional GWP", confidence: 83, dataSource: "Distribution analytics" },
      { type: "prediction", message: "Branch staff NPS for platform usability trending below 60 — UX improvement needed before scale", confidence: 79, dataSource: "User feedback analytics" }
    ],
    proactiveActions: [
      { id: "pa-016", action: "Escalate BPER API gateway delivery to joint steering committee", impact: "Prevent 3-week pilot delay", urgency: "immediate", type: "escalate" },
      { id: "pa-017", action: "Deploy simplified UX for Non-Life product shelf based on branch feedback", impact: "Improve staff NPS to 75+", urgency: "this-week", type: "mitigate" },
      { id: "pa-018", action: "Design mortgage-linked home insurance bundle for BPER launch", impact: "€80m additional GWP opportunity", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W26", value: 36 }, { week: "W27", value: 40 }, { week: "W28", value: 43 }, { week: "W29", value: 45 }, { week: "W30", value: 47 }]
  },
  {
    id: "pmo-banca-002",
    name: "AI Claims Automation",
    bu: "Bancassurance",
    status: "green",
    budget: { spent: 0.7, total: 1.0, unit: "€m" },
    timeline: { elapsed: 4, total: 8, unit: "months" },
    deliverables: { completed: 5, total: 10 },
    risks: ["AI model accuracy validation for edge-case claims", "Integration with existing claims management workflow"],
    nextMilestone: "AI claims triage pilot with 5,000 claims - Week 26",
    safe: {
      velocity: 55,
      predictability: 89,
      flowEfficiency: 76,
      currentPI: "PI 25.2",
      epicId: "EPIC-BA-502",
      epicName: "Intelligent Claims Processing",
      epicProgress: 54,
      okr: { objective: "Reduce average claims processing time by 40%", keyResult: "Achieve 85% straight-through processing rate", progress: 56 },
      piTrend: [{ pi: "PI 24.3", velocity: 47, predictability: 82 }, { pi: "PI 24.4", velocity: 50, predictability: 85 }, { pi: "PI 25.1", velocity: 52, predictability: 87 }, { pi: "PI 25.2", velocity: 55, predictability: 89 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "insight", message: "AI triage model achieving 88% accuracy on motor claims — exceeding 85% target threshold", confidence: 93, dataSource: "Claims analytics" },
      { type: "opportunity", message: "Extending AI automation to non-motor claims could yield additional €2m annual savings", confidence: 80, dataSource: "Process mining analytics" }
    ],
    proactiveActions: [
      { id: "pa-019", action: "Expand AI claims model training dataset with non-motor claims data", impact: "Enable cross-line claims automation", urgency: "this-week", type: "accelerate" },
      { id: "pa-020", action: "Integrate AI triage output with existing claims management workflow", impact: "Achieve 85% STP rate", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W20", value: 38 }, { week: "W21", value: 46 }, { week: "W22", value: 52 }, { week: "W23", value: 58 }, { week: "W24", value: 64 }]
  },
  {
    id: "pmo-life-001",
    name: "Capital-Light Product Suite",
    bu: "Life Insurance",
    status: "amber",
    budget: { spent: 4.2, total: 9.0, unit: "€m" },
    timeline: { elapsed: 10, total: 18, unit: "months" },
    deliverables: { completed: 62, total: 100 },
    nextMilestone: "Protection bundling engine - Q4 2025",
    safeStage: "implementing" as const,
    scope: { delivered: 62, total: 100, unit: "%" },
    milestones: [
      { name: "Unit-linked platform redesign", date: "2025-06-30", status: "done" },
      { name: "PIR-compliant products filed", date: "2025-09-30", status: "done" },
      { name: "Protection bundling engine", date: "2025-12-31", status: "in-progress" },
      { name: "Full capital-light shelf launch", date: "2026-06-30", status: "planned" }
    ],
    risks: [
      "PRIIP KID regulatory updates may require product redesign — automated KID generation with rapid update capability",
      "Interest rate uncertainty affecting guaranteed product demand — accelerate shift to unit-linked and protection products"
    ],
    safe: {
      velocity: 52,
      predictability: 82,
      flowEfficiency: 68,
      currentPI: "PI 25.1",
      epicId: "EPIC-LIFE-001",
      epicName: "Capital-Light Product Transformation",
      epicProgress: 62,
      piTrend: [{ pi: "PI 24.2", velocity: 44, predictability: 76 }, { pi: "PI 24.3", velocity: 47, predictability: 78 }, { pi: "PI 24.4", velocity: 50, predictability: 80 }, { pi: "PI 25.1", velocity: 52, predictability: 82 }]
    },
    aiSignals: [
      { type: "prediction", message: "9M25: Capital-light mix at 38%, on trajectory to 45% by FY26. Each 1pp shift improves NBV margin by ~15bps.", confidence: 87, dataSource: "9M25 Results + Product Analytics" },
      { type: "opportunity", message: "PIR-compliant products showing strong demand — €500M addressable asset opportunity via bancassurance", confidence: 82, dataSource: "BPER Distribution Data" }
    ],
    proactiveActions: [
      { id: "pa-life-001", action: "Accelerate protection bundling with motor and health products", impact: "Achieve 20% protection attach rate", urgency: "this-month", type: "accelerate" },
      { id: "pa-life-002", action: "Launch PIR investment products via BPER bancassurance channel", impact: "Capture €500M PIR asset opportunity", urgency: "this-week", type: "accelerate" }
    ],
    trendData: [{ week: "W28", value: 35 }, { week: "W29", value: 36 }, { week: "W30", value: 37 }, { week: "W31", value: 37 }, { week: "W32", value: 38 }]
  },
  {
    id: "pmo-corporate-001",
    name: "DORA Compliance Program",
    bu: "Corporate & Holding",
    status: "red",
    budget: { spent: 6.8, total: 12.0, unit: "€m" },
    timeline: { elapsed: 14, total: 18, unit: "months" },
    deliverables: { completed: 62, total: 100 },
    nextMilestone: "Full DORA compliance - Q4 2025",
    safeStage: "implementing" as const,
    scope: { delivered: 62, total: 100, unit: "%" },
    milestones: [
      { name: "ICT risk management framework", date: "2025-03-31", status: "done" },
      { name: "Incident reporting automation", date: "2025-06-30", status: "done" },
      { name: "Third-party risk oversight", date: "2025-09-30", status: "in-progress" },
      { name: "Full DORA compliance", date: "2025-12-31", status: "at-risk" }
    ],
    risks: [
      "DORA compliance at 62% with January deadline — critical path items in ICT third-party oversight. External consultants engaged for critical gap remediation",
      "Multiple Group entities require parallel remediation — centralized program management with entity-specific workstreams"
    ],
    safe: {
      velocity: 48,
      predictability: 72,
      flowEfficiency: 60,
      currentPI: "PI 25.1",
      epicId: "EPIC-CORP-001",
      epicName: "DORA Regulatory Compliance",
      epicProgress: 62,
      piTrend: [{ pi: "PI 24.2", velocity: 38, predictability: 65 }, { pi: "PI 24.3", velocity: 42, predictability: 68 }, { pi: "PI 24.4", velocity: 45, predictability: 70 }, { pi: "PI 25.1", velocity: 48, predictability: 72 }]
    },
    aiSignals: [
      { type: "warning", message: "9M25: DORA compliance 62% vs 100% required. At current velocity, ~85% by deadline — IVASS supervisory risk", confidence: 92, dataSource: "9M25 Compliance Dashboard" },
      { type: "prediction", message: "ICT third-party risk assessment gap is critical path — 38% of vendors unassessed. Remediation timeline: 4-6 months.", confidence: 88, dataSource: "Third-Party Risk Registry" }
    ],
    proactiveActions: [
      { id: "pa-corp-001", action: "Engage 3 external DORA compliance consultants immediately for critical gaps", impact: "Close compliance gap by 20pp in 8 weeks", urgency: "immediate", type: "escalate" },
      { id: "pa-corp-002", action: "Deploy automated ICT incident reporting platform across all entities", impact: "Eliminate manual reporting gap", urgency: "immediate", type: "accelerate" }
    ],
    trendData: [{ week: "W28", value: 52 }, { week: "W29", value: 55 }, { week: "W30", value: 57 }, { week: "W31", value: 59 }, { week: "W32", value: 62 }]
  },
  {
    id: "pmo-corporate-002",
    name: "Enterprise Data Platform",
    bu: "Corporate & Holding",
    status: "amber",
    budget: { spent: 8.5, total: 18.0, unit: "€m" },
    timeline: { elapsed: 12, total: 24, unit: "months" },
    deliverables: { completed: 55, total: 100 },
    nextMilestone: "Health & Life data integration - Q4 2025",
    safeStage: "implementing" as const,
    scope: { delivered: 55, total: 100, unit: "%" },
    milestones: [
      { name: "Data lake infrastructure", date: "2025-03-31", status: "done" },
      { name: "Motor & Non-Motor data onboarded", date: "2025-06-30", status: "done" },
      { name: "Health & Life data integration", date: "2025-12-31", status: "in-progress" },
      { name: "Full enterprise analytics platform", date: "2026-06-30", status: "planned" }
    ],
    risks: [
      "Data quality issues in legacy systems slowing migration — data cleansing pipeline with automated quality scores",
      "Cross-entity data governance alignment required — enterprise data governance council established"
    ],
    safe: {
      velocity: 55,
      predictability: 80,
      flowEfficiency: 70,
      currentPI: "PI 25.1",
      epicId: "EPIC-CORP-002",
      epicName: "Enterprise Data & Analytics Platform",
      epicProgress: 55,
      piTrend: [{ pi: "PI 24.2", velocity: 45, predictability: 72 }, { pi: "PI 24.3", velocity: 48, predictability: 75 }, { pi: "PI 24.4", velocity: 52, predictability: 78 }, { pi: "PI 25.1", velocity: 55, predictability: 80 }]
    },
    aiSignals: [
      { type: "insight", message: "9M25: Data platform enabling 15 AI models in production — each model averaging €3-5m annual value", confidence: 85, dataSource: "AI CoE Analytics" },
      { type: "opportunity", message: "Unified customer data view could enable €120m cross-sell opportunity across Motor/Health/Life", confidence: 78, dataSource: "Customer Analytics Pilot" }
    ],
    proactiveActions: [
      { id: "pa-corp-003", action: "Prioritize Health data integration to enable cross-sell analytics", impact: "Unlock €120m cross-sell pipeline", urgency: "this-month", type: "accelerate" },
      { id: "pa-corp-004", action: "Deploy real-time portfolio analytics dashboard for executive team", impact: "Enable data-driven strategic decisions", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W28", value: 48 }, { week: "W29", value: 50 }, { week: "W30", value: 52 }, { week: "W31", value: 53 }, { week: "W32", value: 55 }]
  }
];

// ============================================================================
// VRO VIEW - Value-driven outcomes (What transformation should deliver)
// ============================================================================

export const vroPrograms: VROProgram[] = [
  {
    id: "vro-motor-001",
    name: "Motor Portfolio Profitability",
    bu: "Motor Insurance",
    valueStatus: "accelerating",
    expectedROI: "€85m CoR improvement",
    roiValue: 85,
    valueRealized: 32,
    strategicAlignment: 94,
    aiInsight: "ML pricing engine detecting 4 micro-segments with adverse selection — early intervention preventing €18m reserve deterioration",
    prediction: "Motor CoR trending to 93.5% by Q4 if ML pricing deployed to remaining MTPL portfolio — recommend accelerating rollout",
    keyOutcomes: [
      { outcome: "Motor Combined Ratio", progress: 95.2, target: 93.0, unit: "%" },
      { outcome: "Claims frequency improvement", progress: 8, target: 12, unit: "% reduction" },
      { outcome: "Pricing accuracy (Gini)", progress: 0.42, target: 0.48, unit: "coefficient" }
    ],
    collaborators: ["Marco Bianchi", "Attuariato Motor", "Direzione Tecnica"],
    riskMitigation: "IVASS regulatory monitoring active — ML model documentation maintained for supervisory review",
    safe: {
      velocity: 58,
      predictability: 92,
      flowEfficiency: 78,
      currentPI: "PI 25.2",
      epicId: "EPIC-VRO-MOT-01",
      epicName: "Motor Profitability Intelligence",
      epicProgress: 72,
      okr: { objective: "Achieve 93% Motor Combined Ratio", keyResult: "Deploy ML pricing to 100% MTPL portfolio", progress: 68 },
      piTrend: [{ pi: "PI 24.2", velocity: 48, predictability: 84 }, { pi: "PI 24.3", velocity: 52, predictability: 87 }, { pi: "PI 24.4", velocity: 55, predictability: 90 }, { pi: "PI 25.2", velocity: 58, predictability: 92 }]
    },
    aiSignals: [
      { type: "opportunity", message: "4 micro-segments with adverse selection identified — €18m reserve gap preventable", confidence: 92, dataSource: "ML pricing model" },
      { type: "prediction", message: "CoR trending to 93.5% by Q4 with full ML deployment", confidence: 87, dataSource: "Actuarial analytics" }
    ],
    proactiveActions: [
      { id: "vpa-001", action: "Intervene on 4 flagged micro-segments with repricing immediately", impact: "Prevent €18m reserve deterioration", urgency: "immediate", type: "mitigate" },
      { id: "vpa-002", action: "Accelerate ML pricing rollout to remaining MTPL book", impact: "Achieve 93% CoR 2 months early", urgency: "this-week", type: "accelerate" }
    ],
    trendData: [{ week: "W28", value: 22 }, { week: "W29", value: 25 }, { week: "W30", value: 28 }, { week: "W31", value: 30 }, { week: "W32", value: 32 }]
  },
  {
    id: "vro-motor-002",
    name: "Telematics Value Realization",
    bu: "Motor Insurance",
    valueStatus: "on-track",
    expectedROI: "€42m premium uplift",
    roiValue: 42,
    valueRealized: 16,
    strategicAlignment: 88,
    aiInsight: "Connected policyholders showing 15% lower claims frequency — UBI pricing discount justified and driving retention",
    prediction: "Telematics penetration at 18% — if accelerated to 30% by year-end, €42m premium uplift achievable ahead of schedule",
    keyOutcomes: [
      { outcome: "Telematics penetration", progress: 18, target: 30, unit: "% of motor book" },
      { outcome: "Claims frequency reduction", progress: 15, target: 20, unit: "% for UBI" },
      { outcome: "Retention improvement", progress: 4.2, target: 6.0, unit: "pp uplift" }
    ],
    collaborators: ["Alessandra Rossi", "Digital Motor", "Partnership IoT"],
    riskMitigation: "Device reliability monitoring active — 99.2% uptime maintained across fleet",
    safe: {
      velocity: 52,
      predictability: 88,
      flowEfficiency: 72,
      currentPI: "PI 25.1",
      epicId: "EPIC-VRO-MOT-02",
      epicName: "Connected Insurance Value",
      epicProgress: 58,
      okr: { objective: "Achieve 30% telematics penetration", keyResult: "20% claims frequency reduction for UBI", progress: 55 },
      piTrend: [{ pi: "PI 24.2", velocity: 44, predictability: 80 }, { pi: "PI 24.3", velocity: 47, predictability: 83 }, { pi: "PI 24.4", velocity: 50, predictability: 86 }, { pi: "PI 25.1", velocity: 52, predictability: 88 }]
    },
    aiSignals: [
      { type: "insight", message: "UBI policyholders showing 15% claims improvement — exceeds 12% target", confidence: 91, dataSource: "Claims analytics" },
      { type: "opportunity", message: "Young driver segment (18-25) showing highest telematics adoption — targeted campaign would boost penetration", confidence: 83, dataSource: "Segmentation analytics" }
    ],
    proactiveActions: [
      { id: "vpa-003", action: "Launch targeted telematics campaign for young driver segment", impact: "Accelerate penetration to 25%", urgency: "this-week", type: "accelerate" },
      { id: "vpa-004", action: "Introduce gamification features to improve driving scores", impact: "Further 5% claims reduction", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W28", value: 10 }, { week: "W29", value: 12 }, { week: "W30", value: 14 }, { week: "W31", value: 15 }, { week: "W32", value: 16 }]
  },
  {
    id: "vro-nonmotor-001",
    name: "Nat Cat Risk Intelligence",
    bu: "Non-Motor Insurance",
    valueStatus: "at-risk",
    expectedROI: "€120m risk reduction",
    roiValue: 120,
    valueRealized: 28,
    strategicAlignment: 90,
    aiInsight: "Po Valley flood exposure at €2.8B aggregate — model underestimating severity by 18% based on 2023 Emilia-Romagna data",
    prediction: "Climate models project 25% increase in severe weather events in Northern Italy by 2028 — reinsurance costs likely to rise 15%",
    keyOutcomes: [
      { outcome: "Nat Cat reserve adequacy", progress: 78, target: 95, unit: "% confidence" },
      { outcome: "Claims settlement automation", progress: 42, target: 80, unit: "%" },
      { outcome: "Reinsurance optimization", progress: 15, target: 40, unit: "€m savings" }
    ],
    collaborators: ["Giovanni Ferrara", "Riassicurazione", "Direzione Sinistri"],
    riskMitigation: "Satellite imagery and IoT sensors deployed across high-risk zones for real-time monitoring",
    safe: {
      velocity: 38,
      predictability: 68,
      flowEfficiency: 55,
      currentPI: "PI 24.4",
      epicId: "EPIC-VRO-NM-01",
      epicName: "Catastrophe Risk Intelligence",
      epicProgress: 38,
      okr: { objective: "Achieve 95% Nat Cat reserve confidence", keyResult: "Automate 80% of Nat Cat claims assessment", progress: 32 },
      piTrend: [{ pi: "PI 24.1", velocity: 45, predictability: 78 }, { pi: "PI 24.2", velocity: 42, predictability: 74 }, { pi: "PI 24.3", velocity: 40, predictability: 70 }, { pi: "PI 24.4", velocity: 38, predictability: 68 }]
    },
    aiSignals: [
      { type: "warning", message: "Flood model severity estimates 18% below observed losses — immediate recalibration required", confidence: 93, dataSource: "Actuarial validation" },
      { type: "prediction", message: "Northern Italy severe weather events +25% by 2028 — reinsurance repricing likely", confidence: 86, dataSource: "Climate risk model" }
    ],
    proactiveActions: [
      { id: "vpa-005", action: "Commission urgent model recalibration with 2023 flood data", impact: "Close €120m exposure gap", urgency: "immediate", type: "mitigate" },
      { id: "vpa-006", action: "Pre-negotiate reinsurance capacity before treaty renewal", impact: "Lock in favorable terms", urgency: "this-week", type: "mitigate" }
    ],
    trendData: [{ week: "W28", value: 35 }, { week: "W29", value: 32 }, { week: "W30", value: 30 }, { week: "W31", value: 29 }, { week: "W32", value: 28 }]
  },
  {
    id: "vro-nonmotor-002",
    name: "Portfolio Optimization Engine",
    bu: "Non-Motor Insurance",
    valueStatus: "on-track",
    expectedROI: "€65m portfolio efficiency",
    roiValue: 65,
    valueRealized: 22,
    strategicAlignment: 86,
    aiInsight: "Cross-sell analytics identifying 320,000 motor-to-home conversion opportunities with 35% predicted conversion rate",
    prediction: "Non-Motor GWP growth achievable at 8% CAGR if product bundling accelerated — currently on track for 6%",
    keyOutcomes: [
      { outcome: "Cross-sell conversion rate", progress: 28, target: 35, unit: "%" },
      { outcome: "Non-Motor GWP growth", progress: 6.2, target: 8.0, unit: "% CAGR" },
      { outcome: "Product bundling penetration", progress: 22, target: 35, unit: "%" }
    ],
    collaborators: ["Stefano Moretti", "Underwriting Non-Motor", "Data Analytics"],
    riskMitigation: "Pricing adequacy monitored monthly across all non-motor lines with automated alerts",
    safe: {
      velocity: 48,
      predictability: 84,
      flowEfficiency: 70,
      currentPI: "PI 25.1",
      epicId: "EPIC-VRO-NM-02",
      epicName: "Portfolio Intelligence Engine",
      epicProgress: 52,
      okr: { objective: "Achieve 8% Non-Motor GWP CAGR", keyResult: "35% product bundling penetration", progress: 48 },
      piTrend: [{ pi: "PI 24.2", velocity: 42, predictability: 78 }, { pi: "PI 24.3", velocity: 44, predictability: 80 }, { pi: "PI 24.4", velocity: 46, predictability: 82 }, { pi: "PI 25.1", velocity: 48, predictability: 84 }]
    },
    aiSignals: [
      { type: "opportunity", message: "320K motor-to-home cross-sell opportunities identified — campaign launch recommended", confidence: 88, dataSource: "Cross-sell analytics" },
      { type: "insight", message: "Bundled policies showing 25% higher retention — validates bundling strategy", confidence: 92, dataSource: "Retention analytics" }
    ],
    proactiveActions: [
      { id: "vpa-007", action: "Launch targeted motor-to-home cross-sell campaign for top 100K prospects", impact: "€22m incremental GWP", urgency: "this-week", type: "accelerate" },
      { id: "vpa-008", action: "Introduce digital bundle configurator for agency portal", impact: "Increase bundle penetration to 30%", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W28", value: 16 }, { week: "W29", value: 18 }, { week: "W30", value: 19 }, { week: "W31", value: 21 }, { week: "W32", value: 22 }]
  },
  {
    id: "vro-health-001",
    name: "Health Ecosystem Revenue Growth",
    bu: "Health Insurance",
    valueStatus: "accelerating",
    expectedROI: "€200m revenue growth by 2027",
    roiValue: 200,
    valueRealized: 58,
    strategicAlignment: 96,
    aiInsight: "Phygital health platform users showing 22% lower claims costs and 3x higher retention — ecosystem model validated",
    prediction: "Health insurance market growing 12% annually — Unipol positioned to capture 25% share of incremental market with current platform investments",
    keyOutcomes: [
      { outcome: "Health GWP growth", progress: 58, target: 200, unit: "€m" },
      { outcome: "Platform active users", progress: 280000, target: 500000, unit: "" },
      { outcome: "Claims cost reduction", progress: 18, target: 25, unit: "% for digital users" }
    ],
    collaborators: ["Francesca Colombo", "UniSalute", "Rete Sanitaria"],
    riskMitigation: "Healthcare provider SLA compliance monitored in real-time — 97% meeting service standards",
    safe: {
      velocity: 62,
      predictability: 93,
      flowEfficiency: 82,
      currentPI: "PI 25.2",
      epicId: "EPIC-VRO-HI-01",
      epicName: "Health Ecosystem Acceleration",
      epicProgress: 68,
      okr: { objective: "Achieve €200m Health GWP by 2027", keyResult: "500,000 active platform users", progress: 56 },
      piTrend: [{ pi: "PI 24.2", velocity: 52, predictability: 85 }, { pi: "PI 24.3", velocity: 55, predictability: 88 }, { pi: "PI 24.4", velocity: 58, predictability: 91 }, { pi: "PI 25.2", velocity: 62, predictability: 93 }]
    },
    aiSignals: [
      { type: "insight", message: "Digital health users showing 22% lower claims — ecosystem economics proven", confidence: 95, dataSource: "Claims analytics" },
      { type: "prediction", message: "Health market +12% annually — 25% share capture achievable", confidence: 84, dataSource: "Market intelligence" }
    ],
    proactiveActions: [
      { id: "vpa-009", action: "Accelerate UniSalute network expansion to 3,000 providers", impact: "Drive platform adoption to 400K users", urgency: "this-week", type: "accelerate" },
      { id: "vpa-010", action: "Launch corporate wellness package for SME segment", impact: "€35m incremental revenue", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W28", value: 42 }, { week: "W29", value: 46 }, { week: "W30", value: 50 }, { week: "W31", value: 54 }, { week: "W32", value: 58 }]
  },
  {
    id: "vro-agency-001",
    name: "Distribution Productivity",
    bu: "Agency Network",
    valueStatus: "on-track",
    expectedROI: "€150m premium growth",
    roiValue: 150,
    valueRealized: 48,
    strategicAlignment: 88,
    aiInsight: "Top-quartile digitized agencies achieving 35% higher productivity — scaling best practices could unlock €150m premium growth across network",
    prediction: "CRM adoption correlated with 22% higher cross-sell rates — full network rollout projected to add €45m incremental premium by 2027",
    keyOutcomes: [
      { outcome: "Agency productivity uplift", progress: 18, target: 35, unit: "% improvement" },
      { outcome: "Digital quotation rate", progress: 62, target: 85, unit: "%" },
      { outcome: "Cross-sell rate per agent", progress: 1.8, target: 2.5, unit: "products/customer" }
    ],
    collaborators: ["Roberto Conti", "Rete Agenziale", "Formazione Commerciale"],
    riskMitigation: "Agent satisfaction monitored quarterly — intervention triggered below 70% threshold",
    safe: {
      velocity: 46,
      predictability: 82,
      flowEfficiency: 68,
      currentPI: "PI 25.1",
      epicId: "EPIC-VRO-AN-01",
      epicName: "Agency Excellence Program",
      epicProgress: 55,
      okr: { objective: "Achieve 35% agency productivity improvement", keyResult: "85% digital quotation rate across network", progress: 52 },
      piTrend: [{ pi: "PI 24.2", velocity: 40, predictability: 76 }, { pi: "PI 24.3", velocity: 42, predictability: 78 }, { pi: "PI 24.4", velocity: 44, predictability: 80 }, { pi: "PI 25.1", velocity: 46, predictability: 82 }]
    },
    aiSignals: [
      { type: "insight", message: "Top-quartile agencies 35% more productive — best practice playbook can scale", confidence: 90, dataSource: "Agency performance analytics" },
      { type: "opportunity", message: "Mobile CRM adoption driving 22% higher cross-sell — prioritize mobile features", confidence: 85, dataSource: "Usage analytics" }
    ],
    proactiveActions: [
      { id: "vpa-011", action: "Deploy best-practice playbook to bottom-quartile agencies", impact: "€40m incremental premium", urgency: "this-week", type: "accelerate" },
      { id: "vpa-012", action: "Launch mobile-first CRM features for field agents", impact: "22% cross-sell improvement", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W28", value: 35 }, { week: "W29", value: 38 }, { week: "W30", value: 42 }, { week: "W31", value: 45 }, { week: "W32", value: 48 }]
  },
  {
    id: "vro-banca-001",
    name: "Bancassurance Non-Life Ramp-Up",
    bu: "Bancassurance",
    valueStatus: "accelerating",
    expectedROI: "€500m Non-Life premium by 2027",
    roiValue: 500,
    valueRealized: 120,
    strategicAlignment: 97,
    aiInsight: "BPER pilot branches achieving 3.2 policies per customer vs 1.8 network average — Non-Life attachment rate proving bancassurance thesis",
    prediction: "Full BPER network rollout could generate €500m Non-Life GWP by 2027 — current trajectory supports €420m, acceleration needed",
    keyOutcomes: [
      { outcome: "Non-Life bancassurance GWP", progress: 120, target: 500, unit: "€m" },
      { outcome: "BPER branch activation", progress: 280, target: 1500, unit: "branches" },
      { outcome: "Policies per banking customer", progress: 1.8, target: 3.0, unit: "" }
    ],
    collaborators: ["Luca Marchetti", "BPER Partnership", "Direzione Commerciale Banca"],
    riskMitigation: "Joint Unipol-BPER governance committee meeting monthly — SLA compliance at 94%",
    safe: {
      velocity: 55,
      predictability: 86,
      flowEfficiency: 74,
      currentPI: "PI 25.2",
      epicId: "EPIC-VRO-BA-01",
      epicName: "Bancassurance Scale-Up",
      epicProgress: 45,
      okr: { objective: "Achieve €500m Non-Life bancassurance GWP", keyResult: "Activate 1,500 BPER branches", progress: 35 },
      piTrend: [{ pi: "PI 24.2", velocity: 45, predictability: 78 }, { pi: "PI 24.3", velocity: 48, predictability: 80 }, { pi: "PI 24.4", velocity: 52, predictability: 84 }, { pi: "PI 25.2", velocity: 55, predictability: 86 }]
    },
    aiSignals: [
      { type: "insight", message: "BPER pilot: 3.2 policies/customer vs 1.8 average — bancassurance thesis validated", confidence: 94, dataSource: "Distribution analytics" },
      { type: "prediction", message: "Current trajectory: €420m by 2027 — need acceleration for €500m target", confidence: 82, dataSource: "Revenue forecasting" }
    ],
    proactiveActions: [
      { id: "vpa-013", action: "Accelerate BPER branch activation to 100/month cadence", impact: "Close €80m gap to €500m target", urgency: "immediate", type: "accelerate" },
      { id: "vpa-014", action: "Deploy mortgage-linked insurance bundles at BPER origination points", impact: "Increase policies/customer to 2.5", urgency: "this-week", type: "accelerate" }
    ],
    trendData: [{ week: "W28", value: 85 }, { week: "W29", value: 92 }, { week: "W30", value: 100 }, { week: "W31", value: 110 }, { week: "W32", value: 120 }]
  },
  {
    id: "vro-tech-001",
    name: "AI Scale-Up Value",
    bu: "Bancassurance",
    valueStatus: "on-track",
    expectedROI: "€80m efficiency gains",
    roiValue: 80,
    valueRealized: 25,
    strategicAlignment: 90,
    aiInsight: "AI-powered claims automation reducing average handling time by 42% — scaling to full claims portfolio would unlock €80m in operational efficiency",
    prediction: "Generative AI adoption in underwriting could reduce policy issuance time by 60% — pilot results support enterprise-wide deployment",
    keyOutcomes: [
      { outcome: "Claims automation rate", progress: 45, target: 75, unit: "%" },
      { outcome: "Underwriting efficiency gain", progress: 30, target: 60, unit: "% time reduction" },
      { outcome: "IT cost-to-income ratio", progress: 4.8, target: 4.0, unit: "%" }
    ],
    collaborators: ["Andrea Pellegrini", "Direzione IT", "Innovation Lab"],
    riskMitigation: "AI governance framework active — model risk management committee reviewing all production models quarterly",
    safe: {
      velocity: 50,
      predictability: 85,
      flowEfficiency: 72,
      currentPI: "PI 25.1",
      epicId: "EPIC-VRO-TECH-01",
      epicName: "AI-Driven Enterprise Efficiency",
      epicProgress: 48,
      okr: { objective: "Achieve €80m AI-driven efficiency gains", keyResult: "75% claims automation rate", progress: 45 },
      piTrend: [{ pi: "PI 24.2", velocity: 42, predictability: 78 }, { pi: "PI 24.3", velocity: 44, predictability: 80 }, { pi: "PI 24.4", velocity: 47, predictability: 83 }, { pi: "PI 25.1", velocity: 50, predictability: 85 }]
    },
    aiSignals: [
      { type: "insight", message: "Claims automation reducing handling time 42% — full-portfolio scaling justified", confidence: 93, dataSource: "Operations analytics" },
      { type: "opportunity", message: "GenAI underwriting pilot showing 60% time reduction — enterprise deployment recommended", confidence: 81, dataSource: "Innovation Lab" }
    ],
    proactiveActions: [
      { id: "vpa-015", action: "Scale claims automation to full motor and health portfolios", impact: "€35m additional efficiency", urgency: "this-week", type: "accelerate" },
      { id: "vpa-016", action: "Expand GenAI underwriting pilot to Non-Motor lines", impact: "€20m underwriting cost savings", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W28", value: 18 }, { week: "W29", value: 20 }, { week: "W30", value: 22 }, { week: "W31", value: 24 }, { week: "W32", value: 25 }]
  },
  {
    id: "vro-life-001",
    name: "Capital-Light Transformation Value",
    bu: "Life Insurance",
    valueStatus: "on-track",
    expectedROI: "€200m capital release",
    roiValue: 200,
    valueRealized: 38,
    strategicAlignment: 92,
    aiInsight: "9M25: Capital-light mix at 38% (target 45%). Each 1pp shift from guaranteed to unit-linked improves NBV margin by ~15bps and releases ~€30m Solvency II capital.",
    prediction: "Capital-light mix on trajectory to reach 45% by FY2026, releasing ~€200m Solvency II capital. Protection bundling with motor/health could accelerate to 50% by 2027.",
    keyOutcomes: [
      { outcome: "Capital-light product mix", progress: 38, target: 50, unit: "%" },
      { outcome: "New Business Value growth", progress: 750, target: 1000, unit: "€m" },
      { outcome: "Protection attach rate on motor", progress: 12, target: 20, unit: "%" }
    ],
    collaborators: ["Life Product ART", "Bancassurance Team", "Investment Management"],
    riskMitigation: "Interest rate hedging strategy in place — unit-linked product design reduces balance sheet risk",
    safe: {
      velocity: 52,
      predictability: 82,
      flowEfficiency: 68,
      currentPI: "PI 25.1",
      epicId: "EPIC-VRO-LIFE-01",
      epicName: "Capital-Light Value Realization",
      epicProgress: 62,
      okr: { objective: "Shift to 50% capital-light product mix by 2027", keyResult: "38% capital-light mix achieved", progress: 76 },
      piTrend: [{ pi: "PI 24.2", velocity: 44, predictability: 76 }, { pi: "PI 24.3", velocity: 47, predictability: 78 }, { pi: "PI 24.4", velocity: 50, predictability: 80 }, { pi: "PI 25.1", velocity: 52, predictability: 82 }]
    },
    aiSignals: [
      { type: "prediction", message: "9M25: Capital-light shift accelerating — 38% mix will release ~€200m Solvency II capital by FY2026", confidence: 87, dataSource: "9M25 Results + ALM Analytics" },
      { type: "opportunity", message: "PIR products via BPER could capture €500M asset flows — strong retail investor demand", confidence: 82, dataSource: "BPER Distribution + Market Data" }
    ],
    proactiveActions: [
      { id: "vpa-life-001", action: "Launch protection bundling with motor and health products", impact: "Achieve 20% protection attach rate = €120m NBV", urgency: "this-month", type: "accelerate" },
      { id: "vpa-life-002", action: "Expand PIR product range via bancassurance channel", impact: "Capture €500M addressable asset opportunity", urgency: "this-week", type: "accelerate" }
    ],
    trendData: [{ week: "W28", value: 35 }, { week: "W29", value: 36 }, { week: "W30", value: 37 }, { week: "W31", value: 37 }, { week: "W32", value: 38 }]
  },
  {
    id: "vro-corporate-001",
    name: "DORA & Digital Resilience Value",
    bu: "Corporate & Holding",
    valueStatus: "at-risk",
    expectedROI: "Regulatory compliance — sanction avoidance",
    roiValue: 50,
    valueRealized: 62,
    strategicAlignment: 95,
    aiInsight: "9M25: DORA compliance at 62% with January deadline. ICT third-party risk oversight is critical gap — 38% of vendors unassessed. IVASS supervisory action risk if compliance below 85%.",
    prediction: "At current remediation velocity, DORA compliance will reach ~85% by January deadline. Remaining 15% in ICT third-party and incident reporting could trigger IVASS supervisory action.",
    keyOutcomes: [
      { outcome: "DORA compliance score", progress: 62, target: 100, unit: "%" },
      { outcome: "ICT vendors assessed", progress: 62, target: 100, unit: "%" },
      { outcome: "Incident reporting automation", progress: 78, target: 100, unit: "%" }
    ],
    collaborators: ["Head of Compliance", "CRO", "IT Risk Management"],
    riskMitigation: "External DORA consultants engaged — phased remediation with weekly executive steering",
    safe: {
      velocity: 48,
      predictability: 72,
      flowEfficiency: 60,
      currentPI: "PI 25.1",
      epicId: "EPIC-VRO-CORP-01",
      epicName: "DORA Compliance & Digital Resilience",
      epicProgress: 62,
      okr: { objective: "Achieve 100% DORA compliance by January 2025", keyResult: "62% compliance score", progress: 62 },
      piTrend: [{ pi: "PI 24.2", velocity: 38, predictability: 65 }, { pi: "PI 24.3", velocity: 42, predictability: 68 }, { pi: "PI 24.4", velocity: 45, predictability: 70 }, { pi: "PI 25.1", velocity: 48, predictability: 72 }]
    },
    aiSignals: [
      { type: "warning", message: "9M25: DORA compliance 62% — at current velocity reaching only ~85% by deadline. IVASS risk.", confidence: 92, dataSource: "9M25 Compliance Dashboard" },
      { type: "prediction", message: "ICT third-party risk gap is critical — 38% vendors unassessed, remediation timeline 4-6 months", confidence: 88, dataSource: "Third-Party Risk Registry" }
    ],
    proactiveActions: [
      { id: "vpa-corp-001", action: "Engage 3 external DORA consultants for critical ICT gaps immediately", impact: "Close compliance gap by 20pp in 8 weeks", urgency: "immediate", type: "escalate", isAutonomous: false },
      { id: "vpa-corp-002", action: "Mandate ICT risk training completion for remaining 520 employees by month-end", impact: "Achieve 100% DORA training completion", urgency: "immediate", type: "escalate", isAutonomous: false }
    ],
    trendData: [{ week: "W28", value: 52 }, { week: "W29", value: 55 }, { week: "W30", value: 57 }, { week: "W31", value: 59 }, { week: "W32", value: 62 }]
  }
];

// ============================================================================
// RISK ISSUES - From Risk Management Supplement 2024
// ============================================================================

export interface RiskIssue {
  id: string;
  category: "operational" | "market" | "regulatory" | "environmental" | "non-financial";
  name: string;
  severity: "critical" | "high" | "medium" | "low";
  trend: "improving" | "stable" | "worsening";
  description: string;
  exposure: string;
  mitigation: string;
  owner: string;
  aiAlert?: string;
  lastReview: string;
  source: string;
}

export const riskIssues: RiskIssue[] = [
  {
    id: "risk-001",
    category: "environmental",
    name: "Nat Cat & Climate Change Exposure",
    severity: "critical",
    trend: "worsening",
    description: "Increasing frequency and severity of natural catastrophe events in Italy, particularly floods in the Po Valley and Emilia-Romagna, hailstorms in Northern Italy, and seismic risk.",
    exposure: "€2.8B aggregate Nat Cat exposure",
    mitigation: "Reinsurance program, Nat Cat modelling, geographic diversification, parametric products",
    owner: "Giovanni Ferrara",
    aiAlert: "2023 Emilia-Romagna floods exceeded model predictions by 18% — recalibration in progress",
    lastReview: "2025-12-15",
    source: "Unipol Assicurazioni Risk Management Report 2024"
  },
  {
    id: "risk-002",
    category: "regulatory",
    name: "IVASS & Solvency II Compliance",
    severity: "high",
    trend: "stable",
    description: "Evolving IVASS regulatory requirements including ML model transparency, Solvency II SCR optimization, and IFRS 17 reporting compliance affecting all business lines.",
    exposure: "Solvency Ratio 220%",
    mitigation: "Regulatory affairs team, proactive IVASS engagement, Solvency II optimization program",
    owner: "Direzione Compliance",
    aiAlert: "IVASS consultation on ML-based pricing models expected Q2 2026 — preparation recommended",
    lastReview: "2025-12-10",
    source: "Unipol Consolidated Interim Financial Report H1 2025"
  },
  {
    id: "risk-003",
    category: "non-financial",
    name: "Cyber Security & Data Protection",
    severity: "critical",
    trend: "worsening",
    description: "Increasing cyber threats targeting insurance sector, GDPR compliance for health and personal data, and digital platform security across agency network and bancassurance channels.",
    exposure: "12M policyholder records + health data",
    mitigation: "SOC 24/7, penetration testing, GDPR compliance program, cyber insurance coverage",
    owner: "Andrea Pellegrini",
    aiAlert: "38% increase in phishing attacks targeting insurance sector detected — enhanced monitoring activated",
    lastReview: "2025-12-18",
    source: "Unipol Assicurazioni Risk Management Report 2024"
  },
  {
    id: "risk-004",
    category: "market",
    name: "Motor Market Pricing Pressure",
    severity: "high",
    trend: "stable",
    description: "Intense price competition in Italian MTPL market, regulatory pressure on premium levels, and inflation-driven claims cost increases affecting Combined Ratio targets.",
    exposure: "€4.2B Motor GWP",
    mitigation: "ML pricing engine, telematics-based pricing, claims cost management, portfolio segmentation",
    owner: "Marco Bianchi",
    lastReview: "2025-12-12",
    source: "Unipol Consolidated Interim Financial Report H1 2025"
  },
  {
    id: "risk-005",
    category: "operational",
    name: "Distribution Network Transformation",
    severity: "medium",
    trend: "improving",
    description: "Agency network modernization and bancassurance integration creating execution risk. Agent adoption of digital tools and BPER platform integration on critical path.",
    exposure: "2,500 agencies + 1,500 BPER branches",
    mitigation: "Change management program, champion network, phased rollout, agent satisfaction monitoring",
    owner: "Roberto Conti",
    aiAlert: "Agent CRM adoption at 58% — below 75% target for this phase",
    lastReview: "2025-12-08",
    source: "Unipol Consolidated Interim Financial Report H1 2025"
  },
  {
    id: "risk-006",
    category: "market",
    name: "Investment Portfolio & ALM Risk",
    severity: "medium",
    trend: "stable",
    description: "Interest rate volatility, credit spread widening, and real estate valuation risk affecting investment portfolio returns and asset-liability matching.",
    exposure: "€65B investment portfolio",
    mitigation: "ALM framework, hedging programs, credit risk monitoring, real estate diversification",
    owner: "Direzione Investimenti",
    lastReview: "2025-12-14",
    source: "Unipol Consolidated Interim Financial Report H1 2025"
  },
  {
    id: "risk-007",
    category: "operational",
    name: "Claims Inflation & Supply Chain",
    severity: "high",
    trend: "worsening",
    description: "Rising repair costs, parts inflation, and healthcare cost increases driving claims severity upward across motor and health lines.",
    exposure: "€3.8B annual claims spend",
    mitigation: "Preferred repair network, healthcare provider SLAs, claims triage AI, fraud detection",
    owner: "Direzione Sinistri",
    aiAlert: "Motor repair costs +8% YoY — above 5% budget assumption",
    lastReview: "2025-12-11",
    source: "Unipol Consolidated Interim Financial Report H1 2025"
  },
  {
    id: "risk-008",
    category: "regulatory",
    name: "ESG & Sustainability Reporting",
    severity: "medium",
    trend: "stable",
    description: "CSRD, EU Taxonomy, and SFDR disclosure requirements increasing reporting complexity and requiring enhanced data collection across value chain.",
    exposure: "Full group reporting scope",
    mitigation: "ESG data platform, CSRD readiness program, third-party ESG data providers",
    owner: "Sostenibilità",
    lastReview: "2025-12-05",
    source: "Unipol Assicurazioni Sustainability Report 2024"
  }
];

// Summary statistics
export const pmoSummary = {
  totalProjects: pmoProjects.length,
  green: pmoProjects.filter(p => p.status === "green").length,
  amber: pmoProjects.filter(p => p.status === "amber").length,
  red: pmoProjects.filter(p => p.status === "red").length,
  totalBudget: pmoProjects.reduce((sum, p) => sum + p.budget.total, 0),
  totalSpent: pmoProjects.reduce((sum, p) => sum + p.budget.spent, 0)
};

// ============================================================================
// PORTFOLIO-LEVEL DATA - Group Function Portfolios with SAFe 6.0 Metrics
// ============================================================================
export interface BUPortfolio {
  id: string;
  name: string;
  description: string;
  projectCount: number;
  programCount: number;
  totalBudget: number;
  budgetSpent: number;
  valueRealized: number;
  expectedValue: number;
  healthScore: number; // 0-100
  strategicAlignment: number; // 0-100
  activeEpics: number;
  completedEpics: number;
  currentPI: string;
  velocity: number;
  predictability: number;
  flowEfficiency: number;
  topAISignal: AISignal;
  topAction: ProactiveAction;
  okrs: { objective: string; progress: number; status: "on-track" | "at-risk" | "behind" }[];
}

const getBUProjects = (bu: string) => pmoProjects.filter(p => p.bu === bu);
const getBUPrograms = (bu: string) => vroPrograms.filter(p => p.bu === bu);

export const buPortfolios: BUPortfolio[] = [
  {
    id: "portfolio-motor",
    name: "Motor Insurance",
    description: "MTPL and motor hull insurance, telematics-based pricing, AI/ML pricing engine, and connected insurance platforms",
    projectCount: getBUProjects("Motor Insurance").length,
    programCount: getBUPrograms("Motor Insurance").length,
    totalBudget: getBUProjects("Motor Insurance").reduce((s, p) => s + p.budget.total, 0),
    budgetSpent: getBUProjects("Motor Insurance").reduce((s, p) => s + p.budget.spent, 0),
    valueRealized: getBUPrograms("Motor Insurance").reduce((s, p) => s + p.valueRealized, 0),
    expectedValue: getBUPrograms("Motor Insurance").reduce((s, p) => s + p.roiValue, 0),
    healthScore: 78,
    strategicAlignment: 94,
    activeEpics: 8,
    completedEpics: 6,
    currentPI: "PI 25.2",
    velocity: 52,
    predictability: 88,
    flowEfficiency: 74,
    topAISignal: { type: "opportunity", message: "ML pricing engine detecting adverse selection micro-segments — €18m reserve gap preventable", confidence: 92, dataSource: "ML pricing model" },
    topAction: { id: "port-mot-001", action: "Accelerate ML pricing deployment to full MTPL portfolio", impact: "Achieve 93% CoR", urgency: "immediate", type: "accelerate" },
    okrs: [
      { objective: "Achieve 93% Motor Combined Ratio", progress: 68, status: "on-track" },
      { objective: "200,000 connected telematics policies", progress: 45, status: "at-risk" }
    ]
  },
  {
    id: "portfolio-nonmotor",
    name: "Non-Motor Insurance",
    description: "Property, casualty, Nat Cat, liability insurance, product design platform, and portfolio optimization",
    projectCount: getBUProjects("Non-Motor Insurance").length,
    programCount: getBUPrograms("Non-Motor Insurance").length,
    totalBudget: getBUProjects("Non-Motor Insurance").reduce((s, p) => s + p.budget.total, 0),
    budgetSpent: getBUProjects("Non-Motor Insurance").reduce((s, p) => s + p.budget.spent, 0),
    valueRealized: getBUPrograms("Non-Motor Insurance").reduce((s, p) => s + p.valueRealized, 0),
    expectedValue: getBUPrograms("Non-Motor Insurance").reduce((s, p) => s + p.roiValue, 0),
    healthScore: 62,
    strategicAlignment: 88,
    activeEpics: 10,
    completedEpics: 5,
    currentPI: "PI 24.4",
    velocity: 42,
    predictability: 72,
    flowEfficiency: 60,
    topAISignal: { type: "warning", message: "Nat Cat model severity estimates 18% below observed losses — recalibration required", confidence: 93, dataSource: "Actuarial validation" },
    topAction: { id: "port-nm-001", action: "Commission urgent Nat Cat model recalibration", impact: "Close €120m exposure gap", urgency: "immediate", type: "escalate" },
    okrs: [
      { objective: "Achieve 95% Nat Cat reserve confidence", progress: 35, status: "behind" },
      { objective: "Launch 12 modular insurance products", progress: 42, status: "on-track" }
    ]
  },
  {
    id: "portfolio-health",
    name: "Health Insurance",
    description: "Health insurance, UniSalute platform, virtual care, phygital health offerings, and healthcare ecosystem",
    projectCount: getBUProjects("Health Insurance").length,
    programCount: getBUPrograms("Health Insurance").length,
    totalBudget: getBUProjects("Health Insurance").reduce((s, p) => s + p.budget.total, 0),
    budgetSpent: getBUProjects("Health Insurance").reduce((s, p) => s + p.budget.spent, 0),
    valueRealized: getBUPrograms("Health Insurance").reduce((s, p) => s + p.valueRealized, 0),
    expectedValue: getBUPrograms("Health Insurance").reduce((s, p) => s + p.roiValue, 0),
    healthScore: 85,
    strategicAlignment: 96,
    activeEpics: 7,
    completedEpics: 9,
    currentPI: "PI 25.2",
    velocity: 58,
    predictability: 91,
    flowEfficiency: 78,
    topAISignal: { type: "insight", message: "Digital health users showing 22% lower claims costs — ecosystem economics proven at scale", confidence: 95, dataSource: "Claims analytics" },
    topAction: { id: "port-hi-001", action: "Accelerate UniSalute network expansion to 3,000 providers", impact: "Drive platform adoption to 400K users", urgency: "this-week", type: "accelerate" },
    okrs: [
      { objective: "Achieve €200m Health GWP by 2027", progress: 56, status: "on-track" },
      { objective: "500,000 active health platform users", progress: 56, status: "on-track" }
    ]
  },
  {
    id: "portfolio-agency",
    name: "Agency Network",
    description: "Agency CRM modernization, distribution productivity, digital quotation, and cross-sell optimization across 2,500 agencies",
    projectCount: getBUProjects("Agency Network").length,
    programCount: getBUPrograms("Agency Network").length,
    totalBudget: getBUProjects("Agency Network").reduce((s, p) => s + p.budget.total, 0),
    budgetSpent: getBUProjects("Agency Network").reduce((s, p) => s + p.budget.spent, 0),
    valueRealized: getBUPrograms("Agency Network").reduce((s, p) => s + p.valueRealized, 0),
    expectedValue: getBUPrograms("Agency Network").reduce((s, p) => s + p.roiValue, 0),
    healthScore: 72,
    strategicAlignment: 88,
    activeEpics: 6,
    completedEpics: 4,
    currentPI: "PI 25.1",
    velocity: 44,
    predictability: 78,
    flowEfficiency: 64,
    topAISignal: { type: "warning", message: "Agent CRM adoption at 58% — below 75% target, change management acceleration needed", confidence: 89, dataSource: "Agent survey analytics" },
    topAction: { id: "port-an-001", action: "Launch agency champion program to boost CRM adoption", impact: "Increase adoption to 80%+", urgency: "immediate", type: "accelerate" },
    okrs: [
      { objective: "Achieve 85% agency CRM adoption", progress: 48, status: "at-risk" },
      { objective: "35% agency productivity improvement", progress: 52, status: "on-track" }
    ]
  },
  {
    id: "portfolio-banca",
    name: "Bancassurance",
    description: "BPER bancassurance partnership, Uniport platform, Non-Life ramp-up, AI-driven enterprise efficiency, and digital banking insurance integration",
    projectCount: getBUProjects("Bancassurance").length,
    programCount: getBUPrograms("Bancassurance").length,
    totalBudget: getBUProjects("Bancassurance").reduce((s, p) => s + p.budget.total, 0),
    budgetSpent: getBUProjects("Bancassurance").reduce((s, p) => s + p.budget.spent, 0),
    valueRealized: getBUPrograms("Bancassurance").reduce((s, p) => s + p.valueRealized, 0),
    expectedValue: getBUPrograms("Bancassurance").reduce((s, p) => s + p.roiValue, 0),
    healthScore: 80,
    strategicAlignment: 95,
    activeEpics: 9,
    completedEpics: 7,
    currentPI: "PI 25.2",
    velocity: 52,
    predictability: 85,
    flowEfficiency: 72,
    topAISignal: { type: "insight", message: "BPER pilot branches achieving 3.2 policies/customer — bancassurance thesis validated", confidence: 94, dataSource: "Distribution analytics" },
    topAction: { id: "port-ba-001", action: "Accelerate BPER branch activation to 100/month cadence", impact: "Close gap to €500m GWP target", urgency: "immediate", type: "accelerate" },
    okrs: [
      { objective: "Achieve €500m Non-Life bancassurance GWP", progress: 35, status: "on-track" },
      { objective: "Activate 1,500 BPER branches on Uniport", progress: 19, status: "at-risk" }
    ]
  },
  {
    id: "portfolio-climate",
    name: "Climate Change",
    description: "Group-wide decarbonization, net-zero investment transition, ESG underwriting, and sustainability plan execution per Unipol 2025-2027 Strategic Plan",
    projectCount: getBUProjects("Climate Change").length,
    programCount: getBUPrograms("Climate Change").length,
    totalBudget: getBUProjects("Climate Change").reduce((s, p) => s + p.budget.total, 0),
    budgetSpent: getBUProjects("Climate Change").reduce((s, p) => s + p.budget.spent, 0),
    valueRealized: getBUPrograms("Climate Change").reduce((s, p) => s + p.valueRealized, 0),
    expectedValue: getBUPrograms("Climate Change").reduce((s, p) => s + p.roiValue, 0),
    healthScore: 76,
    strategicAlignment: 98,
    activeEpics: 9,
    completedEpics: 3,
    currentPI: "PI 25.2",
    velocity: 38,
    predictability: 82,
    flowEfficiency: 68,
    topAISignal: { type: "insight", message: "Scope 1&2 emissions on track for -63% by 2030 — fleet electrification accelerating faster than planned", confidence: 91, dataSource: "ESG monitoring platform" },
    topAction: { id: "port-cc-001", action: "Accelerate SDG investment deployment to capture €1.8B target", impact: "Close gap on NZAOA commitment", urgency: "this-week", type: "accelerate" },
    okrs: [
      { objective: "Achieve 63% Scope 1&2 emission reduction by 2030", progress: 32, status: "on-track" },
      { objective: "40% of premiums from ESG products by 2027", progress: 28, status: "at-risk" }
    ]
  }
];

export const vroSummary = {
  totalPrograms: vroPrograms.length,
  accelerating: vroPrograms.filter(p => p.valueStatus === "accelerating").length,
  onTrack: vroPrograms.filter(p => p.valueStatus === "on-track").length,
  atRisk: vroPrograms.filter(p => p.valueStatus === "at-risk").length,
  totalExpectedROI: vroPrograms.reduce((sum, p) => sum + p.roiValue, 0),
  totalRealized: vroPrograms.reduce((sum, p) => sum + p.valueRealized, 0),
  avgStrategicAlignment: Math.round(vroPrograms.reduce((sum, p) => sum + p.strategicAlignment, 0) / vroPrograms.length)
};

export const riskSummary = {
  total: riskIssues.length,
  critical: riskIssues.filter(r => r.severity === "critical").length,
  high: riskIssues.filter(r => r.severity === "high").length,
  medium: riskIssues.filter(r => r.severity === "medium").length,
  worsening: riskIssues.filter(r => r.trend === "worsening").length,
  withAIAlerts: riskIssues.filter(r => r.aiAlert).length
};
