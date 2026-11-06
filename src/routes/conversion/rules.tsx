import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Earth, Factory, X, ChevronLeft, ChevronRight, MapPin, Save, Loader2, Plus } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { getTowerManufacturers } from "@/functions/projects";
import { getConversionAllocationRules, updateConversionAllocationRules, getDestinationCountries, getConversionGsmRules, getCountryProjectStats } from "@/functions/conversion-rules";
import { GsmAllocationTab } from "@/components/conversion/gsm-allocation-tab";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { getConversionCapacities, getConversionLogisticsRoutes } from "@/functions/conversion-capacity";
import { CapacityProfileTab } from "@/components/conversion/capacity-profile";
import { COUNTRY_NAMES } from "@/lib/constants";

export const Route = createFileRoute("/conversion/rules")({
  loader: async () => {
    const [manufacturers, destinationCountries, dbRules, dbCapacities, dbRoutes, dbGsmRules, countryStats] = await Promise.all([
      getTowerManufacturers().catch(() => []),
      getDestinationCountries().catch(() => []),
      getConversionAllocationRules().catch(() => []),
      getConversionCapacities().catch(() => []),
      getConversionLogisticsRoutes().catch(() => []),
      getConversionGsmRules().catch(() => []),
      getCountryProjectStats().catch(() => []),
    ]);
    return {
      manufacturers: manufacturers ?? [],
      destinationCountries: destinationCountries ?? [],
      dbRules: dbRules ?? [],
      dbCapacities: dbCapacities ?? [],
      dbRoutes: dbRoutes ?? [],
      dbGsmRules: dbGsmRules ?? [],
      countryStats: countryStats ?? [],
    };
  },
  component: RulesPage,
});

type AllocationRule = {
  id: string;
  towerManufacturerId: string;
  prioritizedDestinationCountries: string[];
};

function RulesPage() {
  const { t } = useI18n();
  const loaderData = Route.useLoaderData();
  const manufacturers: any[] = loaderData?.manufacturers ?? [];
  const destinationCountries: string[] = loaderData?.destinationCountries ?? [];
  const dbRules: any[] = loaderData?.dbRules ?? [];

  const [rules, setRules] = useState<AllocationRule[]>(() => {
    return manufacturers.map(m => {
      const mRules = Array.isArray(dbRules)
        ? dbRules
            .filter((r: any) => r.towerManufacturerId === m.id)
            .sort((a: any, b: any) => (a.priority ?? 0) - (b.priority ?? 0))
        : [];

      const prioritizedDestinationCountries = mRules
        .map((r: any) => r.destinationCountry)
        .filter(Boolean) as string[];

      return { id: `AR-${m.id}`, towerManufacturerId: m.id, prioritizedDestinationCountries };
    });
  });

  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  const handleSave = async () => {
    try {
      setIsSaving(true);
      const rulesToSave = rules.flatMap(r =>
        r.prioritizedDestinationCountries.map((country, i) => ({
          towerManufacturerId: r.towerManufacturerId,
          destinationCountry: country,
          priority: i + 1
        }))
      );
      await updateConversionAllocationRules({ data: rulesToSave as any });
      setHasChanges(false);
      toast.success("Allocation rules saved successfully");
    } catch (e) {
      toast.error("Error saving rules");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddCountry = (ruleId: string, country: string) => {
    setRules(prev => prev.map(r => {
      if (r.id === ruleId) {
        return { ...r, prioritizedDestinationCountries: [...r.prioritizedDestinationCountries, country] };
      }
      return r;
    }));
    setHasChanges(true);
  };

  const handleRemoveCountry = (ruleId: string, country: string) => {
    setRules(prev => prev.map(r => {
      if (r.id === ruleId) {
        return { ...r, prioritizedDestinationCountries: r.prioritizedDestinationCountries.filter(c => c !== country) };
      }
      return r;
    }));
    setHasChanges(true);
  };

  const handleMoveCountry = (ruleId: string, index: number, direction: 'left' | 'right') => {
    setRules(prev => prev.map(r => {
      if (r.id === ruleId) {
        const next = [...r.prioritizedDestinationCountries];
        if (direction === 'left' && index > 0) {
          [next[index - 1], next[index]] = [next[index], next[index - 1]];
        } else if (direction === 'right' && index < next.length - 1) {
          [next[index + 1], next[index]] = [next[index], next[index + 1]];
        }
        return { ...r, prioritizedDestinationCountries: next };
      }
      return r;
    }));
    setHasChanges(true);
  };

  const manufacturersByRegion = manufacturers.reduce((acc: any, m: any) => {
    const region = m.region && m.region !== "null" ? m.region : "Global";
    if (!acc[region]) acc[region] = {};
    const country = m.country && m.country !== "null" ? m.country : "XX";
    if (!acc[region][country]) acc[region][country] = [];
    acc[region][country].push(m);
    return acc;
  }, {});

  const regions = Object.keys(manufacturersByRegion).sort();
  const defaultRegion = regions.length > 0 ? regions[0] : undefined;

  return (
    <PageShell
      title="Allocation Rules - Conversion"
      subtitle="Allocate responsible GSM per project country and configure technical capacity and supply rules."
    >
      <div className="space-y-6 max-w-[1400px] mx-auto pb-10">
        <Tabs defaultValue="gsm" className="w-full">
          <div className="flex items-center justify-between mb-6">
            <TabsList className="grid w-[600px] grid-cols-3">
              <TabsTrigger value="gsm">GSM Allocation</TabsTrigger>
              <TabsTrigger value="capacity">Capacity Profiles</TabsTrigger>
              <TabsTrigger value="countries">Manufacturer Rules</TabsTrigger>
            </TabsList>
            
            <div className="hidden has-[#countries-tab-content[data-state=active]]:block">
              {hasChanges && (
                <Button onClick={handleSave} disabled={isSaving} className="bg-success hover:bg-success/90 text-white shadow-md animate-in fade-in zoom-in duration-300 h-9">
                  {isSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                  Save Changes
                </Button>
              )}
            </div>
          </div>

          <TabsContent value="gsm" className="m-0 mt-4 focus-visible:outline-none">
            <GsmAllocationTab
              initialGsmRules={loaderData?.dbGsmRules ?? []}
              destinationCountries={destinationCountries}
              countryStats={loaderData?.countryStats ?? []}
            />
          </TabsContent>

          <TabsContent value="capacity" className="m-0 mt-4 focus-visible:outline-none">
            <CapacityProfileTab manufacturers={manufacturers} initialCapacities={loaderData?.dbCapacities ?? []} initialRoutes={loaderData?.dbRoutes ?? []} />
          </TabsContent>

          <TabsContent id="countries-tab-content" value="countries" className="m-0 mt-4 focus-visible:outline-none">
            {manufacturers.length === 0 ? (
              <Card className="shadow-sm border-border">
                <div className="p-12 text-center text-muted-foreground">
                  <Factory className="h-12 w-12 mx-auto mb-4 opacity-30" />
                  <p className="text-[15px]">No manufacturers found in Master Schedule.</p>
                </div>
              </Card>
            ) : (
              <Card className="shadow-sm border-border">
                <div className="p-6">
                  <Tabs defaultValue={defaultRegion} className="w-full">
                    <TabsList className="mb-8 bg-muted/30 p-1.5 rounded-xl h-auto flex flex-wrap gap-1.5 justify-start">
                      {regions.map(region => (
                        <TabsTrigger
                          key={region}
                          value={region}
                          className="data-[state=active]:bg-white data-[state=active]:text-primary data-[state=active]:shadow-sm rounded-lg px-6 py-2.5 text-[14px] font-medium transition-all text-muted-foreground hover:text-foreground"
                        >
                          <Earth className="h-4 w-4 mr-2 opacity-50" />
                          {region}
                        </TabsTrigger>
                      ))}
                    </TabsList>

                    {regions.map(region => (
                      <TabsContent key={region} value={region} className="space-y-10 mt-0 focus-visible:outline-none focus-visible:ring-0">
                        {Object.entries(manufacturersByRegion[region]).sort(([a], [b]) => a.localeCompare(b)).map(([countryCode, mList]: [string, any]) => (
                          <div key={countryCode} className="space-y-4">
                            <div className="flex items-center gap-2 border-b border-muted/50 pb-2">
                              <MapPin className="h-4 w-4 text-muted-foreground" />
                              <h4 className="font-semibold text-muted-foreground uppercase text-xs tracking-wider">
                                {(COUNTRY_NAMES as any)[countryCode] || countryCode}
                              </h4>
                            </div>

                            <div className="border border-border/40 rounded-xl overflow-hidden bg-background shadow-sm">
                              <table className="w-full text-sm text-left">
                                <thead className="bg-muted/30 border-b border-border/40 text-[10px] uppercase text-muted-foreground tracking-wider font-semibold">
                                  <tr>
                                    <th className="px-4 py-3 w-[250px] shrink-0 border-r border-border/40">Manufacturer</th>
                                    <th className="px-4 py-3 w-[220px] border-r border-border/40">Priority 1</th>
                                    <th className="px-4 py-3 w-[220px] border-r border-border/40">Priority 2</th>
                                    <th className="px-4 py-3 w-[220px] border-r border-border/40">Priority 3</th>
                                    <th className="px-4 py-3">Priority 4+</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border/40">
                                  {(mList as any[]).map((manufacturer: any) => {
                                    const rule: AllocationRule = rules.find(r => r.towerManufacturerId === manufacturer.id) ?? {
                                      id: `AR-${manufacturer.id}`,
                                      towerManufacturerId: manufacturer.id,
                                      prioritizedDestinationCountries: []
                                    };
                                    const unassignedCountries = destinationCountries.filter(c => !rule.prioritizedDestinationCountries.includes(c));
                                    const priorities = rule.prioritizedDestinationCountries;
                                    
                                    return (
                                      <tr key={manufacturer.id} className="hover:bg-muted/5 transition-colors">
                                        {/* Proveedor */}
                                        <td className="px-4 py-3 border-r border-border/40 bg-muted/5/50 align-top">
                                          <div className="flex items-center gap-3">
                                            <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                                              <Factory className="h-4 w-4 text-primary" />
                                            </div>
                                            <div>
                                              <h4 className="font-bold text-[13px] text-foreground">{manufacturer.name}</h4>
                                              <p className="text-[11px] text-muted-foreground">{manufacturer.country || "??"}</p>
                                            </div>
                                          </div>
                                        </td>
                                        
                                        {/* Prioridad 1 to 4+ */}
                                        {[0, 1, 2, 3].map((colIndex) => {
                                          const isLastCol = colIndex === 3;
                                          const countriesInCell = isLastCol ? priorities.slice(3) : (priorities[colIndex] ? [priorities[colIndex]] : []);
                                          
                                          return (
                                            <td key={colIndex} className={`px-4 py-3 align-top ${!isLastCol ? 'border-r border-border/40' : ''}`}>
                                              {countriesInCell.length > 0 ? (
                                                <div className="flex flex-col gap-2">
                                                  {countriesInCell.map((country, idxInCell) => {
                                                    const actualIndex = isLastCol ? 3 + idxInCell : colIndex;
                                                    return (
                                                      <div key={country} className="flex items-center justify-between gap-2 bg-white border border-border/60 rounded-md px-2.5 py-1.5 shadow-sm hover:border-primary/30 hover:shadow transition-all group w-full">
                                                        <div className="flex items-center gap-2 truncate">
                                                          <Badge variant="secondary" className="bg-primary/10 text-primary text-[9px] px-1.5 py-0 border-0 shrink-0 uppercase tracking-wider">
                                                            #{actualIndex + 1}
                                                          </Badge>
                                                          <span className="font-semibold text-[12px] text-foreground truncate">{(COUNTRY_NAMES as any)[country] || country}</span>
                                                        </div>
                                                        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity shrink-0 bg-white">
                                                          <button onClick={() => handleMoveCountry(rule.id, actualIndex, 'left')} disabled={actualIndex === 0} className="h-5 w-5 flex items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-primary disabled:opacity-30"><ChevronLeft className="h-3.5 w-3.5" /></button>
                                                          <button onClick={() => handleMoveCountry(rule.id, actualIndex, 'right')} disabled={actualIndex === priorities.length - 1} className="h-5 w-5 flex items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-primary disabled:opacity-30"><ChevronRight className="h-3.5 w-3.5" /></button>
                                                          <button onClick={() => handleRemoveCountry(rule.id, country)} className="h-5 w-5 flex items-center justify-center rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><X className="h-3.5 w-3.5" /></button>
                                                        </div>
                                                      </div>
                                                    );
                                                  })}
                                                  {isLastCol && unassignedCountries.length > 0 && (
                                                    <DropdownMenu>
                                                      <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="sm" className="h-7 text-[11px] text-muted-foreground border border-dashed border-border/60 bg-muted/20 hover:bg-muted/40 w-full justify-start mt-1">
                                                          <Plus className="h-3 w-3 mr-1" /> Add Destination
                                                        </Button>
                                                      </DropdownMenuTrigger>
                                                      <DropdownMenuContent align="start" className="w-[200px] max-h-[300px] overflow-y-auto">
                                                        {unassignedCountries.map(c => (
                                                          <DropdownMenuItem key={c} onClick={() => handleAddCountry(rule.id, c)}>
                                                            {(COUNTRY_NAMES as any)[c] || c}
                                                          </DropdownMenuItem>
                                                        ))}
                                                      </DropdownMenuContent>
                                                    </DropdownMenu>
                                                  )}
                                                </div>
                                              ) : (
                                                <div className="h-full flex items-center">
                                                  {colIndex === priorities.length && unassignedCountries.length > 0 ? (
                                                    <DropdownMenu>
                                                      <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="sm" className="h-8 text-[11px] text-muted-foreground border border-dashed border-border/60 bg-muted/20 hover:bg-muted/40 w-full justify-start">
                                                          <Plus className="h-3 w-3 mr-1.5" /> Add Destination
                                                        </Button>
                                                      </DropdownMenuTrigger>
                                                      <DropdownMenuContent align="start" className="w-[200px] max-h-[300px] overflow-y-auto">
                                                        {unassignedCountries.map(c => (
                                                          <DropdownMenuItem key={c} onClick={() => handleAddCountry(rule.id, c)}>
                                                            {(COUNTRY_NAMES as any)[c] || c}
                                                          </DropdownMenuItem>
                                                        ))}
                                                      </DropdownMenuContent>
                                                    </DropdownMenu>
                                                  ) : (
                                                    <div className="h-8 w-full rounded-md border border-dashed border-border/30 bg-muted/5 flex items-center justify-center">
                                                      <span className="text-[10px] text-muted-foreground/30">-</span>
                                                    </div>
                                                  )}
                                                </div>
                                              )}
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        ))}
                      </TabsContent>
                    ))}
                  </Tabs>
                </div>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </PageShell>
  );
}
