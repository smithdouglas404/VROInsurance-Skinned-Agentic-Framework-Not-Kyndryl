export function scopedDivisionDeliveryIds(configId: string, divisionId: string) {
  const prefix = `${configId}-`;
  const divisionKey = divisionId.startsWith(prefix) ? divisionId.slice(prefix.length) : "";
  if (!configId.trim() || !divisionKey.trim()) {
    throw new Error(`Cannot build a tenant-scoped delivery chain for division ${divisionId}`);
  }

  return {
    valueStreamId: `${configId}-vs-${divisionKey}`,
    artId: `${configId}-art-${divisionKey}-delivery-scope`,
    teamId: `${configId}-team-${divisionKey}-delivery-scope`,
  };
}

export function buildPendingProjectRisk(configId: string, projectId: string, projectName: string) {
  return {
    id: `${projectId}-risk-assessment-pending`,
    configId,
    projectId,
    name: `Model-only review marker — risk assessment pending: ${projectName}`,
    probability: "Not assessed",
    impact: "Not assessed",
    status: "review-required",
    mitigation:
      "Planning-only reminder: ask the accountable project owner to assess probability, impact, and mitigation. This is not a finding of a realized or company-reported risk.",
    owner: "Project owner to confirm",
  };
}

export function buildModeledProjectPredictabilityMetric(
  configId: string,
  projectId: string,
  projectName: string,
  modeledProgress: number,
) {
  const currentValue = String(Math.max(0, Math.min(100, Math.round(modeledProgress))));
  return {
    id: `${projectId}-modeled-predictability`,
    configId,
    projectId,
    projectName,
    metricKey: "delivery_predictability",
    metricName: "Delivery predictability (modeled planning)",
    currentValue,
    previousValue: currentValue,
    threshold: "70",
    criticalThreshold: "55",
    direction: "higher_is_better",
    unit: "percentage",
    agentOwner: "planning",
  };
}

export function labelInterventionScopeGap(description: string): string {
  const trimmed = description.trim();
  if (
    trimmed.startsWith("[scope:company]") ||
    trimmed.startsWith("[scope:portfolio]") ||
    trimmed.startsWith("[scope:unassigned; reason:insufficient-context]")
  ) {
    return trimmed;
  }
  return `[scope:unassigned; reason:insufficient-context] ${trimmed || "Recommendation recorded without project-level context."}`;
}