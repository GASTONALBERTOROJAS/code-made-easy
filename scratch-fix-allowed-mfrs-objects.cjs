const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/contracts/$id.tsx', 'utf8');

// 1. Update useState
content = content.replace(
  'const [draftAllowedMfrs, setDraftAllowedMfrs] = useState<Record<string, string[]>>({});',
  'const [draftAllowedMfrs, setDraftAllowedMfrs] = useState<Record<string, any[]>>({});'
);

// 2. Update startEditingProjects
const oldStartEditingProjects = `    const mmap: Record<string, string[]> = {};
    contract.allowedManufacturers.forEach((am: any) => {
      const region = am.region || "Global";
      if (!mmap[region]) mmap[region] = [];
      mmap[region].push(am.manufacturerId);
    });`;
const newStartEditingProjects = `    const mmap: Record<string, any[]> = {};
    contract.allowedManufacturers.forEach((am: any) => {
      const region = am.region || "Global";
      if (!mmap[region]) mmap[region] = [];
      mmap[region].push({ ...am });
    });`;
content = content.replace(oldStartEditingProjects, newStartEditingProjects);

// 3. Update saveProjects
const oldSaveProjects = `      allowedManufacturers: Object.entries(draftAllowedMfrs).flatMap(([region, mfrs]) => 
        mfrs.map((id: string) => {
          const existing = contract.allowedManufacturers.find((am: any) => am.manufacturerId === id);
          return existing ? { ...existing, region } : { manufacturerId: id, region };
        })
      )`;
const newSaveProjects = `      allowedManufacturers: Object.entries(draftAllowedMfrs).flatMap(([region, mfrs]) => 
        mfrs.map((am: any) => {
          return { ...am, region };
        })
      )`;
content = content.replace(oldSaveProjects, newSaveProjects);

// 4. Update the UI section
const oldUI = `                            <select onChange={e => { 
                              const val = e.target.value;
                              if (!val || draftAllowedMfrs[r]?.includes(val)) return;
                              setDraftAllowedMfrs(prev => ({ ...prev, [r]: [...prev[r], val] }));
                              e.target.value = ""; 
                            }} className="h-8 rounded-md border border-border bg-muted/10 px-2 text-[11px] w-full mb-2">
                              <option value="">Add Tower Manufacturer</option>
                              {loaderManufacturers.filter((m: any) => !manufacturers.includes(m.id)).map((m: any) => <option key={m.id} value={m.id}>{m.name} ({m.country})</option>)}
                            </select>
                            <div className="flex flex-col gap-1.5 mt-2">
                              {manufacturers.map(mId => {
                                const tm = loaderManufacturers.find((x: any) => x.id === mId);
                                return (
                                  <div key={mId} className="flex items-center justify-between p-1.5 rounded-md bg-muted/20 border border-border">
                                    <span className="text-[11px] font-medium text-foreground">{tm ? tm.name : mId}</span>
                                    <button onClick={() => {
                                      setDraftAllowedMfrs(prev => ({ ...prev, [r]: prev[r].filter(x => x !== mId) }));
                                    }} className="text-[10px] text-danger hover:underline">Eliminar</button>
                                  </div>
                                );
                              })}
                            </div>`;

const newUI = `                            <select onChange={e => { 
                              const val = e.target.value;
                              if (!val || manufacturers.some((m: any) => m.manufacturerId === val)) return;
                              setDraftAllowedMfrs(prev => ({ ...prev, [r]: [...prev[r], { manufacturerId: val }] }));
                              e.target.value = ""; 
                            }} className="h-8 rounded-md border border-border bg-muted/10 px-2 text-[11px] w-full mb-2">
                              <option value="">Add Tower Manufacturer</option>
                              {loaderManufacturers.filter((m: any) => !manufacturers.some((x: any) => x.manufacturerId === m.id)).map((m: any) => <option key={m.id} value={m.id}>{m.name} ({m.country})</option>)}
                            </select>
                            <div className="flex flex-col gap-2 mt-2">
                              {manufacturers.map((am: any, amIndex: number) => {
                                const tm = loaderManufacturers.find((x: any) => x.id === am.manufacturerId);
                                return (
                                  <div key={am.manufacturerId} className="flex flex-col p-2.5 rounded-lg bg-muted/10 border border-border">
                                    <div className="flex items-center justify-between mb-2">
                                      <span className="text-[12px] font-semibold text-foreground">{tm ? tm.name : am.manufacturerId}</span>
                                      <button onClick={() => {
                                        setDraftAllowedMfrs(prev => ({ ...prev, [r]: prev[r].filter(x => x.manufacturerId !== am.manufacturerId) }));
                                      }} className="text-[10px] text-danger hover:underline">Eliminar</button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
                                      <div className="flex items-center justify-between">
                                        <span className="text-muted-foreground">Cost:</span>
                                        <div className="relative w-16">
                                          <input type="number" value={am.freightCost || ""} onChange={e => {
                                            const v = e.target.value ? Number(e.target.value) : undefined;
                                            setDraftAllowedMfrs(prev => {
                                              const newMfrs = [...prev[r]];
                                              newMfrs[amIndex] = { ...newMfrs[amIndex], freightCost: v };
                                              return { ...prev, [r]: newMfrs };
                                            });
                                          }} className="h-6 w-full text-right pr-4 rounded border border-border text-[11px] bg-background" />
                                          <span className="absolute right-1 top-1.5 text-[9px] text-muted-foreground">€</span>
                                        </div>
                                      </div>
                                      <div className="flex items-center justify-between">
                                        <span className="text-muted-foreground">Min Qty:</span>
                                        <div className="relative w-16">
                                          <input type="number" value={am.moq || ""} onChange={e => {
                                            const v = e.target.value ? Number(e.target.value) : undefined;
                                            setDraftAllowedMfrs(prev => {
                                              const newMfrs = [...prev[r]];
                                              newMfrs[amIndex] = { ...newMfrs[amIndex], moq: v };
                                              return { ...prev, [r]: newMfrs };
                                            });
                                          }} className="h-6 w-full text-right pr-3 rounded border border-border text-[11px] bg-background" />
                                          <span className="absolute right-1 top-1.5 text-[9px] text-muted-foreground">t</span>
                                        </div>
                                      </div>
                                      <div className="flex items-center justify-between">
                                        <span className="text-muted-foreground">Transit:</span>
                                        <div className="relative w-16">
                                          <input type="number" value={am.transitTime || ""} onChange={e => {
                                            const v = e.target.value ? Number(e.target.value) : undefined;
                                            setDraftAllowedMfrs(prev => {
                                              const newMfrs = [...prev[r]];
                                              newMfrs[amIndex] = { ...newMfrs[amIndex], transitTime: v };
                                              return { ...prev, [r]: newMfrs };
                                            });
                                          }} className="h-6 w-full text-right pr-4 rounded border border-border text-[11px] bg-background" />
                                          <span className="absolute right-1 top-1.5 text-[9px] text-muted-foreground">wk</span>
                                        </div>
                                      </div>
                                      <div className="flex items-center justify-between">
                                        <span className="text-muted-foreground">Incoterm:</span>
                                        <input type="text" value={am.incoterm || ""} onChange={e => {
                                          const v = e.target.value;
                                          setDraftAllowedMfrs(prev => {
                                            const newMfrs = [...prev[r]];
                                            newMfrs[amIndex] = { ...newMfrs[amIndex], incoterm: v };
                                            return { ...prev, [r]: newMfrs };
                                          });
                                        }} className="h-6 w-16 rounded border border-border text-[11px] px-1 bg-background" />
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>`;

content = content.replace(oldUI, newUI);

fs.writeFileSync('src/routes/steel/contracts/$id.tsx', content);
console.log('Script updated successfully');
