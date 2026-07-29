const xlsx = require('xlsx');

function stepFour() {
  // Partimos del Step 3
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step3.xlsx';
  const outputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step4.xlsx';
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
      
      // REGLA 4: CASO ESPECÍFICO DE LAS PUERTAS DE HUGO DREVES
      if (comp && comp.includes('TOWER DOOR') && comp.includes('HUGO DREVES')) {
          newRow['COMPONENT'] = 'TOWER DOOR';
          newRow['SUPPLIER'] = 'HUGO DREVES';
          // El texto original del componente tenía "(SCREW CONNECTION AND PAINTED)", lo juntamos con el texto del proveedor original
          newRow['SPECIFICATION'] = 'SCREW CONNECTION AND PAINTED & ' + supp;
      } else {
          // Si no es este caso, mantenemos los datos tal cual del Step 3
          newRow['COMPONENT'] = comp;
          newRow['SUPPLIER'] = supp;
          newRow['SPECIFICATION'] = spec;
      }
      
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
  console.log(`Paso 4 completado y guardado en: ${outputFile}`);
}

stepFour();
