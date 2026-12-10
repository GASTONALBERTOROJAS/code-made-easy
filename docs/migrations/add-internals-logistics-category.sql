-- Idempotent migration: Add component category column to Internals Logistics Contracts for strict isolation
ALTER TABLE "03_entrega"."db_internals_logistics_contracts"
ADD COLUMN IF NOT EXISTS "category" text;

-- Backfill existing real LV-Cable logistics agreements where category was not yet assigned
UPDATE "03_entrega"."db_internals_logistics_contracts"
SET "category" = 'Supply Cable (LV)'
WHERE "category" IS NULL
  AND LOWER("supplier_name") IN ('far east', 'lynxeo');
