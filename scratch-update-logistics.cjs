const fs = require('fs');
const path = require('path');

const tsxPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'routes', 'flanges', 'contracts', 'index.tsx');
let content = fs.readFileSync(tsxPath, 'utf8');

// 1. Update State Type
content = content.replace(
  /const \[manufacturerDrafts, setManufacturerDrafts\] = useState<Record<string, \{ id: string, incoterm: string, freightCost: string, moq: string, transitTime: string \}\>>\(\{\}\);/g,
  `const [manufacturerDrafts, setManufacturerDrafts] = useState<Record<string, { id: string, countryFilter: string, incoterm: string, freightCost: string, moq: string, transitTime: string }>>({});`
);

// 2. Update addRegion
content = content.replace(
  /setManufacturerDrafts\(prev => \(\{ \.\.\.prev, \[r\]: \{ id: "", incoterm: "", freightCost: "", moq: "", transitTime: "" \} \}\)\);/g,
  `setManufacturerDrafts(prev => ({ ...prev, [r]: { id: "", countryFilter: "", incoterm: "", freightCost: "", moq: "", transitTime: "" } }));`
);

// 3. Update updateManufacturerDraft
content = content.replace(
  /const updateManufacturerDraft = \(r: string, field: "id" \| "incoterm" \| "freightCost" \| "moq" \| "transitTime", val: string\) => \{/g,
  `const updateManufacturerDraft = (r: string, field: "id" | "countryFilter" | "incoterm" | "freightCost" | "moq" | "transitTime", val: string) => {`
);

content = content.replace(
  /const draft = prev\[r\] \|\| \{ id: "", incoterm: "", freightCost: "", moq: "", transitTime: "" \};/g,
  `const draft = prev[r] || { id: "", countryFilter: "", incoterm: "", freightCost: "", moq: "", transitTime: "" };`
);

content = content.replace(
  /const updated = \{ \.\.\.draft, \[field\]: val \};/g,
  `const updated = { ...draft, [field]: val };
      if (field === "countryFilter") updated.id = "";`
);

// 4. Update addManufacturer
content = content.replace(
  /setManufacturerDrafts\(prev => \(\{ \.\.\.prev, \[r\]: \{ id: "", incoterm: "", freightCost: "", moq: "", transitTime: "" \} \}\)\);\n  \};\n  \n  const removeManufacturer/g,
  `setManufacturerDrafts(prev => ({ ...prev, [r]: { id: "", countryFilter: draft.countryFilter, incoterm: "", freightCost: "", moq: "", transitTime: "" } }));\n  };\n  \n  const removeManufacturer`
);

// 5. Update draft fallback in render
content = content.replace(
  /const draft = manufacturerDrafts\[r\] \|\| \{ id: "", incoterm: "", freightCost: "", moq: "", transitTime: "" \};/g,
  `const draft = manufacturerDrafts[r] || { id: "", countryFilter: "", incoterm: "", freightCost: "", moq: "", transitTime: "" };`
);

// 6. Update UI
const uiOld = `<select value={draft.id} onChange={e => updateManufacturerDraft(r, "id", e.target.value)} className="h-10 rounded-md border border-border bg-muted/5 px-3 text-[13px] min-w-[220px]">
                            <option value="">Add Tower Manufacturer</option>
                            {regionManufacturers.filter(m => !manufacturers.some(x => x.id === m.id)).map(m => <option key={m.id} value={m.id}>{m.name} ({m.country})</option>)}
                          </select>`;
const uiNew = `<select value={draft.countryFilter} onChange={e => updateManufacturerDraft(r, "countryFilter", e.target.value)} className="h-10 rounded-md border border-border bg-muted/5 px-3 text-[13px] w-[140px]">
                            <option value="">Country...</option>
                            {Array.from(new Set(regionManufacturers.map(m => m.country))).sort().map(c => <option key={c} value={c}>{c}</option>)}
                          </select>
                          <select value={draft.id} onChange={e => updateManufacturerDraft(r, "id", e.target.value)} disabled={!draft.countryFilter} className="h-10 rounded-md border border-border bg-muted/5 px-3 text-[13px] min-w-[180px]">
                            <option value="">{draft.countryFilter ? "Select Manufacturer" : "Select Country First"}</option>
                            {regionManufacturers.filter(m => m.country === draft.countryFilter && !manufacturers.some(x => x.id === m.id)).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                          </select>`;

content = content.replace(uiOld, uiNew);

fs.writeFileSync(tsxPath, content);
console.log("Updated manufacturer logistics UI");
