import { drizzle } from "drizzle-orm/node-postgres";
import pkg from 'pg';
const { Pool } = pkg;
import * as dotenv from "dotenv";

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function run() {
  const client = await pool.connect();
  try {
    console.log("Applying unique constraint to towers...");
    await client.query(`ALTER TABLE "03_entrega"."db_internals_towers" ADD CONSTRAINT "db_internals_towers_model_unique" UNIQUE("model");`);
    console.log("Applying unique constraint to components...");
    await client.query(`ALTER TABLE "03_entrega"."db_internals_tower_components" ADD CONSTRAINT "db_internals_tower_components_tower_id_name_unique" UNIQUE("tower_id", "name");`);
    console.log("Constraints applied successfully.");
  } catch (err) {
    console.error("Error applying constraints:", err);
  } finally {
    client.release();
    process.exit(0);
  }
}
run();
