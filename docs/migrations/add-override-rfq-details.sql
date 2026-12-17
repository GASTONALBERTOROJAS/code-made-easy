-- Idempotent migration: add RFQ reference, manufacturer name, and before/after summary
-- to contract override notifications in schema 03_entrega.

ALTER TABLE "03_entrega"."db_contract_override_notifications"
  ADD COLUMN IF NOT EXISTS "rfq_id" text,
  ADD COLUMN IF NOT EXISTS "manufacturer_name" text,
  ADD COLUMN IF NOT EXISTS "change_summary" text;
