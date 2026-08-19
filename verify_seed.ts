import { db } from "./src/db";
import { sql } from "drizzle-orm";

async function run() {
  const rows = await db.execute(sql`
    SELECT manufacturer_id, sections_per_year, max_diameter_m, can_weld_s355_plus, max_thickness_h1500
    FROM "03_entrega"."db_conversion_manufacturer_capacity"
    ORDER BY manufacturer_id
  `);
  console.log(`Total rows: ${rows.rows.length}`);
  rows.rows.forEach(r => console.log(JSON.stringify(r)));
  process.exit(0);
}
run().catch(e => { console.error(e); process.exit(1); });
