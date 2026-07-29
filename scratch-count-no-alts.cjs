const xlsx = require('xlsx');

function countNoAlternatives() {
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Compared.xlsx';
  const wb = xlsx.readFile(inputFile);
  
  // We need to look at the 'No Matches' sheet
  const wsNoMatches = wb.Sheets['No Matches'];
  if (!wsNoMatches) {
    console.log("Sheet 'No Matches' not found!");
    return;
  }

  const data = xlsx.utils.sheet_to_json(wsNoMatches);
  
  const uniqueTowersWithoutAlternatives = new Set();
  const uniqueTowersWithAlternatives = new Set();
  
  data.forEach(row => {
    const towerName = row['TOWER NAME'];
    const possibleMatches = row['Possible DB Matches'];
    
    if (towerName) {
      if (possibleMatches === 'No similar TS found' || !possibleMatches) {
        uniqueTowersWithoutAlternatives.add(towerName);
      } else {
        uniqueTowersWithAlternatives.add(towerName);
      }
    }
  });

  console.log(`Total torres únicas en "No Matches": ${uniqueTowersWithoutAlternatives.size + uniqueTowersWithAlternatives.size}`);
  console.log(`Torres CON posibles alternativas encontradas: ${uniqueTowersWithAlternatives.size}`);
  console.log(`Torres SIN NINGUNA alternativa encontrada: ${uniqueTowersWithoutAlternatives.size}`);
}

countNoAlternatives();
