const { Client } = require('pg');

async function check() {
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  try {
    await client.connect();
    const res = await client.query('SELECT * FROM "03_entrega".db_master_schedule LIMIT 1');
    console.log("Columns:", res.fields.map(f => f.name));
  } catch (err) {
    console.error("Error:", err);
  } finally {
    await client.end();
  }
}

check();
