const fs = require('fs');
let buffer = fs.readFileSync('src/routes/conversion.tsx');

// Sequence for ? + U+008D + tems is: C3 92 C2 8D 74 65 6D 73
// We want to replace it with: ?tems -> C3 8D 74 65 6D 73
const search = Buffer.from([0xc3, 0x92, 0xc2, 0x8d, 0x74, 0x65, 0x6d, 0x73]);
const replacement = Buffer.from([0xc3, 0x8d, 0x74, 0x65, 0x6d, 0x73]);

let index;
while ((index = buffer.indexOf(search)) !== -1) {
  buffer = Buffer.concat([
    buffer.subarray(0, index),
    replacement,
    buffer.subarray(index + search.length)
  ]);
}

fs.writeFileSync('src/routes/conversion.tsx', buffer);
console.log('Fixed plural buffer');
