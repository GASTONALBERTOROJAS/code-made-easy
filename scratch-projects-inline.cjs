const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/contracts/$id.tsx', 'utf8');

// 1. Remove the injected Edit Contract Details block from the top of Projects tab
const topCardRegex = /\{isEditingProjects && \(\s*<Card className="p-6 border-border shadow-\[var\(--shadow-sm\)\] mb-6 bg-muted\/5">[\s\S]*?<\/Card>\s*\)\}\s*/;
content = content.replace(topCardRegex, '');

// 2. Remove opacity and pointer-events-none from the Projects card
content = content.replace(
  /<Card className=\{\`p-0 border-0 rounded-2xl shadow-\[var\(--shadow-card\)\] bg-white overflow-hidden transition-all \$\{isEditingProjects \? 'opacity-50 pointer-events-none' : ''\}\`\}>/,
  `<Card className="p-0 border-0 rounded-2xl shadow-[var(--shadow-card)] bg-white overflow-hidden">`
);

// 3. Make Target Volume editable in the Balance card
const balanceRegex = /<div className="flex justify-between text-\[13px\]"><span className="text-muted-foreground font-medium">\{t\("steel\.contracts\.details\.balance\.target"\)\}<\/span><span className="font-semibold">\{fmt\(contract\.targetVolumeT\)\}t<\/span><\/div>/;
const balanceReplacement = `
                  <div className="flex justify-between text-[13px] items-center">
                    <span className="text-muted-foreground font-medium">{t("steel.contracts.details.balance.target")}</span>
                    {isEditingProjects ? (
                      <div className="flex items-center gap-1">
                        <Input type="number" min="0" value={draftVolume} onChange={e => setDraftVolume(e.target.value)} className="h-7 text-[12px] w-20 text-right px-2" />
                        <span className="text-muted-foreground font-medium">t</span>
                      </div>
                    ) : (
                      <span className="font-semibold">{fmt(contract.targetVolumeT)}t</span>
                    )}
                  </div>
`;
content = content.replace(balanceRegex, balanceReplacement.trim());

// 4. Make ALLOWED REGIONS editable in the Fabricantes Destino card
const allowedRegionsRegex = /<div className="mt-4 pt-4 border-t border-muted\/30 bg-primary\/5 -mx-6 -mb-6 p-6 rounded-b-2xl">[\s\S]*?<\/Card>/;
const allowedRegionsReplacement = `
                <div className="mt-4 pt-4 border-t border-muted/30 bg-primary/5 -mx-6 -mb-6 p-6 rounded-b-2xl">
                  <h4 className="text-[11px] font-semibold text-primary mb-3 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle className="h-3.5 w-3.5" /> {t("steel.contracts.details.regions.allowed")}
                  </h4>
                  
                  {isEditingProjects ? (
                    <div className="space-y-4">
                      <select onChange={e => { 
                        const val = e.target.value;
                        if (!val || draftAllowedMfrs[val]) return;
                        setDraftAllowedMfrs(prev => ({ ...prev, [val]: [] }));
                        e.target.value = ""; 
                      }} className="w-full h-9 rounded-md border border-border bg-white px-3 text-[12px] text-muted-foreground shadow-sm">
                        <option value="">{t("steel.contracts.new.addRegion")}</option>
                        {Object.keys(REGIONS).filter(r => !draftAllowedMfrs[r]).map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                      
                      <div className="space-y-3">
                        {Object.entries(draftAllowedMfrs).map(([r, manufacturers]) => (
                          <div key={r} className="p-3 bg-white rounded-xl border border-primary/20 shadow-sm">
                            <div className="flex justify-between items-center mb-2">
                              <span className="text-[12px] font-bold text-primary-dark">{r}</span>
                              <button onClick={() => {
                                const next = { ...draftAllowedMfrs };
                                delete next[r];
                                setDraftAllowedMfrs(next);
                              }} className="text-[11px] text-danger hover:underline">{t("common.delete") || "Remove"}</button>
                            </div>
                            <select onChange={e => { 
                              const val = e.target.value;
                              if (!val || draftAllowedMfrs[r]?.includes(val)) return;
                              setDraftAllowedMfrs(prev => ({ ...prev, [r]: [...prev[r], val] }));
                              e.target.value = ""; 
                            }} className="h-8 rounded-md border border-border bg-muted/10 px-2 text-[11px] w-full mb-2">
                              <option value="">Add Tower Manufacturer</option>
                              {MOCK_MANUFACTURERS.filter(m => m.region === r && !manufacturers.includes(m.id)).map(m => <option key={m.id} value={m.id}>{m.name} ({m.country})</option>)}
                            </select>
                            <div className="flex flex-col gap-1.5 mt-2">
                              {manufacturers.map(mId => {
                                const tm = MOCK_MANUFACTURERS.find(x => x.id === mId);
                                return (
                                  <div key={mId} className="flex items-center justify-between p-1.5 rounded-md bg-muted/20 border border-border">
                                    <span className="text-[11px] font-medium text-foreground">{tm ? tm.name : mId}</span>
                                    <button onClick={() => {
                                      setDraftAllowedMfrs(prev => ({ ...prev, [r]: prev[r].filter(x => x !== mId) }));
                                    }} className="text-[10px] text-danger hover:underline">Eliminar</button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      {Object.entries(
                        contract.allowedManufacturers.reduce((acc: any, am: any) => {
                          const region = am.region || "Global";
                          if (!acc[region]) acc[region] = [];
                          acc[region].push(am);
                          return acc;
                        }, {})
                      ).map(([region, mfrs]: [string, any]) => (
                        <div key={region} className="mb-4">
                          <p className="text-[12px] font-bold text-primary-dark mb-2">{region}</p>
                          <div className="flex flex-col gap-2">
                            {mfrs.map(m => (
                              <div key={m.manufacturerId} className="p-2.5 rounded-lg border border-primary/20 bg-white shadow-sm">
                                <span className="font-semibold text-[12px] text-primary-dark">{m.manufacturerId}</span>
                                <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 mt-2 text-[10.5px]">
                                  {m.incoterm && <div className="text-muted-foreground flex justify-between"><span>Incoterm:</span> <strong className="text-foreground">{m.incoterm}</strong></div>}
                                  {m.freightCost && <div className="text-muted-foreground flex justify-between"><span>Cost:</span> <strong className="text-foreground">{m.freightCost}€/t</strong></div>}
                                  {m.moq && <div className="text-muted-foreground flex justify-between"><span>Min Qty:</span> <strong className="text-foreground">{m.moq}t</strong></div>}
                                  {m.transitTime && <div className="text-muted-foreground flex justify-between"><span>Transit:</span> <strong className="text-foreground">{m.transitTime} wk</strong></div>}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </Card>
`;

content = content.replace(allowedRegionsRegex, allowedRegionsReplacement.trim() + '\n              </Card>');

fs.writeFileSync('src/routes/steel/contracts/$id.tsx', content);
console.log("Updated projects tab to do inline editing.");
