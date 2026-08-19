import re

with open("src/routes/conversion/rules.tsx", "w", encoding="utf-8") as f:
    f.write(`import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Earth, Factory, X, ChevronLeft, ChevronRight, Globe2, MapPin, Save, Loader2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { getTowerManufacturers } from "@/functions/projects";
import { getConversionProjects } from "@/functions/conversion-projects";
import { getConversionAllocationRules, updateConversionAllocationRules } from "@/functions/conversion-rules";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { COUNTRY_NAMES } from "@/lib/mock-data/steel-data";

export const Route = createFileRoute("/conversion/rules")({
  loader: async () => {
    const [manufacturers, projects, dbRules] = await Promise.all([
      getTowerManufacturers(),
      getConversionProjects(),
      getConversionAllocationRules()
    ]);
    return { manufacturers, projects, dbRules };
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
  const { manufacturers, projects, dbRules } = Route.useLoaderData();

  // Extract unique destination countries from projects
  const availableCountries = Array.from(new Set(projects.map(p => p.location).filter(Boolean))) as string[];

  const [rules, setRules] = useState<AllocationRule[]>(() => {
    return manufacturers.map(m => {
      const mRules = dbRules
        .filter((r: any) => r.towerManufacturerId === m.id)
        .sort((a: any, b: any) => (a.priority ?? 0) - (b.priority ?? 0));
      
      const prioritizedDestinationCountries = mRules.map((r: any) => r.destinationCountry).filter(Boolean) as string[];
      
      return { id: \`AR-\${m.id}\`, towerManufacturerId: m.id, prioritizedDestinationCountries };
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
      toast.success("Reglas de asignación guardadas exitosamente");
    } catch (e) {
      toast.error("Error al guardar las reglas");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddCountry = (ruleId: string, country: string) => {
    setRules(prev => prev.map(r => {
      if (r.id === ruleId) {
        return {
          ...r,
          prioritizedDestinationCountries: [...r.prioritizedDestinationCountries, country]
        };
      }
      return r;
    }));
    setHasChanges(true);
  };

  const handleRemoveCountry = (ruleId: string, country: string) => {
    setRules(prev => prev.map(r => {
      if (r.id === ruleId) {
        return {
          ...r,
          prioritizedDestinationCountries: r.prioritizedDestinationCountries.filter(c => c !== country)
        };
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
      title="Reglas de Asignación - Conversión"
      subtitle="Define qué países de destino están autorizados para cada fabricante de torres."
    >
      <div className="space-y-6 max-w-[1400px] mx-auto pb-10">
        <div className="flex justify-between items-center bg-card p-6 rounded-xl border border-border shadow-sm">
          <div>
            <h3 className="text-[16px] font-semibold text-foreground flex items-center gap-2">
              <Factory className="h-5 w-5 text-primary" />
              Matriz de Asignaciones (Países de Destino)
            </h3>
          </div>
          <div className="flex gap-2 items-center">
            {hasChanges && (
              <Button onClick={handleSave} disabled={isSaving} className="bg-success hover:bg-success/90 text-white shadow-md animate-in fade-in zoom-in duration-300 h-9">
                {isSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                Guardar Cambios
              </Button>
            )}
          </div>
        </div>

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
                      
                      <div className="grid grid-cols-1 gap-6">
                        {mList.map((manufacturer: any) => {
                          const rule = rules.find(r => r.towerManufacturerId === manufacturer.id)!;
                          const unassignedCountries = availableCountries.filter(c => !rule.prioritizedDestinationCountries.includes(c));
                          
                          return (
                            <div key={rule.id} className="border border-muted/30 rounded-xl overflow-hidden bg-muted/5 shadow-sm">
                              <div className="bg-white px-5 py-3 border-b border-muted/30 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                  <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                                    <Factory className="h-4 w-4 text-primary" />
                                  </div>
                                  <div>
                                    <h4 className="font-semibold text-[14px] text-foreground">{manufacturer.name}</h4>
                                    <p className="text-[12px] text-muted-foreground">ID: {manufacturer.id}</p>
                                  </div>
                                </div>
                                
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant="outline" size="sm" className="h-8 text-[12px] bg-white border-muted/30 shadow-sm">
                                      Añadir País
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-[200px]">
                                    {unassignedCountries.length > 0 ? (
                                      unassignedCountries.map(c => (
                                        <DropdownMenuItem key={c} onClick={() => handleAddCountry(rule.id, c)} className="flex items-center justify-between p-2 cursor-pointer">
                                          <span className="font-semibold">{(COUNTRY_NAMES as any)[c] || c}</span>
                                          <span className="text-[10px] text-muted-foreground font-semibold bg-muted/50 px-1.5 py-0.5 rounded uppercase tracking-wider">{c}</span>
                                        </DropdownMenuItem>
                                      ))
                                    ) : (
                                      <div className="p-2 text-xs text-muted-foreground text-center">
                                        No hay más países
                                      </div>
                                    )}
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                              
                              <div className="p-5">
                                {rule.prioritizedDestinationCountries.length > 0 ? (
                                  <div className="flex gap-2 w-full overflow-x-auto pt-3 pr-3 pb-2 -mt-3 -mr-3">
                                    {rule.prioritizedDestinationCountries.map((country, index) => (
                                      <div key={country} className="flex-shrink-0 flex items-center gap-2 group mt-3 mr-3">
                                        <div className="relative flex flex-col gap-1.5 w-[200px] bg-white border border-border/50 rounded-lg p-3 shadow-sm hover:border-primary/30 transition-all">
                                          
                                          <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 bg-white shadow-sm border border-muted/30 rounded-full p-0.5 z-10">
                                            <button onClick={() => handleMoveCountry(rule.id, index, 'left')} disabled={index === 0} className="h-5 w-5 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-primary disabled:opacity-50 disabled:hover:text-muted-foreground disabled:hover:bg-transparent transition-colors">
                                              <ChevronLeft className="h-3.5 w-3.5" />
                                            </button>
                                            <button onClick={() => handleMoveCountry(rule.id, index, 'right')} disabled={index === rule.prioritizedDestinationCountries.length - 1} className="h-5 w-5 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-primary disabled:opacity-50 disabled:hover:text-muted-foreground disabled:hover:bg-transparent transition-colors">
                                              <ChevronRight className="h-3.5 w-3.5" />
                                            </button>
                                            <button onClick={() => handleRemoveCountry(rule.id, country)} className="h-5 w-5 rounded-full hover:bg-destructive/10 flex items-center justify-center text-destructive transition-colors ml-0.5">
                                              <X className="h-3.5 w-3.5" />
                                            </button>
                                          </div>

                                          <div className="flex items-center justify-between gap-2">
                                            <Badge variant="secondary" className="bg-primary/10 text-primary text-[10px] px-1.5 py-0 border-0 shrink-0">
                                              Prioridad {index + 1}
                                            </Badge>
                                            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{country}</span>
                                          </div>
                                          <p className="font-semibold text-[13px] text-foreground mt-1 truncate pr-4">
                                            {(COUNTRY_NAMES as any)[country] || country}
                                          </p>
                                        </div>
                                        {index < rule.prioritizedDestinationCountries.length - 1 && (
                                          <div className="text-muted-foreground/30 h-px w-6 border-b border-dashed border-muted-foreground/30"></div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-[13px] text-muted-foreground italic bg-white p-4 rounded-lg border border-dashed border-muted/30 text-center">
                                    No se han asignado países para este fabricante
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
            </Tabs>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
`)
