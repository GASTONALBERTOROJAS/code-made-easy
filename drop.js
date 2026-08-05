import { Pool } from 'pg';
import * as dotenv from 'dotenv';
dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function main() {
  await pool.query('DROP TABLE IF EXISTS db_internals_allocation_rules CASCADE;');
  console.log("Table dropped successfully.");
  process.exit(0);
}
main();
