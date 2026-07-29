const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/contracts/$id.tsx', 'utf8');

// 1. Add getTowerManufacturers to the imports
if (!content.includes('getTowerManufacturers')) {
  content = content.replace(
    'import { useI18n } from "@/lib/i18n";',
    'import { useI18n } from "@/lib/i18n";\nimport { getTowerManufacturers } from "@/functions/projects";'
  );
}

// 2. Update the loader
const oldLoader = `  loader: async () => {
    const { projects, contracts } = await getSteelDemandProjects();
    return { contracts, projects };
  },`;
const newLoader = `  loader: async () => {
    const { projects, contracts } = await getSteelDemandProjects();
    const manufacturers = await getTowerManufacturers();
    return { contracts, projects, manufacturers };
  },`;
content = content.replace(oldLoader, newLoader);

// 3. Update useLoaderData
const oldUseLoaderData = `const { contracts, projects } = Route.useLoaderData();`;
const newUseLoaderData = `const { contracts, projects, manufacturers } = Route.useLoaderData();`;
content = content.replace(oldUseLoaderData, newUseLoaderData);

// 4. Update startEditingProjects
const oldStartEditingProjects = `    const mmap: Record<string, string[]> = {};
    contract.allowedManufacturers.forEach((am: any) => {
      const tm = MOCK_MANUFACTURERS.find(m => m.id === am.manufacturerId);
      if (tm) {
        if (!mmap[tm.region]) mmap[tm.region] = [];
        mmap[tm.region].push(tm.id);
      }
    });
    setDraftAllowedMfrs(mmap);`;
const newStartEditingProjects = `    const mmap: Record<string, string[]> = {};
    contract.allowedManufacturers.forEach((am: any) => {
      const region = am.region || "Global";
      if (!mmap[region]) mmap[region] = [];
      mmap[region].push(am.manufacturerId);
    });
    setDraftAllowedMfrs(mmap);`;
content = content.replace(oldStartEditingProjects, newStartEditingProjects);

// 5. Update saveProjects
const oldSaveProjects = `      allowedManufacturers: Object.values(draftAllowedMfrs).flat().map((id: string) => {
        const existing = contract.allowedManufacturers.find((am: any) => am.manufacturerId === id);
        return existing || { manufacturerId: id };
      })`;
const newSaveProjects = `      allowedManufacturers: Object.entries(draftAllowedMfrs).flatMap(([region, mfrs]) => 
        mfrs.map((id: string) => {
          const existing = contract.allowedManufacturers.find((am: any) => am.manufacturerId === id);
          return existing ? { ...existing, region } : { manufacturerId: id, region };
        })
      )`;
content = content.replace(oldSaveProjects, newSaveProjects);

// 6. Update the dropdown
const oldDropdown = `{MOCK_MANUFACTURERS.filter(m => m.region === r && !manufacturers.includes(m.id)).map(m => <option key={m.id} value={m.id}>{m.name} ({m.country})</option>)}`;
const actualNewDropdown = `{manufacturers.filter((m: any) => !manufacturers.includes(m.id)).map((m: any) => <option key={m.id} value={m.id}>{m.name} ({m.country})</option>)}`;
content = content.replace(oldDropdown, actualNewDropdown);

// 7. Fix manufacturers being displayed when mapped:
const oldDisplay = `const tm = MOCK_MANUFACTURERS.find(x => x.id === mId);
                                return (
                                  <div key={mId} className="flex items-center justify-between p-1.5 rounded-md bg-muted/20 border border-border">
                                    <span className="text-[11px] font-medium text-foreground">{tm ? tm.name : mId}</span>`;
const newDisplay = `const tm = manufacturers.find((x: any) => x.id === mId);
                                return (
                                  <div key={mId} className="flex items-center justify-between p-1.5 rounded-md bg-muted/20 border border-border">
                                    <span className="text-[11px] font-medium text-foreground">{tm ? tm.name : mId}</span>`;
content = content.replace(oldDisplay, newDisplay);

// 8. Fix the Manufacturers in Use (static card)
const oldInUse = `const tm = MOCK_MANUFACTURERS.find(x => x.id === mId);
                          return <span key={mId} className="px-2 py-1 rounded-md bg-white border border-border text-[11.5px] font-medium shadow-sm">{tm ? tm.name : mId}</span>;`;
const newInUse = `const tm = manufacturers.find((x: any) => x.id === mId);
                          return <span key={mId} className="px-2 py-1 rounded-md bg-white border border-border text-[11.5px] font-medium shadow-sm">{tm ? tm.name : mId}</span>;`;
content = content.replace(oldInUse, newInUse);

fs.writeFileSync('src/routes/steel/contracts/$id.tsx', content);
console.log("Fixed state initialization and display of allowed regions");
