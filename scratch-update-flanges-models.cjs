const fs = require('fs');
const path = require('path');

// 1. Update src/lib/mock-data/flanges-data.ts
const dataTsPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'lib', 'mock-data', 'flanges-data.ts');
let dataContent = fs.readFileSync(dataTsPath, 'utf8');

dataContent = dataContent.replace(/export type PlateConditions = \{\r?\n  minThickness: number; \/\/ mm\r?\n  maxThickness: number; \/\/ mm\r?\n  maxWidth: number;     \/\/ mm\r?\n  maxLength: number;    \/\/ mm\r?\n  maxWeight: number;    \/\/ t per plate\r?\n  flangeTypes: string\[\];\r?\n\};\r?\n/g, '');

dataContent = dataContent.replace(/\/\/ Plate conditions\r?\n  plateConditions: PlateConditions;/g, '// Specifications\r?\n  diameterClass: string;\r?\n  flangeTypes: string[];');

fs.writeFileSync(dataTsPath, dataContent);

// 2. Update src/functions/flanges-contracts.ts
const funcTsPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'functions', 'flanges-contracts.ts');
let funcContent = fs.readFileSync(funcTsPath, 'utf8');

funcContent = funcContent.replace(/plateConditions: \{\r?\n\s+minThickness: [^,]+,\r?\n\s+maxThickness: [^,]+,\r?\n\s+maxWidth: [^,]+,\r?\n\s+maxLength: [^,]+,\r?\n\s+maxWeight: [^,]+,\r?\n\s+flangeTypes: [^,]+\r?\n\s+\},/g, 'diameterClass: row.contract.diameterClass || "Medium",\n      flangeTypes: [], // Populated below');

funcContent = funcContent.replace(/await tx\.insert\(dbFlangesContractGrades\)\.values\(\r?\n\s+data\.plateConditions\.flangeTypes\.map\(\(g\) => \(\{\r?\n\s+id: crypto\.randomUUID\(\),\r?\n\s+contractId: data\.id,\r?\n\s+flangeType: g,\r?\n\s+\}\)\)\r?\n\s+\);/g, `await tx.insert(dbFlangesContractGrades).values(
        data.flangeTypes.map((g) => ({
          id: crypto.randomUUID(),
          contractId: data.id,
          flangeType: g,
        }))
      );`);

fs.writeFileSync(funcTsPath, funcContent);

console.log("Updated data models");
