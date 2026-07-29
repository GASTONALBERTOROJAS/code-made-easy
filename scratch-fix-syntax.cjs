const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/rules.tsx', 'utf8');

content = content.replace(/\\\`AR-\\\$\\{m\.id\\}\\\`/g, '`AR-${m.id}`');

fs.writeFileSync('src/routes/steel/rules.tsx', content);
