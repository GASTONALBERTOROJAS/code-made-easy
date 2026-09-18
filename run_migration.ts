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

    console.log("Migration successful!");
  } catch (err) {
    console.error("Migration failed:", err);
  }
  process.exit(0);
}

run();
