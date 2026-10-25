import { randomUUID } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  kpis, kpiChangeHistory, ownerEnteredKpiBaseSchema, ownerEnteredKpiFieldsSchema,
  type InsertKpi, type Kpi, type KpiChangeActor,
} from "@shared/schema";
import { db } from "./db";

/** Classification is computed from persisted values, never supplied by clients. */
export function kpiChangeKind(before: Kpi, after: Kpi): string {
  const targetChanged = (["targetValue", "improvementDirection", "reportingPeriod", "unit"] as const)
    .some(key => before[key] !== after[key]);
  const resultChanged = before.currentValue !== after.currentValue;
  if (targetChanged && resultChanged) return "target_and_result_change";
  if (targetChanged) return "approved_target_change";
  if (resultChanged) return "result_correction";
  if ((["dataSource", "dataSourceUrl", "dataSourceDate", "lastMeasuredDate"] as const)
    .some(key => before[key] !== after[key])) return "evidence_update";
  return "details_update";
}

function assertChangeReason(actor: KpiChangeActor): void {
  if (typeof actor.changeReason !== "string" || !actor.changeReason.trim()) {
    throw new Error("KPI change reason is required");
  }
}

export async function getKpiHistory(configId: string, kpiId: string) {
  return db.select().from(kpiChangeHistory)
    .where(and(eq(kpiChangeHistory.configId, configId), eq(kpiChangeHistory.kpiId, kpiId)))
    .orderBy(desc(kpiChangeHistory.createdAt), desc(kpiChangeHistory.id));
}

export async function createKpiWithHistory(configId: string, input: InsertKpi, actor: KpiChangeActor) {
  return db.transaction(async tx => {
    const [after] = await tx.insert(kpis).values({ ...input, configId }).returning();
    assertChangeReason(actor);
    await tx.insert(kpiChangeHistory).values({
      id: randomUUID(), configId, kpiId: after.id, before: null, after,
      changeKind: "created", ...actor,
    });
    return after;
  });
}

export async function updateKpiWithHistory(
  configId: string, id: string, updates: Partial<InsertKpi>, actor: KpiChangeActor,
) {
  return db.transaction(async tx => {
    // Lock before reading the prior snapshot: simultaneous corrections must form
    // a continuous history, not two revisions with the same stale "before".
    const where = and(eq(kpis.id, id), eq(kpis.configId, configId));
    const [before] = await tx.select().from(kpis).where(where).for("update");
    if (!before || before.entryOrigin !== "owner_entered") return null;
    if (updates.projectId !== undefined && updates.projectId !== before.projectId) {
      throw new Error("KPI project ownership and links cannot be changed");
    }
    if (updates.businessUnitId !== undefined && updates.businessUnitId !== before.businessUnitId) {
      throw new Error("KPI organization/segment ownership cannot be changed");
    }
    const merged = { ...before, ...updates };
    const scope = before.projectId ? "project" : before.businessUnitId ? "business-segment" : "organization";
    ownerEnteredKpiFieldsSchema.parse(Object.fromEntries(
      Object.keys(ownerEnteredKpiBaseSchema.shape).map(key =>
        [key, key === "scope" ? scope : merged[key as keyof typeof merged]]),
    ));
    // Ignore identical submissions; they are not a new approval or correction.
    if (Object.keys(updates).every(key => updates[key as keyof InsertKpi] === before[key as keyof Kpi])) {
      return before;
    }
    const [after] = await tx.update(kpis).set({
      ...updates, id: before.id, configId, projectId: before.projectId, updatedAt: new Date(),
    }).where(where).returning();
    assertChangeReason(actor);
    await tx.insert(kpiChangeHistory).values({
      id: randomUUID(), configId, kpiId: id, before, after,
      changeKind: kpiChangeKind(before, after), ...actor,
      // now() is the transaction start; clock time reflects lock acquisition.
      createdAt: sql`clock_timestamp()`,
    });
    return after;
  });
}