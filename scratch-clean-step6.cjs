const xlsx = require('xlsx');

function stepSix() {
  // Partimos del Step 5
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step5.xlsx';
  const outputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step6.xlsx';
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
      
      // REGLA 6: CASO ESPECÍFICO DE LOS SERVICE LIFTS CON "(NCV & CCV)"
      if (comp && comp.includes('SERVICE LIFT') && supp && supp.includes('(NCV & CCV)')) {
          // Quitamos la parte redundante y la palabra LIFT
          let remainingSupp = supp.replace('(NCV & CCV)', '').replace('LIFT', '').trim();
          
          let cleanSupp = '';
          if (remainingSupp.includes('3S')) {
              cleanSupp = '3S';
              remainingSupp = remainingSupp.replace('3S', '').trim();
          } else if (remainingSupp.includes('HAILO')) {
              cleanSupp = 'HAILO';
              remainingSupp = remainingSupp.replace('HAILO', '').trim();
          } else {
              cleanSupp = supp; // Por si hay algún otro proveedor que no anticipamos
          }
          
          newRow['COMPONENT'] = 'SERVICE LIFT';
          newRow['SUPPLIER'] = cleanSupp;
          newRow['REGION'] = region;
          newRow['ALLOCATION'] = allocation;
          
          // Si quedó algo de texto adicional (como el estándar EN81-44), lo pasamos a especificación
          if (remainingSupp.length > 0) {
              newRow['SPECIFICATION'] = (spec !== 'N/A' && spec ? spec + ' & ' + remainingSupp : remainingSupp);
          } else {
              newRow['SPECIFICATION'] = spec;
          }
      } else {
          // Mantenemos los datos del Step 5 intactos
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
  console.log(`Paso 6 completado y guardado en: ${outputFile}`);
}

stepSix();
