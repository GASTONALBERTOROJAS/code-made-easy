const fs = require('fs');
const path = require('path');

const tsxPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'routes', 'flanges', 'contracts', 'index.tsx');
let content = fs.readFileSync(tsxPath, 'utf8');

// 1. Update State Initialization
content = content.replace(/const \[diameterClass, setDiameterClass\] = useState\("Medium"\);\r?\n/, '');
content = content.replace(/const \[currencies, setCurrencies\] = useState\(\[\{ currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "" \}\]\);/, 'const [currencies, setCurrencies] = useState([{ currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "", diameterClass: "D <= 5m" }]);');
content = content.replace(/const addCurrency = \(\) => setCurrencies\(\[\.\.\.currencies, \{ currency: "USD", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "" \}\]\);/, 'const addCurrency = () => setCurrencies([...currencies, { currency: "USD", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "", diameterClass: "D <= 5m" }]);');

// 2. Update Validation
content = content.replace(/validUntil &&\r?\n\s+diameterClass &&\r?\n/, 'validUntil &&\n    ');
content = content.replace(/currencies\.every\(c => c\.basePrice && c\.conditions\)/, 'currencies.every(c => c.basePrice && c.conditions && c.diameterClass)');

// 3. Update newContract payload
content = content.replace(/currencies: currencies\.map\(c => \(\{\r?\n\s+type: c\.type,\r?\n\s+currency: c\.currency,\r?\n\s+basePrice: parseFloat\(c\.basePrice\) \|\| 0,\r?\n\s+conditions: c\.conditions \|\| "Precio base"\r?\n\s+\}\)\),/, 'currencies: currencies.map(c => ({\n        type: c.type,\n        currency: c.currency,\n        basePrice: parseFloat(c.basePrice) || 0,\n        conditions: c.conditions || "Precio base",\n        diameterClass: c.diameterClass\n      })),');
content = content.replace(/\s+diameterClass: diameterClass \|\| "Medium",\r?\n/, '\n');

// 4. Update UI - remove diameterClass from Specs tab
const specsOld = `<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="grid gap-2">
                    <Label className="text-[13px] text-muted-foreground font-semibold">{t("flanges.contracts.new.diameterClass")} <span className="text-danger">*</span></Label>
                    <Input value={diameterClass} onChange={e => setDiameterClass(e.target.value)} placeholder="e.g. Small, Medium, Large, Extra Large" className="h-10 text-[13px]" />
                  </div>
                </div>`;
content = content.replace(specsOld, '');

// 5. Update UI - add diameterClass to Pricing tab
// First, update grid columns
content = content.replace(/<div key=\{idx\} className="grid grid-cols-\[160px_90px_120px_1fr_auto\] gap-3 items-start bg-background p-3 rounded-lg border border-border shadow-sm">/g, '<div key={idx} className="grid grid-cols-[160px_140px_90px_120px_1fr_auto] gap-3 items-start bg-background p-3 rounded-lg border border-border shadow-sm">');

// Then, inject the select field before the currency field (right after the type select)
const oldTypeBlock = `                      <div>
                        <select value={curr.type} onChange={e => updateCurrency(idx, "type", e.target.value)} className="h-10 w-full rounded-md border border-border bg-muted/10 px-3 text-[13px] font-medium">
                          {PREDEFINED_CONDITIONS.map(cond => <option key={cond} value={cond}>{getConditionLabel(cond)}</option>)}
                        </select>
                      </div>`;
const newTypeBlock = `                      <div>
                        <select value={curr.type} onChange={e => updateCurrency(idx, "type", e.target.value)} className="h-10 w-full rounded-md border border-border bg-muted/10 px-3 text-[13px] font-medium">
                          {PREDEFINED_CONDITIONS.map(cond => <option key={cond} value={cond}>{getConditionLabel(cond)}</option>)}
                        </select>
                      </div>
                      <div>
                        {curr.type === "Base Price" ? (
                          <select value={curr.diameterClass} onChange={e => updateCurrency(idx, "diameterClass", e.target.value)} className="h-10 w-full rounded-md border border-border bg-background px-3 text-[13px] font-medium">
                            <option value="D <= 5m">D &lt;= 5m</option>
                            <option value="5.0m < D <= 5.6m">5.0m &lt; D &lt;= 5.6m</option>
                            <option value="5.6m < D <= 6.0m">5.6m &lt; D &lt;= 6.0m</option>
                            <option value="D > 6.0m">D &gt; 6.0m</option>
                          </select>
                        ) : (
                          <div className="h-10 flex items-center justify-center text-[12px] text-muted-foreground border border-dashed border-border rounded-md bg-muted/5">-</div>
                        )}
                      </div>`;

content = content.replace(oldTypeBlock, newTypeBlock);

// Replace grid-cols in the header too
content = content.replace(/<div className="grid grid-cols-\[160px_90px_120px_1fr_auto\] gap-3 mb-2 px-3">/g, '<div className="grid grid-cols-[160px_140px_90px_120px_1fr_auto] gap-3 mb-2 px-3">');

// Add Diameter header
const oldHeaderBlock = `<div className="text-[12px] font-semibold text-muted-foreground">{t("flanges.contracts.new.cond.currency")}</div>`;
const newHeaderBlock = `<div className="text-[12px] font-semibold text-muted-foreground">{t("flanges.contracts.new.diameterClass")}</div>
                    <div className="text-[12px] font-semibold text-muted-foreground">{t("flanges.contracts.new.cond.currency")}</div>`;
content = content.replace(oldHeaderBlock, newHeaderBlock);


fs.writeFileSync(tsxPath, content);
console.log("Updated UI for diameter in prices");
