const xlsx = require('xlsx');

function stepSeven() {
  // Partimos del Step 6
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step6.xlsx';
  const outputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step7.xlsx';
  const wb = xlsx.readFile(inputFile);
  
  const newWb = xlsx.utils.book_new();

  const validIncoterms = ['DAP', 'FCA', 'EXW'];

  ['Matches', 'No Matches', 'No aparecen en MS'].forEach(sheetName => {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) return;
    
    const rows = xlsx.utils.sheet_to_json(sheet);
    const updatedRows = [];

    rows.forEach(row => {
      const newRow = {};
      
      newRow['TOWER NAME'] = row['TOWER NAME'];
      if(row['Possible DB Matches']) newRow['Possible DB Matches'] = row['Possible DB Matches'];
      if(row['Difference Reason']) newRow['Difference Reason'] = row['Difference Reason'];
      
      let comp = row['COMPONENT'];
      let supp = row['SUPPLIER'];
      let incoterm = row['INCOTERM'];
      let region = row['REGION'];
      let allocation = row['ALLOCATION'];
      let spec = row['SPECIFICATION'];
      
      let extractedInco = null;

      // REGLA 7: EXTRAER Y CORREGIR INCOTERMS
      if (supp && typeof supp === 'string') {
          validIncoterms.forEach(inc => {
              const regex = new RegExp(`\\b${inc}\\b`, 'g');
              if (regex.test(supp)) {
                  extractedInco = inc;
                  supp = supp.replace(regex, '').replace(/\s+/g, ' ').trim();
              }
          });
      }

      if (extractedInco) {
          incoterm = extractedInco;
      }
      
      newRow['COMPONENT'] = comp;
      newRow['SUPPLIER'] = supp;
      newRow['INCOTERM'] = incoterm;
      newRow['REGION'] = region;
      newRow['ALLOCATION'] = allocation;
      newRow['SPECIFICATION'] = spec;

      Object.keys(row).forEach(key => {
         const kUpper = key.toUpperCase();
         if (kUpper !== 'TOWER NAME' && kUpper !== 'COMPONENT' && kUpper !== 'SUPPLIER' && kUpper !== 'INCOTERM' && kUpper !== 'REGION' && kUpper !== 'ALLOCATION' && kUpper !== 'SPECIFICATION' && kUpper !== 'POSSIBLE DB MATCHES' && kUpper !== 'DIFFERENCE REASON') {
             newRow[key] = row[key];
         }
      });

      updatedRows.push(newRow);
    });

    const wsCleaned = xlsx.utils.json_to_sheet(updatedRows);
    xlsx.utils.book_append_sheet(newWb, wsCleaned, sheetName);
  });

  xlsx.writeFile(newWb, outputFile);
  console.log(`Paso 7 completado y guardado en: ${outputFile}`);
}

stepSeven();
