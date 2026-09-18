CREATE TABLE "project_return_scenarios" (
  "id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "config_id" text NOT NULL,
  "project_id" varchar NOT NULL,
  "name" text NOT NULL,
  "version" integer NOT NULL,
  "assumptions" jsonb NOT NULL,
  "baseline_assumptions" jsonb NOT NULL,
  "model" jsonb NOT NULL,
  "baseline_model" jsonb NOT NULL,
  "created_by" varchar NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "project_return_scenarios_config_project_version_idx"
  ON "project_return_scenarios" USING btree ("config_id","project_id","version");
--> statement-breakpoint
CREATE TABLE "tenant_user_roles" (
  "id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "config_id" text NOT NULL,
  "user_id" varchar NOT NULL,
  "role" text DEFAULT 'viewer' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "tenant_user_roles_config_user_idx"
  ON "tenant_user_roles" USING btree ("config_id","user_id");