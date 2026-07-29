const fs = require('fs');
let content = fs.readFileSync('src/routes/steel/contracts/$id.tsx', 'utf8');

const oldDropdown = `{loaderManufacturers.filter((m: any) => !manufacturers.some((x: any) => x.manufacturerId === m.id)).map((m: any) => <option key={m.id} value={m.id}>{m.name} ({m.country})</option>)}`;

const newDropdown = `{loaderManufacturers.filter((m: any) => {
                                const notAdded = !manufacturers.some((x: any) => x.manufacturerId === m.id);
                                let mRegion = "Global";
                                const code = Object.entries(COUNTRY_NAMES).find(([_, name]) => name === m.country)?.[0];
                                if (code) {
                                  mRegion = Object.entries(REGIONS).find(([_, codes]) => codes.includes(code))?.[0] || "Global";
                                }
                                return notAdded && (mRegion === r || r === "Global");
                              }).map((m: any) => <option key={m.id} value={m.id}>{m.name} ({m.country})</option>)}`;

content = content.replace(oldDropdown, newDropdown);

fs.writeFileSync('src/routes/steel/contracts/$id.tsx', content);
