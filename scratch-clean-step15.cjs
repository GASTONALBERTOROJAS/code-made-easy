const xlsx = require('xlsx');

function stepFifteen() {
  // Partimos del Step 14
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step14.xlsx';
  const outputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step15.xlsx';
  const wb = xlsx.readFile(inputFile);
  
  const newWb = xlsx.utils.book_new();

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
      let region = row['REGION'];
      
      // REGLA 15: POSCO 2026 y MPASIA
      if (supp && typeof supp === 'string') {
          // Caso POSCO 2026
          if (supp.includes('POSCO 2026')) {
              supp = supp.replace('2026', '').trim();
          }
          
          // Caso MPASIA
          if (supp === 'MPASIA' || supp.includes('MPASIA')) {
              supp = supp.replace('MPASIA', 'MP').trim();
              region = 'ASIA';
          }
      }
      
      newRow['COMPONENT'] = comp;
      newRow['SUPPLIER'] = supp;
      newRow['INCOTERM'] = row['INCOTERM'];
      newRow['REGION'] = region;
      newRow['ALLOCATION'] = row['ALLOCATION'];
      newRow['SPECIFICATION'] = row['SPECIFICATION'];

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
  console.log(`Paso 15 completado y guardado en: ${outputFile}`);
}

stepFifteen();
