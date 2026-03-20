import { getActiveCurrencySymbol } from './utils';

function cs() { return getActiveCurrencySymbol(); }

// Comprehensive SAFe 6.0 Project Data Model
// This provides full depth: Portfolio Epic → Features → Stories → Tasks
// With Resources, Milestones, Dependencies, and Financials

// ============ TYPE DEFINITIONS ============

export interface Resource {
  id: string;
  name: string;
  role: 'RTE' | 'PM' | 'PO' | 'Architect' | 'Developer' | 'QA' | 'BA' | 'Scrum Master';
  allocation: number; // 0-100 percentage
  team: string;
  costRate: number; // daily rate in ${cs()}
}

export interface Milestone {
  id: string;
  name: string;
  targetDate: string;
  status: 'completed' | 'on-track' | 'at-risk' | 'missed';
  deliverables: string[];
  piNumber: number; // Which PI this belongs to
}

export interface Dependency {
  id: string;
  sourceProjectId: string;
  targetProjectId: string;
  name?: string;
  sourceFeatureId?: string;
  targetFeatureId?: string;
  type: 'blocks' | 'blocked-by' | 'related' | 'data-dependency' | 'api-dependency';
  health: 'green' | 'yellow' | 'red';
  description: string;
  impactIfDelayed: string;
  financialImpact?: number; // ${cs()} impact if delayed
}

export interface Financials {
  budget: number;
  spent: number;
  forecast: number;
  currency: string;
  laborCost: number;
  vendorCost: number;
  infrastructureCost: number;
  contingency: number;
  roi: {
    projected: number;
    confidence: number;
    paybackMonths: number;
  };
}

export interface Task {
  id: string;
  storyId: string;
  title: string;
  description: string;
  status: 'todo' | 'in-progress' | 'done' | 'blocked';
  assignee: string;
  estimatedHours: number;
  actualHours: number;
  priority: 'low' | 'medium' | 'high';
  // Optional schedule fields - computed by enrichment layer if not provided
  plannedStart?: string;
  plannedEnd?: string;
  actualStart?: string;
  actualEnd?: string;
  blockedBy?: string[]; // Task IDs this is blocked by
}

export interface Story {
  id: string;
  featureId: string;
  title: string;
  description: string;
  acceptanceCriteria: string[];
  storyPoints: number;
  status: 'backlog' | 'ready' | 'in-progress' | 'done' | 'accepted';
  sprint: number;
  assignedTeam: string;
  tasks: Task[];
}

export interface Feature {
  id: string;
  epicId: string;
  title: string;
  description: string;
  benefitHypothesis: string;
  acceptanceCriteria: string[];
  wsjfScore: number; // Weighted Shortest Job First
  status: 'funnel' | 'analyzing' | 'backlog' | 'implementing' | 'done';
  targetPI: number;
  stories: Story[];
  dependencies: string[]; // Feature IDs this depends on
}

export interface SAFeProject {
  id: string;
  name: string;
  description: string;
  bu: 'Motor Insurance' | 'Non-Motor Insurance' | 'Health Insurance' | 'Life Insurance' | 'Agency Network' | 'Distribution' | 'Corporate & Holding';
  portfolioTheme: string;
  artName: string; // Agile Release Train name
  
  // SAFe Stage
  safeStage: 'funnel' | 'reviewing' | 'analyzing' | 'backlog' | 'implementing' | 'done';
  
  // Status & Priority
  status: 'green' | 'amber' | 'red';
  priority: 'critical' | 'high' | 'medium' | 'low';
  
  // Timing
  startDate: string;
  targetEndDate: string;
  currentPI: number; // Current Program Increment (1-4)
  totalPIs: number;
  
  // Hierarchy
  features: Feature[];
  
  // Resources
  resources: Resource[];
  totalFTE: number;
  
  // Milestones
  milestones: Milestone[];
  
  // Dependencies (cross-project)
  dependencies: Dependency[];
  
  // Financials
  financials: Financials;
  
  // AI & VRO
  aiRecommendations: string[];
  vroInsights: string[];
  pmoDataFeeds: string[];
  riskFlags: string[];
  
  // Metrics
  velocity: number; // Story points per sprint
  burndownHealth: number; // 0-100
  qualityScore: number; // 0-100
}

// ============ PROJECT DATA ============
// 18 Insurance Group insurance transformation projects (3 per segment)

export const safeProjects: SAFeProject[] = [
  // ============ MOTOR INSURANCE (3 projects) ============
  {
    id: 'proj-motor-pricing',
    name: 'AI/ML Motor Pricing Engine',
    description: 'Deploying machine learning for MTPL pricing with 130+ rating variables, telematics integration, and bonus-malus optimization. Transforms traditional actuarial pricing into real-time AI-driven tariff computation for 10M+ motor policies.',
    bu: 'Motor Insurance',
    portfolioTheme: 'AI & Advanced Analytics',
    artName: 'Motor Pricing ART',
    safeStage: 'implementing',
    status: 'amber',
    priority: 'critical',
    startDate: '2025-01-15',
    targetEndDate: '2026-06-30',
    currentPI: 3,
    totalPIs: 6,
    features: [
      {
        id: 'feat-mp-realtime-api',
        epicId: 'proj-motor-pricing',
        title: 'Real-Time Pricing API',
        description: 'Sub-second MTPL pricing API serving agency and digital channels with 130+ variables',
        benefitHypothesis: 'Reduce quote-to-bind time from 15 minutes to under 30 seconds, improving conversion by 18%',
        acceptanceCriteria: ['Response time <200ms at p99', 'Support 130+ rating variables', 'A/B testing capability for pricing models', 'Full audit trail for Regulatory compliance'],
        wsjfScore: 34,
        status: 'implementing',
        targetPI: 3,
        stories: [
          {
            id: 'story-mp-001',
            featureId: 'feat-mp-realtime-api',
            title: 'MTPL rating variable ingestion pipeline',
            description: 'Ingest and validate 130+ rating variables from ANIA database, vehicle registry, and claims history',
            acceptanceCriteria: ['Load ANIA tariff tables', 'Validate vehicle data against PRA', 'Apply bonus-malus class correctly', 'Handle missing data gracefully'],
            storyPoints: 13,
            status: 'done',
            sprint: 7,
            assignedTeam: 'Pricing Data Team',
            tasks: [
              { id: 'task-mp-001', storyId: 'story-mp-001', title: 'ANIA data connector', description: 'Build ANIA tariff data ingestion pipeline', status: 'done', assignee: 'Marco Rossi', estimatedHours: 16, actualHours: 14, priority: 'high' },
              { id: 'task-mp-002', storyId: 'story-mp-001', title: 'Vehicle registry integration', description: 'Connect to Motorizzazione Civile for vehicle data', status: 'done', assignee: 'Giulia Bianchi', estimatedHours: 12, actualHours: 15, priority: 'high' },
              { id: 'task-mp-003', storyId: 'story-mp-001', title: 'Bonus-malus calculator', description: 'Implement CU class calculation with Bersani law support', status: 'done', assignee: 'Alessandro Ferrari', estimatedHours: 8, actualHours: 10, priority: 'high' }
            ]
          },
          {
            id: 'story-mp-002',
            featureId: 'feat-mp-realtime-api',
            title: 'ML model serving infrastructure',
            description: 'Deploy gradient boosted model for real-time scoring with feature store integration',
            acceptanceCriteria: ['Model latency <50ms', 'Feature store freshness <1 hour', 'Model versioning and rollback', 'Shadow mode for new models'],
            storyPoints: 21,
            status: 'in-progress',
            sprint: 8,
            assignedTeam: 'ML Platform Team',
            tasks: [
              { id: 'task-mp-004', storyId: 'story-mp-002', title: 'Feature store setup', description: 'Configure Feast feature store for real-time features', status: 'done', assignee: 'Luca Moretti', estimatedHours: 20, actualHours: 22, priority: 'high' },
              { id: 'task-mp-005', storyId: 'story-mp-002', title: 'Model deployment pipeline', description: 'MLflow-based model registry and serving', status: 'in-progress', assignee: 'Chiara Romano', estimatedHours: 24, actualHours: 16, priority: 'high' },
              { id: 'task-mp-006', storyId: 'story-mp-002', title: 'A/B testing framework', description: 'Traffic splitting for champion-challenger models', status: 'todo', assignee: 'Marco Rossi', estimatedHours: 16, actualHours: 0, priority: 'medium' }
            ]
          }
        ],
        dependencies: ['feat-mp-telematics']
      },
      {
        id: 'feat-mp-telematics',
        epicId: 'proj-motor-pricing',
        title: 'Telematics Data Pipeline',
        description: 'Real-time ingestion of driving behavior data from Enterprise telematics devices for usage-based pricing',
        benefitHypothesis: 'Improve loss ratio by 3-5 points through behavior-based risk segmentation',
        acceptanceCriteria: ['Process 500M+ daily telematics events', 'Derive 25+ driving scores', 'GDPR-compliant data handling', 'Real-time risk scoring'],
        wsjfScore: 30,
        status: 'implementing',
        targetPI: 3,
        stories: [
          {
            id: 'story-mp-003',
            featureId: 'feat-mp-telematics',
            title: 'Telematics event streaming',
            description: 'Kafka-based streaming pipeline for device events from 10M+ vehicles',
            acceptanceCriteria: ['Handle 500M events/day', 'Event deduplication', 'Schema validation', 'Dead letter queue for failures'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 8,
            assignedTeam: 'Data Engineering',
            tasks: [
              { id: 'task-mp-007', storyId: 'story-mp-003', title: 'Kafka cluster scaling', description: 'Scale Kafka to handle telematics throughput', status: 'done', assignee: 'Stefano Colombo', estimatedHours: 12, actualHours: 10, priority: 'high' },
              { id: 'task-mp-008', storyId: 'story-mp-003', title: 'Event schema registry', description: 'Avro schema for telematics events', status: 'in-progress', assignee: 'Valentina Ricci', estimatedHours: 8, actualHours: 5, priority: 'medium' }
            ]
          },
          {
            id: 'story-mp-004',
            featureId: 'feat-mp-telematics',
            title: 'Driving behavior scoring model',
            description: 'ML model to derive driving scores from raw telematics data',
            acceptanceCriteria: ['25+ behavior metrics', 'Score stability over 30 days', 'Explainability for agents', 'Validated against claims data'],
            storyPoints: 21,
            status: 'ready',
            sprint: 9,
            assignedTeam: 'ML Platform Team',
            tasks: [
              { id: 'task-mp-009', storyId: 'story-mp-004', title: 'Feature engineering pipeline', description: 'Extract driving features from raw GPS/accelerometer data', status: 'todo', assignee: 'Chiara Romano', estimatedHours: 32, actualHours: 0, priority: 'high' },
              { id: 'task-mp-010', storyId: 'story-mp-004', title: 'Score validation framework', description: 'Validate scores against historical claims frequency', status: 'todo', assignee: 'Luca Moretti', estimatedHours: 16, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-mp-segmentation',
        epicId: 'proj-motor-pricing',
        title: 'Risk Segmentation Model',
        description: 'Advanced customer segmentation combining traditional actuarial factors with behavioral and telematics data',
        benefitHypothesis: `Identify 15% of portfolio currently mispriced, recovering ${cs()}40M in premium adequacy`,
        acceptanceCriteria: ['Segment 10M+ policies', 'Gini coefficient >0.45', 'Regulatory regulatory approval', 'Integration with agency quoting tools'],
        wsjfScore: 26,
        status: 'analyzing',
        targetPI: 4,
        stories: [
          {
            id: 'story-mp-005',
            featureId: 'feat-mp-segmentation',
            title: 'Segmentation model development',
            description: 'Build XGBoost segmentation model with actuarial constraints',
            acceptanceCriteria: ['Train on 5 years of claims data', 'Regulatory-compliant variables only', 'Backtesting framework'],
            storyPoints: 21,
            status: 'backlog',
            sprint: 10,
            assignedTeam: 'Actuarial Analytics',
            tasks: []
          }
        ],
        dependencies: ['feat-mp-telematics', 'feat-mp-realtime-api']
      }
    ],
    resources: [
      { id: 'res-mp-001', name: 'Marco Rossi', role: 'RTE', allocation: 100, team: 'Motor Pricing ART', costRate: 850 },
      { id: 'res-mp-002', name: 'Chiara Romano', role: 'Architect', allocation: 80, team: 'ML Platform Team', costRate: 900 },
      { id: 'res-mp-003', name: 'Luca Moretti', role: 'Developer', allocation: 100, team: 'ML Platform Team', costRate: 700 },
      { id: 'res-mp-004', name: 'Giulia Bianchi', role: 'PO', allocation: 100, team: 'Pricing Data Team', costRate: 750 }
    ],
    totalFTE: 6.5,
    milestones: [
      { id: 'ms-mp-001', name: 'PI 2 Demo - Pricing MVP', targetDate: '2025-06-15', status: 'completed', deliverables: ['Basic MTPL pricing API', 'Traditional variable set'], piNumber: 2 },
      { id: 'ms-mp-002', name: 'PI 3 Demo - Telematics Integration', targetDate: '2025-09-20', status: 'at-risk', deliverables: ['Telematics data pipeline', 'Behavior scores'], piNumber: 3 },
      { id: 'ms-mp-003', name: 'PI 4 Demo - ML Scoring', targetDate: '2025-12-15', status: 'on-track', deliverables: ['Full ML pricing model', 'A/B testing live'], piNumber: 4 },
      { id: 'ms-mp-004', name: 'Production Launch', targetDate: '2026-06-30', status: 'on-track', deliverables: ['Full rollout to agency network', 'Legacy pricing decommission'], piNumber: 6 }
    ],
    dependencies: [
      { id: 'dep-mp-001', sourceProjectId: 'proj-motor-pricing', targetProjectId: 'proj-motor-telematics', type: 'data-dependency', health: 'yellow', description: 'Requires telematics driving scores from Smart Move platform', impactIfDelayed: 'Cannot deploy behavior-based pricing models', financialImpact: 3500000 },
      { id: 'dep-mp-002', sourceProjectId: 'proj-motor-pricing', targetProjectId: 'proj-agency-crm', type: 'api-dependency', health: 'green', description: 'Pricing API must integrate with agency quoting workflow', impactIfDelayed: 'Agents cannot access new pricing in CRM', financialImpact: 1200000 }
    ],
    financials: {
      budget: 12000000,
      spent: 5800000,
      forecast: 12500000,
      currency: `${cs()}`,
      laborCost: 5200000,
      vendorCost: 1800000,
      infrastructureCost: 1400000,
      contingency: 1000000,
      roi: { projected: 65000000, confidence: 75, paybackMonths: 18 }
    },
    aiRecommendations: [
      'Telematics pipeline dependency on yellow - recommend daily standups with Smart Move team',
      'ML model accuracy plateauing at Gini 0.42 - consider adding external data sources (weather, traffic)',
      'Resource utilization at 95% - risk of burnout, recommend 1 additional ML engineer for PI 4'
    ],
    vroInsights: [
      'VRO pattern: Competitors with ML pricing show 3-5pt loss ratio improvement within 12 months',
      `Value tracking: Current model backtesting shows ${cs()}40M premium adequacy recovery potential`,
      'Risk-adjusted timeline: 68% confidence in June 2026 delivery based on telematics dependency'
    ],
    pmoDataFeeds: [
      'Jira: 52 stories completed, 14 in progress, 22 in backlog',
      'MLflow: 47 model experiments tracked, best Gini 0.42',
      'Grafana: API latency p99 at 180ms (target <200ms)'
    ],
    riskFlags: [
      'Telematics data pipeline dependency degraded to yellow',
      'Regulatory regulatory review pending for ML-based pricing variables',
      'Key ML architect (Chiara Romano) has competing priorities with Nat Cat project'
    ],
    velocity: 45,
    burndownHealth: 78,
    qualityScore: 88
  },

  {
    id: 'proj-motor-telematics',
    name: 'Smart Move Telematics Platform',
    description: 'Single integrated device for telematics data collection and electronic toll payment, serving 10M+ insured vehicles. Platform consolidates driving behavior analytics, crash detection, and stolen vehicle recovery.',
    bu: 'Motor Insurance',
    portfolioTheme: 'Connected Insurance',
    artName: 'Connected Vehicles ART',
    safeStage: 'implementing',
    status: 'green',
    priority: 'high',
    startDate: '2025-02-01',
    targetEndDate: '2026-03-31',
    currentPI: 3,
    totalPIs: 5,
    features: [
      {
        id: 'feat-mt-device',
        epicId: 'proj-motor-telematics',
        title: 'Next-Gen Telematics Device',
        description: 'Hardware and firmware for combined telematics, toll, and crash detection device',
        benefitHypothesis: 'Reduce device cost by 30% while adding toll functionality, increasing customer adoption by 25%',
        acceptanceCriteria: ['Combined telematics + Telepass functionality', 'OTA firmware updates', 'Battery life >3 years', 'E-call compliance'],
        wsjfScore: 32,
        status: 'implementing',
        targetPI: 3,
        stories: [
          {
            id: 'story-mt-001',
            featureId: 'feat-mt-device',
            title: 'Device firmware v3.0',
            description: 'New firmware supporting dual-mode telematics and toll transponder',
            acceptanceCriteria: ['Simultaneous GPS and toll functions', 'Power consumption <50mA', 'Crash detection sensitivity calibrated', 'OTA update mechanism'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 8,
            assignedTeam: 'IoT Engineering',
            tasks: [
              { id: 'task-mt-001', storyId: 'story-mt-001', title: 'Dual-mode radio stack', description: 'Implement combined DSRC and cellular radio firmware', status: 'done', assignee: 'Roberto Conti', estimatedHours: 24, actualHours: 28, priority: 'high' },
              { id: 'task-mt-002', storyId: 'story-mt-001', title: 'Power management optimization', description: 'Reduce standby power for 3-year battery life', status: 'in-progress', assignee: 'Francesca Marino', estimatedHours: 16, actualHours: 10, priority: 'high' }
            ]
          },
          {
            id: 'story-mt-002',
            featureId: 'feat-mt-device',
            title: 'Crash detection algorithm',
            description: 'ML-based crash detection with false positive reduction',
            acceptanceCriteria: ['Detection accuracy >98%', 'False positive rate <0.1%', 'Automatic e-call trigger', 'Severity classification'],
            storyPoints: 13,
            status: 'ready',
            sprint: 9,
            assignedTeam: 'IoT Engineering',
            tasks: [
              { id: 'task-mt-003', storyId: 'story-mt-002', title: 'Accelerometer signal processing', description: 'Edge ML model for crash event classification', status: 'todo', assignee: 'Roberto Conti', estimatedHours: 20, actualHours: 0, priority: 'high' },
              { id: 'task-mt-004', storyId: 'story-mt-002', title: 'E-call integration', description: 'Automatic emergency call with location data', status: 'todo', assignee: 'Elisa Gallo', estimatedHours: 12, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-mt-platform',
        epicId: 'proj-motor-telematics',
        title: 'Telematics Cloud Platform',
        description: 'Scalable cloud platform for processing telematics data from 10M+ devices',
        benefitHypothesis: `Enable real-time fleet-wide analytics driving ${cs()}20M+ in data monetization`,
        acceptanceCriteria: ['Process 1B+ events/day', '99.9% uptime SLA', 'Real-time dashboards', 'API for third-party integrations'],
        wsjfScore: 28,
        status: 'implementing',
        targetPI: 2,
        stories: [
          {
            id: 'story-mt-003',
            featureId: 'feat-mt-platform',
            title: 'Event processing pipeline',
            description: 'Scalable event processing for telematics data streams',
            acceptanceCriteria: ['Handle burst traffic 3x average', 'Event ordering guarantees', 'Geographic partitioning', 'Real-time aggregations'],
            storyPoints: 21,
            status: 'done',
            sprint: 6,
            assignedTeam: 'Platform Engineering',
            tasks: [
              { id: 'task-mt-005', storyId: 'story-mt-003', title: 'Kafka Streams topology', description: 'Design and implement stream processing topology', status: 'done', assignee: 'Andrea Lombardi', estimatedHours: 24, actualHours: 20, priority: 'high' },
              { id: 'task-mt-006', storyId: 'story-mt-003', title: 'Geographic sharding', description: 'Partition processing by Italian region', status: 'done', assignee: 'Simone Costa', estimatedHours: 16, actualHours: 18, priority: 'medium' }
            ]
          }
        ],
        dependencies: []
      }
    ],
    resources: [
      { id: 'res-mt-001', name: 'Roberto Conti', role: 'Architect', allocation: 100, team: 'IoT Engineering', costRate: 850 },
      { id: 'res-mt-002', name: 'Francesca Marino', role: 'Developer', allocation: 100, team: 'IoT Engineering', costRate: 650 },
      { id: 'res-mt-003', name: 'Andrea Lombardi', role: 'PO', allocation: 100, team: 'Connected Vehicles ART', costRate: 750 },
      { id: 'res-mt-004', name: 'Simone Costa', role: 'Developer', allocation: 80, team: 'Platform Engineering', costRate: 600 }
    ],
    totalFTE: 5.0,
    milestones: [
      { id: 'ms-mt-001', name: 'Platform MVP', targetDate: '2025-06-30', status: 'completed', deliverables: ['Cloud platform live', '1M devices connected'], piNumber: 2 },
      { id: 'ms-mt-002', name: 'Device v3.0 Certification', targetDate: '2025-10-15', status: 'on-track', deliverables: ['CE certification', 'Toll interoperability'], piNumber: 3 },
      { id: 'ms-mt-003', name: 'Full Rollout', targetDate: '2026-03-31', status: 'on-track', deliverables: ['10M devices migrated', 'Legacy device sunset'], piNumber: 5 }
    ],
    dependencies: [
      { id: 'dep-mt-001', sourceProjectId: 'proj-motor-telematics', targetProjectId: 'proj-motor-pricing', type: 'related', health: 'green', description: 'Driving scores feed into pricing engine', impactIfDelayed: 'Pricing engine limited to traditional variables only', financialImpact: 2000000 }
    ],
    financials: {
      budget: 8000000,
      spent: 3800000,
      forecast: 7800000,
      currency: `${cs()}`,
      laborCost: 3200000,
      vendorCost: 1500000,
      infrastructureCost: 1200000,
      contingency: 600000,
      roi: { projected: 35000000, confidence: 82, paybackMonths: 14 }
    },
    aiRecommendations: [
      'Device certification timeline on track - maintain vendor relationship with hardware supplier',
      'Consider edge computing for crash detection to reduce cloud latency',
      'Toll integration testing with Telepass scheduled for PI 3 - critical path item'
    ],
    vroInsights: [
      'Market leadership: Enterprise is largest telematics insurer in Europe with 10M+ devices',
      `Revenue opportunity: Toll integration adds ${cs()}15/device/year in ancillary revenue`,
      'Competitive moat: Proprietary driving data is 5+ year strategic advantage'
    ],
    pmoDataFeeds: [
      'Jira: 38 stories completed, 8 in progress, 12 in backlog',
      'AWS IoT: 4.2M devices currently connected',
      'Grafana: 99.97% platform uptime last 30 days'
    ],
    riskFlags: [],
    velocity: 42,
    burndownHealth: 92,
    qualityScore: 90
  },

  {
    id: 'proj-motor-claims',
    name: 'Motor Claims Digitalization',
    description: 'End-to-end digital motor claims journey from FNOL through settlement. Includes AI-powered damage assessment from photos, automated body shop network integration, and real-time claims tracking for policyholders.',
    bu: 'Motor Insurance',
    portfolioTheme: 'Claims Excellence',
    artName: 'Claims Digital ART',
    safeStage: 'implementing',
    status: 'green',
    priority: 'high',
    startDate: '2025-03-01',
    targetEndDate: '2025-12-31',
    currentPI: 2,
    totalPIs: 4,
    features: [
      {
        id: 'feat-mc-fnol',
        epicId: 'proj-motor-claims',
        title: 'Digital FNOL & Photo Assessment',
        description: 'Mobile-first claims notification with AI damage assessment from smartphone photos',
        benefitHypothesis: 'Reduce FNOL processing time from 3 days to 15 minutes, cut claims handling cost by 25%',
        acceptanceCriteria: ['Photo-based damage assessment accuracy >85%', 'FNOL completion <10 minutes', 'Multi-language support (IT/EN/DE)', 'Integration with CONSAP database'],
        wsjfScore: 35,
        status: 'implementing',
        targetPI: 2,
        stories: [
          {
            id: 'story-mc-001',
            featureId: 'feat-mc-fnol',
            title: 'Mobile FNOL flow',
            description: 'Step-by-step mobile claims notification with photo upload',
            acceptanceCriteria: ['Guided photo capture with quality validation', 'CAI (Constatazione Amichevole) digital form', 'GPS location capture', 'Offline mode support'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 6,
            assignedTeam: 'Mobile Claims Team',
            tasks: [
              { id: 'task-mc-001', storyId: 'story-mc-001', title: 'Photo capture component', description: 'React Native camera component with damage guidance overlay', status: 'done', assignee: 'Paolo Gentile', estimatedHours: 16, actualHours: 14, priority: 'high' },
              { id: 'task-mc-002', storyId: 'story-mc-001', title: 'Digital CAI form', description: 'Electronic version of amicable claim form', status: 'in-progress', assignee: 'Laura Ferrara', estimatedHours: 12, actualHours: 8, priority: 'high' },
              { id: 'task-mc-003', storyId: 'story-mc-001', title: 'CONSAP integration', description: 'Check counterparty insurance validity', status: 'todo', assignee: 'Matteo Russo', estimatedHours: 8, actualHours: 0, priority: 'medium' }
            ]
          },
          {
            id: 'story-mc-002',
            featureId: 'feat-mc-fnol',
            title: 'AI damage estimation',
            description: 'Computer vision model to estimate repair costs from vehicle photos',
            acceptanceCriteria: ['Damage severity classification', 'Part identification', 'Cost estimate within ±15% of expert', 'Fraud indicator flags'],
            storyPoints: 21,
            status: 'ready',
            sprint: 7,
            assignedTeam: 'AI Claims Team',
            tasks: [
              { id: 'task-mc-004', storyId: 'story-mc-002', title: 'Training data pipeline', description: 'Prepare labeled dataset from historical claims photos', status: 'done', assignee: 'Elena Vitale', estimatedHours: 20, actualHours: 24, priority: 'high' },
              { id: 'task-mc-005', storyId: 'story-mc-002', title: 'CNN model training', description: 'Fine-tune ResNet for vehicle damage classification', status: 'todo', assignee: 'Elena Vitale', estimatedHours: 32, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-mc-bodyshop',
        epicId: 'proj-motor-claims',
        title: 'Body Shop Network Integration',
        description: 'Digital integration with 3,000+ authorized repair shops for automated repair scheduling and cost management',
        benefitHypothesis: 'Reduce average repair cycle time by 40% and negotiate 10% better repair rates',
        acceptanceCriteria: ['Real-time shop availability', 'Automated repair authorization', 'Digital repair tracking', 'Quality feedback loop'],
        wsjfScore: 24,
        status: 'backlog',
        targetPI: 3,
        stories: [
          {
            id: 'story-mc-003',
            featureId: 'feat-mc-bodyshop',
            title: 'Body shop portal',
            description: 'Web portal for repair shops to receive assignments and submit invoices',
            acceptanceCriteria: ['Digital work order receipt', 'Photo-based repair progress updates', 'Electronic invoice submission', 'SLA tracking'],
            storyPoints: 13,
            status: 'backlog',
            sprint: 9,
            assignedTeam: 'Claims Integration Team',
            tasks: []
          }
        ],
        dependencies: ['feat-mc-fnol']
      }
    ],
    resources: [
      { id: 'res-mc-001', name: 'Paolo Gentile', role: 'PM', allocation: 100, team: 'Claims Digital ART', costRate: 800 },
      { id: 'res-mc-002', name: 'Laura Ferrara', role: 'Developer', allocation: 100, team: 'Mobile Claims Team', costRate: 650 },
      { id: 'res-mc-003', name: 'Elena Vitale', role: 'Architect', allocation: 80, team: 'AI Claims Team', costRate: 850 }
    ],
    totalFTE: 4.0,
    milestones: [
      { id: 'ms-mc-001', name: 'Digital FNOL Beta', targetDate: '2025-07-31', status: 'on-track', deliverables: ['Mobile FNOL flow', 'Photo upload'], piNumber: 2 },
      { id: 'ms-mc-002', name: 'AI Assessment Live', targetDate: '2025-10-15', status: 'on-track', deliverables: ['Damage estimation model', 'Agent dashboard'], piNumber: 3 },
      { id: 'ms-mc-003', name: 'Full Digital Claims', targetDate: '2025-12-31', status: 'on-track', deliverables: ['Body shop integration', 'Real-time tracking'], piNumber: 4 }
    ],
    dependencies: [
      { id: 'dep-mc-001', sourceProjectId: 'proj-motor-claims', targetProjectId: 'proj-motor-telematics', type: 'data-dependency', health: 'green', description: 'Crash detection data from telematics triggers automatic FNOL', impactIfDelayed: 'Manual FNOL only, no proactive claims initiation', financialImpact: 800000 }
    ],
    financials: {
      budget: 6000000,
      spent: 2200000,
      forecast: 5800000,
      currency: `${cs()}`,
      laborCost: 1800000,
      vendorCost: 600000,
      infrastructureCost: 400000,
      contingency: 500000,
      roi: { projected: 25000000, confidence: 80, paybackMonths: 12 }
    },
    aiRecommendations: [
      'AI damage assessment training data quality is critical - invest in expert labeling',
      'Consider partnering with existing photo AI providers for faster time-to-market',
      'Body shop network digitalization requires change management program'
    ],
    vroInsights: [
      'Value pattern: Digital FNOL reduces average claims cost by 8-12% at leading European insurers',
      'Customer satisfaction: Digital claims filing increases NPS by 15-20 points',
      'Fraud detection: AI photo analysis catches 30% more staged claims'
    ],
    pmoDataFeeds: [
      'Jira: 22 stories completed, 6 in progress, 18 in backlog',
      'Firebase: Mobile app beta with 2,000 test users'
    ],
    riskFlags: [],
    velocity: 35,
    burndownHealth: 90,
    qualityScore: 85
  },

  // ============ NON-MOTOR INSURANCE (3 projects) ============
  {
    id: 'proj-nonmotor-natcat',
    name: 'Nat Cat Claims Settlement Model',
    description: 'AI-powered real-time natural catastrophe alerting system with automatic claims process orchestration. Integrates satellite imagery, weather data, and IoT sensors for proactive Nat Cat response across property, agriculture, and business interruption lines.',
    bu: 'Non-Motor Insurance',
    portfolioTheme: 'Climate Resilience',
    artName: 'Catastrophe Management ART',
    safeStage: 'implementing',
    status: 'amber',
    priority: 'critical',
    startDate: '2024-10-01',
    targetEndDate: '2026-06-30',
    currentPI: 4,
    totalPIs: 7,
    features: [
      {
        id: 'feat-nc-alerting',
        epicId: 'proj-nonmotor-natcat',
        title: 'Real-Time Nat Cat Alert System',
        description: 'AI-driven monitoring of weather, seismic, and flood data for proactive policyholder alerts',
        benefitHypothesis: 'Reduce Nat Cat claims severity by 15% through proactive policyholder warnings',
        acceptanceCriteria: ['Integration with Protezione Civile data', 'Alert delivery <5 minutes from event detection', 'Geographic precision to municipality level', 'Multi-channel delivery (SMS, push, email)'],
        wsjfScore: 38,
        status: 'implementing',
        targetPI: 4,
        stories: [
          {
            id: 'story-nc-001',
            featureId: 'feat-nc-alerting',
            title: 'Weather data integration',
            description: 'Real-time ingestion of meteorological data from ECMWF and Italian civil protection',
            acceptanceCriteria: ['ECMWF forecast data every 6 hours', 'Protezione Civile alerts in real-time', 'Historical event database', 'Geocoded event polygons'],
            storyPoints: 13,
            status: 'done',
            sprint: 10,
            assignedTeam: 'Nat Cat Data Team',
            tasks: [
              { id: 'task-nc-001', storyId: 'story-nc-001', title: 'ECMWF API integration', description: 'Ingest ECMWF weather forecast data', status: 'done', assignee: 'Giovanni Pellegrini', estimatedHours: 16, actualHours: 18, priority: 'high' },
              { id: 'task-nc-002', storyId: 'story-nc-001', title: 'Civil protection feed', description: 'Real-time feed from Protezione Civile', status: 'done', assignee: 'Silvia Marchetti', estimatedHours: 12, actualHours: 10, priority: 'high' },
              { id: 'task-nc-003', storyId: 'story-nc-001', title: 'Event geocoding engine', description: 'Map weather events to policy exposure areas', status: 'done', assignee: 'Davide Santoro', estimatedHours: 20, actualHours: 22, priority: 'high' }
            ]
          },
          {
            id: 'story-nc-002',
            featureId: 'feat-nc-alerting',
            title: 'Policyholder alert engine',
            description: 'Multi-channel alert system for policyholders in affected areas',
            acceptanceCriteria: ['SMS alert delivery <30 seconds', 'Push notification support', 'Alert severity levels', 'Opt-out management'],
            storyPoints: 8,
            status: 'in-progress',
            sprint: 12,
            assignedTeam: 'Communication Platform',
            tasks: [
              { id: 'task-nc-004', storyId: 'story-nc-002', title: 'Alert routing logic', description: 'Match events to affected policies and route alerts', status: 'done', assignee: 'Silvia Marchetti', estimatedHours: 12, actualHours: 14, priority: 'high' },
              { id: 'task-nc-005', storyId: 'story-nc-002', title: 'Multi-channel dispatcher', description: 'Send alerts via SMS, push, and email simultaneously', status: 'in-progress', assignee: 'Nicola Rizzo', estimatedHours: 16, actualHours: 10, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-nc-orchestrator',
        epicId: 'proj-nonmotor-natcat',
        title: 'Automatic Claims Process Orchestrator',
        description: 'Automated claims workflow triggered by Nat Cat events, including exposure assessment, reserve setting, and adjuster deployment',
        benefitHypothesis: 'Reduce Nat Cat claims settlement time from 90 days to 30 days',
        acceptanceCriteria: ['Automatic reserve estimation', 'Adjuster deployment optimization', 'Satellite damage assessment', 'Regulatory reporting (Regulatory Nat Cat)'],
        wsjfScore: 32,
        status: 'implementing',
        targetPI: 5,
        stories: [
          {
            id: 'story-nc-003',
            featureId: 'feat-nc-orchestrator',
            title: 'Exposure assessment engine',
            description: 'Automatically calculate portfolio exposure when Nat Cat event detected',
            acceptanceCriteria: ['Cross-reference event area with policy locations', 'Estimate affected policy count', 'Calculate preliminary reserves', 'Generate Regulatory Nat Cat report'],
            storyPoints: 21,
            status: 'in-progress',
            sprint: 13,
            assignedTeam: 'Nat Cat Analytics',
            tasks: [
              { id: 'task-nc-006', storyId: 'story-nc-003', title: 'Geospatial policy matching', description: 'Match event polygons to geocoded policies', status: 'in-progress', assignee: 'Giovanni Pellegrini', estimatedHours: 24, actualHours: 15, priority: 'high' },
              { id: 'task-nc-007', storyId: 'story-nc-003', title: 'Reserve estimation model', description: 'ML model for preliminary Nat Cat reserve setting', status: 'todo', assignee: 'Davide Santoro', estimatedHours: 32, actualHours: 0, priority: 'high' }
            ]
          },
          {
            id: 'story-nc-004',
            featureId: 'feat-nc-orchestrator',
            title: 'Satellite damage assessment',
            description: 'Use satellite imagery to assess property damage after catastrophic events',
            acceptanceCriteria: ['Before/after satellite image comparison', 'Damage classification by building', 'Integration with loss adjuster mobile app', 'Automated severity scoring'],
            storyPoints: 21,
            status: 'backlog',
            sprint: 14,
            assignedTeam: 'Remote Sensing Team',
            tasks: []
          }
        ],
        dependencies: ['feat-nc-alerting']
      },
      {
        id: 'feat-nc-reinsurance',
        epicId: 'proj-nonmotor-natcat',
        title: 'Reinsurance Recovery Automation',
        description: 'Automated reinsurance treaty matching and recovery calculation for Nat Cat events',
        benefitHypothesis: `Accelerate reinsurance recovery by 60%, improving cash flow by ${cs()}50M annually`,
        acceptanceCriteria: ['Treaty matching engine', 'Automated bordereau generation', 'Recovery tracking dashboard', 'Multi-treaty waterfall calculation'],
        wsjfScore: 25,
        status: 'analyzing',
        targetPI: 6,
        stories: [
          {
            id: 'story-nc-005',
            featureId: 'feat-nc-reinsurance',
            title: 'Treaty matching engine',
            description: 'Automatically match claims to applicable reinsurance treaties',
            acceptanceCriteria: ['Support excess of loss and quota share treaties', 'Multi-layer matching', 'Currency conversion', 'Audit trail'],
            storyPoints: 13,
            status: 'backlog',
            sprint: 16,
            assignedTeam: 'Reinsurance Tech',
            tasks: []
          }
        ],
        dependencies: ['feat-nc-orchestrator']
      }
    ],
    resources: [
      { id: 'res-nc-001', name: 'Giovanni Pellegrini', role: 'RTE', allocation: 100, team: 'Catastrophe Management ART', costRate: 900 },
      { id: 'res-nc-002', name: 'Silvia Marchetti', role: 'PO', allocation: 100, team: 'Nat Cat Data Team', costRate: 800 },
      { id: 'res-nc-003', name: 'Davide Santoro', role: 'Architect', allocation: 100, team: 'Nat Cat Analytics', costRate: 850 },
      { id: 'res-nc-004', name: 'Nicola Rizzo', role: 'Developer', allocation: 80, team: 'Communication Platform', costRate: 650 }
    ],
    totalFTE: 7.5,
    milestones: [
      { id: 'ms-nc-001', name: 'Alert System MVP', targetDate: '2025-06-30', status: 'completed', deliverables: ['Weather data integration', 'Basic alert engine'], piNumber: 3 },
      { id: 'ms-nc-002', name: 'Alert System Full', targetDate: '2025-12-15', status: 'at-risk', deliverables: ['Multi-channel alerts', 'Policyholder app integration'], piNumber: 4 },
      { id: 'ms-nc-003', name: 'Claims Orchestrator', targetDate: '2026-03-31', status: 'on-track', deliverables: ['Automatic exposure assessment', 'Satellite damage analysis'], piNumber: 5 },
      { id: 'ms-nc-004', name: 'Full Nat Cat Platform', targetDate: '2026-06-30', status: 'on-track', deliverables: ['Reinsurance automation', 'End-to-end Nat Cat management'], piNumber: 7 }
    ],
    dependencies: [
      { id: 'dep-nc-001', sourceProjectId: 'proj-nonmotor-natcat', targetProjectId: 'proj-nonmotor-product', type: 'data-dependency', health: 'yellow', description: 'Requires updated risk maps and exposure data from Product Design Engineering', impactIfDelayed: 'Alert accuracy reduced without current risk maps', financialImpact: 4000000 },
      { id: 'dep-nc-002', sourceProjectId: 'proj-nonmotor-natcat', targetProjectId: 'proj-agency-crm', type: 'api-dependency', health: 'green', description: 'Agent notifications for affected clients routed through CRM', impactIfDelayed: 'Agents cannot proactively contact affected clients', financialImpact: 1500000 }
    ],
    financials: {
      budget: 15000000,
      spent: 7200000,
      forecast: 15800000,
      currency: `${cs()}`,
      laborCost: 6500000,
      vendorCost: 2500000,
      infrastructureCost: 2000000,
      contingency: 1500000,
      roi: { projected: 80000000, confidence: 72, paybackMonths: 20 }
    },
    aiRecommendations: [
      'CRITICAL: Italian Nat Cat mandatory insurance law (DDL 1182) deadline approaching - accelerate compliance features',
      'Satellite imagery vendor selection delayed - recommend parallel evaluation of Maxar and Planet',
      'Consider integration with EU Copernicus Emergency Management Service for free satellite data'
    ],
    vroInsights: [
      'Regulatory driver: Italian Nat Cat insurance becoming mandatory - massive market expansion',
      'Value pattern: Proactive alerts reduce average Nat Cat claim severity by 12-18% at peer insurers',
      'Strategic importance: Climate change increasing Nat Cat frequency 3% annually in Italy'
    ],
    pmoDataFeeds: [
      'Jira: 68 stories completed, 15 in progress, 35 in backlog',
      'Weather API: Processing 2.4M data points daily',
      'Alert System: 45,000 test alerts sent during simulation exercises'
    ],
    riskFlags: [
      'Multi-channel alert milestone at-risk due to SMS gateway vendor issues',
      'Italian Nat Cat mandatory insurance regulation timeline may accelerate',
      `Budget overrun of ${cs()}800K expected due to satellite imagery costs`
    ],
    velocity: 48,
    burndownHealth: 72,
    qualityScore: 84
  },

  {
    id: 'proj-nonmotor-product',
    name: 'Product Design Engineering',
    description: 'Dynamic pricing platform with new tariff variables, advanced risk maps, and weather analysis for Non-Motor lines including property, liability, and agriculture insurance.',
    bu: 'Non-Motor Insurance',
    portfolioTheme: 'Product Innovation',
    artName: 'Product Engineering ART',
    safeStage: 'implementing',
    status: 'green',
    priority: 'high',
    startDate: '2025-02-01',
    targetEndDate: '2026-01-31',
    currentPI: 3,
    totalPIs: 5,
    features: [
      {
        id: 'feat-np-riskmap',
        epicId: 'proj-nonmotor-product',
        title: 'Advanced Risk Mapping Engine',
        description: 'Granular risk maps combining geological, hydrological, and climate data for property underwriting',
        benefitHypothesis: 'Improve property pricing accuracy by 20%, reducing adverse selection',
        acceptanceCriteria: ['Municipality-level risk scores', 'Flood, earthquake, and landslide layers', 'Integration with ISPRA data', 'Annual refresh capability'],
        wsjfScore: 30,
        status: 'implementing',
        targetPI: 3,
        stories: [
          {
            id: 'story-np-001',
            featureId: 'feat-np-riskmap',
            title: 'ISPRA geological data integration',
            description: 'Ingest ISPRA geological hazard maps for seismic and hydrogeological risk',
            acceptanceCriteria: ['All Italian municipalities covered', 'Seismic zone classification', 'Landslide susceptibility data', 'Historical event overlay'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 8,
            assignedTeam: 'Risk Analytics',
            tasks: [
              { id: 'task-np-001', storyId: 'story-np-001', title: 'ISPRA data parser', description: 'Parse ISPRA shapefiles and raster data', status: 'done', assignee: 'Federico Mancini', estimatedHours: 16, actualHours: 14, priority: 'high' },
              { id: 'task-np-002', storyId: 'story-np-001', title: 'Risk score calculator', description: 'Composite risk score from multiple hazard layers', status: 'in-progress', assignee: 'Arianna Fabbri', estimatedHours: 20, actualHours: 12, priority: 'high' }
            ]
          },
          {
            id: 'story-np-002',
            featureId: 'feat-np-riskmap',
            title: 'Climate projection integration',
            description: 'Integrate IPCC climate projections for forward-looking risk assessment',
            acceptanceCriteria: ['RCP 4.5 and 8.5 scenarios', '10/25/50 year projections', 'Impact on flood and drought frequency', 'Visualizations for underwriters'],
            storyPoints: 13,
            status: 'ready',
            sprint: 9,
            assignedTeam: 'Climate Risk Team',
            tasks: [
              { id: 'task-np-003', storyId: 'story-np-002', title: 'IPCC data pipeline', description: 'Ingest and process IPCC scenario data for Italy', status: 'todo', assignee: 'Federico Mancini', estimatedHours: 24, actualHours: 0, priority: 'high' },
              { id: 'task-np-004', storyId: 'story-np-002', title: 'Risk projection model', description: 'Adjust current risk scores with climate projections', status: 'todo', assignee: 'Arianna Fabbri', estimatedHours: 20, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-np-dynamicpricing',
        epicId: 'proj-nonmotor-product',
        title: 'Dynamic Pricing Engine',
        description: 'Real-time pricing with weather-based adjustments and parametric triggers for Non-Motor products',
        benefitHypothesis: `Enable parametric insurance products generating ${cs()}30M new premium income`,
        acceptanceCriteria: ['Weather-indexed pricing', 'Parametric trigger definitions', 'Real-time premium calculation', 'Regulatory filing support'],
        wsjfScore: 28,
        status: 'analyzing',
        targetPI: 4,
        stories: [
          {
            id: 'story-np-003',
            featureId: 'feat-np-dynamicpricing',
            title: 'Weather-indexed pricing module',
            description: 'Adjust premiums based on real-time weather conditions and forecasts',
            acceptanceCriteria: ['Precipitation index for agriculture', 'Temperature index for energy', 'Wind speed for property', 'Automated trigger calculation'],
            storyPoints: 21,
            status: 'backlog',
            sprint: 11,
            assignedTeam: 'Pricing Innovation',
            tasks: []
          }
        ],
        dependencies: ['feat-np-riskmap']
      }
    ],
    resources: [
      { id: 'res-np-001', name: 'Federico Mancini', role: 'Architect', allocation: 100, team: 'Risk Analytics', costRate: 850 },
      { id: 'res-np-002', name: 'Arianna Fabbri', role: 'Developer', allocation: 100, team: 'Risk Analytics', costRate: 700 },
      { id: 'res-np-003', name: 'Tommaso De Luca', role: 'PO', allocation: 80, team: 'Product Engineering ART', costRate: 750 }
    ],
    totalFTE: 4.5,
    milestones: [
      { id: 'ms-np-001', name: 'Risk Maps v1', targetDate: '2025-07-31', status: 'on-track', deliverables: ['Seismic risk maps', 'Flood risk maps'], piNumber: 2 },
      { id: 'ms-np-002', name: 'Risk Maps v2 + Climate', targetDate: '2025-11-30', status: 'on-track', deliverables: ['Climate projections', 'Landslide maps'], piNumber: 3 },
      { id: 'ms-np-003', name: 'Dynamic Pricing Live', targetDate: '2026-01-31', status: 'on-track', deliverables: ['Weather-indexed pricing', 'Parametric products'], piNumber: 5 }
    ],
    dependencies: [
      { id: 'dep-np-001', sourceProjectId: 'proj-nonmotor-product', targetProjectId: 'proj-nonmotor-natcat', type: 'related', health: 'green', description: 'Risk maps shared with Nat Cat alerting for exposure assessment', impactIfDelayed: 'Nat Cat exposure assessment less accurate', financialImpact: 1500000 }
    ],
    financials: {
      budget: 9000000,
      spent: 3600000,
      forecast: 8800000,
      currency: `${cs()}`,
      laborCost: 3000000,
      vendorCost: 1200000,
      infrastructureCost: 800000,
      contingency: 700000,
      roi: { projected: 42000000, confidence: 78, paybackMonths: 16 }
    },
    aiRecommendations: [
      'Risk map granularity exceeding expectations - consider municipality-to-census-tract upgrade',
      'Parametric insurance products require Regulatory pre-approval - start filing process early',
      'Climate projection integration can leverage EU Copernicus Climate Data Store (free)'
    ],
    vroInsights: [
      `Market opportunity: Italian Nat Cat mandatory insurance creates ${cs()}5B+ addressable market`,
      `Competitive advantage: Granular risk maps enable adverse selection avoidance worth ${cs()}15M/year`,
      'Innovation: Parametric products are fastest-growing insurance segment in Europe (+35% YoY)'
    ],
    pmoDataFeeds: [
      'Jira: 32 stories completed, 8 in progress, 15 in backlog',
      'GIS Platform: 7,904 Italian municipalities mapped'
    ],
    riskFlags: [],
    velocity: 38,
    burndownHealth: 88,
    qualityScore: 92
  },

  {
    id: 'proj-nonmotor-portfolio',
    name: 'Portfolio Management & De-risking',
    description: 'Risk-return optimization platform across all Non-Motor lines of business. Provides portfolio-level analytics, concentration risk management, and strategic de-risking recommendations.',
    bu: 'Non-Motor Insurance',
    portfolioTheme: 'Risk Management',
    artName: 'Portfolio Analytics ART',
    safeStage: 'implementing',
    status: 'amber',
    priority: 'high',
    startDate: '2025-04-01',
    targetEndDate: '2026-03-31',
    currentPI: 2,
    totalPIs: 4,
    features: [
      {
        id: 'feat-pm-analytics',
        epicId: 'proj-nonmotor-portfolio',
        title: 'Portfolio Analytics Dashboard',
        description: 'Real-time portfolio performance analytics across all Non-Motor lines',
        benefitHypothesis: 'Enable data-driven portfolio decisions, improving combined ratio by 2 points',
        acceptanceCriteria: ['Loss ratio by line/region/product', 'Concentration risk heat maps', 'Trend analysis with forecasting', 'Executive reporting'],
        wsjfScore: 26,
        status: 'implementing',
        targetPI: 2,
        stories: [
          {
            id: 'story-pm-001',
            featureId: 'feat-pm-analytics',
            title: 'Loss ratio analytics engine',
            description: 'Real-time loss ratio calculation across dimensions',
            acceptanceCriteria: ['By line of business', 'By geographic region', 'By distribution channel', 'Quarterly trending'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 6,
            assignedTeam: 'Portfolio Data Team',
            tasks: [
              { id: 'task-pm-001', storyId: 'story-pm-001', title: 'Data warehouse queries', description: 'Optimized queries for loss ratio calculation', status: 'done', assignee: 'Emanuele Greco', estimatedHours: 16, actualHours: 18, priority: 'high' },
              { id: 'task-pm-002', storyId: 'story-pm-001', title: 'Dashboard visualizations', description: 'Power BI dashboards for portfolio metrics', status: 'in-progress', assignee: 'Beatrice Monti', estimatedHours: 20, actualHours: 12, priority: 'high' }
            ]
          },
          {
            id: 'story-pm-002',
            featureId: 'feat-pm-analytics',
            title: 'Concentration risk mapping',
            description: 'Geographic and sector concentration risk visualization',
            acceptanceCriteria: ['Heat maps by province', 'Sector concentration limits', 'PML calculation', 'Reinsurance adequacy check'],
            storyPoints: 13,
            status: 'ready',
            sprint: 7,
            assignedTeam: 'Risk Analytics',
            tasks: [
              { id: 'task-pm-003', storyId: 'story-pm-002', title: 'GIS integration', description: 'Map portfolio exposure on geographic grid', status: 'todo', assignee: 'Emanuele Greco', estimatedHours: 16, actualHours: 0, priority: 'high' },
              { id: 'task-pm-004', storyId: 'story-pm-002', title: 'PML calculation engine', description: 'Probable Maximum Loss by peril and region', status: 'todo', assignee: 'Beatrice Monti', estimatedHours: 24, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-pm-derisking',
        epicId: 'proj-nonmotor-portfolio',
        title: 'De-risking Recommendation Engine',
        description: 'AI-powered recommendations for portfolio optimization and risk reduction',
        benefitHypothesis: `Identify ${cs()}100M+ in portfolio improvements through systematic de-risking`,
        acceptanceCriteria: ['Automatic de-risking alerts', 'What-if scenario analysis', 'Reinsurance optimization', 'Board-ready reporting'],
        wsjfScore: 22,
        status: 'analyzing',
        targetPI: 3,
        stories: [
          {
            id: 'story-pm-003',
            featureId: 'feat-pm-derisking',
            title: 'What-if scenario engine',
            description: 'Simulate portfolio changes and their impact on risk metrics',
            acceptanceCriteria: ['Rate change simulation', 'Underwriting rule changes', 'Treaty structure optimization', 'Capital impact calculation'],
            storyPoints: 21,
            status: 'backlog',
            sprint: 9,
            assignedTeam: 'Portfolio Optimization',
            tasks: []
          }
        ],
        dependencies: ['feat-pm-analytics']
      }
    ],
    resources: [
      { id: 'res-pm-001', name: 'Emanuele Greco', role: 'PM', allocation: 100, team: 'Portfolio Analytics ART', costRate: 800 },
      { id: 'res-pm-002', name: 'Beatrice Monti', role: 'Developer', allocation: 100, team: 'Portfolio Data Team', costRate: 700 },
      { id: 'res-pm-003', name: 'Cristiano Esposito', role: 'BA', allocation: 80, team: 'Risk Analytics', costRate: 650 }
    ],
    totalFTE: 3.5,
    milestones: [
      { id: 'ms-pm-001', name: 'Analytics Dashboard MVP', targetDate: '2025-09-30', status: 'on-track', deliverables: ['Loss ratio analytics', 'Basic reporting'], piNumber: 2 },
      { id: 'ms-pm-002', name: 'Concentration Risk', targetDate: '2025-12-31', status: 'on-track', deliverables: ['Risk heat maps', 'PML calculations'], piNumber: 3 },
      { id: 'ms-pm-003', name: 'De-risking Engine', targetDate: '2026-03-31', status: 'on-track', deliverables: ['Scenario analysis', 'Optimization recommendations'], piNumber: 4 }
    ],
    dependencies: [
      { id: 'dep-pm-001', sourceProjectId: 'proj-nonmotor-portfolio', targetProjectId: 'proj-nonmotor-product', type: 'data-dependency', health: 'yellow', description: 'Requires risk maps from Product Design for concentration analysis', impactIfDelayed: 'Concentration analysis limited to historical data only', financialImpact: 2000000 }
    ],
    financials: {
      budget: 7000000,
      spent: 2100000,
      forecast: 7200000,
      currency: `${cs()}`,
      laborCost: 1800000,
      vendorCost: 600000,
      infrastructureCost: 400000,
      contingency: 500000,
      roi: { projected: 30000000, confidence: 74, paybackMonths: 18 }
    },
    aiRecommendations: [
      'Portfolio analytics showing concentration risk in Northern Italy property - recommend immediate review',
      'De-risking engine should incorporate Solvency II SCR optimization',
      'Consider real-time portfolio monitoring vs batch processing for faster response'
    ],
    vroInsights: [
      'Value pattern: Portfolio optimization at peer insurers yields 2-3pt combined ratio improvement',
      'Strategic alignment: Supports Enterprise target of 93% combined ratio by 2027',
      'Risk reduction: Systematic de-risking expected to reduce PML by 20%'
    ],
    pmoDataFeeds: [
      'Jira: 18 stories completed, 6 in progress, 12 in backlog',
      'Power BI: 15 active dashboard users during beta'
    ],
    riskFlags: [
      'Risk map dependency from Product Design project on yellow',
      'Data warehouse performance issues with large portfolio queries'
    ],
    velocity: 30,
    burndownHealth: 76,
    qualityScore: 82
  },

  // ============ HEALTH INSURANCE (3 projects) ============
  {
    id: 'proj-health-phygital',
    name: 'Phygital Health Platform',
    description: 'Omnichannel modular health insurance product platform combined with Health Services services. Enables seamless physical-digital health journey from policy purchase through care delivery, integrating insurance coverage with health service access.',
    bu: 'Health Insurance',
    portfolioTheme: 'Health Ecosystem',
    artName: 'Health Platform ART',
    safeStage: 'implementing',
    status: 'green',
    priority: 'high',
    startDate: '2025-01-15',
    targetEndDate: '2026-03-31',
    currentPI: 3,
    totalPIs: 5,
    features: [
      {
        id: 'feat-hp-modular',
        epicId: 'proj-health-phygital',
        title: 'Modular Health Product Engine',
        description: 'Configurable health insurance products with mix-and-match coverage modules',
        benefitHypothesis: 'Increase health policy attach rate by 40% through personalized product bundles',
        acceptanceCriteria: ['15+ coverage modules configurable', 'Real-time premium calculation', 'Cross-sell recommendations', 'Compliance with Italian health insurance regulation'],
        wsjfScore: 32,
        status: 'implementing',
        targetPI: 3,
        stories: [
          {
            id: 'story-hp-001',
            featureId: 'feat-hp-modular',
            title: 'Coverage module builder',
            description: 'Tool for product managers to configure health coverage modules',
            acceptanceCriteria: ['Define coverage limits', 'Set waiting periods', 'Configure exclusions', 'Price each module independently'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 8,
            assignedTeam: 'Health Product Team',
            tasks: [
              { id: 'task-hp-001', storyId: 'story-hp-001', title: 'Module configuration UI', description: 'React-based product configuration interface', status: 'done', assignee: 'Isabella Caruso', estimatedHours: 20, actualHours: 18, priority: 'high' },
              { id: 'task-hp-002', storyId: 'story-hp-001', title: 'Pricing engine integration', description: 'Connect module configs to actuarial pricing', status: 'in-progress', assignee: 'Lorenzo Parisi', estimatedHours: 16, actualHours: 10, priority: 'high' },
              { id: 'task-hp-003', storyId: 'story-hp-001', title: 'Compliance validation', description: 'Ensure product configurations meet regulatory requirements', status: 'todo', assignee: 'Sofia Amato', estimatedHours: 12, actualHours: 0, priority: 'medium' }
            ]
          },
          {
            id: 'story-hp-002',
            featureId: 'feat-hp-modular',
            title: 'Cross-sell recommendation engine',
            description: 'AI-driven recommendations for health coverage add-ons based on customer profile',
            acceptanceCriteria: ['Personalized recommendations', 'Conversion rate tracking', 'A/B testing support', 'GDPR-compliant profiling'],
            storyPoints: 13,
            status: 'ready',
            sprint: 9,
            assignedTeam: 'Health Product Team',
            tasks: [
              { id: 'task-hp-004', storyId: 'story-hp-002', title: 'Recommendation model', description: 'Collaborative filtering for health product recommendations', status: 'todo', assignee: 'Lorenzo Parisi', estimatedHours: 24, actualHours: 0, priority: 'high' },
              { id: 'task-hp-005', storyId: 'story-hp-002', title: 'A/B testing framework', description: 'Framework for testing recommendation strategies', status: 'todo', assignee: 'Isabella Caruso', estimatedHours: 12, actualHours: 0, priority: 'medium' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-hp-sisalute',
        epicId: 'proj-health-phygital',
        title: 'Health Services Service Integration',
        description: 'Seamless integration with Health Services network for health service access, appointment booking, and claims-free service delivery',
        benefitHypothesis: 'Reduce health claims processing cost by 35% through direct provider settlement',
        acceptanceCriteria: ['Direct booking at 6,000+ Health Services providers', 'Cashless service delivery', 'Real-time eligibility check', 'Digital health card'],
        wsjfScore: 30,
        status: 'implementing',
        targetPI: 3,
        stories: [
          {
            id: 'story-hp-003',
            featureId: 'feat-hp-sisalute',
            title: 'Provider booking API',
            description: 'Real-time appointment booking with Health Services network providers',
            acceptanceCriteria: ['Search by specialty and location', 'Real-time availability', 'Booking confirmation', 'Reminder notifications'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 7,
            assignedTeam: 'Integration Team',
            tasks: [
              { id: 'task-hp-006', storyId: 'story-hp-003', title: 'Health Services API connector', description: 'Connect to Health Services provider availability system', status: 'done', assignee: 'Mattia Fontana', estimatedHours: 16, actualHours: 18, priority: 'high' },
              { id: 'task-hp-007', storyId: 'story-hp-003', title: 'Eligibility verification', description: 'Real-time coverage check before booking', status: 'in-progress', assignee: 'Sofia Amato', estimatedHours: 12, actualHours: 8, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      }
    ],
    resources: [
      { id: 'res-hp-001', name: 'Isabella Caruso', role: 'PM', allocation: 100, team: 'Health Platform ART', costRate: 800 },
      { id: 'res-hp-002', name: 'Lorenzo Parisi', role: 'Architect', allocation: 100, team: 'Health Product Team', costRate: 850 },
      { id: 'res-hp-003', name: 'Sofia Amato', role: 'BA', allocation: 100, team: 'Health Product Team', costRate: 650 },
      { id: 'res-hp-004', name: 'Mattia Fontana', role: 'Developer', allocation: 80, team: 'Integration Team', costRate: 700 }
    ],
    totalFTE: 5.5,
    milestones: [
      { id: 'ms-hp-001', name: 'Product Engine MVP', targetDate: '2025-06-30', status: 'completed', deliverables: ['Basic module builder', 'Core pricing'], piNumber: 2 },
      { id: 'ms-hp-002', name: 'Health Services Integration', targetDate: '2025-10-31', status: 'on-track', deliverables: ['Provider booking', 'Eligibility check'], piNumber: 3 },
      { id: 'ms-hp-003', name: 'Full Phygital Launch', targetDate: '2026-03-31', status: 'on-track', deliverables: ['Cross-sell engine', 'Digital health card', 'Mobile app'], piNumber: 5 }
    ],
    dependencies: [
      { id: 'dep-hp-001', sourceProjectId: 'proj-health-phygital', targetProjectId: 'proj-life-protection', type: 'related', health: 'green', description: 'Health products bundled with life protection offerings', impactIfDelayed: 'Cannot launch health-life bundle products', financialImpact: 1800000 },
      { id: 'dep-hp-002', sourceProjectId: 'proj-health-phygital', targetProjectId: 'proj-health-integration', type: 'api-dependency', health: 'yellow', description: 'Depends on Health Services-Santagostino network unification', impactIfDelayed: 'Limited provider network at launch', financialImpact: 2500000 }
    ],
    financials: {
      budget: 10000000,
      spent: 4200000,
      forecast: 9800000,
      currency: `${cs()}`,
      laborCost: 3500000,
      vendorCost: 1500000,
      infrastructureCost: 1000000,
      contingency: 800000,
      roi: { projected: 45000000, confidence: 80, paybackMonths: 16 }
    },
    aiRecommendations: [
      'Health product adoption tracking shows strong demand for dental and optical modules',
      'Health Services provider network coverage gaps in Southern Italy - prioritize onboarding',
      'Consider wellness program integration to reduce claims frequency'
    ],
    vroInsights: [
      'Market growth: Italian health insurance market growing 8% annually',
      'Value pattern: Phygital health platforms show 25% higher retention at peer companies',
      'Strategic fit: Health is key growth pillar in Enterprise 2025-2027 plan'
    ],
    pmoDataFeeds: [
      'Jira: 42 stories completed, 10 in progress, 16 in backlog',
      'Health Services: 6,200 providers in network',
      'Analytics: 15,000 module configurations tested in sandbox'
    ],
    riskFlags: [],
    velocity: 40,
    burndownHealth: 88,
    qualityScore: 90
  },

  {
    id: 'proj-health-virtual',
    name: 'Virtual Care & Care Manager',
    description: 'Digital health advisory platform with telemedicine, AI-powered triage, and personalized care management. Combines virtual consultations with proactive health monitoring for Enterprise health policyholders.',
    bu: 'Health Insurance',
    portfolioTheme: 'Digital Health',
    artName: 'Digital Care ART',
    safeStage: 'implementing',
    status: 'green',
    priority: 'high',
    startDate: '2025-04-01',
    targetEndDate: '2026-01-31',
    currentPI: 2,
    totalPIs: 4,
    features: [
      {
        id: 'feat-hv-telemedicine',
        epicId: 'proj-health-virtual',
        title: 'Telemedicine Platform',
        description: 'Video consultation platform with integrated medical record sharing',
        benefitHypothesis: `Reduce unnecessary ER visits by 20% through virtual triage, saving ${cs()}8M annually`,
        acceptanceCriteria: ['HD video consultations', 'Multi-specialty support', 'Prescription generation', 'Medical record integration'],
        wsjfScore: 30,
        status: 'implementing',
        targetPI: 2,
        stories: [
          {
            id: 'story-hv-001',
            featureId: 'feat-hv-telemedicine',
            title: 'Video consultation module',
            description: 'WebRTC-based video consultation with screen sharing for medical imaging',
            acceptanceCriteria: ['Low-latency video (<150ms)', 'Screen sharing for test results', 'Session recording (with consent)', 'Mobile and desktop support'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 5,
            assignedTeam: 'Telehealth Team',
            tasks: [
              { id: 'task-hv-001', storyId: 'story-hv-001', title: 'WebRTC video engine', description: 'Build video consultation infrastructure', status: 'done', assignee: 'Antonio Bruno', estimatedHours: 24, actualHours: 26, priority: 'high' },
              { id: 'task-hv-002', storyId: 'story-hv-001', title: 'Doctor scheduling system', description: 'Appointment and availability management', status: 'in-progress', assignee: 'Margherita Serra', estimatedHours: 16, actualHours: 10, priority: 'high' }
            ]
          },
          {
            id: 'story-hv-002',
            featureId: 'feat-hv-telemedicine',
            title: 'E-prescription integration',
            description: 'Digital prescription generation compliant with Italian pharmacy regulations',
            acceptanceCriteria: ['SSN-compliant prescriptions', 'Pharmacy network integration', 'Drug interaction checking', 'Patient notification'],
            storyPoints: 8,
            status: 'ready',
            sprint: 6,
            assignedTeam: 'Telehealth Team',
            tasks: [
              { id: 'task-hv-003', storyId: 'story-hv-002', title: 'SSN prescription API', description: 'Integration with Sistema Sanitario Nazionale', status: 'todo', assignee: 'Antonio Bruno', estimatedHours: 20, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-hv-triage',
        epicId: 'proj-health-virtual',
        title: 'AI Triage & Care Navigation',
        description: 'AI-powered symptom assessment and care pathway recommendation',
        benefitHypothesis: 'Route 60% of care requests to appropriate channel automatically, reducing wait times by 50%',
        acceptanceCriteria: ['Symptom assessment chatbot', 'Urgency classification', 'Care pathway recommendations', 'Escalation to human triage'],
        wsjfScore: 26,
        status: 'analyzing',
        targetPI: 3,
        stories: [
          {
            id: 'story-hv-003',
            featureId: 'feat-hv-triage',
            title: 'Symptom assessment chatbot',
            description: 'Conversational AI for initial symptom evaluation',
            acceptanceCriteria: ['Cover 200+ symptoms', 'Medical accuracy validated by physicians', 'Multi-language (IT/EN)', 'Urgency scoring'],
            storyPoints: 21,
            status: 'backlog',
            sprint: 8,
            assignedTeam: 'AI Health Team',
            tasks: []
          }
        ],
        dependencies: ['feat-hv-telemedicine']
      }
    ],
    resources: [
      { id: 'res-hv-001', name: 'Antonio Bruno', role: 'Architect', allocation: 100, team: 'Digital Care ART', costRate: 850 },
      { id: 'res-hv-002', name: 'Margherita Serra', role: 'Developer', allocation: 100, team: 'Telehealth Team', costRate: 650 },
      { id: 'res-hv-003', name: 'Claudia Martini', role: 'PO', allocation: 100, team: 'Digital Care ART', costRate: 750 }
    ],
    totalFTE: 4.0,
    milestones: [
      { id: 'ms-hv-001', name: 'Telemedicine Beta', targetDate: '2025-08-31', status: 'on-track', deliverables: ['Video consultations', 'Doctor scheduling'], piNumber: 2 },
      { id: 'ms-hv-002', name: 'AI Triage Launch', targetDate: '2025-11-30', status: 'on-track', deliverables: ['Symptom chatbot', 'Care navigation'], piNumber: 3 },
      { id: 'ms-hv-003', name: 'Full Platform Launch', targetDate: '2026-01-31', status: 'on-track', deliverables: ['E-prescriptions', 'Care manager'], piNumber: 4 }
    ],
    dependencies: [
      { id: 'dep-hv-001', sourceProjectId: 'proj-health-virtual', targetProjectId: 'proj-health-phygital', type: 'api-dependency', health: 'green', description: 'Virtual care integrated into phygital health journey', impactIfDelayed: 'Virtual care operates as standalone service', financialImpact: 1200000 }
    ],
    financials: {
      budget: 6000000,
      spent: 1800000,
      forecast: 5800000,
      currency: `${cs()}`,
      laborCost: 1500000,
      vendorCost: 500000,
      infrastructureCost: 400000,
      contingency: 500000,
      roi: { projected: 22000000, confidence: 78, paybackMonths: 14 }
    },
    aiRecommendations: [
      'Telemedicine adoption accelerating post-COVID - consider expanding specialist network',
      'AI triage model should be validated by Italian medical board before launch',
      'Consider integration with wearable devices for proactive health monitoring'
    ],
    vroInsights: [
      'Market trend: Italian telemedicine market growing 15% annually',
      'Value pattern: Virtual care reduces average health claim cost by 12%',
      'Customer satisfaction: Digital health services increase NPS by 20+ points'
    ],
    pmoDataFeeds: [
      'Jira: 20 stories completed, 4 in progress, 14 in backlog',
      'Telemedicine: 500 beta consultations completed with 4.6/5 satisfaction'
    ],
    riskFlags: [],
    velocity: 32,
    burndownHealth: 90,
    qualityScore: 88
  },

  {
    id: 'proj-health-integration',
    name: 'Health Services-Santagostino Integration',
    description: 'Integration of Health Services welfare platform with Santagostino health center network to create Italy\'s leading phygital health ecosystem. Unifies provider network, medical records, and service delivery across both entities.',
    bu: 'Health Insurance',
    portfolioTheme: 'Health Ecosystem',
    artName: 'Health Integration ART',
    safeStage: 'implementing',
    status: 'amber',
    priority: 'high',
    startDate: '2025-03-01',
    targetEndDate: '2026-02-28',
    currentPI: 2,
    totalPIs: 4,
    features: [
      {
        id: 'feat-hi-network',
        epicId: 'proj-health-integration',
        title: 'Unified Provider Network',
        description: 'Merge Health Services and Santagostino provider databases into single searchable network',
        benefitHypothesis: 'Create Italy\'s largest integrated health network with 8,000+ providers',
        acceptanceCriteria: ['Single provider directory', 'Unified credentialing', 'Fee schedule harmonization', 'Quality metrics integration'],
        wsjfScore: 28,
        status: 'implementing',
        targetPI: 2,
        stories: [
          {
            id: 'story-hi-001',
            featureId: 'feat-hi-network',
            title: 'Provider data migration',
            description: 'Migrate and reconcile provider data from both platforms',
            acceptanceCriteria: ['Deduplicate providers', 'Standardize specialties taxonomy', 'Migrate fee schedules', 'Validate contact information'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 5,
            assignedTeam: 'Data Migration Team',
            tasks: [
              { id: 'task-hi-001', storyId: 'story-hi-001', title: 'Provider deduplication', description: 'Match and merge provider records across systems', status: 'done', assignee: 'Riccardo Neri', estimatedHours: 20, actualHours: 24, priority: 'high' },
              { id: 'task-hi-002', storyId: 'story-hi-001', title: 'Specialty taxonomy mapping', description: 'Harmonize specialty codes between platforms', status: 'in-progress', assignee: 'Giorgia Villa', estimatedHours: 12, actualHours: 8, priority: 'high' },
              { id: 'task-hi-003', storyId: 'story-hi-001', title: 'Fee schedule reconciliation', description: 'Align fee schedules across networks', status: 'todo', assignee: 'Riccardo Neri', estimatedHours: 16, actualHours: 0, priority: 'medium' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-hi-records',
        epicId: 'proj-health-integration',
        title: 'Integrated Medical Records',
        description: 'Unified medical record view across Health Services and Santagostino services',
        benefitHypothesis: 'Improve care coordination and reduce duplicate tests by 25%',
        acceptanceCriteria: ['GDPR-compliant data sharing', 'Patient consent management', 'Cross-platform record view', 'HL7 FHIR compliance'],
        wsjfScore: 24,
        status: 'analyzing',
        targetPI: 3,
        stories: [
          {
            id: 'story-hi-002',
            featureId: 'feat-hi-records',
            title: 'FHIR interoperability layer',
            description: 'HL7 FHIR API for medical record exchange between platforms',
            acceptanceCriteria: ['FHIR R4 compliance', 'Patient, Encounter, Observation resources', 'OAuth2 authorization', 'Audit logging'],
            storyPoints: 21,
            status: 'backlog',
            sprint: 8,
            assignedTeam: 'Health Interop Team',
            tasks: []
          }
        ],
        dependencies: ['feat-hi-network']
      }
    ],
    resources: [
      { id: 'res-hi-001', name: 'Riccardo Neri', role: 'PM', allocation: 100, team: 'Health Integration ART', costRate: 800 },
      { id: 'res-hi-002', name: 'Giorgia Villa', role: 'Developer', allocation: 100, team: 'Data Migration Team', costRate: 650 },
      { id: 'res-hi-003', name: 'Filippo Barbieri', role: 'Architect', allocation: 80, team: 'Health Interop Team', costRate: 850 }
    ],
    totalFTE: 3.5,
    milestones: [
      { id: 'ms-hi-001', name: 'Provider Network Unified', targetDate: '2025-09-30', status: 'at-risk', deliverables: ['Single directory', 'Fee harmonization'], piNumber: 2 },
      { id: 'ms-hi-002', name: 'Medical Records Integration', targetDate: '2025-12-31', status: 'on-track', deliverables: ['FHIR API', 'Cross-platform records'], piNumber: 3 },
      { id: 'ms-hi-003', name: 'Full Integration', targetDate: '2026-02-28', status: 'on-track', deliverables: ['Unified platform', 'Single patient experience'], piNumber: 4 }
    ],
    dependencies: [
      { id: 'dep-hi-001', sourceProjectId: 'proj-health-integration', targetProjectId: 'proj-health-phygital', type: 'blocks', health: 'yellow', description: 'Phygital health platform depends on unified provider network', impactIfDelayed: 'Phygital platform launches with limited provider network', financialImpact: 2500000 }
    ],
    financials: {
      budget: 5000000,
      spent: 1600000,
      forecast: 5300000,
      currency: `${cs()}`,
      laborCost: 1300000,
      vendorCost: 500000,
      infrastructureCost: 300000,
      contingency: 400000,
      roi: { projected: 18000000, confidence: 72, paybackMonths: 18 }
    },
    aiRecommendations: [
      'Provider deduplication taking longer than expected - consider fuzzy matching algorithms',
      'Fee schedule harmonization requires business stakeholder alignment - escalate to steering committee',
      'FHIR compliance will future-proof integration for Fascicolo Sanitario Elettronico (FSE)'
    ],
    vroInsights: [
      'Strategic value: Unified network creates defensible competitive moat in Italian health market',
      'Scale advantage: Combined network of 8,000+ providers is 3x nearest competitor',
      `Synergy tracking: ${cs()}15M annual synergy target from network unification`
    ],
    pmoDataFeeds: [
      'Jira: 15 stories completed, 4 in progress, 10 in backlog',
      'Data quality: 82% of provider records reconciled'
    ],
    riskFlags: [
      'Provider network unification milestone at-risk due to data quality issues',
      'Fee schedule harmonization requires sensitive commercial negotiations',
      `Budget overrun of ${cs()}300K expected due to data migration complexity`
    ],
    velocity: 28,
    burndownHealth: 72,
    qualityScore: 80
  },

  // ============ LIFE INSURANCE (3 projects) ============
  {
    id: 'proj-life-capitallight',
    name: 'Capital-Light Product Suite',
    description: 'Development of unit-linked and pure protection life insurance products to reduce Solvency II capital requirements. Shifts portfolio from traditional guaranteed products to capital-efficient structures.',
    bu: 'Life Insurance',
    portfolioTheme: 'Capital Optimization',
    artName: 'Life Product ART',
    safeStage: 'implementing',
    status: 'green',
    priority: 'high',
    startDate: '2025-02-01',
    targetEndDate: '2025-12-31',
    currentPI: 3,
    totalPIs: 4,
    features: [
      {
        id: 'feat-lc-unitlinked',
        epicId: 'proj-life-capitallight',
        title: 'Next-Gen Unit-Linked Platform',
        description: 'Flexible unit-linked products with ESG fund options and lifecycle investment strategies',
        benefitHypothesis: `Grow unit-linked GWP by ${cs()}500M while reducing SCR by 15%`,
        acceptanceCriteria: ['20+ fund options including ESG', 'Lifecycle auto-rebalancing', 'Real-time NAV calculation', 'PRIIP KID generation'],
        wsjfScore: 30,
        status: 'implementing',
        targetPI: 3,
        stories: [
          {
            id: 'story-lc-001',
            featureId: 'feat-lc-unitlinked',
            title: 'Fund management module',
            description: 'Administration of internal and external fund links',
            acceptanceCriteria: ['Fund NAV daily import', 'Switch processing', 'Fee calculation', 'Fund performance reporting'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 8,
            assignedTeam: 'Life Systems Team',
            tasks: [
              { id: 'task-lc-001', storyId: 'story-lc-001', title: 'NAV import pipeline', description: 'Daily NAV feed from asset managers', status: 'done', assignee: 'Vincenzo Palumbo', estimatedHours: 12, actualHours: 10, priority: 'high' },
              { id: 'task-lc-002', storyId: 'story-lc-001', title: 'Switch engine', description: 'Fund switching with validation rules', status: 'in-progress', assignee: 'Alessia Rinaldi', estimatedHours: 16, actualHours: 10, priority: 'high' },
              { id: 'task-lc-003', storyId: 'story-lc-001', title: 'Fee calculation module', description: 'Management fee, entry/exit fee computation', status: 'todo', assignee: 'Vincenzo Palumbo', estimatedHours: 12, actualHours: 0, priority: 'medium' }
            ]
          },
          {
            id: 'story-lc-002',
            featureId: 'feat-lc-unitlinked',
            title: 'PRIIP KID generator',
            description: 'Automated generation of PRIIP Key Information Documents',
            acceptanceCriteria: ['Comply with EU PRIIP regulation', 'Performance scenario calculations', 'Cost disclosure', 'Multi-language support (IT/EN/DE)'],
            storyPoints: 8,
            status: 'ready',
            sprint: 9,
            assignedTeam: 'Regulatory Compliance',
            tasks: [
              { id: 'task-lc-004', storyId: 'story-lc-002', title: 'KID template engine', description: 'PDF generation for PRIIP KID documents', status: 'todo', assignee: 'Alessia Rinaldi', estimatedHours: 16, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-lc-protection',
        epicId: 'proj-life-capitallight',
        title: 'Pure Protection Product Range',
        description: 'Term life and critical illness products with simplified underwriting',
        benefitHypothesis: `Capture ${cs()}200M protection gap with capital-efficient term products`,
        acceptanceCriteria: ['Term life up to 30 years', 'Critical illness cover', `Simplified underwriting for <${cs()}200K`, 'Accelerated issue for young lives'],
        wsjfScore: 26,
        status: 'implementing',
        targetPI: 2,
        stories: [
          {
            id: 'story-lc-003',
            featureId: 'feat-lc-protection',
            title: 'Simplified underwriting engine',
            description: 'Rules-based underwriting for standard risk profiles',
            acceptanceCriteria: ['Auto-accept 70% of applications', 'Medical questionnaire scoring', 'BMI and lifestyle factors', 'Referral for non-standard risks'],
            storyPoints: 13,
            status: 'done',
            sprint: 6,
            assignedTeam: 'Underwriting Tech',
            tasks: [
              { id: 'task-lc-005', storyId: 'story-lc-003', title: 'Underwriting rules engine', description: 'Drools-based rules for life underwriting', status: 'done', assignee: 'Pietro Valenti', estimatedHours: 20, actualHours: 22, priority: 'high' },
              { id: 'task-lc-006', storyId: 'story-lc-003', title: 'Medical scoring algorithm', description: 'Score medical questionnaire responses', status: 'done', assignee: 'Giuliana Leone', estimatedHours: 16, actualHours: 14, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      }
    ],
    resources: [
      { id: 'res-lc-001', name: 'Vincenzo Palumbo', role: 'PM', allocation: 100, team: 'Life Product ART', costRate: 800 },
      { id: 'res-lc-002', name: 'Alessia Rinaldi', role: 'Developer', allocation: 100, team: 'Life Systems Team', costRate: 700 },
      { id: 'res-lc-003', name: 'Pietro Valenti', role: 'Architect', allocation: 80, team: 'Underwriting Tech', costRate: 850 },
      { id: 'res-lc-004', name: 'Giuliana Leone', role: 'BA', allocation: 60, team: 'Regulatory Compliance', costRate: 650 }
    ],
    totalFTE: 4.5,
    milestones: [
      { id: 'ms-lc-001', name: 'Protection Products Live', targetDate: '2025-07-31', status: 'completed', deliverables: ['Term life product', 'Simplified underwriting'], piNumber: 2 },
      { id: 'ms-lc-002', name: 'Unit-Linked Platform', targetDate: '2025-10-31', status: 'on-track', deliverables: ['Fund management', 'NAV processing'], piNumber: 3 },
      { id: 'ms-lc-003', name: 'Full Product Suite', targetDate: '2025-12-31', status: 'on-track', deliverables: ['ESG funds', 'PRIIP KIDs', 'Lifecycle strategies'], piNumber: 4 }
    ],
    dependencies: [
      { id: 'dep-lc-001', sourceProjectId: 'proj-life-capitallight', targetProjectId: 'proj-life-protection', type: 'related', health: 'green', description: 'Capital-light products feed into protection bundling platform', impactIfDelayed: 'Bundling limited to existing product range', financialImpact: 1500000 }
    ],
    financials: {
      budget: 8000000,
      spent: 3800000,
      forecast: 7800000,
      currency: `${cs()}`,
      laborCost: 3200000,
      vendorCost: 800000,
      infrastructureCost: 600000,
      contingency: 600000,
      roi: { projected: 38000000, confidence: 82, paybackMonths: 14 }
    },
    aiRecommendations: [
      'Unit-linked demand strong among millennials - consider digital-first distribution',
      'ESG fund selection critical for differentiation - partner with top-tier ESG managers',
      'PRIIP KID automation will save 2,000+ hours annually in regulatory compliance'
    ],
    vroInsights: [
      'Capital efficiency: Unit-linked products require 1/3 of SCR vs traditional guaranteed',
      'Market trend: Italian unit-linked market growing 12% annually',
      'Strategic alignment: Supports Enterprise target of 50% capital-light mix by 2027'
    ],
    pmoDataFeeds: [
      'Jira: 35 stories completed, 6 in progress, 10 in backlog',
      'Fund platform: 22 funds configured for launch'
    ],
    riskFlags: [],
    velocity: 38,
    burndownHealth: 90,
    qualityScore: 92
  },

  {
    id: 'proj-life-protection',
    name: 'Protection Bundling Platform',
    description: 'Platform for bundling life protection products with Non-Life products to increase protection penetration. Enables seamless cross-sell of life cover at point of Non-Life purchase.',
    bu: 'Life Insurance',
    portfolioTheme: 'Cross-Sell Excellence',
    artName: 'Bundling Technology ART',
    safeStage: 'implementing',
    status: 'green',
    priority: 'high',
    startDate: '2025-04-01',
    targetEndDate: '2026-01-31',
    currentPI: 2,
    totalPIs: 4,
    features: [
      {
        id: 'feat-lp-engine',
        epicId: 'proj-life-protection',
        title: 'Bundle Configuration Engine',
        description: 'Rules engine for creating and pricing protection bundles with Non-Life products',
        benefitHypothesis: 'Increase life protection attach rate from 8% to 20% on motor policies',
        acceptanceCriteria: ['Bundle motor + life protection', 'Bundle home + life protection', 'Dynamic discount calculation', 'Regulatory compliance checks'],
        wsjfScore: 28,
        status: 'implementing',
        targetPI: 2,
        stories: [
          {
            id: 'story-lp-001',
            featureId: 'feat-lp-engine',
            title: 'Bundle rules configuration',
            description: 'Define eligible product combinations and pricing rules',
            acceptanceCriteria: ['Motor + term life bundle', 'Home + accident bundle', 'Discount tiers based on coverage', 'Exclude conflicting coverages'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 5,
            assignedTeam: 'Bundle Product Team',
            tasks: [
              { id: 'task-lp-001', storyId: 'story-lp-001', title: 'Rules engine setup', description: 'Configure bundle eligibility rules', status: 'done', assignee: 'Daniele Vitali', estimatedHours: 16, actualHours: 14, priority: 'high' },
              { id: 'task-lp-002', storyId: 'story-lp-001', title: 'Discount calculation', description: 'Dynamic pricing for bundle discounts', status: 'in-progress', assignee: 'Serena Gatti', estimatedHours: 12, actualHours: 8, priority: 'high' }
            ]
          },
          {
            id: 'story-lp-002',
            featureId: 'feat-lp-engine',
            title: 'Agent quoting integration',
            description: 'Integrate bundle recommendations into agency quoting workflow',
            acceptanceCriteria: ['Show bundle options during quote', 'One-click add to cart', 'Combined premium display', 'Training materials for agents'],
            storyPoints: 8,
            status: 'ready',
            sprint: 6,
            assignedTeam: 'Agency Integration',
            tasks: [
              { id: 'task-lp-003', storyId: 'story-lp-002', title: 'Quote flow integration', description: 'Add bundle step to agency quoting tool', status: 'todo', assignee: 'Daniele Vitali', estimatedHours: 16, actualHours: 0, priority: 'high' },
              { id: 'task-lp-004', storyId: 'story-lp-002', title: 'Bundle analytics', description: 'Track bundle conversion rates', status: 'todo', assignee: 'Serena Gatti', estimatedHours: 8, actualHours: 0, priority: 'medium' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-lp-analytics',
        epicId: 'proj-life-protection',
        title: 'Protection Gap Analytics',
        description: 'AI-driven analysis of customer protection gaps to drive targeted bundle recommendations',
        benefitHypothesis: `Identify ${cs()}2B protection gap in existing customer base for targeted cross-sell`,
        acceptanceCriteria: ['Protection gap score per customer', 'Life event triggers', 'Propensity-to-buy model', 'Agent dashboard for gap insights'],
        wsjfScore: 24,
        status: 'analyzing',
        targetPI: 3,
        stories: [
          {
            id: 'story-lp-003',
            featureId: 'feat-lp-analytics',
            title: 'Protection gap scoring model',
            description: 'ML model to estimate individual customer protection gaps',
            acceptanceCriteria: ['Income-based coverage adequacy', 'Family composition analysis', 'Existing coverage deduction', 'Gap visualization for agents'],
            storyPoints: 21,
            status: 'backlog',
            sprint: 8,
            assignedTeam: 'Analytics Team',
            tasks: []
          }
        ],
        dependencies: ['feat-lp-engine']
      }
    ],
    resources: [
      { id: 'res-lp-001', name: 'Daniele Vitali', role: 'PM', allocation: 100, team: 'Bundling Technology ART', costRate: 800 },
      { id: 'res-lp-002', name: 'Serena Gatti', role: 'Developer', allocation: 100, team: 'Bundle Product Team', costRate: 650 },
      { id: 'res-lp-003', name: 'Fabio Santini', role: 'BA', allocation: 80, team: 'Agency Integration', costRate: 600 }
    ],
    totalFTE: 3.0,
    milestones: [
      { id: 'ms-lp-001', name: 'Bundle Engine MVP', targetDate: '2025-09-30', status: 'on-track', deliverables: ['Motor-life bundles', 'Basic pricing'], piNumber: 2 },
      { id: 'ms-lp-002', name: 'Agency Integration', targetDate: '2025-12-31', status: 'on-track', deliverables: ['Agent quoting integration', 'Bundle analytics'], piNumber: 3 },
      { id: 'ms-lp-003', name: 'Full Bundling Platform', targetDate: '2026-01-31', status: 'on-track', deliverables: ['All bundle types', 'Gap analytics', 'Performance tracking'], piNumber: 4 }
    ],
    dependencies: [
      { id: 'dep-lp-001', sourceProjectId: 'proj-life-protection', targetProjectId: 'proj-agency-crm', type: 'api-dependency', health: 'green', description: 'Bundle recommendations displayed in CRM during customer interactions', impactIfDelayed: 'Agents cannot see bundle options in CRM', financialImpact: 1800000 },
      { id: 'dep-lp-002', sourceProjectId: 'proj-life-protection', targetProjectId: 'proj-life-capitallight', type: 'related', health: 'green', description: 'Depends on capital-light product availability for bundling', impactIfDelayed: 'Limited to existing product range', financialImpact: 1000000 }
    ],
    financials: {
      budget: 5000000,
      spent: 1500000,
      forecast: 4800000,
      currency: `${cs()}`,
      laborCost: 1200000,
      vendorCost: 400000,
      infrastructureCost: 300000,
      contingency: 400000,
      roi: { projected: 28000000, confidence: 80, paybackMonths: 12 }
    },
    aiRecommendations: [
      'Bundle conversion data shows motor-life combination most popular - prioritize this bundle type',
      'Consider micro-insurance options for younger demographics',
      'Agent training on bundle selling is critical for adoption'
    ],
    vroInsights: [
      'Value pattern: Protection bundling increases customer lifetime value by 35% at peer insurers',
      `Market opportunity: Italian protection gap estimated at ${cs()}200B`,
      'Cross-sell efficiency: Bundle approach 3x more effective than standalone life campaigns'
    ],
    pmoDataFeeds: [
      'Jira: 16 stories completed, 4 in progress, 8 in backlog',
      'Sales: 1,200 agents enrolled in bundle training program'
    ],
    riskFlags: [],
    velocity: 30,
    burndownHealth: 88,
    qualityScore: 86
  },

  {
    id: 'proj-life-savings',
    name: 'Investment & Savings Product Enlargement',
    description: 'Expansion of savings and investment product portfolio with new multi-asset solutions, PIR-compliant products, and pension integration for the Italian retail market.',
    bu: 'Life Insurance',
    portfolioTheme: 'Product Innovation',
    artName: 'Savings Platform ART',
    safeStage: 'implementing',
    status: 'amber',
    priority: 'medium',
    startDate: '2025-05-01',
    targetEndDate: '2026-04-30',
    currentPI: 2,
    totalPIs: 4,
    features: [
      {
        id: 'feat-ls-multiasset',
        epicId: 'proj-life-savings',
        title: 'Multi-Asset Investment Platform',
        description: 'Platform for creating and managing multi-asset investment products with goal-based investing',
        benefitHypothesis: `Attract ${cs()}1B+ in new savings AUM through differentiated investment solutions`,
        acceptanceCriteria: ['Multi-asset model portfolios', 'Goal-based investment planning', 'Risk profiling (MiFID II compliant)', 'Performance attribution'],
        wsjfScore: 24,
        status: 'implementing',
        targetPI: 2,
        stories: [
          {
            id: 'story-ls-001',
            featureId: 'feat-ls-multiasset',
            title: 'Risk profiling questionnaire',
            description: 'MiFID II compliant investor risk profiling with suitability assessment',
            acceptanceCriteria: ['ESMA-compliant questionnaire', 'Risk profile classification', 'Suitability matching to products', 'Annual review reminders'],
            storyPoints: 8,
            status: 'in-progress',
            sprint: 6,
            assignedTeam: 'Investment Platform Team',
            tasks: [
              { id: 'task-ls-001', storyId: 'story-ls-001', title: 'Questionnaire builder', description: 'Configurable MiFID II questionnaire', status: 'done', assignee: 'Carlo Morandi', estimatedHours: 12, actualHours: 10, priority: 'high' },
              { id: 'task-ls-002', storyId: 'story-ls-001', title: 'Risk scoring engine', description: 'Classify investors into risk profiles', status: 'in-progress', assignee: 'Eleonora Bassi', estimatedHours: 8, actualHours: 5, priority: 'high' }
            ]
          },
          {
            id: 'story-ls-002',
            featureId: 'feat-ls-multiasset',
            title: 'Model portfolio engine',
            description: 'Create and manage model portfolios with automatic rebalancing',
            acceptanceCriteria: ['5+ model portfolios', 'Quarterly rebalancing', 'Drift tolerance alerts', 'Performance benchmarking'],
            storyPoints: 13,
            status: 'ready',
            sprint: 7,
            assignedTeam: 'Investment Platform Team',
            tasks: [
              { id: 'task-ls-003', storyId: 'story-ls-002', title: 'Portfolio construction tool', description: 'Define model portfolio asset allocations', status: 'todo', assignee: 'Carlo Morandi', estimatedHours: 16, actualHours: 0, priority: 'high' },
              { id: 'task-ls-004', storyId: 'story-ls-002', title: 'Rebalancing engine', description: 'Automated portfolio rebalancing logic', status: 'todo', assignee: 'Eleonora Bassi', estimatedHours: 20, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-ls-pir',
        epicId: 'proj-life-savings',
        title: 'PIR Product Integration',
        description: 'Tax-advantaged Piano Individuale di Risparmio products integrated into savings platform',
        benefitHypothesis: `Capture ${cs()}500M in PIR assets leveraging tax advantage for Italian investors`,
        acceptanceCriteria: ['PIR regulatory compliance', 'Italian investment requirements (70% rule)', 'Tax reporting integration', 'Annual limit tracking'],
        wsjfScore: 22,
        status: 'analyzing',
        targetPI: 3,
        stories: [
          {
            id: 'story-ls-003',
            featureId: 'feat-ls-pir',
            title: 'PIR compliance engine',
            description: 'Automated PIR eligibility and investment constraint monitoring',
            acceptanceCriteria: ['Track 70% Italian investment requirement', 'Annual contribution limit enforcement', 'Automatic compliance reporting', 'Tax benefit calculation'],
            storyPoints: 13,
            status: 'backlog',
            sprint: 9,
            assignedTeam: 'Regulatory Tech',
            tasks: []
          }
        ],
        dependencies: ['feat-ls-multiasset']
      }
    ],
    resources: [
      { id: 'res-ls-001', name: 'Carlo Morandi', role: 'PM', allocation: 100, team: 'Savings Platform ART', costRate: 800 },
      { id: 'res-ls-002', name: 'Eleonora Bassi', role: 'Developer', allocation: 100, team: 'Investment Platform Team', costRate: 700 },
      { id: 'res-ls-003', name: 'Massimo Testa', role: 'Architect', allocation: 60, team: 'Regulatory Tech', costRate: 850 }
    ],
    totalFTE: 3.5,
    milestones: [
      { id: 'ms-ls-001', name: 'Risk Profiling Live', targetDate: '2025-09-30', status: 'on-track', deliverables: ['MiFID II profiling', 'Suitability assessment'], piNumber: 2 },
      { id: 'ms-ls-002', name: 'Model Portfolios', targetDate: '2025-12-31', status: 'at-risk', deliverables: ['5 model portfolios', 'Rebalancing engine'], piNumber: 3 },
      { id: 'ms-ls-003', name: 'PIR Products Live', targetDate: '2026-04-30', status: 'on-track', deliverables: ['PIR compliance', 'Tax reporting'], piNumber: 4 }
    ],
    dependencies: [
      { id: 'dep-ls-001', sourceProjectId: 'proj-life-savings', targetProjectId: 'proj-banca-life', type: 'related', health: 'yellow', description: 'Savings products distributed through bancassurance channel', impactIfDelayed: 'Distribution channel has limited product range', financialImpact: 2000000 }
    ],
    financials: {
      budget: 6000000,
      spent: 1800000,
      forecast: 6300000,
      currency: `${cs()}`,
      laborCost: 1500000,
      vendorCost: 500000,
      infrastructureCost: 300000,
      contingency: 500000,
      roi: { projected: 25000000, confidence: 70, paybackMonths: 20 }
    },
    aiRecommendations: [
      'PIR market growing 20% - accelerate regulatory compliance workstream',
      'Model portfolio engine should integrate with Enterprise asset management for fund selection',
      'Consider robo-advisory features for younger demographic targeting'
    ],
    vroInsights: [
      'Market trend: Italian savings market shifting from deposits to investment products',
      'Competitive pressure: Distribution competitors already offering goal-based investing',
      'Regulatory opportunity: PIR tax advantages drive significant customer demand'
    ],
    pmoDataFeeds: [
      'Jira: 14 stories completed, 4 in progress, 10 in backlog',
      'Asset Management: 8 fund partners in negotiation'
    ],
    riskFlags: [
      'Model portfolio milestone at-risk due to fund partner onboarding delays',
      'MiFID II compliance review pending from legal department'
    ],
    velocity: 26,
    burndownHealth: 74,
    qualityScore: 84
  },

  // ============ AGENCY NETWORK (3 projects) ============
  {
    id: 'proj-agency-crm',
    name: 'Agency CRM Modernization',
    description: 'Advanced CRM platform for Enterprise\'s 2,400+ exclusive agencies enabling customer centricity, intelligent targeting, and 360-degree client view. Replaces legacy contact management with AI-powered relationship platform.',
    bu: 'Agency Network',
    portfolioTheme: 'Distribution Excellence',
    artName: 'Agency Digital ART',
    safeStage: 'implementing',
    status: 'amber',
    priority: 'critical',
    startDate: '2024-10-01',
    targetEndDate: '2026-06-30',
    currentPI: 4,
    totalPIs: 7,
    features: [
      {
        id: 'feat-ac-360view',
        epicId: 'proj-agency-crm',
        title: 'Customer 360° View',
        description: 'Unified customer view aggregating all policies, claims, interactions, and life events',
        benefitHypothesis: 'Increase cross-sell conversion by 25% through complete customer understanding',
        acceptanceCriteria: ['All active policies visible', 'Claims history', 'Interaction timeline', 'Household/family linkage', 'Risk profile summary'],
        wsjfScore: 35,
        status: 'implementing',
        targetPI: 4,
        stories: [
          {
            id: 'story-ac-001',
            featureId: 'feat-ac-360view',
            title: 'Customer data aggregation',
            description: 'Aggregate customer data from policy admin, claims, and CRM systems',
            acceptanceCriteria: ['Motor, Non-Motor, Life, Health policies', 'Real-time claims updates', 'Address and contact info consolidated', 'GDPR consent management'],
            storyPoints: 21,
            status: 'in-progress',
            sprint: 11,
            assignedTeam: 'CRM Data Team',
            tasks: [
              { id: 'task-ac-001', storyId: 'story-ac-001', title: 'Policy data connector', description: 'Connect all policy admin systems to CRM', status: 'done', assignee: 'Gabriele Martini', estimatedHours: 24, actualHours: 28, priority: 'high' },
              { id: 'task-ac-002', storyId: 'story-ac-001', title: 'Claims data sync', description: 'Real-time claims data synchronization', status: 'in-progress', assignee: 'Teresa Colombo', estimatedHours: 16, actualHours: 12, priority: 'high' },
              { id: 'task-ac-003', storyId: 'story-ac-001', title: 'Household linkage', description: 'Link family members and shared policies', status: 'todo', assignee: 'Gabriele Martini', estimatedHours: 20, actualHours: 0, priority: 'medium' }
            ]
          },
          {
            id: 'story-ac-002',
            featureId: 'feat-ac-360view',
            title: 'Customer dashboard UI',
            description: 'Agent-facing dashboard with complete customer profile',
            acceptanceCriteria: ['Policy summary cards', 'Claims timeline', 'Interaction log', 'Next best action suggestions', 'Mobile-responsive design'],
            storyPoints: 13,
            status: 'ready',
            sprint: 12,
            assignedTeam: 'CRM Frontend Team',
            tasks: [
              { id: 'task-ac-004', storyId: 'story-ac-002', title: 'Dashboard components', description: 'React components for customer profile view', status: 'todo', assignee: 'Camilla Greco', estimatedHours: 24, actualHours: 0, priority: 'high' },
              { id: 'task-ac-005', storyId: 'story-ac-002', title: 'Next best action widget', description: 'AI-driven suggestion panel for agents', status: 'todo', assignee: 'Teresa Colombo', estimatedHours: 16, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-ac-targeting',
        epicId: 'proj-agency-crm',
        title: 'Intelligent Customer Targeting',
        description: 'AI-powered campaign targeting and lead scoring for agency sales activities',
        benefitHypothesis: 'Improve campaign response rates by 40% through precision targeting',
        acceptanceCriteria: ['Propensity models for all product lines', 'Automated campaign lists', 'Lead scoring and prioritization', 'Campaign performance tracking'],
        wsjfScore: 28,
        status: 'implementing',
        targetPI: 5,
        stories: [
          {
            id: 'story-ac-003',
            featureId: 'feat-ac-targeting',
            title: 'Lead scoring model',
            description: 'ML model to score and prioritize sales leads for agents',
            acceptanceCriteria: ['Score all customers monthly', 'Product-specific propensity', 'Explainable scoring for agents', 'Performance feedback loop'],
            storyPoints: 21,
            status: 'in-progress',
            sprint: 12,
            assignedTeam: 'Marketing Analytics',
            tasks: [
              { id: 'task-ac-006', storyId: 'story-ac-003', title: 'Feature engineering', description: 'Extract predictive features from customer data', status: 'done', assignee: 'Niccolò Farina', estimatedHours: 20, actualHours: 22, priority: 'high' },
              { id: 'task-ac-007', storyId: 'story-ac-003', title: 'Model training pipeline', description: 'Train and validate propensity models', status: 'in-progress', assignee: 'Camilla Greco', estimatedHours: 24, actualHours: 15, priority: 'high' }
            ]
          }
        ],
        dependencies: ['feat-ac-360view']
      },
      {
        id: 'feat-ac-mobile',
        epicId: 'proj-agency-crm',
        title: 'Mobile CRM for Agents',
        description: 'Native mobile app for agents to access CRM, manage appointments, and process quotes on-the-go',
        benefitHypothesis: 'Increase agent productivity by 20% through mobile-first CRM access',
        acceptanceCriteria: ['Offline-capable', 'Push notifications for renewals', 'Mobile quoting', 'GPS-based client visit tracking'],
        wsjfScore: 22,
        status: 'backlog',
        targetPI: 6,
        stories: [
          {
            id: 'story-ac-004',
            featureId: 'feat-ac-mobile',
            title: 'Mobile CRM app MVP',
            description: 'Core CRM functionality in native mobile app',
            acceptanceCriteria: ['Customer search and profile view', 'Appointment calendar', 'Basic quoting', 'Offline data sync'],
            storyPoints: 21,
            status: 'backlog',
            sprint: 15,
            assignedTeam: 'Mobile Development',
            tasks: []
          }
        ],
        dependencies: ['feat-ac-360view', 'feat-ac-targeting']
      }
    ],
    resources: [
      { id: 'res-ac-001', name: 'Gabriele Martini', role: 'RTE', allocation: 100, team: 'Agency Digital ART', costRate: 850 },
      { id: 'res-ac-002', name: 'Teresa Colombo', role: 'Developer', allocation: 100, team: 'CRM Data Team', costRate: 700 },
      { id: 'res-ac-003', name: 'Camilla Greco', role: 'Developer', allocation: 100, team: 'CRM Frontend Team', costRate: 650 },
      { id: 'res-ac-004', name: 'Niccolò Farina', role: 'Architect', allocation: 80, team: 'Marketing Analytics', costRate: 900 }
    ],
    totalFTE: 7.0,
    milestones: [
      { id: 'ms-ac-001', name: 'Data Foundation', targetDate: '2025-06-30', status: 'completed', deliverables: ['Customer data model', 'Initial data migration'], piNumber: 3 },
      { id: 'ms-ac-002', name: 'Customer 360 View', targetDate: '2025-12-15', status: 'at-risk', deliverables: ['Full customer profile', 'Household linkage'], piNumber: 4 },
      { id: 'ms-ac-003', name: 'Targeting Engine', targetDate: '2026-03-31', status: 'on-track', deliverables: ['Lead scoring', 'Campaign targeting'], piNumber: 5 },
      { id: 'ms-ac-004', name: 'Full CRM Launch', targetDate: '2026-06-30', status: 'on-track', deliverables: ['Mobile CRM', 'Full agency rollout'], piNumber: 7 }
    ],
    dependencies: [
      { id: 'dep-ac-001', sourceProjectId: 'proj-agency-crm', targetProjectId: 'proj-motor-pricing', type: 'api-dependency', health: 'green', description: 'CRM integrates pricing API for real-time quoting', impactIfDelayed: 'Agents cannot quote from CRM', financialImpact: 2000000 },
      { id: 'dep-ac-002', sourceProjectId: 'proj-agency-crm', targetProjectId: 'proj-banca-uniport', type: 'data-dependency', health: 'yellow', description: 'CRM customer data shared with bancassurance platform', impactIfDelayed: 'Duplicate customer management across channels', financialImpact: 1500000 }
    ],
    financials: {
      budget: 12000000,
      spent: 5500000,
      forecast: 12800000,
      currency: `${cs()}`,
      laborCost: 4800000,
      vendorCost: 2000000,
      infrastructureCost: 1500000,
      contingency: 1000000,
      roi: { projected: 55000000, confidence: 75, paybackMonths: 20 }
    },
    aiRecommendations: [
      'Customer 360 milestone at-risk - data quality issues in legacy CRM migration',
      'Recommend parallel-path development for mobile CRM to recover schedule',
      'Lead scoring model showing promising results - consider expanding to renewal retention'
    ],
    vroInsights: [
      'Value pattern: Modern CRM implementations yield 15-20% productivity gain at peer agencies',
      'Strategic importance: CRM is foundational for all distribution excellence initiatives',
      'Risk: 2,400 agencies require comprehensive change management program for adoption'
    ],
    pmoDataFeeds: [
      'Jira: 72 stories completed, 16 in progress, 40 in backlog',
      'Data Migration: 85% of customer records migrated',
      'Salesforce: Platform license provisioning complete for 2,400 agencies'
    ],
    riskFlags: [
      'Customer 360 view milestone at-risk due to data quality in legacy systems',
      `Budget overrun of ${cs()}800K expected due to extended data migration`,
      'Agency change management program behind schedule'
    ],
    velocity: 42,
    burndownHealth: 70,
    qualityScore: 82
  },

  {
    id: 'proj-agency-specialist',
    name: 'Insurance Family Specialist Program',
    description: 'Training and enablement platform for 1,800 Insurance Family Specialists across Enterprise\'s agency network. Combines digital learning, certification, and performance tracking with specialized advisory tools.',
    bu: 'Agency Network',
    portfolioTheme: 'Human Capital',
    artName: 'Agency Excellence ART',
    safeStage: 'implementing',
    status: 'green',
    priority: 'high',
    startDate: '2025-03-01',
    targetEndDate: '2025-12-31',
    currentPI: 2,
    totalPIs: 4,
    features: [
      {
        id: 'feat-as-learning',
        epicId: 'proj-agency-specialist',
        title: 'Digital Learning Platform',
        description: 'E-learning platform with insurance-specific training modules and certification tracks',
        benefitHypothesis: 'Certify 1,800 specialists in 6 months, improving advisory quality scores by 30%',
        acceptanceCriteria: ['15+ training modules', 'Certification exams', 'Progress tracking', 'Regulatory CPD compliance'],
        wsjfScore: 28,
        status: 'implementing',
        targetPI: 2,
        stories: [
          {
            id: 'story-as-001',
            featureId: 'feat-as-learning',
            title: 'Training module framework',
            description: 'Build framework for creating and delivering training content',
            acceptanceCriteria: ['Video + interactive content', 'Quiz and assessment engine', 'Progress tracking', 'Certificate generation'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 5,
            assignedTeam: 'Learning Tech Team',
            tasks: [
              { id: 'task-as-001', storyId: 'story-as-001', title: 'LMS integration', description: 'Connect to Moodle LMS for content delivery', status: 'done', assignee: 'Lucia Ferri', estimatedHours: 16, actualHours: 14, priority: 'high' },
              { id: 'task-as-002', storyId: 'story-as-001', title: 'Assessment engine', description: 'Quiz and certification exam module', status: 'in-progress', assignee: 'Marco Pellegrino', estimatedHours: 12, actualHours: 8, priority: 'high' }
            ]
          },
          {
            id: 'story-as-002',
            featureId: 'feat-as-learning',
            title: 'Regulatory CPD tracking',
            description: 'Track continuing professional development hours for Regulatory compliance',
            acceptanceCriteria: ['Annual CPD hour tracking', 'Regulatory reporting format', 'Automatic reminders', 'Compliance dashboard for agencies'],
            storyPoints: 8,
            status: 'ready',
            sprint: 6,
            assignedTeam: 'Learning Tech Team',
            tasks: [
              { id: 'task-as-003', storyId: 'story-as-002', title: 'CPD tracking module', description: 'Track and report Regulatory CPD hours', status: 'todo', assignee: 'Lucia Ferri', estimatedHours: 12, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-as-advisory',
        epicId: 'proj-agency-specialist',
        title: 'Specialist Advisory Tools',
        description: 'Digital tools enabling Insurance Family Specialists to conduct comprehensive needs analysis',
        benefitHypothesis: 'Increase average policies per household from 2.1 to 3.0 through structured advisory',
        acceptanceCriteria: ['Family needs analysis wizard', 'Coverage gap identification', 'Product recommendation engine', 'Advisory session recording'],
        wsjfScore: 24,
        status: 'analyzing',
        targetPI: 3,
        stories: [
          {
            id: 'story-as-003',
            featureId: 'feat-as-advisory',
            title: 'Needs analysis wizard',
            description: 'Step-by-step family insurance needs assessment tool',
            acceptanceCriteria: ['Family composition capture', 'Asset inventory', 'Risk assessment', 'Coverage recommendation report'],
            storyPoints: 13,
            status: 'backlog',
            sprint: 8,
            assignedTeam: 'Advisory Tools Team',
            tasks: []
          }
        ],
        dependencies: ['feat-as-learning']
      }
    ],
    resources: [
      { id: 'res-as-001', name: 'Lucia Ferri', role: 'PM', allocation: 100, team: 'Agency Excellence ART', costRate: 750 },
      { id: 'res-as-002', name: 'Marco Pellegrino', role: 'Developer', allocation: 100, team: 'Learning Tech Team', costRate: 600 },
      { id: 'res-as-003', name: 'Viviana Riva', role: 'PO', allocation: 80, team: 'Advisory Tools Team', costRate: 700 }
    ],
    totalFTE: 3.0,
    milestones: [
      { id: 'ms-as-001', name: 'Learning Platform Live', targetDate: '2025-07-31', status: 'on-track', deliverables: ['LMS integration', 'First 5 modules'], piNumber: 2 },
      { id: 'ms-as-002', name: 'First Certification Cohort', targetDate: '2025-10-31', status: 'on-track', deliverables: ['500 specialists certified', 'Advisory tools beta'], piNumber: 3 },
      { id: 'ms-as-003', name: 'Full Program Launch', targetDate: '2025-12-31', status: 'on-track', deliverables: ['1,800 specialists enrolled', 'All modules live'], piNumber: 4 }
    ],
    dependencies: [
      { id: 'dep-as-001', sourceProjectId: 'proj-agency-specialist', targetProjectId: 'proj-agency-crm', type: 'api-dependency', health: 'green', description: 'Specialist tools integrated into CRM workflow', impactIfDelayed: 'Specialists use standalone tools outside CRM', financialImpact: 600000 }
    ],
    financials: {
      budget: 4000000,
      spent: 1200000,
      forecast: 3900000,
      currency: `${cs()}`,
      laborCost: 1000000,
      vendorCost: 300000,
      infrastructureCost: 200000,
      contingency: 300000,
      roi: { projected: 20000000, confidence: 82, paybackMonths: 10 }
    },
    aiRecommendations: [
      'Specialist engagement metrics show high completion rates - maintain momentum',
      'Consider gamification elements to drive competitive learning',
      'Advisory tool recommendations should leverage CRM customer data for personalization'
    ],
    vroInsights: [
      'Value pattern: Specialized advisors achieve 40% higher cross-sell rates',
      'Investment in training yields 3:1 return in premium growth',
      'Competitive advantage: Specialist program differentiates Enterprise from broker channel'
    ],
    pmoDataFeeds: [
      'LMS: 450 specialists enrolled, 180 completed first module',
      'Jira: 18 stories completed, 4 in progress, 8 in backlog'
    ],
    riskFlags: [],
    velocity: 28,
    burndownHealth: 92,
    qualityScore: 90
  },

  {
    id: 'proj-agency-capacity',
    name: 'Sales Capacity Allocation Tool',
    description: 'Value-driven sales capacity planning tool for agency network optimization. Allocates agent time to highest-value activities based on portfolio analysis, market potential, and agent capabilities.',
    bu: 'Agency Network',
    portfolioTheme: 'Operational Excellence',
    artName: 'Agency Operations ART',
    safeStage: 'implementing',
    status: 'green',
    priority: 'medium',
    startDate: '2025-05-01',
    targetEndDate: '2026-02-28',
    currentPI: 2,
    totalPIs: 4,
    features: [
      {
        id: 'feat-cap-planning',
        epicId: 'proj-agency-capacity',
        title: 'Capacity Planning Engine',
        description: 'Optimization engine for allocating sales capacity across activities and territories',
        benefitHypothesis: 'Improve sales productivity by 15% through optimal time allocation',
        acceptanceCriteria: ['Activity-based time allocation', 'Territory balancing', 'Seasonal adjustment', 'What-if planning'],
        wsjfScore: 24,
        status: 'implementing',
        targetPI: 2,
        stories: [
          {
            id: 'story-cap-001',
            featureId: 'feat-cap-planning',
            title: 'Activity time tracking',
            description: 'Track agent time allocation across sales, service, and admin activities',
            acceptanceCriteria: ['Activity categories defined', 'Mobile time entry', 'Automatic classification from CRM', 'Weekly reports'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 6,
            assignedTeam: 'Capacity Planning Team',
            tasks: [
              { id: 'task-cap-001', storyId: 'story-cap-001', title: 'Time tracking API', description: 'Backend for agent activity logging', status: 'done', assignee: 'Edoardo Bini', estimatedHours: 12, actualHours: 10, priority: 'high' },
              { id: 'task-cap-002', storyId: 'story-cap-001', title: 'Mobile time entry UI', description: 'Simple mobile interface for time logging', status: 'in-progress', assignee: 'Martina Sala', estimatedHours: 16, actualHours: 10, priority: 'high' }
            ]
          },
          {
            id: 'story-cap-002',
            featureId: 'feat-cap-planning',
            title: 'Territory optimization model',
            description: 'Optimize agent territories based on market potential and customer density',
            acceptanceCriteria: ['Market potential scoring', 'Travel time optimization', 'Customer density analysis', 'Territory rebalancing recommendations'],
            storyPoints: 21,
            status: 'ready',
            sprint: 7,
            assignedTeam: 'Analytics Team',
            tasks: [
              { id: 'task-cap-003', storyId: 'story-cap-002', title: 'Market potential model', description: 'Score territories by insurance market potential', status: 'todo', assignee: 'Edoardo Bini', estimatedHours: 20, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-cap-performance',
        epicId: 'proj-agency-capacity',
        title: 'Performance Management Dashboard',
        description: 'Dashboard for measuring and improving agent sales performance against capacity plans',
        benefitHypothesis: 'Enable data-driven coaching, improving bottom-quartile agent performance by 25%',
        acceptanceCriteria: ['Individual and team KPIs', 'Benchmark comparison', 'Coaching recommendations', 'Incentive tracking'],
        wsjfScore: 20,
        status: 'backlog',
        targetPI: 3,
        stories: [
          {
            id: 'story-cap-003',
            featureId: 'feat-cap-performance',
            title: 'Agent KPI dashboard',
            description: 'Individual and team performance metrics with benchmarking',
            acceptanceCriteria: ['Premium, policy count, cross-sell metrics', 'Agency ranking', 'Trend analysis', 'Goal setting and tracking'],
            storyPoints: 13,
            status: 'backlog',
            sprint: 9,
            assignedTeam: 'Reporting Team',
            tasks: []
          }
        ],
        dependencies: ['feat-cap-planning']
      }
    ],
    resources: [
      { id: 'res-cap-001', name: 'Edoardo Bini', role: 'PM', allocation: 100, team: 'Agency Operations ART', costRate: 750 },
      { id: 'res-cap-002', name: 'Martina Sala', role: 'Developer', allocation: 100, team: 'Capacity Planning Team', costRate: 600 },
      { id: 'res-cap-003', name: 'Alessio Marchetti', role: 'BA', allocation: 80, team: 'Analytics Team', costRate: 650 }
    ],
    totalFTE: 3.0,
    milestones: [
      { id: 'ms-cap-001', name: 'Time Tracking Live', targetDate: '2025-09-30', status: 'on-track', deliverables: ['Activity tracking', 'Basic reporting'], piNumber: 2 },
      { id: 'ms-cap-002', name: 'Territory Optimization', targetDate: '2025-12-31', status: 'on-track', deliverables: ['Market potential model', 'Territory recommendations'], piNumber: 3 },
      { id: 'ms-cap-003', name: 'Full Platform', targetDate: '2026-02-28', status: 'on-track', deliverables: ['Performance dashboard', 'Coaching tools'], piNumber: 4 }
    ],
    dependencies: [
      { id: 'dep-cap-001', sourceProjectId: 'proj-agency-capacity', targetProjectId: 'proj-agency-crm', type: 'data-dependency', health: 'green', description: 'Capacity tool uses CRM activity data for time allocation analysis', impactIfDelayed: 'Limited activity data, manual time tracking required', financialImpact: 500000 }
    ],
    financials: {
      budget: 5000000,
      spent: 1500000,
      forecast: 4800000,
      currency: `${cs()}`,
      laborCost: 1200000,
      vendorCost: 400000,
      infrastructureCost: 300000,
      contingency: 400000,
      roi: { projected: 18000000, confidence: 78, paybackMonths: 14 }
    },
    aiRecommendations: [
      'Early data shows agents spend 40% on admin - automate to free sales capacity',
      'Territory model should incorporate agent skill profiles for optimal matching',
      'Consider pilot with 50 agencies before full rollout'
    ],
    vroInsights: [
      'Value pattern: Capacity planning tools yield 12-18% productivity improvement at peer insurers',
      `Strategic alignment: Supports Enterprise target of ${cs()}200M premium growth from existing network`,
      'Data-driven coaching reduces agent turnover by 20%'
    ],
    pmoDataFeeds: [
      'Jira: 12 stories completed, 4 in progress, 10 in backlog',
      'Pilot: 50 agencies enrolled in beta testing'
    ],
    riskFlags: [],
    velocity: 26,
    burndownHealth: 88,
    qualityScore: 86
  },

  // ============ BANCASSURANCE (3 projects) ============
  {
    id: 'proj-banca-uniport',
    name: 'Enterprise Portal Distribution Platform',
    description: 'New IT platform for bancassurance channel enabling Partner Bank and other banking partners to sell Enterprise insurance products. Includes product catalog, quoting engine, policy issuance, and regulatory compliance for bank-sold insurance.',
    bu: 'Distribution',
    portfolioTheme: 'Channel Transformation',
    artName: 'Distribution Technology ART',
    safeStage: 'implementing',
    status: 'amber',
    priority: 'high',
    startDate: '2024-09-01',
    targetEndDate: '2026-06-30',
    currentPI: 4,
    totalPIs: 7,
    features: [
      {
        id: 'feat-bu-catalog',
        epicId: 'proj-banca-uniport',
        title: 'Insurance Product Catalog',
        description: 'Dynamic product catalog for banking channel with regulatory filtering and suitability',
        benefitHypothesis: 'Enable 10,000+ bank advisors to offer full Enterprise product range, doubling bancassurance GWP',
        acceptanceCriteria: ['All eligible products listed', 'Bank-specific pricing', 'IDD suitability requirements', 'Real-time product updates'],
        wsjfScore: 32,
        status: 'implementing',
        targetPI: 4,
        stories: [
          {
            id: 'story-bu-001',
            featureId: 'feat-bu-catalog',
            title: 'Product configuration API',
            description: 'API to serve product catalog to banking systems',
            acceptanceCriteria: ['RESTful API with OpenAPI spec', 'Product eligibility rules', 'Channel-specific pricing', 'Version management'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 11,
            assignedTeam: 'Platform API Team',
            tasks: [
              { id: 'task-bu-001', storyId: 'story-bu-001', title: 'API design and spec', description: 'OpenAPI specification for product catalog', status: 'done', assignee: 'Flavio Russo', estimatedHours: 12, actualHours: 10, priority: 'high' },
              { id: 'task-bu-002', storyId: 'story-bu-001', title: 'Product rules engine', description: 'Eligibility and pricing rules for bank channel', status: 'in-progress', assignee: 'Aurora Longo', estimatedHours: 20, actualHours: 14, priority: 'high' },
              { id: 'task-bu-003', storyId: 'story-bu-001', title: 'Partner integration testing', description: 'End-to-end testing with Partner banking system', status: 'todo', assignee: 'Flavio Russo', estimatedHours: 16, actualHours: 0, priority: 'high' }
            ]
          },
          {
            id: 'story-bu-002',
            featureId: 'feat-bu-catalog',
            title: 'IDD compliance module',
            description: 'Insurance Distribution Directive compliance for bank-sold insurance',
            acceptanceCriteria: ['Product demands and needs assessment', 'Suitability testing', 'Conflict of interest management', 'Documentation generation'],
            storyPoints: 13,
            status: 'ready',
            sprint: 12,
            assignedTeam: 'Compliance Tech',
            tasks: [
              { id: 'task-bu-004', storyId: 'story-bu-002', title: 'Demands & needs wizard', description: 'Digital demands and needs assessment flow', status: 'todo', assignee: 'Aurora Longo', estimatedHours: 16, actualHours: 0, priority: 'high' },
              { id: 'task-bu-005', storyId: 'story-bu-002', title: 'Suitability engine', description: 'Automated product suitability assessment', status: 'todo', assignee: 'Flavio Russo', estimatedHours: 12, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-bu-issuance',
        epicId: 'proj-banca-uniport',
        title: 'Digital Policy Issuance',
        description: 'End-to-end digital policy issuance within banking customer journey',
        benefitHypothesis: 'Reduce policy issuance time from 5 days to instant, improving bank advisor productivity by 40%',
        acceptanceCriteria: ['Instant policy issuance', 'Digital signature (qualified)', 'Payment integration with bank account', 'Welcome pack generation'],
        wsjfScore: 28,
        status: 'analyzing',
        targetPI: 5,
        stories: [
          {
            id: 'story-bu-003',
            featureId: 'feat-bu-issuance',
            title: 'Digital signature integration',
            description: 'Qualified electronic signature for insurance contract signing',
            acceptanceCriteria: ['eIDAS-compliant signature', 'Identity verification', 'Signature audit trail', 'Multi-document signing'],
            storyPoints: 13,
            status: 'backlog',
            sprint: 14,
            assignedTeam: 'Digital Identity Team',
            tasks: []
          }
        ],
        dependencies: ['feat-bu-catalog']
      }
    ],
    resources: [
      { id: 'res-bu-001', name: 'Flavio Russo', role: 'RTE', allocation: 100, team: 'Distribution Technology ART', costRate: 900 },
      { id: 'res-bu-002', name: 'Aurora Longo', role: 'Architect', allocation: 100, team: 'Platform API Team', costRate: 850 },
      { id: 'res-bu-003', name: 'Mirko Ferretti', role: 'PO', allocation: 100, team: 'Distribution Technology ART', costRate: 750 },
      { id: 'res-bu-004', name: 'Federica Galli', role: 'QA', allocation: 80, team: 'Compliance Tech', costRate: 600 }
    ],
    totalFTE: 6.5,
    milestones: [
      { id: 'ms-bu-001', name: 'API Foundation', targetDate: '2025-06-30', status: 'completed', deliverables: ['API gateway', 'Authentication framework'], piNumber: 3 },
      { id: 'ms-bu-002', name: 'Product Catalog Live', targetDate: '2025-12-31', status: 'at-risk', deliverables: ['Product catalog API', 'IDD compliance'], piNumber: 4 },
      { id: 'ms-bu-003', name: 'Partner Go-Live', targetDate: '2026-03-31', status: 'on-track', deliverables: ['Full Partner integration', 'Digital issuance'], piNumber: 5 },
      { id: 'ms-bu-004', name: 'Multi-Bank Extension', targetDate: '2026-06-30', status: 'on-track', deliverables: ['Additional bank partners', 'Full product range'], piNumber: 7 }
    ],
    dependencies: [
      { id: 'dep-bu-001', sourceProjectId: 'proj-banca-uniport', targetProjectId: 'proj-agency-crm', type: 'data-dependency', health: 'yellow', description: 'Requires customer data integration from CRM for cross-channel view', impactIfDelayed: 'Bank and agency customers managed separately', financialImpact: 3000000 },
      { id: 'dep-bu-002', sourceProjectId: 'proj-banca-uniport', targetProjectId: 'proj-motor-pricing', type: 'api-dependency', health: 'green', description: 'Uses motor pricing API for bank-channel motor quotes', impactIfDelayed: 'Manual pricing for bank-sold motor products', financialImpact: 1200000 }
    ],
    financials: {
      budget: 15000000,
      spent: 6800000,
      forecast: 15500000,
      currency: `${cs()}`,
      laborCost: 5800000,
      vendorCost: 2500000,
      infrastructureCost: 1800000,
      contingency: 1200000,
      roi: { projected: 70000000, confidence: 72, paybackMonths: 22 }
    },
    aiRecommendations: [
      'Product catalog milestone at-risk - Partner integration testing schedule tight',
      'IDD compliance module requires regulatory sign-off - engage Regulatory early',
      'Consider API-first approach to enable future bank partner onboarding quickly'
    ],
    vroInsights: [
      `Strategic priority: Distribution channel target of ${cs()}1B GWP by 2027`,
      'Partner partnership: 1,800 branches represent massive distribution opportunity',
      'Value pattern: Distribution platforms with instant issuance show 3x conversion vs paper-based'
    ],
    pmoDataFeeds: [
      'Jira: 58 stories completed, 14 in progress, 32 in backlog',
      'API Gateway: 45 API endpoints deployed',
      'Partner: Integration testing scheduled for PI 5'
    ],
    riskFlags: [
      'Product catalog milestone at-risk due to Partner system integration complexity',
      `Budget overrun of ${cs()}500K expected due to compliance requirements`,
      'IDD regulatory approval timeline uncertain'
    ],
    velocity: 40,
    burndownHealth: 72,
    qualityScore: 84
  },

  {
    id: 'proj-banca-nonlife',
    name: 'Non-Life Distribution Expansion',
    description: `Strategic initiative to grow Non-Life insurance through banking channel from ${cs()}0.5B to ${cs()}1.0B GWP. Includes product simplification, bank advisor training, and incentive alignment for property, motor, and SME insurance.`,
    bu: 'Distribution',
    portfolioTheme: 'Growth',
    artName: 'Distribution Growth ART',
    safeStage: 'implementing',
    status: 'green',
    priority: 'high',
    startDate: '2025-04-01',
    targetEndDate: '2026-03-31',
    currentPI: 2,
    totalPIs: 4,
    features: [
      {
        id: 'feat-bn-simplified',
        epicId: 'proj-banca-nonlife',
        title: 'Simplified Non-Life Products',
        description: 'Bank-friendly simplified versions of Non-Life products for advisor-led sales',
        benefitHypothesis: 'Double Non-Life bancassurance conversion by reducing product complexity by 60%',
        acceptanceCriteria: ['Simplified motor product', 'Home insurance for mortgage', 'SME basic cover', 'Max 5 questions per product'],
        wsjfScore: 30,
        status: 'implementing',
        targetPI: 2,
        stories: [
          {
            id: 'story-bn-001',
            featureId: 'feat-bn-simplified',
            title: 'Simplified motor product',
            description: 'Streamlined motor insurance for bank channel with 5-question flow',
            acceptanceCriteria: ['MTPL + basic comprehensive', '5-question needs assessment', 'Instant quote generation', 'Single premium display'],
            storyPoints: 8,
            status: 'in-progress',
            sprint: 5,
            assignedTeam: 'Bank Product Team',
            tasks: [
              { id: 'task-bn-001', storyId: 'story-bn-001', title: 'Product configuration', description: 'Configure simplified motor product in Enterprise Portal', status: 'done', assignee: 'Giacomo Vitale', estimatedHours: 12, actualHours: 10, priority: 'high' },
              { id: 'task-bn-002', storyId: 'story-bn-001', title: 'Simplified quoting flow', description: 'Build 5-question quoting flow', status: 'in-progress', assignee: 'Marta De Angelis', estimatedHours: 16, actualHours: 10, priority: 'high' }
            ]
          },
          {
            id: 'story-bn-002',
            featureId: 'feat-bn-simplified',
            title: 'Mortgage-linked home insurance',
            description: 'Home insurance product integrated into mortgage origination process',
            acceptanceCriteria: ['Linked to mortgage application', 'Property data from cadastre', 'Automatic coverage recommendations', 'Bundled pricing with mortgage'],
            storyPoints: 13,
            status: 'ready',
            sprint: 6,
            assignedTeam: 'Bank Product Team',
            tasks: [
              { id: 'task-bn-003', storyId: 'story-bn-002', title: 'Mortgage integration API', description: 'Connect insurance quoting to mortgage workflow', status: 'todo', assignee: 'Giacomo Vitale', estimatedHours: 20, actualHours: 0, priority: 'high' },
              { id: 'task-bn-004', storyId: 'story-bn-002', title: 'Cadastre data lookup', description: 'Property data from Italian cadastre for auto-quoting', status: 'todo', assignee: 'Marta De Angelis', estimatedHours: 12, actualHours: 0, priority: 'medium' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-bn-incentive',
        epicId: 'proj-banca-nonlife',
        title: 'Bank Advisor Incentive Platform',
        description: 'Incentive management and tracking for bank advisors selling insurance products',
        benefitHypothesis: 'Increase active insurance-selling advisors from 30% to 60% of branch staff',
        acceptanceCriteria: ['Commission calculation', 'Leaderboard and gamification', 'IDD conflict-of-interest compliance', 'Monthly payout reports'],
        wsjfScore: 22,
        status: 'analyzing',
        targetPI: 3,
        stories: [
          {
            id: 'story-bn-003',
            featureId: 'feat-bn-incentive',
            title: 'Commission engine',
            description: 'Calculate and track insurance commissions for bank advisors',
            acceptanceCriteria: ['Product-specific commission rates', 'Quality-adjusted commissions', 'Monthly statement generation', 'Clawback rules for early lapse'],
            storyPoints: 13,
            status: 'backlog',
            sprint: 8,
            assignedTeam: 'Incentive Systems Team',
            tasks: []
          }
        ],
        dependencies: ['feat-bn-simplified']
      }
    ],
    resources: [
      { id: 'res-bn-001', name: 'Giacomo Vitale', role: 'PM', allocation: 100, team: 'Distribution Growth ART', costRate: 800 },
      { id: 'res-bn-002', name: 'Marta De Angelis', role: 'Developer', allocation: 100, team: 'Bank Product Team', costRate: 650 },
      { id: 'res-bn-003', name: 'Valerio Marchetti', role: 'BA', allocation: 80, team: 'Incentive Systems Team', costRate: 600 }
    ],
    totalFTE: 3.5,
    milestones: [
      { id: 'ms-bn-001', name: 'Simplified Products', targetDate: '2025-09-30', status: 'on-track', deliverables: ['Simplified motor', 'Mortgage-linked home'], piNumber: 2 },
      { id: 'ms-bn-002', name: 'Incentive Platform', targetDate: '2025-12-31', status: 'on-track', deliverables: ['Commission engine', 'Advisor dashboard'], piNumber: 3 },
      { id: 'ms-bn-003', name: 'Full Expansion', targetDate: '2026-03-31', status: 'on-track', deliverables: ['SME products', 'All bank partners'], piNumber: 4 }
    ],
    dependencies: [
      { id: 'dep-bn-001', sourceProjectId: 'proj-banca-nonlife', targetProjectId: 'proj-banca-uniport', type: 'blocks', health: 'green', description: 'Simplified products deployed on Enterprise Portal platform', impactIfDelayed: 'Cannot launch bank channel Non-Life products', financialImpact: 3000000 }
    ],
    financials: {
      budget: 6000000,
      spent: 1800000,
      forecast: 5800000,
      currency: `${cs()}`,
      laborCost: 1500000,
      vendorCost: 400000,
      infrastructureCost: 300000,
      contingency: 500000,
      roi: { projected: 35000000, confidence: 78, paybackMonths: 12 }
    },
    aiRecommendations: [
      'Mortgage-linked insurance shows highest conversion - prioritize this product',
      'Bank advisor training critical - 70% have never sold insurance before',
      'Consider tablet-based demos for branch insurance selling'
    ],
    vroInsights: [
      `Growth target: ${cs()}0.5B to ${cs()}1.0B Non-Life bancassurance GWP by 2027`,
      'Benchmark: European bancassurance leaders achieve 40% insurance penetration of bank customers',
      'Revenue synergy: Partner merger creates unique distribution opportunity'
    ],
    pmoDataFeeds: [
      'Jira: 14 stories completed, 4 in progress, 12 in backlog',
      'Partner: 200 branches in pilot program'
    ],
    riskFlags: [],
    velocity: 28,
    burndownHealth: 86,
    qualityScore: 84
  },

  {
    id: 'proj-banca-life',
    name: 'Life Distribution Capital-Light Boost',
    description: 'Capital-light life insurance offer through banking channel focusing on unit-linked and protection products. Leverages Partner\'s wealth management relationships for life insurance cross-sell.',
    bu: 'Distribution',
    portfolioTheme: 'Capital Optimization',
    artName: 'Life Distribution ART',
    safeStage: 'implementing',
    status: 'green',
    priority: 'medium',
    startDate: '2025-05-01',
    targetEndDate: '2026-02-28',
    currentPI: 2,
    totalPIs: 4,
    features: [
      {
        id: 'feat-bl-unitlinked',
        epicId: 'proj-banca-life',
        title: 'Bank-Channel Unit-Linked Suite',
        description: 'Unit-linked products designed for bank distribution with wealth management integration',
        benefitHypothesis: `Capture ${cs()}800M in new unit-linked AUM through Partner wealth advisors`,
        acceptanceCriteria: ['3 risk-profile matched products', 'MiFID II cross-selling compliance', 'Integration with Partner wealth platform', 'Daily NAV visibility for advisors'],
        wsjfScore: 26,
        status: 'implementing',
        targetPI: 2,
        stories: [
          {
            id: 'story-bl-001',
            featureId: 'feat-bl-unitlinked',
            title: 'Wealth platform integration',
            description: 'Integrate unit-linked products into Partner wealth management interface',
            acceptanceCriteria: ['Product visibility in wealth dashboard', 'Seamless purchase flow', 'Portfolio consolidation view', 'Performance reporting'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 6,
            assignedTeam: 'Bank Integration Team',
            tasks: [
              { id: 'task-bl-001', storyId: 'story-bl-001', title: 'Partner wealth API connector', description: 'Connect to Partner wealth management platform', status: 'done', assignee: 'Simone Orsini', estimatedHours: 20, actualHours: 22, priority: 'high' },
              { id: 'task-bl-002', storyId: 'story-bl-001', title: 'Product display component', description: 'Unit-linked product card in wealth UI', status: 'in-progress', assignee: 'Chiara Pugliese', estimatedHours: 12, actualHours: 8, priority: 'high' }
            ]
          },
          {
            id: 'story-bl-002',
            featureId: 'feat-bl-unitlinked',
            title: 'MiFID II cross-sell compliance',
            description: 'Ensure unit-linked cross-selling meets MiFID II requirements',
            acceptanceCriteria: ['Cross-sell suitability check', 'Product governance documentation', 'Advisor training tracking', 'Conflict of interest declaration'],
            storyPoints: 8,
            status: 'ready',
            sprint: 7,
            assignedTeam: 'Regulatory Team',
            tasks: [
              { id: 'task-bl-003', storyId: 'story-bl-002', title: 'Suitability check flow', description: 'Automated MiFID II suitability assessment', status: 'todo', assignee: 'Chiara Pugliese', estimatedHours: 16, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-bl-protection',
        epicId: 'proj-banca-life',
        title: 'Bank Protection Products',
        description: 'Life protection products linked to bank lending events (mortgage, personal loan)',
        benefitHypothesis: `Achieve 60% protection attach rate on new mortgages, generating ${cs()}120M premium`,
        acceptanceCriteria: ['Mortgage protection product', 'Personal loan protection', 'Instant underwriting', 'Payment via bank debit'],
        wsjfScore: 24,
        status: 'analyzing',
        targetPI: 3,
        stories: [
          {
            id: 'story-bl-003',
            featureId: 'feat-bl-protection',
            title: 'Mortgage protection product',
            description: 'Decreasing term life cover linked to mortgage balance',
            acceptanceCriteria: ['Coverage matches outstanding mortgage', `Simplified underwriting for <${cs()}500K`, 'Premium deducted from bank account', 'Automatic coverage reduction with amortization'],
            storyPoints: 13,
            status: 'backlog',
            sprint: 9,
            assignedTeam: 'Bank Protection Team',
            tasks: []
          }
        ],
        dependencies: ['feat-bl-unitlinked']
      }
    ],
    resources: [
      { id: 'res-bl-001', name: 'Simone Orsini', role: 'PM', allocation: 100, team: 'Life Distribution ART', costRate: 800 },
      { id: 'res-bl-002', name: 'Chiara Pugliese', role: 'Developer', allocation: 100, team: 'Bank Integration Team', costRate: 700 },
      { id: 'res-bl-003', name: 'Angelo Cattaneo', role: 'BA', allocation: 80, team: 'Regulatory Team', costRate: 650 }
    ],
    totalFTE: 3.0,
    milestones: [
      { id: 'ms-bl-001', name: 'Unit-Linked Integration', targetDate: '2025-09-30', status: 'on-track', deliverables: ['Partner wealth integration', 'First products live'], piNumber: 2 },
      { id: 'ms-bl-002', name: 'Protection Products', targetDate: '2025-12-31', status: 'on-track', deliverables: ['Mortgage protection', 'Loan protection'], piNumber: 3 },
      { id: 'ms-bl-003', name: 'Full Life Offer', targetDate: '2026-02-28', status: 'on-track', deliverables: ['Complete product suite', 'All branches enabled'], piNumber: 4 }
    ],
    dependencies: [
      { id: 'dep-bl-001', sourceProjectId: 'proj-banca-life', targetProjectId: 'proj-life-capitallight', type: 'related', health: 'green', description: 'Uses capital-light product suite for bank distribution', impactIfDelayed: 'Limited product range for bank channel', financialImpact: 1500000 },
      { id: 'dep-bl-002', sourceProjectId: 'proj-banca-life', targetProjectId: 'proj-banca-uniport', type: 'api-dependency', health: 'green', description: 'Life products issued through Enterprise Portal platform', impactIfDelayed: 'Manual issuance process required', financialImpact: 800000 }
    ],
    financials: {
      budget: 5000000,
      spent: 1400000,
      forecast: 4800000,
      currency: `${cs()}`,
      laborCost: 1200000,
      vendorCost: 300000,
      infrastructureCost: 200000,
      contingency: 400000,
      roi: { projected: 30000000, confidence: 80, paybackMonths: 12 }
    },
    aiRecommendations: [
      'Partner wealth advisors show strong appetite for unit-linked - accelerate fund range',
      'Mortgage protection attach rate above expectations in pilot - expand to all branches',
      'Consider adding critical illness cover as optional add-on to mortgage protection'
    ],
    vroInsights: [
      `Growth opportunity: Partner has ${cs()}50B+ in customer deposits convertible to investment products`,
      'Capital efficiency: Unit-linked bancassurance is most capital-efficient life distribution',
      'Cross-sell potential: Bank customers have 2x higher propensity for protection products'
    ],
    pmoDataFeeds: [
      'Jira: 12 stories completed, 4 in progress, 8 in backlog',
      'Partner Pilot: 100 wealth advisors trained, 45 active sellers'
    ],
    riskFlags: [],
    velocity: 24,
    burndownHealth: 90,
    qualityScore: 86
  },

  // ============ CLIMATE CHANGE (3 projects) ============
  {
    id: 'proj-climate-decarbonization',
    name: 'Scope 1&2 Emissions Reduction Program',
    description: 'Group-wide decarbonization of operations. 46.2% reduction target by 2030. Covers all buildings (Italy and abroad), employee car fleet. Science-based target aligned with 1.5°C scenario per IPCC AR6.',
    bu: 'Corporate & Holding',
    portfolioTheme: 'ESG & Sustainability',
    artName: 'Decarbonization ART',
    safeStage: 'implementing',
    status: 'green',
    priority: 'critical',
    startDate: '2025-01-01',
    targetEndDate: '2030-12-31',
    currentPI: 3,
    totalPIs: 20,
    features: [
      {
        id: 'feat-cc-building-efficiency',
        epicId: 'proj-climate-decarbonization',
        title: 'Building Energy Efficiency',
        description: 'Energy efficiency retrofit program for all Insurance Group buildings across Italy and abroad to reduce Scope 1&2 emissions from real estate operations',
        benefitHypothesis: 'Reduce building energy consumption by 35% and eliminate 12,000 tCO2e annually from Group real estate portfolio',
        acceptanceCriteria: ['Complete energy audits for all Group buildings', 'LED lighting retrofit across 100% of offices', 'HVAC system upgrades to A++ rated equipment', 'Smart building management system deployed'],
        wsjfScore: 30,
        status: 'implementing',
        targetPI: 3,
        stories: [
          {
            id: 'story-cc-001',
            featureId: 'feat-cc-building-efficiency',
            title: 'Energy audit and baseline measurement',
            description: 'Complete ISO 50001 energy audits across all Group buildings to establish emissions baseline per GHG Protocol',
            acceptanceCriteria: ['Audit 100% of owned buildings', 'Establish Scope 1&2 baseline per location', 'Identify top 20 highest-emission sites', 'Generate investment priority matrix'],
            storyPoints: 13,
            status: 'done',
            sprint: 6,
            assignedTeam: 'Sustainability Operations',
            tasks: [
              { id: 'task-cc-001', storyId: 'story-cc-001', title: 'ISO 50001 audit procurement', description: 'Engage certified energy auditors for Group-wide assessment', status: 'done', assignee: 'Elena Marchetti', estimatedHours: 24, actualHours: 20, priority: 'high' },
              { id: 'task-cc-002', storyId: 'story-cc-001', title: 'GHG Protocol baseline calculation', description: 'Calculate Scope 1&2 emissions baseline using market-based methodology', status: 'done', assignee: 'Paolo Ferrero', estimatedHours: 16, actualHours: 18, priority: 'high' },
              { id: 'task-cc-003', storyId: 'story-cc-001', title: 'Site prioritization scoring', description: 'Rank buildings by emission intensity and retrofit ROI potential', status: 'done', assignee: 'Elena Marchetti', estimatedHours: 12, actualHours: 10, priority: 'medium' }
            ]
          },
          {
            id: 'story-cc-002',
            featureId: 'feat-cc-building-efficiency',
            title: 'Smart building management deployment',
            description: 'Deploy IoT-based building management system for real-time energy monitoring and automated HVAC optimization',
            acceptanceCriteria: ['IoT sensors in all major buildings', 'Real-time energy dashboard', 'Automated HVAC scheduling', '15% energy reduction from automation'],
            storyPoints: 21,
            status: 'in-progress',
            sprint: 8,
            assignedTeam: 'Sustainability Operations',
            tasks: [
              { id: 'task-cc-004', storyId: 'story-cc-002', title: 'IoT sensor network installation', description: 'Install energy monitoring sensors across top 20 buildings', status: 'in-progress', assignee: 'Davide Santoro', estimatedHours: 32, actualHours: 18, priority: 'high' },
              { id: 'task-cc-005', storyId: 'story-cc-002', title: 'Energy dashboard development', description: 'Build real-time energy consumption and emissions dashboard', status: 'in-progress', assignee: 'Paolo Ferrero', estimatedHours: 20, actualHours: 12, priority: 'high' },
              { id: 'task-cc-006', storyId: 'story-cc-002', title: 'HVAC automation rules engine', description: 'Configure automated HVAC scheduling based on occupancy and weather', status: 'todo', assignee: 'Davide Santoro', estimatedHours: 16, actualHours: 0, priority: 'medium' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-cc-fleet-electrification',
        epicId: 'proj-climate-decarbonization',
        title: 'Fleet Electrification',
        description: 'Transition employee car fleet to electric vehicles and install charging infrastructure at Group locations',
        benefitHypothesis: 'Eliminate 8,500 tCO2e annually from employee fleet and reduce fleet operating costs by 25%',
        acceptanceCriteria: ['50% of fleet converted to EV by 2027', 'Charging stations at all major Group locations', 'Fleet carbon tracking integrated with ESG reporting', 'Employee EV adoption incentive program launched'],
        wsjfScore: 28,
        status: 'implementing',
        targetPI: 4,
        stories: [
          {
            id: 'story-cc-003',
            featureId: 'feat-cc-fleet-electrification',
            title: 'EV fleet procurement and rollout',
            description: 'Procure electric vehicles for employee fleet replacement cycle aligned with lease expiration schedule',
            acceptanceCriteria: ['EV procurement framework agreement signed', 'First 200 vehicles delivered', 'Employee training on EV operations', 'Fleet management system updated for EVs'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 8,
            assignedTeam: 'Fleet & Facilities',
            tasks: [
              { id: 'task-cc-007', storyId: 'story-cc-003', title: 'EV vendor selection and RFP', description: 'Evaluate and select EV suppliers for fleet replacement program', status: 'done', assignee: 'Lucia Morandi', estimatedHours: 16, actualHours: 14, priority: 'high' },
              { id: 'task-cc-008', storyId: 'story-cc-003', title: 'First batch EV delivery coordination', description: 'Coordinate delivery and registration of first 200 electric vehicles', status: 'in-progress', assignee: 'Lucia Morandi', estimatedHours: 20, actualHours: 12, priority: 'high' }
            ]
          },
          {
            id: 'story-cc-004',
            featureId: 'feat-cc-fleet-electrification',
            title: 'Charging infrastructure deployment',
            description: 'Install EV charging stations at all major Insurance Group office locations across Italy',
            acceptanceCriteria: ['Charging stations at 30 locations', 'Smart charging with load balancing', 'Integration with building energy management', 'Employee booking system for charging slots'],
            storyPoints: 13,
            status: 'ready',
            sprint: 9,
            assignedTeam: 'Fleet & Facilities',
            tasks: [
              { id: 'task-cc-009', storyId: 'story-cc-004', title: 'Charging station site assessment', description: 'Assess electrical capacity and installation requirements at Group locations', status: 'done', assignee: 'Davide Santoro', estimatedHours: 12, actualHours: 10, priority: 'high' },
              { id: 'task-cc-010', storyId: 'story-cc-004', title: 'Charging infrastructure installation', description: 'Install and commission EV chargers at first 15 priority locations', status: 'todo', assignee: 'Davide Santoro', estimatedHours: 24, actualHours: 0, priority: 'high' }
            ]
          }
        ],
        dependencies: ['feat-cc-building-efficiency']
      },
      {
        id: 'feat-cc-renewable-procurement',
        epicId: 'proj-climate-decarbonization',
        title: 'Renewable Energy Procurement',
        description: 'Transition Group electricity supply to 100% certified renewable sources through PPAs and green energy certificates',
        benefitHypothesis: 'Achieve 100% renewable electricity sourcing and reduce market-based Scope 2 emissions by 90%',
        acceptanceCriteria: ['100% renewable electricity by 2027', 'Long-term PPA agreements signed', 'GO (Guarantee of Origin) certificates for all consumption', 'Residual emissions offset strategy defined'],
        wsjfScore: 26,
        status: 'implementing',
        targetPI: 3,
        stories: [
          {
            id: 'story-cc-005',
            featureId: 'feat-cc-renewable-procurement',
            title: 'PPA negotiation and execution',
            description: 'Negotiate and execute Power Purchase Agreements with renewable energy providers for Group electricity needs',
            acceptanceCriteria: ['PPA covering 80% of electricity demand', 'Fixed pricing for 10-year term', 'Italian solar/wind sources preferred', 'Additionality criteria met'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 7,
            assignedTeam: 'Procurement & Sustainability',
            tasks: [
              { id: 'task-cc-011', storyId: 'story-cc-005', title: 'Green bond assessment', description: 'Evaluate green bond investment options for ESG-aligned portfolio allocation', status: 'done', assignee: 'Elena Marchetti', estimatedHours: 16, actualHours: 14, priority: 'high' },
              { id: 'task-cc-012', storyId: 'story-cc-005', title: 'ESG vendor contract review', description: 'Negotiate terms with shortlisted ESG data and ratings providers', status: 'in-progress', assignee: 'Elena Marchetti', estimatedHours: 24, actualHours: 16, priority: 'high' }
            ]
          },
          {
            id: 'story-cc-006',
            featureId: 'feat-cc-renewable-procurement',
            title: 'Green certificate management system',
            description: 'Implement tracking system for Guarantee of Origin certificates and renewable energy attribution',
            acceptanceCriteria: ['Automated GO certificate tracking', 'Integration with ESG reporting platform', 'Audit trail for CSRD compliance', 'Monthly renewable energy reports'],
            storyPoints: 8,
            status: 'ready',
            sprint: 9,
            assignedTeam: 'Procurement & Sustainability',
            tasks: [
              { id: 'task-cc-013', storyId: 'story-cc-006', title: 'GO certificate tracking platform', description: 'Deploy platform for managing Guarantee of Origin certificates', status: 'todo', assignee: 'Paolo Ferrero', estimatedHours: 16, actualHours: 0, priority: 'medium' },
              { id: 'task-cc-014', storyId: 'story-cc-006', title: 'ESG reporting integration', description: 'Connect renewable energy data to Group ESG reporting workflow', status: 'todo', assignee: 'Paolo Ferrero', estimatedHours: 12, actualHours: 0, priority: 'medium' }
            ]
          }
        ],
        dependencies: []
      }
    ],
    resources: [
      { id: 'res-cc-001', name: 'Elena Marchetti', role: 'RTE', allocation: 100, team: 'Decarbonization ART', costRate: 800 },
      { id: 'res-cc-002', name: 'Paolo Ferrero', role: 'Architect', allocation: 80, team: 'Sustainability Operations', costRate: 750 },
      { id: 'res-cc-003', name: 'Davide Santoro', role: 'Developer', allocation: 100, team: 'Fleet & Facilities', costRate: 650 },
      { id: 'res-cc-004', name: 'Lucia Morandi', role: 'PO', allocation: 80, team: 'Procurement & Sustainability', costRate: 700 }
    ],
    totalFTE: 5.0,
    milestones: [
      { id: 'ms-cc-001', name: 'Emissions Baseline Complete', targetDate: '2025-06-30', status: 'completed', deliverables: ['GHG Protocol baseline report', 'Site prioritization matrix', 'Investment roadmap'], piNumber: 2 },
      { id: 'ms-cc-002', name: 'Fleet Electrification Phase 1', targetDate: '2025-12-31', status: 'on-track', deliverables: ['200 EVs deployed', 'Charging at 15 locations', 'Fleet carbon tracking live'], piNumber: 4 },
      { id: 'ms-cc-003', name: '100% Renewable Electricity', targetDate: '2027-06-30', status: 'on-track', deliverables: ['PPA agreements executed', 'GO certificates covering 100% consumption', 'Scope 2 market-based near-zero'], piNumber: 10 }
    ],
    dependencies: [
      { id: 'dep-cc-001', sourceProjectId: 'proj-climate-decarbonization', targetProjectId: 'proj-climate-investment', type: 'related', health: 'green', description: 'Operational decarbonization targets feed into Group-wide NZAOA reporting and climate disclosure', impactIfDelayed: 'Inconsistent emissions data for investment portfolio carbon intensity calculations', financialImpact: 2000000 }
    ],
    financials: {
      budget: 18000000,
      spent: 5200000,
      forecast: 17500000,
      currency: `${cs()}`,
      laborCost: 4800000,
      vendorCost: 6000000,
      infrastructureCost: 5200000,
      contingency: 1500000,
      roi: { projected: 45000000, confidence: 78, paybackMonths: 36 }
    },
    aiRecommendations: [
      'Fleet electrification ahead of schedule — consider accelerating Phase 2 procurement to 2026 Q1',
      'Smart building automation showing 18% energy savings vs 15% target — expand to remaining sites',
      'PPA pricing favorable in current market — recommend locking in 10-year terms before rate increases'
    ],
    vroInsights: [
      'Science-based target: 46.2% Scope 1&2 reduction by 2030 on track with current trajectory',
      'Market-based emissions declining faster than location-based due to renewable procurement strategy',
      'Fleet electrification generating positive ROI through fuel cost savings within 24 months'
    ],
    pmoDataFeeds: [
      'ESG Platform: 28% Scope 1&2 reduction achieved to date (target 46.2% by 2030)',
      'Fleet Management: 142 EVs deployed, 58 pending delivery',
      'Energy Management: 22 buildings with smart monitoring, 8 retrofit complete'
    ],
    riskFlags: [
      'Reinsurance treaty renewal negotiations extended due to hardening market conditions',
      'ESG data collection process delays at 3 subsidiary entities'
    ],
    velocity: 38,
    burndownHealth: 85,
    qualityScore: 90
  },

  {
    id: 'proj-climate-investment',
    name: 'Net Zero Investment Portfolio Transition',
    description: `Transition investment portfolio to net-zero by 2050. NZAOA commitments: 50% reduction by 2030 in carbon intensity of listed equities and corporate bonds (baseline Sep 2022). Engagement with top 20 highest-emission companies. ${cs()}1,800M increase in SDG thematic investments.`,
    bu: 'Corporate & Holding',
    portfolioTheme: 'ESG & Sustainability',
    artName: 'Responsible Investment ART',
    safeStage: 'implementing',
    status: 'amber',
    priority: 'critical',
    startDate: '2025-01-01',
    targetEndDate: '2030-12-31',
    currentPI: 4,
    totalPIs: 20,
    features: [
      {
        id: 'feat-cc-portfolio-decarb',
        epicId: 'proj-climate-investment',
        title: 'Portfolio Decarbonization & Carbon Intensity Reduction',
        description: 'Reduce carbon intensity of listed equities and corporate bonds portfolio by 50% by 2030 (baseline September 2022) per NZAOA commitment',
        benefitHypothesis: `Reduce portfolio transition risk exposure by ${cs()}500M and achieve NZAOA intermediate target ahead of schedule`,
        acceptanceCriteria: ['Carbon intensity tracking for 100% of listed portfolio', 'Quarterly portfolio carbon footprint reporting', 'Sector-level decarbonization pathways defined', 'Integration with investment decision workflow'],
        wsjfScore: 34,
        status: 'implementing',
        targetPI: 4,
        stories: [
          {
            id: 'story-cc-007',
            featureId: 'feat-cc-portfolio-decarb',
            title: 'Portfolio carbon intensity measurement platform',
            description: 'Build comprehensive carbon intensity measurement and tracking platform for listed equities and corporate bonds using PCAF methodology',
            acceptanceCriteria: ['PCAF-aligned carbon accounting', 'Coverage of 100% listed portfolio', 'Baseline September 2022 validated', 'Quarterly automated reporting'],
            storyPoints: 21,
            status: 'done',
            sprint: 6,
            assignedTeam: 'ESG Investment Analytics',
            tasks: [
              { id: 'task-cc-015', storyId: 'story-cc-007', title: 'PCAF data model implementation', description: 'Implement Partnership for Carbon Accounting Financials data model for portfolio emissions', status: 'done', assignee: 'Federica Colombo', estimatedHours: 24, actualHours: 28, priority: 'high' },
              { id: 'task-cc-016', storyId: 'story-cc-007', title: 'ESG data provider integration', description: 'Integrate MSCI and ISS ESG carbon data feeds for portfolio-level carbon intensity', status: 'done', assignee: 'Alberto Ricci', estimatedHours: 20, actualHours: 22, priority: 'high' },
              { id: 'task-cc-017', storyId: 'story-cc-007', title: 'Baseline validation and reporting', description: 'Validate September 2022 carbon intensity baseline and build quarterly reporting pipeline', status: 'done', assignee: 'Federica Colombo', estimatedHours: 16, actualHours: 14, priority: 'high' }
            ]
          },
          {
            id: 'story-cc-008',
            featureId: 'feat-cc-portfolio-decarb',
            title: 'Sector decarbonization pathway integration',
            description: 'Integrate IEA Net Zero sector pathways into investment screening and portfolio construction process',
            acceptanceCriteria: ['IEA sector pathways mapped to portfolio sectors', 'Traffic light system for sector alignment', 'Integration with portfolio management system', 'Quarterly alignment assessment'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 9,
            assignedTeam: 'ESG Investment Analytics',
            tasks: [
              { id: 'task-cc-018', storyId: 'story-cc-008', title: 'IEA pathway data integration', description: 'Map IEA Net Zero 2050 sector pathways to GICS sector classifications', status: 'done', assignee: 'Alberto Ricci', estimatedHours: 16, actualHours: 14, priority: 'high' },
              { id: 'task-cc-019', storyId: 'story-cc-008', title: 'Portfolio alignment scoring engine', description: 'Build scoring engine to assess portfolio alignment with sector decarbonization pathways', status: 'in-progress', assignee: 'Federica Colombo', estimatedHours: 24, actualHours: 16, priority: 'high' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-cc-sdg-investments',
        epicId: 'proj-climate-investment',
        title: 'SDG Thematic Investments Scaling',
        description: `Scale up SDG-aligned thematic investments by up to ${cs()}1,800M across green bonds, renewable energy infrastructure, and social impact investments`,
        benefitHypothesis: `Generate risk-adjusted returns of 4-6% while contributing ${cs()}1,800M to UN Sustainable Development Goals`,
        acceptanceCriteria: ['SDG investment taxonomy framework deployed', `Pipeline of ${cs()}2B+ qualified opportunities`, 'Quarterly impact reporting for SDG alignment', 'Integration with Group investment governance'],
        wsjfScore: 30,
        status: 'implementing',
        targetPI: 5,
        stories: [
          {
            id: 'story-cc-009',
            featureId: 'feat-cc-sdg-investments',
            title: 'SDG investment taxonomy and screening',
            description: 'Develop internal SDG investment taxonomy aligned with EU Taxonomy Regulation and SFDR for screening investment opportunities',
            acceptanceCriteria: ['EU Taxonomy-aligned classification system', 'Screening criteria for all 17 SDGs', 'Integration with deal pipeline workflow', 'SFDR Article 9 compliance'],
            storyPoints: 13,
            status: 'done',
            sprint: 5,
            assignedTeam: 'Responsible Investment',
            tasks: [
              { id: 'task-cc-020', storyId: 'story-cc-009', title: 'EU Taxonomy mapping framework', description: 'Map EU Taxonomy technical screening criteria to investment screening workflow', status: 'done', assignee: 'Gianluca Pagani', estimatedHours: 20, actualHours: 22, priority: 'high' },
              { id: 'task-cc-021', storyId: 'story-cc-009', title: 'SDG impact assessment methodology', description: 'Define impact assessment methodology for SDG contribution measurement', status: 'done', assignee: 'Gianluca Pagani', estimatedHours: 16, actualHours: 18, priority: 'high' }
            ]
          },
          {
            id: 'story-cc-010',
            featureId: 'feat-cc-sdg-investments',
            title: 'Green bond and impact investment pipeline',
            description: `Build and manage pipeline of green bond and impact investment opportunities to achieve ${cs()}1,800M SDG investment target`,
            acceptanceCriteria: [`${cs()}500M+ pipeline identified in first year`, 'Due diligence framework for green bonds', 'Impact reporting for allocated capital', 'Quarterly pipeline review process'],
            storyPoints: 21,
            status: 'in-progress',
            sprint: 8,
            assignedTeam: 'Responsible Investment',
            tasks: [
              { id: 'task-cc-022', storyId: 'story-cc-010', title: 'Green bond market screening', description: 'Screen green bond market for opportunities meeting Enterprise SDG criteria', status: 'in-progress', assignee: 'Gianluca Pagani', estimatedHours: 24, actualHours: 14, priority: 'high' },
              { id: 'task-cc-023', storyId: 'story-cc-010', title: 'Impact reporting framework', description: 'Build impact reporting framework for SDG-aligned investments', status: 'todo', assignee: 'Alberto Ricci', estimatedHours: 16, actualHours: 0, priority: 'medium' },
              { id: 'task-cc-024', storyId: 'story-cc-010', title: 'Investment committee ESG integration', description: 'Embed SDG screening into standard investment committee approval workflow', status: 'todo', assignee: 'Federica Colombo', estimatedHours: 12, actualHours: 0, priority: 'medium' }
            ]
          }
        ],
        dependencies: ['feat-cc-portfolio-decarb']
      },
      {
        id: 'feat-cc-exclusion-engagement',
        epicId: 'proj-climate-investment',
        title: 'Sectoral Exclusion & Engagement Program',
        description: 'Implement coal and unconventional mining exclusion policy (>30% revenue threshold) and structured engagement with top 20 highest-emission portfolio companies',
        benefitHypothesis: `Reduce portfolio exposure to stranded asset risk by ${cs()}200M and drive real-economy emissions reductions through active engagement`,
        acceptanceCriteria: ['Exclusion policy applied to 100% of portfolio', 'Top 20 emitters engagement program active', 'Annual engagement progress report published', 'Escalation framework for non-responsive companies'],
        wsjfScore: 28,
        status: 'implementing',
        targetPI: 3,
        stories: [
          {
            id: 'story-cc-011',
            featureId: 'feat-cc-exclusion-engagement',
            title: 'Coal and unconventional mining exclusion implementation',
            description: 'Implement automated screening and exclusion of companies deriving >30% revenue from coal and unconventional mining across all investment portfolios',
            acceptanceCriteria: ['Automated revenue threshold screening', 'Exclusion applied to equities, bonds, and funds', 'Quarterly compliance monitoring', 'Exception governance process defined'],
            storyPoints: 13,
            status: 'done',
            sprint: 4,
            assignedTeam: 'Investment Compliance',
            tasks: [
              { id: 'task-cc-025', storyId: 'story-cc-011', title: 'Exclusion screening automation', description: 'Automate coal and mining revenue threshold screening using ESG data providers', status: 'done', assignee: 'Alberto Ricci', estimatedHours: 16, actualHours: 14, priority: 'high' },
              { id: 'task-cc-026', storyId: 'story-cc-011', title: 'Portfolio compliance sweep', description: 'Execute initial compliance sweep and divest non-compliant holdings', status: 'done', assignee: 'Federica Colombo', estimatedHours: 12, actualHours: 14, priority: 'high' }
            ]
          },
          {
            id: 'story-cc-012',
            featureId: 'feat-cc-exclusion-engagement',
            title: 'Top 20 emitters engagement program',
            description: 'Design and execute structured engagement program with top 20 highest-emission companies in investment portfolio',
            acceptanceCriteria: ['Top 20 emitters identified and prioritized', 'Engagement letters sent with specific asks', 'Quarterly engagement tracking dashboard', 'Escalation to proxy voting if no progress'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 7,
            assignedTeam: 'Responsible Investment',
            tasks: [
              { id: 'task-cc-027', storyId: 'story-cc-012', title: 'Engagement strategy and letter drafting', description: 'Draft engagement strategy and initial letters for top 20 emitters with specific transition asks', status: 'done', assignee: 'Gianluca Pagani', estimatedHours: 16, actualHours: 18, priority: 'high' },
              { id: 'task-cc-028', storyId: 'story-cc-012', title: 'Engagement tracking and escalation', description: 'Build engagement tracking dashboard and define escalation framework', status: 'in-progress', assignee: 'Gianluca Pagani', estimatedHours: 12, actualHours: 8, priority: 'high' }
            ]
          }
        ],
        dependencies: ['feat-cc-portfolio-decarb']
      }
    ],
    resources: [
      { id: 'res-cc-005', name: 'Federica Colombo', role: 'RTE', allocation: 100, team: 'Responsible Investment ART', costRate: 850 },
      { id: 'res-cc-006', name: 'Alberto Ricci', role: 'Architect', allocation: 80, team: 'ESG Investment Analytics', costRate: 800 },
      { id: 'res-cc-007', name: 'Gianluca Pagani', role: 'PO', allocation: 100, team: 'Responsible Investment', costRate: 750 },
      { id: 'res-cc-008', name: 'Silvia Trevisan', role: 'BA', allocation: 80, team: 'Investment Compliance', costRate: 700 }
    ],
    totalFTE: 5.5,
    milestones: [
      { id: 'ms-cc-004', name: 'Carbon Intensity Baseline Validated', targetDate: '2025-06-30', status: 'completed', deliverables: ['PCAF-aligned baseline report', 'September 2022 baseline validated', 'Quarterly reporting pipeline live'], piNumber: 2 },
      { id: 'ms-cc-005', name: 'Exclusion Policy Fully Implemented', targetDate: '2025-09-30', status: 'on-track', deliverables: ['Coal/mining exclusion automated', 'Portfolio compliance sweep complete', 'Governance framework approved'], piNumber: 3 },
      { id: 'ms-cc-006', name: `SDG Investment ${cs()}500M Milestone`, targetDate: '2026-06-30', status: 'at-risk', deliverables: [`${cs()}500M SDG investments deployed`, 'Impact reporting published', `Pipeline for next ${cs()}500M identified`], piNumber: 6 }
    ],
    dependencies: [
      { id: 'dep-cc-002', sourceProjectId: 'proj-climate-investment', targetProjectId: 'proj-climate-decarbonization', type: 'data-dependency', health: 'green', description: 'Operational emissions data required for integrated Group climate disclosure and NZAOA reporting', impactIfDelayed: 'Incomplete Group carbon footprint for NZAOA annual progress report', financialImpact: 1500000 }
    ],
    financials: {
      budget: 8000000,
      spent: 3500000,
      forecast: 8200000,
      currency: `${cs()}`,
      laborCost: 3200000,
      vendorCost: 2500000,
      infrastructureCost: 800000,
      contingency: 700000,
      roi: { projected: 120000000, confidence: 72, paybackMonths: 48 }
    },
    aiRecommendations: [
      'SDG investment pipeline below target — recommend expanding green bond screening to include transition bonds',
      'Top 20 engagement program showing mixed results — 8 companies responsive, 12 require escalation',
      'Carbon intensity reduction on track at -18% vs baseline — current trajectory exceeds -50% by 2030 target'
    ],
    vroInsights: [
      'NZAOA commitment: 50% carbon intensity reduction by 2030 achievable with current portfolio trajectory',
      'SDG investment returns averaging 4.2% — within 4-6% target range and competitive with conventional portfolio',
      `Exclusion policy eliminated ${cs()}180M in stranded asset exposure — quantifiable transition risk reduction`
    ],
    pmoDataFeeds: [
      `Bloomberg: Portfolio carbon intensity at 142 tCO2e/${cs()}M (baseline 173 tCO2e/${cs()}M Sep 2022)`,
      'ESG Platform: 14 of 20 engagement letters sent, 8 company responses received',
      `Investment Pipeline: ${cs()}320M SDG-aligned investments deployed YTD (target ${cs()}500M by H1 2026)`
    ],
    riskFlags: [
      'SDG investment deployment pace below target — pipeline quality constraints in Italian green bond market',
      'Top 20 engagement response rate at 40% — escalation to proxy voting under consideration for non-responsive companies'
    ],
    velocity: 36,
    burndownHealth: 74,
    qualityScore: 82
  },

  {
    id: 'proj-climate-underwriting',
    name: 'ESG Underwriting & Green Products',
    description: 'Achieve 40% of direct premiums from insurance products and services with environmental and social value. Green box telematics for sustainable driving. Virtual claims assessment. Exclusion of coal and unconventional mining from underwriting. UNEP FIT membership implementation.',
    bu: 'Corporate & Holding',
    portfolioTheme: 'ESG & Sustainability',
    artName: 'ESG Products ART',
    safeStage: 'implementing',
    status: 'green',
    priority: 'high',
    startDate: '2025-03-01',
    targetEndDate: '2027-12-31',
    currentPI: 2,
    totalPIs: 10,
    features: [
      {
        id: 'feat-cc-green-box',
        epicId: 'proj-climate-underwriting',
        title: 'Green Box Sustainable Driving Program',
        description: 'Extend telematics green box program to incentivize and reward sustainable driving behaviors with premium discounts and ESG-linked benefits',
        benefitHypothesis: 'Reduce policyholder fleet CO2 emissions by 15% and increase retention by 8% through sustainability-linked pricing',
        acceptanceCriteria: ['Eco-driving score integrated into pricing', 'CO2 reduction tracking per policyholder', 'Sustainability rewards program launched', 'Green box data feeding ESG product classification'],
        wsjfScore: 32,
        status: 'implementing',
        targetPI: 2,
        stories: [
          {
            id: 'story-cc-013',
            featureId: 'feat-cc-green-box',
            title: 'Eco-driving scoring algorithm',
            description: 'Develop eco-driving scoring algorithm using telematics data to measure and incentivize fuel-efficient driving behaviors',
            acceptanceCriteria: ['Eco-score based on acceleration, braking, speed patterns', 'CO2 per-km estimation from driving data', 'Score correlation with fuel consumption validated', 'Integration with existing telematics platform'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 5,
            assignedTeam: 'Telematics Analytics',
            tasks: [
              { id: 'task-cc-029', storyId: 'story-cc-013', title: 'Eco-driving feature engineering', description: 'Extract eco-driving features from raw telematics accelerometer and GPS data', status: 'done', assignee: 'Marco Pellegrini', estimatedHours: 20, actualHours: 22, priority: 'high' },
              { id: 'task-cc-030', storyId: 'story-cc-013', title: 'CO2 estimation model', description: 'Build ML model to estimate per-km CO2 emissions from driving behavior patterns', status: 'in-progress', assignee: 'Marco Pellegrini', estimatedHours: 16, actualHours: 10, priority: 'high' },
              { id: 'task-cc-031', storyId: 'story-cc-013', title: 'Score validation with fuel data', description: 'Validate eco-driving score against actual fuel consumption data from fleet partners', status: 'todo', assignee: 'Claudia Bertini', estimatedHours: 12, actualHours: 0, priority: 'medium' }
            ]
          },
          {
            id: 'story-cc-014',
            featureId: 'feat-cc-green-box',
            title: 'Sustainability rewards and premium discount program',
            description: 'Design and launch premium discount and rewards program for policyholders demonstrating sustained eco-driving improvement',
            acceptanceCriteria: ['Tiered discount structure for eco-driving scores', 'Integration with renewal pricing workflow', 'Customer communication and engagement plan', 'ROI tracking for sustainability discounts'],
            storyPoints: 13,
            status: 'ready',
            sprint: 6,
            assignedTeam: 'Product Development',
            tasks: [
              { id: 'task-cc-032', storyId: 'story-cc-014', title: 'Discount tier actuarial analysis', description: 'Actuarial analysis of eco-driving discount tiers and impact on loss ratio', status: 'todo', assignee: 'Claudia Bertini', estimatedHours: 16, actualHours: 0, priority: 'high' },
              { id: 'task-cc-033', storyId: 'story-cc-014', title: 'Rewards program design', description: 'Design sustainability rewards catalog and customer engagement mechanics', status: 'todo', assignee: 'Serena Vitali', estimatedHours: 12, actualHours: 0, priority: 'medium' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-cc-virtual-claims',
        epicId: 'proj-climate-underwriting',
        title: 'Virtual Claims Environmental Assessment',
        description: 'Implement virtual claims assessment using AI-powered photo and video analysis to reduce environmental impact of physical inspections',
        benefitHypothesis: 'Reduce claims assessment carbon footprint by 60% and accelerate claims settlement time by 40%',
        acceptanceCriteria: ['AI photo-based damage assessment for motor claims', 'Virtual property inspection capability', 'Carbon footprint tracking for claims process', 'Integration with existing claims workflow'],
        wsjfScore: 28,
        status: 'implementing',
        targetPI: 3,
        stories: [
          {
            id: 'story-cc-015',
            featureId: 'feat-cc-virtual-claims',
            title: 'AI-powered virtual damage assessment',
            description: 'Deploy AI model for remote damage assessment using policyholder-submitted photos and video, eliminating need for physical inspector visits',
            acceptanceCriteria: ['90% accuracy on motor damage assessment', 'Photo/video submission via mobile app', 'Integration with claims management system', 'Adjuster override capability for complex claims'],
            storyPoints: 21,
            status: 'in-progress',
            sprint: 5,
            assignedTeam: 'Claims Innovation',
            tasks: [
              { id: 'task-cc-034', storyId: 'story-cc-015', title: 'Damage assessment ML model training', description: 'Train computer vision model on historical claims photos for automated damage assessment', status: 'in-progress', assignee: 'Marco Pellegrini', estimatedHours: 32, actualHours: 20, priority: 'high' },
              { id: 'task-cc-035', storyId: 'story-cc-015', title: 'Mobile claims photo submission flow', description: 'Build mobile app flow for policyholders to submit damage photos and videos', status: 'in-progress', assignee: 'Serena Vitali', estimatedHours: 20, actualHours: 12, priority: 'high' }
            ]
          },
          {
            id: 'story-cc-016',
            featureId: 'feat-cc-virtual-claims',
            title: 'Claims process carbon footprint tracking',
            description: 'Implement carbon footprint tracking for claims assessment process to measure environmental impact reduction from virtual inspections',
            acceptanceCriteria: ['CO2 per-claim measurement methodology', 'Virtual vs physical inspection comparison', 'Monthly carbon savings dashboard', 'Integration with Group ESG reporting'],
            storyPoints: 8,
            status: 'ready',
            sprint: 7,
            assignedTeam: 'Claims Innovation',
            tasks: [
              { id: 'task-cc-036', storyId: 'story-cc-016', title: 'Claims carbon methodology design', description: 'Define carbon measurement methodology for claims assessment lifecycle', status: 'todo', assignee: 'Claudia Bertini', estimatedHours: 12, actualHours: 0, priority: 'medium' },
              { id: 'task-cc-037', storyId: 'story-cc-016', title: 'Carbon savings dashboard', description: 'Build dashboard tracking environmental impact reduction from virtual claims', status: 'todo', assignee: 'Serena Vitali', estimatedHours: 16, actualHours: 0, priority: 'medium' }
            ]
          }
        ],
        dependencies: []
      },
      {
        id: 'feat-cc-esg-products',
        epicId: 'proj-climate-underwriting',
        title: 'ESG Product Range Expansion',
        description: 'Expand insurance product range with environmental and social value to achieve 40% of direct premiums from ESG products by 2027, including UNEP FIT membership implementation',
        benefitHypothesis: `Capture ${cs()}2B+ ESG premium opportunity and position Enterprise as leading ESG insurer in Italian market`,
        acceptanceCriteria: ['ESG product classification taxonomy deployed', 'New green home and green business product lines launched', 'UNEP FIT principles integrated into underwriting guidelines', 'Quarterly ESG premium tracking and reporting'],
        wsjfScore: 26,
        status: 'analyzing',
        targetPI: 4,
        stories: [
          {
            id: 'story-cc-017',
            featureId: 'feat-cc-esg-products',
            title: 'ESG product taxonomy and classification',
            description: 'Develop internal taxonomy for classifying insurance products by environmental and social value contribution aligned with UNEP FIT Principles for Sustainable Insurance',
            acceptanceCriteria: ['Taxonomy covering all product lines', 'UNEP PSI alignment assessment', 'Existing portfolio classified', 'Gap analysis for new product opportunities'],
            storyPoints: 13,
            status: 'in-progress',
            sprint: 6,
            assignedTeam: 'Product Development',
            tasks: [
              { id: 'task-cc-038', storyId: 'story-cc-017', title: 'UNEP PSI framework mapping', description: 'Map UNEP Principles for Sustainable Insurance to Enterprise product development process', status: 'done', assignee: 'Claudia Bertini', estimatedHours: 16, actualHours: 14, priority: 'high' },
              { id: 'task-cc-039', storyId: 'story-cc-017', title: 'Product ESG classification engine', description: 'Build classification engine to tag existing and new products by ESG contribution', status: 'in-progress', assignee: 'Serena Vitali', estimatedHours: 20, actualHours: 12, priority: 'high' }
            ]
          },
          {
            id: 'story-cc-018',
            featureId: 'feat-cc-esg-products',
            title: 'Green insurance product line development',
            description: 'Design and launch new green insurance products including green home, green business, and renewable energy installation coverage',
            acceptanceCriteria: ['Green home insurance product approved', 'Green business coverage for sustainable enterprises', 'Renewable energy installation protection', 'Coal/unconventional mining exclusion in underwriting'],
            storyPoints: 21,
            status: 'backlog',
            sprint: 8,
            assignedTeam: 'Product Development',
            tasks: [
              { id: 'task-cc-040', storyId: 'story-cc-018', title: 'Green home product design', description: 'Design green home insurance product with energy efficiency incentives', status: 'todo', assignee: 'Claudia Bertini', estimatedHours: 24, actualHours: 0, priority: 'high' },
              { id: 'task-cc-041', storyId: 'story-cc-018', title: 'Underwriting exclusion policy implementation', description: 'Implement coal and unconventional mining exclusion in underwriting guidelines', status: 'todo', assignee: 'Serena Vitali', estimatedHours: 12, actualHours: 0, priority: 'high' },
              { id: 'task-cc-042', storyId: 'story-cc-018', title: 'Regulatory product approval submission', description: 'Prepare and submit new green product filings to Regulatory for regulatory approval', status: 'todo', assignee: 'Claudia Bertini', estimatedHours: 16, actualHours: 0, priority: 'medium' }
            ]
          }
        ],
        dependencies: ['feat-cc-green-box']
      }
    ],
    resources: [
      { id: 'res-cc-009', name: 'Marco Pellegrini', role: 'Architect', allocation: 100, team: 'Claims Innovation', costRate: 800 },
      { id: 'res-cc-010', name: 'Claudia Bertini', role: 'PO', allocation: 100, team: 'Product Development', costRate: 750 },
      { id: 'res-cc-011', name: 'Serena Vitali', role: 'Developer', allocation: 80, team: 'ESG Products ART', costRate: 650 },
      { id: 'res-cc-012', name: 'Tommaso De Luca', role: 'RTE', allocation: 80, team: 'ESG Products ART', costRate: 800 }
    ],
    totalFTE: 5.0,
    milestones: [
      { id: 'ms-cc-007', name: 'Green Box Eco-Score Launch', targetDate: '2025-09-30', status: 'on-track', deliverables: ['Eco-driving score in production', 'Sustainability rewards program live', 'First premium discounts applied'], piNumber: 3 },
      { id: 'ms-cc-008', name: 'Virtual Claims Assessment Live', targetDate: '2026-03-31', status: 'on-track', deliverables: ['AI damage assessment for motor claims', 'Carbon footprint tracking live', '60% reduction in physical inspections'], piNumber: 5 },
      { id: 'ms-cc-009', name: '40% ESG Premium Target', targetDate: '2027-12-31', status: 'on-track', deliverables: ['Full ESG product range launched', 'UNEP FIT principles embedded', '40% of premiums from ESG products'], piNumber: 10 }
    ],
    dependencies: [
      { id: 'dep-cc-003', sourceProjectId: 'proj-climate-underwriting', targetProjectId: 'proj-motor-telematics', type: 'data-dependency', health: 'green', description: 'Green box eco-driving scores require telematics data from Smart Move platform', impactIfDelayed: 'Cannot launch eco-driving sustainability rewards without telematics scoring', financialImpact: 1800000 }
    ],
    financials: {
      budget: 12000000,
      spent: 3800000,
      forecast: 11500000,
      currency: `${cs()}`,
      laborCost: 3400000,
      vendorCost: 3200000,
      infrastructureCost: 2800000,
      contingency: 1000000,
      roi: { projected: 85000000, confidence: 76, paybackMonths: 24 }
    },
    aiRecommendations: [
      'Eco-driving score showing strong correlation with fuel savings — recommend accelerating rewards program launch',
      'Virtual claims AI model accuracy at 87% — needs 3% improvement to meet 90% target before production launch',
      'ESG product classification reveals 28% of current portfolio already qualifies — gap to 40% target is achievable'
    ],
    vroInsights: [
      'Strategic target: 40% of direct premiums from ESG products achievable with current product pipeline',
      'Green box eco-driving data creating unique competitive advantage in sustainability-linked motor pricing',
      'Virtual claims assessment reducing both costs and carbon — dual value proposition for customer and Group'
    ],
    pmoDataFeeds: [
      'Telematics: Eco-driving score piloted with 50,000 policyholders, average score 72/100',
      'Claims: Virtual assessment piloted on 2,400 motor claims, 87% accuracy achieved',
      'Product: 28% of current premium base classified as ESG (target 40% by 2027)'
    ],
    riskFlags: [
      'Virtual claims AI accuracy at 87% — below 90% production threshold, additional training data needed',
      'Regulatory regulatory timeline for new green product approvals uncertain'
    ],
    velocity: 40,
    burndownHealth: 82,
    qualityScore: 86
  }
];

// ============ HELPER FUNCTIONS ============

export function getProjectById(id: string): SAFeProject | undefined {
  return safeProjects.find(p => p.id === id);
}

export function getProjectsByBU(bu: SAFeProject['bu']): SAFeProject[] {
  return safeProjects.filter(p => p.bu === bu);
}

export function getProjectsByStage(stage: SAFeProject['safeStage']): SAFeProject[] {
  return safeProjects.filter(p => p.safeStage === stage);
}

export function getProjectDependencies(projectId: string): Dependency[] {
  const project = getProjectById(projectId);
  if (!project) return [];
  return project.dependencies;
}

export function getProjectsBlockedBy(projectId: string): SAFeProject[] {
  return safeProjects.filter(p => 
    p.dependencies.some(d => d.targetProjectId === projectId && d.type === 'blocked-by')
  );
}

export function getProjectsBlocking(projectId: string): SAFeProject[] {
  return safeProjects.filter(p => 
    p.dependencies.some(d => d.targetProjectId === projectId && d.type === 'blocks')
  );
}

export function getTotalPortfolioValue(): number {
  return safeProjects.reduce((sum, p) => sum + p.financials.roi.projected, 0);
}

export function getTotalBudget(): number {
  return safeProjects.reduce((sum, p) => sum + p.financials.budget, 0);
}

export function getTotalSpent(): number {
  return safeProjects.reduce((sum, p) => sum + p.financials.spent, 0);
}

export function getCriticalDependencies(): Dependency[] {
  return safeProjects.flatMap(p => p.dependencies).filter(d => d.health === 'red');
}

export function getAtRiskMilestones(): { project: SAFeProject; milestone: Milestone }[] {
  const atRisk: { project: SAFeProject; milestone: Milestone }[] = [];
  safeProjects.forEach(p => {
    p.milestones.forEach(m => {
      if (m.status === 'at-risk' || m.status === 'missed') {
        atRisk.push({ project: p, milestone: m });
      }
    });
  });
  return atRisk;
}

export function getAllStories(): { project: SAFeProject; feature: Feature; story: Story }[] {
  const stories: { project: SAFeProject; feature: Feature; story: Story }[] = [];
  safeProjects.forEach(p => {
    p.features.forEach(f => {
      f.stories.forEach(s => {
        stories.push({ project: p, feature: f, story: s });
      });
    });
  });
  return stories;
}

export function getAllTasks(): { project: SAFeProject; feature: Feature; story: Story; task: Task }[] {
  const tasks: { project: SAFeProject; feature: Feature; story: Story; task: Task }[] = [];
  safeProjects.forEach(p => {
    p.features.forEach(f => {
      f.stories.forEach(s => {
        s.tasks.forEach(t => {
          tasks.push({ project: p, feature: f, story: s, task: t });
        });
      });
    });
  });
  return tasks;
}

export function getPortfolioSummary() {
  const projects = safeProjects;
  const totalBudget = getTotalBudget();
  const totalSpent = getTotalSpent();
  const totalROI = getTotalPortfolioValue();
  
  const byStatus = {
    green: projects.filter(p => p.status === 'green').length,
    amber: projects.filter(p => p.status === 'amber').length,
    red: projects.filter(p => p.status === 'red').length
  };
  
  const byStage = {
    funnel: projects.filter(p => p.safeStage === 'funnel').length,
    reviewing: projects.filter(p => p.safeStage === 'reviewing').length,
    analyzing: projects.filter(p => p.safeStage === 'analyzing').length,
    backlog: projects.filter(p => p.safeStage === 'backlog').length,
    implementing: projects.filter(p => p.safeStage === 'implementing').length,
    done: projects.filter(p => p.safeStage === 'done').length
  };

  return {
    totalProjects: projects.length,
    totalBudget,
    totalSpent,
    totalROI,
    budgetUtilization: Math.round((totalSpent / totalBudget) * 100),
    byStatus,
    byStage,
    averageVelocity: Math.round(projects.filter(p => p.velocity > 0).reduce((sum, p) => sum + p.velocity, 0) / projects.filter(p => p.velocity > 0).length),
    averageBurndownHealth: Math.round(projects.reduce((sum, p) => sum + p.burndownHealth, 0) / projects.length),
    averageQualityScore: Math.round(projects.filter(p => p.qualityScore > 0).reduce((sum, p) => sum + p.qualityScore, 0) / projects.filter(p => p.qualityScore > 0).length)
  };
}
