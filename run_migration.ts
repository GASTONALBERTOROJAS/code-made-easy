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

    console.log("Creating db_internals_logistics_contracts & tiers tables...");
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_logistics_contracts" (
        "id" text PRIMARY KEY NOT NULL,
        "supply_contract_id" text REFERENCES "03_entrega"."db_internals_contracts"("id") ON DELETE CASCADE,
        "supplier_name" text NOT NULL,
        "logistics_provider" text NOT NULL,
        "incoterm" text NOT NULL DEFAULT 'EXW',
        "delivery_destination_type" text NOT NULL DEFAULT 'to_tower_manufacturer',
        "destination_name" text NOT NULL,
        "origin_country" text,
        "destination_country" text,
        "transit_time_weeks" bigint DEFAULT 2,
        "currency" text NOT NULL DEFAULT 'EUR',
        "status" text NOT NULL DEFAULT 'active',
        "notes" text,
        "created_at" timestamp DEFAULT now(),
        "updated_at" timestamp DEFAULT now()
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_logistics_tiers" (
        "id" text PRIMARY KEY NOT NULL,
        "logistics_contract_id" text REFERENCES "03_entrega"."db_internals_logistics_contracts"("id") ON DELETE CASCADE,
        "min_quantity" bigint NOT NULL,
        "max_quantity" bigint,
        "cost_per_set" real NOT NULL,
        "currency" text NOT NULL DEFAULT 'EUR',
        "notes" text,
        "created_at" timestamp DEFAULT now()
      );
    `);

    await db.execute(sql`
      ALTER TABLE "03_entrega"."db_internals_tariffs" ADD COLUMN IF NOT EXISTS "antidumping_rate" real DEFAULT 0;
      ALTER TABLE "03_entrega"."db_internals_tariffs" ADD COLUMN IF NOT EXISTS "customs_fees_rate" real DEFAULT 0;
      ALTER TABLE "03_entrega"."db_internals_tariffs" ADD COLUMN IF NOT EXISTS "component_category" text;
    `);

    // Seed baseline logistics contracts & tiers if empty
    const checkLogistics = await db.execute(sql`SELECT count(*) as cnt FROM "03_entrega"."db_internals_logistics_contracts"`);
    const count = Number((checkLogistics as any)?.[0]?.cnt || 0);
    if (count === 0) {
      console.log("Seeding initial logistics contracts and volume tiers...");
      
      // 1. Lynxeo -> Kintech (Turkey) - To Tower Manufacturer
      await db.execute(sql`
        INSERT INTO "03_entrega"."db_internals_logistics_contracts" 
        ("id", "supply_contract_id", "supplier_name", "logistics_provider", "incoterm", "delivery_destination_type", "destination_name", "origin_country", "destination_country", "transit_time_weeks", "currency", "status", "notes")
        VALUES 
        ('LOG-2026-LYNX-TUR', 'CTR-2027-LYNXEO-01', 'Lynxeo Internals GmbH', 'DHL Global Forwarding', 'DAP', 'to_tower_manufacturer', 'Kintech (Turkey)', 'DE', 'TR', 2, 'EUR', 'active', 'Lynxeo dedicated road freight to Izmir factory.')
        ON CONFLICT ("id") DO NOTHING;
      `);

      // Tiers for LOG-2026-LYNX-TUR: 1-5 sets @ 12,000, 6-15 sets @ 9,500, 16+ sets @ 7,800
      await db.execute(sql`
        INSERT INTO "03_entrega"."db_internals_logistics_tiers" ("id", "logistics_contract_id", "min_quantity", "max_quantity", "cost_per_set", "currency", "notes")
        VALUES 
        ('TIER-LYNX-TUR-1', 'LOG-2026-LYNX-TUR', 1, 5, 12000, 'EUR', 'Batch 1-5 sets standard road transport'),
        ('TIER-LYNX-TUR-2', 'LOG-2026-LYNX-TUR', 6, 15, 9500, 'EUR', 'Volume discount: 6-15 consolidated trailer'),
        ('TIER-LYNX-TUR-3', 'LOG-2026-LYNX-TUR', 16, NULL, 7800, 'EUR', 'Maximum volume discount: 16+ full convoy / bulk')
        ON CONFLICT ("id") DO NOTHING;
      `);

      // 2. Lynxeo -> Haizea Wind (Spain) - To Tower Manufacturer
      await db.execute(sql`
        INSERT INTO "03_entrega"."db_internals_logistics_contracts" 
        ("id", "supply_contract_id", "supplier_name", "logistics_provider", "incoterm", "delivery_destination_type", "destination_name", "origin_country", "destination_country", "transit_time_weeks", "currency", "status", "notes")
        VALUES 
        ('LOG-2026-LYNX-ESP', 'CTR-2027-LYNXEO-01', 'Lynxeo Internals GmbH', 'DSV Road', 'DAP', 'to_tower_manufacturer', 'Haizea Wind (Spain)', 'DE', 'ES', 1, 'EUR', 'active', 'Direct express trailer from Germany to Bilbao.')
        ON CONFLICT ("id") DO NOTHING;
      `);

      await db.execute(sql`
        INSERT INTO "03_entrega"."db_internals_logistics_tiers" ("id", "logistics_contract_id", "min_quantity", "max_quantity", "cost_per_set", "currency", "notes")
        VALUES 
        ('TIER-LYNX-ESP-1', 'LOG-2026-LYNX-ESP', 1, 5, 8500, 'EUR', '1-5 sets standard'),
        ('TIER-LYNX-ESP-2', 'LOG-2026-LYNX-ESP', 6, 15, 6900, 'EUR', '6-15 sets multi-truck'),
        ('TIER-LYNX-ESP-3', 'LOG-2026-LYNX-ESP', 16, NULL, 5400, 'EUR', '16+ sets consolidated fleet')
        ON CONFLICT ("id") DO NOTHING;
      `);

      // 3. Hailo Wind Systems -> Direct to Site (Anchor Cage, Bolts, MV Cable direct to wind farm)
      await db.execute(sql`
        INSERT INTO "03_entrega"."db_internals_logistics_contracts" 
        ("id", "supply_contract_id", "supplier_name", "logistics_provider", "incoterm", "delivery_destination_type", "destination_name", "origin_country", "destination_country", "transit_time_weeks", "currency", "status", "notes")
        VALUES 
        ('LOG-2026-HAILO-SITE', NULL, 'Hailo Wind Systems', 'Kuehne+Nagel Project Logistics', 'DAP', 'direct_to_site', 'Wind Farm Site Direct (EU)', 'DE', 'EU', 3, 'EUR', 'active', 'Direct-to-site deliveries for heavy components: Anchor Cage, Bolts, MV Cable.')
        ON CONFLICT ("id") DO NOTHING;
      `);

      await db.execute(sql`
        INSERT INTO "03_entrega"."db_internals_logistics_tiers" ("id", "logistics_contract_id", "min_quantity", "max_quantity", "cost_per_set", "currency", "notes")
        VALUES 
        ('TIER-HAILO-SITE-1', 'LOG-2026-HAILO-SITE', 1, 5, 14500, 'EUR', '1-5 turbines direct site access'),
        ('TIER-HAILO-SITE-2', 'LOG-2026-HAILO-SITE', 6, 15, 11200, 'EUR', '6-15 turbines staged site drop'),
        ('TIER-HAILO-SITE-3', 'LOG-2026-HAILO-SITE', 16, NULL, 8900, 'EUR', '16+ turbines full wind farm logistics')
        ON CONFLICT ("id") DO NOTHING;
      `);

      // 4. Nordex Internal Logistics for Anchor Cage
      await db.execute(sql`
        INSERT INTO "03_entrega"."db_internals_logistics_contracts" 
        ("id", "supply_contract_id", "supplier_name", "logistics_provider", "incoterm", "delivery_destination_type", "destination_name", "origin_country", "destination_country", "transit_time_weeks", "currency", "status", "notes")
        VALUES 
        ('LOG-2026-NDX-ANCHOR', NULL, 'Nordex SE Internal', 'Nordex Transport Hub', 'FCA', 'direct_to_site', 'Global Wind Farm Sites', 'ES', 'GLOBAL', 2, 'EUR', 'active', 'Nordex supplied anchor cage internal logistics transfer rate.')
        ON CONFLICT ("id") DO NOTHING;
      `);

      await db.execute(sql`
        INSERT INTO "03_entrega"."db_internals_logistics_tiers" ("id", "logistics_contract_id", "min_quantity", "max_quantity", "cost_per_set", "currency", "notes")
        VALUES 
        ('TIER-NDX-ANC-1', 'LOG-2026-NDX-ANCHOR', 1, 10, 4200, 'EUR', 'Standard internal handling fee'),
        ('TIER-NDX-ANC-2', 'LOG-2026-NDX-ANCHOR', 11, NULL, 3100, 'EUR', 'Batch handling fee >10 units')
        ON CONFLICT ("id") DO NOTHING;
      `);
    }

    // Seed/update Foreign Trade Customs (María Luisa)
    const checkTariffs = await db.execute(sql`SELECT count(*) as cnt FROM "03_entrega"."db_internals_tariffs"`);
    const tariffCount = Number((checkTariffs as any)?.[0]?.cnt || 0);
    if (tariffCount === 0) {
      console.log("Seeding Foreign Trade customs tariffs & antidumping rates...");
      await db.execute(sql`
        INSERT INTO "03_entrega"."db_internals_tariffs" 
        ("id", "origin_country", "destination_region", "tariff_rate", "antidumping_rate", "customs_fees_rate", "component_category", "commodity_code", "notes")
        VALUES 
        ('TRF-CN-EU', 'CN', 'DEU/DNK', 0.037, 0.12, 0.012, 'LV-Cables', '8544.49', 'María Luisa: CN electrical cables subject to 12% antidumping in EU.'),
        ('TRF-CN-ES', 'CN', 'ESP/PRT', 0.037, 0.12, 0.012, 'LV-Cables', '8544.49', 'María Luisa: CN electrical cables subject to 12% antidumping in Iberian peninsula.'),
        ('TRF-PL-EU', 'PL', 'DEU/DNK', 0.0, 0.0, 0.005, 'All', '8544.49', 'Intra-EU transit: 0% customs, nominal customs clearance admin fee.'),
        ('TRF-DE-TR', 'DE', 'TUR', 0.025, 0.0, 0.018, 'All', '7308.20', 'EU export to Turkey ATR certificate applicable.'),
        ('TRF-IN-EU', 'IN', 'ESP/PRT', 0.045, 0.08, 0.015, 'Tower Bolts', '7318.15', 'Indian steel bolting sets antidumping measure.')
        ON CONFLICT ("id") DO NOTHING;
      `);
    }

    // Migration: Pricing Architecture, Handling Fee, Landed Cost & Governance
    console.log("Applying Migration for Handling Fee, Landed Cost, Port of Destination & Governance...");
    await db.execute(sql`
      ALTER TABLE "03_entrega"."db_steel_contracts" ADD COLUMN IF NOT EXISTS "port_of_destination" text;
      ALTER TABLE "03_entrega"."db_steel_contracts" ADD COLUMN IF NOT EXISTS "handling_fee_rate" real DEFAULT 0.02;

      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "handling_fee_rate" real DEFAULT 0.02;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "handling_fee_amount" real DEFAULT 0;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "tower_transport_cost" real DEFAULT 0;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "destination_port" text;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "offered_incoterm" text DEFAULT 'EXW';
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "discount_terms" text;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "has_discount" boolean DEFAULT false;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "painting_system" text DEFAULT 'C4';
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "partial_scope_notes" text;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "tower_cost" real DEFAULT 0;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "total_landed_cost" real DEFAULT 0;

      ALTER TABLE "03_entrega"."db_conversion_projects" ADD COLUMN IF NOT EXISTS "handling_fee_rate" real DEFAULT 0.02;
      ALTER TABLE "03_entrega"."db_conversion_projects" ADD COLUMN IF NOT EXISTS "tower_transport_cost" real DEFAULT 0;
      ALTER TABLE "03_entrega"."db_conversion_projects" ADD COLUMN IF NOT EXISTS "destination_port" text;
      ALTER TABLE "03_entrega"."db_conversion_projects" ADD COLUMN IF NOT EXISTS "installation_country" text;
      ALTER TABLE "03_entrega"."db_conversion_projects" ADD COLUMN IF NOT EXISTS "painting_system" text DEFAULT 'C4';

      CREATE TABLE IF NOT EXISTS "03_entrega"."db_conversion_settings" (
        "key" text PRIMARY KEY NOT NULL,
        "value" text,
        "updated_at" timestamp with time zone DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "03_entrega"."db_contract_override_notifications" (
        "id" text PRIMARY KEY NOT NULL,
        "project_id" text NOT NULL,
        "project_name" text,
        "component_type" text NOT NULL,
        "original_contract_id" text,
        "overridden_contract_id" text NOT NULL,
        "status" text DEFAULT 'pending',
        "changed_by" text DEFAULT 'Conversion User',
        "reason" text,
        "created_at" timestamp with time zone DEFAULT now(),
        "reviewed_at" timestamp with time zone,
        "reviewed_by" text
      );

      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "conversion_contract" text DEFAULT 'SPOT';
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "steel_port_of_entry" text DEFAULT 'Rotterdam / Bilbao Port';
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "steel_exchange_rate" real DEFAULT 1.0;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "steel_logistic_cost" real DEFAULT 200.0;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "steel_incoterm" text DEFAULT 'FCA';
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "steel_handling_fee_rate" real DEFAULT 0.02;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "steel_anti_dumping" real DEFAULT 0.0;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "steel_tariff" text DEFAULT '0.0%';
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "steel_contracts" jsonb;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "flanges_contracts" jsonb;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "door_frames_contracts" jsonb;
      ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "internals_contracts" jsonb;
    `);

    console.log("Migration successful!");
  } catch (err) {
    console.error("Migration failed:", err);
  }
  process.exit(0);
}

run();
