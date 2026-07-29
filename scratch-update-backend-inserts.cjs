const fs = require('fs');
const path = require('path');

const tsPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'functions', 'flanges-contracts.ts');
let content = fs.readFileSync(tsPath, 'utf8');

// Replace dbSteel... with dbFlanges... in insertions
content = content.replace(/dbSteelContractPrices/g, 'dbFlangesContractPrices');
content = content.replace(/dbSteelContractManufacturers/g, 'dbFlangesContractManufacturers');
content = content.replace(/dbSteelContractGrades/g, 'dbFlangesContractGrades');
content = content.replace(/dbSteelContractQuotas/g, 'dbFlangesContractQuotas');
content = content.replace(/dbSteelContractSurcharges/g, 'dbFlangesContractSurcharges');

// Update dbFlangesContractPrices insertion
content = content.replace(
  /type: p\.type,\r?\n\s+currency: p\.currency,/g,
  'type: p.type,\n      diameterClass: p.diameterClass || "",\n      currency: p.currency,'
);

// Remove the remaining plate fields from the main contract insertion
content = content.replace(/\s+plateMinThickness: data\.plateConditions\?\.minThickness \|\| 0,\r?\n\s+plateMaxThickness: data\.plateConditions\?\.maxThickness \|\| 0,\r?\n\s+plateMaxWidth: data\.plateConditions\?\.maxWidth \|\| 0,\r?\n\s+plateMaxLength: data\.plateConditions\?\.maxLength \|\| 0,\r?\n\s+plateMaxWeight: data\.plateConditions\?\.maxWeight \|\| 0,/g, '');

// Fix data.plateConditions.flangeTypes to just data.flangeTypes in the gToInsert map block, if not already done
content = content.replace(/if \(data\.plateConditions\?\.flangeTypes && data\.plateConditions\.flangeTypes\.length > 0\) \{\r?\n\s+const gToInsert = data\.plateConditions\.flangeTypes\.map/g, 'if (data.flangeTypes && data.flangeTypes.length > 0) {\n    const gToInsert = data.flangeTypes.map');

fs.writeFileSync(tsPath, content);
console.log("Updated flanges-contracts.ts");
