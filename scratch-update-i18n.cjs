const fs = require('fs');
const path = require('path');

const i18nPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'lib', 'i18n.tsx');
let content = fs.readFileSync(i18nPath, 'utf8');

// Replace "Plate Conditions" text with "Specifications"
content = content.replace(/"flanges\.contracts\.new\.plateConds": "Plate Conditions",/g, '"flanges.contracts.new.plateConds": "Specifications",');
content = content.replace(/"flanges\.contracts\.new\.plateConds": "Condiciones de Chapa",/g, '"flanges.contracts.new.plateConds": "Especificaciones",');

// Insert new keys for ES
content = content.replace(/"flanges\.contracts\.new\.addGradeMore": "Añadir otro\.\.\.",/g, '"flanges.contracts.new.addGradeMore": "Añadir otro...",\n    "flanges.contracts.new.diameterClass": "Clase de Diámetro",\n    "flanges.contracts.new.flangeTypes": "Tipos de Brida",');

// Insert new keys for EN
content = content.replace(/"flanges\.contracts\.new\.addGradeMore": "\+ Add another",/g, '"flanges.contracts.new.addGradeMore": "+ Add another",\n    "flanges.contracts.new.diameterClass": "Diameter Class",\n    "flanges.contracts.new.flangeTypes": "Flange Types",');

fs.writeFileSync(i18nPath, content);
console.log("Updated i18n keys");
