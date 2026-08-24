const fs = require('fs');
let text = fs.readFileSync('src/routes/conversion.tsx', 'utf8');

const replacements = {
  'En Re-negociaciÒ³n': 'En Re-negociación',
  'EÒ³lico': 'Eólico',
  'AmpliaciÒ³n': 'Ampliación',
  'RenovaciÒ³n': 'Renovación',
  'LÒ­nea': 'Línea',
  'MÒ­nimos': 'Mínimos',
  'fabricaciÒ³n': 'fabricación',
  'crÒtico': 'crítico',
  'CrÒ­tico': 'Crítico',
  'AceleraciÒ³n': 'Aceleración',
  'DistribuciÒ³n': 'Distribución',
  'GeogrÒ¡fica': 'Geográfica',
  'eÒ³licos': 'eólicos',
  'LÒ­mite': 'Límite',
  'mÒ­nimo': 'mínimo',
  'lÒ­mite': 'límite',
  'Ò©xito': 'éxito',
  'logÒstica': 'logística',
  'cotizaciÒ³n': 'cotización',
  'envÒala': 'envíala',
  'mÒºltiples': 'múltiples',
  'estÒ¡': 'está',
  'informaciÒ³n': 'información',
  'tÒ©cnica': 'técnica',
  'Ò tem': 'Ítem',
  'Ò tems': 'Ítems',
  'ConversiÒ³n': 'Conversión',
  'TÒ©cnicas': 'Técnicas',
  'lÒmites': 'límites',
  'AÒ±adir': 'Añadir',
  ' ¡': '¡',
  ' ': '', // Stray replacement char
};

for (const [bad, good] of Object.entries(replacements)) {
  text = text.split(bad).join(good);
}

fs.writeFileSync('src/routes/conversion.tsx', text, 'utf8');
console.log('Fixed ALL remaining mojibake');
