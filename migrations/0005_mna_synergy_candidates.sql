-- Reference migration matching shared/schema.ts. Development task merges apply
-- the Drizzle schema through scripts/post-merge.sh. Replit-managed production
-- receives the development schema diff through Publish, not application startup.
CREATE TABLE IF NOT EXISTS mna_synergy_candidates (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  config_id text NOT NULL,
  deal_id varchar NOT NULL,
  candidate_key text NOT NULL,
  kind text NOT NULL,
  title text NOT NULL,
  description text NOT NULL,
  vendor_names jsonb NOT NULL,
  "references" jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  confirmed_vendor text,
  proposed_annual_savings numeric(20,2),
  currency text NOT NULL,
  review_note text,
  reviewed_by text,
  reviewed_at timestamp,
  opportunity_id varchar,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mna_candidate_key_idx ON mna_synergy_candidates(config_id,deal_id,candidate_key);
CREATE INDEX IF NOT EXISTS mna_candidates_tenant_deal_idx ON mna_synergy_candidates(config_id,deal_id);
