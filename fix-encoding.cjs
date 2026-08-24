const fs = require('fs');
let text = fs.readFileSync('src/routes/conversion.tsx', 'utf8');
const buffer = Buffer.from(text, 'latin1');
const fixedText = buffer.toString('utf8');
fs.writeFileSync('src/routes/conversion.tsx', fixedText, 'utf8');
console.log('Fixed encoding');
