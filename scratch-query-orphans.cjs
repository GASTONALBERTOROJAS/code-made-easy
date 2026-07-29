const { Client } = require('pg');
const client = new Client({connectionString: 'postgresql://admin_master:admin_master@localhost:5432/vega'});
client.connect().then(() => {
  client.query(`SELECT DISTINCT "Full Tower" FROM "03_entrega".db_master_schedule WHERE "Full Tower" ILIKE '%TS78%' OR "Full Tower" ILIKE '%TS140%' OR "Full Tower" ILIKE '%TS142%' OR "Full Tower" ILIKE '%TCS%'`)
    .then(res => { console.log(res.rows.map(r => r['Full Tower'])); client.end(); })
    .catch(err => { console.error(err); client.end(); });
});
