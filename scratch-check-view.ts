import { Client } from 'pg';

async function run() {
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  await client.connect();

  try {
    const res = await client.query(`
      SELECT table_type 
      FROM information_schema.tables 
      WHERE table_schema = '02_procesado' 
        AND table_name = 'db_master_schedule_cleaned';
    `);
    
    console.log("Table Type:", res.rows[0]?.table_type);

    if (res.rows[0]?.table_type === 'VIEW') {
      const viewDef = await client.query(`
        SELECT view_definition 
        FROM information_schema.views 
        WHERE table_schema = '02_procesado' 
          AND table_name = 'db_master_schedule_cleaned';
      `);
      console.log("View Definition:", viewDef.rows[0]?.view_definition);
    }
  } catch(e) {
    console.error("Error:", e.message);
  }

  await client.end();
}

run();
