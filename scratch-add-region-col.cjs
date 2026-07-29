const { Pool } = require('pg');
require('dotenv').config();

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await pool.query('ALTER TABLE "03_entrega"."db_master_schedule" ADD COLUMN IF NOT EXISTS "Tower_Manufacturer_Region" TEXT;');
    console.log("Column added successfully!");
  } catch (e) {
    console.error(e);
  } finally {
    pool.end();
  }
}
run();
