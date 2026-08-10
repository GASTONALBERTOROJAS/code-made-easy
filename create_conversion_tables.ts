import { db } from "./src/db/index.js";
import { sql } from "drizzle-orm";

async function main() {
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_conversion_manufacturers" (
        "id" text PRIMARY KEY,
        "name" text,
        "region" text,
        "country" text,
        "email" text,
        "active" boolean DEFAULT true,
        "created_at" date DEFAULT now()
      );
    `);
    
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_conversion_rfqs" (
        "id" text PRIMARY KEY,
        "project" text,
        "manufacturer_id" text REFERENCES "03_entrega"."db_conversion_manufacturers"("id") ON DELETE SET NULL,
        "status" text DEFAULT 'Pendiente',
        "capable" boolean,
        "date" date DEFAULT now(),
        "rejection_reason" text,
        "model" text,
        "qty" bigint,
        "steel_tonnage" bigint,
        "flanges_tonnage" bigint,
        "steel_provider" text,
        "steel_contract" text,
        "logistics_cost_ladder" bigint,
        "logistics_cost_platform" bigint,
        "logistics_cost_lift" bigint,
        "created_at" date DEFAULT now()
      );
    `);

    console.log("Tablas de Conversion creadas exitosamente.");
  } catch (err: any) {
    console.error("Error creando tablas:", err.message);
  }
  process.exit(0);
}
main();
