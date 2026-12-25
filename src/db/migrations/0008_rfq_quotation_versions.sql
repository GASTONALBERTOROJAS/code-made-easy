-- Idempotent migration: Retain immutable submitted quotation versions for review & verification.
-- Only officially submitted quotations create version rows (dispatches & drafts never create versions).

CREATE TABLE IF NOT EXISTS "03_entrega"."db_conversion_rfq_quote_versions" (
  "id" text PRIMARY KEY NOT NULL,
  "rfq_id" text NOT NULL REFERENCES "03_entrega"."db_conversion_rfqs"("id") ON DELETE CASCADE,
  "version_number" integer NOT NULL,
  "is_latest" boolean NOT NULL DEFAULT true,
  "submitted_at" timestamp NOT NULL DEFAULT now(),
  "submitted_by" text,
  "submission_source" text NOT NULL DEFAULT 'supplier_portal',
  "revision_note" text,
  "supplier_erp_ref" text,
  "offered_incoterm" text,
  "conversion_currency" text DEFAULT 'EUR',
  "conversion_target_currency" text DEFAULT 'EUR',
  "conversion_exchange_rate" real DEFAULT 1,
  "flange_currency" text DEFAULT 'EUR',
  "flange_exchange_rate" real DEFAULT 1,
  "quote_validity_days" integer,
  "quote_valid_until" text,
  "direct_buy_total" real NOT NULL DEFAULT 0,
  "handling_fee_amount" real NOT NULL DEFAULT 0,
  "conversion_total" real NOT NULL DEFAULT 0,
  "additional_costs_total" real NOT NULL DEFAULT 0,
  "tower_cost" real NOT NULL DEFAULT 0,
  "total_landed_cost" real NOT NULL DEFAULT 0,
  "snapshot" jsonb NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_rfq_quote_versions_rfq_ver"
  ON "03_entrega"."db_conversion_rfq_quote_versions" ("rfq_id", "version_number");

CREATE INDEX IF NOT EXISTS "idx_rfq_quote_versions_submitted_at"
  ON "03_entrega"."db_conversion_rfq_quote_versions" ("submitted_at" DESC);
