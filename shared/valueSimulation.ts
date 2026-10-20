/** A reversible device-only scenario. No command writes operating records. */
export type ScenarioMetric = "valueIndex" | "outcomeProgress" | "deliveryConfidence";
export const scenarioMetrics: Record<ScenarioMetric, { label: string; unit: string; initial: number; max: number }> = {
  valueIndex: { label: "Value forecast index", unit: "index", initial: 100, max: 150 },
  outcomeProgress: { label: "Outcome achievement", unit: "%", initial: 75, max: 100 },
  deliveryConfidence: { label: "Delivery confidence", unit: "%", initial: 85, max: 100 },
};
export interface ScenarioProject { id: string; name: string; status: string }
export interface ScenarioChange {
  id: string; projectId: string; metric: ScenarioMetric; before: number; after: number;
  material: boolean; kind: "random-change" | "approved-action"; causeId?: string;
  scenarioId: string; seed: number; at: string;
}
export interface ScenarioReview {
  id: string; eventId: string; projectId: string; metric: ScenarioMetric; title: string;
  rationale: string; proposedValue: number;
  status: "pending" | "approved" | "rejected" | "returned" | "deferred" | "superseded";
  createdAt: string; decisionAt?: string; decisionReason?: string; actor?: string;
}
export interface ScenarioNotification {
  id: string; eventId: string; title: string; message: string; recipient: string;
  status: "waiting" | "completed" | "information"; reviewId?: string;
  scenarioId: string; at: string;
}
export type ScenarioCommand = { type: "step"; at?: string } | {
  type: "decision"; reviewId: string; decision: "approve" | "reject" | "return" | "defer"; reason: string; at?: string;
};
export interface ValueSimulation {
  schemaVersion: 1; configId: string; seed: number; rng: number; startedAt: string; scenarioId: string;
  projects: ScenarioProject[];
  baseline: Record<string, Record<ScenarioMetric, number>>;
  current: Record<string, Record<ScenarioMetric, number>>;
  events: ScenarioChange[]; reviews: ScenarioReview[]; notifications: ScenarioNotification[];
  commands: ScenarioCommand[];
}
function nextRandom(seed: number): [number, number] {
  const next = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return [next, next / 4294967296];
}
export function createValueSimulation(configId: string, projects: ScenarioProject[], seed: number, startedAt = new Date().toISOString()): ValueSimulation {
  if (!configId || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error("Select a company and a valid scenario seed.");
  if (!Number.isFinite(Date.parse(startedAt))) throw new Error("Choose a valid scenario start time.");
  const unique = [...new Map(projects.map(p => [p.id, p])).values()].slice(0, 100);
  if (!unique.length || unique.some(p => !p.id || !p.name)) throw new Error("Load a project before starting a scenario.");
  const scenarioId = `scenario-${configId}-${seed}-${Date.parse(startedAt)}`;
  const baseline = Object.fromEntries(unique.map(p => [p.id, {
    valueIndex: scenarioMetrics.valueIndex.initial, outcomeProgress: scenarioMetrics.outcomeProgress.initial,
    deliveryConfidence: scenarioMetrics.deliveryConfidence.initial,
  }]));
  return { schemaVersion: 1, configId, seed, rng: seed, startedAt, scenarioId, projects: unique, baseline,
    current: structuredClone(baseline), events: [], reviews: [], notifications: [], commands: [] };
}
export function applyScenarioCommand(original: ValueSimulation, command: ScenarioCommand): ValueSimulation {
  if (original.commands.length >= 500) throw new Error("This run has reached 500 actions. Reset to start a new run.");
  const state = structuredClone(original);
  const eventId = `event-${state.commands.length + 1}`;
  const startedAt = state.startedAt || "2026-01-01T00:00:00.000Z";
  const scenarioId = state.scenarioId || `scenario-${state.configId}-${state.seed}-${Date.parse(startedAt)}`;
  const at = command.at ? new Date(command.at).toISOString()
    : new Date(Date.parse(startedAt) + state.commands.length * 1000).toISOString();
  if (command.type === "step") {
    let pick: number, metricPick: number, deltaPick: number;
    [state.rng, pick] = nextRandom(state.rng);
    [state.rng, metricPick] = nextRandom(state.rng);
    [state.rng, deltaPick] = nextRandom(state.rng);
    const project = state.projects[Math.floor(pick * state.projects.length)];
    const metric = (Object.keys(scenarioMetrics) as ScenarioMetric[])[Math.floor(metricPick * 3)];
    const before = state.current[project.id][metric];
    const delta = Math.floor(deltaPick * 37) - 18;
    const after = Math.max(0, Math.min(scenarioMetrics[metric].max, before + delta));
    const material = Math.abs(after - before) >= 8 || (before >= 70 && after < 70) || (before < 70 && after >= 70);
    state.current[project.id][metric] = after;
    state.events.push({ id: eventId, projectId: project.id, metric, before, after, material, kind: "random-change", scenarioId, seed: state.seed, at });
    // A newer observation invalidates a proposed action against the old one.
    for (const review of state.reviews) {
      if (after !== before && review.projectId === project.id && review.metric === metric && ["pending", "deferred"].includes(review.status)) {
        review.status = "superseded";
        state.notifications.filter(n => n.reviewId === review.id).forEach(n => { n.status = "completed"; });
      }
    }
    if (material) {
      const declining = after < before;
      const title = declining ? `Review ${scenarioMetrics[metric].label.toLowerCase()} recovery` : `${scenarioMetrics[metric].label} improved`;
      const message = `${project.name}: ${before} → ${after} ${scenarioMetrics[metric].unit}. ${declining
        ? `Proposed scenario action restores the previous level of ${before}; approval is required.`
        : "Material improvement recorded. No corrective approval required."}`;
      if (declining) state.reviews.push({
        id: `review-${eventId}`, eventId, projectId: project.id, metric, title,
        rationale: message, proposedValue: before, status: "pending", createdAt: at,
      });
      state.notifications.push({ id: `notification-${eventId}`, eventId, title, message,
        recipient: declining ? "Scenario reviewer" : "Value owner", status: declining ? "waiting" : "information", scenarioId, at,
        ...(declining ? { reviewId: `review-${eventId}` } : {}) });
    }
  } else {
    const review = state.reviews.find(r => r.id === command.reviewId);
    if (!review || !["pending", "deferred"].includes(review.status)) throw new Error("This review is no longer awaiting a decision.");
    if (command.reason.trim().length < 3) throw new Error("Add a decision reason.");
    review.status = ({ approve: "approved", reject: "rejected", return: "returned", defer: "deferred" } as const)[command.decision];
    review.decisionAt = at;
    review.decisionReason = command.reason.trim();
    review.actor = "Device reviewer";
    if (command.decision === "approve") {
      const before = state.current[review.projectId][review.metric];
      state.current[review.projectId][review.metric] = review.proposedValue;
      state.events.push({ id: eventId, projectId: review.projectId, metric: review.metric,
        before, after: review.proposedValue, material: Math.abs(review.proposedValue - before) >= 8,
        kind: "approved-action", causeId: review.eventId, scenarioId, seed: state.seed, at });
    }
    state.notifications.filter(n => n.reviewId === review.id).forEach(n => { n.status = command.decision === "defer" ? "waiting" : "completed"; n.at = at; });
    state.notifications.push({ id: `notification-${eventId}`, eventId: review.eventId,
      title: `Review ${review.status}`, recipient: "Value owner",
      message: `${command.reason.trim()}${command.decision === "approve" ? " The scenario metric was restored by the approved action." : " No metric change was applied."}`,
      status: "information", reviewId: review.id, scenarioId, at });
  }
  state.commands.push(structuredClone(command));
  return state;
}
export function replayValueSimulation(run: ValueSimulation): ValueSimulation {
  return run.commands.reduce(applyScenarioCommand, createValueSimulation(
    run.configId, run.projects, run.seed, run.startedAt || "2026-01-01T00:00:00.000Z",
  ));
}
export function scenarioTotals(run: ValueSimulation) {
  const count = run.projects.length;
  return {
    valueIndex: run.projects.reduce((sum, p) => sum + run.current[p.id].valueIndex, 0) / count,
    outcomeProgress: run.projects.reduce((sum, p) => sum + run.current[p.id].outcomeProgress, 0) / count,
    deliveryConfidence: run.projects.reduce((sum, p) => sum + run.current[p.id].deliveryConfidence, 0) / count,
    pending: run.reviews.filter(r => ["pending", "deferred"].includes(r.status)).length,
  };
}
