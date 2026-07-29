const { Pool } = require('pg');
require('dotenv').config();

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    console.log("Fixing Marmen_USA in 02_procesado...");
    const res1 = await pool.query(`
      UPDATE "02_procesado"."db_master_schedule_cleaned"
      SET "Tower_Manufacturer" = 'Marmen',
          "Tower_Manufacturer_Country" = 'USA',
          "Tower_Manufacturer_Region" = 'North America'
      WHERE "Tower_Manufacturer" = 'Marmen_USA';
    `);
    console.log(`Updated ${res1.rowCount} rows in 02_procesado.`);

    console.log("Fixing Marmen_USA in 03_entrega...");
    const res2 = await pool.query(`
      UPDATE "03_entrega"."db_master_schedule"
      SET "Tower_Manufacturer" = 'Marmen',
          "Tower_Manufacturer_Country" = 'USA',
          "Tower_Manufacturer_Region" = 'North America'
      WHERE "Tower_Manufacturer" = 'Marmen_USA';
    `);
    console.log(`Updated ${res2.rowCount} rows in 03_entrega.`);

  } catch (e) {
    console.error(e);
  } finally {
    pool.end();
  }
}
run();
