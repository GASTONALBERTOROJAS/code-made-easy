const fs = require('fs');
let buffer = fs.readFileSync('src/routes/conversion.tsx');
let text = buffer.toString('utf8');

// Replace the exact unicode sequence ? + U+008D + tem
text = text.replace(/\u00D2\u008Dtem/g, '?tem');

fs.writeFileSync('src/routes/conversion.tsx', text, 'utf8');
console.log('Fixed invisible control character in ?tem');
