-- Idempotent migration: Add structured multi-country prices + per-country Incoterm JSONB column
ALTER TABLE "03_entrega"."db_internals_pricelist_items"
ADD COLUMN IF NOT EXISTS "country_prices" jsonb;
