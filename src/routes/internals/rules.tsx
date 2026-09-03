import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Earth, Factory, X, ChevronLeft, ChevronRight, Globe2, MapPin, Save, Loader2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { COUNTRY_NAMES } from "@/lib/constants";
import { type AllocationRule } from "@/lib/types";
import { getTowerManufacturers } from "@/functions/projects";
import { getInternalsContracts, getInternalsAllocationRules, saveInternalsAllocationRules, getInternalsSettings, saveInternalsSetting } from "@/functions/internals-contracts";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/internals/rules")({
  loader: async () => {
    const [manufacturers, contracts, dbRules, settings] = await Promise.all([
      getTowerManufacturers(),
      getInternalsContracts(),
      getInternalsAllocationRules(),
      getInternalsSettings()
    ]);
    return { manufacturers, contracts, dbRules, settings };
  },
  component: RulesPage,
});

function RulesPage() {
  const { t, lang } = useI18n();
  const { manufacturers, contracts, dbRules, settings } = Route.useLoaderData();

  type RuleState = {
    id: string;
    towerManufacturerId: string;
    allocations: { contractId: string; percentage: number; }[];
  };
  const [rules, setRules] = useState<RuleState[]>(() => {
    return manufacturers.map(m => {
      const mRules = dbRules.filter(r => r.towerManufacturerId === m.id);
      const allocations = mRules.map(r => ({ contractId: r.contractId, percentage: r.percentage || 0 }));
      return { id: `AR-${m.id}`, towerManufacturerId: m.id, allocations };
    });
  });
  
  const [autoAllocationEnabled, setAutoAllocationEnabled] = useState(settings?.autoAllocationEnabled || false);
  const [isTogglingSetting, setIsTogglingSetting] = useState(false);

  const handleToggleAutoAllocation = async (checked: boolean) => {
    setAutoAllocationEnabled(checked);
    setIsTogglingSetting(true);
    try {
      await saveInternalsSetting({ data: { key: "auto_allocation_enabled", value: String(checked) } });
      toast.success(
        checked 
          ? (lang === "es" ? "Motor automático activado. Las propuestas se generarán en Proyectos." : "Auto-allocation engine enabled.") 
          : (lang === "es" ? "Motor automático desactivado. Modo manual activo." : "Auto-allocation engine disabled. Manual mode active.")
      );
    } catch (err) {
      setAutoAllocationEnabled(!checked);
      toast.error(lang === "es" ? "Error al actualizar la configuración" : "Error updating setting");
    } finally {
      setIsTogglingSetting(false);
    }
  };

  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  const handleSave = async () => {
    const invalidRules = rules.filter(r => r.allocations.length > 0 && r.allocations.reduce((acc, a) => acc + a.percentage, 0) !== 100);
    if (invalidRules.length > 0) {
      toast.error("All active quotas must sum to exactly 100%");
      return;
    }
    
    try {
      setIsSaving(true);
      const rulesToSave = rules.flatMap(r => 
        r.allocations.map(a => ({
          towerManufacturerId: r.towerManufacturerId,
          contractId: a.contractId,
          percentage: a.percentage
        }))
      );
      
      await saveInternalsAllocationRules({ data: rulesToSave });
      setHasChanges(false);
      toast.success(t("common.saved" as never) || "Saved successfully");
    } catch (e) {
      toast.error(t("common.error" as never) || "Error saving");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddContract = (ruleId: string, contractId: string) => {
    setRules(prev => prev.map(r => {
      if (r.id !== ruleId) return r;
      const currentCount = r.allocations.length;
      const newCount = currentCount + 1;
      const defaultPct = Math.floor(100 / newCount);
      const remainder = 100 - (defaultPct * newCount);
      
      const newAllocations = r.allocations.map((a, i) => ({
        ...a,
        percentage: i === 0 ? defaultPct + remainder : defaultPct
      }));
      newAllocations.push({ contractId, percentage: defaultPct });
      
      return { ...r, allocations: newAllocations };
    }));
    setHasChanges(true);
  };

  const handleRemoveContract = (ruleId: string, contractId: string) => {
    setRules(prev => prev.map(r => {
      if (r.id !== ruleId) return r;
      const newAllocations = r.allocations.filter(a => a.contractId !== contractId);
      if (newAllocations.length > 0) {
        const defaultPct = Math.floor(100 / newAllocations.length);
        const remainder = 100 - (defaultPct * newAllocations.length);
        newAllocations.forEach((a, i) => {
          a.percentage = i === 0 ? defaultPct + remainder : defaultPct;
        });
      }
      return { ...r, allocations: newAllocations };
    }));
    setHasChanges(true);
  };

  const handleUpdatePercentage = (ruleId: string, contractId: string, val: number) => {
    setRules(prev => prev.map(r => {
      if (r.id !== ruleId) return r;
      const newAllocations = r.allocations.map(a => 
        a.contractId === contractId ? { ...a, percentage: val } : a
      );
      return { ...r, allocations: newAllocations };
    }));
    setHasChanges(true);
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
      title={t("nav.internals.rules" as never)}
      subtitle={t("internals.rules.desc" as never)}
    >
      <div className="space-y-6 w-full">
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[16px] font-semibold text-foreground flex items-center gap-2">
              <Earth className="h-5 w-5 text-primary" />
              {t("internals.rules.title" as never)}
            </h3>
            {hasChanges && (
              <Button onClick={handleSave} disabled={isSaving} className="bg-primary hover:bg-primary/90 text-white shadow-md animate-in fade-in zoom-in duration-300">
                {isSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                {t("common.save" as never) || "Save Changes"}
              </Button>
            )}
          </div>

          {/* Master Auto-Allocation Toggle Banner */}
          <div className="mb-6 p-4 rounded-xl border border-border/80 bg-muted/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-2xs">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[14px] text-foreground">
                  {lang === "es" ? "Motor de Asignación Automática de Contratos" : "Automatic Contract Allocation Engine"}
                </span>
                <Badge 
                  variant="outline" 
                  className={cn(
                    "text-[10px] px-2 py-0.5 font-semibold",
                    autoAllocationEnabled 
                      ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/30" 
                      : "bg-muted text-muted-foreground border-border/60"
                  )}
                >
                  {autoAllocationEnabled 
                    ? (lang === "es" ? "Modo Automático Activo" : "Auto Mode Active") 
                    : (lang === "es" ? "Modo Manual (Desactivado)" : "Manual Mode (Inactive)")}
                </Badge>
              </div>
              <p className="text-[12.5px] text-muted-foreground max-w-3xl leading-relaxed">
                {autoAllocationEnabled
                  ? (lang === "es"
                      ? "El motor reparte automáticamente cuotas entre contratos activos. En la ventana de Demand / Projects las asignaciones se muestran como propuestas pendientes de validación."
                      : "The engine automatically allocates quotas among active contracts. In the Demand / Projects view, allocations appear as proposals pending validation.")
                  : (lang === "es"
                      ? "Las reglas automáticas están pausadas. Los proyectos permanecen sin contratos asignados automáticamente y el equipo de compras asigna manualmente por torre."
                      : "Automatic rules are paused. Projects remain without automatically assigned contracts, allowing procurement to assign manually by tower.")
                }
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0 self-end md:self-center">
              <span className="text-[12px] font-medium text-foreground">
                {autoAllocationEnabled ? (lang === "es" ? "Activado" : "Enabled") : (lang === "es" ? "Desactivado" : "Disabled")}
              </span>
              <Switch 
                checked={autoAllocationEnabled}
                disabled={isTogglingSetting}
                onCheckedChange={handleToggleAutoAllocation}
              />
            </div>
          </div>

          <p className="text-[13px] text-muted-foreground mb-6 max-w-5xl leading-relaxed">
            {t("internals.rules.desc" as never)}
            <br/><br/>
            <strong className="text-warning-dark bg-warning/10 px-1.5 py-0.5 rounded">{t("internals.rules.note.label" as never)}</strong> {t("internals.rules.note.text" as never)}
          </p>

          <div className="space-y-10">
            <Accordion type="multiple" defaultValue={defaultRegion ? [defaultRegion] : []} className="w-full space-y-4">
              {regions.map(region => {
                const totalFactories = Object.values(manufacturersByRegion[region]).flat().length;
                return (
                  <AccordionItem key={region} value={region} className="bg-card border shadow-sm rounded-xl px-4 py-1">
                    <AccordionTrigger className="hover:no-underline py-3">
                      <div className="flex items-center gap-3">
                        <div className="bg-primary/10 p-2 rounded-lg text-primary">
                          <Globe2 className="h-5 w-5" />
                        </div>
                        <div className="flex flex-col items-start text-left">
                          <span className="font-semibold text-[15px]">{region}</span>
                          <span className="text-[12px] text-muted-foreground font-normal mt-0.5">
                            {totalFactories} {totalFactories === 1 ? "factory" : "factories"}
                          </span>
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent className="pt-4 pb-6 px-1 space-y-10 focus-visible:outline-none focus-visible:ring-0">
                      {Object.entries(manufacturersByRegion[region]).sort(([a], [b]) => a.localeCompare(b)).map(([countryCode, mList]) => (
                    <div key={countryCode} className="space-y-4">
                      <div className="flex items-center gap-2 border-b border-muted/50 pb-2">
                        <MapPin className="h-4 w-4 text-muted-foreground" />
                        <h4 className="font-semibold text-muted-foreground uppercase text-xs tracking-wider">{COUNTRY_NAMES[countryCode] || countryCode}</h4>
                      </div>
                      <div className="grid grid-cols-1 gap-6">
                        {mList.map(manufacturer => {
                          const rule = rules.find(r => r.towerManufacturerId === manufacturer.id)!;
                          const availableContracts = contracts.filter(c => !rule.allocations.some(a => a.contractId === c.id));
                          const totalPct = rule.allocations.reduce((acc, a) => acc + a.percentage, 0);
                          const isInvalid = rule.allocations.length > 0 && totalPct !== 100;
                          
                          return (
                            <div key={rule.id} className="border border-muted/30 rounded-xl overflow-hidden bg-muted/5 shadow-sm">
                              <div className="bg-white px-5 py-3 border-b border-muted/30 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                  <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                                    <Factory className="h-4 w-4 text-primary" />
                                  </div>
                                  <div>
                                    <h4 className="font-semibold text-[14px] text-foreground">{manufacturer.name}</h4>
                                    <p className="text-[12px] text-muted-foreground">{t("internals.rules.id" as never)} {manufacturer.id}</p>
                                  </div>
                                </div>
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant="outline" size="sm" className="h-8 text-[12px] bg-white border-muted/30 shadow-sm">
                                      {t("internals.rules.addContract" as never)}
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-[240px]">
                                    {availableContracts.length > 0 ? (
                                      availableContracts.map(c => {
                                        const isBlocked = c.paymentTerms === "Pendiente de asignacion" || c.paymentTerms === "Pending assignment";
                                        return (
                                          <DropdownMenuItem 
                                            key={c.id} 
                                            disabled={isBlocked}
                                            onClick={() => {
                                              if (!isBlocked) handleAddContract(rule.id, c.id);
                                            }} 
                                            className={`flex flex-col items-start gap-1 p-2 ${isBlocked ? 'opacity-50 cursor-not-allowed bg-muted/20' : 'cursor-pointer'}`}
                                          >
                                            <div className="flex items-center justify-between w-full">
                                              <span className="font-semibold">{c.supplierName}</span>
                                              <span className="text-[10px] text-muted-foreground font-semibold bg-muted/50 px-1.5 py-0.5 rounded uppercase tracking-wider">{c.supplierCountry || "-"}</span>
                                            </div>
                                            <div className="flex items-center justify-between w-full text-[11px]">
                                              <span className="text-muted-foreground">{t("internals.rules.volume" as never)} {new Intl.NumberFormat("en-US").format(c.targetVolumeKg)}t</span>
                                              {isBlocked && (
                                                <span className="text-amber-600 font-semibold text-[10px]">
                                                  ⚠️ {t("internals.rules.pendingPaymentBadge" as any) || "Pending payment"}
                                                </span>
                                              )}
                                            </div>
                                          </DropdownMenuItem>
                                        );
                                      })
                                    ) : (
                                      <div className="p-2 text-xs text-muted-foreground text-center">
                                        No more contracts available
                                      </div>
                                    )}
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                              {isInvalid && (
                                <div className="px-5 py-2 bg-destructive/10 border-b border-destructive/20 text-destructive text-[12px] font-medium flex items-center justify-between">
                                  <span>⚠️ Total quota must equal 100%. Current sum: {totalPct}%</span>
                                  <button onClick={() => {
                                    setRules(prev => prev.map(r => {
                                      if (r.id !== rule.id) return r;
                                      const count = r.allocations.length;
                                      const defaultPct = Math.floor(100 / count);
                                      const remainder = 100 - (defaultPct * count);
                                      const newAllocations = r.allocations.map((a, i) => ({
                                        ...a,
                                        percentage: i === 0 ? defaultPct + remainder : defaultPct
                                      }));
                                      return { ...r, allocations: newAllocations };
                                    }));
                                    setHasChanges(true);
                                  }} className="bg-white/50 hover:bg-white px-2 py-0.5 rounded border border-destructive/30 text-[10px] uppercase font-bold tracking-wider transition-colors">Auto-Balance</button>
                                </div>
                              )}
                              
                              <div className="p-5">
                                {rule.allocations.length > 0 ? (
                                  <div className="flex flex-wrap gap-4 w-full">
                                    {rule.allocations.map((alloc) => {
                                      const contractId = alloc.contractId;
                                      const contract = contracts.find(c => c.id === contractId);
                                      const isPendingPayment = contract?.paymentTerms === "Pendiente de asignacion" || contract?.paymentTerms === "Pending assignment";
                                      return (
                                        <div key={contractId} className={`relative flex flex-col gap-2 w-[280px] bg-white border ${isPendingPayment ? 'border-amber-400 bg-amber-50/20 shadow-sm' : isInvalid ? 'border-destructive/30 shadow-[0_0_10px_rgba(239,68,68,0.1)]' : 'border-border/50 shadow-sm'} rounded-lg p-3 hover:border-primary/30 transition-all group`}>
                                          
                                          {/* Controls Overlay */}
                                          <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 bg-white shadow-sm border border-muted/30 rounded-md p-0.5 z-10">
                                            <button onClick={() => handleRemoveContract(rule.id, contractId)} className="h-6 w-6 rounded hover:bg-destructive/10 flex items-center justify-center text-destructive transition-colors">
                                              <X className="h-4 w-4" />
                                            </button>
                                          </div>

                                          <div className="flex items-center justify-between gap-2">
                                            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{contract?.supplierCountry || "-"}</span>
                                            {isPendingPayment && (
                                              <span className="text-[9.5px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">
                                                ⚠️ {t("internals.rules.pendingPaymentBadge" as any) || "Pending payment"}
                                              </span>
                                            )}
                                          </div>
                                          <p className="font-semibold text-[13px] text-foreground mt-0.5 truncate pr-6" title={contract?.supplierName}>{contract?.supplierName || t("internals.rules.unknown" as never)}</p>
                                          
                                          {/* Percentage Input */}
                                          <div className={`mt-2 flex items-center gap-3 ${isInvalid ? 'bg-destructive/5' : 'bg-muted/20'} p-2 rounded-md border ${isInvalid ? 'border-destructive/20' : 'border-muted/50'}`}>
                                            <span className={`text-[11px] font-bold ${isInvalid ? 'text-destructive' : 'text-muted-foreground'}`}>QUOTA</span>
                                            <div className="flex items-center gap-2 flex-1">
                                              <input 
                                                type="range" 
                                                min="0" 
                                                max="100" 
                                                value={alloc.percentage}
                                                onChange={(e) => handleUpdatePercentage(rule.id, contractId, parseInt(e.target.value) || 0)}
                                                className="flex-1 h-1.5 bg-muted rounded-lg appearance-none cursor-pointer"
                                              />
                                              <div className="relative w-12 shrink-0">
                                                <input 
                                                  type="number" 
                                                  min="0" 
                                                  max="100" 
                                                  value={alloc.percentage}
                                                  onChange={(e) => handleUpdatePercentage(rule.id, contractId, parseInt(e.target.value) || 0)}
                                                  className={`w-full text-right pr-4 py-1 text-[13px] font-bold border-b ${isInvalid ? 'border-destructive/50 text-destructive' : 'border-border/50 text-foreground'} bg-transparent focus:outline-none focus:border-primary transition-colors appearance-none`}
                                                />
                                                <span className={`absolute right-0 top-1/2 -translate-y-1/2 text-[11px] font-bold ${isInvalid ? 'text-destructive/70' : 'text-muted-foreground'}`}>%</span>
                                              </div>
                                            </div>
                                          </div>

                                          <div className="flex justify-between items-center text-[11px] text-muted-foreground mt-1 border-t border-muted/20 pt-2">
                                            <span>{t("internals.rules.incoterm" as never)} {contract?.incoterm || "N/A"}</span>
                                            <span className="font-mono">{contract?.targetVolumeKg ? new Intl.NumberFormat("en-US").format(contract.targetVolumeKg) + "t" : "-"}</span>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <p className="text-[13px] text-muted-foreground italic bg-white p-4 rounded-lg border border-dashed border-muted/30 text-center">
                                    No contracts assigned. Projects for this manufacturer will not automatically map to Internals.
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
