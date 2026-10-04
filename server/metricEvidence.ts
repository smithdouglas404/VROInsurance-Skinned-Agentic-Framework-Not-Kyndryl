export interface SourceLinkedTenantMetric {
  configId: string | null;
  source: string | null;
}

/** Generic onboarding labels and unscoped dashboard defaults are not evidence. */
export function isSourceLinkedTenantMetric(
  metric: SourceLinkedTenantMetric,
  configId: string,
): boolean {
  return metric.configId === configId &&
    /https?:\/\/[^\s;]+/i.test(metric.source ?? "");
}