const xlsx = require('xlsx');

function analyzeSuppliers() {
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Compared.xlsx';
  const wb = xlsx.readFile(inputFile);
  
  const suppliers = new Set();
  
  ['Matches', 'No Matches', 'No aparecen en MS'].forEach(sheetName => {
    const sheet = wb.Sheets[sheetName];
    if (sheet) {
      const rows = xlsx.utils.sheet_to_json(sheet);
      rows.forEach(row => {
         let sup = row['SUPPLIER'] || row['Supplier'];
         if (sup && sup !== 'N/A' && sup !== 'UNDEFINED') {
           suppliers.add(String(sup).trim().toUpperCase());
         }
      });
    }
  });

  const uniqueSuppliers = Array.from(suppliers).sort();
  console.log(JSON.stringify(uniqueSuppliers, null, 2));
}

analyzeSuppliers();
