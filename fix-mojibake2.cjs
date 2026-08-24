const fs = require('fs');
let text = fs.readFileSync('src/routes/conversion.tsx', 'utf8');

// The black diamond with question mark is often parsed as \uFFFD.
text = text.replace(/â\uFFFDa¬/g, '€');
text = text.replace(/âa¬/g, '€');
text = text.replace(/â\uFFFD \uFFFD\u25FE/g, '-');
text = text.replace(/â\uFFFD \uFFFD¢/g, '•');
text = text.replace(/â ⬝/g, '-');
text = text.replace(/â ¢/g, '•');
text = text.replace(/âšï¸ /g, '⚠️');
text = text.replace(/fÒ¡brica/g, 'fábrica');
text = text.replace(/EstÒ¡s/g, 'Estás');
text = text.replace(/adjudicaciÒ³n/g, 'adjudicación');
text = text.replace(/CotizaciÒ³n/g, 'Cotización');

fs.writeFileSync('src/routes/conversion.tsx', text, 'utf8');
console.log('Fixed remaining mojibake');
