const { Client } = require('pg');
const xlsx = require('xlsx');

function extractFeatures(name) {
  name = name.toUpperCase();
  const tsMatch = name.match(/TS\d+(?:-\d+)?/);
  const towerModel = tsMatch ? tsMatch[0] : null;

  const nMatch = name.match(/N\d+\/([0-9\.]+X?|[0-9\.]+)/);
  let turbineModel = null;
  if (nMatch) {
    const base = nMatch[0]; 
    const parts = base.split('/');
    const power = parts[1];
    
    let normalizedPower = power;
    if (!power.includes('X') && power.includes('.')) {
      normalizedPower = String(parseFloat(power) * 1000);
    }
    turbineModel = parts[0] + '/' + normalizedPower;
  }

  return { towerModel, turbineModel };
}

async function run() {
  console.log("Reading Excel file...");
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis.xlsx';
  const outputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Compared.xlsx';
  
  const wb = xlsx.readFile(inputFile);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const data = xlsx.utils.sheet_to_json(ws);

  console.log("Connecting to Database (vega)...");
  const client = new Client({
    connectionString: "postgresql://admin_master:admin_master@localhost:5432/vega"
  });

  try {
    await client.connect();
    
    // Fetch unique Full Tower values from db_master_schedule
    const res = await client.query('SELECT DISTINCT "Full Tower" FROM "03_entrega".db_master_schedule WHERE "Full Tower" IS NOT NULL');
    
    const dbTowers = new Set();
    const dbFeatures = [];
    res.rows.forEach(row => {
      let val = String(row['Full Tower']).trim().toUpperCase().replace(/\s+/g, ' ');
      dbTowers.add(val);
      dbFeatures.push({ original: val, features: extractFeatures(val) });
    });

    const matches = [];
    const noMatches = [];

    // Filter rows based on normalization
    data.forEach(row => {
      if (!row['TOWER NAME']) return;

      let rawName = String(row['TOWER NAME']).trim().toUpperCase();
      let val = rawName;
      val = val.replace(/IEC2A/g, 'IECIIA');
      val = val.replace(/IEC3A/g, 'IECIIIA');
      val = val.replace(/\bFS\b/g, '');
      val = val.replace(/\bCONTROLLED\b/g, '');
      
      // NEW: Normalize decimal turbine powers to thousands (e.g. 4.8 -> 4800)
      val = val.replace(/\/(\d+)\.(\d+)\b/g, (match, p1, p2) => { 
          return '/' + (p1 + p2).padEnd(4, '0'); 
      });

      val = val.replace(/\s+/g, ' ').trim();

      if (dbTowers.has(val)) {
        matches.push(row);
      } else {
        // Need to find possible matches for this row based on rawName/val
        const feats = extractFeatures(val);
        let possibleMatches = [];
        
        if (feats.towerModel) {
          // Find db towers with the exact same TS model
          dbFeatures.forEach(dbf => {
            if (dbf.features.towerModel === feats.towerModel) {
              if (feats.turbineModel && dbf.features.turbineModel) {
                if (feats.turbineModel === dbf.features.turbineModel) {
                   possibleMatches.push(dbf.original);
                }
              } else {
                possibleMatches.push(dbf.original);
              }
            }
          });
        }
        
        const uniquePossibles = [...new Set(possibleMatches)];
        row['Possible DB Matches'] = uniquePossibles.length > 0 ? uniquePossibles.join('  ||  ') : 'No similar TS found';
        
        noMatches.push(row);
      }
    });

    console.log(`Rows going to 'Matches' sheet: ${matches.length}`);
    console.log(`Rows going to 'No Matches' sheet: ${noMatches.length}`);

    // Create new workbook
    const newWb = xlsx.utils.book_new();
    
    if (matches.length > 0) {
      const wsMatches = xlsx.utils.json_to_sheet(matches);
      xlsx.utils.book_append_sheet(newWb, wsMatches, 'Matches');
    }

    if (noMatches.length > 0) {
      const wsNoMatches = xlsx.utils.json_to_sheet(noMatches);
      xlsx.utils.book_append_sheet(newWb, wsNoMatches, 'No Matches');
    }

    // Write file
    xlsx.writeFile(newWb, outputFile);
    console.log(`File successfully saved to: ${outputFile}`);

  } catch (err) {
    console.error("Error:", err);
  } finally {
    await client.end();
  }
}

run();
