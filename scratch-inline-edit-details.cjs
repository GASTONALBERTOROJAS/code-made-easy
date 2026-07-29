const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/contracts/$id.tsx', 'utf8');

const editableDetailsJSX = `
        <TabsContent value="details" className="mt-0">
          {isEditingDetails && (
            <div className="mb-6 p-6 border border-border shadow-[var(--shadow-sm)] rounded-xl bg-muted/5">
              <h3 className="text-[15px] font-semibold mb-4 flex items-center gap-2 text-primary"><Edit className="h-4 w-4" /> Edit General Details</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">{t("steel.contracts.new.leadTime")}</Label>
                  <Input type="number" min="0" value={draftLeadTime} onChange={e => setDraftLeadTime(e.target.value)} className="h-10 text-[13px]" />
                </div>
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">{t("steel.contracts.new.validFrom")}</Label>
                  <Input type="text" placeholder="DD/MM/YYYY" value={draftValidFrom} onChange={e => setDraftValidFrom(e.target.value)} className="h-10 text-[13px]" />
                </div>
                <div className="grid gap-2">
                  <Label className="text-[12px] font-semibold">{t("steel.contracts.new.validUntil")}</Label>
                  <Input type="text" placeholder="DD/MM/YYYY" value={draftValidUntil} onChange={e => setDraftValidUntil(e.target.value)} className="h-10 text-[13px]" />
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-border">
                <Label className="text-[12px] font-semibold mb-3 block">Plate Conditions</Label>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                  <div className="grid gap-2">
                    <Label className="text-[11px] text-muted-foreground">Min Thick (mm)</Label>
                    <Input type="number" value={draftMinThick} onChange={e => setDraftMinThick(e.target.value)} className="h-9 text-[12px]" />
                  </div>
                  <div className="grid gap-2">
                    <Label className="text-[11px] text-muted-foreground">Max Thick (mm)</Label>
                    <Input type="number" value={draftMaxThick} onChange={e => setDraftMaxThick(e.target.value)} className="h-9 text-[12px]" />
                  </div>
                  <div className="grid gap-2">
                    <Label className="text-[11px] text-muted-foreground">Max Width (mm)</Label>
                    <Input type="number" value={draftMaxWidth} onChange={e => setDraftMaxWidth(e.target.value)} className="h-9 text-[12px]" />
                  </div>
                  <div className="grid gap-2">
                    <Label className="text-[11px] text-muted-foreground">Max Length (mm)</Label>
                    <Input type="number" value={draftMaxLength} onChange={e => setDraftMaxLength(e.target.value)} className="h-9 text-[12px]" />
                  </div>
                  <div className="grid gap-2">
                    <Label className="text-[11px] text-muted-foreground">Max Weight (t)</Label>
                    <Input type="number" value={draftMaxWeight} onChange={e => setDraftMaxWeight(e.target.value)} className="h-9 text-[12px]" />
                  </div>
                </div>
                <div className="grid gap-2 mt-4">
                  <Label className="text-[11px] text-muted-foreground">Quality Grades</Label>
                  <Input 
                    placeholder="Press enter to add grade (e.g. S355NL)" 
                    value={newGradeInput} 
                    onChange={e => setNewGradeInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && newGradeInput.trim()) {
                        e.preventDefault();
                        const g = newGradeInput.trim().toUpperCase();
                        if (!draftSteelGrades.includes(g)) setDraftSteelGrades([...draftSteelGrades, g]);
                        setNewGradeInput("");
                      }
                    }}
                    className="h-9 text-[12px]" 
                  />
                  <div className="flex flex-wrap gap-1 mt-1">
                    {draftSteelGrades.map(g => (
                      <Badge key={g} variant="secondary" className="text-[10px] py-0.5">{g}<button onClick={() => setDraftSteelGrades(draftSteelGrades.filter(x => x !== g))} className="ml-1 leading-none hover:text-danger">×</button></Badge>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-border">
                <div className="flex items-center justify-between mb-3">
                  <Label className="text-[12px] font-semibold">{t("steel.contracts.new.pricing")}</Label>
                  <Button type="button" variant="outline" onClick={() => setDraftCurrencies([...draftCurrencies, { currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price" }])} className="h-7 text-[11px] px-3">
                    <Plus className="w-3 h-3 mr-1" /> Add Condition
                  </Button>
                </div>
                <div className="space-y-2">
                  {draftCurrencies.map((c, i) => (
                    <div key={i} className="flex gap-2 items-center bg-background p-2 rounded-lg border border-border shadow-sm">
                      <select value={c.type} onChange={e => {
                        const newCur = [...draftCurrencies];
                        newCur[i].type = e.target.value;
                        newCur[i].conditions = e.target.value !== "Custom..." ? e.target.value : "";
                        setDraftCurrencies(newCur);
                      }} className="h-9 w-40 rounded-md border border-input bg-muted/10 px-2 text-[12px]">
                        {["Base Price", "Thickness", "Weight", "Length", "Z-Testing", "Base Metal Surcharge", "Alloy Surcharge", "Quality Grade", "Custom..."].map(cond => <option key={cond} value={cond}>{cond}</option>)}
                      </select>
                      <select value={c.currency} onChange={e => {
                        const newCur = [...draftCurrencies];
                        newCur[i].currency = e.target.value;
                        setDraftCurrencies(newCur);
                      }} className="h-9 w-20 rounded-md border border-input bg-white px-2 text-[12px]">
                        <option value="EUR">EUR</option><option value="USD">USD</option><option value="CNY">CNY</option>
                      </select>
                      <Input type="number" placeholder="Cost" value={c.basePrice} onChange={e => {
                        const newCur = [...draftCurrencies];
                        newCur[i].basePrice = e.target.value;
                        setDraftCurrencies(newCur);
                      }} className="h-9 w-24 text-[12px]" />
                      <Input placeholder="Conditions" value={c.conditions} onChange={e => {
                        const newCur = [...draftCurrencies];
                        newCur[i].conditions = e.target.value;
                        setDraftCurrencies(newCur);
                      }} className="h-9 flex-1 text-[12px]" />
                      <Button variant="ghost" className="h-9 w-9 p-0 text-danger" onClick={() => {
                        setDraftCurrencies(draftCurrencies.filter((_, idx) => idx !== i));
                      }}><Trash2 className="w-4 h-4" /></Button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className={\`flex flex-col gap-6 transition-all \${isEditingDetails ? 'opacity-50 pointer-events-none' : ''}\`}>
`;

content = content.replace(
  /<TabsContent value="details" className="mt-0">\s*<div className="flex flex-col gap-6">/,
  editableDetailsJSX
);

fs.writeFileSync('src/routes/steel/contracts/$id.tsx', content);
console.log("Injected editable details successfully.");
