const { Pool } = require('pg');
require('dotenv').config();

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const res = await pool.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_schema = '03_entrega' 
        AND table_name = 'db_master_schedule' 
      ORDER BY ordinal_position;
    `);
    
    const cols = res.rows.map(r => r.column_name);
    
    // We want to insert 'Tower_Manufacturer_Region' just before 'Tower_Manufacturer_Country'
    const newOrder = [];
    for (const c of cols) {
      if (c === 'Tower_Manufacturer_Region') continue; // skip it
      if (c === 'Tower_Manufacturer_Country') {
        newOrder.push('Tower_Manufacturer_Region');
      }
      newOrder.push(c);
    }
    
    const columns = newOrder.map(c => `"${c}"`).join(', ');

    console.log("Reordering columns in 03_entrega...");
    await pool.query(`
      CREATE TABLE "03_entrega"."db_master_schedule_new" AS
      SELECT ${columns} FROM "03_entrega"."db_master_schedule";
      
      DROP TABLE "03_entrega"."db_master_schedule" CASCADE;
      ALTER TABLE "03_entrega"."db_master_schedule_new" RENAME TO "db_master_schedule";
    `);

    console.log("Done reordering!");
  } catch (e) {
    console.error(e);
  } finally {
    pool.end();
  }
}
run();
