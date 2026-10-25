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
        ADD COLUMN IF NOT EXISTS reporting_period text,
        ADD COLUMN IF NOT EXISTS entry_origin text NOT NULL DEFAULT 'source_fed'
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
    // Only the old authenticated KPI-entry route wrote immutable "created"
    // history for project-owned rows. Those rows are the safe, auditable
    // backfill set; source labels and display names are never used as proof.
    await tx.execute(sql`
      UPDATE kpis AS k
      SET entry_origin = 'owner_entered'
      WHERE k.project_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM kpi_change_history AS h
          WHERE h.config_id = k.config_id
            AND h.kpi_id = k.id
            AND h.change_kind = 'created'
        )
        AND k.entry_origin = 'source_fed'
    `);
    await tx.execute(sql`
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'kpis_entry_origin_allowed'
            AND conrelid = 'kpis'::regclass
        ) THEN
          ALTER TABLE kpis ADD CONSTRAINT kpis_entry_origin_allowed
            CHECK (entry_origin IN ('owner_entered', 'source_fed'));
        END IF;
      END $$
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