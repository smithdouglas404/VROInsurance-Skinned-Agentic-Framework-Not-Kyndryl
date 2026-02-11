// ============================================================================
// UNIPOL ASSICURAZIONI COMPREHENSIVE DATA - FROM OFFICIAL FILINGS
// Primary Sources:
//   - Unipol Gruppo 9M25 Results Presentation (Nov 2025)
//   - Unipol 2025-2027 Strategic Plan "Stronger|Faster|Better"
//   - Unipol Consolidated Interim Financial Report H1 2025
//   - Unipol Corporate Presentation 2025
//   - Unipol Sustainability Report 2024
// All figures in Euros (€). Period: 9 months ended 30 September 2025 (9M25)
// ============================================================================

// Company Overview - 9M25 Actuals
export const lgCompanyOverview = {
  yearsOfHistory: 61,
  employees: 16200,
  adjustedOperatingProfit: { value: 1086, unit: "€m", year: 2025, period: "9M25" },
  totalGroupPremiums: { value: 12645, unit: "€m", period: "9M25" },
  nonLifePremiums: { value: 6783, unit: "€m", period: "9M25" },
  lifePremiums: { value: 5862, unit: "€m", period: "9M25" },
  groupNetResult: { value: 1086, unit: "€m", period: "9M25" },
  assetsUnderManagement: { value: 80, unit: "€bn" },
  proprietaryAssets: { value: 16.9, unit: "m customers" },
  totalInvestments: { value: 74728, unit: "€m", period: "H1 2025" },
  shareholdersEquity: { value: 9402, unit: "€m", period: "H1 2025" },
  solvencyII: { unipolSai: 220, group: 265, unit: "%", period: "9M25" },
  combinedRatio: { value: 93.5, motorCoR: 94.2, nonMotorCoR: 92.9, unit: "%", period: "9M25" },
  fortune200: false,
  esgRatings: {
    sustainalytics: { percentile: 80, rating: "Low Risk" },
    msci: "A"
  },
  strategicPlan: {
    name: "Stronger|Faster|Better",
    period: "2025-2027",
    cumulativeProfit: { value: 3.8, unit: "€bn", target: true },
    nonLifePremiums2027: { value: 10.6, unit: "€bn", target: true },
    combinedRatio2027: { value: 92, unit: "%", target: true },
    cumulativeDividends: { value: 2.2, unit: "€bn", target: true },
    dividendCAGR: { value: 10, unit: "%", target: true },
  },
  ceo: "Matteo Laterza",
  cfo: "Luca Zaccherini",
  cro: "Maurizio Castellina",
  climateDirector: "Carlo Cimbri",
  source: "Unipol Gruppo 9M25 Results, Unipol 2025-2027 Strategic Plan",
  sourceUrl: "https://www.unipol.it"
};

// ============================================================================
// BUSINESS SEGMENTS - Each with KPIs, OKRs, and Projects
// ============================================================================

export interface SegmentData {
  id: string;
  name: string;
  abbreviation: string;
  ceo: string;
  profit2023: number;
  profit2024: number;
  changePercent: number;
  description: string;
  kpis: KPI[];
  okrs: OKR[];
  potentialProjects: Project[];
  risks: SegmentRisk[];
  color: string;
}

// Legacy alias for backward compatibility
export type DivisionData = SegmentData;

export interface KPI {
  name: string;
  value2023: number | string;
  value2024: number | string;
  target2025: number | string;
  unit: string;
  trend: "up" | "down" | "stable";
  status: "on-track" | "at-risk" | "off-track";
}

export interface OKR {
  objective: string;
  keyResults: { result: string; progress: number; target: number; unit: string }[];
  owner: string;
  dueDate: string;
}

export interface ProjectDependency {
  projectId: string;
  projectName: string;
  type: "blocks" | "blocked-by" | "related";
  health: "green" | "yellow" | "red";
  description?: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  expectedROI: string;
  priority: "high" | "medium" | "low";
  status: "proposed" | "in-progress" | "completed";
  aiRecommendation?: string;
  dependencies?: ProjectDependency[];
}

export interface SegmentRisk {
  type: string;
  level: "low" | "medium" | "high";
  description: string;
  mitigation: string;
}

// Legacy alias for backward compatibility
export type DivisionRisk = SegmentRisk;

// Unipol Assicurazioni Business Segments (per 9M25 Results & 2025-2027 Strategic Plan)
export const segments: SegmentData[] = [
  {
    id: "motor",
    name: "Motor Insurance",
    abbreviation: "Motor",
    ceo: "Enrico San Pietro",
    profit2023: 380,
    profit2024: 410,
    changePercent: 7.9,
    description: "Italy's #1 motor insurer with 10M+ policies. 9M25: Motor GWP €4,860m (annualized), Combined Ratio 94.2%. Strategic focus: ML pricing engine, Smart Move telematics scaling to 10M connected vehicles, claims digitalization.",
    color: "#183A56",
    kpis: [
      { name: "Motor GWP (9M25 ann.)", value2023: 4820, value2024: 5100, target2025: 5400, unit: "€m", trend: "up", status: "on-track" },
      { name: "Motor Combined Ratio", value2023: 95.8, value2024: 94.2, target2025: 92, unit: "%", trend: "down", status: "at-risk" },
      { name: "Motor Loss Ratio", value2023: 68.5, value2024: 66.8, target2025: 65, unit: "%", trend: "down", status: "on-track" },
      { name: "MTPL Retention Rate", value2023: 82, value2024: 84, target2025: 87, unit: "%", trend: "up", status: "on-track" },
      { name: "Telematics Policies", value2023: 7.2, value2024: 8.5, target2025: 10, unit: "m", trend: "up", status: "on-track" },
      { name: "Average Premium (MTPL)", value2023: 380, value2024: 402, target2025: 420, unit: "€", trend: "up", status: "on-track" },
      { name: "Claims Frequency (MTPL)", value2023: 5.8, value2024: 5.5, target2025: 5.2, unit: "%", trend: "down", status: "on-track" },
      { name: "Bodily Injury Avg Cost", value2023: 18200, value2024: 19100, target2025: 18500, unit: "€", trend: "up", status: "at-risk" }
    ],
    okrs: [
      {
        objective: "Achieve 95% Motor CoR by 2027",
        keyResults: [
          { result: "Reduce claims frequency via telematics", progress: 60, target: 70, unit: "%" },
          { result: "Improve pricing accuracy with AI/ML models", progress: 72, target: 90, unit: "%" },
          { result: "Reduce average claims settlement time", progress: 14, target: 7, unit: "days" }
        ],
        owner: "Giacomo Carbonari",
        dueDate: "Q4 2027"
      },
      {
        objective: "Scale telematics-based pricing to 70% of portfolio",
        keyResults: [
          { result: "Smart Move device installations", progress: 6, target: 7.35, unit: "m" },
          { result: "UBI policy conversion rate", progress: 55, target: 70, unit: "%" },
          { result: "Telematics data quality score", progress: 82, target: 95, unit: "%" }
        ],
        owner: "Giacomo Carbonari",
        dueDate: "Q4 2027"
      }
    ],
    potentialProjects: [
      {
        id: "motor-ai-pricing",
        name: "AI/ML Motor Pricing Engine",
        description: "Deploy advanced machine learning models for dynamic motor pricing leveraging telematics data, driving behavior, and claims history",
        expectedROI: "€120m annual premium optimization",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "High impact: ML pricing models show 12% improvement in loss ratio prediction accuracy in pilot phase",
        dependencies: [
          { projectId: "motor-telematics", projectName: "Smart Move Telematics Integration", type: "blocked-by", health: "green", description: "Requires telematics data pipeline for behavioral scoring" }
        ]
      },
      {
        id: "motor-telematics",
        name: "Smart Move Telematics Integration",
        description: "Expand UnipolTech Smart Move platform to cover 70% of motor portfolio with real-time driving behavior analytics",
        expectedROI: "€85m claims reduction",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "Current penetration at 60% — accelerate rollout to capture remaining fleet segments",
        dependencies: [
          { projectId: "agency-crm", projectName: "Agency CRM Modernization", type: "related", health: "green", description: "CRM integration enables agent-driven telematics adoption" }
        ]
      },
      {
        id: "motor-claims-automation",
        name: "Claims Settlement Automation",
        description: "Automate end-to-end claims processing using computer vision for damage assessment and NLP for document extraction",
        expectedROI: "€65m operational savings",
        priority: "high",
        status: "proposed",
        aiRecommendation: "Computer vision models achieving 89% accuracy on vehicle damage classification — ready for production pilot",
        dependencies: [
          { projectId: "nonmotor-natcat-model", projectName: "Nat Cat Claims Settlement Model", type: "related", health: "yellow", description: "Shares claims AI infrastructure" }
        ]
      }
    ],
    risks: [
      { type: "Nat Cat Frequency", level: "high", description: "Increasing frequency of natural catastrophe events impacting motor claims (hail, floods)", mitigation: "Enhanced telematics-based early warning systems and dynamic pricing adjustments" },
      { type: "IVASS Regulatory", level: "medium", description: "IVASS regulatory changes on MTPL pricing transparency and minimum coverage requirements", mitigation: "Proactive regulatory engagement and compliance monitoring framework" }
    ]
  },
  {
    id: "nonmotor",
    name: "Non-Motor Insurance",
    abbreviation: "Non-Motor",
    ceo: "Matteo Laterza",
    profit2023: 145,
    profit2024: 168,
    changePercent: 15.9,
    description: "Property, casualty, Nat Cat, agriculture, and specialty lines. 9M25: Non-Motor GWP €1,923m (annualized), CoR 92.9%. Leading Nat Cat coverage with mandatory enterprise coverage (DDL 1182). Advanced risk mapping across Italian territory.",
    color: "#2E7D32",
    kpis: [
      { name: "Non-Motor GWP (9M25 ann.)", value2023: 2800, value2024: 3150, target2025: 3500, unit: "€m", trend: "up", status: "on-track" },
      { name: "Non-Motor Combined Ratio", value2023: 95.8, value2024: 94.2, target2025: 93, unit: "%", trend: "down", status: "on-track" },
      { name: "Nat Cat Exposure Coverage", value2023: 62, value2024: 71, target2025: 85, unit: "%", trend: "up", status: "at-risk" },
      { name: "Nat Cat SCR", value2023: 500, value2024: 600, target2025: 650, unit: "€m", trend: "up", status: "at-risk" },
      { name: "Property Retention Rate", value2023: 86, value2024: 88, target2025: 90, unit: "%", trend: "up", status: "on-track" },
      { name: "SME Policies", value2023: 420, value2024: 465, target2025: 520, unit: "k", trend: "up", status: "on-track" }
    ],
    okrs: [
      {
        objective: "Optimize risk-return across property portfolio",
        keyResults: [
          { result: "Property portfolio de-risking completion", progress: 45, target: 80, unit: "%" },
          { result: "Exposure concentration reduction", progress: 30, target: 50, unit: "%" },
          { result: "Nat Cat reinsurance optimization", progress: 600, target: 650, unit: "€m" }
        ],
        owner: "Federica Mantovani",
        dueDate: "Q4 2027"
      },
      {
        objective: "Build AI-powered Nat Cat claims model",
        keyResults: [
          { result: "AI model accuracy for flood claims", progress: 78, target: 95, unit: "%" },
          { result: "Automated damage assessment coverage", progress: 40, target: 80, unit: "%" },
          { result: "Average Nat Cat claims settlement time", progress: 21, target: 10, unit: "days" }
        ],
        owner: "Federica Mantovani",
        dueDate: "Q2 2027"
      }
    ],
    potentialProjects: [
      {
        id: "nonmotor-natcat-model",
        name: "Nat Cat Claims Settlement Model",
        description: "AI-powered claims assessment and settlement for natural catastrophe events using satellite imagery, IoT sensors, and predictive analytics",
        expectedROI: "€95m claims efficiency",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "Satellite-based damage models reducing assessment time by 60% in flood event simulations",
        dependencies: [
          { projectId: "motor-claims-automation", projectName: "Claims Settlement Automation", type: "related", health: "yellow", description: "Shared claims AI platform and infrastructure" }
        ]
      },
      {
        id: "nonmotor-product-design",
        name: "Product Design Engineering Platform",
        description: "Modular product configuration platform enabling rapid design of parametric and SME insurance products",
        expectedROI: "€45m new premium from product innovation",
        priority: "medium",
        status: "proposed",
        aiRecommendation: "Parametric insurance products showing strong demand in SME segment — prioritize modular platform build",
        dependencies: [
          { projectId: "banca-uniport", projectName: "Uniport Bancassurance Platform", type: "related", health: "green", description: "Product catalog integration for bancassurance distribution" }
        ]
      },
      {
        id: "nonmotor-derisking",
        name: "De-risking & Exposure Management",
        description: "Portfolio-level exposure management platform with real-time Nat Cat accumulation monitoring and automated reinsurance optimization",
        expectedROI: "€150m capital efficiency improvement",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "Current Nat Cat SCR at €600m — exposure management can reduce capital requirement by 15%",
        dependencies: [
          { projectId: "nonmotor-natcat-model", projectName: "Nat Cat Claims Settlement Model", type: "blocked-by", health: "green", description: "Requires Nat Cat model outputs for exposure calibration" }
        ]
      }
    ],
    risks: [
      { type: "Climate Change", level: "high", description: "Climate change increasing Nat Cat frequency and severity across Italian territory", mitigation: "Enhanced catastrophe modeling, reinsurance optimization, and portfolio de-risking strategy" },
      { type: "Concentration Risk", level: "medium", description: "Property portfolio concentration risk in high-exposure Italian regions", mitigation: "Geographic diversification and exposure limits per zone" }
    ]
  },
  {
    id: "health",
    name: "Health Insurance",
    abbreviation: "Health",
    ceo: "Roberto Giay",
    profit2023: 85,
    profit2024: 98,
    changePercent: 15.3,
    description: "Italy's leading integrated health ecosystem. 9M25: Health GWP €680m (annualized). Combining UniSalute, SiSalute welfare, and Santagostino clinics into 6,000+ provider phygital health network with modular coverage.",
    color: "#C8102E",
    kpis: [
      { name: "Health GWP (9M25 ann.)", value2023: 680, value2024: 785, target2025: 900, unit: "€m", trend: "up", status: "on-track" },
      { name: "Provider Network Size", value2023: 4800, value2024: 6200, target2025: 8000, unit: "providers", trend: "up", status: "on-track" },
      { name: "Claims Digital Rate", value2023: 45, value2024: 62, target2025: 80, unit: "%", trend: "up", status: "on-track" },
      { name: "NPS Score", value2023: 68, value2024: 72, target2025: 75, unit: "score", trend: "up", status: "on-track" },
      { name: "Healthcare Services", value2023: 12, value2024: 14, target2025: 16, unit: "m/yr", trend: "up", status: "on-track" },
      { name: "Digital Health Engagement", value2023: 40, value2024: 50, target2025: 65, unit: "%", trend: "up", status: "at-risk" }
    ],
    okrs: [
      {
        objective: "Launch phygital health platform with modular coverage",
        keyResults: [
          { result: "Modular health products launched", progress: 5, target: 12, unit: "products" },
          { result: "Digital health platform active users", progress: 1.2, target: 3.0, unit: "m" },
          { result: "Phygital service touchpoints", progress: 350, target: 600, unit: "locations" }
        ],
        owner: "Sergio Pedranzini",
        dueDate: "Q4 2027"
      },
      {
        objective: "Achieve NPS >75 for proprietary health network",
        keyResults: [
          { result: "NPS for SiSalute network", progress: 72, target: 75, unit: "score" },
          { result: "Santagostino patient satisfaction", progress: 78, target: 85, unit: "%" },
          { result: "Claims resolution time", progress: 5, target: 3, unit: "days" }
        ],
        owner: "Sergio Pedranzini",
        dueDate: "Q2 2027"
      }
    ],
    potentialProjects: [
      {
        id: "health-phygital",
        name: "Phygital Health Offering Platform",
        description: "Integrated physical-digital health platform combining telemedicine, in-person care, and insurance coverage with modular product design",
        expectedROI: "€180m new health premium",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "Phygital health model showing 35% higher retention vs traditional health insurance — accelerate rollout",
        dependencies: [
          { projectId: "health-sisalute", projectName: "SiSalute-Santagostino Integration", type: "blocked-by", health: "yellow", description: "Requires unified health services platform" }
        ]
      },
      {
        id: "health-sisalute",
        name: "SiSalute-Santagostino Integration",
        description: "Integrate SiSalute corporate welfare platform with Santagostino healthcare clinics for seamless patient-to-policyholder journey",
        expectedROI: "€55m operational synergy",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "Integration enables cross-selling to 2.5m SiSalute corporate welfare users — high conversion potential",
        dependencies: [
          { projectId: "health-virtual-care", projectName: "Virtual Care & Care Manager", type: "related", health: "green", description: "Virtual care extends Santagostino reach digitally" }
        ]
      },
      {
        id: "health-virtual-care",
        name: "Virtual Care & Care Manager",
        description: "AI-powered virtual care platform with personalized care management, triage, and prevention recommendations",
        expectedROI: "€40m healthcare cost optimization",
        priority: "medium",
        status: "proposed",
        aiRecommendation: "AI triage reducing unnecessary ER visits by 28% in pilot — ready for scale deployment",
        dependencies: [
          { projectId: "agency-crm", projectName: "Agency CRM Modernization", type: "related", health: "green", description: "CRM provides customer health profile data" }
        ]
      }
    ],
    risks: [
      { type: "Healthcare Cost Inflation", level: "high", description: "Rising healthcare costs and medical inflation impacting claims ratios", mitigation: "Proprietary healthcare network cost controls and preventive care programs" },
      { type: "Digital Adoption", level: "medium", description: "Digital adoption barriers among older customer segments", mitigation: "Phygital approach maintaining physical touchpoints alongside digital channels" }
    ]
  },
  {
    id: "life",
    name: "Life Insurance",
    abbreviation: "Life",
    ceo: "Carlo Cimbri",
    profit2023: 195,
    profit2024: 220,
    changePercent: 12.8,
    description: "Life insurance, savings, and pension products. 9M25: Life GWP €5,862m, shifting to capital-light unit-linked and protection products per Strategic Plan. Distributed through agency and BPER bancassurance channels.",
    color: "#1565C0",
    kpis: [
      { name: "Life GWP (9M25)", value2023: 5200, value2024: 5650, target2025: 6100, unit: "€m", trend: "up", status: "on-track" },
      { name: "Capital-Light Mix", value2023: 32, value2024: 38, target2025: 45, unit: "%", trend: "up", status: "on-track" },
      { name: "Solvency II Ratio", value2023: 218, value2024: 222, target2025: 220, unit: "%", trend: "stable", status: "on-track" },
      { name: "New Business Value", value2023: 600, value2024: 750, target2025: 1000, unit: "€m", trend: "up", status: "on-track" },
      { name: "Protection Mix", value2023: 25, value2024: 28, target2025: 35, unit: "%", trend: "up", status: "at-risk" },
      { name: "Unit-Linked Share", value2023: 30, value2024: 35, target2025: 40, unit: "%", trend: "up", status: "on-track" }
    ],
    okrs: [
      {
        objective: "Grow Life New Business Value to €1.0bn by 2027",
        keyResults: [
          { result: "New Business Value growth", progress: 0.75, target: 1.0, unit: "€bn" },
          { result: "Unit-linked product share of new sales", progress: 35, target: 45, unit: "%" },
          { result: "Protection product penetration", progress: 28, target: 35, unit: "%" }
        ],
        owner: "Sergio Pedranzini",
        dueDate: "Q4 2027"
      },
      {
        objective: "Shift portfolio toward capital-light products",
        keyResults: [
          { result: "Capital-light products as % of new business", progress: 40, target: 60, unit: "%" },
          { result: "Solvency II capital release", progress: 120, target: 200, unit: "€m" },
          { result: "Average guarantee rate reduction", progress: 1.2, target: 0.8, unit: "%" }
        ],
        owner: "Sergio Pedranzini",
        dueDate: "Q4 2027"
      }
    ],
    potentialProjects: [
      {
        id: "life-capital-light",
        name: "Capital-Light Product Suite",
        description: "Design and launch new generation of unit-linked, hybrid, and protection-focused life products with reduced capital requirements",
        expectedROI: "€200m Solvency II capital release",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "Capital-light products generating 40% higher NBV margin vs traditional guaranteed — accelerate product migration",
        dependencies: [
          { projectId: "life-bancassurance", projectName: "Bancassurance Life Offering Enhancement", type: "related", health: "green", description: "New products distributed via bancassurance channel" }
        ]
      },
      {
        id: "life-bancassurance",
        name: "Bancassurance Life Offering Enhancement",
        description: "Redesign life product range for bancassurance channel with digital onboarding, simplified underwriting, and modular coverage",
        expectedROI: "€150m incremental premium",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "Bancassurance life sales growing at 18% YoY — enhanced product suite can accelerate to 25%",
        dependencies: [
          { projectId: "banca-uniport", projectName: "Uniport Bancassurance Platform", type: "blocked-by", health: "yellow", description: "Requires Uniport platform for digital distribution" }
        ]
      },
      {
        id: "life-protection-bundling",
        name: "Protection Bundling Platform",
        description: "Cross-sell engine bundling life protection with health, motor, and property coverage for holistic family protection packages",
        expectedROI: "€75m cross-sell revenue",
        priority: "medium",
        status: "proposed",
        aiRecommendation: "Bundled protection packages showing 2.3x higher customer lifetime value — prioritize platform development",
        dependencies: [
          { projectId: "health-phygital", projectName: "Phygital Health Offering Platform", type: "related", health: "green", description: "Health products integrated into protection bundles" },
          { projectId: "agency-specialist", projectName: "Insurance Family Specialist Program", type: "related", health: "green", description: "Specialists drive protection bundle adoption" }
        ]
      }
    ],
    risks: [
      { type: "Interest Rate", level: "medium", description: "Interest rate environment impacting guaranteed product economics and investment returns", mitigation: "Accelerated shift to unit-linked and capital-light products with reduced guarantee exposure" },
      { type: "Competitive Pressure", level: "medium", description: "Competitor bancassurance pressure from major banking groups", mitigation: "Differentiated product innovation and proprietary distribution partnerships" }
    ]
  },
  {
    id: "agency-network",
    name: "Agency Network",
    abbreviation: "Agency",
    ceo: "Giacomo Campora",
    profit2023: 52,
    profit2024: 61,
    changePercent: 17.3,
    description: "Italy's largest exclusive agency network: 2,400+ agencies, 1,800 Insurance Family Specialists. 9M25: Driving Non-Life premium growth via CRM modernization, specialist cross-sell, and digital enablement.",
    color: "#E65100",
    kpis: [
      { name: "Active Agencies", value2023: 2380, value2024: 2420, target2025: 2450, unit: "agencies", trend: "stable", status: "on-track" },
      { name: "Insurance Specialists", value2023: 1400, value2024: 1600, target2025: 1800, unit: "specialists", trend: "up", status: "on-track" },
      { name: "Policies per Household", value2023: 2.1, value2024: 2.3, target2025: 2.8, unit: "policies", trend: "up", status: "at-risk" },
      { name: "Agent NPS", value2023: 42, value2024: 48, target2025: 55, unit: "score", trend: "up", status: "on-track" },
      { name: "CRM Adoption Rate", value2023: 40, value2024: 58, target2025: 85, unit: "%", trend: "up", status: "at-risk" },
      { name: "Digital Quotation Rate", value2023: 45, value2024: 62, target2025: 85, unit: "%", trend: "up", status: "on-track" }
    ],
    okrs: [
      {
        objective: "Grow agency Non-Life premium to €8.3bn (+3.9% CAGR)",
        keyResults: [
          { result: "Non-Life premium through agency channel", progress: 7.4, target: 8.3, unit: "€bn" },
          { result: "Premium per agent growth", progress: 2.0, target: 2.2, unit: "€m" },
          { result: "Multi-product policy ratio", progress: 1.8, target: 2.5, unit: "products/customer" }
        ],
        owner: "Claudio Sposito",
        dueDate: "Q4 2027"
      },
      {
        objective: "Deploy advanced CRM to 100% of network",
        keyResults: [
          { result: "CRM deployment across network", progress: 70, target: 100, unit: "%" },
          { result: "Agent digital engagement score", progress: 65, target: 90, unit: "%" },
          { result: "Lead conversion improvement", progress: 12, target: 25, unit: "%" }
        ],
        owner: "Claudio Sposito",
        dueDate: "Q2 2027"
      }
    ],
    potentialProjects: [
      {
        id: "agency-crm",
        name: "Agency CRM Modernization",
        description: "Deploy next-generation CRM platform with AI-driven lead scoring, customer lifecycle management, and real-time portfolio analytics for all 3,700+ agents",
        expectedROI: "€90m productivity improvement",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "Pilot agents with new CRM showing 22% higher conversion rates — accelerate full network deployment",
        dependencies: [
          { projectId: "agency-sales-tool", projectName: "Sales Capacity Allocation Tool", type: "related", health: "green", description: "Sales tool integrates with CRM for capacity planning" }
        ]
      },
      {
        id: "agency-specialist",
        name: "Insurance Family Specialist Program",
        description: "Train and deploy 1,800 insurance family specialists across the agency network for comprehensive protection advisory and cross-selling",
        expectedROI: "€110m cross-sell premium",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "Family specialists achieving 2.5x cross-sell ratio vs generalist agents — expand program rapidly",
        dependencies: [
          { projectId: "life-protection-bundling", projectName: "Protection Bundling Platform", type: "related", health: "green", description: "Bundled products enable specialist cross-selling" },
          { projectId: "agency-crm", projectName: "Agency CRM Modernization", type: "blocked-by", health: "green", description: "CRM provides customer insights for specialist advisory" }
        ]
      },
      {
        id: "agency-sales-tool",
        name: "Sales Capacity Allocation Tool",
        description: "AI-powered sales capacity optimization tool allocating agent effort across product lines, customer segments, and geographic territories",
        expectedROI: "€35m efficiency gain",
        priority: "medium",
        status: "proposed",
        aiRecommendation: "ML-based allocation models showing 18% improvement in premium per agent-hour in simulation",
        dependencies: [
          { projectId: "agency-crm", projectName: "Agency CRM Modernization", type: "blocked-by", health: "green", description: "Requires CRM data for capacity modeling" }
        ]
      }
    ],
    risks: [
      { type: "Agent Demographics", level: "medium", description: "Agent retirement demographics creating network capacity risk in certain regions", mitigation: "Accelerated recruitment program and specialist training pipeline" },
      { type: "Channel Competition", level: "medium", description: "Digital channel competition from insurtech and direct-to-consumer models", mitigation: "Digital tool enablement and phygital service model for agency differentiation" }
    ]
  },
  {
    id: "bancassurance",
    name: "Bancassurance",
    abbreviation: "Banca",
    ceo: "Isabella Fumagalli",
    profit2023: 120,
    profit2024: 142,
    changePercent: 18.3,
    description: "Insurance distribution through BPER Banca and banking partners. 9M25: Bancassurance GWP €1,720m (annualized). Uniport platform enabling 10,000+ bank advisors. Target: double Non-Life to €1.0bn by 2027.",
    color: "#424242",
    kpis: [
      { name: "Bancassurance GWP (9M25 ann.)", value2023: 1450, value2024: 1720, target2025: 2100, unit: "€m", trend: "up", status: "on-track" },
      { name: "Non-Life Bank GWP", value2023: 480, value2024: 620, target2025: 800, unit: "€m", trend: "up", status: "on-track" },
      { name: "Active Bank Advisors", value2023: 4200, value2024: 6800, target2025: 10000, unit: "advisors", trend: "up", status: "at-risk" },
      { name: "Uniport Platform Adoption", value2023: 0, value2024: 40, target2025: 90, unit: "%", trend: "up", status: "at-risk" },
      { name: "BPER Branch Activation", value2023: 0, value2024: 280, target2025: 1500, unit: "branches", trend: "up", status: "at-risk" }
    ],
    okrs: [
      {
        objective: "Double Non-Life bancassurance premium to €1.0bn by 2027 (+24% CAGR)",
        keyResults: [
          { result: "Non-Life bancassurance premium", progress: 0.5, target: 1.0, unit: "€bn" },
          { result: "Uniport platform deployment", progress: 40, target: 90, unit: "%" },
          { result: "BPER Non-Life cross-sell ratio", progress: 8, target: 20, unit: "%" }
        ],
        owner: "Claudio Sposito",
        dueDate: "Q4 2027"
      }
    ],
    potentialProjects: [
      {
        id: "banca-uniport",
        name: "Uniport Bancassurance Platform",
        description: "Digital bancassurance platform enabling seamless insurance product distribution through banking channels with embedded underwriting and instant policy issuance",
        expectedROI: "€250m incremental premium",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "Uniport at 40% adoption — banks with full deployment showing 3x Non-Life conversion vs legacy systems",
        dependencies: [
          { projectId: "nonmotor-product-design", projectName: "Product Design Engineering Platform", type: "related", health: "green", description: "Product catalog feeds into Uniport distribution" },
          { projectId: "life-bancassurance", projectName: "Bancassurance Life Offering Enhancement", type: "related", health: "yellow", description: "Life products distributed through same platform" }
        ]
      },
      {
        id: "banca-bper-crosssell",
        name: "BPER Non-Life Cross-Sell Program",
        description: "Targeted cross-sell program leveraging BPER banking customer data to identify and convert Non-Life insurance opportunities",
        expectedROI: "€130m new premium from BPER network",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "BPER customer base of 5m+ with only 8% Non-Life penetration — massive untapped opportunity",
        dependencies: [
          { projectId: "banca-uniport", projectName: "Uniport Bancassurance Platform", type: "blocked-by", health: "yellow", description: "Requires Uniport for digital Non-Life distribution" }
        ]
      }
    ],
    risks: [
      { type: "Partner Relationship", level: "medium", description: "Bank partner relationship changes and potential consolidation in Italian banking sector", mitigation: "Long-term partnership agreements and multi-bank diversification strategy" },
      { type: "Regulatory Capital", level: "low", description: "Regulatory capital requirements for bancassurance distribution models", mitigation: "Capital-light product design and Solvency II optimization" }
    ]
  },
  {
    id: "corporate",
    name: "Corporate & Holding",
    abbreviation: "Corp",
    ceo: "Carlo Cimbri",
    profit2023: 78,
    profit2024: 85,
    changePercent: 9.0,
    description: "Group-level functions: IT transformation, IFRS17/Solvency II compliance, DORA digital operational resilience, enterprise data platform, and AI/ML center of excellence. 9M25: €170m+ tech investment, 170,000 training hours in digital/AI.",
    color: "#6B7280",
    kpis: [
      { name: "IT Spend Ratio", value2023: 4.2, value2024: 4.5, target2025: 4.8, unit: "%", trend: "up", status: "on-track" },
      { name: "Digital Adoption Rate", value2023: 42, value2024: 56, target2025: 70, unit: "%", trend: "up", status: "on-track" },
      { name: "DORA Compliance", value2023: 35, value2024: 62, target2025: 100, unit: "%", trend: "up", status: "at-risk" },
      { name: "IFRS17 Reporting", value2023: 60, value2024: 85, target2025: 100, unit: "%", trend: "up", status: "on-track" },
      { name: "Data Platform Coverage", value2023: 30, value2024: 55, target2025: 80, unit: "%", trend: "up", status: "on-track" },
      { name: "AI Models in Production", value2023: 8, value2024: 15, target2025: 25, unit: "models", trend: "up", status: "on-track" }
    ],
    okrs: [
      {
        objective: "Complete DORA and IFRS17 regulatory compliance",
        keyResults: [
          { result: "DORA compliance score", progress: 62, target: 100, unit: "%" },
          { result: "IFRS17 automated reporting", progress: 85, target: 100, unit: "%" },
          { result: "Enterprise data platform coverage", progress: 55, target: 80, unit: "%" }
        ],
        owner: "Carlo Cimbri",
        dueDate: "Q4 2025"
      },
      {
        objective: "Scale AI/ML across enterprise operations",
        keyResults: [
          { result: "AI models deployed to production", progress: 15, target: 25, unit: "models" },
          { result: "Staff trained in digital/AI skills", progress: 12000, target: 16000, unit: "staff" },
          { result: "Process automation coverage", progress: 45, target: 70, unit: "%" }
        ],
        owner: "CTO",
        dueDate: "Q4 2027"
      }
    ],
    potentialProjects: [
      {
        id: "corp-dora",
        name: "DORA Compliance Program",
        description: "Full implementation of Digital Operational Resilience Act requirements including ICT risk management, incident reporting, and third-party risk oversight",
        expectedROI: "Regulatory compliance — avoidance of IVASS sanctions",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "DORA deadline Jan 2025 — current compliance at 62%, critical path items require immediate acceleration"
      },
      {
        id: "corp-data-platform",
        name: "Enterprise Data Platform",
        description: "Unified data lake and analytics platform connecting all divisions, enabling AI/ML at scale, real-time portfolio analytics, and regulatory reporting",
        expectedROI: "€40m operational efficiency + enabling AI/ML value creation",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "Data platform enabling 15+ AI models — each model averaging €3-5m annual value. Critical infrastructure investment."
      },
      {
        id: "corp-ai-coe",
        name: "AI/ML Center of Excellence",
        description: "Enterprise AI capability with model governance, MLOps platform, and generative AI deployment across underwriting, claims, and customer engagement",
        expectedROI: "€80m AI-driven efficiency gains across Group",
        priority: "high",
        status: "in-progress",
        aiRecommendation: "GenAI pilots showing 60% time reduction in underwriting — ready for enterprise-wide deployment"
      }
    ],
    risks: [
      { type: "Regulatory Deadline", level: "high", description: "DORA compliance deadline with extensive ICT risk requirements across all Group entities", mitigation: "Dedicated DORA program with third-party audit support and phased implementation" },
      { type: "Technology Complexity", level: "medium", description: "Legacy system modernization across multiple Group entities and platforms", mitigation: "Incremental modernization with strangler fig pattern and cloud migration" },
      { type: "Talent Acquisition", level: "medium", description: "Competition for data science and AI engineering talent in Italian market", mitigation: "University partnerships, remote work policies, and internal training academy" }
    ]
  }
];

// Legacy export for backward compatibility
export const divisions = segments;

// ============================================================================
// CLIMATE & SUSTAINABILITY DATA - From Unipol Sustainability Report 2024
// ============================================================================

export const climateData = {
  headline: {
    operationalFootprintReduction: { value: 63, unit: "%", baseYear: 2019, description: "Scope 1&2 emissions reduction target by 2030" },
    customersServed: { value: 16.9, unit: "m customers", description: "Total customers served across Group" },
    cleanEnergyInvestment: { value: 600, unit: "€m+", description: "Capital allocated for Nat Cat SCR mandatory enterprise coverage" },
    financedEmissionsReduction: { value: 50, baseYear: 2019, description: "Scope 3 emissions reduction target by 2030" },
    transitionFinance: { value: 40, description: "Products with environmental/social impact (%)" },
    netZeroTargetYear: 2030,
    sbtiValidated: true,
    source: "Unipol Assicurazioni Sustainability Report 2024"
  },

  sasb: {
    scope1: { value: 12500, unit: "tCO2e", description: "Direct greenhouse gas emissions from operations" },
    scope2: { value: 8200, unit: "tCO2e", description: "Indirect emissions from purchased energy" },
    scope3: { value: 4500000, unit: "tCO2e", description: "Investment portfolio and value chain emissions" },
    co2IntensityRate: { value: 1.3, unit: "tCO2e/employee", description: "CO2 intensity per employee" },
    methaneEmissions: { value: 0, unit: "tCO2e", description: "Not applicable - insurance operations" },
    totalGHG: { value: 4520700, unit: "tCO2e", description: "Total Scope 1+2+3" },
    source: "Unipol Assicurazioni Sustainability Report 2024"
  },

  operational: {
    totalFootprint2024: { value: 20700, unit: "tCO2e", description: "Total Scope 1+2 operational emissions" },
    largestContributor: "Building energy consumption and corporate fleet",
    scope1And2Reduction: { value: 63, unit: "%", vsYear: 2019, description: "Reduction target by 2030" },
    smartGridAssets: { value: 10000000, unit: "telematics devices", changeFrom2023: 12, changeUnit: "%" },
    digitalInfrastructure: { value: 2.4, unit: "MW", description: "Solar panels on owned buildings" },
    batteryStorage: { value: 0, unit: "MW", description: "Not applicable - insurance operations" },
    automaticMeterReaders: { value: 10000000, changeFrom2023: 12 },
    viztaPlatformAssets: { value: 16900000, description: "Customers served across insurance ecosystem" },
    iesProjects: { count: 40, description: "Products with environmental/social impact (%)" },
    agencyDigitalAdoption: { value: 85, unit: "%", description: "Digital tool adoption across agency network" },
    source: "Unipol Assicurazioni Sustainability Report 2024"
  },

  gridReliability: {
    saidi: { value: 72, unit: "NPS score", description: "Net Promoter Score across health services" },
    saifi: { value: 16, unit: "m services", description: "Healthcare services delivered (2025-2027 target)" },
    transmissionReliability: { value: 99.5, unit: "%", description: "Digital platform uptime" },
    restorationTime: { value: 3.2, unit: "days", description: "Average claims settlement time" },
    source: "Unipol Assicurazioni Operational Report 2024"
  },

  targets: {
    carbonIntensityReduction: { target: 63, unit: "%", by: 2030, baseYear: 2019, progress: 42 },
    sustainableOperations: { target: 100, unit: "%", by: 2030, progress: 72, description: "Renewable energy for owned buildings" },
    realZeroOperations: { by: 2030, description: "Net zero Scope 1&2 emissions" },
    portfolioTemperature: { current: 2.1, target: 1.5, unit: "°C", description: "Investment portfolio temperature alignment" },
    scope3OccupierReduction: { progress: 30, target: 50, by: 2030, baseYear: 2019 },
    supplierEngagement: { progress: 55, target: 80, by: 2027, description: "Suppliers with sustainability commitments" },
    source: "Unipol Assicurazioni Sustainability Report 2024"
  },

  cleanEnergy: {
    ownedPropertyEnergy: { value: 2.4, unit: "MW", description: "Solar installations on owned properties" },
    windCapacity: { value: 0, unit: "MW", description: "Not applicable" },
    solarOnBuildings: { value: 2.4, unit: "MW", description: "Solar panels on owned buildings" },
    batteryStorage: { value: 0, unit: "MW", description: "Not applicable" },
    trainingHours: { description: "170,000 training hours in tech/digital/AI across Group", installed: "170,000 hours" },
    hydrogenProjects: { projects: 0, description: "Focus on insurance sustainability, not energy production" },
    renewableEnergySourced: { value: 72, unit: "%", description: "Renewable energy sourced for operations" },
    source: "Unipol Assicurazioni Sustainability Report 2024"
  },

  workforce: {
    totalEmployees: { value: 16000, description: "Total workforce across Group" },
    womenPercentage: { value: 48, unit: "%", description: "Female representation" },
    minoritiesPercentage: { value: 0, unit: "%", description: "Not separately reported - Italian regulatory framework" },
    trir: { value: 0.15, description: "Total Recordable Incident Rate" },
    ltir: { value: 0.02, description: "Lost Time Incident Rate" },
    fatalities: { value: 0, description: "Workplace fatalities in 2024" },
    trainingHours: { value: 170000, unit: "hours total in tech/digital/AI", description: "Training hours in technology, digital, and AI" },
    source: "Unipol Assicurazioni Sustainability Report 2024"
  },

  context: {
    warmestYearOnRecord: 2024,
    temperatureBreached: { value: 1.5, unit: "°C", description: "First calendar year to breach 1.5°C" },
    probabilityOf1_5Breach: { timeframe: "2030s", likelihood: "highly likely" },
    worstCaseWarming: { value: 3.1, unit: "°C", description: "Temperature increase on current trajectory" },
    source: "IPCC Climate Report 2024"
  },

  nature: {
    landConservation: { value: 400, unit: "new hires", description: "New tech/digital/data science hires planned" },
    wildlifeSafePrograms: false,
    manateeProtection: { projects: 0, description: "Not applicable - Italian insurance operations" },
    waterRecycled: { value: 65, unit: "%", description: "Water recycled/reused in office operations" },
    hazardousWasteRecycled: { value: 88, unit: "%", description: "Waste recycled from office operations" },
    source: "Unipol Assicurazioni Environmental Report 2024"
  },

  housing: {
    smartMeterProgress: { current: 60, target: 70, description: "Telematics penetration in motor portfolio" },
    gridHardening: { current: 40, target: 90, description: "Uniport bancassurance platform adoption" },
    solarRooftop: { current: 50, target: 65, description: "Digital health engagement rate" }
  }
};

// ============================================================================
// RISK MANAGEMENT DATA - From Unipol Risk Management Framework 2024
// ============================================================================

export const riskData = {
  overview: {
    largestExposures: ["Underwriting", "Market", "Operational"],
    measurementBasis: "Solvency II Own Funds and SCR",
    cro: "Maurizio Castellina",
    philosophy: "Our risk management approach balances underwriting discipline with growth ambitions while maintaining robust solvency ratios and protecting policyholder interests",
    source: "Unipol Assicurazioni Risk Management Framework 2024"
  },

  threeLines: [
    {
      line: 1,
      name: "Business Segments",
      role: "Operational risk ownership within insurance business lines",
      accountable: "Managing day-to-day underwriting, claims, and distribution risks (Motor, Non-Motor, Health, Life, Agency, Bancassurance)"
    },
    {
      line: 2,
      name: "Risk Management, Compliance & Actuarial",
      role: "Independent oversight of enterprise risks and regulatory compliance",
      accountable: "IVASS compliance, Solvency II reporting, actuarial validation, and anti-money laundering oversight"
    },
    {
      line: 3,
      name: "Internal Audit",
      role: "Independent assurance and validation",
      accountable: "Effectiveness of risk management framework, internal controls, and regulatory compliance"
    }
  ],

  categories: [
    {
      id: "underwriting",
      name: "Underwriting Risk",
      subtitle: "Insurance and reserving",
      icon: "Shield",
      color: "#C50B30",
      subRisks: [
        {
          name: "Nat Cat claims exposure",
          description: "Increasing frequency and severity of natural catastrophe events (floods, hail, earthquakes) across Italian territory. SCR Nat Cat at €600m+ with mandatory enterprise coverage creating new exposures.",
          severity: "high",
          trend: "worsening"
        },
        {
          name: "Motor loss ratio volatility",
          description: "MTPL combined ratio management with Motor CoR currently at 100%, targeting 95% by 2027. Claims inflation and bodily injury severity trends require continuous pricing calibration.",
          severity: "high",
          trend: "improving"
        },
        {
          name: "Health claims cost inflation",
          description: "Rising healthcare costs impacting health insurance profitability. Medical inflation exceeding general CPI requires active network management and prevention-based approaches.",
          severity: "medium",
          trend: "worsening"
        },
        {
          name: "Life guarantee exposure",
          description: "Legacy guaranteed life products with above-market guarantees creating reinvestment risk. Strategic shift to unit-linked and capital-light products underway.",
          severity: "medium",
          trend: "improving"
        }
      ]
    },
    {
      id: "regulatory",
      name: "Regulatory Risk",
      subtitle: "Compliance and policy",
      icon: "TrendingUp",
      color: "#007FAA",
      subRisks: [
        {
          name: "IVASS regulatory changes",
          description: "IVASS regulatory developments on MTPL pricing transparency, minimum coverage standards, and conduct of business requirements impacting product design and distribution.",
          severity: "high",
          trend: "stable"
        },
        {
          name: "Solvency II evolution",
          description: "Solvency II 2020 review introducing changes to long-term guarantee measures, interest rate risk modules, and proportionality requirements.",
          severity: "medium",
          trend: "stable"
        },
        {
          name: "EIOPA guidelines",
          description: "European insurance supervisory convergence measures on ORSA, value for money, sustainable finance disclosure, and digital operational resilience (DORA).",
          severity: "medium",
          trend: "stable"
        },
        {
          name: "Mandatory Nat Cat coverage",
          description: "New Italian mandatory enterprise Nat Cat coverage legislation creating both opportunities (€600m+ SCR) and compliance challenges for product design and pricing.",
          severity: "high",
          trend: "volatile"
        }
      ]
    },
    {
      id: "market",
      name: "Market Risk",
      subtitle: "Financial and investment exposure",
      icon: "CreditCard",
      color: "#f59e0b",
      subRisks: [
        {
          name: "Interest rate sensitivity",
          description: "€80bn+ AUM sensitivity to interest rate movements impacting investment returns and life product guarantees. Duration gap management critical for Solvency II ratio.",
          severity: "high",
          trend: "volatile"
        },
        {
          name: "Italian sovereign spread",
          description: "Significant Italian government bond holdings creating BTP-Bund spread sensitivity. Spread widening impacts Solvency II own funds and balance sheet valuation.",
          severity: "high",
          trend: "stable"
        },
        {
          name: "Equity market exposure",
          description: "Unit-linked and multi-asset fund performance impacting management fee income and customer satisfaction. Market volatility affects new business volumes.",
          severity: "medium",
          trend: "stable"
        },
        {
          name: "Real estate valuation",
          description: "Property investment portfolio exposed to Italian commercial real estate market dynamics. Valuation adjustments impacting own funds.",
          severity: "medium",
          trend: "improving"
        }
      ]
    },
    {
      id: "climate",
      name: "Climate & ESG Risk",
      subtitle: "Physical and transition exposure",
      icon: "Droplets",
      color: "#10b981",
      subRisks: [
        {
          name: "Physical climate impacts on underwriting",
          description: "Increasing climate-related claims from floods, hailstorms, and extreme weather events. Italian territory particularly exposed to hydrogeological risk and heat waves.",
          severity: "high",
          trend: "worsening"
        },
        {
          name: "Transition risk in investment portfolio",
          description: "Carbon-intensive assets in investment portfolio facing stranded asset risk. Portfolio temperature alignment at 2.1°C vs 1.5°C Paris target.",
          severity: "medium",
          trend: "improving"
        },
        {
          name: "Sustainability disclosure requirements",
          description: "CSRD, EU Taxonomy, and SFDR reporting requirements creating compliance complexity and operational burden across Group entities.",
          severity: "medium",
          trend: "worsening"
        }
      ]
    },
    {
      id: "technology-cyber",
      name: "Technology & Cyber Risk",
      subtitle: "Digital and security threats",
      icon: "AlertTriangle",
      color: "#6366f1",
      subRisks: [
        {
          name: "Cybersecurity threats",
          description: "Insurance sector increasingly targeted by cyber attacks. Customer data protection, GDPR compliance, and DORA digital operational resilience requirements.",
          severity: "high",
          trend: "worsening"
        },
        {
          name: "Digital transformation execution",
          description: "Complex multi-platform digital transformation across Uniport, agency CRM, and health platforms. Integration risks and legacy system dependencies.",
          severity: "medium",
          trend: "stable"
        },
        {
          name: "AI/ML model risk",
          description: "Growing reliance on AI/ML for pricing, claims, and underwriting creates model risk. Regulatory scrutiny on algorithmic fairness and explainability.",
          severity: "medium",
          trend: "worsening"
        },
        {
          name: "Data privacy and GDPR",
          description: "16.9 million customer records requiring robust data protection. Telematics and health data creating enhanced privacy obligations under GDPR and sector-specific rules.",
          severity: "medium",
          trend: "stable"
        }
      ]
    }
  ],

  emergingRisks: {
    dashboard: true,
    description: "Captures views and inputs from across Unipol Assicurazioni to monitor likelihood of emerging risks on enterprise strategy",
    keyEmergingRisks: [
      { name: "AI Regulatory Framework", impact: "high", probability: "high", horizon: "1-3 years" },
      { name: "Mandatory Nat Cat Coverage Implementation", impact: "high", probability: "high", horizon: "1-2 years" },
      { name: "Climate-Driven Claims Escalation", impact: "high", probability: "high", horizon: "1-5 years" },
      { name: "Healthcare System Pressure", impact: "high", probability: "medium", horizon: "2-5 years" },
      { name: "Insurtech Disruption", impact: "medium", probability: "medium", horizon: "2-5 years" }
    ],
    source: "Unipol Assicurazioni Risk Management Report 2024, p.2"
  },

  climateRiskCategories: [
    {
      type: "Transition Risk",
      description: "Impacts on investment portfolio valuation and underwriting economics from transitioning towards a low-carbon economy",
      examples: ["Stranded assets in portfolio", "Carbon-intensive industry exposure", "Green technology shifts"]
    },
    {
      type: "Physical Risk",
      description: "Impacts on insurance liabilities from more frequent/severe weather events and longer-term climate shifts across Italian territory",
      examples: ["Flood claims", "Hailstorm damage", "Heat wave impacts", "Hydrogeological risk"]
    },
    {
      type: "Liability Risk",
      description: "Exposure to regulatory censure, litigation risks, or adverse customer/stakeholder perception on ESG commitments",
      examples: ["Greenwashing claims", "ESG disclosure failures", "Conduct of business risks"]
    }
  ],

  source: "Unipol Assicurazioni Risk Management Report 2024"
};

// ============================================================================
// AI-DRIVEN ALERTS AND INSIGHTS
// These simulate what an AI system would generate from the real data above
// ============================================================================

export type AlertSeverity = "critical" | "warning" | "info" | "success";
export type AlertType = "prediction" | "anomaly" | "threshold" | "recommendation" | "collaboration";

export interface AIAlert {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  description: string;
  metric: string;
  value: string;
  prediction: string;
  recommendation: string;
  targetPersona: string;
  division: string;
  timestamp: Date;
  confidence: number;
  source: string;
  actions: { label: string; type: "primary" | "secondary" }[];
  notifications: { label: string; recipient: string; channel: "email" | "teams" | "sms" }[];
}

export const aiAlerts: AIAlert[] = [
  {
    id: "alert-1",
    type: "prediction",
    severity: "warning",
    title: "Motor CoR 94.2% — Tracking Toward ~95% Target",
    description: "9M25 Motor Combined Ratio at 94.2%, close to the 2027 Strategic Plan target of ~95% (from 100.0% in 2024). Bodily injury severity accelerating at +4.9% YoY. Motor premium income target €4.9bn (+4.2% CAGR). Overall Non-Life CoR target 92.0%.",
    metric: "Motor Combined Ratio",
    value: "94.2% (9M25)",
    prediction: "Motor CoR tracking ahead of ~95% target. Group Non-Life CoR at 92.9% vs 92.0% target (-1.6pp improvement needed). Each 1pp CoR improvement = ~€50m profit uplift.",
    recommendation: "Accelerate Smart Move telematics rollout to remaining 30% of motor portfolio. Deploy ML pricing engine to all MTPL segments. Leverage 6bn Unibox journeys and 130+ pricing variables.",
    targetPersona: "Motor CEO - Enrico San Pietro",
    division: "Motor Insurance",
    timestamp: new Date(),
    confidence: 94,
    source: "9M25 Results + Actuarial Monitoring Dashboard",
    actions: [{ label: "Review ML Pricing", type: "primary" }, { label: "Claims Analysis", type: "secondary" }],
    notifications: [
      { label: "Send to CUO", recipient: "Chief Underwriting Officer", channel: "email" },
      { label: "Notify Actuarial", recipient: "Actuarial Team", channel: "teams" },
      { label: "Email Steering Committee", recipient: "Motor Steering Committee", channel: "email" }
    ]
  },
  {
    id: "alert-2",
    type: "prediction",
    severity: "warning",
    title: "Nat Cat Exposure — €2.8B Aggregate at Risk",
    description: "9M25 Non-Motor CoR at 92.9% but climate models show increasing flood/hail frequency in Po Valley and Northern Italy. DDL 1182 mandatory Nat Cat coverage creates both opportunity and concentration risk.",
    metric: "Nat Cat Exposure",
    value: "€650m SCR (9M25)",
    prediction: "Climate models project 25% more severe weather events in Northern Italy by 2028. Reinsurance costs likely +15% at next treaty renewal. Mandatory enterprise Nat Cat coverage = €3-5B new addressable market.",
    recommendation: "Commission urgent Nat Cat model recalibration with 2023 Emilia-Romagna flood data. Pre-negotiate reinsurance capacity. Launch parametric products for DDL 1182 compliance.",
    targetPersona: "CRO - Maurizio Castellina",
    division: "Non-Motor Insurance",
    timestamp: new Date(Date.now() - 1800000),
    confidence: 88,
    source: "9M25 Results + AI Climate Model + ANIA Weather Data",
    actions: [{ label: "Review Reinsurance", type: "primary" }, { label: "View Exposure Map", type: "secondary" }],
    notifications: [
      { label: "Alert CRO", recipient: "Maurizio Castellina", channel: "email" },
      { label: "Notify Reinsurance", recipient: "Reinsurance Team", channel: "teams" },
      { label: "Brief CEO", recipient: "Matteo Laterza", channel: "email" }
    ]
  },
  {
    id: "alert-3",
    type: "anomaly",
    severity: "warning",
    title: "Uniport Adoption 40% — BPER Ramp-Up Behind Plan",
    description: "9M25: Bancassurance digital platform at 40% vs 90% target. Only 280 of 1,500 BPER branches activated. Non-Life bank GWP €620m on €800m target. Change management gaps identified.",
    metric: "Uniport Adoption",
    value: "40% vs 90% target",
    prediction: "At current activation rate of 30 branches/month, full BPER rollout extends to Q3 2027 — 6 months behind plan. €180m Non-Life GWP at risk if not accelerated to 100 branches/month.",
    recommendation: "Deploy dedicated Uniport training squads to top-50 underperforming BPER branches. Launch gamification incentive. Simplify Non-Life product shelf UX based on branch feedback.",
    targetPersona: "Bancassurance CEO - Isabella Fumagalli",
    division: "Bancassurance",
    timestamp: new Date(Date.now() - 3600000),
    confidence: 86,
    source: "9M25 Results + Uniport Platform Analytics",
    actions: [{ label: "Deploy Training", type: "primary" }, { label: "View Branch Data", type: "secondary" }],
    notifications: [
      { label: "Send to BPER", recipient: "BPER Partnership Team", channel: "email" },
      { label: "Notify Change Mgmt", recipient: "Change Management Office", channel: "teams" },
      { label: "Escalate to CEO", recipient: "Matteo Laterza", channel: "email" }
    ]
  },
  {
    id: "alert-4",
    type: "recommendation",
    severity: "success",
    title: "Health Ecosystem Exceeding Growth — €785m GWP",
    description: "9M25: Health GWP growing +15.3% YoY to €785m (annualized). UniSalute digital health users showing 22% lower claims costs. 2.5m SiSalute welfare users with only 12% health insurance penetration.",
    metric: "Health GWP Growth",
    value: "€785m (+15.3% YoY)",
    prediction: "Phygital health model scaling faster than plan. If SiSalute-Santagostino integration completed by Q2 2026, health GWP could reach €1.1B by 2027 — exceeding €900m target by 22%.",
    recommendation: "Accelerate SiSalute-Santagostino integration. Launch targeted health insurance campaigns to 2.5m corporate welfare users. Expand provider network to 8,000.",
    targetPersona: "Health CEO - Roberto Giay",
    division: "Health Insurance",
    timestamp: new Date(Date.now() - 5400000),
    confidence: 91,
    source: "9M25 Results + UniSalute CRM Analytics",
    actions: [{ label: "Launch Campaign", type: "primary" }, { label: "View Segments", type: "secondary" }],
    notifications: [
      { label: "Send to Health CEO", recipient: "Roberto Giay", channel: "email" },
      { label: "Notify Marketing", recipient: "Marketing Team", channel: "teams" },
      { label: "Brief Board", recipient: "Board of Directors", channel: "email" }
    ]
  },
  {
    id: "alert-5",
    type: "prediction",
    severity: "info",
    title: "Family Specialists Driving 2.5x Cross-Sell",
    description: "9M25: 1,600 Insurance Family Specialists achieving 2.5x cross-sell ratio vs generalist agents. Policies per household up from 2.1 to 2.3. CRM adoption at 58% — below 85% target.",
    metric: "Specialist Performance",
    value: "2.5x cross-sell ratio",
    prediction: "Full specialist program (1,800) + CRM rollout could lift policies/household to 2.8 by 2026. Each 0.1 increase = ~€30m incremental premium. CRM adoption below 85% target risks limiting upside.",
    recommendation: "Accelerate specialist recruitment to 1,800. Launch agency CRM champion program to boost adoption from 58% to 80%+. Deploy mobile-first CRM for field agents.",
    targetPersona: "Agency CEO - Giacomo Campora",
    division: "Agency Network",
    timestamp: new Date(Date.now() - 7200000),
    confidence: 89,
    source: "9M25 Results + Agency Performance Analytics",
    actions: [{ label: "Expand Program", type: "primary" }, { label: "View Metrics", type: "secondary" }],
    notifications: [
      { label: "Send to Agency CEO", recipient: "Giacomo Campora", channel: "email" },
      { label: "Notify HR/Training", recipient: "HR Training Team", channel: "teams" },
      { label: "Update Distribution Board", recipient: "Distribution Steering Committee", channel: "email" }
    ]
  },
  {
    id: "alert-6",
    type: "threshold",
    severity: "warning",
    title: "DORA Compliance at 62% — January Deadline Risk",
    description: "9M25: DORA compliance score at 62%, well below 100% requirement. ICT risk management framework gaps in third-party oversight and incident reporting. Multiple Group entities require remediation.",
    metric: "DORA Compliance",
    value: "62% vs 100% required",
    prediction: "At current remediation velocity, DORA compliance will reach ~85% by January deadline. Remaining 15% in ICT third-party and incident reporting could trigger IVASS supervisory action.",
    recommendation: "Engage external DORA compliance consultants for critical gap areas. Accelerate ICT third-party risk assessments. Deploy incident reporting automation.",
    targetPersona: "Chairman - Carlo Cimbri",
    division: "Corporate & Holding",
    timestamp: new Date(Date.now() - 10800000),
    confidence: 92,
    source: "9M25 Compliance Dashboard + IVASS Requirements",
    actions: [{ label: "View Gaps", type: "primary" }, { label: "Resource Plan", type: "secondary" }],
    notifications: [
      { label: "Alert Compliance", recipient: "Head of Compliance", channel: "email" },
      { label: "Notify CRO", recipient: "Maurizio Castellina", channel: "teams" },
      { label: "Escalate to Board", recipient: "Board Risk Committee", channel: "email" }
    ]
  },
  {
    id: "alert-7",
    type: "prediction",
    severity: "warning",
    title: "Solvency II 220% — Monitor BTP Spread Sensitivity",
    description: "9M25: Solvency II ratio at 220% (UnipolSai) / 265% (Group). Italian BTP-Bund spread at 130bps. Significant sovereign bond holdings create spread sensitivity on own funds.",
    metric: "Solvency II Ratio",
    value: "220% UnipolSai / 265% Group",
    prediction: "Each 50bps BTP spread widening reduces Solvency ratio by ~8-10pp. A 200bps spread scenario would bring ratio to ~195% — still above regulatory minimum but approaching internal limit of 180%.",
    recommendation: "Review BTP hedge ratio and duration management. Prepare contingent capital actions for stress scenarios. Monitor ECB policy and Italian fiscal dynamics.",
    targetPersona: "CFO - Luca Zaccherini",
    division: "Corporate & Holding",
    timestamp: new Date(Date.now() - 14400000),
    confidence: 85,
    source: "9M25 Results + ALM Analytics + Market Data",
    actions: [{ label: "Review ALM", type: "primary" }, { label: "Stress Test", type: "secondary" }],
    notifications: [
      { label: "Alert CFO", recipient: "Luca Zaccherini", channel: "email" },
      { label: "Notify Investment", recipient: "Investment Management", channel: "teams" },
      { label: "Brief Risk Committee", recipient: "Board Risk Committee", channel: "email" }
    ]
  },
  {
    id: "alert-8",
    type: "recommendation",
    severity: "success",
    title: "Life Capital-Light Shift Accelerating — 38% Mix",
    description: "9M25: Capital-light products (unit-linked + protection) now 38% of life mix, up from 32% in 2023. Life GWP €5,862m strong. New Business Value improving with higher-margin product shift.",
    metric: "Capital-Light Mix",
    value: "38% (target 45%)",
    prediction: "Capital-light mix on trajectory to reach 45% by FY2026, releasing ~€200m Solvency II capital. Each 1pp shift from guaranteed to unit-linked improves NBV margin by ~15bps.",
    recommendation: "Accelerate protection product bundling with motor/health. Launch PIR-compliant investment products via bancassurance. Target 50% capital-light mix by 2027.",
    targetPersona: "Life Insurance - Carlo Cimbri",
    division: "Life Insurance",
    timestamp: new Date(Date.now() - 18000000),
    confidence: 87,
    source: "9M25 Results + Product Analytics",
    actions: [{ label: "Product Roadmap", type: "primary" }, { label: "Capital Impact", type: "secondary" }],
    notifications: [
      { label: "Send to Product", recipient: "Life Product Team", channel: "email" },
      { label: "Notify CFO", recipient: "Luca Zaccherini", channel: "teams" },
      { label: "Update Investors", recipient: "Investor Relations", channel: "email" }
    ]
  }
];

// ============================================================================
// INDUSTRY BENCHMARKS - Italian Insurance Market Comparison
// ============================================================================

export const industryBenchmarks = {
  italianInsuranceMarket2024: {
    totalCapacity: 165,
    totalProjects: 320,
    competitors: [
      { name: "Unipol Assicurazioni", volume: 14.8, transactions: 85, share: 22.0, color: "#183A56" },
      { name: "Generali", volume: 28.5, transactions: 120, share: 32.5, color: "#334155" },
      { name: "Allianz Italia", volume: 8.2, transactions: 45, share: 12.0, color: "#f59e0b" },
      { name: "Intesa Sanpaolo Vita", volume: 12.4, transactions: 35, share: 10.5, color: "#6366f1" },
      { name: "Poste Vita", volume: 10.8, transactions: 25, share: 8.5, color: "#10b981" },
      { name: "Others", volume: 12.3, transactions: 10, share: 14.5, color: "#94a3b8" }
    ],
    source: "ANIA Italian Insurance Market Report 2024"
  },

  esgRatings2024: {
    competitors: [
      { name: "Unipol Assicurazioni", capacity: 14.8, esgRating: "A", sustainalytics: 80 },
      { name: "Generali", capacity: 28.5, esgRating: "AAA", sustainalytics: 88 },
      { name: "Allianz Italia", capacity: 8.2, esgRating: "AA", sustainalytics: 85 },
      { name: "Intesa Sanpaolo Vita", capacity: 12.4, esgRating: "A", sustainalytics: 75 },
      { name: "Poste Vita", capacity: 10.8, esgRating: "BBB", sustainalytics: 68 }
    ],
    source: "Company Reports, MSCI ESG Ratings 2024"
  },

  financialStrength2024: {
    competitors: [
      { name: "Unipol Assicurazioni", ratio: 220, color: "#183A56" },
      { name: "Generali", ratio: 210, color: "#f59e0b" },
      { name: "Allianz Italia", ratio: 235, color: "#6366f1" },
      { name: "Poste Vita", ratio: 195, color: "#10b981" }
    ],
    source: "Solvency II Ratio - Company Financial Reports 2024"
  }
};

// Types are already exported inline above
