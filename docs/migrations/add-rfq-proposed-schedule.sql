-- Idempotent migration: persist Tower Manufacturer schedule counter-proposal
-- alongside Nordex initial Capa Planning schedule on db_conversion_rfqs.

ALTER TABLE "03_entrega"."db_conversion_rfqs"
  ADD COLUMN IF NOT EXISTS "proposed_schedule" jsonb;
