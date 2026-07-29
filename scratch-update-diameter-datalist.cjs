const fs = require('fs');
const path = require('path');

const tsxPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'routes', 'flanges', 'contracts', 'index.tsx');
let content = fs.readFileSync(tsxPath, 'utf8');

// Add the state for availableDiameters
const stateInjectionPoint = 'const [newGradeInput, setNewGradeInput] = useState("");';
const stateAddition = `const [newGradeInput, setNewGradeInput] = useState("");\n  const [availableDiameters, setAvailableDiameters] = useState(["D <= 5m", "5.0m < D <= 5.6m", "5.6m < D <= 6.0m", "D > 6.0m"]);`;
content = content.replace(stateInjectionPoint, stateAddition);

// Replace the <select> with <Input> and <datalist>
const oldSelect = `<select value={curr.diameterClass} onChange={e => updateCurrency(idx, "diameterClass", e.target.value)} className="h-10 w-full rounded-md border border-border bg-background px-3 text-[13px] font-medium">
                            <option value="D <= 5m">D &lt;= 5m</option>
                            <option value="5.0m < D <= 5.6m">5.0m &lt; D &lt;= 5.6m</option>
                            <option value="5.6m < D <= 6.0m">5.6m &lt; D &lt;= 6.0m</option>
                            <option value="D > 6.0m">D &gt; 6.0m</option>
                          </select>`;

const newCombobox = `<>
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

content = content.replace(oldSelect, newCombobox);

fs.writeFileSync(tsxPath, content);
console.log("Updated UI for diameter datalist");
