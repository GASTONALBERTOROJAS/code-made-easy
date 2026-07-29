const { Client } = require('pg');
const xlsx = require('xlsx');
const fs = require('fs');

async function analyze() {
  console.log("Reading Excel file...");
  const wb = xlsx.readFile('C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis.xlsx');
  const ws = wb.Sheets[wb.SheetNames[0]];
  const data = xlsx.utils.sheet_to_json(ws);
  
  // Extract unique tower names from column A (which is 'TOWER NAME' in the JSON keys)
  const excelTowers = new Set();
  data.forEach(row => {
    if (row['TOWER NAME']) {
      // Normalize to upper case
      let val = String(row['TOWER NAME']).trim().toUpperCase();
      
      // Apply user-requested normalizations
      val = val.replace(/IEC2A/g, 'IECIIA');
      val = val.replace(/IEC3A/g, 'IECIIIA');
      val = val.replace(/\bFS\b/g, '');
      val = val.replace(/\bCONTROLLED\b/g, '');
      
      // Clean up extra spaces left by removals
      val = val.replace(/\s+/g, ' ').trim();
      
      excelTowers.add(val);
    }
  });

  console.log(`Found ${excelTowers.size} unique towers in Excel (after normalizations).`);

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
    console.log(`Found ${dbTowers.size} unique towers in db_master_schedule."Full Tower".`);

    // Comparisons
    let matches = 0;
    let inExcelNotDb = [];
    let inDbNotExcel = [];

    for (const t of excelTowers) {
      if (dbTowers.has(t)) {
        matches++;
      } else {
        inExcelNotDb.push(t);
      }
    }

    for (const t of dbTowers) {
      if (!excelTowers.has(t)) {
        inDbNotExcel.push(t);
      }
    }

    console.log("\n=== RESUMEN DE LA COMPARACIÓN ===");
    console.log(`Total Torres Únicas en Excel: ${excelTowers.size}`);
    console.log(`Total Torres Únicas en DB: ${dbTowers.size}`);
    console.log(`Match Exitoso (Ambos lados): ${matches}`);
    console.log(`Torres en Excel PERO NO en la DB: ${inExcelNotDb.length}`);
    console.log(`Torres en la DB PERO NO en el Excel: ${inDbNotExcel.length}`);

    // If there are differences, we can print a sample
    if (inExcelNotDb.length > 0) {
      console.log("\nEjemplos de torres en Excel que NO están en BD (Top 10):");
      inExcelNotDb.slice(0, 10).forEach(t => console.log(` - ${t}`));
    }
    
    if (inDbNotExcel.length > 0) {
      console.log("\nEjemplos de torres en BD que NO están en Excel (Top 10):");
      inDbNotExcel.slice(0, 10).forEach(t => console.log(` - ${t}`));
    }

  } catch (err) {
    console.error("Error:", err);
  } finally {
    await client.end();
  }
}

analyze();
