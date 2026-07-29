const xlsx = require('xlsx');

function stepOne() {
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Compared.xlsx';
  const outputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step1.xlsx';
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
      
      let comp = row['COMPONENT'] || row['Component'];
      let supp = row['SUPPLIER'] || row['Supplier'];
      
      newRow['COMPONENT'] = comp;
      newRow['SUPPLIER'] = supp;
      newRow['REGION'] = 'N/A';
      newRow['ALLOCATION'] = 'N/A';
      newRow['SPECIFICATION'] = 'N/A';

      // REGLA 1: CASO ESPECÍFICO DE 3S LADDER
      // Usamos .includes() porque en el Excel el componente venía más largo de lo esperado
      if (comp && comp.includes('LADDER INCL. FALL ARREST') && supp && supp.includes('3S LADDER')) {
          newRow['COMPONENT'] = 'LADDER';
          newRow['SUPPLIER'] = '3S';
          newRow['SPECIFICATION'] = 'INCL. FALL ARREST & PRE-ASSEMBLED AVANTI RAIL';
      }

      Object.keys(row).forEach(key => {
         const kUpper = key.toUpperCase();
         if (kUpper !== 'TOWER NAME' && kUpper !== 'COMPONENT' && kUpper !== 'SUPPLIER' && kUpper !== 'POSSIBLE DB MATCHES' && kUpper !== 'DIFFERENCE REASON') {
             newRow[key] = row[key];
         }
      });

      updatedRows.push(newRow);
    });

    const wsCleaned = xlsx.utils.json_to_sheet(updatedRows);
    xlsx.utils.book_append_sheet(newWb, wsCleaned, sheetName);
  });

  xlsx.writeFile(newWb, outputFile);
  console.log(`Paso 1 corregido y guardado en: ${outputFile}`);
}

stepOne();
