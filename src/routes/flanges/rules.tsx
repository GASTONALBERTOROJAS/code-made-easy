import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Earth, Factory, X, ChevronLeft, ChevronRight, ChevronDown, Globe2, MapPin, Save, Loader2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { COUNTRY_NAMES } from "@/lib/constants";
import { type AllocationRule } from "@/lib/types";
import { getTowerManufacturers } from "@/functions/projects";
import { getFlangesContracts, getFlangesAllocationRules, saveFlangesAllocationRules } from "@/functions/flanges-contracts";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "sonner";

const getFlagEmoji = (countryCode: string) => {
  if (!countryCode || countryCode.length !== 2) return "🌍";
  const codePoints = countryCode.toUpperCase().split('').map(char => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
};

export const Route = createFileRoute("/flanges/rules")({
  loader: async () => {
    const [manufacturers, contracts, dbRules] = await Promise.all([
      getTowerManufacturers(),
      getFlangesContracts(),
      getFlangesAllocationRules()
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
  const [expandedCountries, setExpandedCountries] = useState<Record<string, boolean>>({});

  const toggleCountry = (code: string) => {
    setExpandedCountries(prev => ({ ...prev, [code]: !prev[code] }));
  };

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
      
      await saveFlangesAllocationRules({ data: rulesToSave as any });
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
    toast.success("Prioridades asignadas automÃ¡ticamente basadas en costo logÃ­stico estimado");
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
    <PageShell
      title={t("nav.flanges.rules" as never)}
      subtitle={t("flanges.rules.desc" as never)}
    >
      <div className="space-y-6 w-full">
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[16px] font-semibold text-foreground flex items-center gap-2">
              <Earth className="h-5 w-5 text-primary" />
              {t("flanges.rules.title" as never)}
            </h3>
            <div className="flex gap-2 items-center">
              <Button variant="secondary" onClick={handleAutoAssign} className="bg-gradient-to-r from-primary to-primary-light hover:from-primary/90 hover:to-primary text-white shadow-md transition-all gap-1.5 h-9">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 4V2"/><path d="M15 16v-2"/><path d="M8 9h2"/><path d="M20 9h2"/><path d="M17.8 11.8l1.4 1.4"/><path d="M17.8 6.2l1.4-1.4"/><path d="M12.2 11.8l-1.4 1.4"/><path d="M12.2 6.2l-1.4-1.4"/><path d="m3 21 9-9"/><path d="M12.2 12.2l-1.4-1.4"/></svg>
                Auto-Asignar
              </Button>
              {hasChanges && (
                <Button onClick={handleSave} disabled={isSaving} className="bg-success hover:bg-success/90 text-white shadow-md animate-in fade-in zoom-in duration-300 h-9">
                  {isSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                  {t("common.save" as never) || "Save Changes"}
                </Button>
              )}
            </div>
          </div>
          <p className="text-[13px] text-muted-foreground mb-6 max-w-5xl leading-relaxed">
            {t("flanges.rules.desc" as never)}
            <br/><br/>
            <strong className="text-warning-dark bg-warning/10 px-1.5 py-0.5 rounded">{t("flanges.rules.note.label" as never)}</strong> {t("flanges.rules.note.text" as never)}
          </p>

          <div className="space-y-10">
            <Tabs defaultValue={defaultRegion} className="w-full">
              <TabsList className="mb-8 bg-muted/30 p-1.5 rounded-xl h-auto flex flex-wrap gap-1.5 justify-start">
                {regions.map(region => (
                  <TabsTrigger 
                    key={region} 
                    value={region}
                    className="data-[state=active]:bg-white data-[state=active]:text-primary data-[state=active]:shadow-sm rounded-lg px-6 py-2.5 text-[14px] font-medium transition-all text-muted-foreground hover:text-foreground"
                  >
                    <Globe2 className="h-4 w-4 mr-2 opacity-50" />
                    {region}
                  </TabsTrigger>
                ))}
              </TabsList>

              {regions.map(region => (
                <TabsContent key={region} value={region} className="space-y-10 mt-0 focus-visible:outline-none focus-visible:ring-0">
                  {Object.entries(manufacturersByRegion[region]).sort(([a], [b]) => a.localeCompare(b)).map(([countryCode, mList]) => {
                    const isExpanded = expandedCountries[countryCode];
                    return (
                    <div key={countryCode} className="border border-muted/40 rounded-xl bg-white shadow-sm overflow-hidden transition-all duration-300">
                      {/* Accordion Header */}
                      <button 
                        onClick={() => toggleCountry(countryCode)}
                        className="w-full flex items-center justify-between p-4 bg-muted/5 hover:bg-muted/10 transition-colors border-b border-transparent data-[expanded=true]:border-muted/30"
                        data-expanded={isExpanded}
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-xl leading-none">{getFlagEmoji(countryCode)}</span>
                          <h4 className="font-bold text-foreground text-[15px]">{COUNTRY_NAMES[countryCode] || countryCode}</h4>
                          <Badge variant="secondary" className="bg-primary/10 text-primary hover:bg-primary/20 transition-colors ml-2">
                            {mList.length} {mList.length === 1 ? "Supplier" : "Suppliers"}
                          </Badge>
                          <span className="text-muted-foreground text-[11px] font-mono ml-1">{countryCode}</span>
                        </div>
                        <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform duration-300 ${isExpanded ? "rotate-180" : ""}`} />
                      </button>

                      {/* Accordion Content */}
                      <div 
                        className={`grid transition-all duration-300 ease-in-out ${isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                      >
                        <div className="overflow-hidden">
                          <div className="p-4 space-y-3 bg-muted/5">
                            {mList.map(manufacturer => {
                              const rule = rules.find(r => r.towerManufacturerId === manufacturer.id)!;
                              const availableContracts = contracts.filter(c => !rule.prioritizedContractIds.includes(c.id));
                              
                              return (
                                <div key={rule.id} className="flex items-center gap-4 bg-white border border-muted/30 rounded-lg p-2.5 shadow-sm hover:shadow-md transition-shadow">
                                  {/* Column: [Name+ID] */}
                                  <div className="flex items-center gap-3 w-[220px] shrink-0 border-r border-muted/20 pr-4">
                                    <div className="h-8 w-8 rounded-full bg-primary/5 border border-primary/10 flex items-center justify-center shrink-0">
                                      <Factory className="h-4 w-4 text-primary" />
                                    </div>
                                    <div className="min-w-0">
                                      <h4 className="font-bold text-[13px] text-foreground leading-tight truncate">{manufacturer.name}</h4>
                                      <p className="text-[11px] text-muted-foreground truncate">{manufacturer.id}</p>
                                    </div>
                                  </div>

                                  {/* Column: [Priority] */}
                                  <div className="flex-1 flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
                                    {rule.prioritizedContractIds.length > 0 ? (
                                      rule.prioritizedContractIds.map((contractId, index) => {
                                        const contract = contracts.find(c => c.id === contractId);
                                        return (
                                          <div key={contractId} className="flex items-center gap-2 shrink-0">
                                            <div className="relative group flex items-center gap-2 bg-muted/10 border border-muted/30 rounded-md py-1.5 px-2.5 hover:border-primary/40 transition-colors">
                                              
                                              {/* Controls Overlay */}
                                              <div className="absolute -top-2.5 -right-2.5 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 bg-white shadow-md border border-muted/20 rounded-full p-0.5 z-10">
                                                <button onClick={() => handleMoveContract(rule.id, index, 'left')} disabled={index === 0} className="h-5 w-5 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-primary disabled:opacity-30 disabled:hover:text-muted-foreground disabled:hover:bg-transparent transition-colors">
                                                  <ChevronLeft className="h-3.5 w-3.5" />
                                                </button>
                                                <button onClick={() => handleMoveContract(rule.id, index, 'right')} disabled={index === rule.prioritizedContractIds.length - 1} className="h-5 w-5 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-primary disabled:opacity-30 disabled:hover:text-muted-foreground disabled:hover:bg-transparent transition-colors">
                                                  <ChevronRight className="h-3.5 w-3.5" />
                                                </button>
                                                <button onClick={() => handleRemoveContract(rule.id, contractId)} className="h-5 w-5 rounded-full hover:bg-destructive/10 flex items-center justify-center text-destructive transition-colors">
                                                  <X className="h-3.5 w-3.5" />
                                                </button>
                                              </div>

                                              <Badge variant="secondary" className="bg-primary/10 text-primary text-[10px] px-1.5 py-0 h-5 border-0 shrink-0">
                                                #{index + 1}
                                              </Badge>
                                              <div className="flex flex-col">
                                                <span className="font-bold text-[11px] text-foreground leading-none">{contract?.supplierName || t("flanges.rules.unknown" as never)}</span>
                                                <span className="text-[10px] text-muted-foreground font-mono mt-0.5">
                                                  {contract?.targetVolumeKg ? new Intl.NumberFormat("en-US").format(contract.targetVolumeKg) + "t" : "-"}
                                                </span>
                                              </div>
                                            </div>
                                            {index < rule.prioritizedContractIds.length - 1 && (
                                              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/30" />
                                            )}
                                          </div>
                                        );
                                      })
                                    ) : (
                                      <p className="text-[12px] text-muted-foreground italic px-2">
                                        {t("flanges.rules.emptyPriority" as never)}
                                      </p>
                                    )}
                                  </div>

                                  {/* Column: [Add Button] */}
                                  <div className="shrink-0 pl-4 border-l border-muted/20">
                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <Button variant="outline" size="sm" className="h-8 text-[11px] bg-white border-muted/30 shadow-sm font-medium hover:bg-muted/10">
                                          + Add
                                        </Button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end" className="w-[240px]">
                                        {availableContracts.length > 0 ? (
                                          availableContracts.map(c => (
                                            <DropdownMenuItem key={c.id} onClick={() => handleAddContract(rule.id, c.id)} className="flex flex-col items-start gap-1 p-2 cursor-pointer">
                                              <div className="flex items-center justify-between w-full">
                                                <span className="font-semibold text-[12px]">{c.supplierName}</span>
                                                <span className="text-[9px] text-muted-foreground font-bold bg-muted/50 px-1.5 py-0.5 rounded uppercase tracking-wider">{c.supplierCountry || "-"}</span>
                                              </div>
                                              <span className="text-[11px] text-muted-foreground font-mono">{new Intl.NumberFormat("en-US").format(c.targetVolumeKg)}t</span>
                                            </DropdownMenuItem>
                                          ))
                                        ) : (
                                          <div className="p-2 text-xs text-muted-foreground text-center italic">
                                            No more contracts
                                          </div>
                                        )}
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                    );
                  })}
                </TabsContent>
              ))}
            </Tabs>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
