const fs = require('fs');
let buffer = fs.readFileSync('src/routes/conversion.tsx');
if (buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
  buffer = buffer.slice(3);
} else if (buffer[0] === 0xEF && buffer[1] === 0xBF && buffer[2] === 0xBD) {
  buffer = buffer.slice(3);
}

let text = buffer.toString('utf8');

const replacements = {
  'â\uFFFDa¬': '€',
  'âa¬': '€',
  'â\uFFFD \uFFFD\u25FE': '-',
  'â\uFFFD \uFFFD¢': '•',
  'â ⬝': '-',
  'â ¢': '•',
  'âšï¸ ': '⚠️',
  'fÒ¡brica': 'fábrica',
  'EstÒ¡s': 'Estás',
  'adjudicaciÒ³n': 'adjudicación',
  'CotizaciÒ³n': 'Cotización',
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
  'Ò ': '×',
  'âa¬': '€',
  'â ⬝': '-',
  'â ¢': '•'
};

for (const [bad, good] of Object.entries(replacements)) {
  text = text.split(bad).join(good);
}

fs.writeFileSync('src/routes/conversion.tsx', text, 'utf8');
console.log('Mojibake fixed cleanly');
