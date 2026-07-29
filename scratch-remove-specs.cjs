const fs = require('fs');
const path = require('path');

const tsxPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'routes', 'flanges', 'contracts', 'index.tsx');
let content = fs.readFileSync(tsxPath, 'utf8');

const targetDiv = `              <div className="bg-muted/5 p-5 rounded-xl border border-border/80 shadow-sm">
                <Label className="text-[15px] font-bold text-primary mb-5 block">{t("flanges.contracts.new.plateConds")}</Label>
                
                
              </div>`;

if (content.includes(targetDiv)) {
  content = content.replace(targetDiv + '\n\n', '');
  fs.writeFileSync(tsxPath, content);
  console.log("Removed empty plateConds div");
} else {
  console.log("Target div not found");
}
