const fs = require('fs');
const path = require('path');

const tsxPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'routes', 'flanges', 'contracts', 'index.tsx');
let content = fs.readFileSync(tsxPath, 'utf8');

// 1. Remove availableDiameters state
content = content.replace(/const \[availableDiameters, setAvailableDiameters\] = useState\(\["D <= 5m", "5\.0m < D <= 5\.6m", "5\.6m < D <= 6\.0m", "D > 6\.0m"\]\);\r?\n/, '');

// 2. Update initial state and addCurrency
content = content.replace(/const \[currencies, setCurrencies\] = useState\(\[\{ currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "", diameterClass: "D <= 5m" \}\]\);/, 'const [currencies, setCurrencies] = useState([{ currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "", minDiameter: 0, maxDiameter: 5 }]);');
content = content.replace(/const addCurrency = \(\) => setCurrencies\(\[\.\.\.currencies, \{ currency: "USD", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "", diameterClass: "D <= 5m" \}\]\);/, 'const addCurrency = () => setCurrencies([...currencies, { currency: "USD", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "", minDiameter: 0, maxDiameter: 5 }]);');

// 3. Update Validation
content = content.replace(/currencies\.every\(c => c\.basePrice && c\.conditions && c\.diameterClass\)/, 'currencies.every(c => c.basePrice && c.conditions && (c.type !== "Base Price" || (c.minDiameter !== "" && c.maxDiameter !== "")))');

// 4. Update newContract payload
content = content.replace(/diameterClass: c\.diameterClass\r?\n/, 'minDiameter: c.minDiameter,\n        maxDiameter: c.maxDiameter\n');

// 5. Update UI rendering
const oldCombobox = `<>
                            <Input
                              list="available-diameters"
                              value={curr.diameterClass}
                              onChange={e => updateCurrency(idx, "diameterClass", e.target.value)}
                              onBlur={e => {
                                const val = e.target.value.trim();
                                if (val && !availableDiameters.includes(val)) {
                                  setAvailableDiameters(prev => [...prev, val]);
                                }
                              }}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const val = e.currentTarget.value.trim();
                                  if (val && !availableDiameters.includes(val)) {
                                    setAvailableDiameters(prev => [...prev, val]);
                                  }
                                }
                              }}
                              placeholder="E.g. 7.0m < D <= 8.0m"
                              className="h-10 w-full rounded-md border border-border bg-background px-3 text-[13px] font-medium"
                            />
                            <datalist id="available-diameters">
                              {availableDiameters.map(d => (
                                <option key={d} value={d} />
                              ))}
                            </datalist>
                          </>`;

const newInputs = `<div className="flex items-center space-x-1">
                            <Input type="number" min="0" step="0.1" value={curr.minDiameter} onChange={e => updateCurrency(idx, "minDiameter", e.target.value)} placeholder="Min" className="h-10 w-full rounded-md border border-border bg-background px-2 text-[13px] font-medium text-center" />
                            <span className="text-muted-foreground text-xs">-</span>
                            <Input type="number" min="0" step="0.1" value={curr.maxDiameter} onChange={e => updateCurrency(idx, "maxDiameter", e.target.value)} placeholder="Max" className="h-10 w-full rounded-md border border-border bg-background px-2 text-[13px] font-medium text-center" />
                          </div>`;

content = content.replace(oldCombobox, newInputs);

fs.writeFileSync(tsxPath, content);
console.log("Updated UI for min/max diameters");
