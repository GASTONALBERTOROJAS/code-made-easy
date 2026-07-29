const fs = require('fs');
const path = require('path');

const srcPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'functions', 'steel-contracts.ts');
const destPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'functions', 'flanges-contracts.ts');

let content = fs.readFileSync(srcPath, 'utf8');

// Replace everything that refers to steel with flanges
content = content
  .replace(/dbSteelContracts/g, 'dbFlangesContracts')
  .replace(/dbSteelContractSurcharges/g, 'dbFlangesContractSurcharges')
  .replace(/dbSteelContractHistory/g, 'dbFlangesContractHistory')
  .replace(/dbSteelAllocationRules/g, 'dbFlangesAllocationRules')
  .replace(/dbSteelSuppliers/g, 'dbFlangesSuppliers')
  .replace(/getSteelContracts/g, 'getFlangesContracts')
  .replace(/createSteelContract/g, 'createFlangesContract')
  .replace(/getSteelDemandProjects/g, 'getFlangesDemandProjects')
  .replace(/getAllocationRules/g, 'getFlangesAllocationRules')
  .replace(/saveAllocationRules/g, 'saveFlangesAllocationRules')
  .replace(/getSteelSuppliers/g, 'getFlangesSuppliers')
  .replace(/createSteelSupplier/g, 'createFlangesSupplier');

fs.writeFileSync(destPath, content);
console.log('Duplicated to flanges-contracts.ts');
