const xlsx = require('xlsx');

function stepThirteen() {
  // Partimos del Step 12
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step12.xlsx';
  const outputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step13.xlsx';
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
      let spec = row['SPECIFICATION'];
      
      // REGLA 13: SUNNYLION 2, HANS AA2, y HYDAC (AGILE)
      if (supp && typeof supp === 'string') {
          // Remover el " 2" de SUNNYLION 2
          if (supp === 'SUNNYLION 2' || supp.includes('SUNNYLION 2')) {
              supp = supp.replace('SUNNYLION 2', 'SUNNYLION').trim();
          }
          
          // Fusionar HANS AA2 a HANS AA
          if (supp === 'HANS AA2' || supp.includes('HANS AA2')) {
              supp = supp.replace('HANS AA2', 'HANS AA').trim();
          }
          
          // Mover (AGILE) de HYDAC a especificaciones
          if (supp.includes('HYDAC (AGILE)')) {
              supp = supp.replace('(AGILE)', '').trim();
              if (!spec || spec === 'N/A') {
                  spec = 'AGILE';
              } else {
                  spec = spec + ' & AGILE';
              }
          }
      }
      
      newRow['COMPONENT'] = comp;
      newRow['SUPPLIER'] = supp;
      newRow['INCOTERM'] = row['INCOTERM'];
      newRow['REGION'] = region;
      newRow['ALLOCATION'] = row['ALLOCATION'];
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
  console.log(`Paso 13 completado y guardado en: ${outputFile}`);
}

stepThirteen();
