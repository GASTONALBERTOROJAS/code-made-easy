const xlsx = require('xlsx');

function inspect111() {
  const inputFile = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\INTERNOS_JONAS_ANALISIS\\Tower_Internals_Analysis_Compared.xlsx';
  const wb = xlsx.readFile(inputFile);
  const wsNoMatches = wb.Sheets['No Matches'];
  const data = xlsx.utils.sheet_to_json(wsNoMatches);
  
  const unique111 = new Set();
  
  data.forEach(row => {
    const towerName = row['TOWER NAME'];
    const possibleMatches = row['Possible DB Matches'];
    
    if (towerName && (possibleMatches === 'No similar TS found' || !possibleMatches)) {
      unique111.add(towerName);
    }
  });

  const sample = Array.from(unique111);
  console.log(`Total únicas sin alternativa: ${sample.length}\n`);
  
  console.log("=== MUESTRA DE 20 TORRES SIN ALTERNATIVA ===");
  sample.slice(0, 20).forEach(t => console.log(t));
  
  // Analizar por qué no cruzaron:
  // - Extraer TS models de estas 111 para ver qué tienen de raro
  console.log("\n=== MODELOS TS ENCONTRADOS EN ESTAS 111 TORRES ===");
  const tsCounts = {};
  sample.forEach(t => {
    const tsMatch = String(t).toUpperCase().match(/TS\d+(?:-\d+)?/);
    const ts = tsMatch ? tsMatch[0] : 'NO_TS_MODEL';
    tsCounts[ts] = (tsCounts[ts] || 0) + 1;
  });
  
  Object.entries(tsCounts)
    .sort((a,b) => b[1] - a[1])
    .forEach(([ts, count]) => {
      console.log(`${ts}: ${count} torres`);
    });
}

inspect111();
