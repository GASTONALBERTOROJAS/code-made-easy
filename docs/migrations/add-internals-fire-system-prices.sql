-- Idempotent migration: add dual-cable Fire Detection & Extinction price structure
-- to db_internals_pricelist_items in schema 03_entrega.

ALTER TABLE "03_entrega"."db_internals_pricelist_items"
  ADD COLUMN IF NOT EXISTS "fire_system_prices" jsonb;
