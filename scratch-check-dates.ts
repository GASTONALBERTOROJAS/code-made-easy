import { Client } from 'pg';

async function run() {
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  await client.connect();

  try {
    const res = await client.query(`
      SELECT DISTINCT 
        "Tower_Manufacturer" as "Factory",
        "Order_Intake_Date",
        "AC_Installation_Start",
        "Installation_Start_Date",
        "Subst_Compl_Date",
        "Last_Change_Date"
      FROM "02_procesado".db_master_schedule_cleaned
      WHERE "Project_Name" = 'MacIntyre'
      AND "Version_ID" = 'MS_2026-07_Final'
      AND "Item_Code" = '04_3_0'
    `);
    
    console.table(res.rows);
  } catch(e) {
    console.error("Error:", e.message);
  }

  await client.end();
}

run();
