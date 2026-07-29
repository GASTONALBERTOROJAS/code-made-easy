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
        COUNT(DISTINCT "Order_Intake_Date") as num_oi_dates,
        COUNT(DISTINCT "AC_Installation_Start") as num_ac_dates,
        COUNT(DISTINCT "Installation_Start_Date") as num_inst_dates,
        COUNT(*) as total_rows_for_project
      FROM "02_procesado".db_master_schedule_cleaned
      WHERE "Version_ID" = 'MS_2026-07_Final'
      AND "Item_Code" = '04_3_0'
      GROUP BY "Project_Name"
    `);
    
    let projectsWithMultipleDates = 0;
    let projectsWithSingleDate = 0;

    for (const row of res.rows) {
      if (row.num_oi_dates > 1 || row.num_ac_dates > 1 || row.num_inst_dates > 1) {
        projectsWithMultipleDates++;
      } else {
        projectsWithSingleDate++;
      }
    }

    console.log(`\nAnalysis for Version MS_2026-07_Final, Item 04_3_0`);
    console.log(`Total Projects: ${res.rows.length}`);
    console.log(`Projects with a SINGLE date for all turbines: ${projectsWithSingleDate}`);
    console.log(`Projects with MULTIPLE dates (staggered): ${projectsWithMultipleDates}`);

    if (projectsWithMultipleDates > 0) {
      console.log(`\nHere are some projects that HAVE staggered/multiple dates:`);
      const multiple = res.rows.filter(r => r.num_oi_dates > 1 || r.num_ac_dates > 1 || r.num_inst_dates > 1).slice(0, 10);
      console.table(multiple);
    }
  } catch(e) {
    console.error("Error:", e.message);
  }

  await client.end();
}

run();
