const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/rules.tsx', 'utf8');

const targetStr = '<span className="font-mono text-[11px] font-semibold text-muted-foreground truncate">{contractId}</span>';
const replacementStr = '<span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{contract?.supplierCountry || "-"}</span>';

if (content.includes(targetStr)) {
  content = content.replace(targetStr, replacementStr);
  fs.writeFileSync('src/routes/steel/rules.tsx', content);
  console.log("Replaced successfully!");
} else {
  console.log("Could not find string");
}
