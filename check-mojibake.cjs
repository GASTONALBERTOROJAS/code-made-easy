const fs = require('fs');
const buffer = fs.readFileSync('src/routes/conversion.tsx');
const text = buffer.toString('utf8');

const regex = /.{0,5}tem Adicional/g;
let match;
while ((match = regex.exec(text)) !== null) {
  const str = match[0];
  console.log('Found:', str);
  console.log('Hex:', Buffer.from(str).toString('hex'));
}
