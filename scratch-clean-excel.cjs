const xlsx = require('xlsx');

function cleanData() {
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Compared.xlsx';
  const outputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Cleaned.xlsx';
  const wb = xlsx.readFile(inputFile);
  
  const newWb = xlsx.utils.book_new();

  // Regiones e Incoterms comunes a limpiar de la columna Supplier
  const regionsKeywords = ['ASIA', 'EUROPE-NORTH', 'EUROPE-SOUTH', 'TURKEY', 'FAR EAST', 'EU /TR', 'EU/TR', 'VN/IND/CN', 'EU', 'TR', 'VN', 'IND', 'CN', 'DE', 'CIS'];
  const incoterms = ['DAP', 'FCA', 'EXW'];

  ['Matches', 'No Matches', 'No aparecen en MS'].forEach(sheetName => {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) return;
    
    const rows = xlsx.utils.sheet_to_json(sheet);
    const cleanedRows = [];

    rows.forEach(row => {
      let component = (row['COMPONENT'] || row['Component'] || '').trim().toUpperCase();
      let supplier = (row['SUPPLIER'] || row['Supplier'] || '').trim().toUpperCase();
      
      let region = '';
      let allocation = '';
      let specs = [];

      // 1. Limpiar Proveedor
      if (supplier && supplier !== 'N/A' && supplier !== 'UNDEFINED') {
        // Extraer porcentajes ej. (65%) o 65%
        const allocMatch = supplier.match(/\(?(\d{1,3}%)\)?/);
        if (allocMatch) {
          allocation = allocMatch[1];
          supplier = supplier.replace(/\(?\d{1,3}%\)?/, '');
        }

        // Extraer Incoterms (DAP, FCA, etc.)
        incoterms.forEach(inc => {
           const regex = new RegExp(`\\b${inc}\\b`, 'g');
           supplier = supplier.replace(regex, '');
        });

        // Extraer Regiones
        regionsKeywords.forEach(r => {
           const regex = new RegExp(`\\b${r.replace(/\//g, '\\/')}\\b`, 'g');
           if (regex.test(supplier)) {
               // Evitar duplicar regiones
               if (!region.includes(r)) {
                   region = region ? region + ' ' + r : r;
               }
               supplier = supplier.replace(regex, '');
           }
        });

        // Extraer Especificaciones entre paréntesis (ej. (NCV & CCV) o (INCL. AVANTI RAIL...))
        const specMatch = supplier.match(/\(([^)]+)\)/g);
        if (specMatch) {
           specMatch.forEach(s => {
               specs.push(s.replace(/[()]/g, '').trim());
               supplier = supplier.replace(s, '');
           });
        }
        
        // Limpiar el nombre base para los proveedores conocidos
        if (supplier.includes('3S LADDER') || supplier.includes('3S LIFT')) {
           supplier = '3S';
        } else if (supplier.includes('HAILO LADDER') || supplier.includes('HAILO LIFT') || supplier.includes('HAILO RESTING')) {
           supplier = 'HAILO';
        }
      }

      // 2. Limpiar Componente
      if (component) {
        // La regla solicitada por el usuario: cortar en "INCL." y mandar a especificaciones
        if (component.includes('INCL.')) {
           const parts = component.split('INCL.');
           component = parts[0].trim();
           specs.push('INCL. ' + parts[1].trim());
        }
      }
      
      let finalSupplier = supplier.replace(/\s+/g, ' ').trim();
      if (!finalSupplier) finalSupplier = 'N/A';
      
      let finalComponent = component.replace(/\s+/g, ' ').trim();

      // 3. Reconstruir la fila asegurando que las columnas clave queden primero
      const newRow = {};
      
      // Asegurar un orden agradable
      newRow['TOWER NAME'] = row['TOWER NAME'];
      if(row['Possible DB Matches']) newRow['Possible DB Matches'] = row['Possible DB Matches'];
      if(row['Difference Reason']) newRow['Difference Reason'] = row['Difference Reason'];
      
      newRow['COMPONENT'] = finalComponent;
      newRow['SUPPLIER'] = finalSupplier;
      newRow['REGION'] = region.replace(/\s+/g, ' ').trim() || 'N/A';
      newRow['ALLOCATION'] = allocation || 'N/A';
      newRow['SPECIFICATION'] = specs.length > 0 ? specs.join(' & ') : 'N/A';
      
      // Agregar el resto de las columnas originales sin sobreescribir las que ya pusimos
      Object.keys(row).forEach(key => {
         const kUpper = key.toUpperCase();
         if (kUpper !== 'TOWER NAME' && kUpper !== 'COMPONENT' && kUpper !== 'SUPPLIER' && kUpper !== 'POSSIBLE DB MATCHES' && kUpper !== 'DIFFERENCE REASON') {
             newRow[key] = row[key];
         }
      });

      cleanedRows.push(newRow);
    });

    const wsCleaned = xlsx.utils.json_to_sheet(cleanedRows);
    xlsx.utils.book_append_sheet(newWb, wsCleaned, sheetName);
  });

  xlsx.writeFile(newWb, outputFile);
  console.log(`Archivo limpiado y guardado correctamente en: ${outputFile}`);
}

cleanData();
