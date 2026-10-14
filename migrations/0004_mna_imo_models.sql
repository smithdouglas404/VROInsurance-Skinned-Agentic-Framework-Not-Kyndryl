ALTER TABLE mna_deals ADD COLUMN IF NOT EXISTS transaction_side text NOT NULL DEFAULT 'unspecified';
ALTER TABLE mna_opportunities ADD COLUMN IF NOT EXISTS owner text;
ALTER TABLE mna_opportunities ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE mna_opportunities ADD COLUMN IF NOT EXISTS baseline_cost numeric(20,2);
ALTER TABLE mna_opportunities ADD COLUMN IF NOT EXISTS validated_run_rate numeric(20,2);
ALTER TABLE mna_opportunities ADD COLUMN IF NOT EXISTS achieved_run_rate numeric(20,2);
ALTER TABLE mna_opportunities ADD COLUMN IF NOT EXISTS realized_revenue numeric(20,2);
ALTER TABLE mna_opportunities ADD COLUMN IF NOT EXISTS gross_margin_pct numeric(8,4);
ALTER TABLE mna_opportunities ADD COLUMN IF NOT EXISTS target_phase text;
ALTER TABLE mna_opportunities ADD COLUMN IF NOT EXISTS realization_schedule jsonb;
ALTER TABLE mna_risks ADD COLUMN IF NOT EXISTS template_key text;
ALTER TABLE mna_risks ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE mna_risks ADD COLUMN IF NOT EXISTS probability text;
ALTER TABLE mna_risks ADD COLUMN IF NOT EXISTS leading_indicators text;
ALTER TABLE mna_risks ADD COLUMN IF NOT EXISTS owner text;
ALTER TABLE mna_risks ADD COLUMN IF NOT EXISTS escalation_tier integer;
CREATE TABLE IF NOT EXISTS mna_checklist_items (
 id varchar PRIMARY KEY DEFAULT gen_random_uuid(), config_id text NOT NULL, deal_id varchar NOT NULL,
 phase text NOT NULL, template_key text NOT NULL, section text NOT NULL, title text NOT NULL,
 description text NOT NULL DEFAULT '', owner_role text, owner text, status text NOT NULL DEFAULT 'not_started',
 priority text NOT NULL DEFAULT 'medium', target_window text, due_date timestamp, evidence_note text,
 evidence_source_id varchar, success_measure text, proposed_target text,
 target_status text NOT NULL DEFAULT 'template_suggestion', data_classification text NOT NULL DEFAULT 'template_suggestion',
 created_by text, created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mna_checklist_tenant_deal_idx ON mna_checklist_items(config_id,deal_id);
CREATE UNIQUE INDEX IF NOT EXISTS mna_checklist_template_idx ON mna_checklist_items(config_id,deal_id,phase,template_key);
CREATE TABLE IF NOT EXISTS mna_valuation_models (
 id varchar PRIMARY KEY DEFAULT gen_random_uuid(), config_id text NOT NULL, deal_id varchar NOT NULL,
 version integer NOT NULL, name text NOT NULL, assumptions jsonb NOT NULL, calculation jsonb NOT NULL,
 created_by text, created_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mna_valuation_version_idx ON mna_valuation_models(config_id,deal_id,version);
