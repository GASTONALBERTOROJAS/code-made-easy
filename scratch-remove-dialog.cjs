const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/contracts/$id.tsx', 'utf8');

// Use regex to remove EditContractDialog definition
const newContent = content.replace(/\/\/ ============================================================\r?\n\/\/ Edit Dialog\r?\n\/\/ ============================================================\r?\nfunction EditContractDialog[\s\S]*?(?=\/\/ ============================================================\r?\n\/\/ Main Component)/, '');

fs.writeFileSync('src/routes/steel/contracts/$id.tsx', newContent);
console.log("Removed EditContractDialog");
