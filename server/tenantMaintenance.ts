import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { businessCases } from "@shared/schema";
import { criterionScore } from "@shared/tenantRepairPolicy";
import { ensureTenantOperatingCompleteness } from "./tenantOperatingCompleteness";
import { ensureTenantAiopsCoverage } from "./tenantAiopsCoverage";
import { ensureTenantInterventionReferences } from "./tenantInterventionReferences";
import { ensureTenantPlanningCompleteness } from "./tenantPlanningCompleteness";
import { ensureObservabilityHealthSignals } from "./observabilityHealthSignals";

/** Prior company findings become shared repair rules here; source disclosures
 * stay in their source adapters. No paid generation, purge or active-tenant switch.
 */
export async function ensureTenantMaintenance(configId: string) {
  const { ensureProjectDateCurrency, ensureValueStreamMetrics, ensureBusinessCaseRisk } = await import("./whiteLabelEnrichment");
  const { ensureTenantExecutives } = await import("./executiveBackfill");
  const operating = await ensureTenantOperatingCompleteness(configId);
  const coverage = await ensureTenantAiopsCoverage(configId);
  const healthSignals = await ensureObservabilityHealthSignals(configId);
  const references = await ensureTenantInterventionReferences(configId);
  const dates = await ensureProjectDateCurrency(configId);
  const streams = await ensureValueStreamMetrics(configId);
  const risk = await ensureBusinessCaseRisk(configId);
  const executives = await ensureTenantExecutives(configId);
  const planning = await ensureTenantPlanningCompleteness(configId);
  let businessCaseScoresReconciled = 0;
  const cases = await db.select().from(businessCases).where(eq(businessCases.configId, configId));
  for (const row of cases) {
    const score = criterionScore(row.goNoGoCriteria);
    if (score == null || score === row.goNoGoScore) continue;
    await db.update(businessCases).set({ goNoGoScore: score })
      .where(and(eq(businessCases.id, row.id), eq(businessCases.configId, configId)));
    businessCaseScoresReconciled++;
  }
  return { ...operating, ...coverage, ...healthSignals, ...references, ...planning, maintenanceDatesReanchored: dates.projectsReanchored,
    maintenanceMilestonesReanchored: dates.milestonesReanchored,
    maintenanceStreamMetricsUpdated: streams.updated, maintenanceBusinessCaseRiskUpdated: risk.updated,
    maintenanceExecutivesBackfilled: [executives.ceoSet, executives.cfoSet, executives.croSet].filter(Boolean).length,
    businessCaseScoresReconciled };
}
