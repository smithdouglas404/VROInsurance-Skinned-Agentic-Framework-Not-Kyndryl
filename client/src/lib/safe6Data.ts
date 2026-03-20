// ============================================================
// COMPLETE SAFe 6.0 SAMPLE DATA
// Insurance Group 2025-2027 Strategic Plan "Stronger, Faster, Better"
// All financials in Euros (${cs()})
// ============================================================

import { getActiveCurrencySymbol } from './utils';
import type {
  SAFe6Portfolio,
  StrategicTheme,
  ValueStream,
  PortfolioEpic,
  PortfolioOKR,
  PortfolioKPI,
  AgileReleaseTrain,
  ProgramIncrement,
  Feature,
  Team,
  TeamMember,
  Iteration,
  Story,
  Task,
  Dependency,
  FinancialSnapshot,
  RiskRegisterEntry,
  OKRAlignment,
  ARTKPI
} from './safe6Model';

function cs() { return getActiveCurrencySymbol(); }


// ===================== STRATEGIC THEMES =====================
// Insurance Group 2025-2027 Strategic Guidelines

export const strategicThemes: StrategicTheme[] = [
  {
    id: 'theme-stronger-profitability',
    name: 'Stronger Industrial Profitability',
    description: 'Risk-based portfolio optimization, product engineering excellence, health segment growth, and de-risking across Motor and Non-Motor lines to achieve 92% Non-Life CoR by 2027',
    timeHorizon: '3-year',
    budgetAllocation: 30,
    status: 'active',
    linkedOKRs: ['okr-portfolio-profitability']
  },
  {
    id: 'theme-faster-offering',
    name: 'Faster Integrated Offering Model',
    description: 'Data-driven retail platform, phygital health ecosystem via Digital Health and Santagostino, beyond-insurance services, and integrated customer value propositions',
    timeHorizon: '3-year',
    budgetAllocation: 25,
    status: 'active',
    linkedOKRs: ['okr-portfolio-offering']
  },
  {
    id: 'theme-stronger-distribution',
    name: 'Stronger Distribution Network',
    description: 'Omnichannel agency model across 3,700 agents, bancassurance productivity boosting, digital-physical integration, and agency tooling modernization',
    timeHorizon: '3-year',
    budgetAllocation: 25,
    status: 'active',
    linkedOKRs: ['okr-portfolio-distribution']
  },
  {
    id: 'theme-better-tech',
    name: 'Better Tech & People Skills',
    description: `Tech platform evolution, AI/GenAI scale-up across the value chain, 400 new tech hires, and ${cs()}500m technology investment over 2025-2027`,
    timeHorizon: '3-year',
    budgetAllocation: 20,
    status: 'active',
    linkedOKRs: ['okr-portfolio-tech']
  }
];

// ===================== VALUE STREAMS =====================
// Insurance Group Value Streams aligned to Insurance Business Segments

export const valueStreams: ValueStream[] = [
  {
    id: 'vs-motor-insurance',
    name: 'Motor Insurance Operations',
    description: `MTPL and Motor Property insurance operations including underwriting, pricing, claims management, and fraud detection — ${cs()}4.4bn growing to ${cs()}4.9bn by 2027`,
    type: 'operational',
    owner: 'Giacomo Carbonari',
    linkedARTs: ['art-motor'],
    annualBudget: 180000000,
    kpis: ['kpi-motor-premium', 'kpi-nonlife-cor']
  },
  {
    id: 'vs-nonmotor-insurance',
    name: 'Non-Motor Insurance Operations',
    description: `Property, General Liability, and Nat Cat insurance operations including risk assessment, claims settlement, and reinsurance — ${cs()}3.7bn growing to ${cs()}4.2bn by 2027`,
    type: 'operational',
    owner: 'Federica Mantovani',
    linkedARTs: ['art-nonmotor'],
    annualBudget: 150000000,
    kpis: ['kpi-nonlife-cor', 'kpi-customer-retention']
  },
  {
    id: 'vs-life-health',
    name: 'Life & Health Insurance',
    description: `Life savings, protection, unit-linked products via distribution channels, and health insurance via Digital Health and Santagostino — growing to ${cs()}1.4bn health and ${cs()}7.4bn life by 2027`,
    type: 'development',
    owner: 'Sergio Pedranzini',
    linkedARTs: ['art-health'],
    annualBudget: 120000000,
    kpis: ['kpi-customer-retention', 'kpi-solvency']
  },
  {
    id: 'vs-distribution-tech',
    name: 'Distribution & Technology',
    description: `Omnichannel distribution across 3,700 agencies, bancassurance channels, digital platforms, and technology infrastructure supporting ${cs()}500m tech investment plan`,
    type: 'development',
    owner: 'Roberto Fiorini',
    linkedARTs: ['art-digital'],
    annualBudget: 200000000,
    kpis: ['kpi-customer-retention', 'kpi-solvency']
  }
];

// ===================== PORTFOLIO OKRs =====================
// Insurance Group Strategic OKRs — Source: 2025-2027 Strategic Plan

export const portfolioOKRs: PortfolioOKR[] = [
  {
    id: 'okr-portfolio-profitability',
    level: 'portfolio',
    objective: 'Achieve 92% Non-Life Combined Ratio by 2027 through risk-based portfolio optimization and product engineering excellence',
    owner: 'Matteo Laterza — Group CEO',
    quarter: '2027-Q4',
    status: 'on-track',
    keyResults: [
      { id: 'kr-prof-1', description: 'Reduce Non-Life CoR from 93.6% to 92.0%', targetValue: 92.0, currentValue: 93.6, unit: '%', confidence: 78, status: 'on-track' },
      { id: 'kr-prof-2', description: 'Achieve Motor CoR of 95% through AI-driven pricing', targetValue: 95.0, currentValue: 96.2, unit: '%', confidence: 72, status: 'on-track' },
      { id: 'kr-prof-3', description: `Grow consolidated net profit to ${cs()}3.8bn cumulative 2025-2027`, targetValue: 3800, currentValue: 1250, unit: `${cs()}m`, confidence: 80, status: 'on-track' }
    ],
    linkedEpics: ['epic-natcat-claims'],
    linkedKPIs: ['kpi-nonlife-cor', 'kpi-motor-premium']
  },
  {
    id: 'okr-portfolio-offering',
    level: 'portfolio',
    objective: 'Launch data-driven retail platform with 75% digital engagement and phygital health ecosystem',
    owner: 'Vittorio Verdone — CIO',
    quarter: '2027-Q4',
    status: 'on-track',
    keyResults: [
      { id: 'kr-off-1', description: 'Achieve 75% customer digital engagement rate across all channels', targetValue: 75, currentValue: 52, unit: '%', confidence: 70, status: 'on-track' },
      { id: 'kr-off-2', description: `Grow health segment premium to ${cs()}1.4bn via Digital Health and Santagostino`, targetValue: 1400, currentValue: 980, unit: `${cs()}m`, confidence: 75, status: 'on-track' },
      { id: 'kr-off-3', description: 'Launch 5 beyond-insurance service bundles integrated with core products', targetValue: 5, currentValue: 2, unit: 'bundles', confidence: 65, status: 'at-risk' }
    ],
    linkedEpics: ['epic-health-platform'],
    linkedKPIs: ['kpi-customer-retention']
  },
  {
    id: 'okr-portfolio-distribution',
    level: 'portfolio',
    objective: `Grow agency Non-Life premium to ${cs()}8.3bn with +3.9% CAGR through omnichannel agency model`,
    owner: 'Claudio Sposito — Head of Distribution',
    quarter: '2027-Q4',
    status: 'at-risk',
    keyResults: [
      { id: 'kr-dist-1', description: `Increase agency Non-Life premium from ${cs()}7.2bn to ${cs()}8.3bn`, targetValue: 8300, currentValue: 7450, unit: `${cs()}m`, confidence: 68, status: 'at-risk' },
      { id: 'kr-dist-2', description: 'Achieve 90% agency CRM adoption rate across 3,700 agents', targetValue: 90, currentValue: 62, unit: '%', confidence: 60, status: 'at-risk' },
      { id: 'kr-dist-3', description: 'Boost bancassurance productivity by 20% through digital tools', targetValue: 20, currentValue: 8, unit: '%', confidence: 55, status: 'at-risk' }
    ],
    linkedEpics: ['epic-agency-crm'],
    linkedKPIs: ['kpi-customer-retention', 'kpi-motor-premium']
  },
  {
    id: 'okr-portfolio-tech',
    level: 'portfolio',
    objective: `Deploy AI solutions across entire insurance value chain with ${cs()}500m technology investment`,
    owner: 'Roberto Fiorini — Head of Technology',
    quarter: '2027-Q4',
    status: 'on-track',
    keyResults: [
      { id: 'kr-tech-1', description: 'Deploy AI/ML models in pricing, claims, and underwriting (target: 15 models)', targetValue: 15, currentValue: 6, unit: 'models', confidence: 75, status: 'on-track' },
      { id: 'kr-tech-2', description: 'Hire 400 new tech professionals by end of 2027', targetValue: 400, currentValue: 145, unit: 'hires', confidence: 70, status: 'on-track' },
      { id: 'kr-tech-3', description: 'Achieve EPS CAGR of +13% through technology-driven efficiency', targetValue: 13, currentValue: 11, unit: '%', confidence: 72, status: 'on-track' }
    ],
    linkedEpics: ['epic-natcat-claims', 'epic-health-platform', 'epic-agency-crm'],
    linkedKPIs: ['kpi-solvency', 'kpi-nonlife-cor']
  }
];

// ===================== PORTFOLIO KPIs =====================
// Insurance Group Key Performance Indicators — Source: Strategic Plan, Investor Presentations

export const portfolioKPIs: PortfolioKPI[] = [
  {
    id: 'kpi-nonlife-cor',
    name: 'Non-Life Combined Ratio',
    description: 'Combined ratio for Non-Life insurance business (Motor + Non-Motor) measuring underwriting profitability — target 92.0% by 2027',
    category: 'financial',
    targetValue: 92.0,
    currentValue: 93.6,
    previousValue: 94.1,
    unit: '%',
    trend: 'down',
    frequency: 'quarterly',
    linkedValueStreams: ['vs-motor-insurance', 'vs-nonmotor-insurance'],
    observations: [
      { id: 'obs-cor-1', kpiId: 'kpi-nonlife-cor', timestamp: '2025-03-31', value: 94.1, notes: 'Q1 2025 — winter Nat Cat events impact' },
      { id: 'obs-cor-2', kpiId: 'kpi-nonlife-cor', timestamp: '2025-06-30', value: 93.8, notes: 'Q2 2025 — pricing adjustments taking effect' },
      { id: 'obs-cor-3', kpiId: 'kpi-nonlife-cor', timestamp: '2025-09-30', value: 93.6, notes: 'Q3 2025 — AI pricing models deployed in Motor' }
    ]
  },
  {
    id: 'kpi-motor-premium',
    name: 'Motor Premium Income',
    description: `Gross written premium for Motor insurance (MTPL + Motor Property) — target ${cs()}4.9bn by 2027`,
    category: 'financial',
    targetValue: 4900,
    currentValue: 4400,
    previousValue: 4250,
    unit: `${cs()}m`,
    trend: 'up',
    frequency: 'quarterly',
    linkedValueStreams: ['vs-motor-insurance'],
    observations: [
      { id: 'obs-motor-1', kpiId: 'kpi-motor-premium', timestamp: '2025-03-31', value: 4250 },
      { id: 'obs-motor-2', kpiId: 'kpi-motor-premium', timestamp: '2025-06-30', value: 4320 },
      { id: 'obs-motor-3', kpiId: 'kpi-motor-premium', timestamp: '2025-09-30', value: 4400 }
    ]
  },
  {
    id: 'kpi-customer-retention',
    name: 'Customer Retention Rate',
    description: 'Percentage of policyholders renewing their insurance contracts year-over-year across all lines',
    category: 'customer',
    targetValue: 90,
    currentValue: 88,
    previousValue: 86.5,
    unit: '%',
    trend: 'up',
    frequency: 'quarterly',
    linkedValueStreams: ['vs-motor-insurance', 'vs-nonmotor-insurance', 'vs-life-health'],
    observations: [
      { id: 'obs-ret-1', kpiId: 'kpi-customer-retention', timestamp: '2025-03-31', value: 86.5 },
      { id: 'obs-ret-2', kpiId: 'kpi-customer-retention', timestamp: '2025-06-30', value: 87.2 },
      { id: 'obs-ret-3', kpiId: 'kpi-customer-retention', timestamp: '2025-09-30', value: 88.0 }
    ]
  },
  {
    id: 'kpi-solvency',
    name: 'Solvency Ratio',
    description: 'Regulatory capital adequacy ratio under solvency framework — target range 150-180%',
    category: 'financial',
    targetValue: 180,
    currentValue: 212,
    previousValue: 208,
    unit: '%',
    trend: 'up',
    frequency: 'quarterly',
    linkedValueStreams: ['vs-life-health', 'vs-distribution-tech'],
    observations: [
      { id: 'obs-solv-1', kpiId: 'kpi-solvency', timestamp: '2025-03-31', value: 208 },
      { id: 'obs-solv-2', kpiId: 'kpi-solvency', timestamp: '2025-06-30', value: 210 },
      { id: 'obs-solv-3', kpiId: 'kpi-solvency', timestamp: '2025-09-30', value: 212 }
    ]
  }
];

// ===================== PORTFOLIO EPICS =====================
// Insurance Group Strategic Initiatives — 2025-2027 Plan

export const portfolioEpics: PortfolioEpic[] = [
  {
    id: 'epic-natcat-claims',
    name: 'AI-Powered Nat Cat Claims Model',
    description: 'Deploy AI/ML-powered natural catastrophe claims assessment, automated settlement, and predictive exposure modeling across Non-Motor and Motor lines',
    epicHypothesis: 'By deploying AI-powered Nat Cat claims models, we reduce claims processing time by 60% and improve loss ratio by 2 percentage points',
    businessOutcome: `Reduce Nat Cat claims settlement cycle from 45 days to 18 days, improve CoR by 1.5pp, and save ${cs()}120m in annual claims leakage`,
    leadingIndicators: ['Claims cycle time reduction', 'AI model accuracy rate', 'Automated settlement ratio'],
    mvp: 'AI triage model for flood and hail claims with automated damage assessment from photos',
    status: 'implementing',
    owner: 'Federica Mantovani — Head of Non-Motor',
    strategicThemeId: 'theme-stronger-profitability',
    valueStreamId: 'vs-nonmotor-insurance',
    wsjfScore: 34,
    estimatedCost: 45000000,
    actualCost: 28500000,
    targetStartDate: '2025-01-15',
    targetEndDate: '2027-06-30',
    actualStartDate: '2025-02-01',
    linkedCapabilities: [],
    linkedFeatures: ['feat-motor-pricing', 'feat-natcat-settlement'],
    linkedOKRs: ['okr-portfolio-profitability']
  },
  {
    id: 'epic-health-platform',
    name: 'Phygital Health Platform',
    description: 'Build integrated phygital health ecosystem combining Digital Health digital health services, Santagostino clinics network, and modular health insurance products',
    epicHypothesis: `An integrated phygital health platform will grow health premium to ${cs()}1.4bn and increase cross-sell rate by 25%`,
    businessOutcome: `Grow health premium from ${cs()}980m to ${cs()}1.4bn, onboard 500K new health customers, achieve 85% digital booking rate`,
    leadingIndicators: ['Health premium growth rate', 'Digital booking adoption', 'Cross-sell conversion rate'],
    mvp: 'Modular health product configurator with Digital Health digital booking integration',
    status: 'implementing',
    owner: 'Sergio Pedranzini — Head of Life & Health',
    strategicThemeId: 'theme-faster-offering',
    valueStreamId: 'vs-life-health',
    wsjfScore: 30,
    estimatedCost: 35000000,
    actualCost: 18200000,
    targetStartDate: '2025-03-01',
    targetEndDate: '2027-09-30',
    actualStartDate: '2025-03-15',
    linkedCapabilities: [],
    linkedFeatures: ['feat-health-modular'],
    linkedOKRs: ['okr-portfolio-offering']
  },
  {
    id: 'epic-agency-crm',
    name: 'Agency CRM Modernization',
    description: 'Modernize CRM platform for 3,700 agencies with omnichannel capabilities, AI-powered lead scoring, and integrated bancassurance tooling',
    epicHypothesis: 'A modernized agency CRM will boost agent productivity by 30% and increase Non-Life premium per agent by 15%',
    businessOutcome: `Achieve 90% CRM adoption across all agencies, increase premium per agent by ${cs()}450K, and reduce policy issuance time by 50%`,
    leadingIndicators: ['CRM adoption rate', 'Agent productivity metrics', 'Policy issuance cycle time'],
    mvp: 'Unified agent dashboard with customer 360 view and AI-powered next-best-action recommendations',
    status: 'implementing',
    owner: 'Claudio Sposito — Head of Distribution',
    strategicThemeId: 'theme-stronger-distribution',
    valueStreamId: 'vs-distribution-tech',
    wsjfScore: 27,
    estimatedCost: 28000000,
    actualCost: 12800000,
    targetStartDate: '2025-04-01',
    targetEndDate: '2027-03-31',
    actualStartDate: '2025-04-15',
    linkedCapabilities: [],
    linkedFeatures: [],
    linkedOKRs: ['okr-portfolio-distribution']
  }
];

// ===================== AGILE RELEASE TRAINS =====================
// Insurance Group ARTs aligned to Value Streams

export const arts: AgileReleaseTrain[] = [
  {
    id: 'art-motor',
    name: 'Motor Insurance ART',
    description: 'Agile Release Train for MTPL and Motor Property insurance — pricing, underwriting, policy management, and telematics',
    valueStreamId: 'vs-motor-insurance',
    releaseTrainEngineer: 'Alessandro Moretti',
    productManager: 'Giacomo Carbonari',
    systemArchitect: 'Lorenzo Bianchi',
    teams: ['team-pricing'],
    piCadenceWeeks: 10,
    sprintCadenceWeeks: 2,
    currentPI: 'pi-motor-2025-q1',
    programBacklog: ['feat-motor-pricing'],
    kpis: [
      { id: 'kpi-art-motor-velocity', artId: 'art-motor', name: 'Team Velocity', category: 'flow', targetValue: 170, currentValue: 155, unit: 'points/PI', trend: 'up' },
      { id: 'kpi-art-motor-predict', artId: 'art-motor', name: 'PI Predictability', category: 'predictability', targetValue: 85, currentValue: 80, unit: '%', trend: 'up' }
    ]
  },
  {
    id: 'art-nonmotor',
    name: 'Non-Motor & Property ART',
    description: 'Agile Release Train for Property, General Liability, and Nat Cat insurance — claims, risk assessment, and reinsurance',
    valueStreamId: 'vs-nonmotor-insurance',
    releaseTrainEngineer: 'Chiara Benedetti',
    productManager: 'Federica Mantovani',
    systemArchitect: 'Andrea Rossi',
    teams: ['team-claims'],
    piCadenceWeeks: 10,
    sprintCadenceWeeks: 2,
    currentPI: 'pi-nonmotor-2025-q1',
    programBacklog: ['feat-natcat-settlement'],
    kpis: [
      { id: 'kpi-art-nonmotor-velocity', artId: 'art-nonmotor', name: 'Team Velocity', category: 'flow', targetValue: 160, currentValue: 142, unit: 'points/PI', trend: 'up' },
      { id: 'kpi-art-nonmotor-quality', artId: 'art-nonmotor', name: 'Defect Escape Rate', category: 'quality', targetValue: 2, currentValue: 3.1, unit: '%', trend: 'down' }
    ]
  },
  {
    id: 'art-health',
    name: 'Life & Health ART',
    description: 'Agile Release Train for Life savings, protection, unit-linked products and health insurance via Digital Health and Santagostino',
    valueStreamId: 'vs-life-health',
    releaseTrainEngineer: 'Marco Ferretti',
    productManager: 'Sergio Pedranzini',
    systemArchitect: 'Giulia Conti',
    teams: ['team-health-digital'],
    piCadenceWeeks: 10,
    sprintCadenceWeeks: 2,
    currentPI: 'pi-motor-2025-q1',
    programBacklog: ['feat-health-modular'],
    kpis: [
      { id: 'kpi-art-health-velocity', artId: 'art-health', name: 'Team Velocity', category: 'flow', targetValue: 140, currentValue: 125, unit: 'points/PI', trend: 'up' },
      { id: 'kpi-art-health-value', artId: 'art-health', name: 'Feature Cycle Time', category: 'value', targetValue: 30, currentValue: 38, unit: 'days', trend: 'down' }
    ]
  },
  {
    id: 'art-digital',
    name: 'Digital & Distribution ART',
    description: 'Agile Release Train for digital platforms, agency CRM, bancassurance tooling, and core technology infrastructure',
    valueStreamId: 'vs-distribution-tech',
    releaseTrainEngineer: 'Sofia Colombo',
    productManager: 'Roberto Fiorini',
    systemArchitect: 'Davide Marchetti',
    teams: ['team-platform'],
    piCadenceWeeks: 10,
    sprintCadenceWeeks: 2,
    currentPI: 'pi-motor-2025-q1',
    programBacklog: [],
    kpis: [
      { id: 'kpi-art-digital-velocity', artId: 'art-digital', name: 'Team Velocity', category: 'flow', targetValue: 180, currentValue: 168, unit: 'points/PI', trend: 'up' },
      { id: 'kpi-art-digital-predict', artId: 'art-digital', name: 'PI Predictability', category: 'predictability', targetValue: 88, currentValue: 84, unit: '%', trend: 'up' }
    ]
  }
];

// ===================== PROGRAM INCREMENTS =====================

export const programIncrements: ProgramIncrement[] = [
  {
    id: 'pi-motor-2025-q1',
    artId: 'art-motor',
    name: 'PI 2025-Q1 (Motor Insurance)',
    number: 1,
    startDate: '2025-01-06',
    endDate: '2025-03-14',
    ipSprintStart: '2025-03-03',
    ipSprintEnd: '2025-03-14',
    status: 'executing',
    piObjectives: [
      { id: 'pio-motor-1', piId: 'pi-motor-2025-q1', description: 'Deploy AI/ML pricing model for MTPL policies with 95% accuracy', businessValue: 10, isCommitted: true, status: 'pending' },
      { id: 'pio-motor-2', piId: 'pi-motor-2025-q1', description: 'Integrate telematics data feed for usage-based insurance scoring', businessValue: 8, isCommitted: true, status: 'achieved' },
      { id: 'pio-motor-3', piId: 'pi-motor-2025-q1', teamId: 'team-pricing', description: 'Build risk segmentation engine with 50+ rating variables', businessValue: 7, isCommitted: false, status: 'pending' }
    ],
    iterations: [],
    features: ['feat-motor-pricing'],
    predictability: 80,
    velocity: 155
  },
  {
    id: 'pi-nonmotor-2025-q1',
    artId: 'art-nonmotor',
    name: 'PI 2025-Q1 (Non-Motor & Property)',
    number: 1,
    startDate: '2025-01-06',
    endDate: '2025-03-14',
    ipSprintStart: '2025-03-03',
    ipSprintEnd: '2025-03-14',
    status: 'executing',
    piObjectives: [
      { id: 'pio-nonmotor-1', piId: 'pi-nonmotor-2025-q1', description: 'Automate Nat Cat claims triage with AI photo damage assessment', businessValue: 10, isCommitted: true, status: 'pending' },
      { id: 'pio-nonmotor-2', piId: 'pi-nonmotor-2025-q1', description: 'Reduce property claims settlement cycle to under 20 days', businessValue: 9, isCommitted: true, status: 'pending' }
    ],
    iterations: [],
    features: ['feat-natcat-settlement'],
    predictability: 75,
    velocity: 142
  }
];

// ===================== TEAMS =====================

export const teams: Team[] = [
  {
    id: 'team-pricing',
    artId: 'art-motor',
    name: 'Motor Pricing & Underwriting',
    type: 'stream-aligned',
    scrumMaster: 'Elena Vitale',
    productOwner: 'Marco Galli',
    members: [],
    capacity: 52,
    currentIteration: 'iter-pricing-2025-q1-3',
    velocity: 48
  },
  {
    id: 'team-claims',
    artId: 'art-nonmotor',
    name: 'Claims Settlement Team',
    type: 'stream-aligned',
    scrumMaster: 'Francesca Romano',
    productOwner: 'Luca Martinelli',
    members: [],
    capacity: 56,
    currentIteration: 'iter-claims-2025-q1-3',
    velocity: 52
  },
  {
    id: 'team-health-digital',
    artId: 'art-health',
    name: 'Health Digital Team',
    type: 'stream-aligned',
    scrumMaster: 'Valentina Costa',
    productOwner: 'Alberto Ricci',
    members: [],
    capacity: 48,
    currentIteration: 'iter-health-2025-q1-3',
    velocity: 44
  },
  {
    id: 'team-platform',
    artId: 'art-digital',
    name: 'Platform Engineering',
    type: 'platform',
    scrumMaster: 'Mattia Esposito',
    productOwner: 'Simona Ferrara',
    members: [],
    capacity: 60,
    currentIteration: 'iter-plat-2025-q1-3',
    velocity: 56
  }
];

// ===================== TEAM MEMBERS =====================

export const teamMembers: TeamMember[] = [
  // Motor Pricing & Underwriting Team
  { id: 'tm-001', teamId: 'team-pricing', name: 'Lorenzo Bianchi', role: 'Architect', allocation: 80, dailyCostRate: 850, skills: ['Actuarial Models', 'Python', 'Insurance Pricing'], availability: 90 },
  { id: 'tm-002', teamId: 'team-pricing', name: 'Alessandra Russo', role: 'Developer', allocation: 100, dailyCostRate: 620, skills: ['Python', 'ML/AI', 'Telematics Data'], availability: 95 },
  { id: 'tm-003', teamId: 'team-pricing', name: 'Giovanni Pellegrini', role: 'Developer', allocation: 100, dailyCostRate: 580, skills: ['Java', 'Spring Boot', 'Microservices'], availability: 100 },
  { id: 'tm-004', teamId: 'team-pricing', name: 'Martina De Luca', role: 'QA', allocation: 80, dailyCostRate: 480, skills: ['Test Automation', 'Selenium', 'Insurance Regulation'], availability: 100 },

  // Claims Settlement Team
  { id: 'tm-005', teamId: 'team-claims', name: 'Andrea Rossi', role: 'Architect', allocation: 100, dailyCostRate: 800, skills: ['Claims Systems', 'AI/ML', 'Computer Vision'], availability: 85 },
  { id: 'tm-006', teamId: 'team-claims', name: 'Chiara Lombardi', role: 'Developer', allocation: 100, dailyCostRate: 600, skills: ['Python', 'TensorFlow', 'Image Processing'], availability: 100 },
  { id: 'tm-007', teamId: 'team-claims', name: 'Stefano Greco', role: 'Developer', allocation: 100, dailyCostRate: 560, skills: ['Node.js', 'React', 'Claims Workflow'], availability: 90 },
  { id: 'tm-008', teamId: 'team-claims', name: 'Roberta Santini', role: 'BA', allocation: 100, dailyCostRate: 520, skills: ['Claims Process', 'Insurance Regulation', 'Business Analysis'], availability: 95 },

  // Health Digital Team
  { id: 'tm-009', teamId: 'team-health-digital', name: 'Giulia Conti', role: 'Developer', allocation: 100, dailyCostRate: 640, skills: ['React', 'TypeScript', 'Health APIs'], availability: 100 },
  { id: 'tm-010', teamId: 'team-health-digital', name: 'Filippo Marchetti', role: 'Developer', allocation: 100, dailyCostRate: 580, skills: ['Java', 'Kotlin', 'Mobile Development'], availability: 85 },
  { id: 'tm-011', teamId: 'team-health-digital', name: 'Sara Fontana', role: 'UX', allocation: 80, dailyCostRate: 550, skills: ['UX Design', 'Health UX', 'Figma'], availability: 90 },

  // Platform Engineering Team
  { id: 'tm-012', teamId: 'team-platform', name: 'Davide Marchetti', role: 'Architect', allocation: 100, dailyCostRate: 880, skills: ['Cloud Architecture', 'AWS', 'Microservices'], availability: 80 },
  { id: 'tm-013', teamId: 'team-platform', name: 'Eleonora Rizzo', role: 'Developer', allocation: 100, dailyCostRate: 650, skills: ['TypeScript', 'React', 'API Design'], availability: 100 },
  { id: 'tm-014', teamId: 'team-platform', name: 'Nicola Barbieri', role: 'DevOps', allocation: 100, dailyCostRate: 700, skills: ['Kubernetes', 'Terraform', 'CI/CD'], availability: 95 },
  { id: 'tm-015', teamId: 'team-platform', name: 'Paola Moretti', role: 'Developer', allocation: 100, dailyCostRate: 600, skills: ['Java', 'Spring Cloud', 'CRM Integration'], availability: 100 }
];

// ===================== ITERATIONS (Sprints) =====================

export const iterations: Iteration[] = [
  // Motor Pricing Team Sprints
  {
    id: 'iter-pricing-2025-q1-1',
    piId: 'pi-motor-2025-q1',
    teamId: 'team-pricing',
    name: 'Sprint 2025-Q1-1',
    number: 1,
    startDate: '2025-01-06',
    endDate: '2025-01-17',
    status: 'completed',
    plannedCapacity: 52,
    committedPoints: 48,
    completedPoints: 45,
    stories: ['story-mtpl-001'],
    goals: ['Complete MTPL base pricing model with regulatory compliance'],
    retrospectiveNotes: 'Good velocity, regulatory requirements clarified mid-sprint'
  },
  {
    id: 'iter-pricing-2025-q1-2',
    piId: 'pi-motor-2025-q1',
    teamId: 'team-pricing',
    name: 'Sprint 2025-Q1-2',
    number: 2,
    startDate: '2025-01-20',
    endDate: '2025-01-31',
    status: 'completed',
    plannedCapacity: 52,
    committedPoints: 50,
    completedPoints: 50,
    stories: ['story-mtpl-002'],
    goals: ['Integrate telematics data into pricing model'],
    retrospectiveNotes: 'Strong delivery, telematics API integration smoother than expected'
  },
  {
    id: 'iter-pricing-2025-q1-3',
    piId: 'pi-motor-2025-q1',
    teamId: 'team-pricing',
    name: 'Sprint 2025-Q1-3',
    number: 3,
    startDate: '2025-02-03',
    endDate: '2025-02-14',
    status: 'active',
    plannedCapacity: 52,
    committedPoints: 55,
    completedPoints: 30,
    stories: ['story-mtpl-003'],
    goals: ['Build risk segmentation engine with ML scoring'],
    retrospectiveNotes: undefined
  },
  // Claims Team Sprint
  {
    id: 'iter-claims-2025-q1-3',
    piId: 'pi-nonmotor-2025-q1',
    teamId: 'team-claims',
    name: 'Sprint 2025-Q1-3',
    number: 3,
    startDate: '2025-02-03',
    endDate: '2025-02-14',
    status: 'active',
    plannedCapacity: 56,
    committedPoints: 54,
    completedPoints: 28,
    stories: ['story-claims-001'],
    goals: ['AI photo damage assessment model for hail claims', 'Automated claims triage workflow'],
    retrospectiveNotes: undefined
  }
];

// ===================== FEATURES =====================

export const features: Feature[] = [
  {
    id: 'feat-motor-pricing',
    artId: 'art-motor',
    epicId: 'epic-natcat-claims',
    title: 'AI/ML Motor Pricing Engine',
    description: 'AI/ML-powered motor pricing engine with telematics integration, 50+ rating variables, and real-time risk scoring for motor portfolio',
    benefitHypothesis: `AI-driven pricing will reduce Motor CoR by 1.2pp and improve quote-to-bind ratio by 20%, generating ${cs()}85m additional premium`,
    acceptanceCriteria: ['Price motor policies in <2 seconds with 50+ risk variables', 'Integrate telematics driving score for usage-based pricing', 'Regulatory compliance for all pricing outputs'],
    wsjfScore: 32,
    status: 'implementing',
    targetPI: 'pi-motor-2025-q1',
    owner: 'Marco Galli',
    stories: ['story-mtpl-001', 'story-mtpl-002', 'story-mtpl-003'],
    dependencies: [
      {
        id: 'dep-feat-1',
        sourceFeatureId: 'feat-motor-pricing',
        targetFeatureId: 'feat-natcat-settlement',
        type: 'data-dependency',
        health: 'yellow',
        description: 'Motor pricing model requires Nat Cat exposure data from claims settlement system for risk-based pricing',
        impactIfDelayed: 'Cannot incorporate Nat Cat risk premium into MTPL pricing, leading to underpricing in flood-prone areas',
        financialImpact: 3200000,
        scheduleImpactDays: 30
      }
    ],
    estimatedStoryPoints: 95,
    actualStoryPoints: 68,
    estimatedCost: 1250000,
    actualCost: 780000,
    plannedStart: '2025-01-06',
    plannedEnd: '2025-03-14',
    actualStart: '2025-01-08',
    linkedOKRs: ['okr-portfolio-profitability']
  },
  {
    id: 'feat-natcat-settlement',
    artId: 'art-nonmotor',
    epicId: 'epic-natcat-claims',
    title: 'Nat Cat Claims Settlement Automation',
    description: 'Automated Nat Cat claims triage and settlement using AI photo damage assessment, satellite imagery, and predictive loss modeling for property and motor claims',
    benefitHypothesis: `Automating Nat Cat claims will reduce settlement time by 60% and claims handling expense ratio by 3pp, saving ${cs()}45m annually`,
    acceptanceCriteria: ['AI damage assessment from photos with 90%+ accuracy', 'Automated triage for flood, hail, and earthquake claims', 'Integration with reinsurance reporting systems'],
    wsjfScore: 30,
    status: 'implementing',
    targetPI: 'pi-nonmotor-2025-q1',
    owner: 'Luca Martinelli',
    stories: ['story-claims-001'],
    dependencies: [],
    estimatedStoryPoints: 110,
    actualStoryPoints: 72,
    estimatedCost: 1800000,
    actualCost: 1150000,
    plannedStart: '2025-01-06',
    plannedEnd: '2025-03-14',
    actualStart: '2025-01-10',
    linkedOKRs: ['okr-portfolio-profitability']
  },
  {
    id: 'feat-health-modular',
    artId: 'art-health',
    epicId: 'epic-health-platform',
    title: 'Modular Health Insurance Product',
    description: 'Configurable modular health insurance product with Digital Health digital booking, Santagostino clinic integration, and flexible coverage bundles for individual and corporate clients',
    benefitHypothesis: 'Modular health products will increase health premium by 25% and improve cross-sell rate from motor/property policyholders by 15%',
    acceptanceCriteria: ['Modular product configurator with 10+ coverage modules', 'Digital Health digital booking API integration', 'Real-time premium calculation for custom bundles'],
    wsjfScore: 26,
    status: 'implementing',
    targetPI: 'pi-motor-2025-q1',
    owner: 'Alberto Ricci',
    stories: ['story-health-001'],
    dependencies: [
      {
        id: 'dep-feat-2',
        sourceFeatureId: 'feat-health-modular',
        targetFeatureId: 'feat-motor-pricing',
        type: 'api-dependency',
        health: 'green',
        description: 'Health product configurator requires pricing API patterns established by Motor pricing engine',
        impactIfDelayed: 'Health product launch delayed, missing cross-sell window during motor renewal season',
        financialImpact: 1800000,
        scheduleImpactDays: 21
      }
    ],
    estimatedStoryPoints: 85,
    actualStoryPoints: 45,
    estimatedCost: 950000,
    actualCost: 480000,
    plannedStart: '2025-01-20',
    plannedEnd: '2025-03-28',
    actualStart: '2025-01-22',
    linkedOKRs: ['okr-portfolio-offering']
  }
];

// ===================== STORIES =====================

export const stories: Story[] = [
  {
    id: 'story-mtpl-001',
    featureId: 'feat-motor-pricing',
    iterationId: 'iter-pricing-2025-q1-1',
    teamId: 'team-pricing',
    title: 'Motor Base Pricing Model with Regulatory Compliance',
    description: 'Implement the base motor pricing model incorporating mandatory regulatory variables, risk classification, and territorial risk factors for motor insurance',
    userStory: 'As an underwriter, I want the motor pricing engine to calculate premiums using all mandatory regulatory rating variables so that our quotes are compliant and competitively priced',
    acceptanceCriteria: ['Calculate motor premium with multi-class risk system', 'Apply territorial risk coefficients for all regions', 'Generate regulatory-compliant pricing documentation'],
    storyPoints: 13,
    status: 'done',
    priority: 'critical',
    owner: 'Lorenzo Bianchi',
    tasks: ['task-001', 'task-002', 'task-003'],
    dependencies: [],
    plannedStart: '2025-01-06',
    plannedEnd: '2025-01-17',
    actualStart: '2025-01-06',
    actualEnd: '2025-01-16',
    blockers: []
  },
  {
    id: 'story-mtpl-002',
    featureId: 'feat-motor-pricing',
    iterationId: 'iter-pricing-2025-q1-2',
    teamId: 'team-pricing',
    title: 'Telematics Data Integration for Usage-Based Pricing',
    description: 'Integrate telematics box data (driving behavior, mileage, braking patterns) into the MTPL pricing model for usage-based insurance discounts',
    userStory: 'As a product manager, I want telematics driving scores integrated into motor pricing so that safe drivers receive fair discounts and we improve risk selection',
    acceptanceCriteria: ['Ingest telematics data from connected devices', 'Calculate driving behavior score (0-100)', 'Apply usage-based discount of up to 30% for safe drivers'],
    storyPoints: 13,
    status: 'done',
    priority: 'high',
    owner: 'Alessandra Russo',
    tasks: ['task-004', 'task-005', 'task-006'],
    dependencies: [],
    plannedStart: '2025-01-20',
    plannedEnd: '2025-01-31',
    actualStart: '2025-01-20',
    actualEnd: '2025-01-30',
    blockers: []
  },
  {
    id: 'story-mtpl-003',
    featureId: 'feat-motor-pricing',
    iterationId: 'iter-pricing-2025-q1-3',
    teamId: 'team-pricing',
    title: 'ML Risk Segmentation Engine',
    description: 'Build ML-based risk segmentation engine using gradient boosting models to identify 50+ risk micro-segments for Motor portfolio optimization',
    userStory: 'As an actuarial analyst, I want an ML risk segmentation engine so that we can identify profitable micro-segments and optimize our Motor portfolio mix',
    acceptanceCriteria: ['Train gradient boosting model on 3+ years of claims history', 'Identify 50+ risk micro-segments with distinct loss ratios', 'Generate risk heat map by geography and vehicle type'],
    storyPoints: 21,
    status: 'in-progress',
    priority: 'high',
    owner: 'Alessandra Russo',
    tasks: ['task-007', 'task-008', 'task-009'],
    dependencies: [
      {
        id: 'dep-story-1',
        sourceStoryId: 'story-mtpl-003',
        targetStoryId: 'story-claims-001',
        type: 'related',
        description: 'Risk segmentation model benefits from Nat Cat claims data for flood/hail exposure modeling'
      }
    ],
    plannedStart: '2025-02-03',
    plannedEnd: '2025-02-14',
    actualStart: '2025-02-03',
    blockers: []
  },
  {
    id: 'story-claims-001',
    featureId: 'feat-natcat-settlement',
    iterationId: 'iter-claims-2025-q1-3',
    teamId: 'team-claims',
    title: 'AI Photo Damage Assessment for Hail Claims',
    description: 'Implement computer vision model to assess vehicle and property damage from policyholder-submitted photos for hail-related Nat Cat claims',
    userStory: 'As a claims adjuster, I want AI to automatically assess damage severity from photos so that I can fast-track hail claims and reduce settlement time',
    acceptanceCriteria: ['Classify damage severity (minor/moderate/severe/total loss) with 90%+ accuracy', 'Estimate repair cost from photos within ±15% of actual', `Auto-route claims above ${cs()}10K threshold to senior adjuster`],
    storyPoints: 18,
    status: 'in-progress',
    priority: 'critical',
    owner: 'Andrea Rossi',
    tasks: ['task-010', 'task-011'],
    dependencies: [],
    plannedStart: '2025-02-03',
    plannedEnd: '2025-02-14',
    actualStart: '2025-02-04',
    blockers: ['Waiting for labeled training dataset from claims archive']
  },
  {
    id: 'story-health-001',
    featureId: 'feat-health-modular',
    iterationId: 'iter-pricing-2025-q1-3',
    teamId: 'team-health-digital',
    title: 'Modular Health Product Configurator',
    description: 'Build the modular health product configurator allowing customers to select coverage modules (dental, vision, specialist visits, hospitalization) with real-time premium calculation',
    userStory: 'As a customer, I want to configure my health insurance by selecting individual coverage modules so that I only pay for the protections I need',
    acceptanceCriteria: ['10+ selectable coverage modules with real-time pricing', 'Digital Health provider network integration for digital booking', 'Family plan configuration with dependent management'],
    storyPoints: 16,
    status: 'in-progress',
    priority: 'high',
    owner: 'Giulia Conti',
    tasks: ['task-012'],
    dependencies: [],
    plannedStart: '2025-02-03',
    plannedEnd: '2025-02-21',
    actualStart: '2025-02-05',
    blockers: []
  }
];

// ===================== TASKS =====================

export const tasks: Task[] = [
  // Story: MTPL Base Pricing Model
  {
    id: 'task-001',
    storyId: 'story-mtpl-001',
    title: 'Implement multi-class risk rating engine',
    description: 'Build the core risk classification calculation engine supporting multiple merit classes as per regulatory requirements, including class transition rules and risk history integration',
    type: 'development',
    status: 'done',
    assigneeId: 'tm-001',
    estimatedHours: 24,
    actualHours: 22,
    remainingHours: 0,
    priority: 'high',
    plannedStart: '2025-01-06',
    plannedEnd: '2025-01-10',
    actualStart: '2025-01-06',
    actualEnd: '2025-01-09',
    blockedBy: [],
    dailyRate: 850
  },
  {
    id: 'task-002',
    storyId: 'story-mtpl-001',
    title: 'Build territorial risk coefficient database',
    description: 'Create and populate the territorial risk coefficient database for all regions based on historical claims frequency and severity data',
    type: 'development',
    status: 'done',
    assigneeId: 'tm-003',
    estimatedHours: 16,
    actualHours: 18,
    remainingHours: 0,
    priority: 'medium',
    plannedStart: '2025-01-08',
    plannedEnd: '2025-01-13',
    actualStart: '2025-01-08',
    actualEnd: '2025-01-14',
    blockedBy: [],
    dailyRate: 580
  },
  {
    id: 'task-003',
    storyId: 'story-mtpl-001',
    title: 'Regulatory compliance validation and documentation',
    description: 'Implement regulatory compliance checks on all pricing outputs, generate mandatory documentation, and validate against regulatory test cases',
    type: 'testing',
    status: 'done',
    assigneeId: 'tm-004',
    estimatedHours: 12,
    actualHours: 14,
    remainingHours: 0,
    priority: 'high',
    plannedStart: '2025-01-13',
    plannedEnd: '2025-01-17',
    actualStart: '2025-01-14',
    actualEnd: '2025-01-17',
    blockedBy: ['task-001'],
    dailyRate: 480
  },
  // Story: Telematics Integration
  {
    id: 'task-004',
    storyId: 'story-mtpl-002',
    title: 'Build telematics data ingestion pipeline',
    description: 'Create real-time data pipeline to ingest driving behavior data from telematics connected devices including GPS, accelerometer, and OBD-II data',
    type: 'development',
    status: 'done',
    assigneeId: 'tm-002',
    estimatedHours: 20,
    actualHours: 18,
    remainingHours: 0,
    priority: 'high',
    plannedStart: '2025-01-20',
    plannedEnd: '2025-01-24',
    actualStart: '2025-01-20',
    actualEnd: '2025-01-23',
    blockedBy: [],
    dailyRate: 620
  },
  {
    id: 'task-005',
    storyId: 'story-mtpl-002',
    title: 'Implement driving behavior scoring algorithm',
    description: 'Develop the driving behavior scoring algorithm (0-100 scale) based on braking patterns, speed adherence, night driving, and annual mileage from telematics data',
    type: 'development',
    status: 'done',
    assigneeId: 'tm-002',
    estimatedHours: 24,
    actualHours: 22,
    remainingHours: 0,
    priority: 'high',
    plannedStart: '2025-01-24',
    plannedEnd: '2025-01-29',
    actualStart: '2025-01-24',
    actualEnd: '2025-01-28',
    blockedBy: ['task-004'],
    dailyRate: 620
  },
  {
    id: 'task-006',
    storyId: 'story-mtpl-002',
    title: 'Usage-based discount calculation and validation',
    description: 'Implement the usage-based discount calculation applying up to 30% premium reduction for safe drivers, with validation against actuarial loss ratio targets',
    type: 'testing',
    status: 'done',
    assigneeId: 'tm-004',
    estimatedHours: 10,
    actualHours: 10,
    remainingHours: 0,
    priority: 'medium',
    plannedStart: '2025-01-29',
    plannedEnd: '2025-01-31',
    actualStart: '2025-01-29',
    actualEnd: '2025-01-31',
    blockedBy: ['task-005'],
    dailyRate: 480
  },
  // Story: ML Risk Segmentation
  {
    id: 'task-007',
    storyId: 'story-mtpl-003',
    title: 'Prepare 3-year claims history dataset for ML training',
    description: 'Extract, clean, and prepare 3+ years of Motor claims history data including claims frequency, severity, fraud indicators, and geographical distribution for ML model training',
    type: 'development',
    status: 'done',
    assigneeId: 'tm-002',
    estimatedHours: 16,
    actualHours: 18,
    remainingHours: 0,
    priority: 'high',
    plannedStart: '2025-02-03',
    plannedEnd: '2025-02-05',
    actualStart: '2025-02-03',
    actualEnd: '2025-02-06',
    blockedBy: [],
    dailyRate: 620
  },
  {
    id: 'task-008',
    storyId: 'story-mtpl-003',
    title: 'Train gradient boosting risk segmentation model',
    description: 'Train and validate XGBoost gradient boosting model to identify 50+ risk micro-segments with statistically significant loss ratio differences across Motor portfolio',
    type: 'development',
    status: 'in-progress',
    assigneeId: 'tm-002',
    estimatedHours: 32,
    actualHours: 18,
    remainingHours: 14,
    priority: 'high',
    plannedStart: '2025-02-06',
    plannedEnd: '2025-02-12',
    actualStart: '2025-02-06',
    blockedBy: ['task-007'],
    dailyRate: 620
  },
  {
    id: 'task-009',
    storyId: 'story-mtpl-003',
    title: 'Build risk heat map visualization dashboard',
    description: 'Create interactive risk heat map dashboard showing Motor risk micro-segments by Italian geography, vehicle type, and driver profile for portfolio optimization decisions',
    type: 'development',
    status: 'todo',
    assigneeId: 'tm-003',
    estimatedHours: 16,
    actualHours: 0,
    remainingHours: 16,
    priority: 'medium',
    plannedStart: '2025-02-10',
    plannedEnd: '2025-02-14',
    blockedBy: ['task-008'],
    dailyRate: 580
  },
  // Story: AI Photo Damage Assessment
  {
    id: 'task-010',
    storyId: 'story-claims-001',
    title: 'Train computer vision model for vehicle hail damage classification',
    description: 'Train CNN-based computer vision model on labeled dataset of 50K+ vehicle damage photos to classify hail damage severity and estimate repair costs',
    type: 'development',
    status: 'in-progress',
    assigneeId: 'tm-006',
    estimatedHours: 40,
    actualHours: 22,
    remainingHours: 18,
    priority: 'high',
    plannedStart: '2025-02-03',
    plannedEnd: '2025-02-12',
    actualStart: '2025-02-04',
    blockedBy: [],
    dailyRate: 600
  },
  {
    id: 'task-011',
    storyId: 'story-claims-001',
    title: 'Build automated claims triage workflow engine',
    description: 'Implement the automated claims triage workflow routing Nat Cat claims based on AI damage assessment to appropriate settlement tracks (auto-settle, standard, complex)',
    type: 'development',
    status: 'todo',
    assigneeId: 'tm-007',
    estimatedHours: 24,
    actualHours: 0,
    remainingHours: 24,
    priority: 'high',
    plannedStart: '2025-02-10',
    plannedEnd: '2025-02-14',
    blockedBy: ['task-010'],
    dailyRate: 560
  },
  // Story: Health Product Configurator
  {
    id: 'task-012',
    storyId: 'story-health-001',
    title: 'Build modular coverage selection UI with real-time pricing',
    description: 'Implement the frontend modular health product configurator with drag-and-drop coverage modules, real-time premium calculation, and Digital Health provider network display',
    type: 'development',
    status: 'in-progress',
    assigneeId: 'tm-009',
    estimatedHours: 32,
    actualHours: 14,
    remainingHours: 18,
    priority: 'high',
    plannedStart: '2025-02-05',
    plannedEnd: '2025-02-14',
    actualStart: '2025-02-05',
    blockedBy: [],
    dailyRate: 640
  }
];

// ===================== DEPENDENCIES =====================

export const dependencies: Dependency[] = [
  {
    id: 'dep-001',
    level: 'feature',
    sourceId: 'feat-motor-pricing',
    sourceName: 'AI/ML Motor Pricing Engine',
    sourceType: 'feature',
    targetId: 'feat-natcat-settlement',
    targetName: 'Nat Cat Claims Settlement Automation',
    targetType: 'feature',
    type: 'data-dependency',
    health: 'yellow',
    description: 'Motor pricing engine requires Nat Cat exposure and claims frequency data from the claims settlement system to correctly price flood and hail risk in MTPL policies',
    impactIfDelayed: 'Motor pricing in Nat Cat-exposed regions (Emilia-Romagna, Veneto) will use outdated exposure models, potentially underpricing risk by 8-12%',
    financialImpact: 3200000,
    scheduleImpactDays: 30,
    owner: 'Giacomo Carbonari',
    mitigationPlan: 'Use interim Nat Cat exposure data from reinsurance partner Munich Re until internal model is ready',
    createdDate: '2025-01-10',
    lastUpdated: '2025-02-05'
  },
  {
    id: 'dep-002',
    level: 'feature',
    sourceId: 'feat-health-modular',
    sourceName: 'Modular Health Insurance Product',
    sourceType: 'feature',
    targetId: 'feat-motor-pricing',
    targetName: 'AI/ML Motor Pricing Engine',
    targetType: 'feature',
    type: 'api-dependency',
    health: 'green',
    description: 'Health product configurator uses the same pricing API patterns and microservice architecture established by the Motor pricing engine team',
    impactIfDelayed: 'Health product launch delayed by 3 weeks, missing cross-sell window during spring motor renewal season',
    financialImpact: 1800000,
    scheduleImpactDays: 21,
    owner: 'Sergio Pedranzini',
    mitigationPlan: 'Health team can build interim pricing service using existing monolith API, migrate later',
    createdDate: '2025-01-15',
    lastUpdated: '2025-02-01'
  },
  {
    id: 'dep-003',
    level: 'task',
    sourceId: 'task-008',
    sourceName: 'Train gradient boosting risk segmentation model',
    sourceType: 'task',
    targetId: 'task-010',
    targetName: 'Train computer vision model for vehicle hail damage classification',
    targetType: 'task',
    type: 'data-dependency',
    health: 'red',
    description: 'Risk segmentation model needs labeled Nat Cat claims data that the computer vision model is currently being trained on — shared training data dependency',
    impactIfDelayed: 'Risk segmentation accuracy for Nat Cat-exposed segments drops from target 92% to ~78%, undermining pricing confidence',
    financialImpact: 1500000,
    scheduleImpactDays: 14,
    owner: 'Alessandra Russo',
    mitigationPlan: 'Use preliminary labeled dataset (30K photos) for initial model training, retrain with full dataset when available',
    createdDate: '2025-02-03',
    lastUpdated: '2025-02-10'
  }
];

// ===================== FINANCIAL SNAPSHOTS =====================

export const financialSnapshots: FinancialSnapshot[] = [
  {
    id: 'fin-snap-motor-q1',
    entityType: 'art',
    entityId: 'art-motor',
    entityName: 'Motor Insurance ART',
    snapshotDate: '2025-02-10',
    period: 'pi',
    totalBudget: 1800000,
    allocatedBudget: 1650000,
    contingency: 150000,
    actualSpend: 920000,
    laborCost: 680000,
    vendorCost: 120000,
    infrastructureCost: 85000,
    otherCosts: 35000,
    forecastAtCompletion: 1720000,
    estimateToComplete: 800000,
    varianceAtCompletion: 80000,
    plannedValue: 1100000,
    earnedValue: 980000,
    actualCost: 920000,
    scheduleVariance: -120000,
    costVariance: 60000,
    schedulePerformanceIndex: 0.89,
    costPerformanceIndex: 1.07,
    projectedROI: 285,
    roiConfidence: 78,
    paybackMonths: 8,
    currency: `${cs()}`
  },
  {
    id: 'fin-snap-nonmotor-q1',
    entityType: 'art',
    entityId: 'art-nonmotor',
    entityName: 'Non-Motor & Property ART',
    snapshotDate: '2025-02-10',
    period: 'pi',
    totalBudget: 2200000,
    allocatedBudget: 2000000,
    contingency: 200000,
    actualSpend: 1150000,
    laborCost: 850000,
    vendorCost: 180000,
    infrastructureCost: 90000,
    otherCosts: 30000,
    forecastAtCompletion: 2350000,
    estimateToComplete: 1200000,
    varianceAtCompletion: -150000,
    plannedValue: 1400000,
    earnedValue: 1180000,
    actualCost: 1150000,
    scheduleVariance: -220000,
    costVariance: 30000,
    schedulePerformanceIndex: 0.84,
    costPerformanceIndex: 1.03,
    projectedROI: 320,
    roiConfidence: 72,
    paybackMonths: 10,
    currency: `${cs()}`
  }
];

// ===================== RISK REGISTER =====================

export const riskRegister: RiskRegisterEntry[] = [
  {
    id: 'risk-001',
    level: 'portfolio',
    entityId: 'epic-natcat-claims',
    entityName: 'AI-Powered Nat Cat Claims Model',
    title: 'Nat Cat Exposure Concentration Risk',
    description: 'Increasing frequency and severity of natural catastrophe events (floods in Emilia-Romagna, hailstorms in Veneto/Lombardia) could exceed reinsurance capacity and delay AI model training due to volume surge',
    category: 'external',
    probability: 'high',
    impact: 'high',
    riskScore: 9,
    status: 'mitigating',
    owner: 'Chief Risk Officer',
    mitigationPlan: `Increase reinsurance cover by ${cs()}200m, accelerate AI claims triage deployment, implement geographical exposure limits in underwriting guidelines`,
    contingencyPlan: 'Activate emergency claims task force, invoke Cat XL reinsurance layer, suspend new business in affected provinces temporarily',
    triggerConditions: [`Nat Cat losses exceed ${cs()}150m in a single quarter`, 'Claims backlog exceeds 10,000 open claims', 'Reinsurance capacity utilization exceeds 85%'],
    financialExposure: 45000000,
    scheduleExposureDays: 60,
    identifiedDate: '2024-11-15',
    targetResolutionDate: '2025-06-30',
    linkedDependencies: ['dep-001']
  },
  {
    id: 'risk-002',
    level: 'portfolio',
    entityId: 'art-motor',
    entityName: 'Motor Insurance ART',
    title: 'Regulatory Capital Pressure',
    description: 'Enhanced regulatory solvency requirements and potential stress test scenarios could require additional capital buffers, constraining technology investment budget',
    category: 'external',
    probability: 'medium',
    impact: 'high',
    riskScore: 7,
    status: 'analyzing',
    owner: 'Luca Zaccherini — CFO',
    mitigationPlan: 'Maintain solvency ratio above 200% with dynamic hedging, optimize capital allocation across business lines, accelerate de-risking in Life savings portfolio',
    contingencyPlan: `Defer ${cs()}50m of non-critical tech investments to 2028, issue subordinated debt instrument, reduce dividend payout ratio`,
    triggerConditions: ['Solvency ratio drops below 180%', 'Regulator issues adverse stress test results', 'Interest rate volatility exceeds 200bps'],
    financialExposure: 85000000,
    scheduleExposureDays: 90,
    identifiedDate: '2025-01-05',
    targetResolutionDate: '2025-09-30',
    linkedDependencies: []
  },
  {
    id: 'risk-003',
    level: 'art',
    entityId: 'art-digital',
    entityName: 'Digital & Distribution ART',
    title: 'Tech Talent Shortage — AI/ML Engineers',
    description: 'Difficulty recruiting 400 planned tech hires, particularly AI/ML engineers and data scientists in the competitive Italian and European market, could delay AI deployment roadmap',
    category: 'resource',
    probability: 'high',
    impact: 'medium',
    riskScore: 7,
    status: 'mitigating',
    owner: 'Roberto Fiorini — Head of Technology',
    mitigationPlan: 'Partner with University of Bologna and Politecnico di Milano for talent pipeline, establish Enterprise Tech Academy, offer competitive packages with stock options',
    contingencyPlan: 'Engage external AI consultancy firms (Accenture, Reply) for interim capacity, reduce AI model scope to critical pricing and claims use cases only',
    triggerConditions: ['Tech hiring falls below 60% of quarterly target', 'AI/ML engineer attrition exceeds 15%', 'Key project milestones missed due to staffing gaps'],
    financialExposure: 12000000,
    scheduleExposureDays: 45,
    identifiedDate: '2025-01-20',
    targetResolutionDate: '2025-12-31',
    linkedDependencies: ['dep-003']
  }
];

// ===================== OKR ALIGNMENTS =====================

export const okrAlignments: OKRAlignment[] = [
  {
    id: 'align-001',
    okrId: 'okr-portfolio-profitability',
    okrLevel: 'portfolio',
    linkedEntityType: 'epic',
    linkedEntityId: 'epic-natcat-claims',
    linkedEntityName: 'AI-Powered Nat Cat Claims Model',
    contributionWeight: 40,
    lastUpdated: '2025-02-01'
  },
  {
    id: 'align-002',
    okrId: 'okr-portfolio-offering',
    okrLevel: 'portfolio',
    linkedEntityType: 'epic',
    linkedEntityId: 'epic-health-platform',
    linkedEntityName: 'Phygital Health Platform',
    contributionWeight: 45,
    lastUpdated: '2025-02-01'
  },
  {
    id: 'align-003',
    okrId: 'okr-portfolio-distribution',
    okrLevel: 'portfolio',
    linkedEntityType: 'epic',
    linkedEntityId: 'epic-agency-crm',
    linkedEntityName: 'Agency CRM Modernization',
    contributionWeight: 50,
    lastUpdated: '2025-02-01'
  },
  {
    id: 'align-004',
    okrId: 'okr-portfolio-profitability',
    okrLevel: 'portfolio',
    linkedEntityType: 'feature',
    linkedEntityId: 'feat-motor-pricing',
    linkedEntityName: 'AI/ML Motor Pricing Engine',
    contributionWeight: 25,
    lastUpdated: '2025-02-05'
  }
];

// ===================== COMPLETE PORTFOLIO EXPORT =====================

export const safe6Portfolio: SAFe6Portfolio = {
  strategicThemes,
  valueStreams,
  portfolioEpics,
  portfolioOKRs,
  portfolioKPIs,
  solutionTrains: [],
  capabilities: [],
  arts,
  programIncrements,
  features,
  artKPIs: arts.flatMap(art => art.kpis),
  teams,
  iterations,
  stories,
  tasks,
  teamMembers,
  dependencies,
  financialSnapshots,
  riskRegister,
  okrAlignments,
  kpiMetricStreams: []
};

// ===================== HELPER FUNCTIONS =====================

export function getProjectHierarchy(epicId: string) {
  const epic = portfolioEpics.find(e => e.id === epicId);
  if (!epic) return null;
  
  const epicFeatures = features.filter(f => f.epicId === epicId);
  const epicStories = stories.filter(s => epicFeatures.some(f => f.id === s.featureId));
  const epicTasks = tasks.filter(t => epicStories.some(s => s.id === t.storyId));
  const epicDeps = dependencies.filter(d => 
    d.sourceId === epicId || 
    epicFeatures.some(f => f.id === d.sourceId) ||
    epicStories.some(s => s.id === d.sourceId) ||
    epicTasks.some(t => t.id === d.sourceId)
  );
  
  return {
    epic,
    features: epicFeatures,
    stories: epicStories,
    tasks: epicTasks,
    dependencies: epicDeps,
    financials: financialSnapshots.filter(f => f.entityId === epicId),
    risks: riskRegister.filter(r => r.entityId === epicId || epicFeatures.some(f => f.id === r.entityId))
  };
}

export function getTeamMemberById(id: string): TeamMember | undefined {
  return teamMembers.find(tm => tm.id === id);
}

export function calculateTaskSlippage(taskId: string): { days: number; costImpact: number } {
  const task = tasks.find(t => t.id === taskId);
  if (!task || !task.actualEnd) return { days: 0, costImpact: 0 };
  
  const planned = new Date(task.plannedEnd);
  const actual = new Date(task.actualEnd);
  const days = Math.ceil((actual.getTime() - planned.getTime()) / (1000 * 60 * 60 * 24));
  const costImpact = days > 0 ? days * task.dailyRate : 0;
  
  return { days, costImpact };
}

export function getDownstreamImpact(entityId: string): Dependency[] {
  return dependencies.filter(d => d.targetId === entityId);
}

export function getUpstreamDependencies(entityId: string): Dependency[] {
  return dependencies.filter(d => d.sourceId === entityId);
}
