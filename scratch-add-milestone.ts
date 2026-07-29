import { Client } from 'pg';

async function run() {
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  await client.connect();

  try {
    // 1. Add column to 02_procesado
    console.log("Adding Milestone column to 02_procesado...");
    await client.query(`ALTER TABLE "02_procesado".db_master_schedule_cleaned ADD COLUMN IF NOT EXISTS "Milestone" TEXT;`);
    
    await client.query(`
      UPDATE "02_procesado".db_master_schedule_cleaned
      SET "Milestone" = CASE 
        WHEN "Item_Code" = '05_1_0' THEN 'Exworks'
        WHEN "Item_Code" = '08_2_3' THEN 'Installation'
        ELSE 'Other'
      END;
    `);

    // 2. Add column to 03_entrega
    console.log("Adding Milestone column to 03_entrega...");
    await client.query(`ALTER TABLE "03_entrega".db_master_schedule ADD COLUMN IF NOT EXISTS "Milestone" TEXT;`);
    
    await client.query(`
      UPDATE "03_entrega".db_master_schedule
      SET "Milestone" = CASE 
        WHEN "Item_Code" = '05_1_0' THEN 'Exworks'
        WHEN "Item_Code" = '08_2_3' THEN 'Installation'
        ELSE 'Other'
      END;
    `);

    console.log("Successfully added and populated Milestone column in both schemas!");
  } catch(e) {
    console.error("Error:", e.message);
  }

  await client.end();
}

run();
