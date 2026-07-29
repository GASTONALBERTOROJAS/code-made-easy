const fs = require('fs');
let content = fs.readFileSync('src/routes/steel/contracts/$id.tsx', 'utf8');

const oldInit = `    contract.allowedManufacturers.forEach((am: any) => {
      const region = am.region || "Global";
      if (!mmap[region]) mmap[region] = [];
      mmap[region].push({ ...am });
    });`;
const newInit = `    contract.allowedManufacturers.forEach((am: any) => {
      const region = am.region || "Global";
      if (!mmap[region]) mmap[region] = [];
      mmap[region].push({ ...am, incoterm: am.incoterm || contract.incoterm || "" });
    });`;
content = content.replace(oldInit, newInit);

const oldAdd = `setDraftAllowedMfrs(prev => ({ ...prev, [r]: [...prev[r], { manufacturerId: val }] }));`;
const newAdd = `setDraftAllowedMfrs(prev => ({ ...prev, [r]: [...prev[r], { manufacturerId: val, incoterm: contract.incoterm || "" }] }));`;
content = content.replace(oldAdd, newAdd);

fs.writeFileSync('src/routes/steel/contracts/$id.tsx', content);
