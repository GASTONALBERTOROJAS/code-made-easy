const xlsx = require('xlsx');

function stepTwelve() {
  // Partimos del Step 11
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step11.xlsx';
  const outputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step12.xlsx';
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
      
      // REGLA 12: LIMPIEZA MULTIPLE (FAR EAST, LYNXEO, ID TECHNIK, JSM 2)
      if (supp && typeof supp === 'string') {
          // Remover MV y LV de FAR EAST y LYNXEO
          if (supp.includes('FAR EAST MV') || supp.includes('FAR EAST LV') || supp.includes('LYNXEO MV') || supp.includes('LYNXEO LV')) {
              supp = supp.replace(' MV', '').replace(' LV', '').trim();
          }
          
          // Remover (DELTA4000) de ID TECHNIK
          if (supp.includes('ID TECHNIK (DELTA4000)')) {
              supp = supp.replace('(DELTA4000)', '').trim();
          }
          
          // Cambiar JSM 2 a JSM (Asegurándonos de que coincida exacto con la palabra)
          if (supp === 'JSM 2' || supp.includes('JSM 2')) {
              supp = supp.replace('JSM 2', 'JSM').trim();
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
  console.log(`Paso 12 completado y guardado en: ${outputFile}`);
}

stepTwelve();
