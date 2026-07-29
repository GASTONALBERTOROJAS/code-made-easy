const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/rules.tsx', 'utf8');

// The block to replace in the card:
const oldCard = `<span className="font-mono text-[11px] font-semibold text-muted-foreground truncate">{contractId}</span>
                                          </div>
                                          <p className="font-semibold text-[13px] text-foreground mt-1 truncate pr-4">{contract?.supplierName || t("steel.rules.unknown" as never)}</p>`;

const newCard = `<span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{contract?.supplierCountry || "-"}</span>
                                          </div>
                                          <p className="font-semibold text-[13px] text-foreground mt-1 truncate pr-4">{contract?.supplierName || t("steel.rules.unknown" as never)}</p>`;

content = content.replace(oldCard, newCard);

fs.writeFileSync('src/routes/steel/rules.tsx', content);
