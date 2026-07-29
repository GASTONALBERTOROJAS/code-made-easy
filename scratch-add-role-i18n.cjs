const fs = require('fs');

const path = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\NDX\\code-made-easy\\src\\lib\\i18n.tsx';
let content = fs.readFileSync(path, 'utf8');

// The keys we want to insert
const esKeys = `    "role.flanges.title": "Bridas",\n    "role.flanges.desc": "Gestión de compras de bridas, contratos marco y reglas de asignación.",\n`;
const enKeys = `    "role.flanges.title": "Flanges",\n    "role.flanges.desc": "Flanges procurement, framework contracts, and allocation rules.",\n`;

// Insert after "role.steel.desc": ...
content = content.replace(/"role\.steel\.desc": "[^"]*",/g, match => {
  if (match.includes("Acero")) {
    return match + "\n" + esKeys;
  } else {
    return match + "\n" + enKeys;
  }
});

fs.writeFileSync(path, content);
console.log("Added role.flanges translation keys");
