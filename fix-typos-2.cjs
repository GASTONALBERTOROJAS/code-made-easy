const fs = require('fs');
let text = fs.readFileSync('src/routes/conversion.tsx', 'utf8');

text = text.replace(/mÒ¡s/g, 'más');
text = text.replace(/LogÒstica/g, 'Logística');

fs.writeFileSync('src/routes/conversion.tsx', text, 'utf8');
console.log('Fixed more typos');
