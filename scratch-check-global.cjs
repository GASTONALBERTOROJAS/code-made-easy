const { Pool } = require('pg');
require('dotenv').config();

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const res = await pool.query(`
      SELECT DISTINCT "Tower_Manufacturer", "Tower_Manufacturer_Country"
      FROM "03_entrega"."db_master_schedule"
      WHERE "Tower_Manufacturer_Region" = 'Global'
        AND "Tower_Manufacturer" IS NOT NULL;
    `);
    
    if (res.rows.length === 0) {
      console.log("No remaining Global cases!");
    } else {
      console.log("Remaining Global cases:");
      console.table(res.rows);
    }

  } catch (e) {
    console.error(e);
  } finally {
    pool.end();
  }
}
run();
