const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/contracts/$id.tsx', 'utf8');

// Find the start and end of the details tab content.
const startDetails = '<TabsContent value="details" className="mt-0">';
const endDetails = '{/* Monthly quotas */}';

const startIndex = content.indexOf(startDetails);
const endIndex = content.indexOf(endDetails);

if (startIndex === -1 || endIndex === -1) {
  console.error("Could not find block");
  process.exit(1);
}

const newDetails = `<TabsContent value="details" className="mt-0">
          <div className="flex flex-col gap-6 transition-all">

            {/* General */}
            <Card className="p-6 border-border shadow-[var(--shadow-sm)]">
              <h3 className="text-[15px] font-semibold mb-4 flex items-center gap-2"><Factory className="h-4 w-4 text-muted-foreground" /> {t("steel.contracts.details.general.title")}</h3>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-y-4 gap-x-6">
                <div><p className="text-[12px] text-muted-foreground">{t("steel.contracts.details.general.status")}</p><Badge variant={contract.status === "active" ? "default" : "outline"} className="mt-1 uppercase text-[10px]">{t(\`steel.contracts.status.\${contract.status}\`)}</Badge></div>
                <div><p className="text-[12px] text-muted-foreground">{t("steel.contracts.details.general.year")}</p><p className="mt-1 font-medium">{contract.year}</p></div>
                
                <div>
                  <p className="text-[12px] text-muted-foreground flex items-center gap-1"><Calendar className="h-3 w-3" /> {t("steel.contracts.details.general.validity")}</p>
                  {isEditingDetails ? (
                    <div className="flex items-center gap-1 mt-1">
                      <Input type="text" placeholder="DD/MM/YYYY" value={draftValidFrom} onChange={e => setDraftValidFrom(e.target.value)} className="h-7 w-24 text-[11px] px-2" />
                      <span className="text-muted-foreground">→</span>
                      <Input type="text" placeholder="DD/MM/YYYY" value={draftValidUntil} onChange={e => setDraftValidUntil(e.target.value)} className="h-7 w-24 text-[11px] px-2" />
                    </div>
                  ) : (
                    <p className="mt-1 font-medium text-[13px]">{contract.validFrom.includes("-") ? \`\${contract.validFrom.split("-")[2]}/\${contract.validFrom.split("-")[1]}/\${contract.validFrom.split("-")[0]}\` : contract.validFrom} → {contract.validUntil.includes("-") ? \`\${contract.validUntil.split("-")[2]}/\${contract.validUntil.split("-")[1]}/\${contract.validUntil.split("-")[0]}\` : contract.validUntil}</p>
                  )}
                </div>
                
                <div>
                  <p className="text-[12px] text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> {t("steel.contracts.details.general.lead_time")}</p>
                  {isEditingDetails ? (
                    <div className="flex items-center gap-1 mt-1">
                      <Input type="number" min="0" value={draftLeadTime} onChange={e => setDraftLeadTime(e.target.value)} className="h-7 w-16 text-[11px] px-2 text-right" />
                      <span className="text-[11px] text-muted-foreground">{t("steel.contracts.details.general.days")}</span>
                    </div>
                  ) : (
                    <p className="mt-1 font-medium text-[13px]">{contract.leadTimeDays} {t("steel.contracts.details.general.days")}</p>
                  )}
                </div>

                <div>
                  <p className="text-[12px] text-muted-foreground flex items-center gap-1"><Coins className="h-3 w-3" /> {t("steel.contracts.details.currencies.title")}</p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {[...new Set(((isEditingDetails ? draftCurrencies : contract.currencies) || []).map((c: any) => c.currency))].map((cur, i) => (
                      <Badge key={i} variant="secondary" className="px-2 py-0.5 text-[11px] font-medium bg-primary/10 text-primary border border-primary/20">{cur}</Badge>
                    ))}
                  </div>
                </div>

                <div className="col-span-2 md:col-span-5 pt-4 border-t border-muted/20">
                  <p className="text-[12px] text-muted-foreground font-semibold mb-3 uppercase tracking-wider">{t("steel.contracts.details.general.plate_conditions")}</p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-muted/10 p-3 rounded-lg border border-border">
                      <p className="text-[11px] text-muted-foreground mb-1">{t("steel.contracts.details.general.thickness")}</p>
                      {isEditingDetails ? (
                        <div className="flex items-center gap-1 mt-1">
                          <Input type="number" value={draftMinThick} onChange={e => setDraftMinThick(e.target.value)} className="h-7 w-14 text-[11px] px-2" />
                          <span className="text-[12px]">-</span>
                          <Input type="number" value={draftMaxThick} onChange={e => setDraftMaxThick(e.target.value)} className="h-7 w-14 text-[11px] px-2" />
                          <span className="text-[10px] text-muted-foreground">mm</span>
                        </div>
                      ) : (
                        <p className="text-[14px] font-semibold">{contract.plateConditions.minThickness} - {contract.plateConditions.maxThickness}<span className="text-[11px] font-normal text-muted-foreground ml-0.5">mm</span></p>
                      )}
                    </div>
                    
                    <div className="bg-muted/10 p-3 rounded-lg border border-border">
                      <p className="text-[11px] text-muted-foreground mb-1">{t("steel.contracts.details.general.dims")}</p>
                      {isEditingDetails ? (
                        <div className="flex items-center gap-1 mt-1">
                          <Input type="number" value={draftMaxWidth} onChange={e => setDraftMaxWidth(e.target.value)} className="h-7 w-16 text-[11px] px-2" />
                          <span className="text-[12px]">x</span>
                          <Input type="number" value={draftMaxLength} onChange={e => setDraftMaxLength(e.target.value)} className="h-7 w-16 text-[11px] px-2" />
                          <span className="text-[10px] text-muted-foreground">mm</span>
                        </div>
                      ) : (
                        <p className="text-[14px] font-semibold">{fmt(contract.plateConditions.maxWidth)}<span className="text-[11px] font-normal text-muted-foreground mx-0.5">x</span>{fmt(contract.plateConditions.maxLength)}<span className="text-[11px] font-normal text-muted-foreground ml-0.5">mm</span></p>
                      )}
                    </div>

                    <div className="bg-muted/10 p-3 rounded-lg border border-border">
                      <p className="text-[11px] text-muted-foreground mb-1">{t("steel.contracts.details.general.weight")}</p>
                      {isEditingDetails ? (
                        <div className="flex items-center gap-1 mt-1">
                          <Input type="number" value={draftMaxWeight} onChange={e => setDraftMaxWeight(e.target.value)} className="h-7 w-16 text-[11px] px-2" />
                          <span className="text-[10px] text-muted-foreground">t</span>
                        </div>
                      ) : (
                        <p className="text-[14px] font-semibold">{fmt(contract.plateConditions.maxWeight)}<span className="text-[11px] font-normal text-muted-foreground ml-0.5">t</span></p>
                      )}
                    </div>

                    <div className="bg-muted/10 p-3 rounded-lg border border-border">
                      <p className="text-[11px] text-muted-foreground mb-1.5">{t("steel.contracts.details.general.grades")}</p>
                      {isEditingDetails ? (
                        <div className="flex flex-col gap-2">
                          <Input 
                            placeholder="Press enter to add..." 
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
                            className="h-7 text-[11px] px-2 bg-white" 
                          />
                          <div className="flex flex-wrap gap-1">
                            {draftSteelGrades.map((g: string) => (
                              <Badge key={g} variant="secondary" className="text-[10px] py-0.5">{g}<button onClick={() => setDraftSteelGrades(draftSteelGrades.filter((x: string) => x !== g))} className="ml-1 leading-none hover:text-danger">×</button></Badge>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {contract.plateConditions.steelGrades?.map((g: string) => (
                            <span key={g} className="px-1.5 py-0.5 bg-primary/10 text-primary-dark rounded text-[10px] font-medium">{g}</span>
                          )) || <span className="text-[11px] italic text-muted-foreground">N/A</span>}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

              </div>
            </Card>


            {/* Tables Container */}
            <div className="col-span-full grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Base Prices */}
              <Card className="p-6 border-border shadow-[var(--shadow-sm)] h-full">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-[15px] font-semibold flex items-center gap-2"><DollarSign className="h-4 w-4 text-muted-foreground" /> {t("steel.contracts.details.basePrices.title")}</h3>
                  {isEditingDetails && (
                    <Button type="button" variant="outline" onClick={() => setDraftCurrencies([...draftCurrencies, { currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price" }])} className="h-7 text-[11px] px-3">
                      <Plus className="w-3 h-3 mr-1" /> Add Condition
                    </Button>
                  )}
                </div>
                <table className="w-full text-[13px]">
                  <thead className="bg-muted/40">
                    <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-2 font-semibold">{t("steel.contracts.details.basePrices.type")}</th>
                      <th className="px-4 py-2 font-semibold">{t("steel.contracts.details.basePrices.condition")}</th>
                      <th className="px-4 py-2 font-semibold">{t("steel.contracts.details.basePrices.basePrice")}</th>
                      {isEditingDetails && <th className="px-2 py-2"></th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {isEditingDetails ? (
                      draftCurrencies.map((c: any, i: number) => (
                        <tr key={i} className="hover:bg-muted/5">
                          <td className="px-2 py-2">
                            <select value={c.type} onChange={e => {
                              const newCur = [...draftCurrencies];
                              newCur[i].type = e.target.value;
                              newCur[i].conditions = e.target.value !== "Custom..." ? e.target.value : "";
                              setDraftCurrencies(newCur);
                            }} className="h-7 w-full max-w-[120px] rounded-md border border-input bg-muted/10 px-1 text-[11px]">
                              {["Base Price", "Thickness", "Weight", "Length", "Z-Testing", "Base Metal Surcharge", "Alloy Surcharge", "Quality Grade", "Custom..."].map(cond => <option key={cond} value={cond}>{cond}</option>)}
                            </select>
                          </td>
                          <td className="px-2 py-2">
                            <Input placeholder="Conditions" value={c.conditions} onChange={e => {
                              const newCur = [...draftCurrencies];
                              newCur[i].conditions = e.target.value;
                              setDraftCurrencies(newCur);
                            }} className="h-7 w-full text-[11px] px-2" />
                          </td>
                          <td className="px-2 py-2">
                            <div className="flex items-center gap-1">
                              <Input type="number" placeholder="Cost" value={c.basePrice} onChange={e => {
                                const newCur = [...draftCurrencies];
                                newCur[i].basePrice = e.target.value;
                                setDraftCurrencies(newCur);
                              }} className="h-7 w-20 text-[11px] px-2 text-right" />
                              <select value={c.currency} onChange={e => {
                                const newCur = [...draftCurrencies];
                                newCur[i].currency = e.target.value;
                                setDraftCurrencies(newCur);
                              }} className="h-7 w-16 rounded-md border border-input bg-white px-1 text-[11px]">
                                <option value="EUR">EUR</option><option value="USD">USD</option><option value="CNY">CNY</option>
                              </select>
                            </div>
                          </td>
                          <td className="px-1 py-2 text-right">
                            <button onClick={() => setDraftCurrencies(draftCurrencies.filter((_: any, idx: number) => idx !== i))} className="text-muted-foreground hover:text-danger p-1"><Trash2 className="h-3.5 w-3.5" /></button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      (contract.currencies || []).map((cur: any, i: number) => {
                        const typeLabel = cur.type === "Base Price" ? t("steel.contracts.new.cond.base") :
                                          cur.type === "Thickness" ? t("steel.contracts.new.cond.thickness") :
                                          cur.type === "Weight" ? t("steel.contracts.new.cond.weight") :
                                          cur.type === "Quality Grade" ? t("steel.contracts.new.cond.quality") :
                                          cur.type === "Custom..." ? t("steel.contracts.new.cond.custom") :
                                          cur.type || t("steel.contracts.new.cond.base");
                        return (
                          <tr key={i}>
                            <td className="px-4 py-3"><Badge variant="outline" className="text-[10px] uppercase font-bold text-foreground">{typeLabel}</Badge></td>
                            <td className="px-4 py-3 font-medium uppercase text-[11px] tracking-wider text-muted-foreground">{cur.conditions}</td>
                            <td className="px-4 py-3 font-mono text-[13px] font-semibold">{cur.basePrice} {cur.currency}/t</td>
                          </tr>
                        );
                      })
                    )}
                    {((isEditingDetails ? draftCurrencies : contract.currencies) || []).length === 0 && (
                      <tr><td colSpan={isEditingDetails ? 4 : 3} className="p-4 text-center text-muted-foreground text-[12px]">{t("steel.contracts.details.basePrices.empty")}</td></tr>
                    )}
                  </tbody>
                </table>
              </Card>

              {/* Surcharges */}
              <Card className="p-6 border-border shadow-[var(--shadow-sm)] h-full">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-[15px] font-semibold flex items-center gap-2"><DollarSign className="h-4 w-4 text-muted-foreground" /> {t("steel.contracts.details.surcharges.title")}</h3>
                  <AddSurchargeDialog onAdd={addSurcharge} availableCurrencies={(contract.currencies || []).map((c: any) => c.currency)} />
                </div>
                <table className="w-full text-[13px]">
                  <thead className="bg-muted/40"><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-2 font-semibold">{t("steel.contracts.details.surcharges.type")}</th><th className="px-4 py-2 font-semibold">{t("steel.contracts.details.surcharges.description")}</th>
                    <th className="px-4 py-2 font-semibold">{t("steel.contracts.details.surcharges.value")}</th><th className="px-4 py-2 font-semibold">{t("steel.contracts.details.surcharges.index")}</th>
                    <th className="px-4 py-2"></th>
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {(contract.surcharges || []).map((s: any) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3"><Badge variant="outline" className={\`text-[10px] uppercase font-bold \${s.isIndexed ? "text-primary border-primary/30 bg-primary/5" : "text-foreground"}\`}>{s.isIndexed ? "Indexed" : "Fixed"}</Badge></td>
                        <td className="px-4 py-3 font-medium">{s.description}</td>
                        <td className="px-4 py-3 font-mono text-[12px]">{s.isIndexed ? s.formula : \`+\${s.amount} \${s.currency || "EUR"}\`}</td>
                        <td className="px-4 py-3 text-muted-foreground">{s.isIndexed ? s.indexSource : "-"}</td>
                        <td className="px-4 py-3 text-right">
                          <button onClick={() => removeSurcharge(s.id)} className="text-muted-foreground hover:text-danger p-1"><Trash2 className="h-4 w-4" /></button>
                        </td>
                      </tr>
                    ))}
                    {(contract.surcharges || []).length === 0 && <tr><td colSpan={5} className="p-4 text-center text-muted-foreground text-[12px]">{t("steel.contracts.details.surcharges.empty")}</td></tr>}
                  </tbody>
                </table>
              </Card>
            </div>
            
`;

const modified = content.substring(0, startIndex) + newDetails + "\n            " + content.substring(endIndex);

fs.writeFileSync('src/routes/steel/contracts/$id.tsx', modified);
