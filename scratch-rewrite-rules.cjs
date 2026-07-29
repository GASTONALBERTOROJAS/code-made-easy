const fs = require('fs');

let content = fs.readFileSync('src/routes/steel/rules.tsx', 'utf8');

// 1. Imports
content = content.replace(
  `import { Earth, Factory, X, ChevronLeft, ChevronRight } from "lucide-react";`,
  `import { Earth, Factory, X, ChevronLeft, ChevronRight, Globe2, MapPin } from "lucide-react";`
);
content = content.replace(
  `import { \n  MOCK_ALLOCATION_RULES, \n  MOCK_MANUFACTURERS, \n  MOCK_CONTRACTS, \n  COUNTRY_NAMES,\n  type AllocationRule\n} from "@/lib/mock-data/steel-data";`,
  `import { COUNTRY_NAMES, type AllocationRule } from "@/lib/mock-data/steel-data";\nimport { getTowerManufacturers } from "@/functions/projects";\nimport { getSteelContracts } from "@/functions/steel-contracts";`
);

// 2. Route with loader
content = content.replace(
  `export const Route = createFileRoute("/steel/rules")({\n  component: RulesPage,\n});`,
  `export const Route = createFileRoute("/steel/rules")({\n  loader: async () => {\n    const [manufacturers, contracts] = await Promise.all([\n      getTowerManufacturers(),\n      getSteelContracts()\n    ]);\n    return { manufacturers, contracts };\n  },\n  component: RulesPage,\n});`
);

// 3. RulesPage State and Grouping
const oldStateBlock = `function RulesPage() {
  const { t } = useI18n();
  // Ensure every manufacturer has a rule object so they can be configured individually
  const [rules, setRules] = useState<AllocationRule[]>(() => {
    return MOCK_MANUFACTURERS.map(m => {
      const existing = MOCK_ALLOCATION_RULES.find(r => r.towerManufacturerId === m.id);
      return existing || { id: \`AR-\${m.id}\`, towerManufacturerId: m.id, prioritizedContractIds: [] };
    });
  });

  const handleAddContract = (ruleId: string, contractId: string) => {
    setRules(prev => prev.map(r => 
      r.id === ruleId 
        ? { ...r, prioritizedContractIds: [...r.prioritizedContractIds, contractId] } 
        : r
    ));
  };

  const handleRemoveContract = (ruleId: string, contractId: string) => {
    setRules(prev => prev.map(r => 
      r.id === ruleId 
        ? { ...r, prioritizedContractIds: r.prioritizedContractIds.filter(id => id !== contractId) } 
        : r
    ));
  };

  const handleMoveContract = (ruleId: string, index: number, direction: 'left' | 'right') => {
    setRules(prev => prev.map(r => {
      if (r.id !== ruleId) return r;
      const newIds = [...r.prioritizedContractIds];
      if (direction === 'left' && index > 0) {
        [newIds[index - 1], newIds[index]] = [newIds[index], newIds[index - 1]];
      } else if (direction === 'right' && index < newIds.length - 1) {
        [newIds[index], newIds[index + 1]] = [newIds[index + 1], newIds[index]];
      }
      return { ...r, prioritizedContractIds: newIds };
    }));
  };

  // Group manufacturers by country
  const manufacturersByCountry = MOCK_MANUFACTURERS.reduce((acc, m) => {
    if (!acc[m.country]) acc[m.country] = [];
    acc[m.country].push(m);
    return acc;
  }, {} as Record<string, typeof MOCK_MANUFACTURERS>);

  const countryCodes = Object.keys(manufacturersByCountry);
  const defaultCountry = countryCodes.length > 0 ? countryCodes[0] : undefined;`;

const newStateBlock = `function RulesPage() {
  const { t } = useI18n();
  const { manufacturers, contracts } = Route.useLoaderData();

  const [rules, setRules] = useState<AllocationRule[]>(() => {
    return manufacturers.map(m => {
      return { id: \`AR-\${m.id}\`, towerManufacturerId: m.id, prioritizedContractIds: [] };
    });
  });

  const handleAddContract = (ruleId: string, contractId: string) => {
    setRules(prev => prev.map(r => 
      r.id === ruleId 
        ? { ...r, prioritizedContractIds: [...r.prioritizedContractIds, contractId] } 
        : r
    ));
  };

  const handleRemoveContract = (ruleId: string, contractId: string) => {
    setRules(prev => prev.map(r => 
      r.id === ruleId 
        ? { ...r, prioritizedContractIds: r.prioritizedContractIds.filter(id => id !== contractId) } 
        : r
    ));
  };

  const handleMoveContract = (ruleId: string, index: number, direction: 'left' | 'right') => {
    setRules(prev => prev.map(r => {
      if (r.id !== ruleId) return r;
      const newIds = [...r.prioritizedContractIds];
      if (direction === 'left' && index > 0) {
        [newIds[index - 1], newIds[index]] = [newIds[index], newIds[index - 1]];
      } else if (direction === 'right' && index < newIds.length - 1) {
        [newIds[index], newIds[index + 1]] = [newIds[index + 1], newIds[index]];
      }
      return { ...r, prioritizedContractIds: newIds };
    }));
  };

  // Group manufacturers by Region -> Country
  const manufacturersByRegion = manufacturers.reduce((acc, m) => {
    const region = m.region && m.region !== "null" ? m.region : "Global";
    if (!acc[region]) acc[region] = {};
    if (!acc[region][m.country]) acc[region][m.country] = [];
    acc[region][m.country].push(m);
    return acc;
  }, {} as Record<string, Record<string, typeof manufacturers>>);

  const regions = Object.keys(manufacturersByRegion).sort();
  const defaultRegion = regions.length > 0 ? regions[0] : undefined;`;

content = content.replace(oldStateBlock, newStateBlock);

// 4. Update the layout entirely by targeting from the Tabs start to the Tabs end
const oldTabsSection = `<Tabs defaultValue={defaultCountry} className="w-full">
              <TabsList className="mb-6 bg-muted/30 p-1.5 rounded-xl h-auto flex flex-wrap gap-1.5 justify-start">
                {countryCodes.map(code => (
                  <TabsTrigger 
                    key={code} 
                    value={code}
                    className="data-[state=active]:bg-white data-[state=active]:text-primary data-[state=active]:shadow-sm rounded-lg px-4 py-2 text-[13px] font-medium transition-all text-muted-foreground hover:text-foreground"
                  >
                    <Earth className="h-3.5 w-3.5 mr-2 opacity-50" />
                    Tower Manufacturers in {COUNTRY_NAMES[code] || code}
                  </TabsTrigger>
                ))}
              </TabsList>

              {Object.entries(manufacturersByCountry).map(([countryCode, mList]) => (
                <TabsContent key={countryCode} value={countryCode} className="space-y-4 mt-0 focus-visible:outline-none focus-visible:ring-0">
                  <div className="grid grid-cols-1 gap-6">
                    {mList.map(manufacturer => {
                      const rule = rules.find(r => r.towerManufacturerId === manufacturer.id)!;
                      const availableContracts = MOCK_CONTRACTS.filter(c => !rule.prioritizedContractIds.includes(c.id));
                      
                      return (
                        <div key={rule.id} className="border border-muted/30 rounded-xl overflow-hidden bg-muted/5 shadow-sm">
                          <div className="bg-white px-5 py-3 border-b border-muted/30 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                                <Factory className="h-4 w-4 text-primary" />
                              </div>
                              <div>
                                <h4 className="font-semibold text-[14px] text-foreground">{manufacturer.name}</h4>
                                <p className="text-[12px] text-muted-foreground">{t("steel.rules.id" as never)} {manufacturer.id}</p>
                              </div>
                            </div>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="sm" className="h-8 text-[12px] bg-white border-muted/30 shadow-sm">
                                  {t("steel.rules.addContract" as never)}
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-[240px]">
                                {availableContracts.length > 0 ? (
                                  availableContracts.map(c => (
                                    <DropdownMenuItem key={c.id} onClick={() => handleAddContract(rule.id, c.id)} className="flex flex-col items-start gap-1 p-2 cursor-pointer">
                                      <div className="flex items-center justify-between w-full">
                                        <span className="font-semibold">{c.supplierName}</span>
                                        <span className="text-[10px] text-muted-foreground font-mono bg-muted/50 px-1 rounded">{c.id}</span>
                                      </div>
                                      <span className="text-[11px] text-muted-foreground">{t("steel.rules.volume" as never)} {new Intl.NumberFormat("en-US").format(c.targetVolumeT)}t</span>
                                    </DropdownMenuItem>
                                  ))
                                ) : (
                                  <div className="p-2 text-xs text-muted-foreground text-center">
                                    No more contracts available
                                  </div>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                          
                          <div className="p-5">
                            {rule.prioritizedContractIds.length > 0 ? (
                              <div className="flex gap-2 w-full overflow-x-auto pt-3 pr-3 pb-2 -mt-3 -mr-3">
                                {rule.prioritizedContractIds.map((contractId, index) => {
                                  const contract = MOCK_CONTRACTS.find(c => c.id === contractId);
                                  return (
                                    <div key={contractId} className="flex-shrink-0 flex items-center gap-2 group mt-3 mr-3">
                                      <div className="relative flex flex-col gap-1.5 w-[300px] bg-white border border-border/50 rounded-lg p-3 shadow-sm hover:border-primary/30 transition-all">
                                        
                                        {/* Controls Overlay */}
                                        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 bg-white shadow-sm border border-muted/30 rounded-full p-0.5 z-10">
                                          <button onClick={() => handleMoveContract(rule.id, index, 'left')} disabled={index === 0} className="h-5 w-5 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-primary disabled:opacity-50 disabled:hover:text-muted-foreground disabled:hover:bg-transparent transition-colors">
                                            <ChevronLeft className="h-3.5 w-3.5" />
                                          </button>
                                          <button onClick={() => handleMoveContract(rule.id, index, 'right')} disabled={index === rule.prioritizedContractIds.length - 1} className="h-5 w-5 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-primary disabled:opacity-50 disabled:hover:text-muted-foreground disabled:hover:bg-transparent transition-colors">
                                            <ChevronRight className="h-3.5 w-3.5" />
                                          </button>
                                          <button onClick={() => handleRemoveContract(rule.id, contractId)} className="h-5 w-5 rounded-full hover:bg-destructive/10 flex items-center justify-center text-destructive transition-colors ml-0.5">
                                            <X className="h-3.5 w-3.5" />
                                          </button>
                                        </div>

                                        <div className="flex items-center justify-between gap-2">
                                          <Badge variant="secondary" className="bg-primary/10 text-primary text-[10px] px-1.5 py-0 border-0 shrink-0">
                                            {t("steel.rules.priority" as never)} {index + 1}
                                          </Badge>
                                          <span className="font-mono text-[11px] font-semibold text-muted-foreground truncate">{contractId}</span>
                                        </div>
                                        <p className="font-semibold text-[13px] text-foreground mt-1 truncate pr-4">{contract?.supplierName || t("steel.rules.unknown" as never)}</p>
                                        <div className="flex justify-between items-center text-[11px] text-muted-foreground mt-1 border-t border-muted/20 pt-2">
                                          <span>{t("steel.rules.incoterm" as never)} {contract?.incoterm || "N/A"}</span>
                                          <span className="font-mono">{contract?.targetVolumeT ? new Intl.NumberFormat("en-US").format(contract.targetVolumeT) + "t" : "-"}</span>
                                        </div>
                                      </div>
                                      {index < rule.prioritizedContractIds.length - 1 && (
                                        <div className="text-muted-foreground/30 h-px w-6 border-b border-dashed border-muted-foreground/30"></div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="text-[13px] text-muted-foreground italic bg-white p-4 rounded-lg border border-dashed border-muted/30 text-center">
                                {t("steel.rules.emptyPriority" as never)}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </TabsContent>
              ))}
            </Tabs>`;

const newTabsSection = `<Tabs defaultValue={defaultRegion} className="w-full">
              <TabsList className="mb-8 bg-muted/30 p-1.5 rounded-xl h-auto flex flex-wrap gap-1.5 justify-start">
                {regions.map(region => (
                  <TabsTrigger 
                    key={region} 
                    value={region}
                    className="data-[state=active]:bg-white data-[state=active]:text-primary data-[state=active]:shadow-sm rounded-lg px-6 py-2.5 text-[14px] font-medium transition-all text-muted-foreground hover:text-foreground"
                  >
                    <Globe2 className="h-4 w-4 mr-2 opacity-50" />
                    {region} Region
                  </TabsTrigger>
                ))}
              </TabsList>

              {regions.map(region => (
                <TabsContent key={region} value={region} className="space-y-10 mt-0 focus-visible:outline-none focus-visible:ring-0">
                  {Object.entries(manufacturersByRegion[region]).sort(([a], [b]) => a.localeCompare(b)).map(([countryCode, mList]) => (
                    <div key={countryCode} className="space-y-4">
                      <div className="flex items-center gap-2 border-b border-muted/50 pb-2">
                        <MapPin className="h-4 w-4 text-muted-foreground" />
                        <h4 className="font-semibold text-muted-foreground uppercase text-xs tracking-wider">{COUNTRY_NAMES[countryCode] || countryCode}</h4>
                      </div>
                      <div className="grid grid-cols-1 gap-6">
                        {mList.map(manufacturer => {
                          const rule = rules.find(r => r.towerManufacturerId === manufacturer.id)!;
                          const availableContracts = contracts.filter(c => !rule.prioritizedContractIds.includes(c.id));
                          
                          return (
                            <div key={rule.id} className="border border-muted/30 rounded-xl overflow-hidden bg-muted/5 shadow-sm">
                              <div className="bg-white px-5 py-3 border-b border-muted/30 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                  <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                                    <Factory className="h-4 w-4 text-primary" />
                                  </div>
                                  <div>
                                    <h4 className="font-semibold text-[14px] text-foreground">{manufacturer.name}</h4>
                                    <p className="text-[12px] text-muted-foreground">{t("steel.rules.id" as never)} {manufacturer.id}</p>
                                  </div>
                                </div>
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant="outline" size="sm" className="h-8 text-[12px] bg-white border-muted/30 shadow-sm">
                                      {t("steel.rules.addContract" as never)}
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-[240px]">
                                    {availableContracts.length > 0 ? (
                                      availableContracts.map(c => (
                                        <DropdownMenuItem key={c.id} onClick={() => handleAddContract(rule.id, c.id)} className="flex flex-col items-start gap-1 p-2 cursor-pointer">
                                          <div className="flex items-center justify-between w-full">
                                            <span className="font-semibold">{c.supplierName}</span>
                                            <span className="text-[10px] text-muted-foreground font-semibold bg-muted/50 px-1.5 py-0.5 rounded uppercase tracking-wider">{c.supplierCountry || "-"}</span>
                                          </div>
                                          <span className="text-[11px] text-muted-foreground">{t("steel.rules.volume" as never)} {new Intl.NumberFormat("en-US").format(c.targetVolumeT)}t</span>
                                        </DropdownMenuItem>
                                      ))
                                    ) : (
                                      <div className="p-2 text-xs text-muted-foreground text-center">
                                        No more contracts available
                                      </div>
                                    )}
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                              
                              <div className="p-5">
                                {rule.prioritizedContractIds.length > 0 ? (
                                  <div className="flex gap-2 w-full overflow-x-auto pt-3 pr-3 pb-2 -mt-3 -mr-3">
                                    {rule.prioritizedContractIds.map((contractId, index) => {
                                      const contract = contracts.find(c => c.id === contractId);
                                      return (
                                        <div key={contractId} className="flex-shrink-0 flex items-center gap-2 group mt-3 mr-3">
                                          <div className="relative flex flex-col gap-1.5 w-[300px] bg-white border border-border/50 rounded-lg p-3 shadow-sm hover:border-primary/30 transition-all">
                                            
                                            {/* Controls Overlay */}
                                            <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 bg-white shadow-sm border border-muted/30 rounded-full p-0.5 z-10">
                                              <button onClick={() => handleMoveContract(rule.id, index, 'left')} disabled={index === 0} className="h-5 w-5 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-primary disabled:opacity-50 disabled:hover:text-muted-foreground disabled:hover:bg-transparent transition-colors">
                                                <ChevronLeft className="h-3.5 w-3.5" />
                                              </button>
                                              <button onClick={() => handleMoveContract(rule.id, index, 'right')} disabled={index === rule.prioritizedContractIds.length - 1} className="h-5 w-5 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-primary disabled:opacity-50 disabled:hover:text-muted-foreground disabled:hover:bg-transparent transition-colors">
                                                <ChevronRight className="h-3.5 w-3.5" />
                                              </button>
                                              <button onClick={() => handleRemoveContract(rule.id, contractId)} className="h-5 w-5 rounded-full hover:bg-destructive/10 flex items-center justify-center text-destructive transition-colors ml-0.5">
                                                <X className="h-3.5 w-3.5" />
                                              </button>
                                            </div>

                                            <div className="flex items-center justify-between gap-2">
                                              <Badge variant="secondary" className="bg-primary/10 text-primary text-[10px] px-1.5 py-0 border-0 shrink-0">
                                                {t("steel.rules.priority" as never)} {index + 1}
                                              </Badge>
                                              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{contract?.supplierCountry || "-"}</span>
                                            </div>
                                            <p className="font-semibold text-[13px] text-foreground mt-1 truncate pr-4">{contract?.supplierName || t("steel.rules.unknown" as never)}</p>
                                            <div className="flex justify-between items-center text-[11px] text-muted-foreground mt-1 border-t border-muted/20 pt-2">
                                              <span>{t("steel.rules.incoterm" as never)} {contract?.incoterm || "N/A"}</span>
                                              <span className="font-mono">{contract?.targetVolumeT ? new Intl.NumberFormat("en-US").format(contract.targetVolumeT) + "t" : "-"}</span>
                                            </div>
                                          </div>
                                          {index < rule.prioritizedContractIds.length - 1 && (
                                            <div className="text-muted-foreground/30 h-px w-6 border-b border-dashed border-muted-foreground/30"></div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <p className="text-[13px] text-muted-foreground italic bg-white p-4 rounded-lg border border-dashed border-muted/30 text-center">
                                    {t("steel.rules.emptyPriority" as never)}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </TabsContent>
              ))}
            </Tabs>`;

content = content.replace(oldTabsSection, newTabsSection);

fs.writeFileSync('src/routes/steel/rules.tsx', content);
