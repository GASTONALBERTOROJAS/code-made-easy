const fs = require('fs');
const buffer = fs.readFileSync('src/routes/conversion.tsx');
if (buffer[0] === 0xEF && buffer[1] === 0xBF && buffer[2] === 0xBD) {
  const stripped = buffer.slice(3);
  fs.writeFileSync('src/routes/conversion.tsx', stripped);
  console.log('Replacement character stripped successfully.');
}
