-- Idempotent migration: add tiered destination/TM Tower Lighting price structure
-- to db_internals_pricelist_items in schema 03_entrega.

ALTER TABLE "03_entrega"."db_internals_pricelist_items"
  ADD COLUMN IF NOT EXISTS "lighting_prices" jsonb;
