import { db } from "./src/db";
import { sql } from "drizzle-orm";

async function run() {
  console.log("Updating db_conversion_manufacturer_capacity table...");

  try {
    // Add missing columns if they don't exist
    await db.execute(sql`
      ALTER TABLE "03_entrega"."db_conversion_manufacturer_capacity"
      ADD COLUMN IF NOT EXISTS "sections_per_week" INTEGER,
      ADD COLUMN IF NOT EXISTS "road_max_weight_ton" INTEGER,
      ADD COLUMN IF NOT EXISTS "road_max_diameter_mm" INTEGER,
      ADD COLUMN IF NOT EXISTS "road_max_length_m" REAL,
      ADD COLUMN IF NOT EXISTS "transport_to_port" TEXT,
      ADD COLUMN IF NOT EXISTS "distance_to_port_km" REAL,
      ADD COLUMN IF NOT EXISTS "max_transport_length_bottom_m" REAL,
      ADD COLUMN IF NOT EXISTS "max_transport_length_top_mm" INTEGER,
      ADD COLUMN IF NOT EXISTS "cutting_tables_qty" INTEGER,
      ADD COLUMN IF NOT EXISTS "plasma_cutting_range_mm" INTEGER,
      ADD COLUMN IF NOT EXISTS "bending_machines_qty" INTEGER,
      ADD COLUMN IF NOT EXISTS "blasting_cabins_qty" INTEGER,
      ADD COLUMN IF NOT EXISTS "painting_cabins_qty" INTEGER;
    `);

    console.log("Database schema updated successfully.");
  } catch (error) {
    console.error("Error updating schema:", error);
  }

  process.exit(0);
}

run().catch(e => { console.error("FATAL:", e); process.exit(1); });
