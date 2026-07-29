const { Pool } = require('pg');
async function run() {
  const pool = new Pool({ connectionString: 'postgresql://admin_master:admin_master@localhost:5432/vega' });
  await pool.query('DROP TABLE IF EXISTS "03_entrega".db_flanges_contract_prices CASCADE;');
  await pool.query('DROP TABLE IF EXISTS "03_entrega".db_flanges_contract_manufacturers CASCADE;');
  await pool.query('DROP TABLE IF EXISTS "03_entrega".db_flanges_contract_grades CASCADE;');
  await pool.query('DROP TABLE IF EXISTS "03_entrega".db_flanges_contract_quotas CASCADE;');
  await pool.query('DROP TABLE IF EXISTS "03_entrega".db_flanges_contract_surcharges CASCADE;');
  await pool.query('DROP TABLE IF EXISTS "03_entrega".db_flanges_contract_history CASCADE;');
  await pool.query('DROP TABLE IF EXISTS "03_entrega".db_flanges_allocation_rules CASCADE;');
  await pool.query('DROP TABLE IF EXISTS "03_entrega".db_flanges_supplier_contacts CASCADE;');
  await pool.query('DROP TABLE IF EXISTS "03_entrega".db_flanges_suppliers CASCADE;');
  await pool.query('DROP TABLE IF EXISTS "03_entrega".db_flanges_contracts CASCADE;');
  console.log('Dropped flanges tables');
  process.exit(0);
}
run();
