const { Pool } = require('pg');
require('dotenv').config();

async function run() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const columns = [
      '"MS_Index"', '"Offer_ID"', '"Project_Key"', '"Project_ID"', '"Sales_Division"',
      '"Country"', '"Project_Name"', '"WTG_Total"', '"Project_Status"', '"OP_Nacelle_ID"',
      '"OP_Tower_ID"', '"Nacelle"', '"Hz"', '"Wind_class"', '"Climate"', '"Trafo"',
      '"Full Tower"', '"Tower_Manufacturer"', '"Tower_Manufacturer_Region"', '"Tower_Manufacturer_Country"',
      '"Platform_ID"', '"Rotor"', '"Rated_Power"', '"Frequency"', '"Tower"',
      '"Order_Intake_Date"', '"AC_Installation_Start"', '"Inst_Hybrid_Tower"',
      '"Installation_Start_Date"', '"Subst_Compl_Date"', '"Order_Intake_Value"',
      '"Currency"', '"Sales_Phase"', '"Item_Code"', '"Changed_by"', '"Last_Change_Date"',
      '"Version_ID"', '"Milestone"'
    ].join(', ');

    console.log("Reordering columns in 02_procesado...");
    await pool.query(`
      CREATE TABLE "02_procesado"."db_master_schedule_cleaned_new" AS
      SELECT ${columns} FROM "02_procesado"."db_master_schedule_cleaned";
      
      DROP TABLE "02_procesado"."db_master_schedule_cleaned";
      ALTER TABLE "02_procesado"."db_master_schedule_cleaned_new" RENAME TO "db_master_schedule_cleaned";
    `);

    console.log("Reordering columns in 03_entrega...");
    await pool.query(`
      CREATE TABLE "03_entrega"."db_master_schedule_new" AS
      SELECT ${columns} FROM "03_entrega"."db_master_schedule";
      
      DROP TABLE "03_entrega"."db_master_schedule" CASCADE;
      ALTER TABLE "03_entrega"."db_master_schedule_new" RENAME TO "db_master_schedule";
    `);

    console.log("Done reordering!");
  } catch (e) {
    console.error(e);
  } finally {
    pool.end();
  }
}
run();
