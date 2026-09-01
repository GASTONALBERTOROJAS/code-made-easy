import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Save, MapPin, Target, AlertTriangle, Globe2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { type AdvancedAllocationRule, type TowerManufacturer } from "@/lib/types";
import { getFlangesContracts, getAdvancedAllocationRules, saveAdvancedAllocationRule, deleteAdvancedAllocationRule } from "@/functions/flanges-contracts";
import { getTowerManufacturers } from "@/functions/projects";
import { toast } from "sonner";
import { COUNTRY_NAMES } from "@/lib/constants";

export const Route = createFileRoute("/flanges/rules")({
  loader: async () => {
    const [contracts, dbRules, towerManufacturers] = await Promise.all([
      getFlangesContracts(),
      getAdvancedAllocationRules(),
      getTowerManufacturers().catch(() => []) as Promise<TowerManufacturer[]>
    ]);
    return { contracts, dbRules, towerManufacturers };
  },
  component: RulesPage,
});

function RulesPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { contracts, dbRules, towerManufacturers } = Route.useLoaderData();
  const [rules, setRules] = useState<AdvancedAllocationRule[]>(dbRules.map(r => ({ ...r, isActive: r.isActive ?? true })) as AdvancedAllocationRule[]);
  const [isSaving, setIsSaving] = useState(false);

  const handleAddRule = () => {
    const newRule: AdvancedAllocationRule = {
      id: "",
      name: "",
      isActive: true,
      conditions: { marketType: "any" },
      actions: []
    };
    setRules([...rules, newRule]);
  };

  const handleUpdateRule = (index: number, updatedRule: AdvancedAllocationRule) => {
    const newRules = [...rules];
    newRules[index] = updatedRule;
    setRules(newRules);
  };

  const handleRemoveRule = async (index: number) => {
    const rule = rules[index];
    if (rule.id) {
      if (confirm("¿Seguro que deseas eliminar esta estrategia? Esta acción no se puede deshacer.")) {
        await deleteAdvancedAllocationRule({ data: { id: rule.id } });
        setRules(rules.filter((_, i) => i !== index));
        toast.success("Estrategia eliminada");
      }
    } else {
      setRules(rules.filter((_, i) => i !== index));
    }
  };

  const handleSaveRule = async (rule: AdvancedAllocationRule) => {
    try {
      setIsSaving(true);
      const res = await saveAdvancedAllocationRule({ data: rule });
      
      setRules(rules.map(r => r === rule ? { ...r, id: res.id } : r));
      toast.success("Estrategia guardada exitosamente");
      router.invalidate();
    } catch (error) {
      toast.error("Error al guardar la estrategia");
    } finally {
      setIsSaving(false);
    }
  };

  const activeContracts = contracts.filter(c => c.status === "active");

  return (
    <PageShell title={t("nav.flanges.rules" as never)}>
      <div className="space-y-6 w-full pb-12">
        <div className="flex justify-between items-center bg-white p-6 rounded-2xl shadow-[var(--shadow-card)]">
          <div>
            <h2 className="text-xl font-bold text-foreground">{t("flanges.rules.title" as never)}</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              {t("flanges.rules.subtitle" as never)}
            </p>
          </div>
          <Button onClick={handleAddRule} className="gap-2">
            <Plus className="h-4 w-4" />
            {t("flanges.rules.create" as never)}
          </Button>
        </div>

        {rules.length === 0 ? (
          <div className="text-center py-12 bg-white/50 rounded-2xl border border-dashed border-border/60">
            <Target className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-foreground">{t("flanges.rules.emptyTitle" as never)}</h3>
            <p className="text-muted-foreground text-sm">{t("flanges.rules.emptyDesc" as never)}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {rules.map((rule, index) => (
              <RuleBuilderCard 
                key={rule.id || index} 
                rule={rule} 
                contracts={activeContracts}
                towerManufacturers={towerManufacturers}
                onUpdate={(updated) => handleUpdateRule(index, updated)}
                onRemove={() => handleRemoveRule(index)}
                onSave={() => handleSaveRule(rule)}
                isSaving={isSaving}
              />
            ))}
          </div>
        )}
      </div>
    </PageShell>
  );
}

function RuleBuilderCard({ 
  rule, 
  contracts, 
  towerManufacturers,
  onUpdate, 
  onRemove, 
  onSave, 
  isSaving 
}: { 
  rule: AdvancedAllocationRule, 
  contracts: any[], 
  towerManufacturers: TowerManufacturer[],
  onUpdate: (r: AdvancedAllocationRule) => void,
  onRemove: () => void,
  onSave: () => void,
  isSaving: boolean
}) {
  const { t } = useI18n();

  const handleConditionChange = (field: string, value: any) => {
    const newConditions = { ...rule.conditions, [field]: value };
    let autoName = rule.name;
    const manufacturer = towerManufacturers.find(m => m.id === newConditions.towerManufacturerId);

    if (newConditions.projectCountry?.[0] && newConditions.towerManufacturerId) {
      const projCountry = newConditions.projectCountry[0];
      
      if (manufacturer && manufacturer.country) {
        newConditions.marketType = projCountry === manufacturer.country ? "domestic" : "export";
      }
      
      if (!rule.isNameCustom) {
        const cName = (COUNTRY_NAMES as Record<string, string>)[projCountry] || projCountry;
        autoName = `[${manufacturer?.name || "???"}] ${cName} Strategy`;
      }
    } else if (newConditions.towerManufacturerId) {
      newConditions.marketType = "any";
      if (!rule.isNameCustom) {
        autoName = `[${manufacturer?.name || "???"}] Global Strategy`;
      }
    } else if (newConditions.projectCountry?.[0]) {
      newConditions.marketType = "any";
      if (!rule.isNameCustom) {
        const cName = (COUNTRY_NAMES as Record<string, string>)[newConditions.projectCountry[0]] || newConditions.projectCountry[0];
        autoName = `[Global] ${cName} Strategy`;
      }
    } else {
      newConditions.marketType = "any";
      if (!rule.isNameCustom) {
        autoName = "";
      }
    }

    onUpdate({ ...rule, conditions: newConditions, name: autoName });
  };
  const handleAddRegion = () => {
    onUpdate({
      ...rule,
      actions: [...rule.actions, { region: "Europe", suppliers: [] }]
    });
  };

  const handleUpdateRegion = (regionIndex: number, region: string) => {
    const newActions = [...rule.actions];
    newActions[regionIndex] = { ...newActions[regionIndex], region };
    onUpdate({ ...rule, actions: newActions });
  };

  const handleRemoveRegion = (regionIndex: number) => {
    const newActions = rule.actions.filter((_, i) => i !== regionIndex);
    onUpdate({ ...rule, actions: newActions });
  };

  const handleAddSupplier = (regionIndex: number) => {
    const newActions = [...rule.actions];
    newActions[regionIndex].suppliers.push({ contractId: "", priority: newActions[regionIndex].suppliers.length + 1 });
    onUpdate({ ...rule, actions: newActions });
  };

  const handleUpdateSupplier = (regionIndex: number, supplierIndex: number, field: string, value: any) => {
    const newActions = [...rule.actions];
    newActions[regionIndex].suppliers[supplierIndex] = { ...newActions[regionIndex].suppliers[supplierIndex], [field]: value };
    onUpdate({ ...rule, actions: newActions });
  };

  const handleRemoveSupplier = (regionIndex: number, supplierIndex: number) => {
    const newActions = [...rule.actions];
    newActions[regionIndex].suppliers = newActions[regionIndex].suppliers.filter((_, i) => i !== supplierIndex);
    newActions[regionIndex].suppliers = newActions[regionIndex].suppliers.map((s, i) => ({ ...s, priority: i + 1 }));
    onUpdate({ ...rule, actions: newActions });
  };

  return (
    <Card className="border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white overflow-hidden">
      <div className="bg-slate-50 border-b border-slate-100 p-4 flex items-center justify-between">
        <div className="flex items-center gap-3 flex-1">
          <Input 
            value={rule.name} 
            onChange={(e) => {
              const val = e.target.value;
              onUpdate({ ...rule, name: val, isNameCustom: val.trim().length > 0 });
            }}
            className="font-bold text-xl bg-white border-slate-200 shadow-sm hover:border-blue-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 max-w-[400px] h-12 px-4 transition-all"
            placeholder={t("flanges.rules.namePlaceholder" as never)}
          />
          {!rule.isActive && <Badge variant="secondary">{t("flanges.rules.inactive" as never)}</Badge>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => onUpdate({ ...rule, isActive: !rule.isActive })}>
            {rule.isActive ? t("flanges.rules.deactivate" as never) : t("flanges.rules.activate" as never)}
          </Button>
          <Button variant="outline" size="sm" onClick={onRemove} className="text-red-500 hover:bg-red-50 hover:text-red-600 border-red-200">
            <Trash2 className="h-4 w-4" />
          </Button>
          <Button size="sm" onClick={onSave} disabled={isSaving || !rule.conditions.towerManufacturerId} className="gap-2">
            <Save className="h-4 w-4" />
            {t("common.save" as never)}
          </Button>
        </div>
      </div>

      <div className="p-6 flex flex-col gap-10 max-w-4xl">
        
        {/* CONDICIONES (IF) */}
        <div className="space-y-6">
          <div className="flex items-center gap-2 border-b pb-3">
            <MapPin className="h-5 w-5 text-blue-600" />
            <div>
              <h3 className="font-semibold text-lg text-foreground tracking-wide">{t("flanges.rules.conditionsTitle" as never)}</h3>
              <p className="text-xs text-muted-foreground mt-1">{t("flanges.rules.conditionsDesc" as never)}</p>
            </div>
          </div>
          
          <div className="space-y-5">
            <div className="space-y-2">
              <Label className="text-[12px] font-bold text-slate-500 uppercase">{t("flanges.rules.projectCountry" as never)}</Label>
              <Select 
                value={rule.conditions.projectCountry?.[0] || "ALL"} 
                onValueChange={(val) => handleConditionChange("projectCountry", val === "ALL" ? undefined : [val])}
              >
                <SelectTrigger className="h-12 px-3 text-sm">
                  <SelectValue placeholder={t("flanges.rules.anyCountry" as never)} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t("flanges.rules.anyCountryGlobal" as never)}</SelectItem>
                  {Object.entries(COUNTRY_NAMES).map(([code, name]) => (
                    <SelectItem key={code} value={code}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-[12px] font-bold text-slate-500 uppercase">{t("global.projects.mfr" as never)} <span className="text-red-500">*</span></Label>
              <div className="flex gap-2 items-center">
                <Select 
                  value={rule.conditions.towerManufacturerId || ""} 
                  onValueChange={(val) => handleConditionChange("towerManufacturerId", val)}
                >
                  <SelectTrigger className="h-12 px-3 text-sm flex-1">
                    <SelectValue placeholder={t("global.projects.mfr" as never)} />
                  </SelectTrigger>
                  <SelectContent>
                    {towerManufacturers.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {rule.conditions.towerManufacturerId && (() => {
                  const countryCode = towerManufacturers.find(m => m.id === rule.conditions.towerManufacturerId)?.country;
                  const countryName = countryCode ? (COUNTRY_NAMES as Record<string, string>)[countryCode] || countryCode : "-";
                  return (
                    <div className="text-xs text-muted-foreground whitespace-nowrap bg-slate-100 px-3 py-2 rounded-md border border-slate-200">
                      {countryName}
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-[12px] font-bold text-slate-500 uppercase">{t("flanges.rules.marketType" as never)} (Auto)</Label>
              <Select 
                value={rule.conditions.marketType || "any"} 
                onValueChange={() => {}}
                disabled
              >
                <SelectTrigger className="h-12 px-3 text-sm">
                  <SelectValue placeholder={t("flanges.rules.anyMarket" as never)} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">{t("flanges.rules.anyMarket" as never)}</SelectItem>
                  <SelectItem value="domestic">{t("flanges.rules.domestic" as never)}</SelectItem>
                  <SelectItem value="export">{t("flanges.rules.export" as never)}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-[12px] font-bold text-slate-500 uppercase flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> {t("flanges.rules.diameterEx" as never)}
              </Label>
              <div className="flex gap-3">
                <Input 
                  type="number" 
                  step="0.1" 
                  placeholder={t("flanges.rules.minDiameter" as never)} 
                  className="h-12 px-3 text-sm"
                  value={rule.conditions.minDiameter || ""} 
                  onChange={(e) => onUpdate({ ...rule, conditions: { ...rule.conditions, minDiameter: e.target.value ? Number(e.target.value) : undefined } })}
                />
                <Input 
                  type="number" 
                  step="0.1" 
                  placeholder={t("flanges.rules.maxDiameter" as never)} 
                  className="h-12 px-3 text-sm"
                  value={rule.conditions.maxDiameter || ""} 
                  onChange={(e) => onUpdate({ ...rule, conditions: { ...rule.conditions, maxDiameter: e.target.value ? Number(e.target.value) : undefined } })}
                />
              </div>
            </div>
          </div>
        </div>

        {/* ACCIONES (THEN) */}
        <div className="space-y-6">
          <div className="flex items-center justify-between border-b pb-3">
            <div className="flex items-center gap-2">
              <Target className="h-5 w-5 text-blue-600" />
              <h3 className="font-semibold text-lg text-foreground uppercase tracking-wide">Actions & Quotas by Region</h3>
            </div>
            <Button variant="outline" size="sm" onClick={handleAddRegion} className="h-9 text-xs">
              <Globe2 className="h-4 w-4 mr-1" /> Add Region Block
            </Button>
          </div>

          <div className="space-y-6">
            {rule.actions.length === 0 ? (
              <p className="text-sm text-muted-foreground italic text-center py-6 bg-slate-50 rounded-xl border border-dashed border-slate-200">No regions or suppliers added yet. Add a region block to start allocating quotas.</p>
            ) : (
              rule.actions.map((regionAction, regionIndex) => (
                <div key={regionIndex} className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden shadow-sm relative group">
                  {/* Header: Region Selection */}
                  <div className="bg-slate-100/80 border-b border-slate-200 p-4 flex items-center gap-4">
                    <Globe2 className="h-5 w-5 text-slate-500" />
                    <Select value={regionAction.region} onValueChange={(val) => handleUpdateRegion(regionIndex, val)}>
                      <SelectTrigger className="w-[200px] h-9 text-sm bg-white font-semibold shadow-sm">
                        <SelectValue placeholder="Select Region" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Global">Global</SelectItem>
                        <SelectItem value="Europe">Europe</SelectItem>
                        <SelectItem value="Asia">Asia</SelectItem>
                        <SelectItem value="North America">North America</SelectItem>
                        <SelectItem value="South America">South America</SelectItem>
                        <SelectItem value="Africa">Africa</SelectItem>
                        <SelectItem value="Oceania">Oceania</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button variant="ghost" size="sm" onClick={() => handleAddSupplier(regionIndex)} className="ml-auto text-xs h-8">
                      <Plus className="h-3.5 w-3.5 mr-1" /> Add Supplier to Region
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleRemoveRegion(regionIndex)} className="h-8 w-8 text-muted-foreground hover:text-red-600 hover:bg-red-50">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  
                  {/* Body: Suppliers List */}
                  <div className="p-4 space-y-3">
                    {regionAction.suppliers.length === 0 ? (
                       <p className="text-xs text-muted-foreground italic pl-2">No suppliers assigned to this region yet.</p>
                    ) : (
                      regionAction.suppliers.map((action, actionIndex) => (
                        <div key={actionIndex} className="flex gap-4 items-center bg-white p-3 rounded-lg border border-slate-200 relative group/sup w-full shadow-sm">
                          {/* Left Column: Priority Badge */}
                          <div className="bg-blue-600 text-white h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 shadow-sm">
                            {action.priority}
                          </div>
                          
                          {/* Columns: Supplier, Country, Quota */}
                          <div className="flex-1 grid grid-cols-3 gap-4 pr-6">
                            <div className="space-y-1">
                              <Label className="text-[10px] font-bold text-slate-500 uppercase">{t("flanges.rules.assignedSupplier" as never)}</Label>
                              <Select 
                                value={action.contractId || undefined} 
                                onValueChange={(val) => handleUpdateSupplier(regionIndex, actionIndex, "contractId", val)}
                              >
                                <SelectTrigger className="bg-slate-50 text-xs h-9 w-full px-2 border-slate-200">
                                  <SelectValue placeholder={t("flanges.rules.selectSupplier" as never)} />
                                </SelectTrigger>
                                <SelectContent>
                                  {contracts.filter(c => {
                                    const pCountry = rule.conditions.projectCountry?.[0];
                                    const mType = rule.conditions.marketType;
                                    if (!pCountry || !mType || mType === "any") return true;
                                    if (mType === "domestic") return c.supplierCountry === pCountry;
                                    if (mType === "export") return c.supplierCountry !== pCountry;
                                    return true;
                                  }).map(c => (
                                    <SelectItem key={c.id} value={c.id} className="text-xs">{c.supplierName} ({c.contractName})</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="space-y-1">
                               <Label className="text-[10px] font-bold text-slate-500 uppercase">{t("flanges.rules.countryOfOrigin" as never)}</Label>
                               <div className="w-full bg-slate-100 border border-slate-200 rounded-md h-9 flex items-center px-2 text-xs text-muted-foreground font-medium truncate" title={t("flanges.rules.countryOfOrigin" as never)}>
                                  {(() => {
                                    const c = contracts.find(c => c.id === action.contractId);
                                    return c ? (COUNTRY_NAMES[c.supplierCountry] || c.supplierCountry) : "-";
                                  })()}
                               </div>
                            </div>
                            
                            <div className="space-y-1">
                               <Label className="text-[10px] font-bold text-slate-500 uppercase">{t("flanges.rules.quota" as never)}</Label>
                               <div className="relative">
                                  <Input 
                                    type="number"
                                    placeholder={t("flanges.rules.maxQuota" as never)}
                                    value={action.quotaSets || ""}
                                    onChange={(e) => handleUpdateSupplier(regionIndex, actionIndex, "quotaSets", e.target.value ? Number(e.target.value) : undefined)}
                                    className="bg-slate-50 text-xs h-9 w-full px-2 border-slate-200"
                                  />
                               </div>
                            </div>
                          </div>

                          <Button variant="ghost" size="icon" onClick={() => handleRemoveSupplier(regionIndex, actionIndex)} className="absolute top-1/2 -translate-y-1/2 right-2 text-muted-foreground hover:text-red-600 hover:bg-red-50 h-7 w-7 opacity-0 group-hover/sup:opacity-100 transition-opacity">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
          
          {rule.actions.length > 0 && !rule.actions.flatMap(a => a.suppliers).some(s => !s.quotaSets) && (
            <div className="p-3 bg-amber-50 text-amber-800 text-xs rounded-lg border border-amber-200 mt-2 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <p>{t("flanges.rules.warningQuotas" as never)}</p>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
