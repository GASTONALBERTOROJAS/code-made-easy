const fs = require('fs');
const path = require('path');

const tsxPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'routes', 'flanges', 'contracts', 'index.tsx');
let content = fs.readFileSync(tsxPath, 'utf8');

// 1. Replace state
content = content.replace(/const \[minThick, setMinThick\] = useState\(""\);\r?\n\s+const \[maxThick, setMaxThick\] = useState\(""\);\r?\n\s+const \[maxWidth, setMaxWidth\] = useState\(""\);\r?\n\s+const \[maxLength, setMaxLength\] = useState\(""\);\r?\n\s+const \[maxWeight, setMaxWeight\] = useState\(""\);/, 'const [diameterClass, setDiameterClass] = useState("Medium");');

// 2. Replace validation
content = content.replace(/minThick &&\r?\n\s+maxThick &&\r?\n\s+maxWidth &&\r?\n\s+maxLength &&\r?\n\s+maxWeight &&/, 'diameterClass &&\n    ');

// 3. Replace newContract payload
content = content.replace(/plateConditions: \{\r?\n\s+minThickness: parseInt\(minThick\) \|\| 8,\r?\n\s+maxThickness: parseInt\(maxThick\) \|\| 80,\r?\n\s+maxWidth: parseInt\(maxWidth\) \|\| 4000,\r?\n\s+maxLength: parseInt\(maxLength\) \|\| 16000,\r?\n\s+maxWeight: parseInt\(maxWeight\) \|\| 32,\r?\n\s+flangeTypes: flangeTypes\.length > 0 \? flangeTypes : \["S355M"\],\r?\n\s+\},/, 'diameterClass: diameterClass || "Medium",\n      flangeTypes: flangeTypes.length > 0 ? flangeTypes : ["S355M"],');

// 4. Replace JSX
const jsxBlockOld = `<div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                  <div className="grid gap-2">
                    <Label className="text-[13px] text-muted-foreground font-semibold">{t("flanges.contracts.new.minThick")} <span className="text-danger">*</span></Label>
                    <Input type="number" min="0" max="500" value={minThick} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMinThick(e.target.value); }} placeholder={t("flanges.contracts.new.tech.minThick.placeholder")} className="h-10 text-[13px]" />
                  </div>
                  <div className="grid gap-2">
                    <Label className="text-[13px] text-muted-foreground font-semibold">{t("flanges.contracts.new.maxThick")} <span className="text-danger">*</span></Label>
                    <Input type="number" min="0" max="500" value={maxThick} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMaxThick(e.target.value); }} placeholder={t("flanges.contracts.new.tech.maxThick.placeholder")} className="h-10 text-[13px]" />
                  </div>
                  <div className="grid gap-2">
                    <Label className="text-[13px] text-muted-foreground font-semibold">{t("flanges.contracts.new.maxWidth")} <span className="text-danger">*</span></Label>
                    <Input type="number" min="0" max="5000" value={maxWidth} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMaxWidth(e.target.value); }} placeholder={t("flanges.contracts.new.tech.maxWidth.placeholder")} className="h-10 text-[13px]" />
                  </div>
                  <div className="grid gap-2">
                    <Label className="text-[13px] text-muted-foreground font-semibold">{t("flanges.contracts.new.maxLength")} <span className="text-danger">*</span></Label>
                    <Input type="number" min="0" max="30000" value={maxLength} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMaxLength(e.target.value); }} placeholder={t("flanges.contracts.new.tech.maxLength.placeholder")} className="h-10 text-[13px]" />
                  </div>
                  <div className="grid gap-2 md:col-span-2">
                    <Label className="text-[13px] text-muted-foreground font-semibold">{t("flanges.contracts.new.maxWeight")} <span className="text-danger">*</span></Label>
                    <Input type="number" min="0" max="100" value={maxWeight} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMaxWeight(e.target.value); }} placeholder={t("flanges.contracts.new.tech.maxWeight.placeholder")} className="h-10 text-[13px]" />
                  </div>
                </div>`;

const jsxBlockNew = `<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="grid gap-2">
                    <Label className="text-[13px] text-muted-foreground font-semibold">{t("flanges.contracts.new.diameterClass")} <span className="text-danger">*</span></Label>
                    <Input value={diameterClass} onChange={e => setDiameterClass(e.target.value)} placeholder="e.g. Small, Medium, Large, Extra Large" className="h-10 text-[13px]" />
                  </div>
                </div>`;

content = content.replace(jsxBlockOld, jsxBlockNew);

// We should also replace the missing flangeTypes translation keys in i18n
// I'll do that in another script or file
fs.writeFileSync(tsxPath, content);
console.log("Updated UI for flanges");
