// Per-segment best-practice template library used by the project generator.
//
// Each template encodes the typical shape of a project family: budget bands
// (USD millions), duration ranges (months), team archetypes, common feature
// scaffolding, and peer-benchmark companies that should appear in source
// notes. The generator pulls from these templates as scaffolding when it
// builds project candidates for any tenant — not just WTW.

export type SegmentFamily =
  | "insurance-broking"
  | "hr-consulting"
  | "retirement"
  | "health-benefits"
  | "investments"
  | "tech-platforms"
  | "ma-integration"
  | "regulatory-compliance"
  | "data-analytics-ai"
  | "cyber-security";

export interface SegmentTemplate {
  family: SegmentFamily;
  budgetBandM: [number, number];       // typical CapEx + OpEx in $M
  durationMonths: [number, number];
  teamSize: [number, number];
  expectedRoiPctRange: [number, number];
  teamArchetypes: string[];            // FTE roles
  commonFeatureShapes: string[];       // outline of features the family usually contains
  benchmarkCompanies: string[];        // peers worth citing in source notes
  successMetrics: string[];            // KR/KPI archetypes
}

export const SEGMENT_TEMPLATES: Record<SegmentFamily, SegmentTemplate> = {
  "insurance-broking": {
    family: "insurance-broking",
    budgetBandM: [4, 22],
    durationMonths: [12, 30],
    teamSize: [12, 45],
    expectedRoiPctRange: [12, 22],
    teamArchetypes: ["Broker Lead", "Placement Engineer", "Carrier Liaison", "Pricing Actuary", "Data Engineer", "Product Manager", "RTE"],
    commonFeatureShapes: [
      "Carrier panel API & quote orchestration",
      "Broker workbench / placement UX",
      "Submission-data ingestion & enrichment",
      "Renewal automation & retention scoring",
      "Compliance & audit trail",
    ],
    benchmarkCompanies: ["Aon", "Marsh McLennan", "Gallagher", "Lockton", "Howden"],
    successMetrics: ["quote cycle time (wks)", "placement win rate (%)", "retention rate (%)", "carrier panel breadth"],
  },
  "hr-consulting": {
    family: "hr-consulting",
    budgetBandM: [2, 12],
    durationMonths: [9, 24],
    teamSize: [8, 28],
    expectedRoiPctRange: [10, 18],
    teamArchetypes: ["Reward Consultant", "Workforce Analyst", "Survey Lead", "Data Engineer", "Product Manager"],
    commonFeatureShapes: [
      "Compensation benchmarking data refresh",
      "Skills-based job architecture",
      "Total rewards portal",
      "Survey data pipeline",
      "Insight workbench for consultants",
    ],
    benchmarkCompanies: ["Mercer", "Aon (McLagan)", "Gallagher", "Korn Ferry"],
    successMetrics: ["client retention (%)", "consultant productivity (engagements/FTE)", "data refresh latency (days)"],
  },
  "retirement": {
    family: "retirement",
    budgetBandM: [5, 20],
    durationMonths: [12, 30],
    teamSize: [10, 35],
    expectedRoiPctRange: [14, 22],
    teamArchetypes: ["Actuary", "Pension Admin Lead", "Member Data Engineer", "Insurer-Panel PM", "Compliance Lead"],
    commonFeatureShapes: [
      "Member-data cleanse & match engine",
      "Longevity / mortality assumption service",
      "Insurer-panel quote orchestration",
      "Scheme administration handover",
      "Regulatory disclosure pack",
    ],
    benchmarkCompanies: ["LCP", "Aon", "Mercer", "Hymans Robertson", "Buck"],
    successMetrics: ["quote cycle time (wks)", "member-match precision (%)", "BPA / PRT advisory share (%)", "scheme-onboarding throughput"],
  },
  "health-benefits": {
    family: "health-benefits",
    budgetBandM: [3, 14],
    durationMonths: [9, 24],
    teamSize: [10, 30],
    expectedRoiPctRange: [10, 18],
    teamArchetypes: ["Health Strategist", "Benefits PM", "Underwriting Analyst", "Member-Experience Designer", "Data Engineer"],
    commonFeatureShapes: [
      "Plan-design optimization workbench",
      "Stop-loss benchmarking",
      "Member-experience portal",
      "Carrier connectivity",
      "Pharmacy / specialty Rx analytics",
    ],
    benchmarkCompanies: ["Mercer", "Aon", "Gallagher", "WTW Health & Benefits", "OneDigital"],
    successMetrics: ["medical trend (%)", "member NPS", "specialty-Rx PMPM", "stop-loss attachment optimization"],
  },
  "investments": {
    family: "investments",
    budgetBandM: [4, 18],
    durationMonths: [12, 30],
    teamSize: [8, 28],
    expectedRoiPctRange: [12, 20],
    teamArchetypes: ["Investment Consultant", "Manager-Research Analyst", "Portfolio Engineer", "Risk Quant", "Reporting Lead"],
    commonFeatureShapes: [
      "Manager-research data lake",
      "Delegated CIO platform",
      "Liability-driven investing tooling",
      "ESG scoring overlay",
      "Client reporting automation",
    ],
    benchmarkCompanies: ["Mercer", "Aon (DCIO)", "Russell Investments", "Cambridge Associates"],
    successMetrics: ["AUM growth (%)", "manager-research coverage (#)", "client retention (%)", "reporting cycle (days)"],
  },
  "tech-platforms": {
    family: "tech-platforms",
    budgetBandM: [6, 25],
    durationMonths: [15, 36],
    teamSize: [15, 60],
    expectedRoiPctRange: [10, 25],
    teamArchetypes: ["Platform Architect", "SRE", "Backend Engineer", "Frontend Engineer", "ML Engineer", "PM"],
    commonFeatureShapes: [
      "Core platform foundation",
      "API gateway & integration layer",
      "Data plane & observability",
      "Multi-tenant security & isolation",
      "Developer-experience tooling",
    ],
    benchmarkCompanies: ["Aon (Aon Insights Platform)", "Marsh (Sentrisk)", "Gallagher Drive"],
    successMetrics: ["platform uptime (%)", "API latency (ms p95)", "cost per tenant ($)", "deploys/week"],
  },
  "ma-integration": {
    family: "ma-integration",
    budgetBandM: [8, 35],
    durationMonths: [18, 42],
    teamSize: [20, 80],
    expectedRoiPctRange: [10, 18],
    teamArchetypes: ["Integration PMO Lead", "Synergy Tracker", "HRIS Lead", "Finance Integration Lead", "Tech Stack Lead"],
    commonFeatureShapes: [
      "Day-1 readiness (SSO, comms, finance close)",
      "Client-book reconciliation & overlap resolution",
      "Tech-stack convergence",
      "Cultural alignment & talent retention",
      "Synergy tracking & realisation",
    ],
    benchmarkCompanies: ["Aon (Willis attempted merger)", "Marsh (Marsh McLennan model)", "Arthur J. Gallagher (serial acquirer)"],
    successMetrics: ["synergy run-rate ($M)", "client retention through deal (%)", "key-talent retention (%)", "Day-1 milestone slip (days)"],
  },
  "regulatory-compliance": {
    family: "regulatory-compliance",
    budgetBandM: [2, 10],
    durationMonths: [9, 24],
    teamSize: [6, 20],
    expectedRoiPctRange: [6, 12],
    teamArchetypes: ["Compliance Lead", "Legal Counsel", "Policy Author", "Controls Engineer", "Audit Liaison"],
    commonFeatureShapes: [
      "Regulatory-change horizon scanning",
      "Controls library & evidence capture",
      "Disclosure pack automation",
      "Cross-border policy harmonisation",
      "Internal audit interface",
    ],
    benchmarkCompanies: ["Big-4 advisory", "Aon (RegTech)", "Marsh McLennan compliance"],
    successMetrics: ["audit findings closed (#)", "regulatory-change SLA (days)", "control-testing pass rate (%)"],
  },
  "data-analytics-ai": {
    family: "data-analytics-ai",
    budgetBandM: [5, 22],
    durationMonths: [12, 30],
    teamSize: [12, 40],
    expectedRoiPctRange: [12, 24],
    teamArchetypes: ["Data Architect", "ML Engineer", "Data Engineer", "Analytics Lead", "MLOps SRE", "PM"],
    commonFeatureShapes: [
      "Data lake / lakehouse foundation",
      "Feature store & MLOps",
      "GenAI safe-use platform",
      "Self-serve BI",
      "Data-quality / lineage tooling",
    ],
    benchmarkCompanies: ["Aon Insights", "Marsh (Sentrisk)", "Verisk", "Moody's RMS"],
    successMetrics: ["data freshness (hrs)", "model accuracy (%)", "self-serve user adoption (%)", "MLOps deploy frequency"],
  },
  "cyber-security": {
    family: "cyber-security",
    budgetBandM: [3, 18],
    durationMonths: [12, 30],
    teamSize: [8, 30],
    expectedRoiPctRange: [8, 16],
    teamArchetypes: ["CISO Office", "Security Engineer", "Identity Architect", "SOC Analyst", "GRC Lead"],
    commonFeatureShapes: [
      "Zero-trust identity foundation",
      "Endpoint & cloud workload protection",
      "Data loss prevention",
      "SOC / threat-intel pipeline",
      "Third-party risk management",
    ],
    benchmarkCompanies: ["Aon Cyber Solutions", "Marsh McLennan Cyber Risk", "CrowdStrike (vendor)", "Palo Alto Networks (vendor)"],
    successMetrics: ["MTTR (hrs)", "% endpoints with EDR", "phishing click-through (%)", "third-party risk coverage (%)"],
  },
};

export function getTemplate(family: SegmentFamily): SegmentTemplate {
  return SEGMENT_TEMPLATES[family];
}

export const ALL_FAMILIES: SegmentFamily[] = Object.keys(SEGMENT_TEMPLATES) as SegmentFamily[];
