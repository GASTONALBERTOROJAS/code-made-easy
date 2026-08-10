import { db } from "./src/db/index.js";
import { sql } from "drizzle-orm";

async function main() {
  try {
    console.log("Creating db_conversion_projects table...");
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_conversion_projects" (
        "id" text PRIMARY KEY,
        "project_name" text,
        "tower_model" text,
        "location" text,
        "qty_towers" bigint,
        "steel_required_t" bigint,
        "flanges_required_sets" bigint,
        "internals_required_sets" bigint,
        "steel_status" text,
        "flanges_status" text,
        "internals_status" text,
        "last_sync_at" timestamp with time zone DEFAULT now()
      );
    `);

    console.log("Creating db_conversion_project_assignments table...");
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_conversion_project_assignments" (
        "id" text PRIMARY KEY,
        "conversion_project_id" text REFERENCES "03_entrega"."db_conversion_projects"("id") ON DELETE CASCADE,
        "module_type" text,
        "supplier_name" text,
        "contract_id" text,
        "assigned_qty" bigint
      );
    `);

    console.log("Successfully created conversion tables.");
  } catch (error) {
    console.error("Failed to create tables:", error);
  }
  process.exit(0);
}
main();
