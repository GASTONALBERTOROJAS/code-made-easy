import { Client } from 'pg';

async function run() {
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  await client.connect();

  try {
    // Fix Milestone column in 02_procesado
    console.log("Fixing Milestone column in 02_procesado...");
    await client.query(`
      UPDATE "02_procesado".db_master_schedule_cleaned
      SET "Milestone" = CASE 
        WHEN "Item_Code" = '04_3_0' THEN 'Exworks'
        WHEN "Item_Code" = '08_2_3' THEN 'Installation'
        ELSE 'Other'
      END;
    `);

    // Fix Milestone column in 03_entrega
    console.log("Fixing Milestone column in 03_entrega...");
    await client.query(`
      UPDATE "03_entrega".db_master_schedule
      SET "Milestone" = CASE 
        WHEN "Item_Code" = '04_3_0' THEN 'Exworks'
        WHEN "Item_Code" = '08_2_3' THEN 'Installation'
        ELSE 'Other'
      END;
    `);

    console.log("Successfully fixed Milestone column mappings in both schemas!");
  } catch(e) {
    console.error("Error:", e.message);
  }

  await client.end();
}

run();
