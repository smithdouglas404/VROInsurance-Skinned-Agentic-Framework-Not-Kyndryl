/**
 * The wizard's four per-project telemetry baselines, shared with final
 * completeness so segment-floor projects receive the same contract.
 * Stable sampling replaces apply-time randomness; ranges/units remain unchanged.
 */
function hash(seed: string): number {
  let value = 2166136261;
  for (const character of seed) {
    value ^= character.charCodeAt(0);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

export const PROJECT_TELEMETRY_KEYS = ["spi", "cpi", "change_adoption", "sprint_velocity"] as const;

export function isModeledProjectTelemetry(metric: { metricName: string }): boolean {
  return /\b(modeled|synthetic|simulation)\b/i.test(metric.metricName);
}

export function buildProjectTelemetry(configId: string, projectId: string, projectName: string) {
  if (!configId.trim() || !projectId.trim() || !projectName.trim()) {
    throw new Error("Project telemetry requires a tenant and a real project identity");
  }
  const sample = (key: string) => hash(`${projectId}:${key}`) / 0xffffffff;
  const definitions = [
    { key: "spi", name: "Schedule Performance Index", value: (0.88 + sample("spi") * 0.2).toFixed(2), threshold: "0.90", critical: "0.80", unit: "decimal", agent: "planning" },
    { key: "cpi", name: "Cost Performance Index", value: (0.85 + sample("cpi") * 0.2).toFixed(2), threshold: "0.90", critical: "0.80", unit: "decimal", agent: "finops" },
    { key: "change_adoption", name: "Change Adoption Rate", value: (55 + sample("change_adoption") * 30).toFixed(0), threshold: "60", critical: "40", unit: "percentage", agent: "ocm" },
    { key: "sprint_velocity", name: "Sprint Velocity", value: (25 + sample("sprint_velocity") * 20).toFixed(0), threshold: "20", critical: "15", unit: "points", agent: "planning" },
  ];
  return definitions.map(metric => ({
    id: `${projectId}-modeled-telemetry-${metric.key}`,
    configId,
    projectId,
    projectName,
    metricKey: metric.key,
    metricName: `${metric.name} (modeled planning)`,
    currentValue: metric.value,
    previousValue: metric.value,
    threshold: metric.threshold,
    criticalThreshold: metric.critical,
    direction: "higher_is_better",
    unit: metric.unit,
    agentOwner: metric.agent,
  }));
}

export function modeledCompletionValues(done: number, total: number) {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0 || done < 0 || done > total) {
    throw new Error("Modeled completion requires consistent completed and total counts");
  }
  return {
    currentValue: String(Math.round(done / total * 1000) / 10),
    baselineValue: "0",
    targetValue: "100",
    unit: "%",
    improvementDirection: "higher" as const,
  };
}