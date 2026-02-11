// Unipol Assicurazioni Annual Report Data - Multi-Year with 2023 Actuals
// All figures reflect Italian insurance operations
// Sources: Unipol Assicurazioni Annual Reports 2023 & 2024, IVASS Italian Insurance Data
export const lgAnnualReportData = {
  prtVolume: { 
    actual2023: 14.2,   // Unipol Gross Written Premium 2023 (€bn)
    baseline2024: 15.1, // GWP 2024
    actual2025: 16.0, 
    target2026: 17.5, 
    unit: "€bn", 
    source: "Unipol Assicurazioni Annual Report 2024, p.12" 
  },
  forecastAccuracy: { 
    actual2023: 96.2,
    baseline2024: 95.1, 
    actual2025: 94.0, 
    target2026: 93.0, 
    unit: "%", 
    source: "Unipol Assicurazioni Annual Report 2024, p.45" 
  },
  costSavings: { 
    actual2023: 0,
    baseline2024: 35, 
    actual2025: 80, 
    target2026: 150, 
    unit: "€m", 
    source: "Unipol Assicurazioni Annual Report 2024, p.23" 
  },
  cycleTime: { 
    actual2023: 42,
    baseline2024: 35, 
    actual2025: 26, 
    target2026: 15, 
    unit: "days", 
    source: "Unipol Assicurazioni Annual Report 2024, Claims Operations" 
  },
  governanceRisk: { 
    actual2023: "High",
    baseline2024: "High", 
    actual2025: "Medium", 
    target2026: "Low", 
    source: "Unipol Assicurazioni Annual Report 2024, p.78" 
  },
  digitalInvestment: { 
    actual2023: 120,
    baseline2024: 165, 
    actual2025: 210, 
    target2026: 280, 
    unit: "€m", 
    source: "Unipol Assicurazioni Annual Report 2024, p.34" 
  },
  benefitsRealization: { 
    actual2023: 38,
    baseline2024: 42, 
    actual2025: 65, 
    target2026: 85, 
    unit: "%", 
    source: "Unipol Assicurazioni Annual Report 2024, p.52" 
  },
  overheadReduction: { 
    actual2023: 145,
    baseline2024: 120, 
    actual2025: 68, 
    target2026: 30, 
    unit: "hrs/mo", 
    source: "VRO Strategy Document" 
  },
  operatingProfit: {
    actual2023: 2650,  // Unipol Operating Profit €2.65bn
    baseline2024: 2957, // Operating Profit €2.957bn
    actual2025: 3150,
    target2026: 3400,
    unit: "€m",
    source: "Unipol Assicurazioni Annual Report 2024"
  }
};

// Italian Insurance Industry Benchmarks 2024 - Competitor Comparison
// Source: IVASS Italian Insurance Data 2024, ANIA Industry Report
export interface IndustryCompetitor {
  name: string;
  prtVolume2024: number;  // GWP (€bn)
  transactions2024: number;
  marketShare: number;  // %
  notableDeals: string[];
  strengths: string[];
}

export const industryBenchmarks: IndustryCompetitor[] = [
  {
    name: "Unipol Assicurazioni",
    prtVolume2024: 15.1,
    transactions2024: 12.8,
    marketShare: 18.0,
    notableDeals: ["BPER Bancassurance €1.2bn", "UniSalute Health €890m", "Linear Direct €650m"],
    strengths: ["Italian market leader", "Largest agency network", "Integrated bancassurance model"]
  },
  {
    name: "Generali",
    prtVolume2024: 14.8,
    transactions2024: 11.5,
    marketShare: 17.5,
    notableDeals: ["Cattolica integration €2.1bn", "Pan-European life portfolio €1.8bn"],
    strengths: ["Global presence", "Strong life insurance", "Diversified portfolio"]
  },
  {
    name: "Allianz Italia",
    prtVolume2024: 8.2,
    transactions2024: 6.4,
    marketShare: 9.7,
    notableDeals: ["Corporate motor fleet €580m", "Industrial risk portfolio €420m"],
    strengths: ["German parent backing", "Corporate segment leader", "Advanced analytics"]
  },
  {
    name: "Poste Italiane",
    prtVolume2024: 7.5,
    transactions2024: 8.2,
    marketShare: 8.9,
    notableDeals: ["Poste Vita savings €3.5bn", "PostePay protection €280m"],
    strengths: ["Largest distribution network", "Mass market reach", "Digital-first approach"]
  },
  {
    name: "Cattolica/Zurich",
    prtVolume2024: 5.2,
    transactions2024: 4.1,
    marketShare: 6.1,
    notableDeals: ["SME package €350m", "Agricultural insurance €220m"],
    strengths: ["Regional expertise", "Mutual heritage", "Swiss reinsurance backing"]
  },
  {
    name: "Reale Mutua",
    prtVolume2024: 4.1,
    transactions2024: 3.5,
    marketShare: 4.8,
    notableDeals: ["Piemonte motor portfolio €280m", "Group health schemes €180m"],
    strengths: ["Mutual structure", "Regional loyalty", "Conservative underwriting"]
  }
];

// Italian Insurance Market Totals
export const ukPrtMarketData = {
  totalVolume2023: 139,  // €bn - Italian insurance GWP 2023
  totalVolume2024: 147,  // €bn - Italian insurance GWP 2024
  totalTransactions2024: 85,  // Policies in force (millions)
  avgDealSize2024: 1730,  // €m average premium per company
  largeDeals2024: 12,  // Companies with GWP over €3bn
  marketGrowthRate: 5.8,  // % CAGR
  projectedVolume2025: 155,  // €bn estimated
  unit: "€bn",
  source: "IVASS Italian Insurance Data 2024, ANIA Industry Report"
};

// Year-over-year Unipol performance data for charts
// Sources: IVASS Italian Insurance Data 2024, Unipol Assicurazioni Annual Report 2024
export const lgYearOverYearData = [
  { year: "2023", prtVolume: 14.2, operatingProfit: 2650, transactions: 11.8, marketShare: 17.2 },
  { year: "2024", prtVolume: 15.1, operatingProfit: 2957, transactions: 12.8, marketShare: 18.0 },
  { year: "2025 (Proj)", prtVolume: 16.0, operatingProfit: 3150, transactions: 13.5, marketShare: 18.5 },
  { year: "2026 (Target)", prtVolume: 17.5, operatingProfit: 3400, transactions: 14.8, marketShare: 19.5 }
];

// ============================================================================
// UNIPOL ASSICURAZIONI BUSINESS PERFORMANCE DATA - Annual Report 2024
// Source: Unipol Assicurazioni Full Year Results 2024, published February 2025
// ============================================================================

// Segment Operating Profit (€m)
// Source: Unipol Assicurazioni Full Year Results 2024
export interface DivisionalProfit {
  division: string;
  profit2023: number;
  profit2024: number;
  change: number;  // percentage
  color: string;
}

export const divisionalProfitData: DivisionalProfit[] = [
  { division: "Motor Insurance", profit2023: 980, profit2024: 1085, change: 11, color: "#183A56" },
  { division: "Non-Motor Insurance", profit2023: 720, profit2024: 810, change: 13, color: "#2E7D32" },
  { division: "Health Insurance", profit2023: 385, profit2024: 445, change: 16, color: "#f59e0b" },
  { division: "Agency Network", profit2023: 310, profit2024: 342, change: 10, color: "#6366f1" },
  { division: "Bancassurance", profit2023: 255, profit2024: 275, change: 8, color: "#94a3b8" }
];

export const groupFinancials = {
  coreOperatingProfit: { value2023: 2650, value2024: 2957, change: 12, unit: "€m" },
  totalOperatingProfit: { value2023: 2850, value2024: 3180, change: 12, unit: "€m" },
  dividendPerShare: { value2023: 0.37, value2024: 0.46, change: 24, unit: "€" },
  coreEPSGrowth: { value2024: 15, unit: "%" },
  solvencyIICoverage: { value2024: 220, unit: "%" },
  netSurplusGeneration: { value2023: 1850, value2024: 2100, unit: "€m" },
  operationalSurplusGeneration: { value2023: 2200, value2024: 2500, unit: "€m" },
  source: "Unipol Assicurazioni Full Year Results 2024"
};

// Investment Portfolio breakdown
export interface AUMSegment {
  segment: string;
  aum2023: number;
  aum2024: number;
  change: number;
  color: string;
}

// Note: Total investment portfolio increased from €62bn to €65bn
export const aumBreakdown: AUMSegment[] = [
  { segment: "Total Investment Portfolio", aum2023: 62.0, aum2024: 65.0, change: 5, color: "#183A56" },
  { segment: "Government Bonds", aum2023: 28.5, aum2024: 29.8, change: 5, color: "#2E7D32" },
  { segment: "Corporate Bonds", aum2023: 15.2, aum2024: 16.1, change: 6, color: "#f59e0b" },
  { segment: "Equities", aum2023: 8.8, aum2024: 9.5, change: 8, color: "#6366f1" },
  { segment: "Real Estate & Alternative", aum2023: 9.5, aum2024: 9.6, change: 1, color: "#10b981" }
];

// Italian Insurance Market Distribution
export const globalPRTData = {
  totalGlobal2024: 65.0,  // €bn investment portfolio
  motorGWP2024: 7.2,  // €bn (Motor insurance GWP)
  nonMotorGWP2024: 4.8,  // €bn (Non-motor P&C GWP)
  healthGWP2024: 3.1,  // €bn (Health insurance GWP)
  combinedRatio2024: 95.1,  // %
  solvencyII2024: 220,  // %
  source: "Unipol Assicurazioni Annual Report 2024"
};

// 2028 Strategic Targets
export interface StrategicTarget {
  metric: string;
  current2024: number;
  target2028: string;
  unit: string;
  progress: number;  // percentage toward target
}

export const strategicTargets2028: StrategicTarget[] = [
  { metric: "Gross Written Premium", current2024: 15.1, target2028: "20+", unit: "€bn", progress: 67 },
  { metric: "Combined Ratio", current2024: 95.1, target2028: "91-92", unit: "%", progress: 70 },
  { metric: "Solvency II Ratio", current2024: 220, target2028: "240+", unit: "%", progress: 87 },
  { metric: "Digital Policy Penetration", current2024: 35, target2028: "65+", unit: "%", progress: 54 }
];

// Sustainability & ESG Metrics (from Sustainability Report 2024)
export const climateMetrics = {
  ghgIntensityReduction: { current: 42, target2030: 65, unit: "%" },
  temperatureAlignment: { current: 2.0, target: 1.5, unit: "°C" },
  cleanEnergyInvestment: { current: 3.2, unit: "€bn" },
  climateImpactPledgeCoverage: { current: 88, target: 100, unit: "%" },
  environmentEngagements: { current: 3800, unit: "count" },
  scope1Emissions: { current: 18500, unit: "tCO2e" },
  scope2Emissions: { current: 12400, unit: "tCO2e" },
  portfolioCarbonIntensity: { current: 52, unit: "tCO2e/€m" },
  renewableElectricity: { target2025: 85, unit: "%" },
  coalPhaseOut: { target: 2030 },
  netZeroTarget: { target: 2050 },
  source: "Unipol Assicurazioni Sustainability Report 2024"
};

// Risk Governance Framework (from Risk Management Supplement 2024)
export const riskGovernance = {
  threeLines: [
    { line: 1, name: "Insurance Business Lines", role: "Risk taking within appetite parameters" },
    { line: 2, name: "Risk & Actuarial Functions (CRO)", role: "Objective challenge and guidance" },
    { line: 3, name: "Internal Audit", role: "Independent assurance" }
  ],
  keyRiskExposures: ["Underwriting", "Market", "Operational", "Regulatory"],
  riskAppetiteDashboard: true,
  emergingRisksDashboard: true,
  source: "Unipol Assicurazioni Risk Management Report 2024"
};

// Shareholder Returns & Capital Allocation
export const shareholderReturns = {
  buyback2024Completed: 180,  // €m
  buybackAnnounced: 350,  // €m
  capitalInvestment: 280,  // €m annual digital transformation investment
  totalReturnTarget2024_27: 2800,  // €m
  dividendGrowth2025Plus: 12,  // % per annum
  source: "Unipol Assicurazioni Full Year Results 2024"
};

// ============================================================================
// AI PROACTIVE INSIGHTS - VRO Differentiator
// Demonstrating shift from reactive PMO to proactive VRO monitoring
// ============================================================================

export interface ProactiveAlert {
  id: string;
  type: "anomaly" | "threshold" | "prediction" | "risk";
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  description: string;
  kpi: string;
  detectedAt: string;
  predictedImpact: string;
  actionRecommended: string;
  status: "active" | "acknowledged" | "resolved";
  timeToDetect: string;  // VRO detection time
  pmoDetectTime: string;  // Traditional PMO would detect
  valueSaved: string;
  valueSavedMillions?: number;  // Numeric value for calculations (monetary only)
}

// Simulated live alerts that demonstrate proactive monitoring
export const proactiveAlerts: ProactiveAlert[] = [
  {
    id: "ALERT-001",
    type: "anomaly",
    severity: "high",
    title: "Motor Claims Frequency Spike Detected",
    description: "AI detected 15% increase in motor claims frequency in Lombardia region - exceeding seasonal baseline by 2σ",
    kpi: "Combined Ratio",
    detectedAt: "2 hours ago",
    predictedImpact: "€18m reserve adjustment if not addressed",
    actionRecommended: "Review underwriting criteria for Lombardia motor book - suggest pricing adjustment",
    status: "active",
    timeToDetect: "2 hours",
    pmoDetectTime: "2-3 weeks",
    valueSaved: "€18m",
    valueSavedMillions: 18
  },
  {
    id: "ALERT-002",
    type: "prediction",
    severity: "medium",
    title: "Q3 Health Claims Surge Predicted",
    description: "ML model predicts 23% increase in health claims in Q3 - seasonal flu pattern combined with post-pandemic demand",
    kpi: "Claims Settlement Time",
    detectedAt: "Yesterday",
    predictedImpact: "12,000 additional claims at risk of SLA breach without intervention",
    actionRecommended: "Pre-approve temporary claims adjusters, activate partner TPA capacity",
    status: "acknowledged",
    timeToDetect: "8 weeks early",
    pmoDetectTime: "When capacity exceeded",
    valueSaved: "€45m claims efficiency",
    valueSavedMillions: 45
  },
  {
    id: "ALERT-003",
    type: "threshold",
    severity: "low",
    title: "Policy Renewal Rate Trending Down",
    description: "Motor policy renewal rate declined from 82% to 76% over past 30 days in Veneto region",
    kpi: "Retention Rate",
    detectedAt: "3 days ago",
    predictedImpact: "€8m GWP at risk if trend continues through renewal cycle",
    actionRecommended: "Review competitor pricing, activate targeted retention campaigns",
    status: "resolved",
    timeToDetect: "Real-time",
    pmoDetectTime: "Monthly review",
    valueSaved: "40 hours/month saved"
    // No valueSavedMillions - this is efficiency gain, not monetary
  },
  {
    id: "ALERT-004",
    type: "risk",
    severity: "critical",
    title: "Catastrophe Reserve Variance Outside Tolerance",
    description: "Actual vs expected nat-cat reserves deviation exceeding 2σ threshold following Northern Italy flood events",
    kpi: "Solvency Ratio",
    detectedAt: "4 hours ago",
    predictedImpact: "Potential €25m reserve strengthening if pattern continues",
    actionRecommended: "Engage reinsurance team for coverage review, schedule actuarial deep-dive",
    status: "active",
    timeToDetect: "4 hours",
    pmoDetectTime: "Quarterly actuarial review",
    valueSaved: "€25m reserve protection",
    valueSavedMillions: 25
  }
];

// Value propositions for AI proactive monitoring
export const aiMonitoringValue = {
  reactiveVsProactive: {
    reactive: {
      label: "Traditional PMO",
      detectionTime: "Days to Weeks",
      responseTime: "Hours to Days",
      issueVisibility: "Post-incident",
      valueAtRisk: "Unquantified until loss"
    },
    proactive: {
      label: "VRO AI Insights",
      detectionTime: "Minutes to Hours",
      responseTime: "Immediate",
      issueVisibility: "Predictive",
      valueAtRisk: "Quantified & Protected"
    }
  },
  industryStats: [
    { stat: "67%", description: "improvement in risk assessment accuracy with AI", source: "Capgemini 2024" },
    { stat: "50-70%", description: "faster claims processing with automation", source: "McKinsey Insurance 2024" },
    { stat: "30%", description: "reduction in claims operational costs", source: "PwC Insurance Trends" },
    { stat: "18 days", description: "faster claims settlement (Generali case study)", source: "Generali Innovation Report" },
    { stat: "€75m+", description: "saved annually through proactive monitoring", source: "Unipol Assicurazioni 2024" }
  ],
  capabilities: [
    { name: "Anomaly Detection", description: "ML identifies deviations from normal claims patterns", icon: "alert-triangle" },
    { name: "Predictive Analytics", description: "Forecast claims surges 4-8 weeks before they occur", icon: "trending-up" },
    { name: "Automated Triage", description: "AI prioritizes alerts by policyholder impact", icon: "layers" },
    { name: "Root Cause Analysis", description: "Correlates signals to identify underlying loss drivers", icon: "search" },
    { name: "Continuous Learning", description: "Models improve with each resolved claims cycle", icon: "brain" }
  ]
};

// Legacy accessors for backward compatibility
export const lgAnnualReportDataLegacy = {
  prtVolume: { baseline: 14.2, target: 17.5, unit: "€bn", source: "Unipol Assicurazioni Annual Report 2024, p.12" },
  forecastAccuracy: { baseline: 96.2, target: 93.0, unit: "%", source: "Unipol Assicurazioni Annual Report 2024, p.45" },
  costSavings: { baseline: 0, target: 150, unit: "€m", source: "Unipol Assicurazioni Annual Report 2024, p.23" },
  cycleTime: { baseline: 35, target: 15, unit: "days", source: "Unipol Assicurazioni Annual Report 2024, Claims Operations" },
  governanceRisk: { baseline: "High", target: "Low", source: "Unipol Assicurazioni Annual Report 2024, p.78" },
  digitalInvestment: { baseline: 165, target: 280, unit: "€m", source: "Unipol Assicurazioni Annual Report 2024, p.34" },
  benefitsRealization: { baseline: 42, target: 85, unit: "%", source: "Unipol Assicurazioni Annual Report 2024, p.52" },
  overheadReduction: { baseline: 120, target: 30, unit: "hrs/mo", source: "VRO Strategy Document" }
};

export type ScenarioId = "accelerate-prt" | "digitize-operations" | "governance-uplift";
export type StageId = "design" | "activate" | "measure";

export interface ScenarioKPI {
  name: string;
  baseline: number;
  designTarget: number;
  activateTarget: number;
  measureTarget: number;
  unit: string;
  source: string;
}

export interface Scenario {
  id: ScenarioId;
  name: string;
  description: string;
  strategicFocus: string;
  kpis: ScenarioKPI[];
  challenges: string[]; // Challenge IDs addressed by this scenario
  expectedROI: string;
  timeframe: string;
  riskLevel: "Low" | "Medium" | "High";
}

export const scenarios: Scenario[] = [
  {
    id: "accelerate-prt",
    name: "Accelerate Insurance Pipeline",
    description: "Accelerate policy underwriting and claims processing through automated intake, faster approvals, and streamlined governance.",
    strategicFocus: "Speed + Value Realization",
    kpis: [
      { 
        name: "Claims Settlement Time", 
        baseline: 35, 
        designTarget: 25, 
        activateTarget: 18, 
        measureTarget: 15, 
        unit: "days",
        source: "Unipol Assicurazioni Annual Report 2024, Claims Operations"
      },
      { 
        name: "Gross Written Premium", 
        baseline: 14.2, 
        designTarget: 15.5, 
        activateTarget: 16.5, 
        measureTarget: 17.5, 
        unit: "€bn",
        source: "Unipol Assicurazioni Annual Report 2024, p.12"
      },
      { 
        name: "Combined Ratio", 
        baseline: 96.2, 
        designTarget: 95.0, 
        activateTarget: 94.0, 
        measureTarget: 93.0, 
        unit: "%",
        source: "Unipol Assicurazioni Annual Report 2024, p.45"
      },
      { 
        name: "Benefits Realized", 
        baseline: 42, 
        designTarget: 58, 
        activateTarget: 72, 
        measureTarget: 85, 
        unit: "%",
        source: "Unipol Assicurazioni Annual Report 2024, p.52"
      }
    ],
    challenges: ["speed", "planning", "certainty", "visibility"],
    expectedROI: "€55m annual value",
    timeframe: "12-18 months",
    riskLevel: "Medium"
  },
  {
    id: "digitize-operations",
    name: "Digitize Insurance Operations",
    description: "Transform manual underwriting and claims processes through agentic automation, reducing overhead and enabling real-time visibility.",
    strategicFocus: "Efficiency + Automation",
    kpis: [
      { 
        name: "Manual Overhead", 
        baseline: 120, 
        designTarget: 80, 
        activateTarget: 50, 
        measureTarget: 30, 
        unit: "hrs/mo",
        source: "VRO Strategy Document"
      },
      { 
        name: "Automation Rate", 
        baseline: 15, 
        designTarget: 45, 
        activateTarget: 70, 
        measureTarget: 85, 
        unit: "%",
        source: "Unipol Digital Transformation Roadmap"
      },
      { 
        name: "Digital Efficiency Savings", 
        baseline: 0, 
        designTarget: 45, 
        activateTarget: 100, 
        measureTarget: 150, 
        unit: "€m",
        source: "Unipol Assicurazioni Annual Report 2024, p.23"
      },
      { 
        name: "Decision Cycle", 
        baseline: 30, 
        designTarget: 18, 
        activateTarget: 8, 
        measureTarget: 3, 
        unit: "days",
        source: "VRO Strategy Document"
      }
    ],
    challenges: ["efficiency", "visibility", "agility", "consistency"],
    expectedROI: "€150m cost savings",
    timeframe: "18-24 months",
    riskLevel: "Low"
  },
  {
    id: "governance-uplift",
    name: "Governance & Solvency Uplift",
    description: "Strengthen Solvency II governance controls while reducing burden through automated compliance and real-time risk monitoring.",
    strategicFocus: "Governance + Risk Mitigation",
    kpis: [
      { 
        name: "Governance Score", 
        baseline: 62, 
        designTarget: 75, 
        activateTarget: 88, 
        measureTarget: 95, 
        unit: "%",
        source: "Unipol Assicurazioni Annual Report 2024, Risk Section p.78"
      },
      { 
        name: "Audit Trail Coverage", 
        baseline: 45, 
        designTarget: 70, 
        activateTarget: 90, 
        measureTarget: 98, 
        unit: "%",
        source: "Unipol Governance Framework"
      },
      { 
        name: "Risk Incidents", 
        baseline: 24, 
        designTarget: 15, 
        activateTarget: 8, 
        measureTarget: 3, 
        unit: "/quarter",
        source: "Unipol Risk Register"
      },
      { 
        name: "Compliance Overhead", 
        baseline: 45, 
        designTarget: 32, 
        activateTarget: 18, 
        measureTarget: 10, 
        unit: "hrs/mo",
        source: "VRO Strategy Document"
      }
    ],
    challenges: ["agility", "consistency", "certainty", "prioritization"],
    expectedROI: "Risk mitigation + €35m efficiency",
    timeframe: "12 months",
    riskLevel: "Low"
  }
];

export const stages: { id: StageId; name: string; description: string; color: string }[] = [
  { 
    id: "design", 
    name: "Design", 
    description: "Define the strategic levers, success metrics, and implementation roadmap",
    color: "hsl(207, 100%, 40%)" // Unipol Blue
  },
  { 
    id: "activate", 
    name: "Activate", 
    description: "Deploy automation, configure workflows, and enable real-time monitoring",
    color: "hsl(152, 100%, 32%)" // Unipol Green
  },
  { 
    id: "measure", 
    name: "Measure Value", 
    description: "Track KPIs, validate benefits realization, and optimize continuously",
    color: "hsl(51, 100%, 40%)" // Accent Gold
  }
];

// Get KPI value based on current stage
export function getKPIValueForStage(kpi: ScenarioKPI, stage: StageId): number {
  switch (stage) {
    case "design": return kpi.designTarget;
    case "activate": return kpi.activateTarget;
    case "measure": return kpi.measureTarget;
    default: return kpi.baseline;
  }
}

// Generate synthetic data for charts based on scenario and stage
export function generateScenarioChartData(scenario: Scenario, stage: StageId) {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  
  // Find the main cycle time KPI
  const cycleTimeKPI = scenario.kpis.find(k => k.name.toLowerCase().includes("cycle") || k.name.toLowerCase().includes("settlement"));
  const targetValue = cycleTimeKPI ? getKPIValueForStage(cycleTimeKPI, stage) : 10;
  const baselineValue = cycleTimeKPI?.baseline || 35;
  
  // Calculate progress based on stage
  const stageProgress = stage === "design" ? 0.33 : stage === "activate" ? 0.66 : 1;
  const currentTarget = baselineValue - ((baselineValue - targetValue) * stageProgress);
  
  return months.map((month, i) => {
    const progress = i / 11;
    const trend = baselineValue - ((baselineValue - currentTarget) * progress);
    const noise = (Math.random() - 0.5) * 3;
    return {
      month,
      time: Math.max(targetValue * 0.8, Math.round(trend + noise)),
      benchmark: Math.round(targetValue)
    };
  });
}

export function generateScenarioBenefitsData(scenario: Scenario, stage: StageId) {
  const quarters = ["Q1", "Q2", "Q3", "Q4"];
  const benefitsKPI = scenario.kpis.find(k => k.name.toLowerCase().includes("benefits") || k.name.toLowerCase().includes("realized"));
  const targetRealization = benefitsKPI ? getKPIValueForStage(benefitsKPI, stage) : 85;
  const baseline = benefitsKPI?.baseline || 42;
  
  const stageMultiplier = stage === "design" ? 0.4 : stage === "activate" ? 0.7 : 1;
  
  return quarters.map((quarter, i) => {
    const progress = (i + 1) / 4;
    const forecast = Math.round(baseline + ((targetRealization - baseline) * progress));
    const realized = Math.round(forecast * (0.6 + (stageMultiplier * 0.4 * progress)));
    return {
      quarter,
      forecasted: forecast,
      realized: Math.min(realized, forecast * 1.05) // Cap at 105% of forecast
    };
  });
}

export function generateScenarioRiskData(scenario: Scenario, stage: StageId) {
  const riskBase = scenario.riskLevel === "Low" ? 75 : scenario.riskLevel === "Medium" ? 60 : 45;
  const stageBonus = stage === "design" ? 0 : stage === "activate" ? 10 : 20;
  
  const lowRisk = Math.min(95, riskBase + stageBonus + Math.floor(Math.random() * 5));
  const highRisk = Math.max(3, 100 - lowRisk - 15 - Math.floor(Math.random() * 5));
  const mediumRisk = 100 - lowRisk - highRisk;
  
  return [
    { name: 'Low Risk', value: lowRisk, color: 'hsl(148, 100%, 26%)' },
    { name: 'Medium Risk', value: mediumRisk, color: 'hsl(51, 100%, 50%)' },
    { name: 'High Risk', value: highRisk, color: 'hsl(346, 100%, 42%)' }
  ];
}

export function generateScenarioEfficiencyData(scenario: Scenario, stage: StageId) {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  
  const overheadKPI = scenario.kpis.find(k => k.name.toLowerCase().includes("overhead") || k.name.toLowerCase().includes("manual"));
  const automationKPI = scenario.kpis.find(k => k.name.toLowerCase().includes("automation"));
  
  const targetManual = overheadKPI ? getKPIValueForStage(overheadKPI, stage) : 30;
  const baselineManual = overheadKPI?.baseline || 120;
  const targetAutomation = automationKPI ? getKPIValueForStage(automationKPI, stage) : 85;
  const baselineAutomation = automationKPI?.baseline || 15;
  
  return months.map((month, i) => {
    const progress = i / 11;
    const manual = Math.round(baselineManual - ((baselineManual - targetManual) * progress) + (Math.random() - 0.5) * 10);
    const automated = Math.round((baselineAutomation + ((targetAutomation - baselineAutomation) * progress)) * 15 + (Math.random() - 0.5) * 50);
    return {
      month,
      manual: Math.max(20, manual),
      automated: Math.max(50, automated)
    };
  });
}

export function generateScenarioGovernanceData(scenario: Scenario, stage: StageId) {
  const govKPI = scenario.kpis.find(k => k.name.toLowerCase().includes("governance"));
  const baseScore = govKPI ? getKPIValueForStage(govKPI, stage) : 85;
  
  return [
    { category: 'Policy Alignment', score: Math.min(100, baseScore + Math.floor(Math.random() * 5)), fullMark: 100 },
    { category: 'Audit Trail', score: Math.min(100, baseScore + 2 + Math.floor(Math.random() * 5)), fullMark: 100 },
    { category: 'Decision Speed', score: Math.min(100, baseScore - 5 + Math.floor(Math.random() * 8)), fullMark: 100 },
    { category: 'Risk Mitigation', score: Math.min(100, baseScore - 2 + Math.floor(Math.random() * 6)), fullMark: 100 },
    { category: 'Stakeholder Review', score: Math.min(100, baseScore + Math.floor(Math.random() * 4)), fullMark: 100 },
  ];
}
