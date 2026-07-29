const fs = require('fs');
const path = require('path');

const i18nPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'lib', 'i18n.tsx');

let content = fs.readFileSync(i18nPath, 'utf8');
const lines = content.split('\n');

const newLines = [];
let currentLang = '';

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  
  if (line.includes('  es: {')) currentLang = 'es';
  else if (line.includes('  en: {')) currentLang = 'en';
  
  newLines.push(line);
  
  // We want to insert the new flanges keys right when we see "projects.title" or similar, or just at the end of the block.
  // Actually, let's just collect the new flanges strings as we iterate and inject them when we hit the end of a block `  },`
}

// Second pass:
let resultLines = [];
let collectedFlanges = [];
let inEs = false;
let inEn = false;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  
  if (line.includes('  es: {')) { inEs = true; }
  else if (line.includes('  en: {')) { inEn = true; }
  
  if ((inEs || inEn) && line.includes('"steel.')) {
     collectedFlanges.push(line.replace(/"steel\./g, '"flanges.'));
  }
  
  if ((inEs || inEn) && line.includes('"nav.steel":')) {
     const isEs = line.includes('Acero');
     collectedFlanges.push(`    "nav.flanges": "${isEs ? 'Bridas' : 'Flanges'}",`);
  }
  if ((inEs || inEn) && line.includes('"nav.steel.dashboard":')) collectedFlanges.push(`    "nav.flanges.dashboard": "Dashboard",`);
  if ((inEs || inEn) && line.includes('"nav.steel.contracts":')) collectedFlanges.push(`    "nav.flanges.contracts": "${line.includes('Contratos') ? 'Contratos' : 'Contracts'}",`);
  if ((inEs || inEn) && line.includes('"nav.steel.projects":')) collectedFlanges.push(`    "nav.flanges.projects": "${line.includes('Demanda') ? 'Demanda / Proyectos' : 'Demand / Projects'}",`);
  if ((inEs || inEn) && line.includes('"nav.steel.rules":')) collectedFlanges.push(`    "nav.flanges.rules": "${line.includes('Reglas') ? 'Reglas de Asignación' : 'Allocation Rules'}",`);
  if ((inEs || inEn) && line.includes('"nav.steel.analysis":')) collectedFlanges.push(`    "nav.flanges.analysis": "${line.includes('Mercado') ? 'Análisis de Mercado' : 'Market Analysis'}",`);
  if ((inEs || inEn) && line.includes('"nav.steel.suppliers":')) collectedFlanges.push(`    "nav.flanges.suppliers": "${line.includes('Proveedores') ? 'Proveedores' : 'Suppliers'}",`);

  if (line.trim() === '},' && (inEs || inEn)) {
    resultLines.push(...collectedFlanges);
    collectedFlanges = [];
    if (inEs && !inEn) inEs = false;
    else if (inEn) inEn = false;
  }
  
  resultLines.push(line);
}

fs.writeFileSync(i18nPath, resultLines.join('\n'));
console.log('Duplicated translations correctly');
