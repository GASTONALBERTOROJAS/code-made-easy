const { Client } = require("pg");
require("dotenv").config();
const sql = `
ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "manufacturer_name" text;
ALTER TABLE "03_entrega"."db_conversion_rfqs" ALTER COLUMN "logistics_cost_ladder" SET DEFAULT 0;
ALTER TABLE "03_entrega"."db_conversion_rfqs" ALTER COLUMN "logistics_cost_platform" SET DEFAULT 0;
ALTER TABLE "03_entrega"."db_conversion_rfqs" ALTER COLUMN "logistics_cost_lift" SET DEFAULT 0;
CREATE TABLE IF NOT EXISTS "03_entrega"."db_conversion_rfq_bom_items" ("id" text PRIMARY KEY NOT NULL,"rfq_id" text NOT NULL REFERENCES "03_entrega"."db_conversion_rfqs"("id") ON DELETE CASCADE,"name" text NOT NULL,"type" text NOT NULL,"qty" real,"unit_price" real DEFAULT 0,"total_price" real DEFAULT 0,"currency" text DEFAULT 'EUR',"sort_order" bigint DEFAULT 0);
CREATE TABLE IF NOT EXISTS "03_entrega"."db_conversion_rfq_conversion_items" ("id" text PRIMARY KEY NOT NULL,"rfq_id" text NOT NULL REFERENCES "03_entrega"."db_conversion_rfqs"("id") ON DELETE CASCADE,"name" text NOT NULL,"cost" real DEFAULT 0,"sort_order" bigint DEFAULT 0);
`;
async function main() {
  const c = new Client({ connectionString: process.env.DATABASE_URL || "postgresql://admin_master:admin_master@localhost:5432/vega" });
  await c.connect();
  try { await c.query(sql); console.log("Migration OK"); }
  catch(e) { console.error("Error:", e.message); process.exit(1); }
  finally { await c.end(); }
}
main();
