const { Pool } = require('pg');
require('dotenv').config();

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    console.log("Adding column to 02_procesado...");
    await pool.query('ALTER TABLE "02_procesado"."db_master_schedule_cleaned" ADD COLUMN IF NOT EXISTS "Tower_Manufacturer_Region" TEXT;');
    
    console.log("Adding column to 03_entrega...");
    await pool.query('ALTER TABLE "03_entrega"."db_master_schedule" ADD COLUMN IF NOT EXISTS "Tower_Manufacturer_Region" TEXT;');

    console.log("Populating regions in 02_procesado...");
    const mapping = `
      UPDATE "02_procesado"."db_master_schedule_cleaned"
      SET "Tower_Manufacturer_Region" = CASE
        WHEN "Tower_Manufacturer_Country" IN ('Germany', 'Spain', 'Denmark', 'Portugal', 'Italy', 'Greece', 'Poland', 'Czech Rep', 'Turkey') THEN 'Europe'
        WHEN "Tower_Manufacturer_Country" IN ('China', 'Vietnam', 'Indonesia') THEN 'Asia'
        WHEN "Tower_Manufacturer_Country" IN ('USA', 'Canada') THEN 'North America'
        WHEN "Tower_Manufacturer_Country" IN ('Argentina') THEN 'LATAM'
        ELSE 'Global'
      END
      WHERE "Tower_Manufacturer" IS NOT NULL;
    `;
    await pool.query(mapping);

    console.log("Populating regions in 03_entrega...");
    const mapping2 = `
      UPDATE "03_entrega"."db_master_schedule"
      SET "Tower_Manufacturer_Region" = CASE
        WHEN "Tower_Manufacturer_Country" IN ('Germany', 'Spain', 'Denmark', 'Portugal', 'Italy', 'Greece', 'Poland', 'Czech Rep', 'Turkey') THEN 'Europe'
        WHEN "Tower_Manufacturer_Country" IN ('China', 'Vietnam', 'Indonesia') THEN 'Asia'
        WHEN "Tower_Manufacturer_Country" IN ('USA', 'Canada') THEN 'North America'
        WHEN "Tower_Manufacturer_Country" IN ('Argentina') THEN 'LATAM'
        ELSE 'Global'
      END
      WHERE "Tower_Manufacturer" IS NOT NULL;
    `;
    await pool.query(mapping2);

    console.log("Done!");
  } catch (e) {
    console.error(e);
  } finally {
    pool.end();
  }
}
run();
