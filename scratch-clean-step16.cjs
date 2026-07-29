const xlsx = require('xlsx');

function stepSixteen() {
  // Partimos del Step 15
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step15.xlsx';
  const outputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step16.xlsx';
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
      
      let incoterm = row['INCOTERM'];
      
      // REGLA 16: LIMPIAR INCOTERMS CONTAMINADOS CON GEOGRAFÍA
      if (incoterm && typeof incoterm === 'string') {
          // Si el incoterm contiene "DAP" (ej. "DAP - CHINA", "DAP DE"), lo forzamos a ser simplemente "DAP"
          if (incoterm.toUpperCase().includes('DAP')) {
              incoterm = 'DAP';
          }
      }
      
      newRow['COMPONENT'] = row['COMPONENT'];
      newRow['SUPPLIER'] = row['SUPPLIER'];
      newRow['INCOTERM'] = incoterm;
      newRow['REGION'] = row['REGION'];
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
  console.log(`Paso 16 completado y guardado en: ${outputFile}`);
}

stepSixteen();
