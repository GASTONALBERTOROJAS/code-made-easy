-- Idempotent migration: Add buyer-defined production lead time (weeks) to Internals Price Lists
ALTER TABLE "03_entrega"."db_internals_pricelists"
ADD COLUMN IF NOT EXISTS "production_time_weeks" bigint;
