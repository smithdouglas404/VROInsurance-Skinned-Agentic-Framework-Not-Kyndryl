// ============================================================================
// UNIPOL ASSICURAZIONI COMPREHENSIVE DATA - FROM OFFICIAL FILINGS
// Primary Sources:
//   - Unipol Assicurazioni 2025-2027 Strategic Plan
//   - Unipol Consolidated Interim Financial Report H1 2025
//   - Unipol Sustainability Report 2024
// ============================================================================

// Company Overview
export const lgCompanyOverview = {
  yearsOfHistory: 60,
  employees: 16000,
  adjustedOperatingProfit: { value: 2957, unit: "€m", year: 2024 },
  assetsUnderManagement: { value: 80, unit: "€bn" },
  proprietaryAssets: { value: 16.9, unit: "m customers" },
  fortune200: false,
  esgRatings: {
    sustainalytics: { percentile: 80, rating: "Low Risk" },
    msci: "A"
  },
  ceo: "Matteo Laterza",
  cfo: "Luca Zaccherini",
  cro: "Maurizio Castellina",
  climateDirector: "Carlo Cimbri",
  source: "Unipol Assicurazioni 2025-2027 Strategic Plan",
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

// Unipol Assicurazioni Business Segments (per 2025-2027 Strategic Plan)
export const segments: SegmentData[] = [
  {
    id: "motor",
    name: "Motor Insurance",
    abbreviation: "Motor",
    ceo: "Giacomo Carbonari",
    profit2023: 880,
    profit2024: 1020,
    changePercent: 16,
    description: "Italy's leading motor insurance provider covering MTPL and motor hull. Over 10 million insured vehicles with advanced telematics-based pricing through the UnipolTech Smart Move platform.",
    color: "#183A56",
    kpis: [
      { name: "Gross Premium Income", value2023: 4.2, value2024: 4.4, target2025: 4.9, unit: "€bn", trend: "up", status: "on-track" },
      { name: "Motor CoR", value2023: 102, value2024: 100, target2025: 95, unit: "%", trend: "down", status: "at-risk" },
      { name: "MTPL Retention", value2023: 82, value2024: 84, target2025: 87, unit: "%", trend: "up", status: "on-track" },
      { name: "Insured Vehicles", value2023: 9.5, value2024: 10, target2025: 10.5, unit: "m", trend: "up", status: "on-track" },
      { name: "Telematics Penetration", value2023: 55, value2024: 60, target2025: 70, unit: "%", trend: "up", status: "on-track" },
      { name: "Average Premium", value2023: 420, value2024: 440, target2025: 460, unit: "€", trend: "up", status: "on-track" }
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
    ceo: "Federica Mantovani",
    profit2023: 650,
    profit2024: 720,
    changePercent: 11,
    description: "Property, casualty, and specialty lines including Nat Cat coverage, SME packages, and corporate risk solutions. Strategic focus on mandatory enterprise Nat Cat coverage and de-risking property portfolio.",
    color: "#2E7D32",
    kpis: [
      { name: "Gross Premium Income", value2023: 3.4, value2024: 3.7, target2025: 4.2, unit: "€bn", trend: "up", status: "on-track" },
      { name: "Non-Motor CoR", value2023: 90, value2024: 88.3, target2025: 90, unit: "%", trend: "down", status: "on-track" },
      { name: "Property Retention", value2023: 86, value2024: 88, target2025: 90, unit: "%", trend: "up", status: "on-track" },
      { name: "Nat Cat SCR", value2023: 500, value2024: 600, target2025: 650, unit: "€m", trend: "up", status: "at-risk" }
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
    ceo: "Sergio Pedranzini",
    profit2023: 180,
    profit2024: 220,
    changePercent: 22,
    description: "Integrated health ecosystem combining insurance coverage with healthcare services through SiSalute and Santagostino networks. Phygital health platform offering modular coverage from prevention to care.",
    color: "#C8102E",
    kpis: [
      { name: "Gross Premium Income", value2023: 1.0, value2024: 1.2, target2025: 1.4, unit: "€bn", trend: "up", status: "on-track" },
      { name: "NPS Score", value2023: 68, value2024: 72, target2025: 75, unit: "score", trend: "up", status: "on-track" },
      { name: "Healthcare Services Delivered", value2023: 12, value2024: 14, target2025: 16, unit: "m", trend: "up", status: "on-track" },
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
    ceo: "Sergio Pedranzini",
    profit2023: 420,
    profit2024: 480,
    changePercent: 14,
    description: "Life insurance and savings products distributed through agency and bancassurance channels. Strategic shift toward capital-light unit-linked and protection products with growing new business value.",
    color: "#1565C0",
    kpis: [
      { name: "New Business Value", value2023: 0.6, value2024: 0.75, target2025: 1.0, unit: "€bn", trend: "up", status: "on-track" },
      { name: "Life Premium Income", value2023: 5.8, value2024: 6.2, target2025: 7.4, unit: "€bn", trend: "up", status: "on-track" },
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
    ceo: "Claudio Sposito",
    profit2023: 0,
    profit2024: 0,
    changePercent: 0,
    description: "Italy's largest proprietary insurance agency network with 3,700+ agents and growing specialist workforce. Driving Non-Life premium growth through productivity optimization and digital enablement.",
    color: "#E65100",
    kpis: [
      { name: "Agent Count", value2023: 3600, value2024: 3700, target2025: 3800, unit: "agents", trend: "up", status: "on-track" },
      { name: "Non-Life Premium per Agent", value2023: 1.9, value2024: 2.0, target2025: 2.2, unit: "€m", trend: "up", status: "on-track" },
      { name: "Specialist Count", value2023: 1400, value2024: 1600, target2025: 1800, unit: "specialists", trend: "up", status: "on-track" },
      { name: "Digital Tool Adoption", value2023: 60, value2024: 70, target2025: 85, unit: "%", trend: "up", status: "at-risk" }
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
    ceo: "Claudio Sposito",
    profit2023: 350,
    profit2024: 420,
    changePercent: 20,
    description: "Strategic bancassurance partnerships with BPER Banca and other banking networks. Deploying the Uniport digital platform to double Non-Life bancassurance premium to €1.0bn by 2027.",
    color: "#424242",
    kpis: [
      { name: "Non-Life Bancassurance Premium", value2023: 0.4, value2024: 0.5, target2025: 1.0, unit: "€bn", trend: "up", status: "at-risk" },
      { name: "Life Bancassurance Premium", value2023: 2.3, value2024: 2.7, target2025: 3.4, unit: "€bn", trend: "up", status: "on-track" },
      { name: "Uniport Platform Adoption", value2023: 0, value2024: 40, target2025: 90, unit: "%", trend: "up", status: "at-risk" }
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
    renewableCapacity: { value: 16.9, unit: "m customers", description: "Total customers served across Group" },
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
    solarInstallations: { value: 2.4, unit: "MW", description: "Solar panels on owned buildings" },
    batteryStorage: { value: 0, unit: "MW", description: "Not applicable - insurance operations" },
    automaticMeterReaders: { value: 10000000, changeFrom2023: 12 },
    viztaPlatformAssets: { value: 16900000, description: "Customers served across insurance ecosystem" },
    iesProjects: { count: 40, description: "Products with environmental/social impact (%)" },
    substationAutomation: { value: 85, unit: "%", description: "Digital tool adoption across agency network" },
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
    renewableExpansion: { target: 100, unit: "%", by: 2030, progress: 72, description: "Renewable energy for owned buildings" },
    realZeroOperations: { by: 2030, description: "Net zero Scope 1&2 emissions" },
    portfolioTemperature: { current: 2.1, target: 1.5, unit: "°C", description: "Investment portfolio temperature alignment" },
    scope3OccupierReduction: { progress: 30, target: 50, by: 2030, baseYear: 2019 },
    supplierEngagement: { progress: 55, target: 80, by: 2027, description: "Suppliers with sustainability commitments" },
    source: "Unipol Assicurazioni Sustainability Report 2024"
  },

  cleanEnergy: {
    totalRenewableCapacity: { value: 2.4, unit: "MW", description: "Solar installations on owned properties" },
    windCapacity: { value: 0, unit: "MW", description: "Not applicable" },
    solarCapacity: { value: 2.4, unit: "MW", description: "Solar panels on owned buildings" },
    batteryStorage: { value: 0, unit: "MW", description: "Not applicable" },
    floridaSolar: { description: "170,000 training hours in tech/digital/AI across Group", installed: "170,000 hours" },
    hydrogenProjects: { projects: 0, description: "Focus on insurance sustainability, not energy production" },
    renewablePercentage: { value: 72, unit: "%", description: "Renewable energy sourced for operations" },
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
  recommendation: string;
  targetPersona: string;
  division: string;
  timestamp: Date;
  confidence: number;
  source: string;
  actions: { label: string; type: "primary" | "secondary" }[];
}

export const aiAlerts: AIAlert[] = [
  {
    id: "alert-1",
    type: "prediction",
    severity: "warning",
    title: "Nat Cat Claims Surge Predicted",
    description: "AI models predict 20% higher flood and hailstorm claims frequency for Q3-Q4 2025 based on climate pattern analysis and historical Italian weather data",
    metric: "Nat Cat Exposure",
    value: "€650m SCR",
    recommendation: "Review reinsurance program adequacy and pre-position claims adjusters in high-exposure regions. Consider parametric triggers for automated claims processing.",
    targetPersona: "CRO - Maurizio Castellina",
    division: "Non-Motor Insurance",
    timestamp: new Date(),
    confidence: 82,
    source: "AI Climate Model + ANIA Weather Data 2025",
    actions: [{ label: "Review Reinsurance", type: "primary" }, { label: "View Exposure Map", type: "secondary" }]
  },
  {
    id: "alert-2",
    type: "threshold",
    severity: "critical",
    title: "Motor CoR Trending Above Target",
    description: "Motor Combined Operating Ratio at 100% — still 5 percentage points above 2027 target of 95%. Claims severity acceleration in bodily injury segment requires pricing action.",
    metric: "Motor CoR",
    value: "100% vs 95% target",
    recommendation: "Accelerate AI/ML pricing engine deployment and review bodily injury reserves. Consider telematics-based discount restructuring.",
    targetPersona: "Motor CEO - Giacomo Carbonari",
    division: "Motor Insurance",
    timestamp: new Date(Date.now() - 3600000),
    confidence: 95,
    source: "Actuarial Monitoring Dashboard",
    actions: [{ label: "Review Pricing", type: "primary" }, { label: "Claims Analysis", type: "secondary" }]
  },
  {
    id: "alert-3",
    type: "anomaly",
    severity: "warning",
    title: "Uniport Platform Adoption Below Plan",
    description: "Bancassurance digital platform at 40% adoption vs 90% target. BPER branch deployment encountering change management resistance and training gaps.",
    metric: "Platform Adoption",
    value: "40% vs 90% target",
    recommendation: "Deploy dedicated Uniport training team to underperforming BPER branches. Consider gamification and incentive programs for branch staff.",
    targetPersona: "Distribution CEO - Claudio Sposito",
    division: "Bancassurance",
    timestamp: new Date(Date.now() - 7200000),
    confidence: 88,
    source: "Uniport Platform Analytics",
    actions: [{ label: "Deploy Training", type: "primary" }, { label: "View Branch Data", type: "secondary" }]
  },
  {
    id: "alert-4",
    type: "recommendation",
    severity: "success",
    title: "Health Insurance Cross-Sell Opportunity",
    description: "AI identifies 2.5m SiSalute corporate welfare users with only 12% health insurance penetration — high conversion potential through phygital health platform",
    metric: "Cross-Sell Pipeline",
    value: "€180m potential premium",
    recommendation: "Prioritize SiSalute-Santagostino integration to enable seamless health product bundling for corporate welfare customers.",
    targetPersona: "Health CEO - Sergio Pedranzini",
    division: "Health Insurance",
    timestamp: new Date(Date.now() - 1800000),
    confidence: 86,
    source: "AI Customer Analytics + SiSalute CRM Data",
    actions: [{ label: "Launch Campaign", type: "primary" }, { label: "View Segments", type: "secondary" }]
  },
  {
    id: "alert-5",
    type: "prediction",
    severity: "info",
    title: "Family Specialist Program Exceeding Targets",
    description: "Insurance Family Specialists achieving 2.5x cross-sell ratio vs generalist agents. Program driving measurable premium per agent improvement.",
    metric: "Specialist Performance",
    value: "2.5x cross-sell ratio",
    recommendation: "Accelerate specialist recruitment to reach 1,800 target. Expand training curriculum to include health and protection bundling.",
    targetPersona: "Agency CEO - Claudio Sposito",
    division: "Agency Network",
    timestamp: new Date(Date.now() - 5400000),
    confidence: 91,
    source: "Agency Performance Analytics + CRM Data",
    actions: [{ label: "Expand Program", type: "primary" }, { label: "View Metrics", type: "secondary" }]
  },
  {
    id: "alert-6",
    type: "collaboration",
    severity: "warning",
    title: "Cross-Segment Product Integration Required",
    description: "Life protection bundling platform requires coordination between Health, Motor, and Agency segments for holistic family protection packages",
    metric: "Product Integration",
    value: "3 segments affected",
    recommendation: "Schedule cross-segment product design workshop between Life, Health, and Agency leadership. Align phygital health platform timeline.",
    targetPersona: "CEO - Matteo Laterza",
    division: "Life Insurance",
    timestamp: new Date(Date.now() - 10800000),
    confidence: 85,
    source: "AI Product Dependency Analysis",
    actions: [{ label: "Schedule Workshop", type: "primary" }, { label: "View Dependencies", type: "secondary" }]
  }
];

// ============================================================================
// INDUSTRY BENCHMARKS - Italian Insurance Market Comparison
// ============================================================================

export const industryBenchmarks = {
  cleanEnergyMarket2024: {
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

  renewableCapacity2024: {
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
