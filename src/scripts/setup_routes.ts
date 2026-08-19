import { Pool } from 'pg';
import dotenv from 'dotenv';
dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function main() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS "03_entrega".db_conversion_manufacturer_logistics_routes (
        id TEXT PRIMARY KEY,
        manufacturer_id TEXT NOT NULL,
        transport_method TEXT NOT NULL,
        distance_km REAL,
        max_length_bottom_m REAL,
        max_length_top_mm BIGINT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    console.log("Success");
  } catch (err) {
    console.error(err);
  } finally {
    client.release();
    pool.end();
  }
}
main();
