import { db } from "./src/db/index.js";
import { sql } from "drizzle-orm";

async function main() {
  try {
    const res = await db.execute(sql`SELECT column_name FROM information_schema.columns WHERE table_schema = '03_entrega' AND table_name = 'db_internals_contract_prices';`);
    console.log("Columns:", res.rows.map(r => r.column_name));
  } catch (err: any) {
    console.error("Error:", err.message);
  }
  process.exit(0);
}
main();
