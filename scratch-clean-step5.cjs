const xlsx = require('xlsx');

function stepFive() {
  // Partimos del Step 4
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step4.xlsx';
  const outputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step5.xlsx';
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
      let allocation = row['ALLOCATION'];
      let spec = row['SPECIFICATION'];
      
      // REGLA 5: CASO ESPECÍFICO DE PROVEEDORES DE ASIA CON ASIGNACIÓN
      if (comp && comp === 'MECH. INTERNALS' && supp && supp.includes('ASIA')) {
          // Extraemos la región (ASIA)
          region = 'ASIA';
          supp = supp.replace('ASIA', '').trim();
          
          // Buscamos un porcentaje en paréntesis, e.g., (65%) o (30%)
          const allocMatch = supp.match(/\((\d{1,3}%)\)/);
          if (allocMatch) {
              allocation = allocMatch[1]; // Nos quedamos solo con "65%"
              // Removemos el porcentaje del nombre del proveedor
              supp = supp.replace(/\(\d{1,3}%\)/, '').trim();
          }
          
          // En caso de que el proveedor diga "JSM 2" o "SUNNYLION 2", quitamos los espacios extras
          newRow['COMPONENT'] = comp;
          newRow['SUPPLIER'] = supp;
          newRow['REGION'] = region;
          newRow['ALLOCATION'] = allocation;
          newRow['SPECIFICATION'] = spec;
      } else {
          // Mantenemos los datos del Step 4 intactos
          newRow['COMPONENT'] = comp;
          newRow['SUPPLIER'] = supp;
          newRow['REGION'] = region;
          newRow['ALLOCATION'] = allocation;
          newRow['SPECIFICATION'] = spec;
      }
      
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
  console.log(`Paso 5 completado y guardado en: ${outputFile}`);
}

stepFive();
