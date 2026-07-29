import { Client } from 'pg';

async function run() {
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  await client.connect();

  try {
    const res = await client.query(`
      SELECT DISTINCT "Item_Code"
      FROM "01_ingesta".db_sql_masterschedule
      WHERE "Item_Code" IN ('04_3_0', '05_1_0', '08_2_3')
      ORDER BY "Item_Code";
    `);
    
    console.log("Item_Codes in 01_ingesta:");
    console.table(res.rows);
  } catch(e) {
    console.error("Error:", e.message);
  }

  await client.end();
}

run();
