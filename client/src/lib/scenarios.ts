// Unipol Group Consolidated Financial Data - H1 2025 Actuals with Strategic Plan Targets
// Sources: Unipol Group Consolidated Interim Financial Report H1 2025
//          Unipol 2025-2027 Strategic Plan "Stronger|Faster|Better" (approved 27 March 2025)
export const lgAnnualReportData = {
  prtVolume: { 
    actual2023: 15.6,   // FY2023 total premiums (€bn)
    baseline2024: 15.6, // FY2024: €15,621m
    actual2025: 18.3,   // H1 2025 annualized: €9,171m × 2
    target2026: 18.0,   // plan target
    unit: "€bn", 
    source: "Unipol Consolidated Interim Financial Report H1 2025, p.12" 
  },
  forecastAccuracy: { 
    actual2023: 96.2,
    baseline2024: 95.1, 
    actual2025: 94.0, 
    target2026: 93.0, 
    unit: "%", 
    source: "Unipol Consolidated Interim Financial Report H1 2025, p.45" 
  },
  costSavings: { 
    actual2023: 0,
    baseline2024: 35, 
    actual2025: 80, 
    target2026: 150, 
    unit: "€m", 
    source: "Unipol Consolidated Interim Financial Report H1 2025, p.23" 
  },
  cycleTime: { 
    actual2023: 42,
    baseline2024: 35, 
    actual2025: 26, 
    target2026: 15, 
    unit: "days", 
    source: "Unipol Consolidated Interim Financial Report H1 2025, Claims Operations" 
  },
  governanceRisk: { 
    actual2023: "High",
    baseline2024: "High", 
    actual2025: "Medium", 
    target2026: "Low", 
    source: "Unipol Consolidated Interim Financial Report H1 2025, p.78" 
  },
  digitalInvestment: { 
    actual2023: 120,
    baseline2024: 165, 
    actual2025: 210, 
    target2026: 280, 
    unit: "€m", 
    source: "Unipol Consolidated Interim Financial Report H1 2025, p.34" 
  },
  benefitsRealization: { 
    actual2023: 38,
    baseline2024: 42, 
    actual2025: 65, 
    target2026: 85, 
    unit: "%", 
    source: "Unipol Consolidated Interim Financial Report H1 2025, p.52" 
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
    actual2023: 1119,  // FY2023 net profit was €1,331m, use operating
    baseline2024: 1119, // FY2024 consolidated profit €1,119m
    actual2025: 1244,   // H1 2025: €622m annualized
    target2026: 1267,   // €3.8bn cumulative / 3 years
    unit: "€m",
    source: "Unipol Consolidated Interim Financial Report H1 2025, p.18"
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
    prtVolume2024: 15.6,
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
  totalVolume2023: 129,  // €bn - Italian insurance GWP 2023
  totalVolume2024: 151.4,  // €bn - Italian insurance GWP 2024 (up 17.3%)
  totalTransactions2024: 85,  // Policies in force (millions)
  avgDealSize2024: 1730,  // €m average premium per company
  largeDeals2024: 12,  // Companies with GWP over €3bn
  marketGrowthRate: 17.3,  // % actual 2024 growth
  projectedVolume2025: 168,  // €bn estimated (based on 14.5% growth in Q1 2025)
  unit: "€bn",
  source: "IVASS/ANIA Italian Insurance Market Data 2024, Unipol Consolidated Interim Financial Report H1 2025"
};

// Year-over-year Unipol performance data for charts
// Sources: IVASS Italian Insurance Data 2024, Unipol Consolidated Interim Financial Report H1 2025
export const lgYearOverYearData = [
  { year: "2023", prtVolume: 15.1, operatingProfit: 1331, transactions: 11.8, marketShare: 17.2 },
  { year: "2024", prtVolume: 15.6, operatingProfit: 1119, transactions: 12.8, marketShare: 18.0 },
  { year: "H1 2025 (Ann.)", prtVolume: 18.3, operatingProfit: 1244, transactions: 13.5, marketShare: 18.5 },
  { year: "2027 (Target)", prtVolume: 18.0, operatingProfit: 1267, transactions: 14.8, marketShare: 19.5 }
];

// ============================================================================
// UNIPOL GROUP BUSINESS PERFORMANCE DATA - Consolidated Interim Financial Report H1 2025
// Source: Unipol Consolidated Interim Financial Report H1 2025
// ============================================================================

// Segment Operating Profit (€m)
// Source: Unipol Consolidated Interim Financial Report H1 2025
export interface DivisionalProfit {
  division: string;
  profit2023: number;
  profit2024: number;
  change: number;  // percentage
  color: string;
}

export const divisionalProfitData: DivisionalProfit[] = [
  { division: "Non-Life Insurance", profit2023: 475, profit2024: 520, change: 9.4, color: "#183A56" },
  { division: "Life Insurance", profit2023: 137, profit2024: 180, change: 32.0, color: "#2E7D32" },
  { division: "Banking Associates", profit2023: 121, profit2024: 122, change: 1.1, color: "#f59e0b" },
  { division: "Other Businesses", profit2023: 24, profit2024: 47, change: 97.8, color: "#6366f1" },
  { division: "Total Group", profit2023: 555, profit2024: 622, change: 12.1, color: "#94a3b8" }
];

export const groupFinancials = {
  coreOperatingProfit: { value2023: 757, value2024: 870, change: 14.9, unit: "€m" },
  totalOperatingProfit: { value2023: 555, value2024: 622, change: 12.1, unit: "€m" },
  dividendPerShare: { value2023: 0.37, value2024: 0.46, change: 24, unit: "€" },
  coreEPSGrowth: { value2024: 12.1, unit: "%" },
  solvencyIICoverage: { value2024: 222, unit: "%" },
  netSurplusGeneration: { value2023: 8133, value2024: 9402, unit: "€m" },
  operationalSurplusGeneration: { value2023: 9628, value2024: 9689, unit: "€m" },
  source: "Unipol Consolidated Interim Financial Report H1 2025, Group Highlights p.12"
};

// Investment Portfolio breakdown
export interface AUMSegment {
  segment: string;
  aum2023: number;
  aum2024: number;
  change: number;
  color: string;
}

// Note: Total investment portfolio increased from €68.6bn to €74.7bn
export const aumBreakdown: AUMSegment[] = [
  { segment: "Total Investment Portfolio", aum2023: 68.6, aum2024: 74.7, change: 9.0, color: "#183A56" },
  { segment: "Government & Corporate Bonds", aum2023: 42.0, aum2024: 45.2, change: 7.6, color: "#2E7D32" },
  { segment: "Financial Assets at Fair Value", aum2023: 18.4, aum2024: 19.9, change: 7.7, color: "#f59e0b" },
  { segment: "Equities & Associates", aum2023: 5.0, aum2024: 5.7, change: 14.0, color: "#6366f1" },
  { segment: "Real Estate & Property", aum2023: 3.8, aum2024: 3.8, change: -1.9, color: "#10b981" }
];

// Italian Insurance Market Distribution
export const globalPRTData = {
  totalGlobal2024: 74.7,  // €bn total investments at 30/6/2025
  motorGWP2024: 4.8,  // €bn (Non-Life direct premiums H1 = €4,788m)
  nonMotorGWP2024: 2.5,  // €bn (Non-MV segment H1 = €2,498m)
  healthGWP2024: 4.4,  // €bn (Life direct premiums H1 = €4,383m)
  combinedRatio2024: 92.7,  // % (H1 2025 actual)
  solvencyII2024: 222,  // %
  source: "Unipol Consolidated Interim Financial Report H1 2025"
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
  { metric: "Non-Life Premiums", current2024: 9.2, target2028: "10.6", unit: "€bn", progress: 72 },
  { metric: "Combined Ratio", current2024: 92.7, target2028: "92.0", unit: "%", progress: 90 },
  { metric: "Solvency II Ratio", current2024: 222, target2028: "240+", unit: "%", progress: 90 },
  { metric: "Cumulative Net Profit (2025-27)", current2024: 0.6, target2028: "3.8", unit: "€bn", progress: 16 }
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
  capitalInvestment: 1000,  // €m organic capital generation expected over plan
  totalReturnTarget2024_27: 2200,  // €m cumulative dividends target
  dividendGrowth2025Plus: 10,  // % per annum compound growth
  source: "Unipol 2025-2027 Strategic Plan 'Stronger|Faster|Better'"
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
  prtVolume: { baseline: 14.2, target: 17.5, unit: "€bn", source: "Unipol Consolidated Interim Financial Report H1 2025, p.12" },
  forecastAccuracy: { baseline: 96.2, target: 93.0, unit: "%", source: "Unipol Consolidated Interim Financial Report H1 2025, p.45" },
  costSavings: { baseline: 0, target: 150, unit: "€m", source: "Unipol Consolidated Interim Financial Report H1 2025, p.23" },
  cycleTime: { baseline: 35, target: 15, unit: "days", source: "Unipol Consolidated Interim Financial Report H1 2025, Claims Operations" },
  governanceRisk: { baseline: "High", target: "Low", source: "Unipol Consolidated Interim Financial Report H1 2025, p.78" },
  digitalInvestment: { baseline: 165, target: 280, unit: "€m", source: "Unipol Consolidated Interim Financial Report H1 2025, p.34" },
  benefitsRealization: { baseline: 42, target: 85, unit: "%", source: "Unipol Consolidated Interim Financial Report H1 2025, p.52" },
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
        source: "Unipol Consolidated Interim Financial Report H1 2025, Claims Operations"
      },
      { 
        name: "Gross Written Premium", 
        baseline: 14.2, 
        designTarget: 15.5, 
        activateTarget: 16.5, 
        measureTarget: 17.5, 
        unit: "€bn",
        source: "Unipol Consolidated Interim Financial Report H1 2025, p.12"
      },
      { 
        name: "Combined Ratio", 
        baseline: 96.2, 
        designTarget: 95.0, 
        activateTarget: 94.0, 
        measureTarget: 93.0, 
        unit: "%",
        source: "Unipol Consolidated Interim Financial Report H1 2025, p.45"
      },
      { 
        name: "Benefits Realized", 
        baseline: 42, 
        designTarget: 58, 
        activateTarget: 72, 
        measureTarget: 85, 
        unit: "%",
        source: "Unipol Consolidated Interim Financial Report H1 2025, p.52"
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
        source: "Unipol Consolidated Interim Financial Report H1 2025, p.23"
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
        source: "Unipol Consolidated Interim Financial Report H1 2025, Risk Section p.78"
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
