import { sql } from "drizzle-orm";
import { db } from "./db";

/** Additive, idempotent startup DDL: existing reported facts remain untouched. */
export async function ensureKpiEntrySchema(): Promise<void> {
  await db.execute(sql`
    ALTER TABLE kpis
      ADD COLUMN IF NOT EXISTS improvement_direction text,
      ADD COLUMN IF NOT EXISTS reporting_period text
  `);
}