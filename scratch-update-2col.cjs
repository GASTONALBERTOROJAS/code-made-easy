const fs = require('fs');
const path = require('path');

const tsxPath = path.join('C:', 'Users', 'RojasG1', 'OneDrive - Nordex SE', 'Desktop', 'NDX', 'code-made-easy', 'src', 'routes', 'flanges', 'contracts', 'index.tsx');
let content = fs.readFileSync(tsxPath, 'utf8');

const oldHtml = `<div className="flex flex-wrap items-end gap-4 bg-background p-4 rounded-lg border border-border/50 shadow-sm">
                          <div className="grid gap-1.5 flex-1 min-w-[120px]">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Country</Label>
                            <select value={draft.countryFilter} onChange={e => updateManufacturerDraft(r, "countryFilter", e.target.value)} className="h-10 w-full rounded-md border border-border bg-muted/5 px-3 text-[13px]">
                              <option value="">Select...</option>
                              {Array.from(new Set(regionManufacturers.map(m => m.country))).sort().map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </div>
                          
                          <div className="grid gap-1.5 flex-[1.5] min-w-[180px]">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Manufacturer</Label>
                            <select value={draft.id} onChange={e => updateManufacturerDraft(r, "id", e.target.value)} disabled={!draft.countryFilter} className="h-10 w-full rounded-md border border-border bg-muted/5 px-3 text-[13px]">
                              <option value="">{draft.countryFilter ? "Select Manufacturer" : "Select Country First"}</option>
                              {regionManufacturers.filter(m => m.country === draft.countryFilter && !manufacturers.some(x => x.id === m.id)).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                            </select>
                          </div>

                          <div className="grid gap-1.5 w-[110px]">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Min Qty (t)</Label>
                            <Input type="number" min="0" value={draft.moq} onChange={e => updateManufacturerDraft(r, "moq", e.target.value)} placeholder="0" className="h-10 text-[13px]" />
                          </div>

                          <div className="grid gap-1.5 w-[110px]">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Transit (wks)</Label>
                            <Input type="number" min="0" value={draft.transitTime} onChange={e => updateManufacturerDraft(r, "transitTime", e.target.value)} placeholder="0" className="h-10 text-[13px]" />
                          </div>

                          {!isGlobalIncoterm && (
                            <div className="grid gap-1.5 w-[100px]">
                              <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Incoterm</Label>
                              <select value={draft.incoterm} onChange={e => updateManufacturerDraft(r, "incoterm", e.target.value)} onKeyDown={e => e.key === 'Enter' && addManufacturer(r)} className="h-10 rounded-md border border-border bg-muted/5 px-3 text-[13px]">
                                <option value="">Select...</option>
                                {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                              </select>
                            </div>
                          )}

                          <div className="grid gap-1.5 w-[110px]">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Freight Cost (€/t)</Label>
                            <Input 
                              type="number" 
                              min="0" 
                              value={draft.freightCost} 
                              onChange={e => updateManufacturerDraft(r, "freightCost", e.target.value)} 
                              onKeyDown={e => e.key === 'Enter' && addManufacturer(r)} 
                              placeholder="0" 
                              className="h-10 text-[13px]" 
                              disabled={isGlobalIncoterm ? ["DAP", "DDP", "CPT", "CIP", "CIF", "CFR"].includes(incoterm) : ["DAP", "DDP", "CPT", "CIP", "CIF", "CFR"].includes(draft.incoterm)}
                            />
                          </div>

                          <Button variant="secondary" type="button" onClick={() => addManufacturer(r)} disabled={!draft.id} className="h-10 px-6 text-[13px] font-bold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm ml-auto">{t("common.add", "Add")}</Button>
                        </div>`;

const newHtml = `<div className="grid grid-cols-2 gap-x-4 gap-y-5 bg-background p-4 rounded-lg border border-border/50 shadow-sm items-end">
                          <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Country</Label>
                            <select value={draft.countryFilter} onChange={e => updateManufacturerDraft(r, "countryFilter", e.target.value)} className="h-10 w-full rounded-md border border-border bg-muted/5 px-3 text-[13px]">
                              <option value="">Select...</option>
                              {Array.from(new Set(regionManufacturers.map(m => m.country))).sort().map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </div>
                          
                          <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Manufacturer</Label>
                            <select value={draft.id} onChange={e => updateManufacturerDraft(r, "id", e.target.value)} disabled={!draft.countryFilter} className="h-10 w-full rounded-md border border-border bg-muted/5 px-3 text-[13px]">
                              <option value="">{draft.countryFilter ? "Select Manufacturer" : "Select Country First"}</option>
                              {regionManufacturers.filter(m => m.country === draft.countryFilter && !manufacturers.some(x => x.id === m.id)).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                            </select>
                          </div>

                          <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Min Qty (t)</Label>
                            <Input type="number" min="0" value={draft.moq} onChange={e => updateManufacturerDraft(r, "moq", e.target.value)} placeholder="0" className="h-10 text-[13px]" />
                          </div>

                          <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Transit (wks)</Label>
                            <Input type="number" min="0" value={draft.transitTime} onChange={e => updateManufacturerDraft(r, "transitTime", e.target.value)} placeholder="0" className="h-10 text-[13px]" />
                          </div>

                          {!isGlobalIncoterm && (
                            <div className="grid gap-1.5">
                              <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Incoterm</Label>
                              <select value={draft.incoterm} onChange={e => updateManufacturerDraft(r, "incoterm", e.target.value)} onKeyDown={e => e.key === 'Enter' && addManufacturer(r)} className="h-10 w-full rounded-md border border-border bg-muted/5 px-3 text-[13px]">
                                <option value="">Select...</option>
                                {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                              </select>
                            </div>
                          )}

                          <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Freight Cost (€/t)</Label>
                            <Input 
                              type="number" 
                              min="0" 
                              value={draft.freightCost} 
                              onChange={e => updateManufacturerDraft(r, "freightCost", e.target.value)} 
                              onKeyDown={e => e.key === 'Enter' && addManufacturer(r)} 
                              placeholder="0" 
                              className="h-10 text-[13px]" 
                              disabled={isGlobalIncoterm ? ["DAP", "DDP", "CPT", "CIP", "CIF", "CFR"].includes(incoterm) : ["DAP", "DDP", "CPT", "CIP", "CIF", "CFR"].includes(draft.incoterm)}
                            />
                          </div>

                          <div className={isGlobalIncoterm ? "" : "col-start-2"}>
                            <Button variant="secondary" type="button" onClick={() => addManufacturer(r)} disabled={!draft.id} className="h-10 w-full text-[13px] font-bold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm">{t("common.add", "Add")}</Button>
                          </div>
                        </div>`;

content = content.replace(oldHtml, newHtml);

fs.writeFileSync(tsxPath, content);
console.log("Updated to 2-column grid");
