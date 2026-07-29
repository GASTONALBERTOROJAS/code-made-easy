import { Client } from 'pg';

async function run() {
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  await client.connect();

  try {
    const res = await client.query(`
      SELECT 
        "Project_Name",
        "Project_Status",
        "Tower_Manufacturer",
        "Item_Code",
        COUNT(*) as count
      FROM "03_entrega".db_master_schedule
      WHERE "Tower_Manufacturer" IS NULL 
         OR "Tower_Manufacturer" = '' 
         OR "Tower_Manufacturer" = '-'
         OR "Tower_Manufacturer" = 'Unknown'
      GROUP BY "Project_Name", "Project_Status", "Tower_Manufacturer", "Item_Code"
      ORDER BY count DESC
      LIMIT 15;
    `);
    
    console.log("Sample of projects with NO supplier (Tower_Manufacturer is null or empty):");
    console.table(res.rows);
  } catch(e) {
    console.error("Error:", e.message);
  }

  await client.end();
}

run();
