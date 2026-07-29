const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/rules.tsx', 'utf8');

// The block to replace:
const oldDropdownItem = `<span className="font-semibold">{c.supplierName}</span>
                                        <span className="text-[10px] text-muted-foreground font-mono bg-muted/50 px-1 rounded">{c.id}</span>`;

const newDropdownItem = `<span className="font-semibold">{c.supplierName}</span>
                                        <span className="text-[10px] text-muted-foreground font-semibold bg-muted/50 px-1.5 py-0.5 rounded uppercase tracking-wider">{c.supplierCountry}</span>`;

content = content.replace(oldDropdownItem, newDropdownItem);

fs.writeFileSync('src/routes/steel/rules.tsx', content);
