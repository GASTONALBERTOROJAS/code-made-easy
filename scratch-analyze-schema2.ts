import { Client } from 'pg';

async function run() {
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  await client.connect();

  console.log("--- Tables in 02_procesado ---");
  try {
    const res = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = '02_procesado'
    `);
    
    if (res.rows.length === 0) {
      console.log("No tables found in 02_procesado");
    }

    for (const row of res.rows) {
      const tableName = row.table_name;
      console.log(`\n--- Querying 02_procesado."${tableName}" for MacIntyre ---`);
      try {
        const checkRes = await client.query(`
          SELECT * FROM "02_procesado"."${tableName}" 
          WHERE CAST(row(t.*) AS text) ILIKE '%MacIntyre%'
          LIMIT 20
        `.replace('t.*', `"${tableName}".*`));
        
        if (checkRes.rows.length > 0) {
          console.table(checkRes.rows);
        } else {
          console.log("No records found for MacIntyre in this table.");
        }
      } catch(innerE) {
        console.error(`Error querying ${tableName}:`, innerE.message);
      }
    }
  } catch(e) {
    console.error("Error:", e.message);
  }

  await client.end();
}

run();
