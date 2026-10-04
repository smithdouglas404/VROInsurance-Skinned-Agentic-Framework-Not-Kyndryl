import type { ActionType } from './agentActionEngine';
import { decideBreachAlert, type BreachLevel } from './breachAlertPolicy';

export interface MetricThreshold {
  metricId: string;
  metricName: string;
  projectId: string;
  projectName: string;
  warningThreshold: number;
  criticalThreshold: number;
  direction: 'above' | 'below';
  agentOwner: string;
  interventionType: 'dependency' | 'budget' | 'timeline' | 'resource' | 'quality';
  isPercentage: boolean;
  autonomousAction?: AutonomousAction;
}

export interface AutonomousAction {
  actionType: ActionType;
  description: string;
  requiresApproval: boolean;
}

export interface MetricChangeEvent {
  metricId: string;
  previousValue: number;
  currentValue: number;
  timestamp: Date;
}

const metricThresholds: Map<string, MetricThreshold> = new Map();
const metricHistory: Map<string, number[]> = new Map();
const autonomousActionsLog: { timestamp: Date; action: string; result: string }[] = [];

// De-dup / cooldown state (see breachAlertPolicy.decideBreachAlert). Keyed by
// projectId::metricId so the same metric id on different projects can't collide.
// `incidentPeakAlerted` holds the highest severity already alerted in the current
// open incident; absent = no open incident (re-armed).
const incidentPeakAlerted: Map<string, BreachLevel> = new Map();
const lastAlertAt: Map<string, number> = new Map();
const BREACH_COOLDOWN_MS = 10 * 60 * 1000;

export function registerMetricThreshold(threshold: MetricThreshold): void {
  metricThresholds.set(threshold.metricId, threshold);
  console.log(`[ReactiveMonitor] Registered threshold for ${threshold.metricName}: ${threshold.direction} ${threshold.criticalThreshold}`);
}

export function updateMetricValue(metricId: string, newValue: number): MetricChangeEvent | null {
  const history = metricHistory.get(metricId) || [];
  const previousValue = history.length > 0 ? history[history.length - 1] : newValue;
  
  history.push(newValue);
  if (history.length > 10) history.shift();
  metricHistory.set(metricId, history);
  
  const event: MetricChangeEvent = {
    metricId,
    previousValue,
    currentValue: newValue,
    timestamp: new Date()
  };
  
  evaluateThreshold(event);
  
  return event;
}

function evaluateThreshold(event: MetricChangeEvent): void {
  const threshold = metricThresholds.get(event.metricId);
  if (!threshold) return;
  
  let breachLevel: 'none' | 'warning' | 'critical' = 'none';
  
  if (threshold.direction === 'below') {
    if (event.currentValue < threshold.criticalThreshold) {
      breachLevel = 'critical';
    } else if (event.currentValue < threshold.warningThreshold) {
      breachLevel = 'warning';
    }
  } else {
    if (event.currentValue > threshold.criticalThreshold) {
      breachLevel = 'critical';
    } else if (event.currentValue > threshold.warningThreshold) {
      breachLevel = 'warning';
    }
  }
  
  const stateKey = `${threshold.projectId}::${event.metricId}`;

  // Recovered to a healthy value — close the incident so the next genuine breach
  // raises a fresh alert.
  if (breachLevel === 'none') {
    incidentPeakAlerted.delete(stateKey);
    return;
  }

  const decision = decideBreachAlert({
    breachLevel,
    incidentPeak: incidentPeakAlerted.get(stateKey) ?? 'none',
    lastAlertAt: lastAlertAt.get(stateKey) ?? 0,
    now: Date.now(),
    cooldownMs: BREACH_COOLDOWN_MS,
  });

  // Still breached without a new severity high, and inside the cooldown — suppress.
  if (!decision.shouldAlert) {
    console.log(`[ReactiveMonitor] Breach still active for ${threshold.metricName} (${breachLevel}) — suppressing duplicate alert`);
    return;
  }

  incidentPeakAlerted.set(stateKey, decision.nextPeak);
  lastAlertAt.set(stateKey, Date.now());
  console.log(`[ReactiveMonitor] THRESHOLD BREACH: ${threshold.metricName} = ${event.currentValue} (${breachLevel})`);

  // Values entering this client monitor come from the synthetic demo simulator.
  // Keep the alert/action preview in memory only; real metric alerts are handled
  // by server/reactiveMetricWatcher from persisted project metrics.
  if (threshold.autonomousAction) {
    autonomousActionsLog.push({
      timestamp: new Date(),
      action: `${threshold.autonomousAction.actionType} on ${threshold.metricName}`,
      result: 'Not executed: simulated metric values are local-only.',
    });
  }
}

export function initializeDefaultThresholds(): void {
  const defaultThresholds: MetricThreshold[] = [
    {
      metricId: 'schedule-performance',
      metricName: 'Schedule Performance Index (SPI)',
      projectId: 'uni-motor-004',
      projectName: 'Claims Processing Acceleration',
      warningThreshold: 0.95,
      criticalThreshold: 0.85,
      direction: 'below',
      agentOwner: 'TMO Agent',
      interventionType: 'timeline',
      isPercentage: false,
      autonomousAction: {
        actionType: 'escalate',
        description: 'Auto-escalate to Program Director and request resource reallocation',
        requiresApproval: false
      }
    },
    {
      metricId: 'cost-performance',
      metricName: 'Cost Performance Index (CPI)',
      projectId: 'uni-motor-001',
      projectName: 'Agency CRM Modernization',
      warningThreshold: 0.92,
      criticalThreshold: 0.80,
      direction: 'below',
      agentOwner: 'FinOps Agent',
      interventionType: 'budget',
      isPercentage: false,
      autonomousAction: {
        actionType: 'notify',
        description: 'Notify Finance team and freeze non-essential spending',
        requiresApproval: false
      }
    },
    {
      metricId: 'okr-progress',
      metricName: 'OKR Progress Rate',
      projectId: 'proj-strategic-okr',
      projectName: 'Strategic OKR Program',
      warningThreshold: 0.70,
      criticalThreshold: 0.50,
      direction: 'below',
      agentOwner: 'OKR Agent',
      interventionType: 'quality',
      isPercentage: true,
      autonomousAction: {
        actionType: 'update-status',
        description: 'Automatically adjust Key Result targets and notify stakeholders',
        requiresApproval: true
      }
    },
    {
      metricId: 'change-adoption',
      metricName: 'Change Adoption Rate',
      projectId: 'proj-change-management',
      projectName: 'Organizational Change Program',
      warningThreshold: 0.65,
      criticalThreshold: 0.45,
      direction: 'below',
      agentOwner: 'OCM Agent',
      interventionType: 'resource',
      isPercentage: true,
      autonomousAction: {
        actionType: 'notify',
        description: 'Trigger additional change champion engagement and survey',
        requiresApproval: false
      }
    },
    {
      metricId: 'sprint-velocity',
      metricName: 'Sprint Velocity Variance',
      projectId: 'proj-agile-delivery',
      projectName: 'Agile Delivery Program',
      warningThreshold: 15,
      criticalThreshold: 25,
      direction: 'above',
      agentOwner: 'Planning Agent',
      interventionType: 'dependency',
      isPercentage: false,
      autonomousAction: {
        actionType: 'update-status',
        description: 'Recalibrate sprint capacity and notify Scrum Masters',
        requiresApproval: false
      }
    }
  ];
  
  defaultThresholds.forEach(registerMetricThreshold);
  console.log(`[ReactiveMonitor] Initialized ${defaultThresholds.length} default metric thresholds`);
}

export function simulateMetricChange(metricId: string, newValue: number): void {
  console.log(`[ReactiveMonitor] Simulating metric change: ${metricId} = ${newValue}`);
  updateMetricValue(metricId, newValue);
}

export function getAutonomousActionsLog(): typeof autonomousActionsLog {
  return [...autonomousActionsLog];
}

export function getRegisteredThresholds(): MetricThreshold[] {
  return Array.from(metricThresholds.values());
}
