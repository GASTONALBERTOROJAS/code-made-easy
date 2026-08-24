const fs = require('fs');
let text = fs.readFileSync('src/routes/conversion.tsx', 'utf8');

const replacements = {
  'ÃƒÂ­': 'í',
  'Ã¢â€šÂ¬': '€',
  'Ãƒâ€œ': 'Ó',
  'ÃƒÂ³': 'ó',
  'ÃƒÂ¡': 'á',
  'ÃƒÂ©': 'é',
  'ÃƒÂ±': 'ñ',
  'Ã‚Â¡': '¡',
  'Ã‚Â¿': '¿'
};

for (const [bad, good] of Object.entries(replacements)) {
  text = text.split(bad).join(good);
}

fs.writeFileSync('src/routes/conversion.tsx', text, 'utf8');
console.log('Fixed mojibake');
