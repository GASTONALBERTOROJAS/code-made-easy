-- Idempotent migration: structured Service Lift base + add-on option prices per tower
ALTER TABLE "03_entrega"."db_internals_pricelist_items"
  ADD COLUMN IF NOT EXISTS "lift_prices" jsonb;
