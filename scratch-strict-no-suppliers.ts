import { Client } from 'pg';

async function run() {
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  await client.connect();

  try {
    const res = await client.query(`
      WITH ProjectManufacturers AS (
        SELECT 
          "Project_Name",
          SUM(CASE WHEN "Tower_Manufacturer" IS NOT NULL AND "Tower_Manufacturer" NOT IN ('', '-', 'Unknown') THEN 1 ELSE 0 END) as valid_mfr_rows,
          COUNT(*) as total_rows
        FROM "03_entrega".db_master_schedule
        GROUP BY "Project_Name"
      )
      SELECT * 
      FROM ProjectManufacturers 
      WHERE valid_mfr_rows = 0;
    `);
    
    console.log(`Projects with absolutely NO valid supplier across ALL their rows: ${res.rows.length}`);
    if (res.rows.length > 0) {
      console.table(res.rows.slice(0, 15));
    }
  } catch(e) {
    console.error("Error:", e.message);
  }

  await client.end();
}

run();
