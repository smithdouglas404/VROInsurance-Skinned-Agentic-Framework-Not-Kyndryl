-- Reference schema. Development uses post-merge Drizzle sync; managed production
-- uses Replit Publish schema diff. Never execute schema DDL in app startup.
CREATE TABLE IF NOT EXISTS mna_finance_policies (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(), config_id text NOT NULL,
  deal_id varchar NOT NULL, version integer NOT NULL DEFAULT 1,
  require_separation boolean NOT NULL DEFAULT true, lead_threshold numeric(20,2) NOT NULL DEFAULT 1000000,
  updated_by text NOT NULL, updated_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mna_finance_policy_scope_idx ON mna_finance_policies(config_id,deal_id);
CREATE TABLE IF NOT EXISTS mna_finance_reviewers (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(), config_id text NOT NULL,
  deal_id varchar NOT NULL, user_id text NOT NULL, role text NOT NULL,
  max_approval_amount numeric(20,2), active boolean NOT NULL DEFAULT true,
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mna_finance_reviewer_scope_idx ON mna_finance_reviewers(config_id,deal_id,user_id);
CREATE TABLE IF NOT EXISTS mna_value_decisions (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(), config_id text NOT NULL,
  deal_id varchar NOT NULL, entry_id varchar NOT NULL, outcome text NOT NULL,
  reviewer_user_id text NOT NULL, reviewer_name text NOT NULL, reviewer_role text NOT NULL,
  decided_at timestamp NOT NULL DEFAULT now(), note text NOT NULL,
  amount numeric(20,2) NOT NULL, currency text NOT NULL,
  evidence_snapshot jsonb NOT NULL, policy_snapshot jsonb NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS mna_value_decision_entry_idx ON mna_value_decisions(config_id,deal_id,entry_id);
CREATE INDEX IF NOT EXISTS mna_value_decision_scope_idx ON mna_value_decisions(config_id,deal_id);
