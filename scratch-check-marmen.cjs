const { Pool } = require('pg');
require('dotenv').config();

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const res = await pool.query(`
      SELECT "Tower_Manufacturer", "Tower_Manufacturer_Country", "Tower_Manufacturer_Region"
      FROM "03_entrega"."db_master_schedule"
      WHERE "Tower_Manufacturer" = 'Marmen_USA'
      LIMIT 5;
    `);
    
    console.log("Rows with Marmen_USA:");
    console.table(res.rows);

  } catch (e) {
    console.error(e);
  } finally {
    pool.end();
  }
}
run();
