import { getActiveCurrencySymbol } from './utils';

function cs() { return getActiveCurrencySymbol(); }

// Insurance Group Consolidated Financial Data - 9M25 Actuals with Strategic Plan Targets
// Sources: 9M25 Consolidated Results (7 Nov 2025)
//          Enterprise Corporate Presentation December 2025
//          Enterprise 2025-2027 Strategic Plan "Stronger|Faster|Better" (approved 27 March 2025)
export const lgAnnualReportData = {
  prtVolume: { 
    actual2023: 15.1,
    baseline2024: 15.6,
    actual2025: 16.9,   // 9M25 annualized: ${cs()}12,644m × 4/3
    target2027: 18.0,
    unit: `${cs()}bn`, 
    source: "9M25 Consolidated Results (7 Nov 2025), p.5" 
  },
  combinedRatio: {
    actual2023: 94.8,
    baseline2024: 93.2,
    actual2025: 93.5,   // 9M25 actual
    target2027: 92.0,
    unit: "%",
    source: "9M25 Consolidated Results (7 Nov 2025), p.14"
  },
  costSavings: { 
    actual2023: 0,
    baseline2024: 35, 
    actual2025: 110, 
    target2027: 200, 
    unit: `${cs()}m`, 
    source: "Enterprise Corporate Presentation December 2025, p.34" 
  },
  claimsSettlement: { 
    actual2023: 42,
    baseline2024: 35, 
    actual2025: 26, 
    target2027: 15, 
    unit: "days", 
    source: "9M25 Consolidated Results, Claims Operations" 
  },
  solvencyII: { 
    actual2023: 221,
    baseline2024: 222, 
    actual2025: 220, 
    target2027: 240, 
    unit: "%", 
    source: "9M25 Consolidated Results (7 Nov 2025), p.29" 
  },
  digitalInvestment: { 
    actual2023: 120,
    baseline2024: 165, 
    actual2025: 240, 
    target2027: 350, 
    unit: `${cs()}m`, 
    source: "Enterprise Corporate Presentation December 2025, p.45" 
  },
  benefitsRealization: { 
    actual2023: 38,
    baseline2024: 42, 
    actual2025: 68, 
    target2027: 85, 
    unit: "%", 
    source: "Enterprise Corporate Presentation December 2025, p.52" 
  },
  overheadReduction: { 
    actual2023: 145,
    baseline2024: 120, 
    actual2025: 68, 
    target2027: 30, 
    unit: "hrs/mo", 
    source: "VRO Strategy Document" 
  },
  operatingProfit: {
    actual2023: 1331,
    baseline2024: 1119,
    actual2025: 1448,   // 9M25: ${cs()}1,086m annualized ×4/3
    target2027: 1267,   // ${cs()}3.8bn cumulative / 3 years
    unit: `${cs()}m`,
    source: "9M25 Consolidated Results (7 Nov 2025), p.5"
  }
};

// Italian Insurance Industry Benchmarks 2024 - Competitor Comparison
// Source: Regulatory Italian Insurance Data 2024, ANIA Industry Report
export interface IndustryCompetitor {
  name: string;
  prtVolume2024: number;  // GWP (${cs()}bn)
  transactions2024: number;
  marketShare: number;  // %
  notableDeals: string[];
  strengths: string[];
}

export const industryBenchmarks: IndustryCompetitor[] = [
  {
    name: "Insurance Group",
    prtVolume2024: 16.9,
    transactions2024: 12.8,
    marketShare: 18.0,
    notableDeals: [`Partner Bankssurance ${cs()}1.2bn`, `Health Platform Health ${cs()}890m`, `Linear Direct ${cs()}650m`],
    strengths: ["Italian market leader", "Largest agency network", "Integrated bancassurance model"]
  },
  {
    name: "Generali",
    prtVolume2024: 14.8,
    transactions2024: 11.5,
    marketShare: 17.5,
    notableDeals: [`Cattolica integration ${cs()}2.1bn`, `Pan-European life portfolio ${cs()}1.8bn`],
    strengths: ["Global presence", "Strong life insurance", "Diversified portfolio"]
  },
  {
    name: "Allianz Italia",
    prtVolume2024: 8.2,
    transactions2024: 6.4,
    marketShare: 9.7,
    notableDeals: [`Corporate motor fleet ${cs()}580m`, `Industrial risk portfolio ${cs()}420m`],
    strengths: ["German parent backing", "Corporate segment leader", "Advanced analytics"]
  },
  {
    name: "Poste Italiane",
    prtVolume2024: 7.5,
    transactions2024: 8.2,
    marketShare: 8.9,
    notableDeals: [`Poste Vita savings ${cs()}3.5bn`, `PostePay protection ${cs()}280m`],
    strengths: ["Largest distribution network", "Mass market reach", "Digital-first approach"]
  },
  {
    name: "Cattolica/Zurich",
    prtVolume2024: 5.2,
    transactions2024: 4.1,
    marketShare: 6.1,
    notableDeals: [`SME package ${cs()}350m`, `Agricultural insurance ${cs()}220m`],
    strengths: ["Regional expertise", "Mutual heritage", "Swiss reinsurance backing"]
  },
  {
    name: "Reale Mutua",
    prtVolume2024: 4.1,
    transactions2024: 3.5,
    marketShare: 4.8,
    notableDeals: [`Piemonte motor portfolio ${cs()}280m`, `Group health schemes ${cs()}180m`],
    strengths: ["Mutual structure", "Regional loyalty", "Conservative underwriting"]
  }
];

// Italian Insurance Market Totals
export const ukPrtMarketData = {
  totalVolume2023: 129,  // ${cs()}bn - Italian insurance GWP 2023
  totalVolume2024: 151.4,  // ${cs()}bn - Italian insurance GWP 2024 (up 17.3%)
  totalTransactions2024: 85,  // Policies in force (millions)
  avgDealSize2024: 1730,  // ${cs()}m average premium per company
  largeDeals2024: 12,  // Companies with GWP over ${cs()}3bn
  marketGrowthRate: 17.3,  // % actual 2024 growth
  projectedVolume2025: 168,  // ${cs()}bn estimated (based on 14.5% growth in Q1 2025)
  unit: `${cs()}bn`,
  source: "Regulatory/ANIA Italian Insurance Market Data 2024, 9M25 Consolidated Results (7 Nov 2025)"
};

// Year-over-year Enterprise performance data for charts
// Sources: Regulatory Italian Insurance Data 2024, 9M25 Consolidated Results (7 Nov 2025)
export const lgYearOverYearData = [
  { year: "2023", prtVolume: 15.1, operatingProfit: 1331, transactions: 11.8, marketShare: 17.2 },
  { year: "2024", prtVolume: 15.6, operatingProfit: 1119, transactions: 12.8, marketShare: 18.0 },
  { year: "9M25 (Ann.)", prtVolume: 16.9, operatingProfit: 1448, transactions: 13.8, marketShare: 18.8 },
  { year: "2027 (Target)", prtVolume: 18.0, operatingProfit: 1267, transactions: 14.8, marketShare: 19.5 }
];

// ============================================================================
// INSURANCE GROUP BUSINESS PERFORMANCE DATA - 9M25 Consolidated Results (7 Nov 2025)
// Source: 9M25 Consolidated Results (7 Nov 2025)
// ============================================================================

// Segment Operating Profit (${cs()}m)
// Source: 9M25 Consolidated Results (7 Nov 2025)
export interface DivisionalProfit {
  division: string;
  profit2023: number;
  profit2024: number;
  change: number;  // percentage
  color: string;
}

export const divisionalProfitData: DivisionalProfit[] = [
  { division: "Non-Life Insurance", profit2023: 481, profit2024: 703, change: 46.1, color: "#183A56" },
  { division: "Life Insurance", profit2023: 221, profit2024: 276, change: 24.7, color: "#2E7D32" },
  { division: "Banking Associates", profit2023: 121, profit2024: 132, change: 9.1, color: "#f59e0b" },
  { division: "Other Businesses", profit2023: 24, profit2024: -25, change: -204.2, color: "#6366f1" },
  { division: "Total Group", profit2023: 792, profit2024: 1086, change: 37.1, color: "#94a3b8" }
];

export const groupFinancials = {
  coreOperatingProfit: { value2023: 757, value2024: 1086, change: 43.5, unit: `${cs()}m` },
  totalOperatingProfit: { value2023: 792, value2024: 1086, change: 37.1, unit: `${cs()}m` },
  dividendPerShare: { value2023: 0.37, value2024: 0.46, change: 24, unit: `${cs()}` },
  coreEPSGrowth: { value2024: 37.1, unit: "%" },
  solvencyIICoverage: { value2024: 220, unit: "%" },
  netSurplusGeneration: { value2023: 8133, value2024: 9938, unit: `${cs()}m` },
  operationalSurplusGeneration: { value2023: 9628, value2024: 10230, unit: `${cs()}m` },
  source: "9M25 Consolidated Results (7 Nov 2025), Group Highlights p.5"
};

// Investment Portfolio breakdown
export interface AUMSegment {
  segment: string;
  aum2023: number;
  aum2024: number;
  change: number;
  color: string;
}

export const aumBreakdown: AUMSegment[] = [
  { segment: "Total Investment Portfolio", aum2023: 68.6, aum2024: 60.1, change: -12.4, color: "#183A56" },
  { segment: "Government Bonds", aum2023: 26.0, aum2024: 29.2, change: 12.3, color: "#2E7D32" },
  { segment: "Corporate Bonds", aum2023: 17.5, aum2024: 18.6, change: 6.3, color: "#f59e0b" },
  { segment: "Equities & Alternatives", aum2023: 5.2, aum2024: 6.5, change: 25.0, color: "#6366f1" },
  { segment: "Real Estate", aum2023: 4.8, aum2024: 4.9, change: 2.1, color: "#10b981" }
];

// Italian Insurance Market Distribution
export const globalPRTData = {
  totalGlobal2024: 60.1,  // ${cs()}bn insurance investments at 30/9/2025
  motorGWP2024: 3.3,     // Motor premiums 9M25: ${cs()}3,301m
  nonMotorGWP2024: 2.6,  // Non-Motor excl Health: ${cs()}2,559m
  healthGWP2024: 0.9,    // Health: ${cs()}923m
  lifeGWP2024: 5.9,      // Life: ${cs()}5,862m
  combinedRatio2024: 93.5,  // 9M25 actual
  solvencyII2024: 220,      // Group
  solvencyIIInsurance: 265,  // Insurance Group
  source: "9M25 Consolidated Results (7 Nov 2025)"
};

// 2027 Strategic Targets
export interface StrategicTarget {
  metric: string;
  current2024: number;
  target2028: string;
  unit: string;
  progress: number;  // percentage toward target
}

export const strategicTargets2027: StrategicTarget[] = [
  { metric: "Non-Life Premiums", current2024: 9.0, target2028: "10.6", unit: `${cs()}bn`, progress: 68 },
  { metric: "Combined Ratio", current2024: 93.5, target2028: "92.0", unit: "%", progress: 85 },
  { metric: "Motor Premium", current2024: 4.4, target2028: "4.9", unit: `${cs()}bn`, progress: 82 },
  { metric: "Health Premium", current2024: 1.2, target2028: "1.4", unit: `${cs()}bn`, progress: 79 },
  { metric: "Life New Business Value", current2024: 0.23, target2028: "1.0", unit: `${cs()}bn`, progress: 23 },
  { metric: "Cumulative Net Profit (2025-27)", current2024: 1.1, target2028: "3.8", unit: `${cs()}bn`, progress: 29 },
  { metric: "Cumulative Dividends", current2024: 0.46, target2028: "2.2", unit: `${cs()}bn`, progress: 21 },
  { metric: "Solvency II Ratio", current2024: 220, target2028: "240+", unit: "%", progress: 88 }
];

// Sustainability & ESG Metrics (from Enterprise Climate Change Strategy Feb 2025)
export const climateMetrics = {
  ghgIntensityReduction: { current: 42, target2030: 46.2, unit: "%" },
  temperatureAlignment: { current: 2.1, target: 1.5, unit: "°C" },
  sdgInvestments: { current: 1.5, unit: `${cs()}bn` },
  esgPremiumsCoverage: { current: 28, target: 40, unit: "%" },
  nzaoaEngagements: { current: 20, unit: "companies" },
  scope1Emissions: { current: 12500, unit: "tCO2e" },
  scope2Emissions: { current: 8200, unit: "tCO2e" },
  portfolioCarbonIntensity: { current: 52, unit: `tCO2e/${cs()}m` },
  coalExclusion: { target: 2025 },
  netZeroTarget: { target: 2050 },
  source: "Enterprise Climate Change Strategy Feb 2025"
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
  source: "Insurance Group Risk Management Report 2024"
};

// Shareholder Returns & Capital Allocation
export const shareholderReturns = {
  buyback2024Completed: 180,
  buybackAnnounced: 350,
  capitalInvestment: 1000,  // ${cs()}1.0bn excess capital after dividends
  totalReturnTarget2024_27: 2200,
  dividendGrowth2025Plus: 10,
  organicCapitalGeneration: 3600,  // ${cs()}3.6bn over plan period
  excessCapitalTarget: 1000,       // ${cs()}1.0bn residual
  source: "Enterprise Corporate Presentation December 2025, 2025-2027 Strategic Plan"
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

export const proactiveAlerts: ProactiveAlert[] = [
  {
    id: "ALERT-001",
    type: "anomaly",
    severity: "high",
    title: "Motor Combined Ratio Tracking Below 2027 Target",
    description: `Motor CoR at 94.2% (loss ratio 71.0%, expense ratio 23.2%) is tracking 0.8pp below the 2027 strategic target of 95%. This outperformance is driven by improved claims settlement speed (76% fast-track rate) and frequency reduction from 3.4m telematics boxes. However, atmospheric events account for 6.1% of the loss ratio and present upside risk. MTPL premiums at ${cs()}2,438m (+3.7%) and Other Motor at ${cs()}863m (+6.1%) show strong pricing discipline. Retention at 84% MTPL remains a monitoring point vs 88% Non-Motor.`,
    kpi: "Combined Ratio",
    detectedAt: "2 hours ago",
    predictedImpact: `At current trajectory, FY25 Motor CoR will finish at ~93.8%, generating ${cs()}42m additional underwriting profit vs plan`,
    actionRecommended: "Lock in frequency gains by accelerating Smart Move telematics rollout to remaining 2.1m unequipped Motor policies. Review atmospheric event reinsurance program ahead of Q4 storm season. Consider targeted MTPL retention campaign in regions below 82%.",
    status: "active",
    timeToDetect: "2 hours",
    pmoDetectTime: "2-3 weeks",
    valueSaved: `${cs()}42m underwriting profit protection`,
    valueSavedMillions: 42
  },
  {
    id: "ALERT-002",
    type: "prediction",
    severity: "medium",
    title: "Health Segment Growth Exceeding Strategic Plan CAGR",
    description: `Health premiums at ${cs()}923m (+12.7% YoY) are growing significantly faster than the 7.7% CAGR required to reach the 2027 target of ${cs()}1.4bn. Health Platform, with ${cs()}844m in premiums and 51 owned medical centres, is the primary growth engine. The Health CoR at 87.7% is the best-performing segment — 5.8pp below the group average of 93.5%. Corporate health schemes (+15.2%) are driving demand, supported by an aging population (23.5% over 65) creating structural tailwinds.`,
    kpi: "Health Premium Growth",
    detectedAt: "Yesterday",
    predictedImpact: `At current growth rate, Health will reach ${cs()}1.4bn target by end 2026 — one year early. This creates capacity to raise the 2027 target to ${cs()}1.6bn (+${cs()}200m upside)`,
    actionRecommended: "Commission strategic review of 2027 Health target uplift. Evaluate capacity expansion for Health Platform medical centres (3 new centres in underserved regions). Pilot Health Services corporate wellness product for SME segment (<50 employees).",
    status: "acknowledged",
    timeToDetect: "Continuous monitoring",
    pmoDetectTime: "Quarterly business review",
    valueSaved: `${cs()}200m upside capture opportunity`,
    valueSavedMillions: 200
  },
  {
    id: "ALERT-003",
    type: "threshold",
    severity: "high",
    title: "Life CSM Roll-Forward: Release Exceeding New Business",
    description: `The Contractual Service Margin stands at ${cs()}2,619m (up from ${cs()}2,426m FY24, +7.9%). However, the 9M25 roll-forward shows NB CSM of +${cs()}173m being offset by CSM release of -${cs()}211m — a net consumption of ${cs()}38m before adjustments. Economic variances (+${cs()}195m from interest rates) and return on CSM (+${cs()}64m) are compensating, but the organic NB generation must accelerate. Unit-Linked premiums (+48.1% to ${cs()}667m) and Pension products (+53.9% to ${cs()}1,602m) are driving mix shift away from traditional guaranteed products.`,
    kpi: "CSM Adequacy",
    detectedAt: "3 days ago",
    predictedImpact: `If NB CSM generation stays at ${cs()}173m/9M run-rate (${cs()}231m annualized), the ${cs()}1.0bn cumulative NBV target for 2025-2027 requires acceleration to ${cs()}350m+/year by 2027`,
    actionRecommended: "Increase focus on high-margin Unit-Linked and Pension products where NB margins are highest. Review traditional Life pricing to ensure CSM accretion. Evaluate bancassurance channel capacity — partner channel contributing ~44% of Life premiums via the bank branch network.",
    status: "active",
    timeToDetect: "Real-time IFRS 17 monitoring",
    pmoDetectTime: "Quarterly actuarial review",
    valueSaved: `${cs()}38m CSM preservation + NBV acceleration`,
    valueSavedMillions: 38
  },
  {
    id: "ALERT-004",
    type: "risk",
    severity: "critical",
    title: "Solvency II Excess Capital: Optimization Opportunity",
    description: `Group Solvency II at 220% (Insurance Group 265%) with excess capital of ${cs()}6,502m over the SCR of ${cs()}5,438m. Own Funds of ${cs()}11,940m include Tier 1 at ${cs()}7,474m, Tier 2 at ${cs()}3,178m (including ${cs()}3,250m subordinated debt at 4.22% avg cost), and Tier 3 at ${cs()}1,287m. The capital position is comfortable but presents optimization opportunities. Insurance SCR of ${cs()}3,060m is dominated by Non-Life underwriting risk, while financial SCR of ${cs()}2,377m reflects the ${cs()}60.1bn investment portfolio (equities + alternatives at 10.8% of portfolio).`,
    kpi: "Solvency Ratio",
    detectedAt: "1 hour ago",
    predictedImpact: `${cs()}400m of excess capital could be redeployed into higher-yielding alternatives without breaching 200% floor — incremental yield of +12bps = ${cs()}72m/year`,
    actionRecommended: `Model Solvency II sensitivity for +2pp shift from government bonds to infrastructure debt. Review Tier 2 debt maturity profile — ${cs()}500m maturing 2026 presents refinancing opportunity at lower spread. Evaluate share buyback program within ${cs()}1.0bn excess capital target.`,
    status: "active",
    timeToDetect: "4 hours",
    pmoDetectTime: "Quarterly capital review",
    valueSaved: `${cs()}72m incremental investment income`,
    valueSavedMillions: 72
  },
  {
    id: "ALERT-005",
    type: "prediction",
    severity: "medium",
    title: "Nat Cat Exposure: Atmospheric Events Trend Monitoring",
    description: `Atmospheric events account for 6.1% of the Non-Life loss ratio (up from 5.4% in FY24). With ${cs()}1,018m in Fire/Property premiums and ${cs()}485m in Accident premiums exposed to weather-related claims, the portfolio faces growing climate risk. The market experienced 3 major flood events and 2 severe hailstorm episodes in 9M25. The parametric insurance product under development (Project EPIC-NM-203) aims to address this exposure, but trigger calibration remains in analysis phase.`,
    kpi: "Nat Cat Loss Ratio Impact",
    detectedAt: "6 hours ago",
    predictedImpact: `Each +1pp in atmospheric event impact = ~${cs()}68m additional claims. Q4 storm season could add 0.5-1.5pp to full-year loss ratio`,
    actionRecommended: "Activate catastrophe reserve acceleration program for Q4. Pre-position 200 additional claims adjusters in high-exposure flood zones. Review reinsurance excess-of-loss treaty limits — current attachment point may need raising given 2025 frequency. Accelerate parametric product development for flood coverage.",
    status: "active",
    timeToDetect: "6 hours",
    pmoDetectTime: "After loss event occurs",
    valueSaved: `${cs()}68m reserve protection per 1pp`,
    valueSavedMillions: 68
  },
  {
    id: "ALERT-006",
    type: "threshold",
    severity: "medium",
    title: "Regulatory Regulatory Calendar: DORA Compliance Deadline",
    description: "DORA (Digital Operational Resilience Act) compliance deadline was January 2025. Post-implementation audit by Regulatory expected Q1 2026. Current readiness assessment shows 78% completion across ICT risk management, incident reporting, and third-party oversight requirements. Telematics Division (3.4m telematics devices, core platform operations) is the primary entity requiring certification. 3 critical vendors still pending ICT concentration risk assessments.",
    kpi: "Regulatory Compliance Score",
    detectedAt: "Yesterday",
    predictedImpact: `Non-compliance risk: potential supervisory measures from Regulatory, plus reputational impact. Estimated remediation cost if deadline missed: ${cs()}15-25m`,
    actionRecommended: "Engage Big4 for DORA gap assessment. Prioritize ICT third-party risk register completion for 3 critical vendors. Schedule Regulatory liaison meeting to clarify audit scope. Allocate dedicated DORA compliance team from Telematics Division (8 FTEs).",
    status: "acknowledged",
    timeToDetect: "Continuous regulatory monitoring",
    pmoDetectTime: "When Regulatory notification received",
    valueSaved: `${cs()}25m regulatory risk avoidance`,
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
    { stat: "18 days", description: "faster claims settlement (industry case study)", source: "Industry Innovation Report" },
    { stat: `${cs()}75m+`, description: "saved annually through proactive monitoring", source: "Insurance Group 2024" }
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
  prtVolume: { baseline: 14.2, target: 17.5, unit: `${cs()}bn`, source: "9M25 Consolidated Results (7 Nov 2025), p.5" },
  combinedRatio: { baseline: 93.5, target: 92.0, unit: "%", source: "9M25 Consolidated Results (7 Nov 2025), p.14" },
  costSavings: { baseline: 0, target: 150, unit: `${cs()}m`, source: "9M25 Consolidated Results (7 Nov 2025), p.34" },
  cycleTime: { baseline: 35, target: 15, unit: "days", source: "9M25 Consolidated Results (7 Nov 2025), Claims Operations" },
  governanceRisk: { baseline: "High", target: "Low", source: "9M25 Consolidated Results (7 Nov 2025), p.78" },
  digitalInvestment: { baseline: 165, target: 280, unit: `${cs()}m`, source: "9M25 Consolidated Results (7 Nov 2025), p.45" },
  benefitsRealization: { baseline: 42, target: 85, unit: "%", source: "9M25 Consolidated Results (7 Nov 2025), p.52" },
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
        source: "9M25 Consolidated Results (7 Nov 2025), Claims Operations"
      },
      { 
        name: "Gross Written Premium", 
        baseline: 14.2, 
        designTarget: 15.5, 
        activateTarget: 16.5, 
        measureTarget: 17.5, 
        unit: `${cs()}bn`,
        source: "9M25 Consolidated Results (7 Nov 2025), p.5"
      },
      { 
        name: "Combined Ratio", 
        baseline: 93.5, 
        designTarget: 93.0, 
        activateTarget: 92.5, 
        measureTarget: 92.0, 
        unit: "%",
        source: "9M25 Consolidated Results (7 Nov 2025), p.14"
      },
      { 
        name: "Benefits Realized", 
        baseline: 42, 
        designTarget: 58, 
        activateTarget: 72, 
        measureTarget: 85, 
        unit: "%",
        source: "Enterprise Corporate Presentation December 2025, p.52"
      }
    ],
    challenges: ["speed", "planning", "certainty", "visibility"],
    expectedROI: `${cs()}55m annual value`,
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
        source: "Enterprise Digital Transformation Roadmap"
      },
      { 
        name: "Digital Efficiency Savings", 
        baseline: 0, 
        designTarget: 45, 
        activateTarget: 100, 
        measureTarget: 150, 
        unit: `${cs()}m`,
        source: "9M25 Consolidated Results (7 Nov 2025), p.34"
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
    expectedROI: `${cs()}150m cost savings`,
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
        source: "9M25 Consolidated Results (7 Nov 2025), Risk Section p.78"
      },
      { 
        name: "Audit Trail Coverage", 
        baseline: 45, 
        designTarget: 70, 
        activateTarget: 90, 
        measureTarget: 98, 
        unit: "%",
        source: "Enterprise Governance Framework"
      },
      { 
        name: "Risk Incidents", 
        baseline: 24, 
        designTarget: 15, 
        activateTarget: 8, 
        measureTarget: 3, 
        unit: "/quarter",
        source: "Enterprise Risk Register"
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
    expectedROI: `Risk mitigation + ${cs()}35m efficiency`,
    timeframe: "12 months",
    riskLevel: "Low"
  }
];

export const stages: { id: StageId; name: string; description: string; color: string }[] = [
  { 
    id: "design", 
    name: "Design", 
    description: "Define the strategic levers, success metrics, and implementation roadmap",
    color: "hsl(207, 100%, 40%)" // Enterprise Blue
  },
  { 
    id: "activate", 
    name: "Activate", 
    description: "Deploy automation, configure workflows, and enable real-time monitoring",
    color: "hsl(152, 100%, 32%)" // Enterprise Green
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
  
  const cycleTimeKPI = scenario.kpis.find(k => k.name.toLowerCase().includes("cycle") || k.name.toLowerCase().includes("settlement"));
  const targetValue = cycleTimeKPI ? getKPIValueForStage(cycleTimeKPI, stage) : 10;
  const baselineValue = cycleTimeKPI?.baseline || 35;
  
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

// Backward compatibility exports
export { strategicTargets2027 as strategicTargets2028 };
