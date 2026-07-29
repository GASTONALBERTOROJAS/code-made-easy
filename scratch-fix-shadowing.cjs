const fs = require('fs');
let content = fs.readFileSync('src/routes/steel/contracts/$id.tsx', 'utf8');

// 1. Rename loader variable
content = content.replace(
  'const { contracts, projects, manufacturers } = Route.useLoaderData();',
  'const { contracts, projects, manufacturers: loaderManufacturers } = Route.useLoaderData();'
);

// 2. Fix the Manufacturers in Use mapping
const inUseOld = `const tm = manufacturers.find((x: any) => x.id === mId);`;
const inUseNew = `const tm = loaderManufacturers.find((x: any) => x.id === mId);`;
content = content.replace(inUseOld, inUseNew);

// 3. Fix the Dropdown filter
const dropdownOld = `{manufacturers.filter((m: any) => !manufacturers.includes(m.id)).map((m: any) => <option key={m.id} value={m.id}>{m.name} ({m.country})</option>)}`;
const dropdownNew = `{loaderManufacturers.filter((m: any) => !manufacturers.includes(m.id)).map((m: any) => <option key={m.id} value={m.id}>{m.name} ({m.country})</option>)}`;
content = content.replace(dropdownOld, dropdownNew);

// 4. Fix the selected items list under the dropdown
const listOld = `const tm = manufacturers.find((x: any) => x.id === mId);
                                return (
                                  <div key={mId} className="flex items-center justify-between p-1.5 rounded-md bg-muted/20 border border-border">`;
const listNew = `const tm = loaderManufacturers.find((x: any) => x.id === mId);
                                return (
                                  <div key={mId} className="flex items-center justify-between p-1.5 rounded-md bg-muted/20 border border-border">`;
content = content.replace(listOld, listNew);

fs.writeFileSync('src/routes/steel/contracts/$id.tsx', content);
console.log('Fixed variable shadowing');
