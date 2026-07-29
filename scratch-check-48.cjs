const { Client } = require('pg');
const xlsx = require('xlsx');

async function testMatches() {
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis.xlsx';
  
  const wb = xlsx.readFile(inputFile);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const data = xlsx.utils.sheet_to_json(ws);

  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  try {
    await client.connect();
    
    // Fetch unique Full Tower values from db_master_schedule
    const res = await client.query('SELECT DISTINCT "Full Tower" FROM "03_entrega".db_master_schedule WHERE "Full Tower" IS NOT NULL');
    
    const dbTowers = new Set();
    res.rows.forEach(row => {
      let val = String(row['Full Tower']).trim().toUpperCase().replace(/\s+/g, ' ');
      dbTowers.add(val);
    });

    const excelTowers = new Set();
    data.forEach(row => {
      if (!row['TOWER NAME']) return;

      let val = String(row['TOWER NAME']).trim().toUpperCase();
      val = val.replace(/IEC2A/g, 'IECIIA');
      val = val.replace(/IEC3A/g, 'IECIIIA');
      val = val.replace(/\bFS\b/g, '');
      val = val.replace(/\bCONTROLLED\b/g, '');
      
      // NEW: Normalize decimal turbine powers to thousands (e.g. 4.8 -> 4800)
      val = val.replace(/\/(\d+)\.(\d+)\b/g, (match, p1, p2) => { 
          return '/' + (p1 + p2).padEnd(4, '0'); 
      });

      val = val.replace(/\s+/g, ' ').trim();
      excelTowers.add(val);
    });

    let matches = 0;
    for (const t of excelTowers) {
      if (dbTowers.has(t)) {
        matches++;
      }
    }

    console.log(`Original Matches were: 46`);
    console.log(`Matches after replacing 4.8 to 4800: ${matches}`);

  } catch (err) {
    console.error("Error:", err);
  } finally {
    await client.end();
  }
}

testMatches();
