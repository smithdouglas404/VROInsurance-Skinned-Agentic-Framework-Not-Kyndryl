import { db } from "./db";
import {
  divisions, divisionKpis, divisionOkrs, divisionRisks,
  companyOverview, alerts, climateMetrics,
  enterpriseRiskCategories, enterpriseRisks, benchmarks,
  strategicThemes, valueStreams, arts, teams, epics, programIncrements, sprints, risks, projectFinancials,
  whiteLabelConfigs
} from "@shared/schema";
import { eq } from "drizzle-orm";
import { getServerCurrencySymbol } from './storage';
import { serializeKeyResults } from './keyResults';

function cs() { return getServerCurrencySymbol(); }

export async function seedAllData() {
  try {
    const appliedConfigs = await db.select({ id: whiteLabelConfigs.id, companyName: whiteLabelConfigs.companyName })
      .from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.status, "applied"))
      .limit(1);
    if (appliedConfigs.length > 0) {
      console.log(`[seedAllData] Skipping seed — applied config exists: "${appliedConfigs[0].companyName}" (${appliedConfigs[0].id}). Dashboard data is managed by applyWhiteLabel().`);
      return;
    }
    await seedDivisions();
    await seedCompanyOverview();
    await seedAlerts();
    await seedClimateData();
    await seedEnterpriseRisks();
    await seedBenchmarks();
    await seedSAFeHierarchy();
    console.log("[seedAllData] All data seeding complete.");
  } catch (err) {
    console.error("[seedAllData] Error during seeding:", err);
  }
}

async function seedDivisions() {
  const existing = await db.select().from(divisions).where(eq(divisions.id, "div-motor")).limit(1);
  const existingShort = await db.select().from(divisions).where(eq(divisions.id, "motor")).limit(1);
  if (existing.length > 0 || existingShort.length > 0) {
    console.log("[seedDivisions] Divisions already seeded, skipping.");
    return;
  }

  const divisionData = [
    { id: "motor", name: "Motor Insurance", ceo: "Enrico San Pietro", profit2023: 3165, profit2024: 3301, changePercent: 4.3, description: `Italy's largest motor insurer with 10M+ policies and ~84% MTPL retention. MTPL ${cs()}2,438m + Motor Other Damage ${cs()}863m. 6bn telematics journeys recorded, >130 pricing variables. CoR 94.2% (9M25). Source: Enterprise 9M25 Results.`, color: "#183A56" },
    { id: "non-motor", name: "Non-Motor Insurance", ceo: "Matteo Laterza", profit2023: 2504, profit2024: 2560, changePercent: 4.8, description: `Property, liability, agriculture, and specialty lines excl. Health. Fire/Property ${cs()}1,018m, General TPL ${cs()}518m, Accident ${cs()}485m, Other ${cs()}538m. ~88% retention, ~600 data scientists. CoR 94.6% (9M25). Source: Enterprise 9M25 Results.`, color: "#2E7D32" },
    { id: "health", name: "Health Insurance", ceo: "Roberto Giay", profit2023: 819, profit2024: 923, changePercent: 12.7, description: `Integrated health ecosystem: Health Platform ${cs()}844m + Enterprise Ass. Health ${cs()}30m + Arca Health ${cs()}48m. Health Services welfare services, Santagostino ~50 health centers, ~11m Health customers. CoR 87.7% (9M25). Source: Enterprise 9M25 Results.`, color: "#C8102E" },
    { id: "life", name: "Life Insurance", ceo: "Carlo Cimbri", profit2023: 4928, profit2024: 5862, changePercent: 19.0, description: `Life premiums ${cs()}5,862m (+19.0% YoY). Traditional ${cs()}3,356m (57%), Pension Funds ${cs()}1,602m (27%), Unit-Linked ${cs()}667m (11%), Capitalization ${cs()}237m (4%). CSM ${cs()}2,619m. Pre-tax result ${cs()}276m (+24.7%). Source: Enterprise 9M25 Results.`, color: "#1565C0" },
    { id: "agency", name: "Agency Network", ceo: "Giacomo Campora", profit2023: 1078, profit2024: 1249, changePercent: 15.9, description: `2,400+ exclusive agencies distributing ${cs()}1,249m Life premiums (+15.9% YoY) via agent channel. 1,800 Insurance Family Specialists. Italy's largest exclusive agency network. ~16.9m Group customers. Source: Enterprise 9M25 Results.`, color: "#E65100" },
    { id: "bancassurance", name: "Distribution", ceo: "Isabella Fumagalli", profit2023: 2361, profit2024: 2564, changePercent: 8.5, description: `Distribution channel ${cs()}2,564m Life premiums (+8.5% YoY) via Partner Bank and banking partners. Enterprise Portal platform, including Arca Assicurazioni ${cs()}257m Non-Life (+11.6%). Source: Enterprise 9M25 Results.`, color: "#424242" },
    { id: "corporate", name: "Corporate & Holding", ceo: "Carlo Cimbri", profit2023: 46, profit2024: 66, changePercent: 43.5, description: `Group-level functions. Other segment pre-tax result ${cs()}66m (9M25 vs ${cs()}46m 9M24). IT transformation, IFRS17/Solvency II compliance (265% Insurance Group), DORA implementation, enterprise data platform. Source: Enterprise 9M25 Results.`, color: "#6B7280" },
    { id: "tech", name: "Technology & Digital", ceo: "Carlo Cimbri", profit2023: 45, profit2024: 55, changePercent: 22.2, description: "Telematics Division and digital transformation. Smart Move telematics platform with 10M+ connected vehicles, enterprise data lake, AI/ML center of excellence, and digital operational resilience (DORA). Driving innovation across all business segments.", color: "#7C3AED" },
  ];

  await db.insert(divisions).values(divisionData).onConflictDoNothing();
  console.log("[seedDivisions] 8 divisions inserted.");

  const kpiData = [
    { divisionId: "motor", name: "Motor GWP (9M25 ann.)", value2023: "4820", value2024: "5100", target2025: "5400", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "motor", name: "Motor Combined Ratio", value2023: "95.8", value2024: "94.2", target2025: "92", unit: "%", trend: "down", status: "at-risk" },
    { divisionId: "motor", name: "Motor Loss Ratio", value2023: "68.5", value2024: "66.8", target2025: "65", unit: "%", trend: "down", status: "on-track" },
    { divisionId: "motor", name: "MTPL Retention Rate", value2023: "82", value2024: "84", target2025: "87", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "motor", name: "Telematics Policies", value2023: "7.2", value2024: "8.5", target2025: "10", unit: "m", trend: "up", status: "on-track" },
    { divisionId: "motor", name: "Average Premium (MTPL)", value2023: "380", value2024: "402", target2025: "420", unit: `${cs()}`, trend: "up", status: "on-track" },
    { divisionId: "motor", name: "Claims Frequency (MTPL)", value2023: "5.8", value2024: "5.5", target2025: "5.2", unit: "%", trend: "down", status: "on-track" },
    { divisionId: "motor", name: "Bodily Injury Avg Cost", value2023: "18200", value2024: "19100", target2025: "18500", unit: `${cs()}`, trend: "up", status: "at-risk" },

    { divisionId: "non-motor", name: "Non-Motor GWP (9M25 ann.)", value2023: "2800", value2024: "3150", target2025: "3500", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "non-motor", name: "Non-Motor Combined Ratio", value2023: "95.8", value2024: "94.2", target2025: "93", unit: "%", trend: "down", status: "on-track" },
    { divisionId: "non-motor", name: "Nat Cat Exposure Coverage", value2023: "62", value2024: "71", target2025: "85", unit: "%", trend: "up", status: "at-risk" },
    { divisionId: "non-motor", name: "Nat Cat SCR", value2023: "500", value2024: "600", target2025: "650", unit: `${cs()}m`, trend: "up", status: "at-risk" },
    { divisionId: "non-motor", name: "Property Retention Rate", value2023: "86", value2024: "88", target2025: "90", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "non-motor", name: "SME Policies", value2023: "420", value2024: "465", target2025: "520", unit: "k", trend: "up", status: "on-track" },

    { divisionId: "health", name: "Health GWP (9M25 ann.)", value2023: "680", value2024: "785", target2025: "900", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "health", name: "Provider Network Size", value2023: "4800", value2024: "6200", target2025: "8000", unit: "providers", trend: "up", status: "on-track" },
    { divisionId: "health", name: "Claims Digital Rate", value2023: "45", value2024: "62", target2025: "80", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "health", name: "NPS Score", value2023: "68", value2024: "72", target2025: "75", unit: "score", trend: "up", status: "on-track" },
    { divisionId: "health", name: "Healthcare Services", value2023: "12", value2024: "14", target2025: "16", unit: "m/yr", trend: "up", status: "on-track" },
    { divisionId: "health", name: "Digital Health Engagement", value2023: "40", value2024: "50", target2025: "65", unit: "%", trend: "up", status: "at-risk" },

    { divisionId: "life", name: "Life GWP (9M25)", value2023: "5200", value2024: "5650", target2025: "6100", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "life", name: "Capital-Light Mix", value2023: "32", value2024: "38", target2025: "45", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "life", name: "Solvency II Ratio", value2023: "218", value2024: "222", target2025: "220", unit: "%", trend: "stable", status: "on-track" },
    { divisionId: "life", name: "New Business Value", value2023: "600", value2024: "750", target2025: "1000", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "life", name: "Protection Mix", value2023: "25", value2024: "28", target2025: "35", unit: "%", trend: "up", status: "at-risk" },
    { divisionId: "life", name: "Unit-Linked Share", value2023: "30", value2024: "35", target2025: "40", unit: "%", trend: "up", status: "on-track" },

    { divisionId: "agency", name: "Active Agencies", value2023: "2380", value2024: "2420", target2025: "2450", unit: "agencies", trend: "stable", status: "on-track" },
    { divisionId: "agency", name: "Insurance Specialists", value2023: "1400", value2024: "1600", target2025: "1800", unit: "specialists", trend: "up", status: "on-track" },
    { divisionId: "agency", name: "Policies per Household", value2023: "2.1", value2024: "2.3", target2025: "2.8", unit: "policies", trend: "up", status: "at-risk" },
    { divisionId: "agency", name: "Agent NPS", value2023: "42", value2024: "48", target2025: "55", unit: "score", trend: "up", status: "on-track" },
    { divisionId: "agency", name: "CRM Adoption Rate", value2023: "40", value2024: "58", target2025: "85", unit: "%", trend: "up", status: "at-risk" },
    { divisionId: "agency", name: "Digital Quotation Rate", value2023: "45", value2024: "62", target2025: "85", unit: "%", trend: "up", status: "on-track" },

    { divisionId: "bancassurance", name: "Distribution GWP (9M25 ann.)", value2023: "1450", value2024: "1720", target2025: "2100", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "bancassurance", name: "Non-Life Bank GWP", value2023: "480", value2024: "620", target2025: "800", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "bancassurance", name: "Active Bank Advisors", value2023: "4200", value2024: "6800", target2025: "10000", unit: "advisors", trend: "up", status: "at-risk" },
    { divisionId: "bancassurance", name: "Enterprise Portal Platform Adoption", value2023: "0", value2024: "40", target2025: "90", unit: "%", trend: "up", status: "at-risk" },
    { divisionId: "bancassurance", name: "Partner Branch Activation", value2023: "0", value2024: "280", target2025: "1500", unit: "branches", trend: "up", status: "at-risk" },

    { divisionId: "corporate", name: "IT Spend Ratio", value2023: "4.2", value2024: "4.5", target2025: "4.8", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "corporate", name: "Digital Adoption Rate", value2023: "42", value2024: "56", target2025: "70", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "corporate", name: "DORA Compliance", value2023: "35", value2024: "62", target2025: "100", unit: "%", trend: "up", status: "at-risk" },
    { divisionId: "corporate", name: "IFRS17 Reporting", value2023: "60", value2024: "85", target2025: "100", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "corporate", name: "Data Platform Coverage", value2023: "30", value2024: "55", target2025: "80", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "corporate", name: "AI Models in Production", value2023: "8", value2024: "15", target2025: "25", unit: "models", trend: "up", status: "on-track" },

    { divisionId: "tech", name: "Connected Vehicles", value2023: "7200000", value2024: "8500000", target2025: "10000000", unit: "devices", trend: "up", status: "on-track" },
    { divisionId: "tech", name: "Platform Uptime", value2023: "99.2", value2024: "99.5", target2025: "99.9", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "tech", name: "AI/ML Models Deployed", value2023: "8", value2024: "15", target2025: "25", unit: "models", trend: "up", status: "on-track" },
    { divisionId: "tech", name: "Digital Training Hours", value2023: "120000", value2024: "170000", target2025: "200000", unit: "hours", trend: "up", status: "on-track" },
    { divisionId: "tech", name: "API Integration Points", value2023: "45", value2024: "72", target2025: "100", unit: "endpoints", trend: "up", status: "on-track" },
    { divisionId: "tech", name: "Cloud Migration", value2023: "30", value2024: "50", target2025: "75", unit: "%", trend: "up", status: "on-track" },
  ];

  await db.insert(divisionKpis).values(kpiData).onConflictDoNothing();
  console.log("[seedDivisions] Division KPIs inserted.");

  const okrData = [
    {
      divisionId: "motor",
      objective: "Achieve 95% Motor CoR by 2027",
      keyResults: serializeKeyResults([
        { result: "Reduce claims frequency via telematics", progress: 60, target: 70, unit: "%" },
        { result: "Improve pricing accuracy with AI/ML models", progress: 72, target: 90, unit: "%" },
        { result: "Reduce average claims settlement time", progress: 14, target: 7, unit: "days" }
      ]),
      owner: "Giacomo Carbonari",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "motor",
      objective: "Scale telematics-based pricing to 70% of portfolio",
      keyResults: serializeKeyResults([
        { result: "Smart Move device installations", progress: 6, target: 7.35, unit: "m" },
        { result: "UBI policy conversion rate", progress: 55, target: 70, unit: "%" },
        { result: "Telematics data quality score", progress: 82, target: 95, unit: "%" }
      ]),
      owner: "Giacomo Carbonari",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "non-motor",
      objective: "Optimize risk-return across property portfolio",
      keyResults: serializeKeyResults([
        { result: "Property portfolio de-risking completion", progress: 45, target: 80, unit: "%" },
        { result: "Exposure concentration reduction", progress: 30, target: 50, unit: "%" },
        { result: "Nat Cat reinsurance optimization", progress: 600, target: 650, unit: `${cs()}m` }
      ]),
      owner: "Federica Mantovani",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "non-motor",
      objective: "Build AI-powered Nat Cat claims model",
      keyResults: serializeKeyResults([
        { result: "AI model accuracy for flood claims", progress: 78, target: 95, unit: "%" },
        { result: "Automated damage assessment coverage", progress: 40, target: 80, unit: "%" },
        { result: "Average Nat Cat claims settlement time", progress: 21, target: 10, unit: "days" }
      ]),
      owner: "Federica Mantovani",
      dueDate: "Q2 2027"
    },
    {
      divisionId: "health",
      objective: "Launch phygital health platform with modular coverage",
      keyResults: serializeKeyResults([
        { result: "Modular health products launched", progress: 5, target: 12, unit: "products" },
        { result: "Digital health platform active users", progress: 1.2, target: 3.0, unit: "m" },
        { result: "Phygital service touchpoints", progress: 350, target: 600, unit: "locations" }
      ]),
      owner: "Sergio Pedranzini",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "health",
      objective: "Achieve NPS >75 for proprietary health network",
      keyResults: serializeKeyResults([
        { result: "NPS for Health Services network", progress: 72, target: 75, unit: "score" },
        { result: "Santagostino patient satisfaction", progress: 78, target: 85, unit: "%" },
        { result: "Claims resolution time", progress: 5, target: 3, unit: "days" }
      ]),
      owner: "Sergio Pedranzini",
      dueDate: "Q2 2027"
    },
    {
      divisionId: "life",
      objective: `Grow Life New Business Value to ${cs()}1.0bn by 2027`,
      keyResults: serializeKeyResults([
        { result: "New Business Value growth", progress: 0.75, target: 1.0, unit: `${cs()}bn` },
        { result: "Unit-linked product share of new sales", progress: 35, target: 45, unit: "%" },
        { result: "Protection product penetration", progress: 28, target: 35, unit: "%" }
      ]),
      owner: "Sergio Pedranzini",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "life",
      objective: "Shift portfolio toward capital-light products",
      keyResults: serializeKeyResults([
        { result: "Capital-light products as % of new business", progress: 40, target: 60, unit: "%" },
        { result: "Solvency II capital release", progress: 120, target: 200, unit: `${cs()}m` },
        { result: "Average guarantee rate reduction", progress: 1.2, target: 0.8, unit: "%" }
      ]),
      owner: "Sergio Pedranzini",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "agency",
      objective: `Grow agency Non-Life premium to ${cs()}8.3bn (+3.9% CAGR)`,
      keyResults: serializeKeyResults([
        { result: "Non-Life premium through agency channel", progress: 7.4, target: 8.3, unit: `${cs()}bn` },
        { result: "Premium per agent growth", progress: 2.0, target: 2.2, unit: `${cs()}m` },
        { result: "Multi-product policy ratio", progress: 1.8, target: 2.5, unit: "products/customer" }
      ]),
      owner: "Claudio Sposito",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "agency",
      objective: "Deploy advanced CRM to 100% of network",
      keyResults: serializeKeyResults([
        { result: "CRM deployment across network", progress: 70, target: 100, unit: "%" },
        { result: "Agent digital engagement score", progress: 65, target: 90, unit: "%" },
        { result: "Lead conversion improvement", progress: 12, target: 25, unit: "%" }
      ]),
      owner: "Claudio Sposito",
      dueDate: "Q2 2027"
    },
    {
      divisionId: "bancassurance",
      objective: `Double Non-Life bancassurance premium to ${cs()}1.0bn by 2027 (+24% CAGR)`,
      keyResults: serializeKeyResults([
        { result: "Non-Life bancassurance premium", progress: 0.5, target: 1.0, unit: `${cs()}bn` },
        { result: "Enterprise Portal platform deployment", progress: 40, target: 90, unit: "%" },
        { result: "Partner Non-Life cross-sell ratio", progress: 8, target: 20, unit: "%" }
      ]),
      owner: "Claudio Sposito",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "corporate",
      objective: "Complete DORA and IFRS17 regulatory compliance",
      keyResults: serializeKeyResults([
        { result: "DORA compliance score", progress: 62, target: 100, unit: "%" },
        { result: "IFRS17 automated reporting", progress: 85, target: 100, unit: "%" },
        { result: "Enterprise data platform coverage", progress: 55, target: 80, unit: "%" }
      ]),
      owner: "Carlo Cimbri",
      dueDate: "Q4 2025"
    },
    {
      divisionId: "corporate",
      objective: "Scale AI/ML across enterprise operations",
      keyResults: serializeKeyResults([
        { result: "AI models deployed to production", progress: 15, target: 25, unit: "models" },
        { result: "Staff trained in digital/AI skills", progress: 12000, target: 16000, unit: "staff" },
        { result: "Process automation coverage", progress: 45, target: 70, unit: "%" }
      ]),
      owner: "CTO",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "tech",
      objective: "Deliver enterprise-wide digital platform",
      keyResults: serializeKeyResults([
        { result: "Unified data lake coverage", progress: 55, target: 80, unit: "%" },
        { result: "API integration points deployed", progress: 72, target: 100, unit: "endpoints" },
        { result: "Cloud migration completion", progress: 50, target: 75, unit: "%" }
      ]),
      owner: "CTO",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "tech",
      objective: "Scale Smart Move telematics to 10M connected vehicles",
      keyResults: serializeKeyResults([
        { result: "Connected vehicle devices", progress: 8500000, target: 10000000, unit: "devices" },
        { result: "Telematics data processing latency", progress: 200, target: 100, unit: "ms" },
        { result: "Real-time alerting coverage", progress: 70, target: 95, unit: "%" }
      ]),
      owner: "Telematics Division CTO",
      dueDate: "Q4 2027"
    },
  ];

  await db.insert(divisionOkrs).values(okrData).onConflictDoNothing();
  console.log("[seedDivisions] Division OKRs inserted.");

  const riskData = [
    { divisionId: "motor", type: "Nat Cat Frequency", level: "high", description: "Increasing frequency of natural catastrophe events impacting motor claims (hail, floods)", mitigation: "Enhanced telematics-based early warning systems and dynamic pricing adjustments" },
    { divisionId: "motor", type: "Regulatory Regulatory", level: "medium", description: "Regulatory regulatory changes on MTPL pricing transparency and minimum coverage requirements", mitigation: "Proactive regulatory engagement and compliance monitoring framework" },

    { divisionId: "non-motor", type: "Climate Change", level: "high", description: "Climate change increasing Nat Cat frequency and severity across Italian territory", mitigation: "Enhanced catastrophe modeling, reinsurance optimization, and portfolio de-risking strategy" },
    { divisionId: "non-motor", type: "Concentration Risk", level: "medium", description: "Property portfolio concentration risk in high-exposure Italian regions", mitigation: "Geographic diversification and exposure limits per zone" },

    { divisionId: "health", type: "Healthcare Cost Inflation", level: "high", description: "Rising healthcare costs and medical inflation impacting claims ratios", mitigation: "Proprietary healthcare network cost controls and preventive care programs" },
    { divisionId: "health", type: "Digital Adoption", level: "medium", description: "Digital adoption barriers among older customer segments", mitigation: "Phygital approach maintaining physical touchpoints alongside digital channels" },

    { divisionId: "life", type: "Interest Rate", level: "medium", description: "Interest rate environment impacting guaranteed product economics and investment returns", mitigation: "Accelerated shift to unit-linked and capital-light products with reduced guarantee exposure" },
    { divisionId: "life", type: "Competitive Pressure", level: "medium", description: "Competitor bancassurance pressure from major banking groups", mitigation: "Differentiated product innovation and proprietary distribution partnerships" },

    { divisionId: "agency", type: "Agent Demographics", level: "medium", description: "Agent retirement demographics creating network capacity risk in certain regions", mitigation: "Accelerated recruitment program and specialist training pipeline" },
    { divisionId: "agency", type: "Channel Competition", level: "medium", description: "Digital channel competition from insurtech and direct-to-consumer models", mitigation: "Digital tool enablement and phygital service model for agency differentiation" },

    { divisionId: "bancassurance", type: "Partner Relationship", level: "medium", description: "Bank partner relationship changes and potential consolidation in Italian banking sector", mitigation: "Long-term partnership agreements and multi-bank diversification strategy" },
    { divisionId: "bancassurance", type: "Regulatory Capital", level: "low", description: "Regulatory capital requirements for bancassurance distribution models", mitigation: "Capital-light product design and Solvency II optimization" },

    { divisionId: "corporate", type: "Regulatory Deadline", level: "high", description: "DORA compliance deadline with extensive ICT risk requirements across all Group entities", mitigation: "Dedicated DORA program with third-party audit support and phased implementation" },
    { divisionId: "corporate", type: "Technology Complexity", level: "medium", description: "Legacy system modernization across multiple Group entities and platforms", mitigation: "Incremental modernization with strangler fig pattern and cloud migration" },
    { divisionId: "corporate", type: "Talent Acquisition", level: "medium", description: "Competition for data science and AI engineering talent in Italian market", mitigation: "University partnerships, remote work policies, and internal training academy" },

    { divisionId: "tech", type: "Cybersecurity", level: "high", description: "Insurance sector increasingly targeted by cyber attacks with GDPR and DORA requirements", mitigation: "Multi-layer security architecture, SOC operations, and continuous penetration testing" },
    { divisionId: "tech", type: "Platform Integration", level: "medium", description: "Complex multi-platform integration across Smart Move, Enterprise Portal, and enterprise systems", mitigation: "API-first architecture with comprehensive integration testing and staged rollouts" },
  ];

  await db.insert(divisionRisks).values(riskData).onConflictDoNothing();
  console.log("[seedDivisions] Division risks inserted.");
}

async function seedCompanyOverview() {
  const existing = await db.select().from(companyOverview).limit(1);
  if (existing.length > 0) {
    console.log("[seedCompanyOverview] Company overview already seeded, skipping.");
    return;
  }

  await db.insert(companyOverview).values({
    companyName: "Insurance Group (Reference Demo)",
    yearsOfHistory: 61,
    employees: 16200,
    adjustedOperatingProfitValue: 1086,
    adjustedOperatingProfitUnit: `${cs()}m`,
    adjustedOperatingProfitYear: 2025,
    assetsUnderManagementValue: 80,
    assetsUnderManagementUnit: `${cs()}bn`,
    proprietaryAssetsValue: 16.9,
    proprietaryAssetsUnit: "m customers",
    fortune200: false,
    ceo: "Matteo Laterza",
    cfo: "Luca Zaccherini",
    cro: "Maurizio Corporate",
    climateDirector: "Carlo Cimbri",
    source: "Enterprise Gruppo 9M25 Results, Enterprise 2025-2027 Strategic Plan",
    sustainalyticsPercentile: 80,
    sustainalyticsRating: "Low Risk",
    msciRating: "A",
  });
  console.log("[seedCompanyOverview] Company overview inserted.");
}

async function seedAlerts() {
  const existing = await db.select().from(alerts).where(eq(alerts.id, "alert-1")).limit(1);
  if (existing.length > 0) {
    console.log("[seedAlerts] Alerts already seeded, skipping.");
    return;
  }

  const alertData = [
    {
      id: "alert-1",
      title: "Motor CoR 94.2% — Above 92% Strategic Target",
      message: "9M25 Motor Combined Ratio at 94.2%, 2.2pp above the 2027 Strategic Plan target of 92%. Bodily injury severity accelerating at +4.9% YoY. Claims frequency stable but average cost rising.",
      severity: "critical",
      category: "risk",
      status: "active",
      source: "9M25 Results + Actuarial Monitoring Dashboard",
      sourceEntityType: "division",
      sourceEntityId: "motor",
      metadata: JSON.stringify({
        type: "prediction",
        metric: "Motor Combined Ratio",
        value: "94.2% (9M25)",
        prediction: `At current trajectory, Motor CoR will reach 93.8% by FY25 — missing 92% target by 1.8pp. Each 1pp CoR improvement = ~${cs()}50m profit uplift.`,
        recommendation: "Accelerate Smart Move telematics rollout to remaining 30% of motor portfolio. Deploy ML pricing engine to all MTPL segments. Review bodily injury reserve adequacy.",
        targetPersona: "Motor CEO - Enrico San Pietro",
        division: "Motor Insurance",
        confidence: 94,
        actions: [{ label: "Review ML Pricing", type: "primary" }, { label: "Claims Analysis", type: "secondary" }],
        notifications: [
          { label: "Send to CUO", recipient: "Chief Underwriting Officer", channel: "email" },
          { label: "Notify Actuarial", recipient: "Actuarial Team", channel: "teams" },
          { label: "Email Steering Committee", recipient: "Motor Steering Committee", channel: "email" }
        ]
      })
    },
    {
      id: "alert-2",
      title: `Nat Cat Exposure — ${cs()}2.8B Aggregate at Risk`,
      message: "9M25 Non-Motor CoR at 92.9% but climate models show increasing flood/hail frequency in Po Valley and Northern Italy. DDL 1182 mandatory Nat Cat coverage creates both opportunity and concentration risk.",
      severity: "high",
      category: "risk",
      status: "active",
      source: "9M25 Results + AI Climate Model + ANIA Weather Data",
      sourceEntityType: "division",
      sourceEntityId: "non-motor",
      metadata: JSON.stringify({
        type: "prediction",
        metric: "Nat Cat Exposure",
        value: `${cs()}650m SCR (9M25)`,
        prediction: `Climate models project 25% more severe weather events in Northern Italy by 2028. Reinsurance costs likely +15% at next treaty renewal. Mandatory enterprise Nat Cat coverage = ${cs()}3-5B new addressable market.`,
        recommendation: "Commission urgent Nat Cat model recalibration with 2023 Emilia-Romagna flood data. Pre-negotiate reinsurance capacity. Launch parametric products for DDL 1182 compliance.",
        targetPersona: "CRO - Maurizio Corporate",
        division: "Non-Motor Insurance",
        confidence: 88,
        actions: [{ label: "Review Reinsurance", type: "primary" }, { label: "View Exposure Map", type: "secondary" }],
        notifications: [
          { label: "Alert CRO", recipient: "Maurizio Corporate", channel: "email" },
          { label: "Notify Reinsurance", recipient: "Reinsurance Team", channel: "teams" },
          { label: "Brief CEO", recipient: "Matteo Laterza", channel: "email" }
        ]
      })
    },
    {
      id: "alert-3",
      title: "Enterprise Portal Adoption 40% — Partner Ramp-Up Behind Plan",
      message: `9M25: Distribution digital platform at 40% vs 90% target. Only 280 of 1,500 Partner branches activated. Non-Life bank GWP ${cs()}620m on ${cs()}800m target. Change management gaps identified.`,
      severity: "high",
      category: "schedule",
      status: "active",
      source: "9M25 Results + Enterprise Portal Platform Analytics",
      sourceEntityType: "division",
      sourceEntityId: "bancassurance",
      metadata: JSON.stringify({
        type: "anomaly",
        metric: "Enterprise Portal Adoption",
        value: "40% vs 90% target",
        prediction: `At current activation rate of 30 branches/month, full Partner rollout extends to Q3 2027 — 6 months behind plan. ${cs()}180m Non-Life GWP at risk if not accelerated to 100 branches/month.`,
        recommendation: "Deploy dedicated Enterprise Portal training squads to top-50 underperforming Partner branches. Launch gamification incentive. Simplify Non-Life product shelf UX based on branch feedback.",
        targetPersona: "Distribution CEO - Isabella Fumagalli",
        division: "Distribution",
        confidence: 86,
        actions: [{ label: "Deploy Training", type: "primary" }, { label: "View Branch Data", type: "secondary" }],
        notifications: [
          { label: "Send to Partner", recipient: "Partner Partnership Team", channel: "email" },
          { label: "Notify Change Mgmt", recipient: "Change Management Office", channel: "teams" },
          { label: "Escalate to CEO", recipient: "Matteo Laterza", channel: "email" }
        ]
      })
    },
    {
      id: "alert-4",
      title: `Health Ecosystem Exceeding Growth — ${cs()}785m GWP`,
      message: `9M25: Health GWP growing +15.3% YoY to ${cs()}785m (annualized). Health Platform digital health users showing 22% lower claims costs. 2.5m Health Services welfare users with only 12% health insurance penetration.`,
      severity: "low",
      category: "agent",
      status: "active",
      source: "9M25 Results + Health Platform CRM Analytics",
      sourceEntityType: "division",
      sourceEntityId: "health",
      metadata: JSON.stringify({
        type: "recommendation",
        metric: "Health GWP Growth",
        value: `${cs()}785m (+15.3% YoY)`,
        prediction: `Phygital health model scaling faster than plan. If Health Services-Santagostino integration completed by Q2 2026, health GWP could reach ${cs()}1.1B by 2027 — exceeding ${cs()}900m target by 22%.`,
        recommendation: "Accelerate Health Services-Santagostino integration. Launch targeted health insurance campaigns to 2.5m corporate welfare users. Expand provider network to 8,000.",
        targetPersona: "Health CEO - Roberto Giay",
        division: "Health Insurance",
        confidence: 91,
        actions: [{ label: "Launch Campaign", type: "primary" }, { label: "View Segments", type: "secondary" }],
        notifications: [
          { label: "Send to Health CEO", recipient: "Roberto Giay", channel: "email" },
          { label: "Notify Marketing", recipient: "Marketing Team", channel: "teams" },
          { label: "Brief Board", recipient: "Board of Directors", channel: "email" }
        ]
      })
    },
    {
      id: "alert-5",
      title: "Family Specialists Driving 2.5x Cross-Sell",
      message: "9M25: 1,600 Insurance Family Specialists achieving 2.5x cross-sell ratio vs generalist agents. Policies per household up from 2.1 to 2.3. CRM adoption at 58% — below 85% target.",
      severity: "info",
      category: "agent",
      status: "active",
      source: "9M25 Results + Agency Performance Analytics",
      sourceEntityType: "division",
      sourceEntityId: "agency",
      metadata: JSON.stringify({
        type: "prediction",
        metric: "Specialist Performance",
        value: "2.5x cross-sell ratio",
        prediction: `Full specialist program (1,800) + CRM rollout could lift policies/household to 2.8 by 2026. Each 0.1 increase = ~${cs()}30m incremental premium. CRM adoption below 85% target risks limiting upside.`,
        recommendation: "Accelerate specialist recruitment to 1,800. Launch agency CRM champion program to boost adoption from 58% to 80%+. Deploy mobile-first CRM for field agents.",
        targetPersona: "Agency CEO - Giacomo Campora",
        division: "Agency Network",
        confidence: 89,
        actions: [{ label: "Expand Program", type: "primary" }, { label: "View Metrics", type: "secondary" }],
        notifications: [
          { label: "Send to Agency CEO", recipient: "Giacomo Campora", channel: "email" },
          { label: "Notify HR/Training", recipient: "HR Training Team", channel: "teams" },
          { label: "Update Distribution Board", recipient: "Distribution Steering Committee", channel: "email" }
        ]
      })
    },
    {
      id: "alert-6",
      title: "DORA Compliance at 62% — January Deadline Risk",
      message: "9M25: DORA compliance score at 62%, well below 100% requirement. ICT risk management framework gaps in third-party oversight and incident reporting. Multiple Group entities require remediation.",
      severity: "high",
      category: "risk",
      status: "active",
      source: "9M25 Compliance Dashboard + Regulatory Requirements",
      sourceEntityType: "division",
      sourceEntityId: "corporate",
      metadata: JSON.stringify({
        type: "threshold",
        metric: "DORA Compliance",
        value: "62% vs 100% required",
        prediction: "At current remediation velocity, DORA compliance will reach ~85% by January deadline. Remaining 15% in ICT third-party and incident reporting could trigger Regulatory supervisory action.",
        recommendation: "Engage external DORA compliance consultants for critical gap areas. Accelerate ICT third-party risk assessments. Deploy incident reporting automation.",
        targetPersona: "Chairman - Carlo Cimbri",
        division: "Corporate & Holding",
        confidence: 92,
        actions: [{ label: "View Gaps", type: "primary" }, { label: "Resource Plan", type: "secondary" }],
        notifications: [
          { label: "Alert Compliance", recipient: "Head of Compliance", channel: "email" },
          { label: "Notify CRO", recipient: "Maurizio Corporate", channel: "teams" },
          { label: "Escalate to Board", recipient: "Board Risk Committee", channel: "email" }
        ]
      })
    },
    {
      id: "alert-7",
      title: "Solvency II 220% — Monitor BTP Spread Sensitivity",
      message: "9M25: Solvency II ratio at 220% (Enterprise) / 265% (Group). Italian BTP-Bund spread at 130bps. Significant sovereign bond holdings create spread sensitivity on own funds.",
      severity: "high",
      category: "risk",
      status: "active",
      source: "9M25 Results + ALM Analytics + Market Data",
      sourceEntityType: "division",
      sourceEntityId: "corporate",
      metadata: JSON.stringify({
        type: "prediction",
        metric: "Solvency II Ratio",
        value: "220% Enterprise / 265% Group",
        prediction: "Each 50bps BTP spread widening reduces Solvency ratio by ~8-10pp. A 200bps spread scenario would bring ratio to ~195% — still above regulatory minimum but approaching internal limit of 180%.",
        recommendation: "Review BTP hedge ratio and duration management. Prepare contingent capital actions for stress scenarios. Monitor ECB policy and Italian fiscal dynamics.",
        targetPersona: "CFO - Luca Zaccherini",
        division: "Corporate & Holding",
        confidence: 85,
        actions: [{ label: "Review ALM", type: "primary" }, { label: "Stress Test", type: "secondary" }],
        notifications: [
          { label: "Alert CFO", recipient: "Luca Zaccherini", channel: "email" },
          { label: "Notify Investment", recipient: "Investment Management", channel: "teams" },
          { label: "Brief Risk Committee", recipient: "Board Risk Committee", channel: "email" }
        ]
      })
    },
    {
      id: "alert-8",
      title: "Life Capital-Light Shift Accelerating — 38% Mix",
      message: `9M25: Capital-light products (unit-linked + protection) now 38% of life mix, up from 32% in 2023. Life GWP ${cs()}5,862m strong. New Business Value improving with higher-margin product shift.`,
      severity: "low",
      category: "agent",
      status: "active",
      source: "9M25 Results + Product Analytics",
      sourceEntityType: "division",
      sourceEntityId: "life",
      metadata: JSON.stringify({
        type: "recommendation",
        metric: "Capital-Light Mix",
        value: "38% (target 45%)",
        prediction: `Capital-light mix on trajectory to reach 45% by FY2026, releasing ~${cs()}200m Solvency II capital. Each 1pp shift from guaranteed to unit-linked improves NBV margin by ~15bps.`,
        recommendation: "Accelerate protection product bundling with motor/health. Launch PIR-compliant investment products via bancassurance. Target 50% capital-light mix by 2027.",
        targetPersona: "Life Insurance - Carlo Cimbri",
        division: "Life Insurance",
        confidence: 87,
        actions: [{ label: "Product Roadmap", type: "primary" }, { label: "Capital Impact", type: "secondary" }],
        notifications: [
          { label: "Send to Product", recipient: "Life Product Team", channel: "email" },
          { label: "Notify CFO", recipient: "Luca Zaccherini", channel: "teams" },
          { label: "Update Investors", recipient: "Investor Relations", channel: "email" }
        ]
      })
    }
  ];

  await db.insert(alerts).values(alertData).onConflictDoNothing();
  console.log("[seedAlerts] 8 AI alerts inserted.");
}

async function seedClimateData() {
  const existing = await db.select().from(climateMetrics).where(eq(climateMetrics.category, "headline")).limit(1);
  if (existing.length > 0) {
    console.log("[seedClimateData] Climate metrics already seeded, skipping.");
    return;
  }

  const climateRecords = [
    { category: "headline", metricName: "Operational Footprint Reduction", value: 63, unit: "%", description: "Scope 1&2 emissions reduction target by 2030", baseYear: 2019, source: "Insurance Group Sustainability Report 2024" },
    { category: "headline", metricName: "Customers Served", value: 16.9, unit: "m customers", description: "Total customers served across Group", source: "Insurance Group Sustainability Report 2024" },
    { category: "headline", metricName: "Nat Cat SCR Capital", value: 600, unit: `${cs()}m+`, description: "Capital allocated for Nat Cat SCR mandatory enterprise coverage", source: "Insurance Group Sustainability Report 2024" },
    { category: "headline", metricName: "Financed Emissions Reduction", value: 50, unit: "%", description: "Scope 3 emissions reduction target by 2030", baseYear: 2019, source: "Insurance Group Sustainability Report 2024" },
    { category: "headline", metricName: "ESG Products", value: 40, unit: "%", description: "Products with environmental/social impact", source: "Insurance Group Sustainability Report 2024" },
    { category: "headline", metricName: "Net Zero Target Year", value: 2030, unit: "year", description: "Net zero target year", source: "Insurance Group Sustainability Report 2024" },

    { category: "sasb", metricName: "Scope 1 Emissions", value: 12500, unit: "tCO2e", description: "Direct greenhouse gas emissions from operations", source: "Insurance Group Sustainability Report 2024" },
    { category: "sasb", metricName: "Scope 2 Emissions", value: 8200, unit: "tCO2e", description: "Indirect emissions from purchased energy", source: "Insurance Group Sustainability Report 2024" },
    { category: "sasb", metricName: "Scope 3 Emissions", value: 4500000, unit: "tCO2e", description: "Investment portfolio and value chain emissions", source: "Insurance Group Sustainability Report 2024" },
    { category: "sasb", metricName: "CO2 Intensity Rate", value: 1.3, unit: "tCO2e/employee", description: "CO2 intensity per employee", source: "Insurance Group Sustainability Report 2024" },
    { category: "sasb", metricName: "Total GHG Emissions", value: 4520700, unit: "tCO2e", description: "Total Scope 1+2+3", source: "Insurance Group Sustainability Report 2024" },

    { category: "operational", metricName: "Total Operational Footprint 2024", value: 20700, unit: "tCO2e", description: "Total Scope 1+2 operational emissions", source: "Insurance Group Sustainability Report 2024" },
    { category: "operational", metricName: "Scope 1&2 Reduction Target", value: 63, unit: "%", description: "Reduction target by 2030 vs 2019", baseYear: 2019, targetYear: 2030, source: "Insurance Group Sustainability Report 2024" },
    { category: "operational", metricName: "Telematics Devices", value: 10000000, unit: "devices", description: "Smart Move telematics devices deployed", source: "Insurance Group Sustainability Report 2024" },
    { category: "operational", metricName: "Solar Installations", value: 2.4, unit: "MW", description: "Solar panels on owned buildings", source: "Insurance Group Sustainability Report 2024" },
    { category: "operational", metricName: "Digital Tool Adoption", value: 85, unit: "%", description: "Digital tool adoption across agency network", source: "Insurance Group Sustainability Report 2024" },

    { category: "targets", metricName: "Carbon Intensity Reduction", value: 42, unit: "%", description: "Progress toward 63% reduction by 2030", targetValue: 63, targetYear: 2030, baseYear: 2019, progress: 42, source: "Insurance Group Sustainability Report 2024" },
    { category: "targets", metricName: "Sustainable Operations", value: 72, unit: "%", description: "Renewable energy for owned buildings", targetValue: 100, targetYear: 2030, progress: 72, source: "Insurance Group Sustainability Report 2024" },
    { category: "targets", metricName: "Portfolio Temperature", value: 2.1, unit: "°C", description: "Investment portfolio temperature alignment", targetValue: 1.5, source: "Insurance Group Sustainability Report 2024" },
    { category: "targets", metricName: "Supplier Engagement", value: 55, unit: "%", description: "Suppliers with sustainability commitments", targetValue: 80, targetYear: 2027, progress: 55, source: "Insurance Group Sustainability Report 2024" },

    { category: "cleanEnergy", metricName: "Solar on Buildings", value: 2.4, unit: "MW", description: "Solar panels on owned buildings", source: "Insurance Group Sustainability Report 2024" },
    { category: "cleanEnergy", metricName: "Renewable Energy Sourced", value: 72, unit: "%", description: "Renewable energy sourced for operations", source: "Insurance Group Sustainability Report 2024" },

    { category: "context", metricName: "Warmest Year on Record", value: 2024, unit: "year", description: "Warmest year on record", source: "IPCC Climate Report 2024" },
    { category: "context", metricName: "Temperature Breach", value: 1.5, unit: "°C", description: "First calendar year to breach 1.5°C", source: "IPCC Climate Report 2024" },
    { category: "context", metricName: "Worst Case Warming", value: 3.1, unit: "°C", description: "Temperature increase on current trajectory", source: "IPCC Climate Report 2024" },

    { category: "workforce", metricName: "Total Employees", value: 16000, unit: "employees", description: "Total workforce across Group", source: "Insurance Group Sustainability Report 2024" },
    { category: "workforce", metricName: "Women Percentage", value: 48, unit: "%", description: "Female representation", source: "Insurance Group Sustainability Report 2024" },
    { category: "workforce", metricName: "TRIR", value: 0.15, unit: "rate", description: "Total Recordable Incident Rate", source: "Insurance Group Sustainability Report 2024" },
    { category: "workforce", metricName: "Training Hours", value: 170000, unit: "hours", description: "Training hours in technology, digital, and AI", source: "Insurance Group Sustainability Report 2024" },

    { category: "nature", metricName: "Water Recycled", value: 65, unit: "%", description: "Water recycled/reused in office operations", source: "Insurance Group Environmental Report 2024" },
    { category: "nature", metricName: "Waste Recycled", value: 88, unit: "%", description: "Waste recycled from office operations", source: "Insurance Group Environmental Report 2024" },

    { category: "gridReliability", metricName: "NPS Score", value: 72, unit: "NPS score", description: "Net Promoter Score across health services", source: "Insurance Group Operational Report 2024" },
    { category: "gridReliability", metricName: "Healthcare Services Target", value: 16, unit: "m services", description: "Healthcare services delivered (2025-2027 target)", source: "Insurance Group Operational Report 2024" },
    { category: "gridReliability", metricName: "Digital Platform Uptime", value: 99.5, unit: "%", description: "Digital platform uptime", source: "Insurance Group Operational Report 2024" },
    { category: "gridReliability", metricName: "Claims Settlement Time", value: 3.2, unit: "days", description: "Average claims settlement time", source: "Insurance Group Operational Report 2024" },
  ];

  await db.insert(climateMetrics).values(climateRecords).onConflictDoNothing();
  console.log("[seedClimateData] Climate metrics inserted.");
}

async function seedEnterpriseRisks() {
  const existing = await db.select().from(enterpriseRiskCategories).where(eq(enterpriseRiskCategories.id, "underwriting")).limit(1);
  if (existing.length > 0) {
    console.log("[seedEnterpriseRisks] Enterprise risks already seeded, skipping.");
    return;
  }

  const categories = [
    { id: "underwriting", name: "Underwriting Risk", subtitle: "Insurance and reserving", icon: "Shield", color: "#C50B30" },
    { id: "regulatory", name: "Regulatory Risk", subtitle: "Compliance and policy", icon: "TrendingUp", color: "#007FAA" },
    { id: "market", name: "Market Risk", subtitle: "Financial and investment exposure", icon: "CreditCard", color: "#f59e0b" },
    { id: "climate", name: "Climate & ESG Risk", subtitle: "Physical and transition exposure", icon: "Droplets", color: "#10b981" },
    { id: "technology-cyber", name: "Technology & Cyber Risk", subtitle: "Digital and security threats", icon: "AlertTriangle", color: "#6366f1" },
  ];

  await db.insert(enterpriseRiskCategories).values(categories).onConflictDoNothing();
  console.log("[seedEnterpriseRisks] 5 enterprise risk categories inserted.");

  const riskEntries = [
    { categoryId: "underwriting", name: "Nat Cat claims exposure", description: `Increasing frequency and severity of natural catastrophe events (floods, hail, earthquakes) across Italian territory. SCR Nat Cat at ${cs()}600m+ with mandatory enterprise coverage creating new exposures.`, severity: "high", trend: "worsening" },
    { categoryId: "underwriting", name: "Motor loss ratio volatility", description: "MTPL combined ratio management with Motor CoR currently at 100%, targeting 95% by 2027. Claims inflation and bodily injury severity trends require continuous pricing calibration.", severity: "high", trend: "improving" },
    { categoryId: "underwriting", name: "Health claims cost inflation", description: "Rising healthcare costs impacting health insurance profitability. Medical inflation exceeding general CPI requires active network management and prevention-based approaches.", severity: "medium", trend: "worsening" },
    { categoryId: "underwriting", name: "Life guarantee exposure", description: "Legacy guaranteed life products with above-market guarantees creating reinvestment risk. Strategic shift to unit-linked and capital-light products underway.", severity: "medium", trend: "improving" },

    { categoryId: "regulatory", name: "Regulatory regulatory changes", description: "Regulatory regulatory developments on MTPL pricing transparency, minimum coverage standards, and conduct of business requirements impacting product design and distribution.", severity: "high", trend: "stable" },
    { categoryId: "regulatory", name: "Solvency II evolution", description: "Solvency II 2020 review introducing changes to long-term guarantee measures, interest rate risk modules, and proportionality requirements.", severity: "medium", trend: "stable" },
    { categoryId: "regulatory", name: "EIOPA guidelines", description: "European insurance supervisory convergence measures on ORSA, value for money, sustainable finance disclosure, and digital operational resilience (DORA).", severity: "medium", trend: "stable" },
    { categoryId: "regulatory", name: "Mandatory Nat Cat coverage", description: `New Italian mandatory enterprise Nat Cat coverage legislation creating both opportunities (${cs()}600m+ SCR) and compliance challenges for product design and pricing.`, severity: "high", trend: "volatile" },

    { categoryId: "market", name: "Interest rate sensitivity", description: `${cs()}80bn+ AUM sensitivity to interest rate movements impacting investment returns and life product guarantees. Duration gap management critical for Solvency II ratio.`, severity: "high", trend: "volatile" },
    { categoryId: "market", name: "Italian sovereign spread", description: "Significant Italian government bond holdings creating BTP-Bund spread sensitivity. Spread widening impacts Solvency II own funds and balance sheet valuation.", severity: "high", trend: "stable" },
    { categoryId: "market", name: "Equity market exposure", description: "Unit-linked and multi-asset fund performance impacting management fee income and customer satisfaction. Market volatility affects new business volumes.", severity: "medium", trend: "stable" },
    { categoryId: "market", name: "Real estate valuation", description: "Property investment portfolio exposed to Italian commercial real estate market dynamics. Valuation adjustments impacting own funds.", severity: "medium", trend: "improving" },

    { categoryId: "climate", name: "Physical climate impacts on underwriting", description: "Increasing climate-related claims from floods, hailstorms, and extreme weather events. Italian territory particularly exposed to hydrogeological risk and heat waves.", severity: "high", trend: "worsening" },
    { categoryId: "climate", name: "Transition risk in investment portfolio", description: "Carbon-intensive assets in investment portfolio facing stranded asset risk. Portfolio temperature alignment at 2.1°C vs 1.5°C Paris target.", severity: "medium", trend: "improving" },
    { categoryId: "climate", name: "Sustainability disclosure requirements", description: "CSRD, EU Taxonomy, and SFDR reporting requirements creating compliance complexity and operational burden across Group entities.", severity: "medium", trend: "worsening" },

    { categoryId: "technology-cyber", name: "Cybersecurity threats", description: "Insurance sector increasingly targeted by cyber attacks. Customer data protection, GDPR compliance, and DORA digital operational resilience requirements.", severity: "high", trend: "worsening" },
    { categoryId: "technology-cyber", name: "Digital transformation execution", description: "Complex multi-platform digital transformation across Enterprise Portal, agency CRM, and health platforms. Integration risks and legacy system dependencies.", severity: "medium", trend: "stable" },
    { categoryId: "technology-cyber", name: "AI/ML model risk", description: "Growing reliance on AI/ML for pricing, claims, and underwriting creates model risk. Regulatory scrutiny on algorithmic fairness and explainability.", severity: "medium", trend: "worsening" },
    { categoryId: "technology-cyber", name: "Data privacy and GDPR", description: "16.9 million customer records requiring robust data protection. Telematics and health data creating enhanced privacy obligations under GDPR and sector-specific rules.", severity: "medium", trend: "stable" },
  ];

  await db.insert(enterpriseRisks).values(riskEntries).onConflictDoNothing();
  console.log("[seedEnterpriseRisks] Enterprise risks inserted.");
}

async function seedBenchmarks() {
  const existing = await db.select().from(benchmarks).limit(1);
  if (existing.length > 0) {
    console.log("[seedBenchmarks] Benchmarks already seeded, skipping.");
    return;
  }

  const benchmarkData = [
    { benchmarkKey: "italian-market-total-capacity", name: "Italian Insurance Market Total Capacity", value: 165, unit: `${cs()}bn`, category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "italian-market-total-projects", name: "Italian Insurance Market Total Projects", value: 320, unit: "projects", category: "operational", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },

    { benchmarkKey: "default-market-volume", name: "Insurance Group Market Volume", value: 14.8, unit: `${cs()}bn`, category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "default-market-share", name: "Insurance Group Market Share", value: 22.0, unit: "%", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "generali-market-volume", name: "Generali Market Volume", value: 28.5, unit: `${cs()}bn`, category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "generali-market-share", name: "Generali Market Share", value: 32.5, unit: "%", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "allianz-italia-market-volume", name: "Allianz Italia Market Volume", value: 8.2, unit: `${cs()}bn`, category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "allianz-italia-market-share", name: "Allianz Italia Market Share", value: 12.0, unit: "%", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "intesa-sanpaolo-vita-volume", name: "Intesa Sanpaolo Vita Market Volume", value: 12.4, unit: `${cs()}bn`, category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "intesa-sanpaolo-vita-share", name: "Intesa Sanpaolo Vita Market Share", value: 10.5, unit: "%", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "poste-vita-volume", name: "Poste Vita Market Volume", value: 10.8, unit: `${cs()}bn`, category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "poste-vita-share", name: "Poste Vita Market Share", value: 8.5, unit: "%", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },

    { benchmarkKey: "default-solvency-ratio", name: "Insurance Group Solvency II Ratio", value: 220, unit: "%", category: "financial", industry: "insurance", source: "Solvency II Ratio - Company Financial Reports 2024", year: 2024 },
    { benchmarkKey: "generali-solvency-ratio", name: "Generali Solvency II Ratio", value: 210, unit: "%", category: "financial", industry: "insurance", source: "Solvency II Ratio - Company Financial Reports 2024", year: 2024 },
    { benchmarkKey: "allianz-italia-solvency-ratio", name: "Allianz Italia Solvency II Ratio", value: 235, unit: "%", category: "financial", industry: "insurance", source: "Solvency II Ratio - Company Financial Reports 2024", year: 2024 },
    { benchmarkKey: "poste-vita-solvency-ratio", name: "Poste Vita Solvency II Ratio", value: 195, unit: "%", category: "financial", industry: "insurance", source: "Solvency II Ratio - Company Financial Reports 2024", year: 2024 },

    { benchmarkKey: "default-esg-sustainalytics", name: "Enterprise Sustainalytics Score", value: 80, unit: "percentile", category: "operational", industry: "insurance", source: "Company Reports, MSCI ESG Ratings 2024", year: 2024 },
    { benchmarkKey: "generali-esg-sustainalytics", name: "Generali Sustainalytics Score", value: 88, unit: "percentile", category: "operational", industry: "insurance", source: "Company Reports, MSCI ESG Ratings 2024", year: 2024 },
    { benchmarkKey: "allianz-italia-esg-sustainalytics", name: "Allianz Italia Sustainalytics Score", value: 85, unit: "percentile", category: "operational", industry: "insurance", source: "Company Reports, MSCI ESG Ratings 2024", year: 2024 },
    { benchmarkKey: "intesa-sanpaolo-esg-sustainalytics", name: "Intesa Sanpaolo Vita Sustainalytics Score", value: 75, unit: "percentile", category: "operational", industry: "insurance", source: "Company Reports, MSCI ESG Ratings 2024", year: 2024 },
    { benchmarkKey: "poste-vita-esg-sustainalytics", name: "Poste Vita Sustainalytics Score", value: 68, unit: "percentile", category: "operational", industry: "insurance", source: "Company Reports, MSCI ESG Ratings 2024", year: 2024 },
  ];

  await db.insert(benchmarks).values(benchmarkData).onConflictDoNothing();
  console.log("[seedBenchmarks] Industry benchmarks inserted.");
}

async function seedSAFeHierarchy() {
  const existing = await db.select().from(strategicThemes).where(eq(strategicThemes.id, "st-stronger-profitability")).limit(1);
  if (existing.length > 0) {
    console.log("[seedSAFeHierarchy] SAFe hierarchy already seeded, skipping.");
    return;
  }

  await db.insert(strategicThemes).values([
    { id: "st-stronger-profitability", portfolioId: "portfolio-motor", name: "Stronger Industrial Profitability", description: `Drive best-in-class combined ratio to 92% through AI pricing, telematics leadership, and claims digitalization across Motor and Non-Motor lines. Target: ${cs()}3.8bn cumulative net profit 2025-2027.`, timeHorizon: "2025-2027", budgetAllocation: `${cs()}1.2bn`, status: "active" },
    { id: "st-faster-offering", portfolioId: "portfolio-health", name: "Faster Integrated Offering", description: `Accelerate integrated insurance-service offering combining Health ecosystem (Health Services+Santagostino), Life capital-light shift, and protection bundling. Target: 50% capital-light mix, ${cs()}900M health GWP.`, timeHorizon: "2025-2027", budgetAllocation: `${cs()}800m`, status: "active" },
    { id: "st-stronger-distribution", portfolioId: "portfolio-agency", name: "Stronger Distribution", description: `Transform distribution through agency excellence (2,400 agencies, 1,800 Family Specialists) and bancassurance scale (Enterprise Portal platform, 10,000 Partner advisors). Target: ${cs()}2.5bn bancassurance GWP.`, timeHorizon: "2025-2027", budgetAllocation: `${cs()}650m`, status: "active" },
    { id: "st-better-tech-people", portfolioId: "portfolio-corporate", name: "Better Tech & People", description: "Enterprise technology transformation: DORA compliance, enterprise data platform, AI/ML capabilities, and people development. Enable digital adoption rate >70%.", timeHorizon: "2025-2027", budgetAllocation: `${cs()}550m`, status: "active" },
  ]).onConflictDoNothing();

  await db.insert(valueStreams).values([
    { id: "vs-motor", portfolioId: "portfolio-motor", name: "Motor Insurance Value Stream", description: "End-to-end motor insurance from quote through claims settlement. 10M+ policies, AI pricing, telematics UBI, digital FNOL.", type: "operational", customerSegment: "Individual & Fleet Policyholders", valueProposition: "Fastest quote-to-bind, lowest premiums via telematics, digital-first claims", owner: "Enrico San Pietro", status: "active", leadTime: "14 days", throughput: "45 features/PI" },
    { id: "vs-nonmotor", portfolioId: "portfolio-nonmotor", name: "Non-Motor Insurance Value Stream", description: "Property, liability, agriculture, Nat Cat coverage with advanced risk mapping and parametric products.", type: "operational", customerSegment: "Enterprise & SME Policyholders", valueProposition: "Comprehensive property protection with real-time Nat Cat alerting", owner: "Matteo Laterza", status: "active", leadTime: "18 days", throughput: "38 features/PI" },
    { id: "vs-health", portfolioId: "portfolio-health", name: "Health Insurance Value Stream", description: "Integrated health ecosystem: insurance + Health Services welfare + Santagostino clinics + telemedicine.", type: "operational", customerSegment: "Individual & Corporate Health", valueProposition: "Italy #1 integrated health ecosystem with 8,000+ providers", owner: "Roberto Giay", status: "active", leadTime: "21 days", throughput: "32 features/PI" },
    { id: "vs-life", portfolioId: "portfolio-life", name: "Life & Savings Value Stream", description: "Life insurance, unit-linked, protection, PIR products with capital-light focus per Strategic Plan.", type: "operational", customerSegment: "Individual & Institutional Investors", valueProposition: "Capital-efficient savings and comprehensive life protection", owner: "Carlo Cimbri", status: "active", leadTime: "16 days", throughput: "35 features/PI" },
    { id: "vs-agency", portfolioId: "portfolio-agency", name: "Agency Distribution Value Stream", description: "Agency network transformation: CRM, specialist certification, capacity planning for 2,400 agencies.", type: "operational", customerSegment: "Agency Network Partners", valueProposition: "Best-in-class agency tools for insurance advisory excellence", owner: "Giacomo Campora", status: "active", leadTime: "12 days", throughput: "28 features/PI" },
    { id: "vs-banca", portfolioId: "portfolio-banca", name: "Distribution Value Stream", description: "Insurance distribution through Partner and banking partners via Enterprise Portal digital platform.", type: "operational", customerSegment: "Bank Customers & Advisors", valueProposition: "Seamless insurance buying through trusted banking relationships", owner: "Isabella Fumagalli", status: "active", leadTime: "15 days", throughput: "30 features/PI" },
    { id: "vs-climate", portfolioId: "portfolio-climate", name: "Climate & ESG Value Stream", description: "Group-wide climate strategy: underwriting ESG products, portfolio decarbonization, emissions reduction.", type: "supporting", customerSegment: "All Stakeholders", valueProposition: "Responsible insurer: risk carrier, risk manager, institutional investor", owner: "Carlo Cimbri", status: "active", leadTime: "25 days", throughput: "22 features/PI" },
    { id: "vs-corporate", portfolioId: "portfolio-corporate", name: "Corporate Technology Value Stream", description: "Enterprise platforms, DORA compliance, data platform, and cross-divisional technology enablement.", type: "supporting", customerSegment: "Internal Business Units", valueProposition: "Scalable, compliant, AI-enabled enterprise technology foundation", owner: "CTO Office", status: "active", leadTime: "20 days", throughput: "25 features/PI" },
  ]).onConflictDoNothing();

  await db.insert(arts).values([
    { id: "art-motor-pricing", valueStreamId: "vs-motor", portfolioId: "portfolio-motor", name: "Motor Pricing ART", description: "AI/ML pricing engine and telematics data pipeline for MTPL and comprehensive motor products", releaseTrainEngineer: "Lorenzo Conti", productManager: "Enrico San Pietro", systemArchitect: "Marco Rossi", status: "active", piCadence: "10 weeks", teamCount: "4", velocity: "142", predictability: "87%" },
    { id: "art-connected-vehicles", valueStreamId: "vs-motor", portfolioId: "portfolio-motor", name: "Connected Vehicles ART", description: "Smart Move telematics platform and next-gen device ecosystem for UBI products", releaseTrainEngineer: "Valentina Greco", productManager: "Andrea Moretti", systemArchitect: "Paolo Ricci", status: "active", piCadence: "10 weeks", teamCount: "3", velocity: "108", predictability: "91%" },
    { id: "art-motor-claims", valueStreamId: "vs-motor", portfolioId: "portfolio-motor", name: "Motor Claims ART", description: "Digital FNOL, photo assessment, body shop network, and claims automation", releaseTrainEngineer: "Francesca Lombardi", productManager: "Sara Colombo", systemArchitect: "Luca Barbieri", status: "active", piCadence: "10 weeks", teamCount: "3", velocity: "95", predictability: "84%" },
    { id: "art-catastrophe-mgmt", valueStreamId: "vs-nonmotor", portfolioId: "portfolio-nonmotor", name: "Catastrophe Management ART", description: "Nat Cat claims settlement, real-time alerting, satellite damage assessment, reinsurance automation", releaseTrainEngineer: "Giovanni Martinelli", productManager: "Matteo Laterza", systemArchitect: "Elena Fontana", status: "active", piCadence: "10 weeks", teamCount: "4", velocity: "118", predictability: "79%" },
    { id: "art-product-engineering", valueStreamId: "vs-nonmotor", portfolioId: "portfolio-nonmotor", name: "Product Engineering ART", description: "Non-motor product design, dynamic pricing, advanced risk mapping, portfolio analytics", releaseTrainEngineer: "Simone Galli", productManager: "Andrea Ferri", systemArchitect: "Chiara Romano", status: "active", piCadence: "10 weeks", teamCount: "3", velocity: "102", predictability: "86%" },
    { id: "art-health-ecosystem", valueStreamId: "vs-health", portfolioId: "portfolio-health", name: "Health Ecosystem ART", description: "Phygital health platform, Health Services-Santagostino integration, virtual care & telemedicine", releaseTrainEngineer: "Maria Esposito", productManager: "Roberto Giay", systemArchitect: "Davide Pellegrini", status: "active", piCadence: "10 weeks", teamCount: "4", velocity: "125", predictability: "82%" },
    { id: "art-life-products", valueStreamId: "vs-life", portfolioId: "portfolio-life", name: "Life Products ART", description: "Capital-light product suite, protection bundling, investment & savings platform, PIR integration", releaseTrainEngineer: "Antonio Marchetti", productManager: "Carlo Cimbri", systemArchitect: "Federica Costa", status: "active", piCadence: "10 weeks", teamCount: "3", velocity: "98", predictability: "88%" },
    { id: "art-agency-transformation", valueStreamId: "vs-agency", portfolioId: "portfolio-agency", name: "Agency Transformation ART", description: "CRM modernization, Insurance Family Specialist certification, capacity planning tools", releaseTrainEngineer: "Laura Benedetti", productManager: "Giacomo Campora", systemArchitect: "Stefano Rizzo", status: "active", piCadence: "10 weeks", teamCount: "3", velocity: "88", predictability: "85%" },
    { id: "art-bancassurance-platform", valueStreamId: "vs-banca", portfolioId: "portfolio-banca", name: "Distribution Platform ART", description: "Enterprise Portal platform development, Partner integration, Non-Life expansion, Life capital-light bank products", releaseTrainEngineer: "Roberto Santini", productManager: "Isabella Fumagalli", systemArchitect: "Alessandro Mancini", status: "active", piCadence: "10 weeks", teamCount: "4", velocity: "132", predictability: "83%" },
    { id: "art-climate-sustainability", valueStreamId: "vs-climate", portfolioId: "portfolio-climate", name: "Climate & Sustainability ART", description: "ESG underwriting, portfolio decarbonization, emissions reduction, green products", releaseTrainEngineer: "Giulia Caruso", productManager: "CSO Office", systemArchitect: "Environmental Data Team", status: "active", piCadence: "10 weeks", teamCount: "2", velocity: "52", predictability: "90%" },
    { id: "art-enterprise-tech", valueStreamId: "vs-corporate", portfolioId: "portfolio-corporate", name: "Enterprise Technology ART", description: "DORA compliance, enterprise data platform, IT modernization, AI/ML capabilities", releaseTrainEngineer: "Mattia Ferraro", productManager: "CTO Office", systemArchitect: "Enterprise Architecture", status: "active", piCadence: "10 weeks", teamCount: "3", velocity: "78", predictability: "81%" },
  ]).onConflictDoNothing();

  await db.insert(epics).values([
    { id: "epic-motor-ai-pricing", portfolioId: "portfolio-motor", valueStreamId: "vs-motor", name: "AI-Driven Motor Pricing Transformation", description: "Replace traditional actuarial tariff computation with real-time ML-based pricing engine processing 130+ rating variables for 10M+ MTPL policies", type: "enabler", status: "implementing", owner: "Enrico San Pietro", hypothesis: "If we deploy ML pricing with telematics data, we can reduce combined ratio by 3pts while maintaining market competitiveness", expectedOutcome: "Motor combined ratio ≤92%, quote-to-bind <30 seconds, 18% conversion improvement", acceptanceCriteria: "ML model accuracy >95% vs actuarial baseline; Sub-200ms API response; Regulatory compliance documentation complete", estimatedSize: "XL", wsjfScore: "34", mvp: "Real-time pricing API for MTPL with 50 core variables", estimatedCost: `${cs()}12M`, estimatedBenefit: `${cs()}65M annual benefit`, budgetUnit: `${cs()}`, targetPi: "PI 25.3", actualPi: "PI 25.3", progress: "48" },
    { id: "epic-telematics-platform", portfolioId: "portfolio-motor", valueStreamId: "vs-motor", name: "Smart Move Telematics Ecosystem", description: "Scale telematics leadership from 8.5M to 10M+ connected policies with next-gen device and cloud platform", type: "business", status: "implementing", owner: "Andrea Moretti", hypothesis: "Next-gen telematics with enhanced driving scores will reduce claims frequency by 15% for connected policyholders", expectedOutcome: "10M connected policies, 15% claims reduction, UBI pricing for all demographics", acceptanceCriteria: `Device cost <${cs()}15/unit; Cloud platform 99.99% uptime; Driving score accuracy >90%`, estimatedSize: "L", wsjfScore: "30", mvp: "Cloud platform with basic driving scores for existing device fleet", estimatedCost: `${cs()}18M`, estimatedBenefit: `${cs()}45M annual benefit`, budgetUnit: `${cs()}`, targetPi: "PI 25.4", actualPi: "PI 25.3", progress: "55" },
    { id: "epic-claims-digital", portfolioId: "portfolio-motor", valueStreamId: "vs-motor", name: "Motor Claims Digital Transformation", description: "Digitalize end-to-end motor claims from FNOL through settlement with AI photo assessment and body shop network", type: "business", status: "implementing", owner: "Sara Colombo", hypothesis: "Digital-first claims will reduce settlement time by 40% and improve customer NPS by 15 points", expectedOutcome: "80% digital FNOL rate, 40% faster settlement, NPS improvement +15pts", acceptanceCriteria: "Photo AI assessment accuracy >85%; Digital FNOL <5 min; STP rate >30%", estimatedSize: "L", wsjfScore: "28", mvp: "Digital FNOL with photo upload for minor claims", estimatedCost: `${cs()}8M`, estimatedBenefit: `${cs()}22M annual benefit`, budgetUnit: `${cs()}`, targetPi: "PI 25.3", actualPi: "PI 25.2", progress: "42" },
    { id: "epic-natcat-settlement", portfolioId: "portfolio-nonmotor", valueStreamId: "vs-nonmotor", name: "Nat Cat Claims Settlement Revolution", description: "Build end-to-end Nat Cat claims capability with satellite imagery, proactive alerting, and automated reinsurance recovery", type: "business", status: "implementing", owner: "Matteo Laterza", hypothesis: "Automated Nat Cat claims with satellite assessment will reduce settlement time from 45 to 7 days", expectedOutcome: "Sub-7 day Nat Cat settlement, 100% municipality risk map coverage, automated reinsurance bordereau", acceptanceCriteria: "Satellite damage assessment accuracy >80%; Alert delivery <15 min; Reinsurance recovery >90%", estimatedSize: "XL", wsjfScore: "32", mvp: "Real-time alerting + basic satellite assessment for top-10 exposure zones", estimatedCost: `${cs()}15M`, estimatedBenefit: `${cs()}40M annual benefit`, budgetUnit: `${cs()}`, targetPi: "PI 25.4", actualPi: "PI 25.3", progress: "38" },
    { id: "epic-product-engineering", portfolioId: "portfolio-nonmotor", valueStreamId: "vs-nonmotor", name: "Non-Motor Product Engineering Platform", description: "Advanced product design with dynamic pricing, parametric insurance, and portfolio de-risking tools", type: "business", status: "implementing", owner: "Simone Galli", hypothesis: "Dynamic pricing and parametric products will grow Non-Motor GWP by 25% while improving combined ratio", expectedOutcome: "Non-Motor GWP +25%, combined ratio ≤93%, parametric product launch", acceptanceCriteria: "Dynamic pricing live for 3+ lines; Parametric trigger accuracy >95%; PML reduction >15%", estimatedSize: "L", wsjfScore: "26", mvp: "Dynamic pricing for top-3 property product lines", estimatedCost: `${cs()}10M`, estimatedBenefit: `${cs()}35M annual benefit`, budgetUnit: `${cs()}`, targetPi: "PI 25.4", actualPi: "PI 25.2", progress: "35" },
    { id: "epic-health-ecosystem", portfolioId: "portfolio-health", valueStreamId: "vs-health", name: "Integrated Health Ecosystem", description: "Unify Health Services welfare, Santagostino clinics, and insurance into Italy #1 phygital health platform", type: "business", status: "implementing", owner: "Roberto Giay", hypothesis: `Integrated health ecosystem combining insurance with direct care will reduce claims costs by 35% and grow health GWP to ${cs()}900M`, expectedOutcome: `Health GWP ${cs()}900M, 8,000+ providers unified, 35% claims cost reduction`, acceptanceCriteria: "Provider network unified; Modular health products live; FHIR API complete; 50K telemedicine/month", estimatedSize: "XL", wsjfScore: "30", mvp: "Unified provider directory with basic phygital booking", estimatedCost: `${cs()}22M`, estimatedBenefit: `${cs()}55M annual benefit`, budgetUnit: `${cs()}`, targetPi: "PI 25.5", actualPi: "PI 25.3", progress: "40" },
    { id: "epic-virtual-care", portfolioId: "portfolio-health", valueStreamId: "vs-health", name: "Virtual Care & Telemedicine Platform", description: "Launch comprehensive telemedicine with AI triage, care navigation, and care manager coordination", type: "business", status: "implementing", owner: "Roberto Giay", hypothesis: "AI-powered triage and telemedicine will handle 30% of health claims digitally, reducing costs by 25%", expectedOutcome: "500 active physicians, 50K consultations/month, 30% digital claim resolution", acceptanceCriteria: "Video platform live; AI triage >85%; e-Prescription integration complete", estimatedSize: "L", wsjfScore: "27", mvp: "Basic video consultation with manual triage", estimatedCost: `${cs()}8M`, estimatedBenefit: `${cs()}28M annual benefit`, budgetUnit: `${cs()}`, targetPi: "PI 25.4", actualPi: "PI 25.2", progress: "35" },
    { id: "epic-capital-light", portfolioId: "portfolio-life", valueStreamId: "vs-life", name: "Capital-Light Product Transformation", description: "Shift Life product mix to 50% capital-light (unit-linked + protection) reducing Solvency II capital requirements", type: "business", status: "implementing", owner: "Carlo Cimbri", hypothesis: `Capital-light shift will release ${cs()}200M SCR while maintaining Life GWP growth trajectory`, expectedOutcome: `50% capital-light mix, ${cs()}200M SCR release, unit-linked GWP +${cs()}500M`, acceptanceCriteria: "Unit-linked platform 50+ funds; Protection attach >20%; PIR compliant; SCR tracked quarterly", estimatedSize: "XL", wsjfScore: "29", mvp: "Unit-linked platform with 20 core funds", estimatedCost: `${cs()}15M`, estimatedBenefit: `${cs()}200M capital release`, budgetUnit: `${cs()}`, targetPi: "PI 25.5", actualPi: "PI 25.3", progress: "38" },
    { id: "epic-protection-bundling", portfolioId: "portfolio-life", valueStreamId: "vs-life", name: "Protection Bundling & Cross-Sell", description: "Build bundle configuration engine enabling protection product attachment across all insurance lines", type: "business", status: "implementing", owner: "Carlo Cimbri", hypothesis: "Systematic protection bundling will increase policies per household from 2.1 to 3.0", expectedOutcome: `Protection attach rate 20%+, policies per household 3.0, cross-sell revenue +${cs()}120M`, acceptanceCriteria: "Bundle engine for all combinations; Gap analytics; CRM+Enterprise Portal integration", estimatedSize: "L", wsjfScore: "25", mvp: "Basic bundle recommendations for Motor+Protection", estimatedCost: `${cs()}6M`, estimatedBenefit: `${cs()}120M annual benefit`, budgetUnit: `${cs()}`, targetPi: "PI 25.4", actualPi: "PI 25.3", progress: "45" },
    { id: "epic-agency-excellence", portfolioId: "portfolio-agency", valueStreamId: "vs-agency", name: "Agency Network Excellence Program", description: "Transform 2,400 agencies with modern CRM, specialist certification, and capacity planning tools", type: "business", status: "implementing", owner: "Giacomo Campora", hypothesis: "Agency modernization will increase policies per household from 2.1 to 3.0 and improve agent NPS to 55+", expectedOutcome: "Policies/household 3.0, Agent NPS 55+, 1,800 certified specialists, 100% CRM adoption", acceptanceCriteria: "CRM 100% deployed; Customer 360 operational; 1,800 certified; Capacity planning driving decisions", estimatedSize: "XL", wsjfScore: "28", mvp: "CRM pilot with 600 top-performing agencies", estimatedCost: `${cs()}25M`, estimatedBenefit: `${cs()}55M annual benefit`, budgetUnit: `${cs()}`, targetPi: "PI 25.6", actualPi: "PI 25.3", progress: "35" },
    { id: "epic-bancassurance-scale", portfolioId: "portfolio-banca", valueStreamId: "vs-banca", name: "Distribution Scale-Up Program", description: `Scale bancassurance to ${cs()}2.5B GWP via Enterprise Portal platform, Partner integration, and 10,000 trained advisors`, type: "business", status: "implementing", owner: "Isabella Fumagalli", hypothesis: `Enterprise Portal digital platform will enable 10,000 bank advisors to sell insurance, growing GWP to ${cs()}2.5B`, expectedOutcome: `Distribution GWP ${cs()}2.5B, 10,000 active advisors, Non-Life bank GWP ${cs()}1B`, acceptanceCriteria: "Enterprise Portal live across Partner; IDD module operational; Simplified catalog; Advisor training >80%", estimatedSize: "XL", wsjfScore: "31", mvp: "Enterprise Portal MVP with 3 simplified Non-Life products", estimatedCost: `${cs()}28M`, estimatedBenefit: `${cs()}70M annual benefit`, budgetUnit: `${cs()}`, targetPi: "PI 25.6", actualPi: "PI 25.3", progress: "42" },
    { id: "epic-climate-strategy", portfolioId: "portfolio-climate", valueStreamId: "vs-climate", name: "Climate Strategy Execution", description: "Execute Enterprise Climate Change Strategy: ESG underwriting, portfolio decarbonization, emissions reduction", type: "business", status: "implementing", owner: "CSO Office", hypothesis: `Comprehensive climate strategy will position Enterprise as Italy most responsible insurer while creating ${cs()}500M green product revenue`, expectedOutcome: "40% ESG premiums, portfolio temp 1.5°C, 46.2% Scope 1&2 reduction", acceptanceCriteria: `ESG products ≥40% premiums; Portfolio temp ≤2.0°C; Scope 1&2 -46.2%; SDG investments ≥${cs()}1,800M`, estimatedSize: "L", wsjfScore: "22", mvp: "ESG scoring integration into underwriting for top-3 lines", estimatedCost: `${cs()}12M`, estimatedBenefit: `${cs()}500M green revenue`, budgetUnit: `${cs()}`, targetPi: "PI 25.6", actualPi: "PI 25.3", progress: "30" },
    { id: "epic-enterprise-tech", portfolioId: "portfolio-corporate", valueStreamId: "vs-corporate", name: "Enterprise Technology Foundation", description: "Build enterprise technology foundation: DORA compliance, data platform, AI/ML capabilities, legacy modernization", type: "enabler", status: "implementing", owner: "CTO Office", hypothesis: "Modern enterprise tech stack will reduce IT costs by 20% while enabling 2x faster time-to-market", expectedOutcome: "DORA 100% compliant, data platform operational, digital adoption >70%, IT cost ratio optimized", acceptanceCriteria: "DORA ICT framework complete; Data platform serving all divisions; Customer MDM; API-first architecture", estimatedSize: "XL", wsjfScore: "24", mvp: "DORA compliance + basic data governance framework", estimatedCost: `${cs()}35M`, estimatedBenefit: `${cs()}80M efficiency gains`, budgetUnit: `${cs()}`, targetPi: "PI 25.6", actualPi: "PI 25.3", progress: "32" },
  ]).onConflictDoNothing();

  await db.insert(risks).values([
    { id: "risk-mp-001", projectId: "proj-motor-pricing", name: "Regulatory ML Model Approval Delay", probability: "high", impact: "high", status: "mitigating", mitigation: "Pre-emptive Regulatory engagement and model explainability documentation program", owner: "Marco Rossi" },
    { id: "risk-mp-002", projectId: "proj-motor-pricing", name: "ML Model Accuracy Below Target", probability: "medium", impact: "high", status: "mitigating", mitigation: "Ensemble approach with fallback to actuarial model; continuous A/B testing", owner: "Chiara Romano" },
    { id: "risk-mt-001", projectId: "proj-motor-telematics", name: "Device Manufacturing Delay", probability: "medium", impact: "high", status: "mitigating", mitigation: "Dual supplier strategy; 6-month buffer stock", owner: "Andrea Moretti" },
    { id: "risk-mc-001", projectId: "proj-motor-claims", name: "Photo AI Assessment Accuracy", probability: "medium", impact: "medium", status: "mitigating", mitigation: `Human-in-the-loop for claims >${cs()}5K; continuous model retraining`, owner: "Sara Colombo" },
    { id: "risk-mc-002", projectId: "proj-motor-claims", name: "Body Shop Network Adoption", probability: "high", impact: "medium", status: "mitigating", mitigation: "Incentive program; simplified digital workflow; dedicated onboarding", owner: "Luca Barbieri" },
    { id: "risk-nc-001", projectId: "proj-nonmotor-natcat", name: "Satellite Imagery Cost Overrun", probability: "high", impact: "medium", status: "mitigating", mitigation: "Leverage free EU Copernicus data; negotiate volume discounts", owner: "Elena Fontana" },
    { id: "risk-nc-002", projectId: "proj-nonmotor-natcat", name: "DDL 1182 Timeline Acceleration", probability: "medium", impact: "high", status: "mitigating", mitigation: "Parallel compliance workstream; product filing at 85% readiness", owner: "Matteo Laterza" },
    { id: "risk-np-001", projectId: "proj-nonmotor-product", name: "Parametric Trigger Accuracy", probability: "medium", impact: "high", status: "mitigating", mitigation: "Multi-source weather data validation", owner: "Simone Galli" },
    { id: "risk-hi-001", projectId: "proj-health-integration", name: "Provider Data Reconciliation Delay", probability: "high", impact: "high", status: "mitigating", mitigation: "Dedicated data quality team; fuzzy matching algorithms", owner: "Maria Esposito" },
    { id: "risk-hi-002", projectId: "proj-health-integration", name: "Fee Schedule Harmonization Blocked", probability: "high", impact: "high", status: "escalated", mitigation: "Executive committee escalation by Oct 15", owner: "Roberto Giay" },
    { id: "risk-hv-001", projectId: "proj-health-virtual", name: "Physician Onboarding Rate", probability: "high", impact: "medium", status: "mitigating", mitigation: "Incentive program for early adopters; simplified onboarding", owner: "Roberto Giay" },
    { id: "risk-lc-001", projectId: "proj-life-capitallight", name: "Unit-Linked Market Volatility", probability: "medium", impact: "medium", status: "monitoring", mitigation: "Multi-asset diversification; capital-protected fund options", owner: "Federica Costa" },
    { id: "risk-lp-001", projectId: "proj-life-protection", name: "Cross-Sell Adoption by Agents", probability: "high", impact: "medium", status: "mitigating", mitigation: "Training program; commission incentives; CRM-integrated recommendations", owner: "Giacomo Campora" },
    { id: "risk-ls-001", projectId: "proj-life-savings", name: "Fund Partner Onboarding Timeline", probability: "medium", impact: "medium", status: "mitigating", mitigation: "Parallel-track onboarding with 8 asset managers", owner: "Antonio Marchetti" },
    { id: "risk-ac-001", projectId: "proj-agency-crm", name: "Data Migration Quality", probability: "high", impact: "high", status: "mitigating", mitigation: "Data cleansing program; progressive enrichment; quality gates", owner: "Stefano Rizzo" },
    { id: "risk-ac-002", projectId: "proj-agency-crm", name: "Agent Change Resistance", probability: "high", impact: "high", status: "mitigating", mitigation: "Super-user network of 120 agents; intensive change management", owner: "Laura Benedetti" },
    { id: "risk-as-001", projectId: "proj-agency-specialist", name: "Specialist Certification Dropout", probability: "medium", impact: "medium", status: "mitigating", mitigation: "Gamification; leaderboards; peer learning communities", owner: "Giacomo Campora" },
    { id: "risk-bu-001", projectId: "proj-banca-uniport", name: "Partner System Integration Complexity", probability: "high", impact: "high", status: "mitigating", mitigation: "API-first approach; additional integration testing sprints", owner: "Alessandro Mancini" },
    { id: "risk-bu-002", projectId: "proj-banca-uniport", name: "IDD Compliance Module Delay", probability: "medium", impact: "high", status: "mitigating", mitigation: `Early Regulatory engagement; ${cs()}500K budget increase approved`, owner: "Isabella Fumagalli" },
    { id: "risk-bn-001", projectId: "proj-banca-nonlife", name: "Bank Advisor Training Capacity", probability: "high", impact: "medium", status: "mitigating", mitigation: "E-learning modules for remote training; simplified products", owner: "Isabella Fumagalli" },
    { id: "risk-ci-001", projectId: "proj-climate-investment", name: "Stranded Asset Risk in Portfolio", probability: "medium", impact: "high", status: "mitigating", mitigation: "Progressive portfolio decarbonization; engagement-first approach", owner: "CSO Office" },
    { id: "risk-cu-001", projectId: "proj-climate-underwriting", name: "ESG Data Quality for Underwriting", probability: "high", impact: "medium", status: "mitigating", mitigation: "Multi-source ESG data validation; phased rollout", owner: "Giulia Caruso" },
  ]).onConflictDoNothing();

  await db.insert(projectFinancials).values([
    { id: "fin-motor-pricing", projectId: "proj-motor-pricing", capitalex: "8.5", opex: "2.5", contingency: "1.0", npv: "65", irr: "42", paybackMonths: "18" },
    { id: "fin-motor-telematics", projectId: "proj-motor-telematics", capitalex: "12.0", opex: "4.5", contingency: "1.5", npv: "45", irr: "28", paybackMonths: "24" },
    { id: "fin-motor-claims", projectId: "proj-motor-claims", capitalex: "5.5", opex: "1.8", contingency: "0.7", npv: "22", irr: "35", paybackMonths: "15" },
    { id: "fin-nonmotor-natcat", projectId: "proj-nonmotor-natcat", capitalex: "10.0", opex: "3.5", contingency: "1.5", npv: "40", irr: "32", paybackMonths: "20" },
    { id: "fin-nonmotor-product", projectId: "proj-nonmotor-product", capitalex: "6.5", opex: "2.2", contingency: "1.3", npv: "35", irr: "38", paybackMonths: "16" },
    { id: "fin-nonmotor-portfolio", projectId: "proj-nonmotor-portfolio", capitalex: "4.0", opex: "1.5", contingency: "0.5", npv: "18", irr: "30", paybackMonths: "14" },
    { id: "fin-health-integration", projectId: "proj-health-integration", capitalex: "8.0", opex: "3.0", contingency: "1.0", npv: "32", irr: "25", paybackMonths: "22" },
    { id: "fin-health-phygital", projectId: "proj-health-phygital", capitalex: "6.0", opex: "2.0", contingency: "0.8", npv: "28", irr: "35", paybackMonths: "18" },
    { id: "fin-health-virtual", projectId: "proj-health-virtual", capitalex: "5.5", opex: "2.5", contingency: "0.8", npv: "28", irr: "30", paybackMonths: "20" },
    { id: "fin-life-capitallight", projectId: "proj-life-capitallight", capitalex: "10.0", opex: "3.5", contingency: "1.5", npv: "200", irr: "55", paybackMonths: "12" },
    { id: "fin-life-protection", projectId: "proj-life-protection", capitalex: "4.0", opex: "1.5", contingency: "0.5", npv: "120", irr: "65", paybackMonths: "10" },
    { id: "fin-life-savings", projectId: "proj-life-savings", capitalex: "5.0", opex: "2.0", contingency: "0.8", npv: "25", irr: "28", paybackMonths: "20" },
    { id: "fin-agency-crm", projectId: "proj-agency-crm", capitalex: "9.0", opex: "3.0", contingency: "0.8", npv: "55", irr: "42", paybackMonths: "16" },
    { id: "fin-agency-specialist", projectId: "proj-agency-specialist", capitalex: "3.5", opex: "1.2", contingency: "0.3", npv: "18", irr: "38", paybackMonths: "14" },
    { id: "fin-agency-capacity", projectId: "proj-agency-capacity", capitalex: "2.0", opex: "0.8", contingency: "0.2", npv: "8", irr: "32", paybackMonths: "12" },
    { id: "fin-banca-uniport", projectId: "proj-banca-uniport", capitalex: "10.0", opex: "3.5", contingency: "1.5", npv: "70", irr: "48", paybackMonths: "14" },
    { id: "fin-banca-nonlife", projectId: "proj-banca-nonlife", capitalex: "4.5", opex: "1.5", contingency: "0.5", npv: "35", irr: "42", paybackMonths: "12" },
    { id: "fin-banca-life", projectId: "proj-banca-life", capitalex: "3.5", opex: "1.2", contingency: "0.3", npv: "25", irr: "38", paybackMonths: "14" },
    { id: "fin-climate-decarb", projectId: "proj-climate-decarbonization", capitalex: "3.0", opex: "1.5", contingency: "0.5", npv: "12", irr: "15", paybackMonths: "36" },
    { id: "fin-climate-invest", projectId: "proj-climate-investment", capitalex: "2.5", opex: "1.0", contingency: "0.5", npv: "15", irr: "18", paybackMonths: "30" },
    { id: "fin-climate-underwriting", projectId: "proj-climate-underwriting", capitalex: "4.0", opex: "1.5", contingency: "0.5", npv: "500", irr: "85", paybackMonths: "8" },
  ]).onConflictDoNothing();

  console.log("[seedSAFeHierarchy] Strategic Themes, Value Streams, ARTs, Epics, Teams, Risks, Financials inserted.");
}
