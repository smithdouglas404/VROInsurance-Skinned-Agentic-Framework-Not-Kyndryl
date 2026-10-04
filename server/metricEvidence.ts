export interface TenantMetricEvidenceInput {
  configId: string | null;
  source: string | null;
}

export type MetricEvidenceStatus = "modeled" | "unverified";

export interface MetricEvidenceDisclosure {
  evidenceStatus: MetricEvidenceStatus;
  evidenceLabel: string;
  scopeLabel: string;
  evidenceNote: string;
}

/**
 * Keep recorded metrics visible while making their evidentiary limits explicit.
 * A source label or URL alone does not establish period, scope, or verification.
 */
export function discloseTenantMetricEvidence(
  metric: TenantMetricEvidenceInput,
  configId: string,
): MetricEvidenceDisclosure {
  const source = metric.source?.trim() ?? "";
  const evidenceStatus: MetricEvidenceStatus =
    /\b(modeled|simulation|synthetic|demo)\b/i.test(source)
      ? "modeled"
      : "unverified";
  const isTenantScoped = metric.configId === configId;
  const scopeLabel = isTenantScoped ? "Tenant-scoped" : "Shared / unscoped";

  if (evidenceStatus === "modeled") {
    return {
      evidenceStatus,
      evidenceLabel: isTenantScoped ? "Modeled" : "Modeled · unscoped",
      scopeLabel,
      evidenceNote: `Modeled or simulated value. It is not a reported actual or independently verified measurement.${isTenantScoped ? "" : " It is also not scoped to this tenant."}`,
    };
  }

  return {
    evidenceStatus,
    evidenceLabel: source ? "Source listed · unverified" : "Unverified",
    scopeLabel,
    evidenceNote: source
      ? `Recorded source label: ${source}. Period, measurement scope, and independent verification are not established by this record.`
      : `No reviewed source, period, or measurement scope is recorded.${isTenantScoped ? "" : " This metric is shared / unscoped."}`,
  };
}