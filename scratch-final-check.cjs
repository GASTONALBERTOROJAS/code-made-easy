const xlsx = require('xlsx');

function finalCheck() {
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Step15.xlsx';
  const wb = xlsx.readFile(inputFile);
  
  const suppliers = new Set();
  const components = new Set();
  const regions = new Set();
  const allocations = new Set();
  const incoterms = new Set();

  ['Matches', 'No Matches', 'No aparecen en MS'].forEach(sheetName => {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) return;
    
    const rows = xlsx.utils.sheet_to_json(sheet);
    rows.forEach(row => {
      if (row['SUPPLIER']) suppliers.add(row['SUPPLIER'].toString().trim());
      if (row['COMPONENT']) components.add(row['COMPONENT'].toString().trim());
      if (row['REGION']) regions.add(row['REGION'].toString().trim());
      if (row['ALLOCATION']) allocations.add(row['ALLOCATION'].toString().trim());
      if (row['INCOTERM']) incoterms.add(row['INCOTERM'].toString().trim());
    });
  });

  console.log("=== REVISIÓN FINAL DE LIMPIEZA ===");
  console.log("\\n-- PROVEEDORES ÚNICOS --");
  Array.from(suppliers).sort().forEach(s => console.log(s));
  
  console.log("\\n-- REGIONES ÚNICAS --");
  Array.from(regions).sort().forEach(r => console.log(r));
  
  console.log("\\n-- ASIGNACIONES (ALLOCATION) ÚNICAS --");
  Array.from(allocations).sort().forEach(a => console.log(a));
  
  console.log("\\n-- INCOTERMS ÚNICOS --");
  Array.from(incoterms).sort().forEach(i => console.log(i));
}

finalCheck();
