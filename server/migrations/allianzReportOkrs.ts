import { and, eq } from "drizzle-orm";
import { db, pool } from "../db";
import { keyResults, okrs, whiteLabelConfigs } from "../../shared/schema";
import { ALLIANZ_REPORT_CONFIG_ID, buildAllianzReportOkrRows } from "../allianzReportOkrs";

/** Explicit, additive and idempotent: never run as a global startup seed. */
export async function applyAllianzReportOkrs() {
  return db.transaction(async tx => {
    const [tenant] = await tx.select({ name: whiteLabelConfigs.companyName })
      .from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, ALLIANZ_REPORT_CONFIG_ID));
    if (!tenant || tenant.name.trim().toLowerCase() !== "allianz") throw new Error("Allianz tenant identity check failed; no changes made.");
    let objectivesInserted = 0;
    let keyResultsInserted = 0;
    const rows = buildAllianzReportOkrRows();
    for (const { objective, results } of rows) {
      if (objective.businessUnitId && !objective.businessUnitId.startsWith(`${ALLIANZ_REPORT_CONFIG_ID}-`)) {
        throw new Error("Cross-tenant business-unit link rejected.");
      }
      const [existing] = await tx.select({ id: okrs.id, configId: okrs.configId }).from(okrs).where(eq(okrs.id, objective.id));
      if (existing && existing.configId !== ALLIANZ_REPORT_CONFIG_ID) throw new Error("Cross-tenant objective collision.");
      if (!existing) {
        await tx.insert(okrs).values(objective);
        objectivesInserted++;
      }
      for (const result of results) {
        const [existingResult] = await tx.select({ configId: keyResults.configId, okrId: keyResults.okrId })
          .from(keyResults).where(eq(keyResults.id, result.id));
        if (existingResult && (existingResult.configId !== ALLIANZ_REPORT_CONFIG_ID || existingResult.okrId !== objective.id)) {
          throw new Error("Cross-tenant key-result collision.");
        }
        // Preserve all later owner edits when the import is run again.
        if (!existingResult) {
          await tx.insert(keyResults).values(result);
          keyResultsInserted++;
        }
      }
    }
    const saved = await tx.select({ id: okrs.id }).from(okrs)
      .where(and(eq(okrs.configId, ALLIANZ_REPORT_CONFIG_ID)));
    return { objectivesInserted, keyResultsInserted, reportObjectives: rows.length, totalAllianzObjectives: saved.length };
  });
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("/migrations/allianzReportOkrs.ts")) {
  applyAllianzReportOkrs().then(result => console.log(JSON.stringify(result)))
    .catch(error => { console.error(error.message); process.exitCode = 1; })
    .finally(() => pool.end());
}
