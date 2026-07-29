const xlsx = require('xlsx');

function checkSuppliers() {
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step14.xlsx';
  const wb = xlsx.readFile(inputFile);
  
  const suppliers = new Set();

  ['Matches', 'No Matches', 'No aparecen en MS'].forEach(sheetName => {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) return;
    
    const rows = xlsx.utils.sheet_to_json(sheet);
    rows.forEach(row => {
      let supp = row['SUPPLIER'];
      if (supp) {
          suppliers.add(supp.toString().trim());
      }
    });
  });

  const sortedSuppliers = Array.from(suppliers).sort();
  console.log("=== LISTA DE PROVEEDORES ÚNICOS ACTUAL (STEP 14) ===");
  sortedSuppliers.forEach(s => console.log(s));
  console.log("Total de proveedores únicos:", sortedSuppliers.length);
}

checkSuppliers();
