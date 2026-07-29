const fs = require('fs');
const path = require('path');

const tsxPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'routes', 'flanges', 'contracts', 'index.tsx');
let content = fs.readFileSync(tsxPath, 'utf8');

const targetLabel = '<Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Cost (€/t)</Label>';
const replacementLabel = '<Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Freight Cost (€/t)</Label>';

if (content.includes(targetLabel)) {
  content = content.replace(targetLabel, replacementLabel);
  fs.writeFileSync(tsxPath, content);
  console.log("Updated label to Freight Cost");
} else {
  console.log("Label not found");
}
