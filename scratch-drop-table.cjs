require('dotenv').config();
const { Client } = require('pg');

const client = new Client({
  connectionString: process.env.DATABASE_URL
});

async function dropTable() {
  await client.connect();
  try {
    await client.query('DROP TABLE IF EXISTS "03_entrega"."db_flanges_contract_prices" CASCADE');
    console.log("Table dropped successfully");
  } catch (err) {
    console.error("Error dropping table:", err);
  } finally {
    await client.end();
  }
}

dropTable();
