-- Create table for tracking in-app Direct Buy price list update requests triggered during RFQ creation.
-- Idempotent and non-destructive migration for DEV / QA / PRD.
CREATE TABLE IF NOT EXISTS "03_entrega"."db_direct_buy_price_requests" (
  "id" text PRIMARY KEY,
  "project_id" text NOT NULL,
  "project_name" text NOT NULL,
  "rfq_id" text,
  "tower_model" text NOT NULL,
  "module_type" text NOT NULL,
  "target_role_id" text NOT NULL,
  "missing_items" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "urgency_level" text NOT NULL DEFAULT 'standard',
  "sla_days" integer NOT NULL DEFAULT 2,
  "due_at" timestamp NOT NULL,
  "status" text NOT NULL DEFAULT 'pending',
  "requested_by" text NOT NULL,
  "requested_by_role" text,
  "notes" text,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "resolved_at" timestamp,
  "resolved_by" text
);
