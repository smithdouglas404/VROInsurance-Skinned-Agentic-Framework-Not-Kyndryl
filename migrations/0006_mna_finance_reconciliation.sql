-- Reference schema only. Post-merge sync applies Drizzle to development;
-- Replit Publish applies the managed production schema diff, never app startup.
CREATE TABLE IF NOT EXISTS mna_finance_reconciliation_rows (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  config_id text NOT NULL, deal_id varchar NOT NULL, source_id varchar NOT NULL,
  source_row integer NOT NULL, entry_type text NOT NULL, amount text NOT NULL,
  currency text NOT NULL, period_start text NOT NULL, period_end text NOT NULL,
  ledger_reference text NOT NULL, opportunity_id varchar, fx_rate text, fx_source text,
  fx_effective_date text, note text, raw_record jsonb NOT NULL, posted_entry_id varchar,
  created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mna_reconciliation_source_row_idx ON mna_finance_reconciliation_rows(config_id,deal_id,source_id,source_row);
CREATE INDEX IF NOT EXISTS mna_reconciliation_tenant_deal_idx ON mna_finance_reconciliation_rows(config_id,deal_id);
