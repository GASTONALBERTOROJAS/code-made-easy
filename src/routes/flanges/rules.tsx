import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Trash2, Save, MapPin, Target, AlertTriangle, Globe2, ChevronDown, Clock } from "lucide-react";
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
    const mfrs = rule.conditions.towerManufacturerIds || (rule.conditions.towerManufacturerId ? [rule.conditions.towerManufacturerId] : []);
    if (mfrs.length === 0) {
      toast.error("Debes seleccionar al menos un fabricante de torres");
      return;
    }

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
  const [countrySearch, setCountrySearch] = useState("");
  const [mfrSearch, setMfrSearch] = useState("");

  const getComputedLeadTime = (contractId: string, region: string) => {
    const c = contracts.find(ct => ct.id === contractId);
    if (!c) return { total: 0, fab: 0, transit: 0 };
    const fab = Number(c.productionTimeWeeks) || 0;
    
    const matchMfr = c.allowedManufacturers?.find((m: any) => 
      m.region?.toLowerCase() === region?.toLowerCase()
    ) || c.allowedManufacturers?.[0];

    let transit = 0;
    if (matchMfr?.routes && matchMfr.routes.length > 0) {
      transit = Number(matchMfr.routes[0].weeks) || Number(matchMfr.transitTime) || 0;
    } else if (matchMfr?.transitTime) {
      transit = Number(matchMfr.transitTime) || 0;
    }
    
    return {
      total: fab + transit,
      fab,
      transit
    };
  };

  const handleConditionChange = (field: string, value: any) => {
    const newConditions = { ...rule.conditions, [field]: value };
    let autoName = rule.name;
    const mfrIds = newConditions.towerManufacturerIds || (newConditions.towerManufacturerId ? [newConditions.towerManufacturerId] : []);
    const firstMfr = towerManufacturers.find(m => mfrIds.includes(m.id));

    if (newConditions.projectCountry && newConditions.projectCountry.length > 0 && mfrIds.length > 0) {
      if (newConditions.projectCountry.length === 1 && mfrIds.length === 1) {
        const projCountry = newConditions.projectCountry[0];
        if (firstMfr && firstMfr.country) {
          newConditions.marketType = projCountry === firstMfr.country ? "domestic" : "export";
        }
      } else {
        newConditions.marketType = "any";
      }
      
      if (!rule.isNameCustom) {
        const firstCountry = newConditions.projectCountry[0];
        const cName = (COUNTRY_NAMES as Record<string, string>)[firstCountry] || firstCountry;
        const extraC = newConditions.projectCountry.length > 1 ? ` (+${newConditions.projectCountry.length - 1})` : "";
        const mfrLabel = mfrIds.length === 1 ? (firstMfr?.name || "???") : `${firstMfr?.name || "???"} (+${mfrIds.length - 1})`;
        autoName = `[${mfrLabel}] ${cName}${extraC} Strategy`;
      }
    } else if (mfrIds.length > 0) {
      newConditions.marketType = "any";
      if (!rule.isNameCustom) {
        const mfrLabel = mfrIds.length === 1 ? (firstMfr?.name || "???") : `${firstMfr?.name || "???"} (+${mfrIds.length - 1})`;
        autoName = `[${mfrLabel}] Global Strategy`;
      }
    } else if (newConditions.projectCountry && newConditions.projectCountry.length > 0) {
      newConditions.marketType = "any";
      if (!rule.isNameCustom) {
        const firstCountry = newConditions.projectCountry[0];
        const cName = (COUNTRY_NAMES as Record<string, string>)[firstCountry] || firstCountry;
        const extra = newConditions.projectCountry.length > 1 ? ` (+${newConditions.projectCountry.length - 1})` : "";
        autoName = `[Global] ${cName}${extra} Strategy`;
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

  const handleToggleSupplier = (regionIndex: number, contractId: string, checked: boolean) => {
    const newActions = [...rule.actions];
    const currentSuppliers = [...newActions[regionIndex].suppliers];
    
    if (checked) {
      const nextPriority = currentSuppliers.length + 1;
      const computed = getComputedLeadTime(contractId, newActions[regionIndex].region);
      currentSuppliers.push({
        contractId,
        priority: nextPriority,
        quotaSets: undefined,
        leadTimeWeeks: computed.total > 0 ? computed.total : undefined
      });
    } else {
      const filtered = currentSuppliers.filter(s => s.contractId !== contractId);
      currentSuppliers.length = 0;
      currentSuppliers.push(...filtered.map((s, i) => ({ ...s, priority: i + 1 })));
    }
    
    newActions[regionIndex].suppliers = currentSuppliers;
    onUpdate({ ...rule, actions: newActions });
  };

  const handleUpdateSupplierField = (regionIndex: number, contractId: string, field: string, value: any) => {
    const newActions = [...rule.actions];
    const currentSuppliers = [...newActions[regionIndex].suppliers];
    const idx = currentSuppliers.findIndex(s => s.contractId === contractId);
    if (idx >= 0) {
      currentSuppliers[idx] = { ...currentSuppliers[idx], [field]: value };
      newActions[regionIndex].suppliers = currentSuppliers;
      onUpdate({ ...rule, actions: newActions });
    }
  };

  const handlePriorityChange = (regionIndex: number, contractId: string, newPriority: number) => {
    const newActions = [...rule.actions];
    const currentSuppliers = [...newActions[regionIndex].suppliers];
    const idx = currentSuppliers.findIndex(s => s.contractId === contractId);
    if (idx >= 0) {
      currentSuppliers[idx].priority = newPriority;
      currentSuppliers.sort((a, b) => a.priority - b.priority);
      newActions[regionIndex].suppliers = currentSuppliers.map((s, i) => ({ ...s, priority: i + 1 }));
      onUpdate({ ...rule, actions: newActions });
    }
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
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full h-12 justify-between px-3 text-sm font-normal bg-white hover:bg-slate-50 border-slate-200">
                    <span className="truncate">
                      {!rule.conditions.projectCountry || rule.conditions.projectCountry.length === 0 
                        ? t("flanges.rules.anyCountryGlobal" as never)
                        : rule.conditions.projectCountry.map(c => (COUNTRY_NAMES as Record<string, string>)[c] || c).join(", ")}
                    </span>
                    <ChevronDown className="h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[300px] p-2" align="start">
                  <div className="px-2 pb-2">
                    <Input 
                      placeholder="Search country..." 
                      value={countrySearch}
                      onChange={(e) => setCountrySearch(e.target.value)}
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="flex flex-col gap-1 max-h-[250px] overflow-y-auto pr-1">
                    {!countrySearch && (
                      <>
                        <label className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-100 rounded-md cursor-pointer">
                          <Checkbox 
                            checked={!rule.conditions.projectCountry || rule.conditions.projectCountry.length === 0} 
                            onCheckedChange={() => handleConditionChange("projectCountry", undefined)}
                          />
                          <span className="text-sm font-medium">{t("flanges.rules.anyCountryGlobal" as never)}</span>
                        </label>
                        <div className="h-px bg-slate-100 my-1"></div>
                      </>
                    )}
                    {Object.entries(COUNTRY_NAMES)
                      .filter(([code, name]) => name.toLowerCase().includes(countrySearch.toLowerCase()))
                      .map(([code, name]) => {
                      const isSelected = rule.conditions.projectCountry?.includes(code) || false;
                      return (
                        <label key={code} className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-100 rounded-md cursor-pointer">
                          <Checkbox 
                            checked={isSelected}
                            onCheckedChange={(checked) => {
                              const current = rule.conditions.projectCountry || [];
                              if (checked) {
                                handleConditionChange("projectCountry", [...current, code]);
                              } else {
                                const next = current.filter(c => c !== code);
                                handleConditionChange("projectCountry", next.length > 0 ? next : undefined);
                              }
                            }}
                          />
                          <span className="text-sm">{name}</span>
                        </label>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[12px] font-bold text-slate-500 uppercase flex items-center gap-1">
                  {t("global.projects.mfr" as never)} <span className="text-red-500">*</span>
                </Label>
                {(!rule.conditions.towerManufacturerIds || rule.conditions.towerManufacturerIds.length === 0) && !rule.conditions.towerManufacturerId && (
                  <span className="text-[10px] font-semibold text-red-500">Mínimo 1 requerido</span>
                )}
              </div>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={`w-full h-12 justify-between px-3 text-sm font-normal bg-white hover:bg-slate-50 border-slate-200 ${(!rule.conditions.towerManufacturerIds || rule.conditions.towerManufacturerIds.length === 0) && !rule.conditions.towerManufacturerId ? 'border-red-300 ring-1 ring-red-200' : ''}`}>
                    <span className="truncate">
                      {(() => {
                        const current = rule.conditions.towerManufacturerIds || (rule.conditions.towerManufacturerId ? [rule.conditions.towerManufacturerId] : []);
                        if (current.length === 0) return "Seleccionar torrero(s)...";
                        return current.map(id => towerManufacturers.find(m => m.id === id)?.name || id).join(", ");
                      })()}
                    </span>
                    <ChevronDown className="h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[320px] p-2" align="start">
                  <div className="px-2 pb-2">
                    <Input 
                      placeholder="Buscar fabricante..." 
                      value={mfrSearch}
                      onChange={(e) => setMfrSearch(e.target.value)}
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="flex flex-col gap-1 max-h-[250px] overflow-y-auto pr-1">
                    {towerManufacturers
                      .filter(m => m.name.toLowerCase().includes(mfrSearch.toLowerCase()))
                      .map((m) => {
                        const current = rule.conditions.towerManufacturerIds || (rule.conditions.towerManufacturerId ? [rule.conditions.towerManufacturerId] : []);
                        const isSelected = current.includes(m.id);
                        const countryCode = m.country;
                        const countryName = countryCode ? (COUNTRY_NAMES as Record<string, string>)[countryCode] || countryCode : "";
                        return (
                          <label key={m.id} className="flex items-center justify-between px-2 py-1.5 hover:bg-slate-100 rounded-md cursor-pointer text-sm">
                            <div className="flex items-center gap-2">
                              <Checkbox 
                                checked={isSelected}
                                onCheckedChange={(checked) => {
                                  let next: string[];
                                  if (checked) {
                                    next = [...current, m.id];
                                  } else {
                                    next = current.filter(id => id !== m.id);
                                  }
                                  handleConditionChange("towerManufacturerIds", next);
                                  handleConditionChange("towerManufacturerId", next[0] || undefined);
                                }}
                              />
                              <span className="font-medium">{m.name}</span>
                            </div>
                            {countryName && (
                              <span className="text-[11px] text-muted-foreground bg-slate-200/60 px-1.5 py-0.5 rounded">
                                {countryName}
                              </span>
                            )}
                          </label>
                        );
                      })}
                  </div>
                </PopoverContent>
              </Popover>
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
                  {/* Header: Region Selection */}
                  <div className="bg-slate-100/80 border-b border-slate-200 p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Globe2 className="h-5 w-5 text-slate-500" />
                      <Select value={regionAction.region} onValueChange={(val) => handleUpdateRegion(regionIndex, val)}>
                        <SelectTrigger className="w-[180px] h-9 text-sm bg-white font-semibold shadow-sm">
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
                      <span className="text-xs text-muted-foreground bg-white px-2.5 py-1 rounded-full border border-slate-200 font-medium">
                        {regionAction.suppliers.length} de {contracts.length} proveedores asignados
                      </span>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => handleRemoveRegion(regionIndex)} className="h-8 w-8 text-muted-foreground hover:text-red-600 hover:bg-red-50">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  
                  {/* Body: Regional Supplier Checklist */}
                  <div className="p-4 space-y-2.5">
                    {(() => {
                      const availableContracts = contracts.filter(c => {
                        const pCountry = rule.conditions.projectCountry?.[0];
                        const mType = rule.conditions.marketType;
                        if (!pCountry || !mType || mType === "any") return true;
                        if (mType === "domestic") return c.supplierCountry === pCountry;
                        if (mType === "export") return c.supplierCountry !== pCountry;
                        return true;
                      });

                      const sorted = [...availableContracts].sort((a, b) => {
                        const actionA = regionAction.suppliers.find(s => s.contractId === a.id);
                        const actionB = regionAction.suppliers.find(s => s.contractId === b.id);
                        if (actionA && !actionB) return -1;
                        if (!actionA && actionB) return 1;
                        if (actionA && actionB) return actionA.priority - actionB.priority;
                        return a.supplierName.localeCompare(b.supplierName);
                      });

                      if (sorted.length === 0) {
                        return <p className="text-xs text-muted-foreground italic pl-2">No hay proveedores disponibles para esta combinación.</p>;
                      }

                      return sorted.map((c) => {
                        const action = regionAction.suppliers.find(s => s.contractId === c.id);
                        const isSelected = !!action;
                        const computed = getComputedLeadTime(c.id, regionAction.region);

                        return (
                          <div 
                            key={c.id}
                            className={`flex gap-3 items-center p-3 rounded-xl border transition-all ${
                              isSelected 
                                ? "bg-white border-blue-200 shadow-sm ring-1 ring-blue-100/70" 
                                : "bg-slate-50/70 border-slate-200 opacity-60 hover:opacity-100"
                            }`}
                          >
                            {/* Checkbox and Priority */}
                            <div className="flex items-center gap-2 shrink-0">
                              <Checkbox 
                                checked={isSelected}
                                onCheckedChange={(checked) => handleToggleSupplier(regionIndex, c.id, !!checked)}
                                className="h-5 w-5 rounded border-slate-300 data-[state=checked]:bg-blue-600"
                              />
                              {isSelected ? (
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] font-bold text-slate-400">#</span>
                                  <Input 
                                    type="number" 
                                    min="1"
                                    max={regionAction.suppliers.length}
                                    value={action.priority} 
                                    onChange={(e) => handlePriorityChange(regionIndex, c.id, Number(e.target.value) || 1)}
                                    className="w-10 h-7 text-xs text-center font-bold text-blue-700 bg-blue-50 border-blue-200 p-0"
                                    title="Prioridad de asignación (1º, 2º, 3º...)"
                                  />
                                </div>
                              ) : (
                                <div className="w-10 h-7 flex items-center justify-center text-xs text-slate-300 font-semibold">-</div>
                              )}
                            </div>

                            {/* Columns: Supplier Info, Origin, Quota, Lead Time */}
                            <div className="flex-1 grid grid-cols-4 gap-3 pr-2">
                              {/* Col 1: Supplier Name */}
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1.5">
                                  <span className={`text-xs font-bold ${isSelected ? "text-slate-900" : "text-slate-600"}`}>{c.supplierName}</span>
                                  {isSelected && <Badge variant="secondary" className="text-[9px] py-0 px-1 bg-blue-50 text-blue-700 border-blue-100 font-semibold">Activo</Badge>}
                                </div>
                                <p className="text-[11px] text-muted-foreground truncate" title={c.contractName}>{c.contractName}</p>
                              </div>

                              {/* Col 2: Country of Origin */}
                              <div className="space-y-1">
                                <Label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{t("flanges.rules.countryOfOrigin" as never)}</Label>
                                <div className="text-xs text-slate-700 font-medium">
                                  {(COUNTRY_NAMES as Record<string, string>)[c.supplierCountry] || c.supplierCountry}
                                </div>
                              </div>

                              {/* Col 3: Quota (sets) */}
                              <div className="space-y-1">
                                <Label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{t("flanges.rules.quota" as never)}</Label>
                                {isSelected ? (
                                  <Input 
                                    type="number"
                                    placeholder="Sin límite (El resto)"
                                    value={action.quotaSets ?? ""}
                                    onChange={(e) => handleUpdateSupplierField(regionIndex, c.id, "quotaSets", e.target.value ? Number(e.target.value) : undefined)}
                                    className="bg-slate-50 text-xs h-8 w-full px-2 border-slate-200 font-medium placeholder:italic placeholder:font-normal placeholder:text-[11px]"
                                  />
                                ) : (
                                  <div className="text-[11px] text-slate-400 italic py-1">No asignado</div>
                                )}
                              </div>

                              {/* Col 4: Lead Time (Weeks) */}
                              <div className="space-y-1">
                                <div className="flex justify-between items-center">
                                  <Label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                                    <Clock className="h-2.5 w-2.5 text-blue-600" /> Lead Time
                                  </Label>
                                  {computed.fab > 0 && isSelected && (
                                    <span className="text-[9px] text-muted-foreground font-normal">
                                      ({computed.fab}w+{computed.transit}w)
                                    </span>
                                  )}
                                </div>
                                {isSelected ? (
                                  <div className="relative flex items-center">
                                    <Input 
                                      type="number"
                                      placeholder={computed.total > 0 ? String(computed.total) : "ej. 17"}
                                      value={action.leadTimeWeeks ?? (computed.total > 0 ? computed.total : "")}
                                      onChange={(e) => handleUpdateSupplierField(regionIndex, c.id, "leadTimeWeeks", e.target.value ? Number(e.target.value) : undefined)}
                                      className="bg-slate-50 text-xs h-8 w-full px-2 pr-9 border-slate-200 font-medium"
                                    />
                                    <span className="absolute right-2 text-[10px] text-muted-foreground pointer-events-none font-medium">sem</span>
                                  </div>
                                ) : (
                                  <div className="text-[11px] text-slate-400 py-1">
                                    {computed.total > 0 ? `${computed.total} sem` : "-"}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      });
                    })()}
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
