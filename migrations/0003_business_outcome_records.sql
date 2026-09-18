CREATE TABLE "business_outcome_records" (
  "id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "config_id" text NOT NULL,
  "kind" text NOT NULL,
  "subject_id" text NOT NULL,
  "period_start" text NOT NULL,
  "period_end" text NOT NULL,
  "payload" jsonb NOT NULL,
  "created_by" varchar NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "business_outcome_records_scope_period_idx"
  ON "business_outcome_records" USING btree
  ("config_id","kind","subject_id","period_start","period_end");