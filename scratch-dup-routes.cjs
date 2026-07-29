const fs = require('fs');
const path = require('path');

function copyDirRecursive(src, dest, replacements) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }

  const entries = fs.readdirSync(src, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath, replacements);
    } else {
      let content = fs.readFileSync(srcPath, 'utf8');
      
      if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) {
        for (const [key, value] of Object.entries(replacements)) {
          content = content.replace(new RegExp(key, 'g'), value);
        }
      }
      
      fs.writeFileSync(destPath, content);
    }
  }
}

const srcDir = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'routes', 'steel');
const destDir = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'routes', 'flanges');

const replacements = {
  '"/steel"': '"/flanges"',
  '"/steel/': '"/flanges/',
  '\'/steel/': '\'/flanges/',
  'steel-contracts': 'flanges-contracts',
  'getSteelContracts': 'getFlangesContracts',
  'createSteelContract': 'createFlangesContract',
  'getSteelDemandProjects': 'getFlangesDemandProjects',
  'getAllocationRules': 'getFlangesAllocationRules',
  'saveAllocationRules': 'saveFlangesAllocationRules',
  'getSteelSuppliers': 'getFlangesSuppliers',
  'createSteelSupplier': 'createFlangesSupplier',
  'steel-data': 'flanges-data',
  'steel\\.': 'flanges.', // for translation keys: t("steel.xxx") -> t("flanges.xxx")
  'nav\\.steel': 'nav.flanges'
};

copyDirRecursive(srcDir, destDir, replacements);
console.log('Duplicated steel routes to flanges routes');
