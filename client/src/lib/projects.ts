// ============================================================================
// UNIFIED PROJECT DATA - Enriched PMO Projects with Portfolio-Level Detail
// Source of truth for all project views across the application
// ============================================================================

import { getActiveCurrencySymbol } from './utils';
import { aggregateProjectBudgets } from '@shared/projectBudget';
import { PMOProject, VROProgram, SAFePortfolioStage, SAFeMetrics, AISignal, ProactiveAction, TrendPoint } from './buPrograms';
import { Feature, Resource, Milestone, Dependency, Financials, safeProjects, SAFeProject } from './safeProjectData';

function cs() { return getActiveCurrencySymbol(); }


// Cross-project dependency with health indicator
export interface ProjectDependency {
  projectId: string;
  projectName: string;
  type: "blocks" | "blocked-by" | "related";
  health: "green" | "yellow" | "red" | "neutral";
  description: string;
  dependencyScope?: "project" | "external" | "unresolved";
  targetProjectName?: string;
  impactIfDelayed?: string;
  financialImpact?: number;
  id?: string;
  targetProjectId?: string;
  name?: string;
}

// Priority levels for project prioritization
export type ProjectPriority = "critical" | "high" | "medium" | "low";

// Enriched project combining PMO metrics with Portfolio-level detail
export interface EnrichedProject {
  id: string;
  name: string;
  bu: string; // Business Unit / Group Function Portfolio
  divisionId?: string; // Division ID from database (e.g., div-motor)
  
  // Rich descriptive fields
  description: string;
  expectedROI: string;
  roiValue: number | null; // Expected ROI percentage, never monetary value
  priority: ProjectPriority;
  aiRecommendation: string;
  
  // PMO tracking fields — actual values returned by /api/projects/enriched
  status: string;
  recordedDeliveryStatus?: string;
  budget: { spent: number | null; total: number | null; unit: string };
  timeline: { elapsed: number; total: number; unit: string };
  deliverables: { completed: number; total: number };
  risks: string[];
  nextMilestone: string;
  
  // SAFe 6.0 metrics
  safe: SAFeMetrics;
  safeStage: SAFePortfolioStage;
  
  // SAFe 6.0 Hierarchy (Full Depth)
  artName?: string; // Agile Release Train name
  portfolioTheme?: string; // Strategic theme
  features?: Feature[]; // Features with nested stories and tasks
  resources?: Resource[]; // Team allocation
  milestones?: Milestone[]; // PI milestones with deliverables
  safeDependencies?: Dependency[]; // Cross-project dependencies (SAFe format)
  financials?: Financials; // Detailed financials including ROI
  currentPI?: number; // Current Program Increment (1-4)
  totalPIs?: number; // Total planned PIs
  velocity?: number; // Story points per sprint
  burndownHealth?: number; // 0-100
  qualityScore?: number; // 0-100
  
  // AI Enhancement
  aiSignals: AISignal[];
  proactiveActions: ProactiveAction[];
  trendData: TrendPoint[];
  
  // Cross-project dependencies
  dependencies: ProjectDependency[];
  
  // Linked VRO program (if applicable)
  linkedVROProgramId?: string;
  
  // Counts from database (for enriched projects from API)
  featureCount?: number;
  storyCount?: number;
  taskCount?: number;
  dependencyCount?: number;
  projectDependencyCount?: number;
  externalFactorCount?: number;
  unresolvedDependencyCount?: number;
  dependencyRecordCount?: number;
}

// ============================================================================
// ENRICHED PROJECT DATA - All 15 Enterprise Insurance Projects with Full Detail
// ============================================================================

export const enrichedProjects: EnrichedProject[] = [
  // ============================================================================
  // MOTOR INSURANCE - 3 Projects
  // Source: Enterprise Consolidated Interim Financial Report H1 2025
  // ============================================================================
  {
    id: "pmo-mot-001",
    name: "Motor ML Pricing Engine",
    bu: "Motor Insurance",
    description: "Deploying ML/AI-driven pricing engine for MTPL (RC Auto) portfolio with 130+ rating variables, telematics integration, and bonus-malus optimization. Transforms traditional actuarial pricing into real-time AI tariff computation for 10M+ motor policies. Regulatory regulatory compliance for ML-based pricing models required.",
    expectedROI: `${cs()}65m CoR improvement`,
    roiValue: 65,
    priority: "critical",
    aiRecommendation: `ML model detecting 4 micro-segments with adverse selection — early intervention preventing ${cs()}18m reserve deterioration. Regulatory consultation paper on ML pricing due Q2 — prepare model explainability documentation in parallel. Recommend accelerating deployment to remaining MTPL portfolio.`,
    status: "amber",
    budget: { spent: 8.5, total: 12, unit: `${cs()}m` },
    timeline: { elapsed: 8, total: 14, unit: "months" },
    deliverables: { completed: 7, total: 14 },
    risks: ["Regulatory regulatory timeline uncertainty for ML-based pricing", "Telematics data quality below 90% threshold", "Legacy tariff engine decommissioning complexity"],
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
      { type: "warning", message: "Regulatory consultation paper on ML pricing due Q2 — may require model explainability documentation before go-live", confidence: 84, dataSource: "Regulatory intelligence" },
      { type: "opportunity", message: "Telematics data enrichment could improve loss-ratio prediction accuracy by 8%", confidence: 78, dataSource: "Data science analytics" },
      { type: "insight", message: "Major competitor deploying similar ML engine — first-mover advantage window closing", confidence: 72, dataSource: "Market intelligence" }
    ],
    proactiveActions: [
      { id: "pa-001", action: "Prepare Regulatory model explainability documentation in parallel with development", impact: "Avoid 3-month regulatory delay", urgency: "immediate", type: "mitigate" },
      { id: "pa-002", action: "Escalate telematics data quality remediation to IT infrastructure team", impact: "Unlock 8% accuracy improvement", urgency: "this-week", type: "escalate" },
      { id: "pa-003", action: "Commission competitive pricing benchmark vs competitor ML engine", impact: "Validate pricing competitiveness", urgency: "this-month", type: "investigate" }
    ],
    trendData: [{ week: "W30", value: 38 }, { week: "W31", value: 41 }, { week: "W32", value: 44 }, { week: "W33", value: 46 }, { week: "W34", value: 48 }],
    dependencies: [
      { projectId: "pmo-mot-002", projectName: "Telematics Connected Insurance", type: "blocked-by", health: "yellow", description: "Requires telematics driving scores for UBI pricing", impactIfDelayed: "Cannot deploy behavior-based pricing models" },
      { projectId: "pmo-an-001", projectName: "Agency CRM Modernization", type: "related", health: "green", description: "Pricing API must integrate with agency quoting workflow", impactIfDelayed: "Agents cannot access new pricing in CRM" }
    ],
    linkedVROProgramId: "vro-motor-001"
  },
  {
    id: "pmo-mot-002",
    name: "Telematics Connected Insurance",
    bu: "Motor Insurance",
    description: "Building IoT/UBI (Usage-Based Insurance) platform integrating Enterprise's Smart Move telematics devices with real-time driving behavior analytics, crash detection, and stolen vehicle recovery. Platform consolidates 10M+ connected vehicles for behavior-based risk segmentation and premium personalization.",
    expectedROI: `${cs()}35m claims reduction`,
    roiValue: 35,
    priority: "high",
    aiRecommendation: "Early pilot data shows 15% fewer claims among telematics users — exceeding 12% target. UBI pricing model could attract younger demographic with 25% premium discount. Recommend expanding pilot to 25,000 policies ahead of schedule.",
    status: "green",
    budget: { spent: 5.2, total: 8, unit: `${cs()}m` },
    timeline: { elapsed: 7, total: 12, unit: "months" },
    deliverables: { completed: 8, total: 12 },
    risks: ["OBD-II device supplier lead time for scaled deployment", "Mobile app store approval delays for companion app", "GDPR consent management for driving data"],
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
      { id: "pa-005", action: "Negotiate volume discount with OBD-II device supplier for scaled rollout", impact: `${cs()}0.3m device cost savings`, urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W22", value: 58 }, { week: "W23", value: 63 }, { week: "W24", value: 68 }, { week: "W25", value: 72 }, { week: "W26", value: 76 }],
    dependencies: [
      { projectId: "pmo-mot-001", projectName: "Motor ML Pricing Engine", type: "blocks", health: "green", description: "Driving scores feed into pricing engine", impactIfDelayed: "Pricing engine limited to traditional variables" },
      { projectId: "pmo-mot-003", projectName: "Motor Claims Digital Journey", type: "related", health: "green", description: "Crash detection feeds FNOL automation", impactIfDelayed: "Manual FNOL process continues" }
    ],
    linkedVROProgramId: "vro-motor-001"
  },
  {
    id: "pmo-mot-003",
    name: "Motor Claims Digital Journey",
    bu: "Motor Insurance",
    description: "End-to-end digital motor claims journey from FNOL through settlement. Includes AI-powered damage assessment from photos, automated body shop network integration, and real-time claims tracking for policyholders. Targeting 85% straight-through processing rate for standard motor claims.",
    expectedROI: `${cs()}28m processing savings`,
    roiValue: 28,
    priority: "high",
    aiRecommendation: `AI triage model achieving 88% accuracy on motor claims — exceeding 85% target threshold. Extending AI automation to non-motor claims could yield additional ${cs()}2m annual savings. Recommend integrating crash detection from telematics for automated FNOL.`,
    status: "green",
    budget: { spent: 3.8, total: 6, unit: `${cs()}m` },
    timeline: { elapsed: 6, total: 10, unit: "months" },
    deliverables: { completed: 7, total: 12 },
    risks: ["AI model accuracy validation for edge-case claims", "Integration with existing claims management workflow", "Body shop network onboarding pace"],
    nextMilestone: "AI claims triage pilot with 5,000 claims - Week 30",
    safe: {
      velocity: 52,
      predictability: 87,
      flowEfficiency: 74,
      currentPI: "PI 25.1",
      epicId: "EPIC-MOT-103",
      epicName: "Claims Digital Excellence",
      epicProgress: 58,
      okr: { objective: "Reduce average claims processing time by 40%", keyResult: "Achieve 85% straight-through processing rate", progress: 56 },
      piTrend: [{ pi: "PI 24.3", velocity: 44, predictability: 80 }, { pi: "PI 24.4", velocity: 47, predictability: 83 }, { pi: "PI 25.1", velocity: 52, predictability: 87 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "insight", message: "AI triage model achieving 88% accuracy on motor claims — exceeding 85% target threshold", confidence: 93, dataSource: "Claims analytics" },
      { type: "opportunity", message: "Integrating telematics crash detection could automate 30% of FNOL submissions", confidence: 80, dataSource: "Process mining analytics" }
    ],
    proactiveActions: [
      { id: "pa-006", action: "Expand AI claims model training dataset with edge-case scenarios", impact: "Improve accuracy to 92%+", urgency: "this-week", type: "accelerate" },
      { id: "pa-007", action: "Integrate telematics crash detection for automated FNOL", impact: "Automate 30% of FNOL", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W24", value: 42 }, { week: "W25", value: 48 }, { week: "W26", value: 52 }, { week: "W27", value: 56 }, { week: "W28", value: 60 }],
    dependencies: [
      { projectId: "pmo-mot-002", projectName: "Telematics Connected Insurance", type: "related", health: "green", description: "Crash detection feeds automated FNOL", impactIfDelayed: "Manual FNOL continues" },
      { projectId: "pmo-ba-003", projectName: "AI Enterprise Efficiency", type: "related", health: "green", description: "Shared AI/ML infrastructure", impactIfDelayed: "Separate AI deployments" }
    ],
    linkedVROProgramId: "vro-motor-001"
  },

  // ============================================================================
  // NON-MOTOR INSURANCE - 3 Projects
  // Source: Enterprise Consolidated Interim Financial Report H1 2025
  // ============================================================================
  {
    id: "pmo-nm-001",
    name: "Nat Cat Model Next Generation",
    bu: "Non-Motor Insurance",
    description: `Catastrophe model recalibration post-2023 major flood events. Rebuilding flood, earthquake, and hail models with updated climate data, satellite imagery, and AI-enhanced damage assessment. ${cs()}2.8B aggregate Nat Cat exposure in key flood-prone regions requires urgent model accuracy improvement to ±5%.`,
    expectedROI: `${cs()}95m risk-adjusted reserve improvement`,
    roiValue: 95,
    priority: "critical",
    aiRecommendation: `CRITICAL: Budget overrun of ${cs()}1.2m — projected to widen without immediate scope control. Model calibration drift detected — flood severity estimates 18% below observed 2023 losses. Escalate to CUO for executive steering on scope and budget. Commission independent model validation using 2023 flood data.`,
    status: "red",
    budget: { spent: 16.2, total: 15, unit: `${cs()}m` },
    timeline: { elapsed: 14, total: 18, unit: "months" },
    deliverables: { completed: 10, total: 18 },
    risks: ["Post-2023 major flood event data calibration incomplete", "Reinsurance treaty renegotiation pending new model outputs", "Vendor dependency on catastrophe model provider", `Budget overrun of ${cs()}1.2m — projected to widen without scope control`],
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
      { type: "warning", message: `Nat Cat exposure concentrated in key flood-prone regions — ${cs()}2.8B aggregate exposure without adequate model coverage`, confidence: 93, dataSource: "Exposure analytics" },
      { type: "warning", message: "Model calibration drift detected — flood severity estimates 18% below observed 2023 losses", confidence: 88, dataSource: "Actuarial validation" },
      { type: "prediction", message: `Budget projected to overrun by additional ${cs()}0.5m without immediate scope control`, confidence: 91, dataSource: "Financial tracking" }
    ],
    proactiveActions: [
      { id: "pa-008", action: "Escalate to CUO — executive steering on Nat Cat model scope and budget", impact: "Contain further overrun", urgency: "immediate", type: "escalate" },
      { id: "pa-009", action: "Commission independent model validation using 2023 major flood event data", impact: "Close 18% calibration gap", urgency: "immediate", type: "mitigate" },
      { id: "pa-010", action: "Identify alternative catastrophe model vendor for backup", impact: "Reduce single-vendor risk", urgency: "this-week", type: "investigate" }
    ],
    trendData: [{ week: "W28", value: 50 }, { week: "W29", value: 46 }, { week: "W30", value: 43 }, { week: "W31", value: 40 }, { week: "W32", value: 38 }],
    dependencies: [
      { projectId: "pmo-nm-002", projectName: "Non-Motor Product Factory", type: "blocks", health: "red", description: "Product factory requires updated Nat Cat models for parametric products", impactIfDelayed: "Parametric product launch delayed 3+ months" },
      { projectId: "pmo-nm-003", projectName: "Property Risk Assessment AI", type: "blocks", health: "yellow", description: "Property AI requires Nat Cat model outputs for risk scoring", impactIfDelayed: "Property underwriting using outdated risk models" }
    ],
    linkedVROProgramId: "vro-nonmotor-001"
  },
  {
    id: "pmo-nm-002",
    name: "Non-Motor Product Factory",
    bu: "Non-Motor Insurance",
    description: "Modular product design platform enabling rapid creation and deployment of insurance products across property, casualty, and specialty lines. API-first architecture for 30% faster time-to-market. Targeting 12 new modular insurance products including parametric Nat Cat covers.",
    expectedROI: `${cs()}45m new revenue opportunity`,
    roiValue: 45,
    priority: "high",
    aiRecommendation: `API-first architecture enabling 40% faster product configuration than legacy. Parametric insurance products could capture ${cs()}45m new market segment. Recommend prioritizing parametric Nat Cat product as first modular launch. Engage legacy system team for API integration sprint.`,
    status: "green",
    budget: { spent: 3.2, total: 5, unit: `${cs()}m` },
    timeline: { elapsed: 5, total: 10, unit: "months" },
    deliverables: { completed: 6, total: 12 },
    risks: ["Integration with legacy policy admin system", "Product configuration complexity for property/casualty lines", "Nat Cat model dependency for parametric products"],
    nextMilestone: "Modular home insurance product launch - Week 30",
    safe: {
      velocity: 53,
      predictability: 87,
      flowEfficiency: 74,
      currentPI: "PI 25.1",
      epicId: "EPIC-NM-202",
      epicName: "Modular Product Factory",
      epicProgress: 50,
      okr: { objective: "Launch 12 new modular insurance products", keyResult: "Achieve 30% faster time-to-market for new products", progress: 48 },
      piTrend: [{ pi: "PI 24.2", velocity: 44, predictability: 79 }, { pi: "PI 24.3", velocity: 47, predictability: 82 }, { pi: "PI 24.4", velocity: 50, predictability: 85 }, { pi: "PI 25.1", velocity: 53, predictability: 87 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "opportunity", message: `Parametric insurance products could capture ${cs()}45m new market segment`, confidence: 79, dataSource: "Market research" },
      { type: "insight", message: "API-first architecture enabling 40% faster product configuration than legacy", confidence: 91, dataSource: "Platform analytics" }
    ],
    proactiveActions: [
      { id: "pa-011", action: "Prioritize parametric Nat Cat product as first modular launch", impact: `${cs()}45m new revenue opportunity`, urgency: "this-month", type: "accelerate" },
      { id: "pa-012", action: "Engage legacy system team for API integration sprint", impact: "Avoid 4-week delay", urgency: "this-week", type: "mitigate" }
    ],
    trendData: [{ week: "W20", value: 28 }, { week: "W21", value: 34 }, { week: "W22", value: 38 }, { week: "W23", value: 42 }, { week: "W24", value: 50 }],
    dependencies: [
      { projectId: "pmo-nm-001", projectName: "Nat Cat Model Next Generation", type: "blocked-by", health: "red", description: "Requires updated Nat Cat models for parametric products", impactIfDelayed: "Parametric product launch delayed" },
      { projectId: "pmo-ba-002", projectName: "Non-Life Distribution Products", type: "related", health: "green", description: "Product factory supplies bancassurance product configurations", impactIfDelayed: "Manual product configuration for bank channel" }
    ],
    linkedVROProgramId: "vro-nonmotor-001"
  },
  {
    id: "pmo-nm-003",
    name: "Property Risk Assessment AI",
    bu: "Non-Motor Insurance",
    description: "AI-powered property underwriting tool using satellite imagery, geospatial data, and building characteristics for automated risk scoring. Enables remote property inspection and real-time underwriting decisions for home and commercial property insurance across the portfolio.",
    expectedROI: `${cs()}18m underwriting efficiency`,
    roiValue: 18,
    priority: "medium",
    aiRecommendation: "Satellite imagery integration showing 85% accuracy on property risk classification. Recommend expanding training dataset with post-flood imagery from recent major events. Integration with Nat Cat model outputs will significantly improve flood zone risk scoring.",
    status: "amber",
    budget: { spent: 2.8, total: 4, unit: `${cs()}m` },
    timeline: { elapsed: 6, total: 12, unit: "months" },
    deliverables: { completed: 5, total: 10 },
    risks: ["Satellite imagery resolution limitations for older properties", "Integration with Nat Cat model outputs pending", "Regulatory approval for AI-based underwriting decisions"],
    nextMilestone: "Property AI pilot with 1,000 assessments - Week 34",
    safe: {
      velocity: 42,
      predictability: 76,
      flowEfficiency: 64,
      currentPI: "PI 24.4",
      epicId: "EPIC-NM-203",
      epicName: "AI Property Intelligence",
      epicProgress: 45,
      okr: { objective: "Automate 60% of property risk assessments", keyResult: "Achieve 90% accuracy in AI risk scoring", progress: 42 },
      piTrend: [{ pi: "PI 24.2", velocity: 36, predictability: 70 }, { pi: "PI 24.3", velocity: 39, predictability: 73 }, { pi: "PI 24.4", velocity: 42, predictability: 76 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "insight", message: "Satellite imagery integration showing 85% accuracy on property risk classification", confidence: 86, dataSource: "AI model validation" },
      { type: "warning", message: "Regulatory review pending for AI-based underwriting — may require human-in-the-loop for high-value properties", confidence: 78, dataSource: "Regulatory monitoring" }
    ],
    proactiveActions: [
      { id: "pa-013", action: "Expand training dataset with post-flood event satellite imagery", impact: "Improve flood zone accuracy by 12%", urgency: "this-week", type: "accelerate" },
      { id: "pa-014", action: "Prepare Regulatory submission for AI underwriting approval with human-in-the-loop safeguards", impact: "Avoid regulatory block", urgency: "this-month", type: "mitigate" }
    ],
    trendData: [{ week: "W26", value: 35 }, { week: "W27", value: 38 }, { week: "W28", value: 40 }, { week: "W29", value: 43 }, { week: "W30", value: 45 }],
    dependencies: [
      { projectId: "pmo-nm-001", projectName: "Nat Cat Model Next Generation", type: "blocked-by", health: "yellow", description: "Requires Nat Cat model outputs for flood zone risk scoring", impactIfDelayed: "Using outdated flood risk models" },
      { projectId: "pmo-ba-003", projectName: "AI Enterprise Efficiency", type: "related", health: "green", description: "Shared AI infrastructure and model serving platform", impactIfDelayed: "Separate AI deployments" }
    ],
    linkedVROProgramId: "vro-nonmotor-001"
  },

  // ============================================================================
  // HEALTH INSURANCE - 3 Projects
  // Source: Enterprise Consolidated Interim Financial Report H1 2025
  // ============================================================================
  {
    id: "pmo-hi-001",
    name: "Health Platform Digital Health Platform",
    bu: "Health Insurance",
    description: "Building a phygital (physical + digital) health ecosystem integrating teleconsultation, digital prescriptions, wellness programs, and provider network management. Health Platform serves 10M+ health insurance beneficiaries with plans to digitalize 80% of health journeys. GDPR health data processing compliance is critical.",
    expectedROI: `${cs()}120m platform revenue`,
    roiValue: 120,
    priority: "critical",
    aiRecommendation: "Users engaging with wellness features show 22% lower claims frequency — strong value case. Telehealth feature demand spiking 35% — accelerate virtual care module. Recommend fast-tracking GDPR health data processing impact assessment to avoid regulatory launch delay.",
    status: "green",
    budget: { spent: 11, total: 18, unit: `${cs()}m` },
    timeline: { elapsed: 8, total: 14, unit: "months" },
    deliverables: { completed: 9, total: 16 },
    risks: ["Healthcare provider network integration complexity", "GDPR health data processing compliance for expanded ecosystem", "Telehealth regulatory framework evolving"],
    nextMilestone: "Digital health ecosystem go-live with 1,500 providers - Week 34",
    safe: {
      velocity: 50,
      predictability: 86,
      flowEfficiency: 72,
      currentPI: "PI 25.1",
      epicId: "EPIC-HI-301",
      epicName: "Health Platform Digital Health Ecosystem",
      epicProgress: 56,
      okr: { objective: "Achieve 500,000 active health platform users", keyResult: "Integrate 2,000 healthcare providers on platform", progress: 52 },
      piTrend: [{ pi: "PI 24.2", velocity: 42, predictability: 78 }, { pi: "PI 24.3", velocity: 45, predictability: 81 }, { pi: "PI 24.4", velocity: 48, predictability: 84 }, { pi: "PI 25.1", velocity: 50, predictability: 86 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "insight", message: "Users engaging with wellness features show 22% lower claims frequency — value case strengthening", confidence: 88, dataSource: "Health analytics" },
      { type: "opportunity", message: "Telehealth feature demand spiking 35% — accelerate virtual care module for Health Platform", confidence: 82, dataSource: "User analytics" },
      { type: "prediction", message: "Platform projected to reach 500K active users by Q3 if telehealth module launches on schedule", confidence: 79, dataSource: "Growth analytics" }
    ],
    proactiveActions: [
      { id: "pa-015", action: "Fast-track GDPR health data processing impact assessment for expanded platform", impact: "Avoid regulatory launch delay", urgency: "this-week", type: "mitigate" },
      { id: "pa-016", action: "Prioritize telehealth module in next PI to capture growing demand", impact: "Capture 35% demand spike", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W24", value: 40 }, { week: "W25", value: 45 }, { week: "W26", value: 50 }, { week: "W27", value: 54 }, { week: "W28", value: 58 }],
    dependencies: [
      { projectId: "pmo-hi-002", projectName: "Healthcare Provider Network Expansion", type: "related", health: "green", description: "Provider network feeds platform availability", impactIfDelayed: "Limited provider coverage at launch" },
      { projectId: "pmo-hi-003", projectName: "Corporate Wellness Platform", type: "blocks", health: "green", description: "Wellness platform built on digital health ecosystem", impactIfDelayed: "Corporate wellness delayed" }
    ],
    linkedVROProgramId: "vro-health-001"
  },
  {
    id: "pmo-hi-002",
    name: "Healthcare Provider Network Expansion",
    bu: "Health Insurance",
    description: "Expanding Health Platform's healthcare provider network to 3,000+ providers nationwide, including specialists, clinics, diagnostic centers, and pharmacies. Digital onboarding, real-time authorization, and electronic claims settlement for network providers.",
    expectedROI: `${cs()}32m network efficiency`,
    roiValue: 32,
    priority: "high",
    aiRecommendation: "Provider onboarding pace at 85 providers/month — on track for 3,000 target. Geographic coverage analysis shows gap in southern regions — recommend targeted recruitment in underserved provinces. Digital authorization reducing average wait time from 72h to 4h.",
    status: "green",
    budget: { spent: 4.5, total: 6, unit: `${cs()}m` },
    timeline: { elapsed: 7, total: 12, unit: "months" },
    deliverables: { completed: 8, total: 12 },
    risks: ["Provider adoption resistance in underserved regions", "Integration with diverse provider IT systems", "Solvency II capital requirements for expanded health portfolio"],
    nextMilestone: "2,500th provider onboarded - Week 30",
    safe: {
      velocity: 48,
      predictability: 84,
      flowEfficiency: 71,
      currentPI: "PI 25.1",
      epicId: "EPIC-HI-302",
      epicName: "Provider Network Excellence",
      epicProgress: 67,
      okr: { objective: "Expand provider network to 3,000+", keyResult: "Achieve 90% geographic coverage across all regions", progress: 65 },
      piTrend: [{ pi: "PI 24.2", velocity: 40, predictability: 76 }, { pi: "PI 24.3", velocity: 43, predictability: 79 }, { pi: "PI 24.4", velocity: 46, predictability: 82 }, { pi: "PI 25.1", velocity: 48, predictability: 84 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "insight", message: "Digital authorization reducing average wait time from 72h to 4h — provider satisfaction improving", confidence: 90, dataSource: "Provider analytics" },
      { type: "warning", message: "Geographic coverage gap in southern regions — 12 provinces with <5 providers", confidence: 85, dataSource: "Network coverage analysis" }
    ],
    proactiveActions: [
      { id: "pa-017", action: "Launch targeted provider recruitment campaign in underserved provinces", impact: "Close southern region coverage gap", urgency: "this-week", type: "accelerate" },
      { id: "pa-018", action: "Simplify provider onboarding for small clinics with minimal IT infrastructure", impact: "Increase onboarding conversion by 20%", urgency: "this-month", type: "mitigate" }
    ],
    trendData: [{ week: "W22", value: 52 }, { week: "W23", value: 56 }, { week: "W24", value: 60 }, { week: "W25", value: 64 }, { week: "W26", value: 67 }],
    dependencies: [
      { projectId: "pmo-hi-001", projectName: "Health Platform Digital Health Platform", type: "related", health: "green", description: "Provider network feeds platform availability", impactIfDelayed: "Platform launches with limited provider coverage" }
    ],
    linkedVROProgramId: "vro-health-001"
  },
  {
    id: "pmo-hi-003",
    name: "Corporate Wellness Platform",
    bu: "Health Insurance",
    description: "Developing SME-focused corporate wellness packages combining health insurance, prevention programs, and employee well-being analytics. Targeting 5,000 SME clients with modular health packages. Integration with Health Platform digital health ecosystem.",
    expectedROI: `${cs()}15m new SME revenue`,
    roiValue: 15,
    priority: "medium",
    aiRecommendation: `SME market analysis shows ${cs()}15m addressable segment in key regions. Prevention-focused packages showing 18% lower claims frequency. Recommend pilot with 200 SMEs before full launch. GDPR compliance for employee health data requires careful handling.`,
    status: "amber",
    budget: { spent: 1.8, total: 3.5, unit: `${cs()}m` },
    timeline: { elapsed: 5, total: 12, unit: "months" },
    deliverables: { completed: 4, total: 10 },
    risks: ["SME adoption pace uncertain", "GDPR employee health data processing complexity", "Integration with Health Platform platform dependency"],
    nextMilestone: "SME wellness pilot with 200 companies - Week 32",
    safe: {
      velocity: 40,
      predictability: 74,
      flowEfficiency: 62,
      currentPI: "PI 24.4",
      epicId: "EPIC-HI-303",
      epicName: "Corporate Wellness Innovation",
      epicProgress: 40,
      okr: { objective: "Onboard 5,000 SME wellness clients", keyResult: "Achieve 18% claims frequency reduction for wellness participants", progress: 35 },
      piTrend: [{ pi: "PI 24.2", velocity: 34, predictability: 68 }, { pi: "PI 24.3", velocity: 37, predictability: 71 }, { pi: "PI 24.4", velocity: 40, predictability: 74 }]
    },
    safeStage: "analyzing",
    aiSignals: [
      { type: "opportunity", message: `Key region SME segment shows ${cs()}15m addressable market for corporate wellness`, confidence: 76, dataSource: "Market research" },
      { type: "insight", message: "Prevention-focused packages showing 18% lower claims frequency in pilot group", confidence: 83, dataSource: "Health analytics" }
    ],
    proactiveActions: [
      { id: "pa-019", action: "Launch SME pilot with 200 companies in target regions", impact: "Validate product-market fit", urgency: "this-month", type: "investigate" },
      { id: "pa-020", action: "Complete GDPR employee health data processing framework", impact: "Avoid regulatory compliance issues", urgency: "this-week", type: "mitigate" }
    ],
    trendData: [{ week: "W24", value: 28 }, { week: "W25", value: 32 }, { week: "W26", value: 35 }, { week: "W27", value: 38 }, { week: "W28", value: 40 }],
    dependencies: [
      { projectId: "pmo-hi-001", projectName: "Health Platform Digital Health Platform", type: "blocked-by", health: "green", description: "Built on Health Platform digital health ecosystem", impactIfDelayed: "Standalone wellness platform required" }
    ],
    linkedVROProgramId: "vro-health-001"
  },

  // ============================================================================
  // AGENCY NETWORK - 3 Projects
  // Source: Enterprise Consolidated Interim Financial Report H1 2025
  // ============================================================================
  {
    id: "pmo-an-001",
    name: "Agency CRM Modernization",
    bu: "Agency Network",
    description: "Deploying new CRM platform across 2,500 Enterprise agencies replacing 12 legacy systems. Includes 360° customer view, cross-selling engine, automated policy renewals, and mobile-first agent workspace. Targeting 85% agency adoption and 50% reduction in policy issuance time.",
    expectedROI: `${cs()}55m distribution efficiency`,
    roiValue: 55,
    priority: "critical",
    aiRecommendation: "Agent adoption survey shows only 58% positive sentiment — change management acceleration needed urgently. Top-performing 20% of agencies already using mobile CRM features — create champion network. Data migration from 12 legacy systems projected to take 6 weeks longer without additional ETL resources.",
    status: "amber",
    budget: { spent: 6.5, total: 10, unit: `${cs()}m` },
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
      { id: "pa-021", action: "Launch agency champion program with top-performing agents as ambassadors", impact: "Increase adoption from 58% to 80%+", urgency: "immediate", type: "accelerate" },
      { id: "pa-022", action: "Request additional ETL development resources for data migration", impact: "Avoid 6-week delay", urgency: "this-week", type: "escalate" },
      { id: "pa-023", action: "Deploy in-app training and guided walkthroughs to reduce classroom sessions", impact: "Cut training time by 40%", urgency: "this-month", type: "mitigate" }
    ],
    trendData: [{ week: "W26", value: 40 }, { week: "W27", value: 43 }, { week: "W28", value: 45 }, { week: "W29", value: 47 }, { week: "W30", value: 50 }],
    dependencies: [
      { projectId: "pmo-an-002", projectName: "Digital Quotation Engine", type: "blocks", health: "green", description: "CRM provides customer context for quotation engine", impactIfDelayed: "Quotation engine lacks customer 360° view" },
      { projectId: "pmo-mot-001", projectName: "Motor ML Pricing Engine", type: "related", health: "green", description: "CRM integrates with pricing API for agent quoting", impactIfDelayed: "Agents use legacy quoting tools" }
    ],
    linkedVROProgramId: "vro-agency-001"
  },
  {
    id: "pmo-an-002",
    name: "Digital Quotation Engine",
    bu: "Agency Network",
    description: "Real-time quotation engine for agents enabling instant multi-product quotes across motor, home, health, and commercial lines. Integrates with ML pricing engines and product factory for dynamic tariff computation. Targeting sub-30-second quote generation.",
    expectedROI: `${cs()}22m conversion improvement`,
    roiValue: 22,
    priority: "high",
    aiRecommendation: "Pilot agents using digital quotation showing 25% higher conversion rates vs legacy quoting. Multi-product bundling recommendations increasing average premium by 18%. Recommend integrating cross-sell engine with CRM customer 360° data.",
    status: "green",
    budget: { spent: 2.8, total: 4, unit: `${cs()}m` },
    timeline: { elapsed: 5, total: 10, unit: "months" },
    deliverables: { completed: 6, total: 10 },
    risks: ["Integration with multiple pricing engines across BUs", "Real-time performance under peak load", "Agent training on multi-product quoting"],
    nextMilestone: "Multi-product quotation pilot - Week 28",
    safe: {
      velocity: 50,
      predictability: 85,
      flowEfficiency: 73,
      currentPI: "PI 25.1",
      epicId: "EPIC-AN-402",
      epicName: "Intelligent Quotation Platform",
      epicProgress: 60,
      okr: { objective: "Deploy real-time multi-product quotation", keyResult: "Achieve sub-30-second quote generation for 90% of products", progress: 58 },
      piTrend: [{ pi: "PI 24.2", velocity: 42, predictability: 78 }, { pi: "PI 24.3", velocity: 45, predictability: 81 }, { pi: "PI 24.4", velocity: 48, predictability: 83 }, { pi: "PI 25.1", velocity: 50, predictability: 85 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "insight", message: "Pilot agents using digital quotation showing 25% higher conversion rates", confidence: 91, dataSource: "Sales analytics" },
      { type: "opportunity", message: "Multi-product bundling recommendations increasing average premium by 18%", confidence: 84, dataSource: "Cross-sell analytics" }
    ],
    proactiveActions: [
      { id: "pa-024", action: "Integrate cross-sell engine with CRM customer 360° data", impact: "Increase average premium by 18%", urgency: "this-week", type: "accelerate" },
      { id: "pa-025", action: "Load test quotation engine for peak renewal season", impact: "Ensure sub-30s performance under load", urgency: "this-month", type: "mitigate" }
    ],
    trendData: [{ week: "W22", value: 42 }, { week: "W23", value: 48 }, { week: "W24", value: 52 }, { week: "W25", value: 56 }, { week: "W26", value: 60 }],
    dependencies: [
      { projectId: "pmo-an-001", projectName: "Agency CRM Modernization", type: "blocked-by", health: "green", description: "Requires CRM customer 360° view for contextual quoting", impactIfDelayed: "Limited cross-sell capabilities" },
      { projectId: "pmo-mot-001", projectName: "Motor ML Pricing Engine", type: "related", health: "yellow", description: "Requires ML pricing API for real-time motor quotes", impactIfDelayed: "Falls back to legacy tariff engine" }
    ],
    linkedVROProgramId: "vro-agency-001"
  },
  {
    id: "pmo-an-003",
    name: "Agent Training Academy Platform",
    bu: "Agency Network",
    description: "Digital learning platform for 2,500+ Enterprise agencies providing product training, regulatory compliance (Regulatory), sales techniques, and digital tool adoption modules. Gamified learning paths with certification tracking and Regulatory CPD compliance.",
    expectedROI: `${cs()}8m training efficiency`,
    roiValue: 8,
    priority: "medium",
    aiRecommendation: "Agents completing digital training modules showing 30% faster CRM adoption. Regulatory CPD compliance tracking automated — reducing administrative burden by 60%. Recommend mandatory digital onboarding for new CRM rollout to accelerate adoption.",
    status: "green",
    budget: { spent: 1.2, total: 2.5, unit: `${cs()}m` },
    timeline: { elapsed: 4, total: 10, unit: "months" },
    deliverables: { completed: 5, total: 10 },
    risks: ["Agent engagement with digital learning vs classroom preference", "Regulatory CPD compliance requirements evolving", "Content localization for diverse agency profiles"],
    nextMilestone: "Platform launch with 50 training modules - Week 26",
    safe: {
      velocity: 46,
      predictability: 82,
      flowEfficiency: 70,
      currentPI: "PI 25.1",
      epicId: "EPIC-AN-403",
      epicName: "Agent Development Platform",
      epicProgress: 50,
      okr: { objective: "Achieve 80% agent engagement with digital training", keyResult: "100% Regulatory CPD compliance via platform", progress: 48 },
      piTrend: [{ pi: "PI 24.2", velocity: 38, predictability: 74 }, { pi: "PI 24.3", velocity: 41, predictability: 77 }, { pi: "PI 24.4", velocity: 44, predictability: 80 }, { pi: "PI 25.1", velocity: 46, predictability: 82 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "insight", message: "Agents completing digital modules showing 30% faster CRM adoption", confidence: 87, dataSource: "Learning analytics" },
      { type: "opportunity", message: "Gamified learning increasing completion rates by 45% vs traditional e-learning", confidence: 80, dataSource: "Engagement analytics" }
    ],
    proactiveActions: [
      { id: "pa-026", action: "Mandate digital onboarding module for CRM rollout agents", impact: "Accelerate CRM adoption by 30%", urgency: "this-week", type: "accelerate" },
      { id: "pa-027", action: "Add gamification elements to increase agent engagement", impact: "Increase completion rates by 45%", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W20", value: 32 }, { week: "W21", value: 38 }, { week: "W22", value: 42 }, { week: "W23", value: 46 }, { week: "W24", value: 50 }],
    dependencies: [
      { projectId: "pmo-an-001", projectName: "Agency CRM Modernization", type: "related", health: "green", description: "Training content aligned with CRM rollout phases", impactIfDelayed: "Training not synchronized with CRM deployment" }
    ],
    linkedVROProgramId: "vro-agency-001"
  },

  // ============================================================================
  // BANCASSURANCE - 3 Projects
  // Source: Enterprise Consolidated Interim Financial Report H1 2025
  // ============================================================================
  {
    id: "pmo-ba-001",
    name: "Partner Enterprise Portal Platform",
    bu: "Distribution",
    description: `Distribution integration platform (Enterprise Portal) for 1,500 Partner Banca branches enabling insurance product distribution through banking channel. Includes real-time product shelf, automated underwriting, and embedded insurance at point of banking. Targeting ${cs()}500m Non-Life GWP via bancassurance channel.`,
    expectedROI: `${cs()}85m bancassurance revenue`,
    roiValue: 85,
    priority: "critical",
    aiRecommendation: `Partner IT integration timeline at risk — API gateway delivery slipping 3 weeks. Branch staff NPS for platform usability trending below 60 — UX improvement needed before scale. Home insurance bundling at bank mortgage origination could drive ${cs()}80m additional GWP. Recommend escalating to joint steering committee.`,
    status: "amber",
    budget: { spent: 14, total: 22, unit: `${cs()}m` },
    timeline: { elapsed: 10, total: 16, unit: "months" },
    deliverables: { completed: 10, total: 18 },
    risks: ["Partner IT integration timeline dependency for 1,500 branches", "Non-Life product shelf configuration complexity", "Bank branch staff training readiness across distributed network", "Solvency II capital impact of expanded bancassurance book"],
    nextMilestone: "Enterprise Portal pilot launch at 50 Partner branches - Week 34",
    safe: {
      velocity: 44,
      predictability: 76,
      flowEfficiency: 63,
      currentPI: "PI 25.1",
      epicId: "EPIC-BA-501",
      epicName: "Distribution Scaling Engine",
      epicProgress: 46,
      okr: { objective: `Achieve ${cs()}500m Non-Life GWP via bancassurance`, keyResult: "Onboard 1,500 Partner branches on Enterprise Portal platform", progress: 40 },
      piTrend: [{ pi: "PI 24.2", velocity: 37, predictability: 70 }, { pi: "PI 24.3", velocity: 39, predictability: 72 }, { pi: "PI 24.4", velocity: 42, predictability: 74 }, { pi: "PI 25.1", velocity: 44, predictability: 76 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "warning", message: "Partner IT integration timeline at risk — API gateway delivery slipping 3 weeks", confidence: 86, dataSource: "Integration monitoring" },
      { type: "opportunity", message: `Home insurance bundling at bank mortgage origination could drive ${cs()}80m additional GWP`, confidence: 83, dataSource: "Distribution analytics" },
      { type: "prediction", message: "Branch staff NPS for platform usability trending below 60 — UX improvement needed before scale", confidence: 79, dataSource: "User feedback analytics" }
    ],
    proactiveActions: [
      { id: "pa-028", action: "Escalate Partner API gateway delivery to joint steering committee", impact: "Prevent 3-week pilot delay", urgency: "immediate", type: "escalate" },
      { id: "pa-029", action: "Deploy simplified UX for Non-Life product shelf based on branch feedback", impact: "Improve staff NPS to 75+", urgency: "this-week", type: "mitigate" },
      { id: "pa-030", action: "Design mortgage-linked home insurance bundle for Partner launch", impact: `${cs()}80m additional GWP opportunity`, urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W26", value: 36 }, { week: "W27", value: 40 }, { week: "W28", value: 43 }, { week: "W29", value: 45 }, { week: "W30", value: 47 }],
    dependencies: [
      { projectId: "pmo-ba-002", projectName: "Non-Life Distribution Products", type: "related", health: "green", description: "Product suite configures Enterprise Portal product shelf", impactIfDelayed: "Limited product availability at launch" },
      { projectId: "pmo-nm-002", projectName: "Non-Motor Product Factory", type: "blocked-by", health: "green", description: "Product factory supplies modular product configurations", impactIfDelayed: "Manual product configuration for bank channel" }
    ],
    linkedVROProgramId: "vro-banca-001"
  },
  {
    id: "pmo-ba-002",
    name: "Non-Life Distribution Products",
    bu: "Distribution",
    description: "Insurance product suite designed specifically for bank distribution channel. Includes simplified home, health, cyber, and SME products optimized for bank branch selling. Products designed for embedded insurance at point of banking transaction (mortgage, loan, account opening).",
    expectedROI: `${cs()}42m product revenue`,
    roiValue: 42,
    priority: "high",
    aiRecommendation: `Simplified home insurance product showing 3x higher conversion than standard agency product in pilot branches. Cyber insurance for SME banking clients represents untapped ${cs()}25m market. Recommend launching cyber product alongside mortgage-linked home insurance for Partner pilot.`,
    status: "green",
    budget: { spent: 5.5, total: 8, unit: `${cs()}m` },
    timeline: { elapsed: 6, total: 12, unit: "months" },
    deliverables: { completed: 7, total: 12 },
    risks: ["Product simplification vs coverage adequacy balance", "Regulatory product approval timelines", "Bank compliance review process"],
    nextMilestone: "3 bancassurance products Regulatory approved - Week 28",
    safe: {
      velocity: 49,
      predictability: 84,
      flowEfficiency: 72,
      currentPI: "PI 25.1",
      epicId: "EPIC-BA-502",
      epicName: "Distribution Product Suite",
      epicProgress: 58,
      okr: { objective: "Launch 8 bancassurance-optimized products", keyResult: "Achieve 40% conversion rate in bank channel", progress: 55 },
      piTrend: [{ pi: "PI 24.2", velocity: 41, predictability: 76 }, { pi: "PI 24.3", velocity: 44, predictability: 79 }, { pi: "PI 24.4", velocity: 47, predictability: 82 }, { pi: "PI 25.1", velocity: 49, predictability: 84 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "insight", message: "Simplified home insurance showing 3x higher conversion than standard agency product in pilot", confidence: 89, dataSource: "Sales analytics" },
      { type: "opportunity", message: `Cyber insurance for SME banking clients represents untapped ${cs()}25m market`, confidence: 77, dataSource: "Market research" }
    ],
    proactiveActions: [
      { id: "pa-031", action: "Launch cyber insurance product alongside mortgage-linked home for Partner pilot", impact: `Capture ${cs()}25m untapped market`, urgency: "this-week", type: "accelerate" },
      { id: "pa-032", action: "Streamline Regulatory product approval process with pre-submission consultation", impact: "Reduce approval time by 4 weeks", urgency: "this-month", type: "mitigate" }
    ],
    trendData: [{ week: "W22", value: 40 }, { week: "W23", value: 46 }, { week: "W24", value: 50 }, { week: "W25", value: 54 }, { week: "W26", value: 58 }],
    dependencies: [
      { projectId: "pmo-ba-001", projectName: "Partner Enterprise Portal Platform", type: "related", health: "green", description: "Products configured for Enterprise Portal platform distribution", impactIfDelayed: "Products available but no distribution platform" },
      { projectId: "pmo-nm-002", projectName: "Non-Motor Product Factory", type: "related", health: "green", description: "Leverages modular product factory for rapid configuration", impactIfDelayed: "Manual product configuration" }
    ],
    linkedVROProgramId: "vro-banca-001"
  },
  {
    id: "pmo-ba-003",
    name: "AI Enterprise Efficiency",
    bu: "Distribution",
    description: "AI/ML automation across insurance operations including claims triage, document processing, fraud detection, and customer service automation. Enterprise-wide AI platform serving all business units with shared model serving infrastructure, MLOps pipeline, and Solvency II model governance framework.",
    expectedROI: `${cs()}75m operational efficiency`,
    roiValue: 75,
    priority: "high",
    aiRecommendation: `AI claims triage achieving 88% accuracy on motor claims — exceeding 85% target. Document OCR automation reducing processing time by 65%. Fraud detection model identifying ${cs()}12m suspicious claims annually. Recommend extending AI automation to non-motor claims for additional ${cs()}2m annual savings.`,
    status: "green",
    budget: { spent: 7, total: 12, unit: `${cs()}m` },
    timeline: { elapsed: 7, total: 14, unit: "months" },
    deliverables: { completed: 8, total: 14 },
    risks: ["AI model governance for Solvency II compliance", "Data quality across diverse operational systems", "Change management for AI-augmented workflows"],
    nextMilestone: "Enterprise AI platform go-live - Week 32",
    safe: {
      velocity: 52,
      predictability: 86,
      flowEfficiency: 74,
      currentPI: "PI 25.1",
      epicId: "EPIC-BA-503",
      epicName: "Enterprise AI Platform",
      epicProgress: 57,
      okr: { objective: "Automate 60% of operational processes with AI", keyResult: `Achieve ${cs()}75m annual operational savings`, progress: 52 },
      piTrend: [{ pi: "PI 24.2", velocity: 43, predictability: 78 }, { pi: "PI 24.3", velocity: 46, predictability: 81 }, { pi: "PI 24.4", velocity: 49, predictability: 84 }, { pi: "PI 25.1", velocity: 52, predictability: 86 }]
    },
    safeStage: "implementing",
    aiSignals: [
      { type: "insight", message: `AI claims triage achieving 88% accuracy — exceeding 85% target. Fraud detection identifying ${cs()}12m suspicious claims`, confidence: 93, dataSource: "AI performance analytics" },
      { type: "opportunity", message: `Extending AI automation to non-motor claims could yield additional ${cs()}2m annual savings`, confidence: 80, dataSource: "Process mining analytics" },
      { type: "prediction", message: `Enterprise AI platform projected to deliver ${cs()}75m savings within 18 months of full deployment`, confidence: 85, dataSource: "Business case tracking" }
    ],
    proactiveActions: [
      { id: "pa-033", action: "Extend AI claims model to non-motor claims with expanded training data", impact: `${cs()}2m additional annual savings`, urgency: "this-week", type: "accelerate" },
      { id: "pa-034", action: "Implement Solvency II model governance framework for all AI models", impact: "Regulatory compliance", urgency: "this-month", type: "mitigate" },
      { id: "pa-035", action: "Deploy AI-powered document OCR across all claims and underwriting workflows", impact: "65% processing time reduction", urgency: "this-month", type: "accelerate" }
    ],
    trendData: [{ week: "W24", value: 40 }, { week: "W25", value: 46 }, { week: "W26", value: 50 }, { week: "W27", value: 54 }, { week: "W28", value: 57 }],
    dependencies: [
      { projectId: "pmo-mot-003", projectName: "Motor Claims Digital Journey", type: "related", health: "green", description: "Shared AI/ML infrastructure for claims automation", impactIfDelayed: "Separate AI deployments" },
      { projectId: "pmo-nm-003", projectName: "Property Risk Assessment AI", type: "related", health: "green", description: "Shared model serving platform", impactIfDelayed: "Independent AI infrastructure" }
    ],
    linkedVROProgramId: "vro-tech-001"
  }
];

// ============================================================================
// LEGACY PROJECT MAPPINGS - For backward compatibility
// ============================================================================

// Map Enterprise insurance segments
export const buMapping: Record<string, string> = {
  'Motor Insurance': 'Motor Insurance',
  'Non-Motor Insurance': 'Non-Motor Insurance',
  'Health Insurance': 'Health Insurance',
  'Agency Network': 'Agency Network',
  'Distribution': 'Distribution'
};

// Get projects by Enterprise business unit
export function getProjectsByBU(bu: string): EnrichedProject[] {
  const mappedBU = buMapping[bu] || bu;
  return enrichedProjects.filter(p => p.bu === mappedBU);
}

// ============================================================================
// INSURANCE PROJECTS - 15 projects across 5 insurance segments
// The following section provides compatibility layer for any legacy code
// ============================================================================

// Legacy project type alias for backward compatibility
export type { EnrichedProject as Project };

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

// Get all projects
export function getAllProjects(): EnrichedProject[] {
  return enrichedProjects;
}

// Get project by ID
export function getProjectById(id: string): EnrichedProject | undefined {
  return enrichedProjects.find(p => p.id === id);
}

// Get projects by status
export function getProjectsByStatus(status: "green" | "amber" | "red"): EnrichedProject[] {
  return enrichedProjects.filter(p => p.status === status);
}

// Get critical projects
export function getCriticalProjects(): EnrichedProject[] {
  return enrichedProjects.filter(p => p.priority === "critical");
}

// Get projects with dependencies on a specific project
export function getProjectDependents(projectId: string): EnrichedProject[] {
  return enrichedProjects.filter(p => 
    p.dependencies.some(d => d.projectId === projectId)
  );
}

// ============================================================================
// HELPER FUNCTIONS (CONTINUED)
// ============================================================================

// Get all unique business units
export const getBusinessUnits = (): string[] => {
  return Array.from(new Set(enrichedProjects.map(p => p.bu)));
};

// Get all unique SAFe stages
export const getSafeStages = (): SAFePortfolioStage[] => {
  return ["funnel", "reviewing", "analyzing", "portfolio-backlog", "implementing", "done"];
};

// Get stage display label
export const getStageLabel = (stage: SAFePortfolioStage): string => {
  const labels: Record<SAFePortfolioStage, string> = {
    "funnel": "Funnel",
    "reviewing": "Reviewing",
    "analyzing": "Analyzing",
    "portfolio-backlog": "Backlog",
    "implementing": "Implementing",
    "done": "Done"
  };
  return labels[stage];
};

// Filter projects by stage
export const getProjectsByStage = (stage: SAFePortfolioStage): EnrichedProject[] => {
  return enrichedProjects.filter(p => p.safeStage === stage);
};

// Get all dependencies for a project
export const getProjectDependencies = (projectId: string): ProjectDependency[] => {
  const project = getProjectById(projectId);
  return project?.dependencies || [];
};

// Get cross-project dependency health summary
export const getDependencyHealthSummary = (): { green: number; yellow: number; red: number } => {
  const allDeps = enrichedProjects.flatMap(p => p.dependencies);
  return {
    green: allDeps.filter(d => d.health === "green").length,
    yellow: allDeps.filter(d => d.health === "yellow").length,
    red: allDeps.filter(d => d.health === "red").length
  };
};

// Summary statistics
export const projectSummary = {
  totalProjects: enrichedProjects.length,
  byStatus: {
    green: enrichedProjects.filter(p => p.status === "green").length,
    amber: enrichedProjects.filter(p => p.status === "amber").length,
    red: enrichedProjects.filter(p => p.status === "red").length
  },
  byPriority: {
    critical: enrichedProjects.filter(p => p.priority === "critical").length,
    high: enrichedProjects.filter(p => p.priority === "high").length,
    medium: enrichedProjects.filter(p => p.priority === "medium").length,
    low: enrichedProjects.filter(p => p.priority === "low").length
  },
  budgetSummary: aggregateProjectBudgets(enrichedProjects.map(p => ({ budgetTotal: p.budget.total, budgetSpent: p.budget.spent, budgetUnit: p.budget.unit }))),
  totalExpectedROI: null,
  dependencyHealth: getDependencyHealthSummary()
};

// ============================================================================
// SAFe HIERARCHY ENRICHMENT
// Links safeProjects data to enrichedProjects for full SAFe 6.0 depth
// ============================================================================

// Mapping from enrichedProject IDs to safeProject IDs (matching safeProjectData.ts exactly)
const projectLinkMapping: Record<string, string> = {
  // Motor Insurance
  "pmo-mot-001": "proj-motor-pricing",         // Motor ML Pricing Engine
  "pmo-mot-002": "proj-motor-telematics",      // Telematics Connected Insurance
  "pmo-mot-003": "proj-motor-claims",          // Motor Claims Digital Journey
  // Non-Motor Insurance
  "pmo-nm-001": "proj-nonmotor-natcat",        // Nat Cat Model Next Generation
  "pmo-nm-002": "proj-nonmotor-products",      // Non-Motor Product Factory
  "pmo-nm-003": "proj-nonmotor-property",      // Property Risk Assessment AI
  // Health Insurance
  "pmo-hi-001": "proj-health-platform",        // Health Platform Digital Health Platform
  "pmo-hi-002": "proj-health-network",         // Healthcare Provider Network Expansion
  "pmo-hi-003": "proj-health-wellness",        // Corporate Wellness Platform
  // Agency Network
  "pmo-an-001": "proj-agency-crm",             // Agency CRM Modernization
  "pmo-an-002": "proj-agency-quotation",       // Digital Quotation Engine
  "pmo-an-003": "proj-agency-training",        // Agent Training Academy Platform
  // Distribution
  "pmo-ba-001": "proj-banca-uniport",          // Partner Enterprise Portal Platform
  "pmo-ba-002": "proj-banca-products",         // Non-Life Distribution Products
  "pmo-ba-003": "proj-banca-ai"                // AI Enterprise Efficiency
};

// Get SAFe hierarchy for an enriched project
export function getSafeHierarchy(projectId: string): SAFeProject | undefined {
  const safeProjectId = projectLinkMapping[projectId];
  if (safeProjectId) {
    return safeProjects.find(sp => sp.id === safeProjectId);
  }
  return undefined;
}

// Get total features count for a project
export function getProjectFeatureCount(projectId: string): number {
  const safeProject = getSafeHierarchy(projectId);
  return safeProject?.features?.length || 0;
}

// Get total stories count for a project (sum of stories across all features)
export function getProjectStoryCount(projectId: string): number {
  const safeProject = getSafeHierarchy(projectId);
  if (!safeProject) return 0;
  return safeProject.features?.reduce((sum, f) => sum + (f.stories?.length || 0), 0) || 0;
}

// Get total tasks count for a project (sum of tasks across all stories)
export function getProjectTaskCount(projectId: string): number {
  const safeProject = getSafeHierarchy(projectId);
  if (!safeProject) return 0;
  return safeProject.features?.reduce((sum, f) => 
    sum + (f.stories?.reduce((s, story) => s + (story.tasks?.length || 0), 0) || 0), 0) || 0;
}

// Get ART name for a project
export function getProjectART(projectId: string): string {
  const safeProject = getSafeHierarchy(projectId);
  return safeProject?.artName || 'Transformation ART';
}

// Get total resources for a project
export function getProjectResources(projectId: string): Resource[] {
  const safeProject = getSafeHierarchy(projectId);
  return safeProject?.resources || [];
}

// Get milestones for a project
export function getProjectMilestones(projectId: string): Milestone[] {
  const safeProject = getSafeHierarchy(projectId);
  return safeProject?.milestones || [];
}

// Summary of SAFe coverage across all projects
export const safeCoverageSummary = {
  projectsWithFullSAFe: Object.keys(projectLinkMapping).length,
  totalProjects: enrichedProjects.length,
  coveragePercentage: Math.round((Object.keys(projectLinkMapping).length / enrichedProjects.length) * 100),
  totalFeatures: safeProjects.reduce((sum, p) => sum + (p.features?.length || 0), 0),
  totalStories: safeProjects.reduce((sum, p) => 
    sum + (p.features?.reduce((fs, f) => fs + (f.stories?.length || 0), 0) || 0), 0),
  totalTasks: safeProjects.reduce((sum, p) => 
    sum + (p.features?.reduce((fs, f) => 
      fs + (f.stories?.reduce((ss, s) => ss + (s.tasks?.length || 0), 0) || 0), 0) || 0), 0)
};

// ============================================================================
// AUTO-ENRICHMENT: Populate SAFe hierarchy fields from safeProjects
// Runs at module load time
// ============================================================================

(function enrichProjectsWithSAFe() {
  enrichedProjects.forEach(project => {
    const safeProject = getSafeHierarchy(project.id);
    if (safeProject) {
      project.artName = safeProject.artName;
      project.portfolioTheme = safeProject.portfolioTheme;
      project.features = safeProject.features;
      project.resources = safeProject.resources;
      project.milestones = safeProject.milestones;
      project.safeDependencies = safeProject.dependencies;
      project.financials = safeProject.financials;
      project.currentPI = safeProject.currentPI;
      project.totalPIs = safeProject.totalPIs;
      project.velocity = safeProject.velocity;
      project.burndownHealth = safeProject.burndownHealth;
      project.qualityScore = safeProject.qualityScore;
    } else {
      // Synthetic SAFe hierarchy for projects without mapping
      const syntheticART = `${project.bu} Transformation ART`;
      project.artName = syntheticART;
      project.portfolioTheme = project.priority === 'critical' ? 'Digital Transformation' : 'Operational Excellence';
      const piMatch = project.safe?.currentPI?.match(/\d+\.(\d+)/);
      project.currentPI = piMatch ? parseInt(piMatch[1]) : 1;
      project.totalPIs = 6;
      project.velocity = project.safe?.velocity || 45;
      project.burndownHealth = project.safe?.flowEfficiency || 70;
      project.qualityScore = project.safe?.predictability || 80;
      // Ensure arrays exist for metric calculations
      project.features = project.features || [];
      project.resources = project.resources || [];
      project.milestones = project.milestones || [];
      project.safeDependencies = project.safeDependencies || [];
    }
  });
})();
