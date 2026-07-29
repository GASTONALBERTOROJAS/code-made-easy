const xlsx = require('xlsx');

function stepSeventeen() {
  // Partimos del Step 16
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step16.xlsx';
  const outputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step17.xlsx';
  const wb = xlsx.readFile(inputFile);
  
  const newWb = xlsx.utils.book_new();

  const currencies = ['RMB', 'USD', 'EUR'];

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
      
      let platform = row['COMPONENT PLATFORM'];
      let currency = 'N/A';
      
      // REGLA 17: EXTRAER MONEDAS DE COMPONENT PLATFORM
      if (platform && typeof platform === 'string') {
          currencies.forEach(curr => {
              // Usamos regex para buscar la moneda exacta con límites de palabra o espacios
              const regex = new RegExp(`\\b${curr}\\b`, 'g');
              if (regex.test(platform)) {
                  currency = curr;
                  platform = platform.replace(regex, '').replace(/\s+/g, ' ').trim();
                  
                  // Si después de quitar la moneda solo quedaron caracteres raros como guiones sueltos, los limpiamos
                  if (platform === '-' || platform === '') {
                      platform = 'N/A';
                  }
              }
          });
      }
      
      // Copiar el resto de las columnas limpias
      newRow['COMPONENT'] = row['COMPONENT'];
      newRow['SUPPLIER'] = row['SUPPLIER'];
      newRow['INCOTERM'] = row['INCOTERM'];
      newRow['REGION'] = row['REGION'];
      newRow['ALLOCATION'] = row['ALLOCATION'];
      newRow['SPECIFICATION'] = row['SPECIFICATION'];
      newRow['CURRENCY'] = currency;
      newRow['COMPONENT PLATFORM'] = platform;

      // Copiar cualquier otra columna que pudiera existir en el Excel
      Object.keys(row).forEach(key => {
         const kUpper = key.toUpperCase();
         if (!['TOWER NAME', 'COMPONENT', 'SUPPLIER', 'INCOTERM', 'REGION', 'ALLOCATION', 'SPECIFICATION', 'CURRENCY', 'COMPONENT PLATFORM', 'POSSIBLE DB MATCHES', 'DIFFERENCE REASON'].includes(kUpper)) {
             newRow[key] = row[key];
         }
      });

      updatedRows.push(newRow);
    });

    const wsCleaned = xlsx.utils.json_to_sheet(updatedRows);
    xlsx.utils.book_append_sheet(newWb, wsCleaned, sheetName);
  });

  xlsx.writeFile(newWb, outputFile);
  console.log(`Paso 17 completado y guardado en: ${outputFile}`);
}

stepSeventeen();
