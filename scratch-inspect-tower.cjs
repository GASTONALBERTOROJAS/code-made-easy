const xlsx = require('xlsx');

function inspectTower() {
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Compared.xlsx';
  const wb = xlsx.readFile(inputFile);
  const wsMatches = wb.Sheets['Matches'];
  
  if (!wsMatches) {
    console.error("No se encontró la hoja 'Matches'");
    return;
  }

  const data = xlsx.utils.sheet_to_json(wsMatches);
  const targetTower = 'TOWER N117/3600 IEC2A TS76 TIT 50HZ NCV'.toUpperCase();
  
  const results = [];

  data.forEach(row => {
    const name = String(row['TOWER NAME']).trim().toUpperCase().replace(/\s+/g, ' ');
    if (name === targetTower || name.includes('TS76 TIT 50HZ NCV') && name.includes('N117/3600')) {
      results.push({
        'Component': row['COMPONENT'] || row['Component'],
        'Supplier': row['SUPPLIER'] || row['Supplier'],
        'Incoterm': row['INCOTERM'] || row['Incoterm'],
        'Component Platform': row['COMPONENT PLATFORM'] || row['Component Platform']
      });
    }
  });

  console.log(`Encontrados ${results.length} componentes para la torre: ${targetTower}\n`);
  console.table(results);
}

inspectTower();
