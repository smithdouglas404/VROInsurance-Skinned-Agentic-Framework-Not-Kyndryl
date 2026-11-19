import { withBupaReportedRevenue } from "./bupaGroupRevenue";
export const BUPA_GROUP_ID = "25ceec90-c1a0-49ad-9a7c-8e141695a0ac";
export const BUPA_GROUP_REPORT_SOURCE = "Bupa Annual Report 2025";
export const BUPA_GROUP_PROFIT_MARKER = "Bupa FY2025 underlying-profit reconciliation, FY2024 AER comparatives";
export const BUPA_GROUP_REPORT_FILE = "attached_assets/bupa-group-2025-annual-report-and-accounts_1791697375463.pdf";

export interface BupaReportMetric {
  key: string; name: string; current: number; prior?: number; target?: number;
  unit: string; page: number; scope?: string; lower?: boolean; targetYear?:number; period?:string;
}
export interface BupaReportSegment {
  key: string; name: string; parent: string | null; description: string;
  leader?: string; revenue?: number; priorRevenue?: number; profit?: number; priorProfit?: number;
  insuranceRevenue?:number; priorInsuranceRevenue?:number;
  nonInsuranceRevenue?:number; priorNonInsuranceRevenue?:number; nonInsuranceRevenuePage?:number;
  metrics: BupaReportMetric[];
}
const metric = (key: string, name: string, current: number, unit: string, page: number,
  extra: Partial<BupaReportMetric> = {}): BupaReportMetric => ({ key, name, current, unit, page, ...extra });

// Financial comparatives below are actual exchange rates (AER), never CER mixed with AER.
const baseSegments: BupaReportSegment[] = [
  { key: "bupa-group", name: "Bupa Group", parent: null, leader: "Iñaki Ereño",
    description: "International health insurance, healthcare provision and aged care. The 3x100 strategy connects customer experience, cloud and data, and Connected Care across the Group.",
    revenue: 18154, priorRevenue: 16924, profit: 1009, priorProfit: 914,
    metrics: [
      metric("customers", "Customers worldwide", 68, "million customers", 1, { prior: 61, target: 100, targetYear:2027 }),
      metric("nps","Net Promoter Score",71.9,"points",8,{target:100,targetYear:2027}),
      metric("customer-dataset","Complete customer dataset",60,"%",8,{target:100,targetYear:2027}),
      metric("insurance-customers", "Health insurance customers", 47.1, "million customers", 13),
      metric("provision-customers", "Health provision customers", 20.7, "million customers", 13),
      metric("cor", "Combined operating ratio", 94, "%", 14, { prior: 95, lower: true }),
      metric("statutory-profit", "Statutory profit before tax", 970, "GBP m", 14, { prior: 972 }),
      metric("cash", "Operating cash generation", 1234, "GBP m", 14, { prior: 1268 }),
      metric("solvency", "Solvency II capital coverage", 187, "%", 14, { prior: 176 }),
      metric("own-funds", "Solvency II own funds", 6200, "GBP m", 14, { prior: 5400 }),
      metric("scr", "Solvency capital requirement", 3300, "GBP m", 14, { prior: 3100 }),
      metric("engagement", "Employee engagement score", 84, "points", 19),
      metric("pulse-response", "People Pulse response rate", 86, "%", 19),
      metric("pulse-respondents", "People Pulse participants", 72430, "employees", 19),
      metric("cloud", "Main systems migrated to cloud", 40.7, "%", 9),
      metric("blua", "Blua digital healthcare customers", 8.7, "million customers", 9),
      metric("experience", "Customer experience improvements", 14800, "improvements", 10),
      metric("genomic-reports", "Genomic reports delivered", 28800, "reports", 12),
      metric("mindplaces", "Mindplace mental health centres", 52, "centres", 12),
      metric("aged-occupancy", "Aged care occupancy", 94, "%", 13),
      metric("provision-sites","Physical provision sites",1462,"sites",9),
      metric("dental-centres","Dental centres",914,"centres",9),
      metric("clinics","Clinics",520,"clinics",9),
      metric("hospitals","Hospitals",28,"hospitals",9),
      metric("campus-visits","Bupa Campus visits (over)",12000,"visits",18,{scope:"Bupa Group; over 12,000 visits"}),
      metric("mobility","Global assignments and permanent relocations",109,"opportunities",19),
      metric("female-leadership-participants","Female Bupa Essentials participants",54,"%",19),
      metric("community-investment","Community investment",14.2,"GBP m",22),
      metric("foundation-investment","Investment through Bupa Foundations (over)",5.5,"GBP m",22,{scope:"Bupa Group; over £5.5M"}),
      metric("employee-donations","Employee donations enabled",0.375,"GBP m",22),
      metric("scope12-reduction","Scope 1 and 2 market-based emissions reduction",62,"%",23,{target:40,targetYear:2025,scope:"Bupa Group; reduction from 2019 baseline"}),
      metric("renewable-electricity","Renewable electricity",96,"%",23,{prior:94}),
      metric("aligned-tech-spend","Technology spend with net-zero-aligned suppliers",78,"%",23,{prior:73,target:75,targetYear:2025}),
      metric("scope1","Scope 1 emissions",37.7,"ktCO₂e",35,{prior:39.2,lower:true}),
      metric("scope2-market","Scope 2 market-based emissions",8.2,"ktCO₂e",35,{prior:12.4,lower:true}),
      metric("scope2-location","Scope 2 location-based emissions",87.6,"ktCO₂e",35,{prior:95.3,lower:true}),
      metric("scope12-market","Scope 1 and 2 market-based emissions",45.9,"ktCO₂e",35,{prior:51.6,lower:true}),
      metric("scope3-selected","Selected Scope 3 emissions (categories 3 and 6)",45.7,"ktCO₂e",35,{prior:47.4,lower:true}),
      metric("energy","Total energy usage",475776364,"kWh",35,{prior:468560920,lower:true}),
    ] },
  { key: "bupa-apac", name: "Bupa Asia Pacific", parent: "bupa-group",
    description: "Health insurance, health provision and aged care across Australia, New Zealand and Hong Kong. Connected Care expansion added 27 Australian medical centres in 2025.",
    revenue: 6316, priorRevenue: 6277, profit: 463, priorProfit: 446,
    metrics: [metric("customers", "Customers", 11, "million customers", 1)] },
  { key: "bupa-ela", name: "Bupa Europe and Latin America", parent: "bupa-group", leader: "Carlos Jaureguizar",
    description: "Health insurance, hospitals, dental and aged care across Spain, Poland, Türkiye, Chile, Brazil and Mexico, including Bupa Global Latin America. Growth reflects customer volumes, pricing and network expansion.",
    revenue: 6016, priorRevenue: 5427, profit: 457, priorProfit: 442,
    metrics: [metric("customers", "Customers", 20, "million customers", 1)] },
  { key: "bupa-bgiuk", name: "Bupa Global, India and UK", parent: "bupa-group", leader: "Chris Carroll",
    description: "UK insurance, healthcare and aged care, Niva Bupa in India, and international private medical insurance through Bupa Global. The market unit is broader than standalone Bupa Global.",
    revenue: 5756, priorRevenue: 5151, profit: 330, priorProfit: 228,
    metrics: [metric("customers", "Customers", 32.4, "million customers", 1)] },
  { key: "associate-businesses", name: "Associate Businesses", parent: "bupa-group",
    description: "Associate insurance and healthcare provision businesses in Saudi Arabia. Customer coverage includes 100% of associate customers under the Group's stated customer definition.",
    metrics: [metric("customers", "Associate customers", 4.4, "million customers", 1)] },
  { key: "australia-insurance", name: "Australia Health Insurance", parent: "bupa-apac",
    description: "Domestic health insurance grew for a third consecutive year; investment in technology and process improvement supported claims cost efficiency.",
    metrics: [
      metric("market-share", "Domestic insurance market share", 25.56, "%", 13),
      metric("cor", "Combined operating ratio", 92, "%", 13, { prior: 93, lower: true }),
    ] },
  { key: "australia-health", name: "Australia Health Services", parent: "bupa-apac",
    description: "Connected Care network expansion and customer growth across medical, dental and health services.",
    metrics: [metric("centres", "Medical centres", 32, "centres", 13), metric("new-centres", "Medical centres added in 2025", 27, "centres", 13)] },
  { key: "australia-aged-care", name: "Australia Villages and Aged Care", parent: "bupa-apac",
    description: "Strong resident demand and higher fees supported revenue; employee entitlement provisions offset operating performance.",
    metrics: [metric("occupancy", "Care home occupancy", 95, "%", 13, { prior: 95 })] },
  { key: "new-zealand-aged-care", name: "New Zealand Villages and Aged Care", parent: "bupa-apac",
    description: "Care home occupancy reached a seven-year high, supporting stronger pricing and underlying profit.",
    metrics: [metric("occupancy", "Care home occupancy", 95, "%", 13, { prior: 94 })] },
  { key: "sanitas-seguros", name: "Sanitas Seguros", parent: "bupa-ela",
    description: "Spanish health insurance growth supported by record new policy sales with a broadly stable claims margin.",
    metrics: [metric("new-policies", "New policies sold", 533000, "policies", 13), metric("cor", "Combined operating ratio", 90, "%", 13, { prior: 90, lower: true })] },
  { key: "sanitas-mayores", name: "Sanitas Mayores", parent: "bupa-ela",
    description: "Spanish aged care expansion and margin improvement with high occupancy.",
    metrics: [metric("occupancy", "Care home occupancy", 96, "%", 14, { prior: 95 })] },
  { key: "lux-med", name: "LUX MED", parent: "bupa-ela",
    description: "Polish healthcare network: growth in insured and subscription customers increased activity in medical centres, hospitals and dental centres.",
    metrics: [] },
  { key: "niva-bupa", name: "Niva Bupa", parent: "bupa-bgiuk",
    description: "Indian health insurance business delivered strong customer and revenue growth and reported an underlying profit in 2025.",
    metrics: [] },
  { key: "uk-care", name: "UK Care Services", parent: "bupa-bgiuk",
    description: "Higher occupancy, cost discipline and retirement village property sales supported revenue and underlying profit growth.",
    metrics: [metric("occupancy", "Care home occupancy", 92, "%", 14, { prior: 91 })] },
  { key: "uk-insurance", name: "Bupa UK Insurance", parent: "bupa-bgiuk",
    description: "Bupa Insurance Limited underwrites both domestic and international insurance. The disclosed ratio covers that legal entity, not standalone Bupa Global.",
    metrics: [metric("cor", "Bupa Insurance Limited combined operating ratio", 96, "%", 14, { prior: 96, lower: true, scope:"Bupa Insurance Limited; domestic and international underwriting, not UK domestic alone" })] },
];

export const bupaGroupSegments = withBupaReportedRevenue(baseSegments);

export const bupaGroupReconciliation = {
  revenue: { marketUnits: [6316, 6016, 5756], otherBusinesses: 10, adjustment: 56, total: 18154 },
  profit: { marketUnits: [463, 457, 330], otherBusinesses: 84, groupFunctions: -140, borrowing: -74, investmentFund: -111, total: 1009 },
};

export const bupaGroupRisks = [
  ["insurance", "Insurance risk", 28, "Short-tailed health claims expose pricing, underwriting and reserving to medical inflation and changes in claims frequency and severity.", "Specialist actuarial monitoring, appropriate risk margins, pricing reviews and geographic diversification.", "not-reported"],
  ["liquidity", "Liquidity risk", 28, "Insufficient financial resources to meet obligations or pursue opportunities without excessive funding costs.", "Liquid assets, dynamic cash forecasting, a £900M revolving credit facility and stress testing.", "not-reported"],
  ["property", "Property valuation risk", 28, "Structural or regulatory changes can reduce long-term trading potential and property valuations.", "Geographic diversification, long-term cashflow valuation and monitoring of property-market assumptions.", "not-reported"],
  ["operational", "Operational, conduct and clinical risk", 29, "Inadequate processes, people, systems or external events can harm customers and compromise safe healthcare.", "Internal controls, specialist risk committees and the Clinical Governance Framework led by the Chief Medical Officer.", "not-reported"],
  ["cyber", "Cyber and information security", 29, "Security breaches or unavailable systems can cause financial harm, reputational damage and service disruption.", "CISO oversight, NIST benchmarking, external penetration tests, mandatory annual training and tested incident response.", "not-reported"],
  ["resilience", "Operational resilience and third-party reliance", 29, "Supplier disruption and operational failures may interrupt essential healthcare and insurance services.", "Operational resilience and third-party risk frameworks, tested continuity and disaster-recovery plans.", "not-reported"],
  ["regulatory", "Government, legal and regulatory change", 29, "Changes in regulation, premium controls, taxation and government funding may affect affordability and business viability.", "Regulatory horizon scanning, engagement with regulators and governments, and geographic and product diversification.", "worsening"],
  ["geopolitical", "Geopolitical and economic uncertainty", 30, "Economic volatility, nationalistic policies and trade tariffs may affect customer purchasing decisions and affordability.", "Scenario analysis, monitoring geopolitical changes, product affordability reviews and diversified operations.", "worsening"],
  ["reputation", "Reputation", 30, "Damage to trust may harm customer outcomes, growth, staff retention and regulatory relationships. Added as a principal risk in 2025.", "Customer-feedback monitoring, tested crisis response, reputation assessment in major decisions and learning from incidents.", "new"],
  ["data", "Data ownership, use and governance", 30, "Inability to collect, use, manage or secure customer, clinical and people data can prevent delivery of business objectives.", "Data governance policies, Responsible AI Principles and stronger data-retention practices.", "not-reported"],
  ["workforce", "Strategic workforce risks", 30, "Shortage of clinical professionals and digital and data skills can constrain care and transformation delivery.", "Market-level workforce planning, Bupa Campus learning, skills development and retention initiatives.", "not-reported"],
].map(([key, name, page, description, mitigation, trend]) => ({
  key: String(key), name: String(name), page: Number(page), description: String(description), mitigation: String(mitigation), trend: String(trend),
}));

export const bupaGroupGovernance = {
  source: BUPA_GROUP_REPORT_SOURCE, pages: [38, 39, 46, 47, 49, 51],
  boardSize: 8, independentDirectors: 5, chair: "Don Robert CBE",
  ceo: "Iñaki Ereño", cfo: "James Lenton", externalAuditor: "PricewaterhouseCoopers LLP",
  auditOpinion: "Unmodified opinion; financial statements give a true and fair view.",
  riskFramework: "Three Lines Model; Group Board risk appetite, Market Unit executive risk committees and the Bupa Enterprise Risk Committee.",
  committees: [
    { name: "Audit Committee", status: "standing", remit: "Financial reporting, internal controls, internal and external audit, and sustainability disclosure oversight." },
    { name: "Risk Committee", status: "standing", remit: "Risk appetite, principal risks, solvency, liquidity and risk management effectiveness." },
    { name: "Nomination and Governance Committee", status: "standing", remit: "Board composition, succession, appointments, effectiveness and governance standards." },
    { name: "Remuneration Committee", status: "standing", remit: "Executive remuneration, performance measures and reward governance." },
    { name: "Clinical Governance and Oversight Committee", status: "planned for H1 2026", remit: "Approved in late 2025 to oversee clinical governance, clinical risk and Connected Care provision." },
    { name: "Sustainability Committee", status: "dissolved 31 December 2025", remit: "Oversight returned to the Board; disclosure responsibilities allocated to the Audit Committee." },
  ],
};

export const bupaGroupControls = [
  ["risk-appetite", "Risk Management Framework and risk appetite", 27, "Board oversight and cascading Market Unit risk appetite; the Bupa Enterprise Risk Committee coordinates material risks.", ["Identify material risks", "Assess controls and residual exposure", "Escalate to Market Unit and Group risk committees"]],
  ["clinical", "Clinical Governance Framework", 29, "Chief Medical Officer-led oversight of safe and effective healthcare and clinical risk.", ["Review clinical outcomes and incidents", "Assess patient safety controls", "Escalate material clinical risks"]],
  ["cyber", "Information Security and Cyber Response", 29, "NIST-benchmarked controls, mandatory annual training, penetration testing and tested data breach response.", ["Triage security incident", "Contain and assess customer impact", "Escalate through information security governance"]],
  ["resilience", "Operational Resilience and Third-Party Risk", 29, "Operational resilience and supplier risk management supported by continuity and disaster recovery plans.", ["Identify critical service dependencies", "Test business continuity and recovery", "Review supplier and service resilience"]],
  ["data-ai", "Data Governance and Responsible AI Principles", 30, "Customer, clinical and people data governance; Responsible AI Principles guide decisions on AI tools.", ["Assess data purpose and retention", "Review AI use against responsible principles", "Escalate unresolved data or AI risks"]],
  ["audit", "Internal Control and Assurance", 38, "Three Lines Model, internal audit assurance and Board Audit Committee oversight.", ["Review management control evidence", "Obtain independent assurance", "Track findings through Audit Committee reporting"]],
  ["sustainability", "Better World and Sustainability Reporting", 38, "Board oversight of Better World, with sustainability disclosures reviewed by the Audit Committee after the Sustainability Committee closed.", ["Review sustainability performance", "Check reporting scope and assurance", "Report to Board and Audit Committee"]],
].map(([key, name, page, description, steps]) => ({
  key: String(key), name: String(name), page: Number(page), description: String(description), steps: steps as string[],
}));
