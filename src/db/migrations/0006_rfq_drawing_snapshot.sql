-- Add immutable engineering drawing snapshot column to conversion RFQs.
-- Idempotent and non-destructive migration for DEV / QA / PRD.
ALTER TABLE "03_entrega"."db_conversion_rfqs"
  ADD COLUMN IF NOT EXISTS "drawing_snapshot" jsonb;
