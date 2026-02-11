import { db } from "./db";
import {
  divisions, divisionKpis, divisionOkrs, divisionRisks,
  companyOverview, alerts, climateMetrics,
  enterpriseRiskCategories, enterpriseRisks, benchmarks
} from "@shared/schema";
import { eq } from "drizzle-orm";

export async function seedAllData() {
  try {
    await seedDivisions();
    await seedCompanyOverview();
    await seedAlerts();
    await seedClimateData();
    await seedEnterpriseRisks();
    await seedBenchmarks();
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
    { id: "motor", name: "Motor Insurance", ceo: "Enrico San Pietro", profit2023: 380, profit2024: 410, changePercent: 7.9, description: "Italy's #1 motor insurer with 10M+ policies. 9M25: Motor GWP €4,860m (annualized), Combined Ratio 94.2%. Strategic focus: ML pricing engine, Smart Move telematics scaling to 10M connected vehicles, claims digitalization.", color: "#183A56" },
    { id: "non-motor", name: "Non-Motor Insurance", ceo: "Matteo Laterza", profit2023: 145, profit2024: 168, changePercent: 15.9, description: "Property, casualty, Nat Cat, agriculture, and specialty lines. 9M25: Non-Motor GWP €1,923m (annualized), CoR 92.9%. Leading Nat Cat coverage with mandatory enterprise coverage (DDL 1182). Advanced risk mapping across Italian territory.", color: "#2E7D32" },
    { id: "health", name: "Health Insurance", ceo: "Roberto Giay", profit2023: 85, profit2024: 98, changePercent: 15.3, description: "Italy's leading integrated health ecosystem. 9M25: Health GWP €680m (annualized). Combining UniSalute, SiSalute welfare, and Santagostino clinics into 6,000+ provider phygital health network with modular coverage.", color: "#C8102E" },
    { id: "life", name: "Life Insurance", ceo: "Carlo Cimbri", profit2023: 195, profit2024: 220, changePercent: 12.8, description: "Life insurance, savings, and pension products. 9M25: Life GWP €5,862m, shifting to capital-light unit-linked and protection products per Strategic Plan. Distributed through agency and BPER bancassurance channels.", color: "#1565C0" },
    { id: "agency", name: "Agency Network", ceo: "Giacomo Campora", profit2023: 52, profit2024: 61, changePercent: 17.3, description: "Italy's largest exclusive agency network: 2,400+ agencies, 1,800 Insurance Family Specialists. 9M25: Driving Non-Life premium growth via CRM modernization, specialist cross-sell, and digital enablement.", color: "#E65100" },
    { id: "bancassurance", name: "Bancassurance", ceo: "Isabella Fumagalli", profit2023: 120, profit2024: 142, changePercent: 18.3, description: "Insurance distribution through BPER Banca and banking partners. 9M25: Bancassurance GWP €1,720m (annualized). Uniport platform enabling 10,000+ bank advisors. Target: double Non-Life to €1.0bn by 2027.", color: "#424242" },
    { id: "corporate", name: "Corporate & Holding", ceo: "Carlo Cimbri", profit2023: 78, profit2024: 85, changePercent: 9.0, description: "Group-level functions: IT transformation, IFRS17/Solvency II compliance, DORA digital operational resilience, enterprise data platform, and AI/ML center of excellence. 9M25: €170m+ tech investment, 170,000 training hours in digital/AI.", color: "#6B7280" },
    { id: "tech", name: "Technology & Digital", ceo: "Carlo Cimbri", profit2023: 45, profit2024: 55, changePercent: 22.2, description: "UnipolTech and digital transformation. Smart Move telematics platform with 10M+ connected vehicles, enterprise data lake, AI/ML center of excellence, and digital operational resilience (DORA). Driving innovation across all business segments.", color: "#7C3AED" },
  ];

  await db.insert(divisions).values(divisionData).onConflictDoNothing();
  console.log("[seedDivisions] 8 divisions inserted.");

  const kpiData = [
    { divisionId: "motor", name: "Motor GWP (9M25 ann.)", value2023: "4820", value2024: "5100", target2025: "5400", unit: "€m", trend: "up", status: "on-track" },
    { divisionId: "motor", name: "Motor Combined Ratio", value2023: "95.8", value2024: "94.2", target2025: "92", unit: "%", trend: "down", status: "at-risk" },
    { divisionId: "motor", name: "Motor Loss Ratio", value2023: "68.5", value2024: "66.8", target2025: "65", unit: "%", trend: "down", status: "on-track" },
    { divisionId: "motor", name: "MTPL Retention Rate", value2023: "82", value2024: "84", target2025: "87", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "motor", name: "Telematics Policies", value2023: "7.2", value2024: "8.5", target2025: "10", unit: "m", trend: "up", status: "on-track" },
    { divisionId: "motor", name: "Average Premium (MTPL)", value2023: "380", value2024: "402", target2025: "420", unit: "€", trend: "up", status: "on-track" },
    { divisionId: "motor", name: "Claims Frequency (MTPL)", value2023: "5.8", value2024: "5.5", target2025: "5.2", unit: "%", trend: "down", status: "on-track" },
    { divisionId: "motor", name: "Bodily Injury Avg Cost", value2023: "18200", value2024: "19100", target2025: "18500", unit: "€", trend: "up", status: "at-risk" },

    { divisionId: "non-motor", name: "Non-Motor GWP (9M25 ann.)", value2023: "2800", value2024: "3150", target2025: "3500", unit: "€m", trend: "up", status: "on-track" },
    { divisionId: "non-motor", name: "Non-Motor Combined Ratio", value2023: "95.8", value2024: "94.2", target2025: "93", unit: "%", trend: "down", status: "on-track" },
    { divisionId: "non-motor", name: "Nat Cat Exposure Coverage", value2023: "62", value2024: "71", target2025: "85", unit: "%", trend: "up", status: "at-risk" },
    { divisionId: "non-motor", name: "Nat Cat SCR", value2023: "500", value2024: "600", target2025: "650", unit: "€m", trend: "up", status: "at-risk" },
    { divisionId: "non-motor", name: "Property Retention Rate", value2023: "86", value2024: "88", target2025: "90", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "non-motor", name: "SME Policies", value2023: "420", value2024: "465", target2025: "520", unit: "k", trend: "up", status: "on-track" },

    { divisionId: "health", name: "Health GWP (9M25 ann.)", value2023: "680", value2024: "785", target2025: "900", unit: "€m", trend: "up", status: "on-track" },
    { divisionId: "health", name: "Provider Network Size", value2023: "4800", value2024: "6200", target2025: "8000", unit: "providers", trend: "up", status: "on-track" },
    { divisionId: "health", name: "Claims Digital Rate", value2023: "45", value2024: "62", target2025: "80", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "health", name: "NPS Score", value2023: "68", value2024: "72", target2025: "75", unit: "score", trend: "up", status: "on-track" },
    { divisionId: "health", name: "Healthcare Services", value2023: "12", value2024: "14", target2025: "16", unit: "m/yr", trend: "up", status: "on-track" },
    { divisionId: "health", name: "Digital Health Engagement", value2023: "40", value2024: "50", target2025: "65", unit: "%", trend: "up", status: "at-risk" },

    { divisionId: "life", name: "Life GWP (9M25)", value2023: "5200", value2024: "5650", target2025: "6100", unit: "€m", trend: "up", status: "on-track" },
    { divisionId: "life", name: "Capital-Light Mix", value2023: "32", value2024: "38", target2025: "45", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "life", name: "Solvency II Ratio", value2023: "218", value2024: "222", target2025: "220", unit: "%", trend: "stable", status: "on-track" },
    { divisionId: "life", name: "New Business Value", value2023: "600", value2024: "750", target2025: "1000", unit: "€m", trend: "up", status: "on-track" },
    { divisionId: "life", name: "Protection Mix", value2023: "25", value2024: "28", target2025: "35", unit: "%", trend: "up", status: "at-risk" },
    { divisionId: "life", name: "Unit-Linked Share", value2023: "30", value2024: "35", target2025: "40", unit: "%", trend: "up", status: "on-track" },

    { divisionId: "agency", name: "Active Agencies", value2023: "2380", value2024: "2420", target2025: "2450", unit: "agencies", trend: "stable", status: "on-track" },
    { divisionId: "agency", name: "Insurance Specialists", value2023: "1400", value2024: "1600", target2025: "1800", unit: "specialists", trend: "up", status: "on-track" },
    { divisionId: "agency", name: "Policies per Household", value2023: "2.1", value2024: "2.3", target2025: "2.8", unit: "policies", trend: "up", status: "at-risk" },
    { divisionId: "agency", name: "Agent NPS", value2023: "42", value2024: "48", target2025: "55", unit: "score", trend: "up", status: "on-track" },
    { divisionId: "agency", name: "CRM Adoption Rate", value2023: "40", value2024: "58", target2025: "85", unit: "%", trend: "up", status: "at-risk" },
    { divisionId: "agency", name: "Digital Quotation Rate", value2023: "45", value2024: "62", target2025: "85", unit: "%", trend: "up", status: "on-track" },

    { divisionId: "bancassurance", name: "Bancassurance GWP (9M25 ann.)", value2023: "1450", value2024: "1720", target2025: "2100", unit: "€m", trend: "up", status: "on-track" },
    { divisionId: "bancassurance", name: "Non-Life Bank GWP", value2023: "480", value2024: "620", target2025: "800", unit: "€m", trend: "up", status: "on-track" },
    { divisionId: "bancassurance", name: "Active Bank Advisors", value2023: "4200", value2024: "6800", target2025: "10000", unit: "advisors", trend: "up", status: "at-risk" },
    { divisionId: "bancassurance", name: "Uniport Platform Adoption", value2023: "0", value2024: "40", target2025: "90", unit: "%", trend: "up", status: "at-risk" },
    { divisionId: "bancassurance", name: "BPER Branch Activation", value2023: "0", value2024: "280", target2025: "1500", unit: "branches", trend: "up", status: "at-risk" },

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
      keyResults: JSON.stringify([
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
      keyResults: JSON.stringify([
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
      keyResults: JSON.stringify([
        { result: "Property portfolio de-risking completion", progress: 45, target: 80, unit: "%" },
        { result: "Exposure concentration reduction", progress: 30, target: 50, unit: "%" },
        { result: "Nat Cat reinsurance optimization", progress: 600, target: 650, unit: "€m" }
      ]),
      owner: "Federica Mantovani",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "non-motor",
      objective: "Build AI-powered Nat Cat claims model",
      keyResults: JSON.stringify([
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
      keyResults: JSON.stringify([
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
      keyResults: JSON.stringify([
        { result: "NPS for SiSalute network", progress: 72, target: 75, unit: "score" },
        { result: "Santagostino patient satisfaction", progress: 78, target: 85, unit: "%" },
        { result: "Claims resolution time", progress: 5, target: 3, unit: "days" }
      ]),
      owner: "Sergio Pedranzini",
      dueDate: "Q2 2027"
    },
    {
      divisionId: "life",
      objective: "Grow Life New Business Value to €1.0bn by 2027",
      keyResults: JSON.stringify([
        { result: "New Business Value growth", progress: 0.75, target: 1.0, unit: "€bn" },
        { result: "Unit-linked product share of new sales", progress: 35, target: 45, unit: "%" },
        { result: "Protection product penetration", progress: 28, target: 35, unit: "%" }
      ]),
      owner: "Sergio Pedranzini",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "life",
      objective: "Shift portfolio toward capital-light products",
      keyResults: JSON.stringify([
        { result: "Capital-light products as % of new business", progress: 40, target: 60, unit: "%" },
        { result: "Solvency II capital release", progress: 120, target: 200, unit: "€m" },
        { result: "Average guarantee rate reduction", progress: 1.2, target: 0.8, unit: "%" }
      ]),
      owner: "Sergio Pedranzini",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "agency",
      objective: "Grow agency Non-Life premium to €8.3bn (+3.9% CAGR)",
      keyResults: JSON.stringify([
        { result: "Non-Life premium through agency channel", progress: 7.4, target: 8.3, unit: "€bn" },
        { result: "Premium per agent growth", progress: 2.0, target: 2.2, unit: "€m" },
        { result: "Multi-product policy ratio", progress: 1.8, target: 2.5, unit: "products/customer" }
      ]),
      owner: "Claudio Sposito",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "agency",
      objective: "Deploy advanced CRM to 100% of network",
      keyResults: JSON.stringify([
        { result: "CRM deployment across network", progress: 70, target: 100, unit: "%" },
        { result: "Agent digital engagement score", progress: 65, target: 90, unit: "%" },
        { result: "Lead conversion improvement", progress: 12, target: 25, unit: "%" }
      ]),
      owner: "Claudio Sposito",
      dueDate: "Q2 2027"
    },
    {
      divisionId: "bancassurance",
      objective: "Double Non-Life bancassurance premium to €1.0bn by 2027 (+24% CAGR)",
      keyResults: JSON.stringify([
        { result: "Non-Life bancassurance premium", progress: 0.5, target: 1.0, unit: "€bn" },
        { result: "Uniport platform deployment", progress: 40, target: 90, unit: "%" },
        { result: "BPER Non-Life cross-sell ratio", progress: 8, target: 20, unit: "%" }
      ]),
      owner: "Claudio Sposito",
      dueDate: "Q4 2027"
    },
    {
      divisionId: "corporate",
      objective: "Complete DORA and IFRS17 regulatory compliance",
      keyResults: JSON.stringify([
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
      keyResults: JSON.stringify([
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
      keyResults: JSON.stringify([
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
      keyResults: JSON.stringify([
        { result: "Connected vehicle devices", progress: 8500000, target: 10000000, unit: "devices" },
        { result: "Telematics data processing latency", progress: 200, target: 100, unit: "ms" },
        { result: "Real-time alerting coverage", progress: 70, target: 95, unit: "%" }
      ]),
      owner: "UnipolTech CTO",
      dueDate: "Q4 2027"
    },
  ];

  await db.insert(divisionOkrs).values(okrData).onConflictDoNothing();
  console.log("[seedDivisions] Division OKRs inserted.");

  const riskData = [
    { divisionId: "motor", type: "Nat Cat Frequency", level: "high", description: "Increasing frequency of natural catastrophe events impacting motor claims (hail, floods)", mitigation: "Enhanced telematics-based early warning systems and dynamic pricing adjustments" },
    { divisionId: "motor", type: "IVASS Regulatory", level: "medium", description: "IVASS regulatory changes on MTPL pricing transparency and minimum coverage requirements", mitigation: "Proactive regulatory engagement and compliance monitoring framework" },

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
    { divisionId: "tech", type: "Platform Integration", level: "medium", description: "Complex multi-platform integration across Smart Move, Uniport, and enterprise systems", mitigation: "API-first architecture with comprehensive integration testing and staged rollouts" },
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
    companyName: "Unipol Assicurazioni",
    yearsOfHistory: 61,
    employees: 16200,
    adjustedOperatingProfitValue: 1086,
    adjustedOperatingProfitUnit: "€m",
    adjustedOperatingProfitYear: 2025,
    assetsUnderManagementValue: 80,
    assetsUnderManagementUnit: "€bn",
    proprietaryAssetsValue: 16.9,
    proprietaryAssetsUnit: "m customers",
    fortune200: false,
    ceo: "Matteo Laterza",
    cfo: "Luca Zaccherini",
    cro: "Maurizio Castellina",
    climateDirector: "Carlo Cimbri",
    source: "Unipol Gruppo 9M25 Results, Unipol 2025-2027 Strategic Plan",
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
        prediction: "At current trajectory, Motor CoR will reach 93.8% by FY25 — missing 92% target by 1.8pp. Each 1pp CoR improvement = ~€50m profit uplift.",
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
      title: "Nat Cat Exposure — €2.8B Aggregate at Risk",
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
        value: "€650m SCR (9M25)",
        prediction: "Climate models project 25% more severe weather events in Northern Italy by 2028. Reinsurance costs likely +15% at next treaty renewal. Mandatory enterprise Nat Cat coverage = €3-5B new addressable market.",
        recommendation: "Commission urgent Nat Cat model recalibration with 2023 Emilia-Romagna flood data. Pre-negotiate reinsurance capacity. Launch parametric products for DDL 1182 compliance.",
        targetPersona: "CRO - Maurizio Castellina",
        division: "Non-Motor Insurance",
        confidence: 88,
        actions: [{ label: "Review Reinsurance", type: "primary" }, { label: "View Exposure Map", type: "secondary" }],
        notifications: [
          { label: "Alert CRO", recipient: "Maurizio Castellina", channel: "email" },
          { label: "Notify Reinsurance", recipient: "Reinsurance Team", channel: "teams" },
          { label: "Brief CEO", recipient: "Matteo Laterza", channel: "email" }
        ]
      })
    },
    {
      id: "alert-3",
      title: "Uniport Adoption 40% — BPER Ramp-Up Behind Plan",
      message: "9M25: Bancassurance digital platform at 40% vs 90% target. Only 280 of 1,500 BPER branches activated. Non-Life bank GWP €620m on €800m target. Change management gaps identified.",
      severity: "high",
      category: "schedule",
      status: "active",
      source: "9M25 Results + Uniport Platform Analytics",
      sourceEntityType: "division",
      sourceEntityId: "bancassurance",
      metadata: JSON.stringify({
        type: "anomaly",
        metric: "Uniport Adoption",
        value: "40% vs 90% target",
        prediction: "At current activation rate of 30 branches/month, full BPER rollout extends to Q3 2027 — 6 months behind plan. €180m Non-Life GWP at risk if not accelerated to 100 branches/month.",
        recommendation: "Deploy dedicated Uniport training squads to top-50 underperforming BPER branches. Launch gamification incentive. Simplify Non-Life product shelf UX based on branch feedback.",
        targetPersona: "Bancassurance CEO - Isabella Fumagalli",
        division: "Bancassurance",
        confidence: 86,
        actions: [{ label: "Deploy Training", type: "primary" }, { label: "View Branch Data", type: "secondary" }],
        notifications: [
          { label: "Send to BPER", recipient: "BPER Partnership Team", channel: "email" },
          { label: "Notify Change Mgmt", recipient: "Change Management Office", channel: "teams" },
          { label: "Escalate to CEO", recipient: "Matteo Laterza", channel: "email" }
        ]
      })
    },
    {
      id: "alert-4",
      title: "Health Ecosystem Exceeding Growth — €785m GWP",
      message: "9M25: Health GWP growing +15.3% YoY to €785m (annualized). UniSalute digital health users showing 22% lower claims costs. 2.5m SiSalute welfare users with only 12% health insurance penetration.",
      severity: "low",
      category: "agent",
      status: "active",
      source: "9M25 Results + UniSalute CRM Analytics",
      sourceEntityType: "division",
      sourceEntityId: "health",
      metadata: JSON.stringify({
        type: "recommendation",
        metric: "Health GWP Growth",
        value: "€785m (+15.3% YoY)",
        prediction: "Phygital health model scaling faster than plan. If SiSalute-Santagostino integration completed by Q2 2026, health GWP could reach €1.1B by 2027 — exceeding €900m target by 22%.",
        recommendation: "Accelerate SiSalute-Santagostino integration. Launch targeted health insurance campaigns to 2.5m corporate welfare users. Expand provider network to 8,000.",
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
        prediction: "Full specialist program (1,800) + CRM rollout could lift policies/household to 2.8 by 2026. Each 0.1 increase = ~€30m incremental premium. CRM adoption below 85% target risks limiting upside.",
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
      source: "9M25 Compliance Dashboard + IVASS Requirements",
      sourceEntityType: "division",
      sourceEntityId: "corporate",
      metadata: JSON.stringify({
        type: "threshold",
        metric: "DORA Compliance",
        value: "62% vs 100% required",
        prediction: "At current remediation velocity, DORA compliance will reach ~85% by January deadline. Remaining 15% in ICT third-party and incident reporting could trigger IVASS supervisory action.",
        recommendation: "Engage external DORA compliance consultants for critical gap areas. Accelerate ICT third-party risk assessments. Deploy incident reporting automation.",
        targetPersona: "Chairman - Carlo Cimbri",
        division: "Corporate & Holding",
        confidence: 92,
        actions: [{ label: "View Gaps", type: "primary" }, { label: "Resource Plan", type: "secondary" }],
        notifications: [
          { label: "Alert Compliance", recipient: "Head of Compliance", channel: "email" },
          { label: "Notify CRO", recipient: "Maurizio Castellina", channel: "teams" },
          { label: "Escalate to Board", recipient: "Board Risk Committee", channel: "email" }
        ]
      })
    },
    {
      id: "alert-7",
      title: "Solvency II 220% — Monitor BTP Spread Sensitivity",
      message: "9M25: Solvency II ratio at 220% (UnipolSai) / 265% (Group). Italian BTP-Bund spread at 130bps. Significant sovereign bond holdings create spread sensitivity on own funds.",
      severity: "high",
      category: "risk",
      status: "active",
      source: "9M25 Results + ALM Analytics + Market Data",
      sourceEntityType: "division",
      sourceEntityId: "corporate",
      metadata: JSON.stringify({
        type: "prediction",
        metric: "Solvency II Ratio",
        value: "220% UnipolSai / 265% Group",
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
      message: "9M25: Capital-light products (unit-linked + protection) now 38% of life mix, up from 32% in 2023. Life GWP €5,862m strong. New Business Value improving with higher-margin product shift.",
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
        prediction: "Capital-light mix on trajectory to reach 45% by FY2026, releasing ~€200m Solvency II capital. Each 1pp shift from guaranteed to unit-linked improves NBV margin by ~15bps.",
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
    { category: "headline", metricName: "Operational Footprint Reduction", value: 63, unit: "%", description: "Scope 1&2 emissions reduction target by 2030", baseYear: 2019, source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "headline", metricName: "Customers Served", value: 16.9, unit: "m customers", description: "Total customers served across Group", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "headline", metricName: "Nat Cat SCR Capital", value: 600, unit: "€m+", description: "Capital allocated for Nat Cat SCR mandatory enterprise coverage", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "headline", metricName: "Financed Emissions Reduction", value: 50, unit: "%", description: "Scope 3 emissions reduction target by 2030", baseYear: 2019, source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "headline", metricName: "ESG Products", value: 40, unit: "%", description: "Products with environmental/social impact", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "headline", metricName: "Net Zero Target Year", value: 2030, unit: "year", description: "Net zero target year", source: "Unipol Assicurazioni Sustainability Report 2024" },

    { category: "sasb", metricName: "Scope 1 Emissions", value: 12500, unit: "tCO2e", description: "Direct greenhouse gas emissions from operations", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "sasb", metricName: "Scope 2 Emissions", value: 8200, unit: "tCO2e", description: "Indirect emissions from purchased energy", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "sasb", metricName: "Scope 3 Emissions", value: 4500000, unit: "tCO2e", description: "Investment portfolio and value chain emissions", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "sasb", metricName: "CO2 Intensity Rate", value: 1.3, unit: "tCO2e/employee", description: "CO2 intensity per employee", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "sasb", metricName: "Total GHG Emissions", value: 4520700, unit: "tCO2e", description: "Total Scope 1+2+3", source: "Unipol Assicurazioni Sustainability Report 2024" },

    { category: "operational", metricName: "Total Operational Footprint 2024", value: 20700, unit: "tCO2e", description: "Total Scope 1+2 operational emissions", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "operational", metricName: "Scope 1&2 Reduction Target", value: 63, unit: "%", description: "Reduction target by 2030 vs 2019", baseYear: 2019, targetYear: 2030, source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "operational", metricName: "Telematics Devices", value: 10000000, unit: "devices", description: "Smart Move telematics devices deployed", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "operational", metricName: "Solar Installations", value: 2.4, unit: "MW", description: "Solar panels on owned buildings", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "operational", metricName: "Digital Tool Adoption", value: 85, unit: "%", description: "Digital tool adoption across agency network", source: "Unipol Assicurazioni Sustainability Report 2024" },

    { category: "targets", metricName: "Carbon Intensity Reduction", value: 42, unit: "%", description: "Progress toward 63% reduction by 2030", targetValue: 63, targetYear: 2030, baseYear: 2019, progress: 42, source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "targets", metricName: "Sustainable Operations", value: 72, unit: "%", description: "Renewable energy for owned buildings", targetValue: 100, targetYear: 2030, progress: 72, source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "targets", metricName: "Portfolio Temperature", value: 2.1, unit: "°C", description: "Investment portfolio temperature alignment", targetValue: 1.5, source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "targets", metricName: "Supplier Engagement", value: 55, unit: "%", description: "Suppliers with sustainability commitments", targetValue: 80, targetYear: 2027, progress: 55, source: "Unipol Assicurazioni Sustainability Report 2024" },

    { category: "cleanEnergy", metricName: "Solar on Buildings", value: 2.4, unit: "MW", description: "Solar panels on owned buildings", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "cleanEnergy", metricName: "Renewable Energy Sourced", value: 72, unit: "%", description: "Renewable energy sourced for operations", source: "Unipol Assicurazioni Sustainability Report 2024" },

    { category: "context", metricName: "Warmest Year on Record", value: 2024, unit: "year", description: "Warmest year on record", source: "IPCC Climate Report 2024" },
    { category: "context", metricName: "Temperature Breach", value: 1.5, unit: "°C", description: "First calendar year to breach 1.5°C", source: "IPCC Climate Report 2024" },
    { category: "context", metricName: "Worst Case Warming", value: 3.1, unit: "°C", description: "Temperature increase on current trajectory", source: "IPCC Climate Report 2024" },

    { category: "workforce", metricName: "Total Employees", value: 16000, unit: "employees", description: "Total workforce across Group", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "workforce", metricName: "Women Percentage", value: 48, unit: "%", description: "Female representation", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "workforce", metricName: "TRIR", value: 0.15, unit: "rate", description: "Total Recordable Incident Rate", source: "Unipol Assicurazioni Sustainability Report 2024" },
    { category: "workforce", metricName: "Training Hours", value: 170000, unit: "hours", description: "Training hours in technology, digital, and AI", source: "Unipol Assicurazioni Sustainability Report 2024" },

    { category: "nature", metricName: "Water Recycled", value: 65, unit: "%", description: "Water recycled/reused in office operations", source: "Unipol Assicurazioni Environmental Report 2024" },
    { category: "nature", metricName: "Waste Recycled", value: 88, unit: "%", description: "Waste recycled from office operations", source: "Unipol Assicurazioni Environmental Report 2024" },

    { category: "gridReliability", metricName: "NPS Score", value: 72, unit: "NPS score", description: "Net Promoter Score across health services", source: "Unipol Assicurazioni Operational Report 2024" },
    { category: "gridReliability", metricName: "Healthcare Services Target", value: 16, unit: "m services", description: "Healthcare services delivered (2025-2027 target)", source: "Unipol Assicurazioni Operational Report 2024" },
    { category: "gridReliability", metricName: "Digital Platform Uptime", value: 99.5, unit: "%", description: "Digital platform uptime", source: "Unipol Assicurazioni Operational Report 2024" },
    { category: "gridReliability", metricName: "Claims Settlement Time", value: 3.2, unit: "days", description: "Average claims settlement time", source: "Unipol Assicurazioni Operational Report 2024" },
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
    { categoryId: "underwriting", name: "Nat Cat claims exposure", description: "Increasing frequency and severity of natural catastrophe events (floods, hail, earthquakes) across Italian territory. SCR Nat Cat at €600m+ with mandatory enterprise coverage creating new exposures.", severity: "high", trend: "worsening" },
    { categoryId: "underwriting", name: "Motor loss ratio volatility", description: "MTPL combined ratio management with Motor CoR currently at 100%, targeting 95% by 2027. Claims inflation and bodily injury severity trends require continuous pricing calibration.", severity: "high", trend: "improving" },
    { categoryId: "underwriting", name: "Health claims cost inflation", description: "Rising healthcare costs impacting health insurance profitability. Medical inflation exceeding general CPI requires active network management and prevention-based approaches.", severity: "medium", trend: "worsening" },
    { categoryId: "underwriting", name: "Life guarantee exposure", description: "Legacy guaranteed life products with above-market guarantees creating reinvestment risk. Strategic shift to unit-linked and capital-light products underway.", severity: "medium", trend: "improving" },

    { categoryId: "regulatory", name: "IVASS regulatory changes", description: "IVASS regulatory developments on MTPL pricing transparency, minimum coverage standards, and conduct of business requirements impacting product design and distribution.", severity: "high", trend: "stable" },
    { categoryId: "regulatory", name: "Solvency II evolution", description: "Solvency II 2020 review introducing changes to long-term guarantee measures, interest rate risk modules, and proportionality requirements.", severity: "medium", trend: "stable" },
    { categoryId: "regulatory", name: "EIOPA guidelines", description: "European insurance supervisory convergence measures on ORSA, value for money, sustainable finance disclosure, and digital operational resilience (DORA).", severity: "medium", trend: "stable" },
    { categoryId: "regulatory", name: "Mandatory Nat Cat coverage", description: "New Italian mandatory enterprise Nat Cat coverage legislation creating both opportunities (€600m+ SCR) and compliance challenges for product design and pricing.", severity: "high", trend: "volatile" },

    { categoryId: "market", name: "Interest rate sensitivity", description: "€80bn+ AUM sensitivity to interest rate movements impacting investment returns and life product guarantees. Duration gap management critical for Solvency II ratio.", severity: "high", trend: "volatile" },
    { categoryId: "market", name: "Italian sovereign spread", description: "Significant Italian government bond holdings creating BTP-Bund spread sensitivity. Spread widening impacts Solvency II own funds and balance sheet valuation.", severity: "high", trend: "stable" },
    { categoryId: "market", name: "Equity market exposure", description: "Unit-linked and multi-asset fund performance impacting management fee income and customer satisfaction. Market volatility affects new business volumes.", severity: "medium", trend: "stable" },
    { categoryId: "market", name: "Real estate valuation", description: "Property investment portfolio exposed to Italian commercial real estate market dynamics. Valuation adjustments impacting own funds.", severity: "medium", trend: "improving" },

    { categoryId: "climate", name: "Physical climate impacts on underwriting", description: "Increasing climate-related claims from floods, hailstorms, and extreme weather events. Italian territory particularly exposed to hydrogeological risk and heat waves.", severity: "high", trend: "worsening" },
    { categoryId: "climate", name: "Transition risk in investment portfolio", description: "Carbon-intensive assets in investment portfolio facing stranded asset risk. Portfolio temperature alignment at 2.1°C vs 1.5°C Paris target.", severity: "medium", trend: "improving" },
    { categoryId: "climate", name: "Sustainability disclosure requirements", description: "CSRD, EU Taxonomy, and SFDR reporting requirements creating compliance complexity and operational burden across Group entities.", severity: "medium", trend: "worsening" },

    { categoryId: "technology-cyber", name: "Cybersecurity threats", description: "Insurance sector increasingly targeted by cyber attacks. Customer data protection, GDPR compliance, and DORA digital operational resilience requirements.", severity: "high", trend: "worsening" },
    { categoryId: "technology-cyber", name: "Digital transformation execution", description: "Complex multi-platform digital transformation across Uniport, agency CRM, and health platforms. Integration risks and legacy system dependencies.", severity: "medium", trend: "stable" },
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
    { benchmarkKey: "italian-market-total-capacity", name: "Italian Insurance Market Total Capacity", value: 165, unit: "€bn", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "italian-market-total-projects", name: "Italian Insurance Market Total Projects", value: 320, unit: "projects", category: "operational", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },

    { benchmarkKey: "unipol-market-volume", name: "Unipol Assicurazioni Market Volume", value: 14.8, unit: "€bn", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "unipol-market-share", name: "Unipol Assicurazioni Market Share", value: 22.0, unit: "%", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "generali-market-volume", name: "Generali Market Volume", value: 28.5, unit: "€bn", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "generali-market-share", name: "Generali Market Share", value: 32.5, unit: "%", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "allianz-italia-market-volume", name: "Allianz Italia Market Volume", value: 8.2, unit: "€bn", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "allianz-italia-market-share", name: "Allianz Italia Market Share", value: 12.0, unit: "%", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "intesa-sanpaolo-vita-volume", name: "Intesa Sanpaolo Vita Market Volume", value: 12.4, unit: "€bn", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "intesa-sanpaolo-vita-share", name: "Intesa Sanpaolo Vita Market Share", value: 10.5, unit: "%", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "poste-vita-volume", name: "Poste Vita Market Volume", value: 10.8, unit: "€bn", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },
    { benchmarkKey: "poste-vita-share", name: "Poste Vita Market Share", value: 8.5, unit: "%", category: "financial", industry: "insurance", source: "ANIA Italian Insurance Market Report 2024", year: 2024 },

    { benchmarkKey: "unipol-solvency-ratio", name: "Unipol Assicurazioni Solvency II Ratio", value: 220, unit: "%", category: "financial", industry: "insurance", source: "Solvency II Ratio - Company Financial Reports 2024", year: 2024 },
    { benchmarkKey: "generali-solvency-ratio", name: "Generali Solvency II Ratio", value: 210, unit: "%", category: "financial", industry: "insurance", source: "Solvency II Ratio - Company Financial Reports 2024", year: 2024 },
    { benchmarkKey: "allianz-italia-solvency-ratio", name: "Allianz Italia Solvency II Ratio", value: 235, unit: "%", category: "financial", industry: "insurance", source: "Solvency II Ratio - Company Financial Reports 2024", year: 2024 },
    { benchmarkKey: "poste-vita-solvency-ratio", name: "Poste Vita Solvency II Ratio", value: 195, unit: "%", category: "financial", industry: "insurance", source: "Solvency II Ratio - Company Financial Reports 2024", year: 2024 },

    { benchmarkKey: "unipol-esg-sustainalytics", name: "Unipol Sustainalytics Score", value: 80, unit: "percentile", category: "operational", industry: "insurance", source: "Company Reports, MSCI ESG Ratings 2024", year: 2024 },
    { benchmarkKey: "generali-esg-sustainalytics", name: "Generali Sustainalytics Score", value: 88, unit: "percentile", category: "operational", industry: "insurance", source: "Company Reports, MSCI ESG Ratings 2024", year: 2024 },
    { benchmarkKey: "allianz-italia-esg-sustainalytics", name: "Allianz Italia Sustainalytics Score", value: 85, unit: "percentile", category: "operational", industry: "insurance", source: "Company Reports, MSCI ESG Ratings 2024", year: 2024 },
    { benchmarkKey: "intesa-sanpaolo-esg-sustainalytics", name: "Intesa Sanpaolo Vita Sustainalytics Score", value: 75, unit: "percentile", category: "operational", industry: "insurance", source: "Company Reports, MSCI ESG Ratings 2024", year: 2024 },
    { benchmarkKey: "poste-vita-esg-sustainalytics", name: "Poste Vita Sustainalytics Score", value: 68, unit: "percentile", category: "operational", industry: "insurance", source: "Company Reports, MSCI ESG Ratings 2024", year: 2024 },
  ];

  await db.insert(benchmarks).values(benchmarkData).onConflictDoNothing();
  console.log("[seedBenchmarks] Industry benchmarks inserted.");
}
