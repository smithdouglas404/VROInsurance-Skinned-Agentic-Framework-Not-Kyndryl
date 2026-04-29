import { getActiveCurrencySymbol } from './utils';

function cs() { return getActiveCurrencySymbol(); }

// Agentic Orchestration Layer
// AI-driven prediction, alerting, collaboration, and governance

export interface Persona {
  id: string;
  name: string;
  role: string;
  avatar: string;
  responsibilities: string[];
  alertTypes: AlertType[];
}

export type AlertType = "risk" | "opportunity" | "governance" | "performance" | "climate" | "compliance";
export type AlertSeverity = "info" | "warning" | "critical";
export type AlertStatus = "pending" | "acknowledged" | "actioned" | "escalated";

export interface AIAlert {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  status: AlertStatus;
  title: string;
  message: string;
  insight: string;
  prediction?: string;
  confidence: number;
  targetPersona: string;
  timestamp: Date;
  source: string;
  dataPoints: { label: string; value: string; trend: "up" | "down" | "flat" }[];
  suggestedActions: string[];
  relatedMetrics: string[];
  category?: 'risk' | 'financial' | 'operational' | 'strategic';
}

export interface CollaborationThread {
  id: string;
  alertId: string;
  participants: string[];
  messages: ThreadMessage[];
  status: "open" | "resolved";
  createdAt: Date;
}

export interface ThreadMessage {
  id: string;
  personaId: string;
  content: string;
  timestamp: Date;
  isAI: boolean;
}

export interface GovernanceTask {
  id: string;
  title: string;
  description: string;
  assignee: string;
  status: "pending" | "in_progress" | "completed" | "blocked";
  dueDate: Date;
  priority: "low" | "medium" | "high" | "critical";
  linkedAlert?: string;
  approvals: { personaId: string; status: "pending" | "approved" | "rejected"; timestamp?: Date }[];
}

// Default Executive Personas (generic role-based)
export const DEFAULT_EXECUTIVE_PERSONAS: Persona[] = [
  {
    id: "ceo",
    name: "CEO",
    role: "Chief Executive Officer",
    avatar: "👤",
    responsibilities: ["Strategic direction", "Board relations", "Major transactions", "Public communications"],
    alertTypes: ["opportunity", "governance", "performance"],
  },
  {
    id: "cfo",
    name: "CFO",
    role: "Chief Financial Officer",
    avatar: "💼",
    responsibilities: ["Financial performance", "Capital allocation", "Investor relations", "Cost management"],
    alertTypes: ["performance", "risk", "governance"],
  },
  {
    id: "cro",
    name: "CRO",
    role: "Chief Risk Officer",
    avatar: "🛡️",
    responsibilities: ["Risk framework", "Solvency compliance", "Regulatory compliance", "Emerging risks"],
    alertTypes: ["risk", "compliance", "climate"],
  },
  {
    id: "cio",
    name: "CIO",
    role: "Chief Investment Officer",
    avatar: "📊",
    responsibilities: ["Asset allocation", "Investment performance", "ESG integration", "Market strategy"],
    alertTypes: ["performance", "climate", "opportunity"],
  },
];

export const executivePersonas = DEFAULT_EXECUTIVE_PERSONAS;

export function buildPersonasFromLeadership(
  leadershipInsights?: Array<{ leader: string; role: string; quote: string }>
): Persona[] {
  if (!leadershipInsights || leadershipInsights.length === 0) {
    return DEFAULT_EXECUTIVE_PERSONAS;
  }
  const avatars = ["👤", "💼", "🛡️", "📊", "🎯", "📈"];
  const defaultAlertTypes: Array<Array<AIAlert["type"]>> = [
    ["opportunity", "governance", "performance"],
    ["performance", "risk", "governance"],
    ["risk", "compliance", "climate"],
    ["performance", "climate", "opportunity"],
  ];
  return leadershipInsights.map((l, i) => ({
    id: `exec-${i}`,
    name: l.leader,
    role: l.role,
    avatar: avatars[i % avatars.length],
    responsibilities: [l.role],
    alertTypes: defaultAlertTypes[i % defaultAlertTypes.length],
  }));
}

// Real-time AI Alerts based on company data
export const liveAIAlerts: AIAlert[] = [
  {
    id: "alert-001",
    type: "opportunity",
    severity: "critical",
    status: "pending",
    title: "Motor MTPL Portfolio Opportunity",
    message: "AI detected 3 portfolio segments showing pricing optimization signals across key regions",
    insight: "Based on claims frequency analysis and regional risk assessment, these segments represent significant pricing optimization potential",
    prediction: "78% probability of margin improvement within 6 months if pricing adjustments implemented within 2 weeks",
    confidence: 0.85,
    targetPersona: "ceo",
    timestamp: new Date(Date.now() - 1000 * 60 * 5), // 5 min ago
    source: "Portfolio Analytics Engine",
    dataPoints: [
      { label: "Pricing Opportunity", value: `${cs()}180m`, trend: "up" },
      { label: "Combined Ratio", value: "94.2%", trend: "up" },
      { label: "Regional Risk Score", value: "Low", trend: "flat" },
    ],
    suggestedActions: [
      "Schedule CEO briefing on target segments",
      "Prepare preliminary pricing models",
      "Engage regional underwriting managers",
    ],
    relatedMetrics: ["Motor GWP", "Combined Ratio", "Policy Retention Rate"],
  },
  {
    id: "alert-002",
    type: "risk",
    severity: "warning",
    status: "acknowledged",
    title: "Nat Cat Model Calibration Alert",
    message: "Flood risk model projections indicate 2.3% deviation vs current reserving basis for high-exposure region",
    insight: `If sustained, this represents ${cs()}120m additional reserve requirement across property and casualty book`,
    prediction: "65% probability trend continues based on climate pattern trajectory",
    confidence: 0.72,
    targetPersona: "cro",
    timestamp: new Date(Date.now() - 1000 * 60 * 45), // 45 min ago
    source: "Catastrophe Modelling System",
    dataPoints: [
      { label: "Reserve Impact", value: `${cs()}120m`, trend: "up" },
      { label: "Model Deviation", value: "2.3%", trend: "up" },
      { label: "Confidence Band", value: "±0.8%", trend: "flat" },
    ],
    suggestedActions: [
      "Convene catastrophe risk working group",
      "Run sensitivity analysis on reserve adequacy",
      "Prepare Board Risk Committee briefing",
    ],
    relatedMetrics: ["Solvency Coverage", "Nat Cat Risk Capital", "Flood Exposure Assumptions"],
  },
  {
    id: "alert-003",
    type: "performance",
    severity: "info",
    status: "pending",
    title: "Claims Cost Inflation Alert",
    message: "Motor repair cost inflation accelerating: average claim cost up 8% YTD vs 5% forecast",
    insight: `Revenue impact of ${cs()}45m if trend continues. Offset partially by premium increases across motor portfolio (+6%)`,
    prediction: "Claims cost pressure likely to stabilize Q3 as supply chain normalizes",
    confidence: 0.68,
    targetPersona: "cfo",
    timestamp: new Date(Date.now() - 1000 * 60 * 120), // 2 hours ago
    source: "Claims Analytics Platform",
    dataPoints: [
      { label: "Cost Inflation", value: "+8%", trend: "up" },
      { label: "Margin Impact", value: `${cs()}45m`, trend: "down" },
      { label: "Premium Growth", value: "+6%", trend: "up" },
    ],
    suggestedActions: [
      "Review pricing strategy with underwriting leadership",
      "Accelerate claims automation rollout",
      "Update investor guidance if material",
    ],
    relatedMetrics: ["Combined Ratio (Motor)", "Claims Frequency", "Cost-Income Ratio"],
  },
  {
    id: "alert-004",
    type: "climate",
    severity: "warning",
    status: "pending",
    title: "Investment Portfolio ESG Alignment Drift",
    message: "Q4 analysis shows investment portfolio temperature at 2.4°C vs 2.2°C target pathway",
    insight: "Driven by increased high-carbon asset valuations in investment portfolio. 37% financed emissions reduction still on track",
    prediction: "Without intervention, 2030 target pathway breach probability increases to 35%",
    confidence: 0.78,
    targetPersona: "cio",
    timestamp: new Date(Date.now() - 1000 * 60 * 180), // 3 hours ago
    source: "Climate Analytics Engine",
    dataPoints: [
      { label: "Portfolio Temp", value: "2.4°C", trend: "up" },
      { label: "Target", value: "2.2°C", trend: "flat" },
      { label: "Emissions Reduction", value: "-37%", trend: "up" },
    ],
    suggestedActions: [
      "Review high-carbon overweight positions",
      "Accelerate sustainable investment deployment",
      "Update ESG Committee on pathway deviation",
    ],
    relatedMetrics: ["Temperature Alignment", "Financed Emissions", "Sustainable Investments"],
  },
  {
    id: "alert-005",
    type: "compliance",
    severity: "info",
    status: "actioned",
    title: "Regulatory Compliance Review Due",
    message: "Annual regulatory compliance board attestation required within 21 days",
    insight: "All division attestations received. Motor division flagged 2 minor gaps in policyholder communication journey",
    confidence: 0.95,
    targetPersona: "cro",
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24), // 1 day ago
    source: "Regulatory Calendar System",
    dataPoints: [
      { label: "Days Remaining", value: "21", trend: "down" },
      { label: "Divisions Complete", value: "4/4", trend: "up" },
      { label: "Gaps Identified", value: "2", trend: "flat" },
    ],
    suggestedActions: [
      "Schedule Board sign-off meeting",
      "Review Motor division remediation plan",
      "Prepare regulatory submission package",
    ],
    relatedMetrics: ["Regulatory Compliance Score", "Policyholder Outcomes", "Complaints Ratio"],
  },
  {
    id: "alert-006",
    type: "governance",
    severity: "critical",
    status: "pending",
    title: "Partner Distribution Integration Milestone",
    message: "Major integration governance checkpoint: partner distribution channel milestone approaching",
    insight: `${cs()}500m distribution GWP target on track. Capital allocation decision required for distribution expansion`,
    prediction: "Market conditions optimal for expanded product rollout within 48 hours of milestone completion",
    confidence: 0.88,
    targetPersona: "ceo",
    timestamp: new Date(Date.now() - 1000 * 60 * 30), // 30 min ago
    source: "Integration Management Office",
    dataPoints: [
      { label: "GWP Target", value: `${cs()}500m`, trend: "up" },
      { label: "Channel Integration", value: `${cs()}320m`, trend: "up" },
      { label: "Completion Status", value: "95%", trend: "up" },
    ],
    suggestedActions: [
      "Convene Capital Allocation Committee",
      "Finalize distribution partner communication",
      "Approve expanded product rollout mandate",
    ],
    relatedMetrics: ["Distribution GWP", "Distribution Efficiency", "Strategic Flexibility"],
  },
];

// Collaboration threads
export const collaborationThreads: CollaborationThread[] = [
  {
    id: "thread-001",
    alertId: "alert-001",
    participants: ["ceo", "cfo", "cio"],
    status: "open",
    createdAt: new Date(Date.now() - 1000 * 60 * 3),
    messages: [
      {
        id: "msg-001",
        personaId: "ai",
        content: "I've identified 3 insurance portfolio segments with high pricing optimization potential. Preliminary analysis attached.",
        timestamp: new Date(Date.now() - 1000 * 60 * 5),
        isAI: true,
      },
      {
        id: "msg-002",
        personaId: "ceo",
        content: "Good catch. @CFO can we get underwriting capacity confirmed for Q1?",
        timestamp: new Date(Date.now() - 1000 * 60 * 3),
        isAI: false,
      },
      {
        id: "msg-003",
        personaId: "cfo",
        content: `Confirmed. We have ${cs()}2bn capacity with current capital position.`,
        timestamp: new Date(Date.now() - 1000 * 60 * 2),
        isAI: false,
      },
    ],
  },
  {
    id: "thread-002",
    alertId: "alert-002",
    participants: ["cro", "cfo"],
    status: "open",
    createdAt: new Date(Date.now() - 1000 * 60 * 40),
    messages: [
      {
        id: "msg-004",
        personaId: "ai",
        content: "Catastrophe risk model deviation detected. Recommending actuarial review within 2 weeks.",
        timestamp: new Date(Date.now() - 1000 * 60 * 45),
        isAI: true,
      },
      {
        id: "msg-005",
        personaId: "cro",
        content: "Agreed. Scheduling working group for next week.",
        timestamp: new Date(Date.now() - 1000 * 60 * 40),
        isAI: false,
      },
    ],
  },
];

// Governance tasks
export const governanceTasks: GovernanceTask[] = [
  {
    id: "task-001",
    title: "Motor Pricing Strategy Review",
    description: "Review and approve pricing optimization strategy for identified insurance portfolio segments",
    assignee: "ceo",
    status: "pending",
    dueDate: new Date(Date.now() + 1000 * 60 * 60 * 48), // 48 hours
    priority: "high",
    linkedAlert: "alert-001",
    approvals: [
      { personaId: "ceo", status: "pending" },
      { personaId: "cfo", status: "approved", timestamp: new Date(Date.now() - 1000 * 60 * 60) },
    ],
  },
  {
    id: "task-002",
    title: "Nat Cat Reserve Adequacy Assessment",
    description: "Complete sensitivity analysis and prepare Board Risk Committee paper",
    assignee: "cro",
    status: "in_progress",
    dueDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7), // 7 days
    priority: "medium",
    linkedAlert: "alert-002",
    approvals: [
      { personaId: "cro", status: "approved", timestamp: new Date(Date.now() - 1000 * 60 * 30) },
    ],
  },
  {
    id: "task-003",
    title: "Partner Integration Capital Allocation",
    description: "Finalize distribution expansion plan and partner communications",
    assignee: "cfo",
    status: "pending",
    dueDate: new Date(Date.now() + 1000 * 60 * 60 * 24), // 24 hours
    priority: "critical",
    linkedAlert: "alert-006",
    approvals: [
      { personaId: "ceo", status: "pending" },
      { personaId: "cfo", status: "pending" },
    ],
  },
];

// Sentiment analysis for qualitative inputs
export interface SentimentScore {
  text: string;
  score: number; // -1 to 1
  magnitude: number; // 0 to 1
  keywords: string[];
  riskFlags: string[];
}

export function analyzeSentiment(text: string): SentimentScore {
  const positiveWords = ["growth", "opportunity", "strong", "exceeded", "positive", "confident", "accelerate", "on track"];
  const negativeWords = ["risk", "concern", "decline", "pressure", "challenge", "uncertain", "delay", "miss"];
  const riskWords = ["breach", "failure", "regulatory", "litigation", "exposure", "default", "loss"];
  
  const words = text.toLowerCase().split(/\s+/);
  let positiveCount = 0;
  let negativeCount = 0;
  const keywords: string[] = [];
  const riskFlags: string[] = [];
  
  words.forEach(word => {
    if (positiveWords.some(pw => word.includes(pw))) {
      positiveCount++;
      keywords.push(word);
    }
    if (negativeWords.some(nw => word.includes(nw))) {
      negativeCount++;
      keywords.push(word);
    }
    if (riskWords.some(rw => word.includes(rw))) {
      riskFlags.push(word);
    }
  });
  
  const total = positiveCount + negativeCount;
  const score = total === 0 ? 0 : (positiveCount - negativeCount) / total;
  const magnitude = Math.min(total / 10, 1);
  
  return { text, score, magnitude, keywords, riskFlags };
}

// Voice command parser
export interface VoiceCommand {
  intent: "query" | "action" | "navigate" | "alert";
  entity?: string;
  parameters?: Record<string, string>;
  confidence: number;
}

export function parseVoiceCommand(transcript: string): VoiceCommand {
  const lower = transcript.toLowerCase();
  
  if (lower.includes("show") || lower.includes("what is") || lower.includes("tell me")) {
    if (lower.includes("risk")) return { intent: "navigate", entity: "risk", confidence: 0.9 };
    if (lower.includes("climate")) return { intent: "navigate", entity: "climate", confidence: 0.9 };
    if (lower.includes("alert")) return { intent: "query", entity: "alerts", confidence: 0.85 };
    if (lower.includes("opportunity")) return { intent: "query", entity: "opportunities", confidence: 0.85 };
    if (lower.includes("performance")) return { intent: "navigate", entity: "performance", confidence: 0.9 };
  }
  
  if (lower.includes("approve") || lower.includes("sign off")) {
    return { intent: "action", entity: "approve", confidence: 0.8 };
  }
  
  if (lower.includes("schedule") || lower.includes("meeting")) {
    return { intent: "action", entity: "schedule", confidence: 0.75 };
  }
  
  if (lower.includes("brief") || lower.includes("summary")) {
    return { intent: "query", entity: "briefing", confidence: 0.85 };
  }
  
  return { intent: "query", entity: "general", confidence: 0.5 };
}

// Get alerts for a specific persona
export function getAlertsForPersona(personaId: string): AIAlert[] {
  return liveAIAlerts.filter(a => a.targetPersona === personaId);
}

// Get pending tasks for a persona
export function getTasksForPersona(personaId: string): GovernanceTask[] {
  return governanceTasks.filter(t => 
    t.assignee === personaId || 
    t.approvals.some(a => a.personaId === personaId && a.status === "pending")
  );
}

// Get collaboration threads for a persona
export function getThreadsForPersona(personaId: string): CollaborationThread[] {
  return collaborationThreads.filter(t => t.participants.includes(personaId));
}
