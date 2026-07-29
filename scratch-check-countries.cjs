const { Pool } = require('pg');
require('dotenv').config();

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const res = await pool.query('SELECT DISTINCT "Tower_Manufacturer_Country" FROM "03_entrega"."db_master_schedule" WHERE "Tower_Manufacturer" IS NOT NULL');
  console.log(res.rows);
  pool.end();
}
run();
