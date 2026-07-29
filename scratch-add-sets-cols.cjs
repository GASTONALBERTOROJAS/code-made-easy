require("dotenv").config();
const { Client } = require("pg");
const client = new Client({ connectionString: process.env.DATABASE_URL });

async function run() {
  await client.connect();
  try {
    await client.query(`ALTER TABLE "03_entrega"."db_flanges_contracts" ADD COLUMN "target_volume_sets" bigint DEFAULT 0;`);
    console.log("Added target_volume_sets");
  } catch (e) { console.log(e.message); }
  try {
    await client.query(`ALTER TABLE "03_entrega"."db_flanges_contracts" ADD COLUMN "consumed_volume_sets" bigint DEFAULT 0;`);
    console.log("Added consumed_volume_sets");
  } catch (e) { console.log(e.message); }
  await client.end();
}
run();
