const { Pool } = require('pg');
require('dotenv').config();

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    console.log("Deleting Installation milestones from 02_procesado...");
    const res1 = await pool.query(`
      DELETE FROM "02_procesado"."db_master_schedule_cleaned"
      WHERE "Milestone" = 'Installation';
    `);
    console.log(`Deleted ${res1.rowCount} rows from 02_procesado.`);

    console.log("Deleting Installation milestones from 03_entrega...");
    const res2 = await pool.query(`
      DELETE FROM "03_entrega"."db_master_schedule"
      WHERE "Milestone" = 'Installation';
    `);
    console.log(`Deleted ${res2.rowCount} rows from 03_entrega.`);

  } catch (e) {
    console.error(e);
  } finally {
    pool.end();
  }
}
run();
