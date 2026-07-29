const { Client } = require('pg');
const xlsx = require('xlsx');

function normalizeTowerString(raw) {
    let val = String(raw).trim().toUpperCase();
    
    val = val.replace(/IEC2A/g, 'IECIIA');
    val = val.replace(/IEC3A/g, 'IECIIIA');
    val = val.replace(/\bFS\b/g, '');
    val = val.replace(/\bCONTROLLED\b/g, '');
    
    // Strip DIBTS (often found in SQL database names)
    val = val.replace(/\bDIBTS\b/g, '');
    
    // Strip anything in parentheses like (N20), (N21), (N23)
    val = val.replace(/\([^)]+\)/g, '');
    
    // Strip isolated 'N' (e.g., TOWER N175/6.X IECS TCS179-00 N TIN 50HZ CCV)
    val = val.replace(/\bN\b/g, '');

    // Normalize decimals in nacelle
    val = val.replace(/\/(\d+)\.(\d+)\b/g, (match, p1, p2) => { 
        return '/' + (p1 + p2).padEnd(4, '0'); 
    });
    
    // Strip -00 from TS/TCS models (treats TS100-00 as TS100)
    val = val.replace(/(TCS\d+|TS\d+)-00\b/g, '$1');

    val = val.replace(/\s+/g, ' ').trim();
    return val;
}

function extractFeatures(name) {
  name = name.toUpperCase();
  // Base model for finding matches
  const tsMatch = name.match(/TCS\d+|TS\d+/);
  const towerModel = tsMatch ? tsMatch[0] : null;
  
  // Full model (with suffix) for comparing differences
  const fullTsMatch = name.match(/TCS\d+(?:-\d+)?|TS\d+(?:-\d+)?/);
  const fullTowerModel = fullTsMatch ? fullTsMatch[0] : null;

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
  
  const iecMatch = name.match(/\b(IEC[A-Z0-9]*)\b/);
  const iec = iecMatch ? iecMatch[0] : null;

  const trafoMatch = name.match(/\b(TIT|TAT)\b/);
  const trafo = trafoMatch ? trafoMatch[0] : null;
  
  const freqMatch = name.match(/\b(50HZ|60HZ)\b/);
  const freq = freqMatch ? freqMatch[0] : null;
  
  const windMatch = name.match(/\b(NCV|CCV)\b/);
  const wind = windMatch ? windMatch[0] : null;

  return { towerModel, fullTowerModel, turbineModel, iec, trafo, freq, wind };
}

function getDifferences(featA, featB) {
  const diffs = [];
  if (featA.fullTowerModel !== featB.fullTowerModel) {
    diffs.push(`Tower Version (Excel: ${featA.fullTowerModel || 'None'} vs DB: ${featB.fullTowerModel || 'None'})`);
  }
  if (featA.turbineModel !== featB.turbineModel) {
    diffs.push(`Nacelle (Excel: ${featA.turbineModel || 'None'} vs DB: ${featB.turbineModel || 'None'})`);
  }
  if (featA.iec !== featB.iec) {
    diffs.push(`IEC (Excel: ${featA.iec || 'None'} vs DB: ${featB.iec || 'None'})`);
  }
  if (featA.trafo !== featB.trafo) {
    diffs.push(`Trafo (Excel: ${featA.trafo || 'None'} vs DB: ${featB.trafo || 'None'})`);
  }
  if (featA.freq !== featB.freq) {
    diffs.push(`Frequency (Excel: ${featA.freq || 'None'} vs DB: ${featB.freq || 'None'})`);
  }
  if (featA.wind !== featB.wind) {
    diffs.push(`Wind Type (Excel: ${featA.wind || 'None'} vs DB: ${featB.wind || 'None'})`);
  }
  
  if (diffs.length === 0) return "Other string differences";
  return diffs.join(', ');
}

async function run() {
  console.log("Reading Original Excel file...");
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
    
    const res = await client.query('SELECT DISTINCT "Full Tower" FROM "03_entrega".db_master_schedule WHERE "Full Tower" IS NOT NULL');
    
    const dbTowers = new Set();
    const dbFeatures = [];
    res.rows.forEach(row => {
      let rawVal = String(row['Full Tower']).trim();
      let normalized = normalizeTowerString(rawVal);
      dbTowers.add(normalized);
      dbFeatures.push({ original: rawVal, normalized: normalized, features: extractFeatures(normalized) });
    });

    const matches = [];
    const noMatches = [];
    const notFound = [];

    data.forEach(row => {
      if (!row['TOWER NAME']) return;

      let rawName = String(row['TOWER NAME']).trim();
      let normalizedExcel = normalizeTowerString(rawName);

      if (dbTowers.has(normalizedExcel)) {
        matches.push(row);
      } else {
        const feats = extractFeatures(normalizedExcel); 
        let possibleMatches = [];
        
        if (feats.towerModel) {
          dbFeatures.forEach(dbf => {
            if (dbf.features.towerModel === feats.towerModel) {
              if (feats.turbineModel && dbf.features.turbineModel) {
                if (feats.turbineModel === dbf.features.turbineModel) {
                   const diffReason = getDifferences(feats, dbf.features);
                   possibleMatches.push({ original: dbf.original, reason: diffReason });
                }
              } else {
                 const diffReason = getDifferences(feats, dbf.features);
                 possibleMatches.push({ original: dbf.original, reason: diffReason });
              }
            }
          });
        }
        
        const uniquePossibles = [];
        const seen = new Set();
        for (const pm of possibleMatches) {
          if (!seen.has(pm.original)) {
            seen.add(pm.original);
            uniquePossibles.push(pm);
          }
        }
        
        if (uniquePossibles.length > 0) {
          row['Possible DB Matches'] = uniquePossibles.map(p => p.original).join('  ||  ');
          row['Difference Reason'] = uniquePossibles.map(p => p.reason).join('  ||  ');
          noMatches.push(row);
        } else {
          row['Possible DB Matches'] = 'No similar TS or TCS found in DB';
          row['Difference Reason'] = 'N/A';
          notFound.push(row);
        }
      }
    });

    console.log(`Rows going to 'Matches' sheet: ${matches.length}`);
    console.log(`Rows going to 'No Matches' sheet: ${noMatches.length}`);
    console.log(`Rows going to 'No aparecen en MS' sheet: ${notFound.length}`);

    const newWb = xlsx.utils.book_new();
    
    if (matches.length > 0) {
      const wsMatches = xlsx.utils.json_to_sheet(matches);
      xlsx.utils.book_append_sheet(newWb, wsMatches, 'Matches');
    }

    if (noMatches.length > 0) {
      const wsNoMatches = xlsx.utils.json_to_sheet(noMatches);
      xlsx.utils.book_append_sheet(newWb, wsNoMatches, 'No Matches');
    }

    if (notFound.length > 0) {
      const wsNotFound = xlsx.utils.json_to_sheet(notFound);
      xlsx.utils.book_append_sheet(newWb, wsNotFound, 'No aparecen en MS');
    }

    xlsx.writeFile(newWb, outputFile);
    console.log(`File successfully saved to: ${outputFile}`);

  } catch (err) {
    console.error("Error:", err);
  } finally {
    await client.end();
  }
}

run();
