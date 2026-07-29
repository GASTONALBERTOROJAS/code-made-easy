import { Client } from 'pg';

async function run() {
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  await client.connect();

  try {
    const res = await client.query(`
      SELECT DISTINCT "Item_Code", "Milestone"
      FROM "02_procesado".db_master_schedule_cleaned
      ORDER BY "Item_Code";
    `);
    
    console.log("Distinct Item_Codes currently existing in 02_procesado:");
    console.table(res.rows);
  } catch(e) {
    console.error("Error:", e.message);
  }

  await client.end();
}

run();
