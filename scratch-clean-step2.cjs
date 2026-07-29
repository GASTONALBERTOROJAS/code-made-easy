const xlsx = require('xlsx');

function stepTwo() {
  // Ahora partimos desde el archivo Step1 que ya tiene la regla de 3S LADDER aplicada
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step1.xlsx';
  const outputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step2.xlsx';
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
      let spec = row['SPECIFICATION'];
      
      // REGLA 2: CASO ESPECÍFICO DE HAILO LADDER
      if (comp && comp.includes('LADDER INCL. FALL ARREST') && supp && supp.includes('HAILO LADDER')) {
          newRow['COMPONENT'] = 'LADDER';
          newRow['SUPPLIER'] = 'HAILO';
          newRow['SPECIFICATION'] = 'INCL. PRE-ASSEMBLED AVANTI RAIL & FALL ARREST';
      } else {
          // Si no es el caso de HAILO, mantenemos los datos tal cual venían (incluyendo si ya se limpió el 3S)
          newRow['COMPONENT'] = comp;
          newRow['SUPPLIER'] = supp;
          newRow['SPECIFICATION'] = spec;
      }
      
      // REGION y ALLOCATION se mantienen como venían del Step 1
      newRow['REGION'] = row['REGION'];
      newRow['ALLOCATION'] = row['ALLOCATION'];

      Object.keys(row).forEach(key => {
         const kUpper = key.toUpperCase();
         if (kUpper !== 'TOWER NAME' && kUpper !== 'COMPONENT' && kUpper !== 'SUPPLIER' && kUpper !== 'REGION' && kUpper !== 'ALLOCATION' && kUpper !== 'SPECIFICATION' && kUpper !== 'POSSIBLE DB MATCHES' && kUpper !== 'DIFFERENCE REASON') {
             newRow[key] = row[key];
         }
      });

      updatedRows.push(newRow);
    });

    const wsCleaned = xlsx.utils.json_to_sheet(updatedRows);
    xlsx.utils.book_append_sheet(newWb, wsCleaned, sheetName);
  });

  xlsx.writeFile(newWb, outputFile);
  console.log(`Paso 2 completado y guardado en: ${outputFile}`);
}

stepTwo();
