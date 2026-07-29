import { Client } from 'pg';

async function run() {
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  await client.connect();

  try {
    const res = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = '02_procesado'
    `);
    
    console.log("Tables in 02_procesado:", res.rows.map(r => r.table_name));
    
    for (const r of res.rows) {
      const checkRes = await client.query(`
          SELECT * FROM "02_procesado"."${r.table_name}" 
          WHERE CAST(row(t.*) AS text) ILIKE '%MacIntyre%'
          LIMIT 10
        `.replace('t.*', `"${r.table_name}".*`));
      
      if (checkRes.rows.length > 0) {
        console.log(`\nTable ${r.table_name} has MacIntyre rows!`);
        console.table(checkRes.rows);
      }
    }
  } catch(e) {
    console.error("Error:", e.message);
  }

  await client.end();
}

run();
