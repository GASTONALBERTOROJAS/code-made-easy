-- Idempotent, non-destructive migration for independent TOWER LOG RFQ routing (3-mode RFQ dispatch)

ALTER TABLE "03_entrega"."db_conversion_rfqs"
  ADD COLUMN IF NOT EXISTS "include_logistics" boolean NOT NULL DEFAULT true;

ALTER TABLE "03_entrega"."db_project_logistics_evaluations"
  ADD COLUMN IF NOT EXISTS "requested_by" text,
  ADD COLUMN IF NOT EXISTS "request_notes" text,
  ADD COLUMN IF NOT EXISTS "request_source" text;
