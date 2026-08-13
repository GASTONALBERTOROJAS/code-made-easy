import { db } from "../db";
import { sql } from "drizzle-orm";

async function up() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_door_frames_contracts" (
      "id" text PRIMARY KEY NOT NULL,
      "contract_name" text NOT NULL,
      "supplier_name" text NOT NULL,
      "supplier_country" text NOT NULL,
      "status" text DEFAULT 'active' NOT NULL,
      "year" integer NOT NULL,
      "target_volume_sets" numeric,
      "consumed_volume_sets" numeric,
      "order_cut_off_date" integer,
      "payment_terms" text,
      "production_time_weeks" numeric,
      "valid_from" text,
      "valid_until" text,
      "global_incoterm" text,
      "additional_conditions" text,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_door_frames_contract_prices" (
      "id" text PRIMARY KEY NOT NULL,
      "contract_id" text REFERENCES "03_entrega"."db_door_frames_contracts"("id") ON DELETE cascade,
      "type" text NOT NULL,
      "currency" text NOT NULL,
      "amount" numeric,
      "conditions" text,
      "incoterm" text,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_door_frames_contract_manufacturers" (
      "id" text PRIMARY KEY NOT NULL,
      "contract_id" text REFERENCES "03_entrega"."db_door_frames_contracts"("id") ON DELETE cascade,
      "region" text NOT NULL,
      "manufacturer_name" text NOT NULL,
      "incoterm" text,
      "freight_cost" numeric,
      "moq" numeric,
      "transit_time_weeks" numeric,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_door_frames_contract_quotas" (
      "id" text PRIMARY KEY NOT NULL,
      "contract_id" text REFERENCES "03_entrega"."db_door_frames_contracts"("id") ON DELETE cascade,
      "month" text NOT NULL,
      "max_sets" numeric,
      "consumed" numeric,
      "region_scope" text,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_door_frames_contract_surcharges" (
      "id" text PRIMARY KEY NOT NULL,
      "contract_id" text REFERENCES "03_entrega"."db_door_frames_contracts"("id") ON DELETE cascade,
      "type" text NOT NULL,
      "description" text,
      "is_indexed" boolean,
      "currency" text,
      "amount" numeric,
      "index_source" text,
      "formula" text,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_door_frames_contract_history" (
      "id" text PRIMARY KEY NOT NULL,
      "contract_id" text REFERENCES "03_entrega"."db_door_frames_contracts"("id") ON DELETE cascade,
      "date" text NOT NULL,
      "year" integer NOT NULL,
      "description" text NOT NULL,
      "outcome" text,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_door_frames_suppliers" (
      "id" text PRIMARY KEY NOT NULL,
      "name" text NOT NULL,
      "notes" text,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_door_frames_supplier_contacts" (
      "id" text PRIMARY KEY NOT NULL,
      "supplier_id" text REFERENCES "03_entrega"."db_door_frames_suppliers"("id") ON DELETE cascade,
      "country" text NOT NULL,
      "phone" text,
      "email" text,
      "role" text,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_door_frames_allocation_rules" (
      "id" text PRIMARY KEY NOT NULL,
      "tower_manufacturer_id" text NOT NULL,
      "contract_id" text REFERENCES "03_entrega"."db_door_frames_contracts"("id") ON DELETE cascade,
      "priority" integer NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL
    );
  `);
  console.log("Tables created successfully");
  process.exit(0);
}

up().catch(err => {
  console.error("Migration failed:", err);
  process.exit(1);
});
