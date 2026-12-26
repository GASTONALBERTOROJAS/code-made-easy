-- Idempotent, non-destructive migration for Scoped Cost Deviations (Pre-Award & Post-Award VP Governance)

CREATE TABLE IF NOT EXISTS "03_entrega"."db_rfq_cost_deviations" (
  "id" text PRIMARY KEY NOT NULL,
  "rfq_id" text NOT NULL REFERENCES "03_entrega"."db_conversion_rfqs"("id") ON DELETE CASCADE,
  "project_key" text,
  "project_name" text NOT NULL,
  "manufacturer_name" text NOT NULL,
  "tower_model" text,
  "wtg_qty" integer NOT NULL DEFAULT 1,
  "is_post_award" boolean NOT NULL DEFAULT false,
  "status" text NOT NULL DEFAULT 'pending_vp_unlock',
  "unlocked_scopes" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "conversion_justification" text NOT NULL,
  "requested_by" text NOT NULL,
  "requested_at" timestamp NOT NULL DEFAULT now(),
  "vp_unlock_by" text,
  "vp_unlock_at" timestamp,
  "vp_unlock_notes" text,
  "baseline_snapshot" jsonb NOT NULL,
  "revised_snapshot" jsonb,
  "tm_submitted_at" timestamp,
  "tm_version_number" integer,
  "tm_notes" text,
  "gsm_reviews" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "vp_final_by" text,
  "vp_final_at" timestamp,
  "vp_final_notes" text,
  "updated_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_rfq_cost_deviations_rfq_id"
  ON "03_entrega"."db_rfq_cost_deviations" ("rfq_id");

CREATE INDEX IF NOT EXISTS "idx_rfq_cost_deviations_project"
  ON "03_entrega"."db_rfq_cost_deviations" ("project_name", "status");

ALTER TABLE "03_entrega"."db_conversion_rfqs"
  ADD COLUMN IF NOT EXISTS "active_deviation_id" text,
  ADD COLUMN IF NOT EXISTS "unlocked_edit_scopes" jsonb;
