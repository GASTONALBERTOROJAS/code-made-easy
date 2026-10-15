import { db } from "./src/db/index";
import { sql } from "drizzle-orm";

async function run() {
  console.log("Running migration...");
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_flanges_project_assignments" (
        "id" text PRIMARY KEY NOT NULL,
        "project_key" text NOT NULL,
        "tower_model" text NOT NULL,
        "tower_manufacturer" text NOT NULL,
        "tower_manufacturer_country" text,
        "contract_id" text REFERENCES "03_entrega"."db_flanges_contracts"("id") ON DELETE CASCADE,
        "num_towers_assigned" bigint NOT NULL,
        "cbam_applies" boolean DEFAULT false,
        "cbam_cost" real,
        "created_at" timestamp DEFAULT now()
      );
    `);
    
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_project_assignments" (
        "id" text PRIMARY KEY NOT NULL,
        "project_key" text NOT NULL,
        "tower_model" text,
        "tower_manufacturer" text,
        "tower_manufacturer_country" text,
        "contract_id" text REFERENCES "03_entrega"."db_steel_contracts"("id") ON DELETE CASCADE,
        "num_towers_assigned" bigint,
        "cbam_applies" boolean DEFAULT false,
        "cbam_cost" real
      );
    `);
    
    console.log("Adding spot_status column to db_master_schedule...");
    await db.execute(sql`ALTER TABLE "03_entrega"."db_master_schedule" ADD COLUMN IF NOT EXISTS "spot_status" text;`);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_project_cbam_costs" (
        "project_key" text PRIMARY KEY NOT NULL,
        "steel_cbam_cost" real,
        "conversion_cbam_cost" real,
        "updated_at" timestamp DEFAULT now()
      );
    `);

    await db.execute(sql`
      ALTER TABLE "03_entrega"."db_advanced_allocation_rules" ADD COLUMN IF NOT EXISTS "country_groupings" text;
      ALTER TABLE "03_entrega"."db_advanced_allocation_rules" ADD COLUMN IF NOT EXISTS "component_type" text DEFAULT 'flanges';
    `);

    await db.execute(sql`
      ALTER TABLE "03_entrega"."db_conversion_manufacturers" ADD COLUMN IF NOT EXISTS "notes" text;
    `);
    
    await db.execute(sql`
      ALTER TABLE "03_entrega"."db_conversion_manufacturers" DROP COLUMN IF EXISTS "email";
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "gross_steel_tonnage" bigint;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "flange_currency" text DEFAULT 'EUR';
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "flange_exchange_rate" real DEFAULT 1.0;
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_conversion_manufacturer_contacts" (
        "id" text PRIMARY KEY NOT NULL,
        "manufacturer_id" text,
        "name" text,
        "country" text,
        "phone" text,
        "email" text,
        "role" text
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_awarding_decisions" (
        "id" text PRIMARY KEY NOT NULL,
        "project_key" text NOT NULL UNIQUE,
        "project_name" text NOT NULL,
        "status" text NOT NULL DEFAULT 'pending',
        "approved_by" text,
        "approved_at" timestamp,
        "target_budget_eur" real,
        "final_awarded_eur" real,
        "awarded_manufacturer" text,
        "rationale" text,
        "executive_notes" text,
        "created_at" timestamp DEFAULT now(),
        "updated_at" timestamp DEFAULT now()
      );
    `);

    await db.execute(sql`
      DO $$ BEGIN
        ALTER TABLE "03_entrega"."db_conversion_manufacturer_contacts" 
        ADD CONSTRAINT "db_conversion_manufacturer_contacts_manufacturer_id_db_conversion_manufacturers_id_fk" 
        FOREIGN KEY ("manufacturer_id") REFERENCES "03_entrega"."db_conversion_manufacturers"("id") ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_settings" (
        "key" text PRIMARY KEY NOT NULL,
        "value" text NOT NULL,
        "updated_at" date DEFAULT now()
      );
    `);

    await db.execute(sql`
      INSERT INTO "03_entrega"."db_internals_settings" ("key", "value")
      VALUES ('auto_allocation_enabled', 'false')
      ON CONFLICT ("key") DO NOTHING;
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_project_assignments" (
        "id" text PRIMARY KEY NOT NULL,
        "project_id" text NOT NULL,
        "contract_id" text NOT NULL,
        "tower_model" text,
        "sets_assigned" bigint NOT NULL,
        "status" text NOT NULL DEFAULT 'validated',
        "source" text NOT NULL DEFAULT 'manual',
        "created_at" date DEFAULT now()
      );
    `);

    await db.execute(sql`
      ALTER TABLE "03_entrega"."db_flanges_contract_prices" 
      ADD COLUMN IF NOT EXISTS "threshold_sets" real,
      ADD COLUMN IF NOT EXISTS "tier_label" text;
    `);

    // Nueva tabla: países aplicables por fila de precio
    console.log("Creating db_flanges_contract_price_countries table...");
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_flanges_contract_price_countries" (
        "id"       text PRIMARY KEY NOT NULL,
        "price_id" text REFERENCES "03_entrega"."db_flanges_contract_prices"("id") ON DELETE CASCADE,
        "country"  text
      );
    `);

    // Internals Price List tables
    console.log("Creating Internals Price List tables...");
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_pricelists" (
        "id" text PRIMARY KEY NOT NULL,
        "supplier_id" text,
        "supplier_name" text NOT NULL,
        "supplier_country" text,
        "category" text NOT NULL DEFAULT 'LV-Cables',
        "year" bigint NOT NULL DEFAULT 2027,
        "round" text NOT NULL DEFAULT 'Round 1',
        "currency" text NOT NULL DEFAULT 'EUR',
        "status" text NOT NULL DEFAULT 'active',
        "is_awarded" boolean DEFAULT false,
        "awarded_sow" real DEFAULT 0,
        "notes" text,
        "created_at" timestamp DEFAULT now(),
        "updated_at" timestamp DEFAULT now()
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_pricelist_items" (
        "id" text PRIMARY KEY NOT NULL,
        "pricelist_id" text REFERENCES "03_entrega"."db_internals_pricelists"("id") ON DELETE CASCADE,
        "tower_model" text NOT NULL,
        "component_name" text NOT NULL,
        "sap_code" text,
        "nx_doc" text,
        "norm" text DEFAULT 'IEC',
        "cu_content_kg" real DEFAULT 0,
        "hollow_price" real NOT NULL DEFAULT 0,
        "unit_price_exw" real,
        "freight_cost" real DEFAULT 0,
        "tariff_rate" real DEFAULT 0,
        "created_at" timestamp DEFAULT now()
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_market_indices" (
        "id" text PRIMARY KEY NOT NULL,
        "name" text NOT NULL,
        "rate" real NOT NULL,
        "unit" text NOT NULL,
        "source" text,
        "updated_at" timestamp DEFAULT now()
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_tariffs" (
        "id" text PRIMARY KEY NOT NULL,
        "origin_country" text NOT NULL,
        "destination_region" text NOT NULL,
        "tariff_rate" real NOT NULL DEFAULT 0,
        "commodity_code" text DEFAULT '8544.49',
        "notes" text
      );
    `);

    console.log("Adding columns to db_internals_suppliers...");
    await db.execute(sql`
      ALTER TABLE "03_entrega"."db_internals_suppliers" ADD COLUMN IF NOT EXISTS "categories" text;
      ALTER TABLE "03_entrega"."db_internals_suppliers" ADD COLUMN IF NOT EXISTS "country" text;
      ALTER TABLE "03_entrega"."db_internals_suppliers" ADD COLUMN IF NOT EXISTS "incoterm" text DEFAULT 'EXW';
      ALTER TABLE "03_entrega"."db_internals_suppliers" ADD COLUMN IF NOT EXISTS "status" text DEFAULT 'active';
      ALTER TABLE "03_entrega"."db_internals_supplier_contacts" ADD COLUMN IF NOT EXISTS "name" text;
    `);

    console.log("Creating db_internals_tower_bom_items table...");
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_tower_bom_items" (
        "id" text PRIMARY KEY NOT NULL,
        "tower_model" text NOT NULL,
        "tower_model_normalized" text NOT NULL,
        "category" text NOT NULL,
        "sub_category" text,
        "component_name" text NOT NULL,
        "sap_code" text,
        "nx_doc" text,
        "norm" text DEFAULT 'IEC',
        "flange_location" text,
        "quantity" real DEFAULT 1,
        "length_m" real DEFAULT 0,
        "cu_content_kg" real DEFAULT 0,
        "total_weight_kg" real DEFAULT 0,
        "cap_material_name" text,
        "cap_sap_code" text,
        "cap_nx_doc" text,
        "platform" text DEFAULT 'Delta 4000',
        "voltage_class_kv" text,
        "cross_section_mm2" text,
        "comments" text,
        "created_at" timestamp DEFAULT now()
      );
    `);

    console.log("Adding multi-plant pricing columns to db_internals_pricelist_items...");
    await db.execute(sql`
      ALTER TABLE "03_entrega"."db_internals_pricelist_items" ADD COLUMN IF NOT EXISTS "quantity" real DEFAULT 1;
      ALTER TABLE "03_entrega"."db_internals_pricelist_items" ADD COLUMN IF NOT EXISTS "flange_location" text;
      ALTER TABLE "03_entrega"."db_internals_pricelist_items" ADD COLUMN IF NOT EXISTS "hollow_price_dap_germany" real;
      ALTER TABLE "03_entrega"."db_internals_pricelist_items" ADD COLUMN IF NOT EXISTS "hollow_price_dap_turkey" real;
      ALTER TABLE "03_entrega"."db_internals_pricelist_items" ADD COLUMN IF NOT EXISTS "hollow_price_dap_china" real;
      ALTER TABLE "03_entrega"."db_internals_pricelist_items" ADD COLUMN IF NOT EXISTS "hollow_price_dap_spain" real;
      ALTER TABLE "03_entrega"."db_internals_pricelist_items" ADD COLUMN IF NOT EXISTS "sales_price_dap_germany" real;
      ALTER TABLE "03_entrega"."db_internals_pricelist_items" ADD COLUMN IF NOT EXISTS "sales_price_dap_turkey" real;
      ALTER TABLE "03_entrega"."db_internals_pricelist_items" ADD COLUMN IF NOT EXISTS "sales_price_dap_china" real;
      ALTER TABLE "03_entrega"."db_internals_pricelist_items" ADD COLUMN IF NOT EXISTS "sales_price_dap_spain" real;
      ALTER TABLE "03_entrega"."db_internals_pricelist_items" ADD COLUMN IF NOT EXISTS "fca_price" real;
      ALTER TABLE "03_entrega"."db_internals_pricelist_items" ADD COLUMN IF NOT EXISTS "full_tower_name" text;
      ALTER TABLE "03_entrega"."db_internals_tower_bom_items" ADD COLUMN IF NOT EXISTS "full_tower_name" text;
    `);

    console.log("Migration successful!");
  } catch (err) {
    console.error("Migration failed:", err);
  }
  process.exit(0);
}

run();
