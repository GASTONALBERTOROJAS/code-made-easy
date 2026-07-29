const fs = require('fs');

const path = 'C:\\Users\\RojasG1\\OneDrive - Nordex SE\\Desktop\\NDX\\code-made-easy\\src\\lib\\i18n.tsx';
let content = fs.readFileSync(path, 'utf8');

content = content.replace(/"nav.flanges"/g, ',\n    "nav.flanges"');
// Cleanup any double commas that might be created just in case
content = content.replace(/,,\n    "nav.flanges"/g, ',\n    "nav.flanges"');

fs.writeFileSync(path, content);
console.log("Fixed comma aggressively");
