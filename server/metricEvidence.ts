export interface TenantMetricEvidenceInput {
  configId: string | null;
  source?: string | null;
  sourceUrl?: string | null;
  reportingPeriod?: string | null;
  measuredScope?: string | null;
  evidenceVerified?: boolean | null;
}

export type MetricEvidenceStatus = "modeled" | "unverified" | "verified";

export interface MetricEvidenceDisclosure {
  evidenceStatus: MetricEvidenceStatus;
  evidenceLabel: string;
  scopeLabel: string;
  evidenceNote: string;
  sourceUrl: string | null;
  reportingPeriod: string | null;
  measuredScope: string | null;
  evidenceVerified: boolean;
}

function hasHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * A source label alone does not establish period, measurement scope, or review.
 * Verification is retained only when a tenant-scoped record has all required
 * evidence and an explicit review flag.
 */
export function discloseTenantMetricEvidence(
  metric: TenantMetricEvidenceInput,
  configId: string,
): MetricEvidenceDisclosure {
  const source = metric.source?.trim() ?? "";
  const sourceUrl = metric.sourceUrl?.trim() ?? "";
  const reportingPeriod = metric.reportingPeriod?.trim() ?? "";
  const measuredScope = metric.measuredScope?.trim() ?? "";
  const isTenantScoped = metric.configId === configId;
  const isModeled = /\b(modeled|simulation|synthetic|demo)\b/i.test(source);
  const hasSourceEvidence = !!source || (!!sourceUrl && hasHttpUrl(sourceUrl));
  const isVerified = !isModeled
    && isTenantScoped
    && metric.evidenceVerified === true
    && hasSourceEvidence
    && !!reportingPeriod
    && !!measuredScope;
  const evidenceStatus: MetricEvidenceStatus = isModeled
    ? "modeled"
    : isVerified ? "verified" : "unverified";
  const scopeLabel = [
    measuredScope || "Measurement scope not recorded",
    isTenantScoped ? "tenant-scoped" : "shared / unscoped",
  ].join(" · ");

  return {
    evidenceStatus,
    evidenceLabel: evidenceStatus === "verified"
      ? "Verified"
      : evidenceStatus === "modeled"
        ? (isTenantScoped ? "Modeled" : "Modeled · unscoped")
        : source || sourceUrl ? "Source listed · unverified" : "Unverified",
    scopeLabel,
    evidenceNote: evidenceStatus === "verified"
      ? `Reviewed evidence for ${reportingPeriod}, measured scope: ${measuredScope}.`
      : evidenceStatus === "modeled"
        ? "Modeled or simulated value. It is not a reported actual or independently verified measurement."
        : `Evidence incomplete or not reviewed. ${source ? `Source: ${source}. ` : ""}${sourceUrl ? `URL: ${sourceUrl}. ` : ""}${reportingPeriod ? `Period: ${reportingPeriod}. ` : ""}${measuredScope ? `Measured scope: ${measuredScope}.` : "Measurement scope is not recorded."}`,
    sourceUrl: sourceUrl || null,
    reportingPeriod: reportingPeriod || null,
    measuredScope: measuredScope || null,
    evidenceVerified: isVerified,
  };
}

export function hasRequiredMetricEvidence(input: {
  source?: string | null;
  sourceUrl?: string | null;
  reportingPeriod?: string | null;
  measuredScope?: string | null;
}): boolean {
  const source = input.source?.trim() ?? "";
  const sourceUrl = input.sourceUrl?.trim() ?? "";
  if (/\b(modeled|simulation|synthetic|demo)\b/i.test(source)) return false;
  return (!!source || (!!sourceUrl && hasHttpUrl(sourceUrl)))
    && !!input.reportingPeriod?.trim()
    && !!input.measuredScope?.trim();
}
