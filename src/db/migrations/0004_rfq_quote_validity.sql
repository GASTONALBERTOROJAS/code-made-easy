ALTER TABLE "03_entrega"."db_conversion_rfqs"
  ADD COLUMN IF NOT EXISTS "quote_validity_days" integer,
  ADD COLUMN IF NOT EXISTS "quote_valid_until" text;
