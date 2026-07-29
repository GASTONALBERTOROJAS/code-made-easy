const fs = require('fs');
const path = require('path');

const schemaPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'db', 'migrations', 'schema.ts');

let content = fs.readFileSync(schemaPath, 'utf-8');

// Strip out any previous flanges block or bad duplicate code at the bottom
const flangesIndex = content.indexOf('// --- FLANGES TABLES ---');
if (flangesIndex !== -1) {
    content = content.substring(0, flangesIndex).trim();
}

// Now `content` is just the clean original file.
// The steel block starts at dbSteelContracts and goes to the end.
const startIdx = content.indexOf('export const dbSteelContracts');
const steelBlock = content.substring(startIdx);

let flangesBlock = steelBlock
    .replace(/dbSteel/g, 'dbFlanges')
    .replace(/db_steel_/g, 'db_flanges_')
    .replace(/dbSteelContracts/g, 'dbFlangesContracts')
    .replace(/dbSteelSuppliers/g, 'dbFlangesSuppliers');

content = content + '\n\n// --- FLANGES TABLES ---\n' + flangesBlock;

fs.writeFileSync(schemaPath, content);
console.log('Fixed schema.ts properly');
