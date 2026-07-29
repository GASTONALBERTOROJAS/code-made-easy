const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/contracts/$id.tsx', 'utf8');

const oldDropdown = `<option value="">{t("steel.contracts.new.addRegion")}</option>
                        {Object.keys(REGIONS).filter(r => !draftAllowedMfrs[r]).map(r => <option key={r} value={r}>{r}</option>)}`;

const newDropdown = `<option value="">{t("steel.contracts.new.addRegion")}</option>
                        {Array.from(new Set(loaderManufacturers.map((m: any) => m.region || "Global"))).filter((r: any) => !draftAllowedMfrs[r]).map((r: any) => <option key={r} value={r}>{r}</option>)}`;

content = content.replace(oldDropdown, newDropdown);

fs.writeFileSync('src/routes/steel/contracts/$id.tsx', content);
