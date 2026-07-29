const { Pool } = require('pg');

async function check() {
  const pool = new Pool({ connectionString: 'postgresql://admin_master:admin_master@localhost:5432/vega' });
  try {
    const res = await pool.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_schema = '03_entrega' 
      AND table_name = 'db_master_schedule'
    `);
    console.log(res.rows);
  } catch (e) {
    console.error("DB Error:", e.message);
  } finally {
    pool.end();
  }
}
check();
