import { Pool } from 'pg';
import * as dotenv from 'dotenv';
dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function main() {
  await pool.query('DROP TABLE IF EXISTS "03_entrega".db_internals_allocation_rules CASCADE;');
  await pool.query(`
    CREATE TABLE "03_entrega".db_internals_allocation_rules (
      id text PRIMARY KEY,
      tower_manufacturer_id text,
      contract_id text REFERENCES "03_entrega".db_internals_contracts(id) ON DELETE CASCADE,
      percentage bigint
    );
  `);
  console.log("Table recreated successfully in 03_entrega schema.");
  process.exit(0);
}
main();
