import { sql } from "drizzle-orm";
import { db } from "./db";

/** Additive, idempotent startup DDL: existing reported facts remain untouched. */
export async function ensureKpiEntrySchema(): Promise<void> {
  await db.transaction(async tx => {
    // Route registration in the app and database-backed tests can initialize
    // this schema at the same time. Serialize the catalog DDL across processes.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('kpi-entry-schema-v1'))`);
    await tx.execute(sql`
      ALTER TABLE kpis
        ADD COLUMN IF NOT EXISTS improvement_direction text,
        ADD COLUMN IF NOT EXISTS reporting_period text
    `);
    await tx.execute(sql`
      CREATE TABLE IF NOT EXISTS kpi_change_history (
        id varchar PRIMARY KEY,
        config_id text NOT NULL,
        kpi_id text NOT NULL,
        change_kind text NOT NULL,
        change_reason text NOT NULL CHECK (length(trim(change_reason)) > 0),
        actor_id text,
        before_snapshot jsonb,
        after_snapshot jsonb NOT NULL,
        created_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await tx.execute(sql`
      CREATE INDEX IF NOT EXISTS kpi_change_history_tenant_kpi_time
      ON kpi_change_history (config_id, kpi_id, created_at DESC, id DESC)
    `);
    // Enforce append-only history below the route layer as well.
    await tx.execute(sql`
      CREATE OR REPLACE FUNCTION reject_kpi_history_mutation() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'KPI change history is immutable' USING ERRCODE = '55000';
      END;
      $$
    `);
    await tx.execute(sql`
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_trigger
          WHERE tgname = 'kpi_history_immutable'
            AND tgrelid = 'kpi_change_history'::regclass
        ) THEN
          CREATE TRIGGER kpi_history_immutable
            BEFORE UPDATE OR DELETE OR TRUNCATE ON kpi_change_history
            FOR EACH STATEMENT EXECUTE FUNCTION reject_kpi_history_mutation();
        END IF;
      END $$
    `);
  });
}