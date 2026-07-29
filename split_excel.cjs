const { Client } = require('pg');
const xlsx = require('xlsx');

async function splitExcel() {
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
    res.rows.forEach(row => {
      let val = String(row['Full Tower']).trim().toUpperCase().replace(/\s+/g, ' ');
      dbTowers.add(val);
    });

    const matches = [];
    const noMatches = [];

    // Filter rows based on normalization
    data.forEach(row => {
      if (!row['TOWER NAME']) return;

      // Normalize strictly for comparison
      let val = String(row['TOWER NAME']).trim().toUpperCase();
      val = val.replace(/IEC2A/g, 'IECIIA');
      val = val.replace(/IEC3A/g, 'IECIIIA');
      val = val.replace(/\bFS\b/g, '');
      val = val.replace(/\bCONTROLLED\b/g, '');
      val = val.replace(/\s+/g, ' ').trim();

      if (dbTowers.has(val)) {
        matches.push(row);
      } else {
        noMatches.push(row);
      }
    });

    console.log(`Rows going to 'Matches' sheet: ${matches.length}`);
    console.log(`Rows going to 'No Matches' sheet: ${noMatches.length}`);

    // Create new workbook
    const newWb = xlsx.utils.book_new();
    
    // Add Matches sheet
    if (matches.length > 0) {
      const wsMatches = xlsx.utils.json_to_sheet(matches);
      xlsx.utils.book_append_sheet(newWb, wsMatches, 'Matches');
    }

    // Add No Matches sheet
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

splitExcel();
