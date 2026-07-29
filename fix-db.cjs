const { Client } = require('pg');
async function up() {
  const c = new Client({ connectionString: 'postgresql://admin_master:admin_master@localhost:5432/vega' });
  await c.connect();
  await c.query(`UPDATE "03_entrega"."db_steel_contracts" SET target_volume_t = 50000 WHERE contract_name = 'Shagang-2026-01'`);
  await c.end();
}
up();
