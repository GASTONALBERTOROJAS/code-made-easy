const { Pool } = require('pg');
require('dotenv').config();

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const res = await pool.query(`
      SELECT "Milestone", COUNT(*) as count
      FROM "03_entrega"."db_master_schedule"
      WHERE "Tower_Manufacturer" IS NULL 
         OR "Tower_Manufacturer_Country" IS NULL
      GROUP BY "Milestone";
    `);
    
    console.log("Distribution of Milestones where Tower_Manufacturer or Country is NULL:");
    console.table(res.rows);

  } catch (e) {
    console.error(e);
  } finally {
    pool.end();
  }
}
run();
