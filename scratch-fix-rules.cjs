const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/rules.tsx', 'utf8');

// Replace getContracts with getSteelContracts
content = content.replace(
  `import { getContracts } from "@/functions/steel-contracts";`,
  `import { getSteelContracts } from "@/functions/steel-contracts";`
);

content = content.replace(
  `getContracts()`,
  `getSteelContracts()`
);

fs.writeFileSync('src/routes/steel/rules.tsx', content);
