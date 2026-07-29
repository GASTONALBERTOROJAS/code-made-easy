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
        "Version_ID",
        "Item_Code",
        "Factory",
        "Number_of_Items",
        "MS_Date",
        "Order_Intake_Date"
      FROM "01_ingesta"."db_sql_masterschedule"
      WHERE "Project_Name" ILIKE '%MacIntyre%'
      ORDER BY "Version_ID" DESC, "Item_Code" ASC
      LIMIT 20;
    `);
    console.table(res.rows);
  } catch(e) {
    console.error("Error:", e.message);
  }

  await client.end();
}

run();
