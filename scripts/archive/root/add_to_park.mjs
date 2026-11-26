import { Pool } from 'pg';
import dotenv from 'dotenv';
dotenv.config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function addColumn() {
  try {
    await pool.query('ALTER TABLE "03_entrega"."db_internals_component_catalog" ADD COLUMN "is_to_park" boolean DEFAULT false;');
    console.log("Column added.");
  } catch (err) {
    console.error("Error:", err);
  }
  pool.end();
}
addColumn();
