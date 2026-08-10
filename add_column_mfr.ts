import { db } from "./src/db/index.js";
import { sql } from "drizzle-orm";

async function main() {
  try {
    await db.execute(sql`ALTER TABLE "03_entrega"."db_internals_contract_manufacturers" ADD COLUMN IF NOT EXISTS "region" text;`);
    await db.execute(sql`ALTER TABLE "03_entrega"."db_internals_contract_manufacturers" ADD COLUMN IF NOT EXISTS "manufacturer_name" text;`);
    await db.execute(sql`ALTER TABLE "03_entrega"."db_internals_contract_manufacturers" ADD COLUMN IF NOT EXISTS "incoterms" text;`);
    await db.execute(sql`ALTER TABLE "03_entrega"."db_internals_contract_manufacturers" ADD COLUMN IF NOT EXISTS "freight_costs" text;`);
    await db.execute(sql`ALTER TABLE "03_entrega"."db_internals_contract_manufacturers" ADD COLUMN IF NOT EXISTS "moq" bigint;`);
    await db.execute(sql`ALTER TABLE "03_entrega"."db_internals_contract_manufacturers" ADD COLUMN IF NOT EXISTS "route_type" text;`);
    await db.execute(sql`ALTER TABLE "03_entrega"."db_internals_contract_manufacturers" ADD COLUMN IF NOT EXISTS "transit_time_weeks" bigint;`);
    
    console.log("Columnas agregadas exitosamente a db_internals_contract_manufacturers.");
  } catch (err: any) {
    console.error("Error agregando columnas:", err.message);
  }
  process.exit(0);
}
main();
