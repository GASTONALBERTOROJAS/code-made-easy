import { Client } from 'pg';

async function run() {
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  await client.connect();
  
  console.log("--- Querying 03_entrega.db_master_schedule for MacIntyre ---");
  try {
    const res = await client.query(`
      SELECT "MS_Index", "Project_Name", "Project_Status", "Order_Intake_Date" 
      FROM "03_entrega".db_master_schedule 
      WHERE "Project_Name" ILIKE '%MacIntyre%'
      ORDER BY "MS_Index" DESC
    `);
    console.table(res.rows);
  } catch(e) {
    console.error("Error on 03_entrega:", e.message);
  }

  console.log("\n--- Querying 01_ingesta tables for MacIntyre ---");
  try {
    const tablesRes = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = '01_ingesta'
    `);
    
    for (const row of tablesRes.rows) {
      const tableName = row.table_name;
      try {
        const checkRes = await client.query(`
          SELECT * FROM "01_ingesta"."${tableName}" 
          WHERE CAST(row(t.*) AS text) ILIKE '%MacIntyre%'
          LIMIT 5
        `.replace('t.*', `"${tableName}".*`));
        
        if (checkRes.rows.length > 0) {
          console.log(`\nFound MacIntyre in 01_ingesta."${tableName}":`);
          console.table(checkRes.rows);
        }
      } catch(innerE) {
        // Ignore if error querying
      }
    }
  } catch(e) {
    console.error("Error on 01_ingesta:", e.message);
  }

  await client.end();
}

run();
