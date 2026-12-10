-- Idempotent migration: per-item production lead time range (min/max weeks) and pricelist summary label
ALTER TABLE "03_entrega"."db_internals_pricelists"
  ADD COLUMN IF NOT EXISTS "production_time_label" text;

ALTER TABLE "03_entrega"."db_internals_pricelist_items"
  ADD COLUMN IF NOT EXISTS "production_time_min_weeks" integer;

ALTER TABLE "03_entrega"."db_internals_pricelist_items"
  ADD COLUMN IF NOT EXISTS "production_time_max_weeks" integer;
