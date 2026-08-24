const fs = require('fs');
let text = fs.readFileSync('src/routes/conversion.tsx', 'utf8');

text = text.replace(/env?ala/g, 'env?ala');
text = text.replace(/ ?Atenci??n!/g, '?Atenci?n!');
text = text.replace(/Atenci??n!/g, 'Atenci?n!');

fs.writeFileSync('src/routes/conversion.tsx', text, 'utf8');
console.log('Fixed final typos');
