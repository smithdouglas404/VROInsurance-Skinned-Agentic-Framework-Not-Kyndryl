import { db } from "./db";
import { eq } from "drizzle-orm";
import { whiteLabelConfigs } from "@shared/schema";

/**
 * Existing onboarding repair passes, not a second seed or a purge. Fill missing
 * delivery fields and fix tenant-owned hierarchy links without replaying cached
 * financial/realism models over owner edits or deleting grounded report records.
 * No paid research, initial reseeding, report deletion or financial reset.
 */
export async function reconcileTenantOverlay(configId: string) {
  const { ensureTenantDeliveryCompleteness } = await import("./tenantDeliveryCompleteness");
  const { ensureTenantDensity } = await import("./whiteLabelDensity");
  const { ensureProjectTelemetryCompleteness } = await import("./projectTelemetryCompleteness");
  const { fillAllianzMissingOperatingData } = await import("./allianzMissingOperatingData");
  const { ensureProjectDataCompleteness } = await import("./whiteLabelDensity");
  const { ensureTenantMaintenance } = await import("./tenantMaintenance");
  const { ensureResearchProjectDelivery } = await import("./researchProjectDelivery");
  const inserted = {
    ...await ensureResearchProjectDelivery(configId),
    ...await ensureTenantDensity(configId, { skipAi: true }),
    ...await ensureTenantDeliveryCompleteness(configId),
    ...await fillAllianzMissingOperatingData(configId),
    ...await ensureProjectDataCompleteness(configId, { preserveExisting: true }),
    ...await ensureProjectTelemetryCompleteness(configId),
    ...await ensureTenantMaintenance(configId),
  };
  const counts: Record<string, number> = {};
  for (const [key, value] of Object.entries(inserted)) {
    if (typeof value === "number") counts[key] = value;
  }
  return { inserted: counts };
}

export async function overlayTenantData(configId: string) {
  const { enrichWhiteLabelData } = await import("./whiteLabelEnrichment");
  const { assertTenantOnboardingComplete } = await import("./onboardingCompleteness");
  const { inserted } = await enrichWhiteLabelData(configId, { mode: "overlay", skipAi: true });
  const quality = await assertTenantOnboardingComplete(configId);
  await db.update(whiteLabelConfigs).set({ status: "applied", updatedAt: new Date() })
    .where(eq(whiteLabelConfigs.id, configId));
  return { success: true, ...quality,
    summary: `Existing tenant data preserved. Delivery and telemetry reconciliation: ${JSON.stringify(inserted)}.${quality.fullOnboardingComplete ? " Onboarding checks passed." : ` ${quality.fullOnboardingFindings.length} remaining completeness findings.`}` };
}
