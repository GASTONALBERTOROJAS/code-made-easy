import { db } from "./src/db/index.js";
import { sql } from "drizzle-orm";

async function main() {
  try {
    await db.execute(sql`ALTER TABLE "03_entrega"."db_internals_contract_prices" ADD COLUMN IF NOT EXISTS "component_name" text;`);
    await db.execute(sql`ALTER TABLE "03_entrega"."db_internals_contract_prices" ADD COLUMN IF NOT EXISTS "type" text;`);
    await db.execute(sql`ALTER TABLE "03_entrega"."db_internals_contract_prices" ADD COLUMN IF NOT EXISTS "currency" text;`);
    await db.execute(sql`ALTER TABLE "03_entrega"."db_internals_contract_prices" ADD COLUMN IF NOT EXISTS "amount" bigint;`);
    await db.execute(sql`ALTER TABLE "03_entrega"."db_internals_contract_prices" ADD COLUMN IF NOT EXISTS "conditions" text;`);
    await db.execute(sql`ALTER TABLE "03_entrega"."db_internals_contract_prices" ADD COLUMN IF NOT EXISTS "incoterm" text;`);
    console.log("Columnas agregadas exitosamente.");
  } catch (err: any) {
    console.error("Error agregando columnas:", err.message);
  }
  process.exit(0);
}
main();
