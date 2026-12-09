-- Idempotent migration: separate SPOT allocation from CRA contract consumption
ALTER TABLE "03_entrega"."db_steel_volume_cras"
  ADD COLUMN IF NOT EXISTS "spot_allocation_mt" real NOT NULL DEFAULT 0;

ALTER TABLE "03_entrega"."db_steel_project_assignments"
  ADD COLUMN IF NOT EXISTS "allocation_type" text NOT NULL DEFAULT 'contract';
