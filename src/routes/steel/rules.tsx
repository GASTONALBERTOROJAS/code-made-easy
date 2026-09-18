import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Earth, Factory, ChevronLeft, ChevronRight, Globe2, MapPin, Save, Loader2, Plus, Trash2, Check, AlertTriangle } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { COUNTRY_NAMES } from "@/lib/constants";
import { type AllocationRule } from "@/lib/types";
import { getTowerManufacturers } from "@/functions/projects";
import { getSteelContracts, getAllocationRules, saveAllocationRules } from "@/functions/steel-contracts";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "sonner";

export const Route = createFileRoute("/steel/rules")({
  loader: async () => {
    const [manufacturers, contracts, dbRules] = await Promise.all([
      getTowerManufacturers(),
      getSteelContracts(),
      getAllocationRules()
    ]);
    return { manufacturers, contracts, dbRules };
  },
  component: RulesPage,
});

function RulesPage() {
  const { t } = useI18n();
  const { manufacturers, contracts, dbRules } = Route.useLoaderData();

  const [rules, setRules] = useState<AllocationRule[]>(() => {
    return manufacturers.map(m => {
      // Find rules for this manufacturer in DB and sort by priority
      const mRules = dbRules
        .filter(r => r.towerManufacturerId === m.id)
        .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
      
      const prioritizedContractIds = mRules.map(r => r.contractId).filter(Boolean) as string[];
      
      return { id: `AR-${m.id}`, towerManufacturerId: m.id, prioritizedContractIds };
    });
  });
  
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  const handleSave = async () => {
    try {
      setIsSaving(true);
      const rulesToSave = rules.flatMap(r => 
        r.prioritizedContractIds.map((cId, i) => ({
          towerManufacturerId: r.towerManufacturerId,
          contractId: cId,
          priority: i + 1
        }))
      );
      
      await saveAllocationRules({ data: rulesToSave as any });
      setHasChanges(false);
      toast.success(t("common.saved" as never) || "Saved successfully");
    } catch (e) {
      toast.error(t("common.error" as never) || "Error saving");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddContract = (ruleId: string, contractId: string) => {
    setRules(prev => prev.map(r => 
      r.id === ruleId 
        ? { ...r, prioritizedContractIds: [...r.prioritizedContractIds, contractId] } 
        : r
    ));
    setHasChanges(true);
  };

  const handleRemoveContract = (ruleId: string, contractId: string) => {
    setRules(prev => prev.map(r => 
      r.id === ruleId 
        ? { ...r, prioritizedContractIds: r.prioritizedContractIds.filter(id => id !== contractId) } 
        : r
    ));
    setHasChanges(true);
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
    setHasChanges(true);
  };

  const handleAutoAssign = () => {
    setRules(prev => prev.map(r => {
      const mContracts = contracts.filter(c => 
        c.status === "active" && 
        c.allowedManufacturers.some(m => m.manufacturerId === r.towerManufacturerId)
      );

      mContracts.sort((a, b) => {
        const aMfr = a.allowedManufacturers.find(m => m.manufacturerId === r.towerManufacturerId);
        const bMfr = b.allowedManufacturers.find(m => m.manufacturerId === r.towerManufacturerId);
        
        const aBase = a.currencies?.find((c: any) => c.currency === "EUR")?.basePrice || 0;
        const bBase = b.currencies?.find((c: any) => c.currency === "EUR")?.basePrice || 0;
        
        const aCost = aBase + (aMfr?.freightCost || 0);
        const bCost = bBase + (bMfr?.freightCost || 0);
        
        return aCost - bCost;
      });

      return { ...r, prioritizedContractIds: mContracts.map(c => c.id) };
    }));
    setHasChanges(true);
    toast.success("Prioridades asignadas automáticamente basadas en costo logístico estimado");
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
  const defaultRegion = regions.length > 0 ? regions[0] : undefined;

  return (
    <PageShell title={t("nav.steel.rules" as never)}>
      <div className="space-y-6 w-full pb-12">
        
        {/* Modern Header mimicking Flanges Rule Builder */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-[var(--shadow-card)]">
          <div>
            <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
              <Earth className="h-5 w-5 text-primary" />
              {t("steel.rules.title" as never)}
            </h2>
            <p className="text-muted-foreground mt-1 text-sm max-w-3xl">
              {t("steel.rules.desc" as never)}
            </p>
            <div className="mt-2 text-[13px]">
              <strong className="text-warning-dark bg-warning/10 px-1.5 py-0.5 rounded">{t("steel.rules.note.label" as never)}</strong> <span className="text-muted-foreground">{t("steel.rules.note.text" as never)}</span>
            </div>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <Button variant="secondary" onClick={handleAutoAssign} className="bg-white border border-slate-200 text-slate-700 shadow-sm hover:bg-slate-50 transition-all gap-1.5 h-9">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 4V2"/><path d="M15 16v-2"/><path d="M8 9h2"/><path d="M20 9h2"/><path d="M17.8 11.8l1.4 1.4"/><path d="M17.8 6.2l1.4-1.4"/><path d="M12.2 11.8l-1.4 1.4"/><path d="M12.2 6.2l-1.4-1.4"/><path d="m3 21 9-9"/><path d="M12.2 12.2l-1.4-1.4"/></svg>
              Auto-Asignar
            </Button>
            {hasChanges && (
              <Button onClick={handleSave} disabled={isSaving} className="gap-2 h-9 bg-success hover:bg-success/90 text-white shadow-md animate-in fade-in zoom-in duration-300">
                {isSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4" />}
                {t("common.save" as never) || "Save Changes"}
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-10 mt-6">
          <Tabs defaultValue={defaultRegion} className="w-full">
            {/* Minimalist Tabs resembling Flanges Component Filter */}
            <TabsList className="mb-6 bg-transparent p-0 h-auto flex flex-wrap gap-2 justify-start border-b border-border/50 w-full rounded-none">
              {regions.map(region => (
                <TabsTrigger 
                  key={region} 
                  value={region}
                  className="data-[state=active]:bg-transparent data-[state=active]:border-primary data-[state=active]:text-primary data-[state=active]:shadow-none border-b-2 border-transparent rounded-none px-4 py-2.5 text-[14px] font-semibold transition-all text-muted-foreground hover:text-foreground"
                >
                  <Globe2 className="h-4 w-4 mr-2 opacity-70" />
                  {region}
                </TabsTrigger>
              ))}
            </TabsList>

            {regions.map(region => (
              <TabsContent key={region} value={region} className="space-y-8 mt-0 focus-visible:outline-none focus-visible:ring-0">
                {Object.entries(manufacturersByRegion[region]).sort(([a], [b]) => a.localeCompare(b)).map(([countryCode, mList]) => (
                  <div key={countryCode} className="space-y-4">
                    {/* Country Header */}
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center border border-slate-200">
                        <MapPin className="h-4 w-4 text-slate-500" />
                      </div>
                      <h4 className="font-bold text-slate-800 uppercase text-sm tracking-wider">{COUNTRY_NAMES[countryCode] || countryCode}</h4>
                    </div>
                    
                    {/* List of Manufacturers in Country as an Accordion */}
                    <Accordion type="multiple" className="grid grid-cols-1 gap-5 pl-4 md:pl-10 border-l-2 border-slate-100 ml-4">
                      {mList.map(manufacturer => {
                        const rule = rules.find(r => r.towerManufacturerId === manufacturer.id)!;
                        const availableContracts = contracts.filter(c => !rule.prioritizedContractIds.includes(c.id));
                        
                        return (
                          <AccordionItem value={rule.id} key={rule.id} className="bg-white rounded-2xl border border-slate-200 shadow-[var(--shadow-card)] overflow-hidden transition-all hover:shadow-md hover:border-indigo-200/50 border-b-0 data-[state=open]:border-indigo-300">
                            
                            {/* Card Header (Modern Style with Accordion Trigger) */}
                            <div className="bg-slate-50/50 pr-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                              
                              <AccordionTrigger className="hover:no-underline px-5 py-4 flex-1 text-left">
                                <div className="flex items-center gap-3">
                                  <div className="h-10 w-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 shadow-2xs">
                                    <Factory className="h-5 w-5 text-indigo-600" />
                                  </div>
                                  <div>
                                    <h4 className="font-bold text-[15px] text-slate-900">{manufacturer.name}</h4>
                                    <div className="flex items-center gap-2 mt-0.5">
                                      <span className="text-[11px] font-medium text-slate-500 bg-white border border-slate-200 px-1.5 py-0.5 rounded shadow-2xs">ID: {manufacturer.id}</span>
                                      {rule.prioritizedContractIds.length > 0 && (
                                        <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded flex items-center gap-1">
                                          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>
                                          {rule.prioritizedContractIds.length} Asignados
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </AccordionTrigger>
                              
                              {/* Add Contract Button (Kept out of trigger to not expand accordion when clicked) */}
                              <div onClick={(e) => e.stopPropagation()} className="pb-4 sm:pb-0 px-5 sm:px-0">
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant="outline" size="sm" className="h-9 text-[13px] font-semibold bg-white border-slate-200 shadow-sm hover:bg-slate-50 hover:text-indigo-700 hover:border-indigo-200 transition-colors">
                                      <Plus className="h-4 w-4 mr-1.5" />
                                      {t("steel.rules.addContract" as never)}
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-[300px] p-2 rounded-xl shadow-xl border-slate-200">
                                    <div className="mb-2 px-2 pb-2 border-b border-slate-100">
                                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Contratos Disponibles</p>
                                    </div>
                                    {availableContracts.length > 0 ? (
                                      <div className="max-h-[300px] overflow-y-auto pr-1">
                                        {availableContracts.map(c => (
                                          <DropdownMenuItem key={c.id} onClick={() => handleAddContract(rule.id, c.id)} className="flex flex-col items-start gap-1 p-2.5 cursor-pointer rounded-lg mb-1 focus:bg-indigo-50 focus:text-indigo-900 group transition-colors">
                                            <div className="flex items-center justify-between w-full">
                                              <span className="font-bold text-[13px] text-slate-800 group-hover:text-indigo-700">{c.supplierName}</span>
                                              <span className="text-[10px] font-bold text-slate-500 bg-white border border-slate-200 px-1.5 py-0.5 rounded uppercase tracking-wider shadow-2xs group-hover:border-indigo-200 group-hover:bg-indigo-50 group-hover:text-indigo-600">{c.supplierCountry || "-"}</span>
                                            </div>
                                            <div className="flex items-center justify-between w-full mt-1">
                                              <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">{c.incoterm || "N/A"}</span>
                                              <span className="text-[11px] font-semibold text-slate-600 font-mono">{c.targetVolumeT ? new Intl.NumberFormat("en-US").format(c.targetVolumeT) + "t" : "-"}</span>
                                            </div>
                                          </DropdownMenuItem>
                                        ))}
                                      </div>
                                    ) : (
                                      <div className="p-4 text-xs font-medium text-slate-500 text-center flex flex-col items-center gap-2">
                                        <Check className="h-6 w-6 text-emerald-500" />
                                        Todos los contratos asignados
                                      </div>
                                    )}
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </div>
                            
                            {/* Card Body (Priorities inside AccordionContent) */}
                            <AccordionContent className="p-5 bg-white border-t border-slate-100">
                              {rule.prioritizedContractIds.length > 0 ? (
                                <div className="flex gap-4 w-full overflow-x-auto pb-4 snap-x">
                                  {rule.prioritizedContractIds.map((contractId, index) => {
                                    const contract = contracts.find(c => c.id === contractId);
                                    return (
                                      <div key={contractId} className="flex-shrink-0 flex flex-col group snap-start relative pt-2">
                                        
                                        {/* Connector Line (except first) */}
                                        {index > 0 && (
                                          <div className="absolute top-1/2 -left-4 w-4 h-px bg-slate-200 border-t border-dashed border-slate-300"></div>
                                        )}

                                        {/* Contract Card */}
                                        <div className="relative flex flex-col gap-2.5 w-[260px] bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:border-indigo-300 hover:shadow-md transition-all">
                                          
                                          {/* Priority Badge */}
                                          <div className="absolute -top-3 -left-3 h-7 w-7 rounded-full bg-slate-800 text-white flex items-center justify-center text-xs font-bold shadow-md border-2 border-white z-10 group-hover:bg-indigo-600 transition-colors">
                                            {index + 1}
                                          </div>

                                          {/* Controls Overlay (Hover) */}
                                          <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 bg-white/90 backdrop-blur-sm shadow-sm border border-slate-200 rounded-lg p-0.5 z-20">
                                            <button onClick={() => handleMoveContract(rule.id, index, 'left')} disabled={index === 0} className="h-6 w-6 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-slate-500 disabled:hover:bg-transparent transition-colors">
                                              <ChevronLeft className="h-4 w-4" />
                                            </button>
                                            <button onClick={() => handleMoveContract(rule.id, index, 'right')} disabled={index === rule.prioritizedContractIds.length - 1} className="h-6 w-6 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-slate-500 disabled:hover:bg-transparent transition-colors">
                                              <ChevronRight className="h-4 w-4" />
                                            </button>
                                            <div className="w-px h-4 bg-slate-200 mx-0.5"></div>
                                            <button onClick={() => handleRemoveContract(rule.id, contractId)} className="h-6 w-6 rounded-md hover:bg-red-50 flex items-center justify-center text-red-500 transition-colors">
                                              <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                          </div>

                                          {/* Content */}
                                          <div className="flex flex-col pt-1">
                                            <div className="flex items-center justify-between gap-2 mb-1">
                                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{contract?.supplierCountry || "-"}</span>
                                              <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded uppercase">{contract?.incoterm || "N/A"}</span>
                                            </div>
                                            <h5 className="font-bold text-[14px] text-slate-900 truncate" title={contract?.supplierName}>{contract?.supplierName || t("steel.rules.unknown" as never)}</h5>
                                          </div>
                                          
                                          <div className="flex items-end justify-between mt-1 pt-3 border-t border-slate-100">
                                            <div className="flex flex-col">
                                              <span className="text-[10px] font-medium text-slate-400 uppercase">{t("steel.rules.volume" as never)}</span>
                                              <span className="text-[13px] font-bold text-slate-700 font-mono">{contract?.targetVolumeT ? new Intl.NumberFormat("en-US").format(contract.targetVolumeT) + " t" : "-"}</span>
                                            </div>
                                            <div className="flex flex-col items-end">
                                              <span className="text-[10px] font-medium text-slate-400 uppercase">Contrato</span>
                                              <Badge variant="secondary" className="bg-slate-100 text-slate-600 border-0 font-semibold px-1.5 text-[10px] uppercase truncate max-w-[80px]" title={contract?.contractName || contract?.id}>
                                                {contract?.contractName || contract?.id.split('-')[0]}
                                              </Badge>
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="flex flex-col items-center justify-center p-8 bg-slate-50/50 rounded-xl border border-dashed border-slate-200 text-center">
                                  <AlertTriangle className="h-8 w-8 text-amber-400 mb-3" />
                                  <p className="text-[14px] font-semibold text-slate-700">
                                    {t("steel.rules.emptyPriority" as never)}
                                  </p>
                                  <p className="text-[12px] text-slate-500 mt-1 max-w-sm">
                                    Agrega contratos a este fabricante para establecer el orden de prioridad de suministro.
                                  </p>
                                </div>
                              )}
                            </AccordionContent>
                          </AccordionItem>
                        );
                      })}
                    </Accordion>
                  </div>
                ))}
              </TabsContent>
            ))}
          </Tabs>
        </div>
      </div>
    </PageShell>
  );
}
