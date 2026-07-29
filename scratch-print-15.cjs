const { Client } = require('pg');
const xlsx = require('xlsx');

function extractBaseTS(name) {
  name = name.toUpperCase();
  const tsMatch = name.match(/TS\d+/); 
  return tsMatch ? tsMatch[0] : null;
}

async function run() {
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Compared.xlsx';
  const wb = xlsx.readFile(inputFile);
  const wsNoMatches = wb.Sheets['No Matches'];
  const data = xlsx.utils.sheet_to_json(wsNoMatches);
  
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  try {
    await client.connect();
    
    const res = await client.query('SELECT DISTINCT "Full Tower" FROM "03_entrega".db_master_schedule WHERE "Full Tower" IS NOT NULL');
    const dbTowers = [];
    res.rows.forEach(row => {
      let val = String(row['Full Tower']).trim().toUpperCase();
      dbTowers.push({ original: val, baseTs: extractBaseTS(val) });
    });

    const unique111 = new Set();
    data.forEach(row => {
      const towerName = row['TOWER NAME'];
      const possibleMatches = row['Possible DB Matches'];
      if (towerName && (possibleMatches === 'No similar TS found' || !possibleMatches)) {
        unique111.add(towerName);
      }
    });

    const the15 = [];
    for (const t of unique111) {
      const baseTs = extractBaseTS(t);
      if (baseTs) {
        const found = dbTowers.filter(dbf => dbf.baseTs === baseTs);
        if (found.length === 0) {
          the15.push(t);
        }
      } else {
        the15.push(t);
      }
    }

    console.log(JSON.stringify(the15, null, 2));
    
  } catch (err) {
    console.error(err);
  } finally {
    await client.end();
  }
}

run();
