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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Plus, Trash2, Save, MapPin, Target, AlertTriangle, Globe2, ChevronDown, Clock, ChevronRight, ChevronUp, X, DoorOpen } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { type AdvancedAllocationRule, type TowerManufacturer } from "@/lib/types";
import { getFlangesContracts, getAdvancedAllocationRules, saveAdvancedAllocationRule, deleteAdvancedAllocationRule } from "@/functions/flanges-contracts";
import { getTowerManufacturers } from "@/functions/projects";
import { toast } from "sonner";
import { COUNTRY_NAMES } from "@/lib/constants";
import { calculateDomesticExportClassification } from "@/lib/classification";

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
  const { t, lang } = useI18n();
  const router = useRouter();
  const { contracts, dbRules, towerManufacturers } = Route.useLoaderData();
  const [rules, setRules] = useState<AdvancedAllocationRule[]>(dbRules.map(r => ({ ...r, isActive: r.isActive ?? true })) as AdvancedAllocationRule[]);
  const [isSaving, setIsSaving] = useState(false);
  const [filterType, setFilterType] = useState<"all" | "flanges" | "door_frames">("all");

  const flangesCount = rules.filter(r => (r.componentType || "flanges") === "flanges").length;
  const doorFramesCount = rules.filter(r => r.componentType === "door_frames").length;

  const filteredRules = rules.filter(r => {
    if (filterType === "all") return true;
    return (r.componentType || "flanges") === filterType;
  });

  const handleAddRule = () => {
    const defaultComponent = filterType === "door_frames" ? "door_frames" : "flanges";
    const newRule: AdvancedAllocationRule = {
      id: "",
      name: "",
      componentType: defaultComponent,
      isActive: true,
      conditions: { marketType: "any", componentType: defaultComponent },
      actions: []
    };
    const newRules = [...rules, newRule];
    setRules(newRules);
    
    // Hacer scroll automático a la nueva regla
    setTimeout(() => {
      document.getElementById(`rule-card-${newRules.length - 1}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);
  };

  const handleUpdateRule = (index: number, updatedRule: AdvancedAllocationRule) => {
    const newRules = [...rules];
    newRules[index] = updatedRule;
    setRules(newRules);
  };

  const handleRemoveRule = async (index: number) => {
    const rule = rules[index];
    if (rule.id) {
      if (confirm(t("flanges.rules.deleteConfirm" as never))) {
        await deleteAdvancedAllocationRule({ data: { id: rule.id } });
        setRules(rules.filter((_, i) => i !== index));
        toast.success(t("flanges.rules.toastDeleted" as never));
      }
    } else {
      setRules(rules.filter((_, i) => i !== index));
    }
  };

  const handleSaveRule = async (rule: AdvancedAllocationRule) => {
    // Si usa agrupaciones por país, validar que haya mapeos y que todos tengan fabricantes
    if (rule.conditions.countryGroupings && rule.conditions.countryGroupings.length > 0) {
      const allValid = rule.conditions.countryGroupings.every((g: any) => g.towerManufacturerIds && g.towerManufacturerIds.length > 0);
      if (!allValid) {
        toast.error(t("flanges.rules.errorNeedMfrPerCountry" as never));
        return;
      }
    } else {
      // Validacion para la estructura antigua
      const mfrs = rule.conditions.towerManufacturerIds || (rule.conditions.towerManufacturerId ? [rule.conditions.towerManufacturerId] : []);
      if (mfrs.length === 0) {
        toast.error(t("flanges.rules.errorNeedMfr" as never));
        return;
      }
    }

    try {
      setIsSaving(true);
      const res = await saveAdvancedAllocationRule({ data: rule });
      
      setRules(rules.map(r => r === rule ? { ...r, id: res.id } : r));
      toast.success(t("flanges.rules.toastSaved" as never));
      router.invalidate();
    } catch (error) {
      toast.error(t("flanges.rules.toastSaveError" as never));
    } finally {
      setIsSaving(false);
    }
  };

  const activeContracts = contracts.filter(c => c.status === "active");
  const hasUnsavedRule = rules.some(r => !r.id);

  return (
    <PageShell title={t("nav.flanges.rules" as never)}>
      <div className="space-y-6 w-full pb-12">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-[var(--shadow-card)]">
          <div>
            <h2 className="text-xl font-bold text-foreground">{t("flanges.rules.title" as never)}</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              {t("flanges.rules.subtitle" as never)}
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {/* Component Filter Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setFilterType("all")}
                className={`h-8 text-xs font-semibold rounded-lg transition-all ${
                  filterType === "all" ? "bg-white text-foreground shadow-xs font-bold" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                All ({rules.length})
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setFilterType("flanges")}
                className={`h-8 text-xs font-semibold rounded-lg transition-all ${
                  filterType === "flanges" ? "bg-white text-indigo-700 shadow-xs font-bold" : "text-muted-foreground hover:text-indigo-600"
                }`}
              >
                ⭕ Flanges ({flangesCount})
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setFilterType("door_frames")}
                className={`h-8 text-xs font-semibold rounded-lg transition-all ${
                  filterType === "door_frames" ? "bg-white text-emerald-700 shadow-xs font-bold" : "text-muted-foreground hover:text-emerald-600"
                }`}
              >
                🚪 Door Frames ({doorFramesCount})
              </Button>
            </div>
            <Button onClick={handleAddRule} disabled={hasUnsavedRule} className="gap-2" title={hasUnsavedRule ? t("flanges.rules.unsavedHint" as never) : ""}>
              <Plus className="h-4 w-4" />
              {t("flanges.rules.create" as never)}
            </Button>
          </div>
        </div>

        {filteredRules.length === 0 ? (
          <div className="text-center py-12 bg-white/50 rounded-2xl border border-dashed border-border/60">
            <Target className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-foreground">{t("flanges.rules.emptyTitle" as never)}</h3>
            <p className="text-muted-foreground text-sm">{t("flanges.rules.emptyDesc" as never)}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {filteredRules.map((rule) => {
              const originalIndex = rules.findIndex(r => (r.id && r.id === rule.id) || r === rule);
              return (
                <div key={rule.id || originalIndex} id={`rule-card-${originalIndex}`}>
                  <RuleBuilderCard 
                    rule={rule} 
                    contracts={activeContracts}
                    towerManufacturers={towerManufacturers}
                    onUpdate={(updated) => handleUpdateRule(originalIndex, updated)}
                    onRemove={() => handleRemoveRule(originalIndex)}
                    onSave={() => handleSaveRule(rule)}
                    isSaving={isSaving}
                  />
                </div>
              );
            })}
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
  const { t, lang } = useI18n();
  const ruleComponentType = rule.componentType || rule.conditions.componentType || "flanges";
  const availableContracts = contracts.filter(c => ruleComponentType === "door_frames" ? c.componentType === "door_frames" : c.componentType !== "door_frames");
  const [countrySearch, setCountrySearch] = useState("");
  const [mfrSearch, setMfrSearch] = useState("");
  const [isExpanded, setIsExpanded] = useState(() => {
    return !rule.conditions.countryGroupings || rule.conditions.countryGroupings.length === 0;
  });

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

  const handleConditionChange = (field: string | Record<string, any>, value?: any) => {
    const newConditions = typeof field === "string" 
      ? { ...rule.conditions, [field]: value }
      : { ...rule.conditions, ...field };
    let autoName = rule.name;
    const groupings = newConditions.countryGroupings || [];
    
    if (groupings.length > 0) {
      if (!rule.isNameCustom) {
        const firstGroup = groupings[0];
        const cName = (COUNTRY_NAMES as Record<string, string>)[firstGroup.country] || firstGroup.country || "Global";
        const extraC = groupings.length > 1 ? ` (+${groupings.length - 1})` : "";
        const mfrIds = firstGroup.towerManufacturerIds || [];
        const firstMfr = towerManufacturers.find(m => mfrIds.includes(m.id));
        const mfrLabel = mfrIds.length === 1 ? (firstMfr?.name || "???") : (firstMfr?.name ? `${firstMfr.name} (+${mfrIds.length - 1})` : "???");
        const typeSuffix = ruleComponentType === "door_frames" ? "Door Frame Strategy" : "Strategy";
        autoName = `[${mfrLabel}] ${cName}${extraC} ${typeSuffix}`;
      }
    } else {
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

  const handleSelectAllSuppliers = (regionIndex: number) => {
    const newActions = [...rule.actions];
    const currentSuppliers = [...newActions[regionIndex].suppliers];
    const existingIds = new Set(currentSuppliers.map(s => s.contractId));
    
    availableContracts.forEach(c => {
      if (!existingIds.has(c.id)) {
        const computed = getComputedLeadTime(c.id, newActions[regionIndex].region);
        currentSuppliers.push({
          contractId: c.id,
          priority: currentSuppliers.length + 1,
          quotaSets: undefined,
          leadTimeWeeks: computed.total > 0 ? computed.total : undefined
        });
      }
    });
    
    newActions[regionIndex].suppliers = currentSuppliers;
    onUpdate({ ...rule, actions: newActions });
  };

  const handleDeselectAllSuppliers = (regionIndex: number) => {
    const newActions = [...rule.actions];
    newActions[regionIndex].suppliers = [];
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
      <div className="bg-slate-50 border-b border-slate-100 p-4 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-1 flex-wrap">
          <Input 
            value={rule.name} 
            onChange={(e) => {
              const val = e.target.value;
              onUpdate({ ...rule, name: val, isNameCustom: val.trim().length > 0 });
            }}
            className="font-bold text-xl bg-white border-slate-200 shadow-sm hover:border-blue-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 max-w-[340px] h-11 px-4 transition-all"
            placeholder={t("flanges.rules.namePlaceholder" as never)}
          />
          {/* Component Type Selector Toggle */}
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg border border-slate-300/60 shrink-0">
            <button
              type="button"
              onClick={() => onUpdate({ ...rule, componentType: "flanges", conditions: { ...rule.conditions, componentType: "flanges" } })}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                ruleComponentType === "flanges"
                  ? "bg-white text-indigo-700 shadow-2xs font-bold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>⭕ Flanges</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ ...rule, componentType: "door_frames", conditions: { ...rule.conditions, componentType: "door_frames", minDiameter: undefined, maxDiameter: undefined } })}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                ruleComponentType === "door_frames"
                  ? "bg-white text-emerald-700 shadow-2xs font-bold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>🚪 Door Frames</span>
            </button>
          </div>
          {!rule.isActive && <Badge variant="secondary">{t("flanges.rules.inactive" as never)}</Badge>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setIsExpanded(!isExpanded)} className="text-slate-500 hover:text-slate-800 hover:bg-slate-100">
            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onUpdate({ ...rule, isActive: !rule.isActive })}>
            {rule.isActive ? t("flanges.rules.deactivate" as never) : t("flanges.rules.activate" as never)}
          </Button>
          <Button variant="outline" size="sm" onClick={onRemove} className="text-red-500 hover:bg-red-50 hover:text-red-600 border-red-200">
            <Trash2 className="h-4 w-4" />
          </Button>
          <Button size="sm" onClick={onSave} disabled={isSaving || (rule.conditions.countryGroupings?.length === 0 && !rule.conditions.towerManufacturerIds?.length)} className="gap-2">
            <Save className="h-4 w-4" />
            {t("common.save" as never)}
          </Button>
        </div>
      </div>

      <div className={`p-6 flex flex-col gap-10 max-w-4xl ${isExpanded ? 'block' : 'hidden'}`}>
        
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
            {(() => {
              let groupings = rule.conditions.countryGroupings;
              if (!groupings) {
                 const pCountries = rule.conditions.projectCountry || [];
                 const mfrIds = rule.conditions.towerManufacturerIds || (rule.conditions.towerManufacturerId ? [rule.conditions.towerManufacturerId] : []);
                 if (pCountries.length > 0 || mfrIds.length > 0) {
                   groupings = pCountries.length > 0 
                     ? pCountries.map(c => ({ country: c, towerManufacturerIds: mfrIds }))
                     : [{ country: "", towerManufacturerIds: mfrIds }];
                 } else {
                   groupings = [];
                 }
                 // Auto-migrate in background
                 Promise.resolve().then(() => {
                   if (!rule.conditions.countryGroupings) {
                     handleConditionChange("countryGroupings", groupings);
                   }
                 });
              }

              return (
                <div className="space-y-4 border border-slate-200 rounded-xl p-4 bg-white shadow-sm">
                  <div className="flex justify-between items-center">
                    <div>
                      <Label className="text-[12px] font-bold text-slate-500 uppercase flex items-center gap-2">
                        {t("flanges.rules.countryMappingLabel" as never)} <ChevronRight className="h-3 w-3 inline text-slate-300"/> {t("flanges.rules.countryMappingChevron" as never)}
                      </Label>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{t("flanges.rules.countryMappingDesc" as never)}</p>
                    </div>
                    <Button variant="outline" size="sm" className="h-8 text-xs bg-slate-50 hover:bg-slate-100 text-blue-600 border-blue-200 hover:border-blue-300" onClick={() => {
                      const newGroups = [...groupings, { country: "", towerManufacturerIds: [] }];
                      handleConditionChange("countryGroupings", newGroups);
                    }}>
                      <Plus className="h-3 w-3 mr-1"/> {t("flanges.rules.addMapping" as never)}
                    </Button>
                  </div>
                  
                  {groupings.length === 0 && (
                     <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-lg">
                       <p className="text-sm text-slate-400 font-medium">{t("flanges.rules.noMappings" as never)}</p>
                       <p className="text-xs text-slate-400 mt-1">{t("flanges.rules.noMappingsHint" as never)}</p>
                     </div>
                  )}

                  <div className="space-y-3">
                    {groupings.map((group, groupIdx) => (
                      <div key={groupIdx} className="flex flex-col gap-4 p-4 bg-slate-50/80 rounded-lg border border-slate-200 relative group transition-all hover:border-slate-300 hover:shadow-sm">
                        <Button variant="ghost" size="icon" className="absolute top-2 right-2 h-7 w-7 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-red-500 hover:bg-red-50 transition-all" onClick={() => {
                          const newGroups = groupings.filter((_, i) => i !== groupIdx);
                          handleConditionChange("countryGroupings", newGroups);
                        }}>
                          <Trash2 className="h-3.5 w-3.5"/>
                        </Button>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-1 pr-8">
                          {/* Country Selector for this group */}
                          <div className="space-y-2">
                            <Label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">{t("flanges.rules.projectCountryLabel" as never)}</Label>
                            <Select 
                              value={group.country} 
                              onValueChange={(val) => {
                                const newGroups = [...groupings];
                                newGroups[groupIdx] = { ...newGroups[groupIdx], country: val };
                                handleConditionChange("countryGroupings", newGroups);
                              }}
                            >
                              <SelectTrigger className={`h-11 text-sm bg-white border-slate-200 shadow-sm ${!group.country ? 'border-red-300 ring-1 ring-red-100' : ''}`}>
                                <SelectValue placeholder={t("flanges.rules.selectCountry" as never)} />
                              </SelectTrigger>
                              <SelectContent className="max-h-[300px]">
                                <SelectItem value="GLOBAL" className="font-bold text-primary">{t("flanges.rules.globalAllCountries" as never)}</SelectItem>
                                {Object.entries(COUNTRY_NAMES).map(([code, name]) => (
                                  <SelectItem key={code} value={code}>{name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Manufacturers Selector for this group */}
                          <div className="space-y-2">
                            <Label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">{t("flanges.rules.towerManufacturers" as never)}</Label>
                            <Popover>
                              <PopoverTrigger asChild>
                                <Button variant="outline" className={`w-full min-h-[44px] h-auto justify-between px-3 py-1.5 text-sm font-normal bg-white border-slate-200 shadow-sm ${group.towerManufacturerIds.length === 0 ? 'border-red-300 ring-1 ring-red-100' : ''}`}>
                                  <div className="flex gap-1.5 flex-wrap items-center flex-1 pr-2">
                                    {group.towerManufacturerIds.length === 0 
                                      ? <span className="text-muted-foreground">{t("flanges.rules.selectManufacturers" as never)}</span>
                                      : group.towerManufacturerIds.map(id => {
                                          const m = towerManufacturers.find(m => m.id === id);
                                          if (!m) return null;
                                          const cl = calculateDomesticExportClassification(m.country, group.country);
                                          return (
                                            <span key={id} className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-md px-1.5 py-1 text-xs font-medium text-slate-800 shadow-sm">
                                              <span className={`text-[8px] px-1.5 py-0.5 rounded-full uppercase font-bold tracking-wider border ${
                                                cl.isDomestic ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-blue-50 text-blue-700 border-blue-200'
                                              }`} title={`Tower Factory: ${m.country} · Project: ${group.country} → ${cl.classification}`}>
                                                <span className={`w-1.5 h-1.5 rounded-full inline-block mr-1 ${cl.isDomestic ? 'bg-emerald-500' : 'bg-blue-500'}`} />
                                                {cl.classification}
                                              </span>
                                              {m.name}
                                            </span>
                                          );
                                        })
                                    }
                                  </div>
                                  <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-[340px] p-2" align="start">
                                <div className="p-1.5 pb-2.5 mb-1.5 border-b border-slate-200">
                                  <div className="flex items-center justify-between text-xs text-slate-500 mb-2 px-0.5">
                                    <span className="font-semibold text-slate-700">{t("flanges.rules.selectedCount" as never).replace("{selected}", String(group.towerManufacturerIds.length)).replace("{total}", String(towerManufacturers.length))}</span>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        const allIds = towerManufacturers.map(m => m.id);
                                        const newGroups = [...groupings];
                                        newGroups[groupIdx] = { ...newGroups[groupIdx], towerManufacturerIds: allIds };
                                        handleConditionChange("countryGroupings", newGroups);
                                      }}
                                      className="h-7 text-xs font-semibold text-blue-600 bg-blue-50/50 hover:bg-blue-100 hover:text-blue-700 border-blue-200 w-full shadow-2xs"
                                    >
                                      {t("flanges.rules.selectAll" as never)}
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      disabled={group.towerManufacturerIds.length === 0}
                                      onClick={() => {
                                        const newGroups = [...groupings];
                                        newGroups[groupIdx] = { ...newGroups[groupIdx], towerManufacturerIds: [] };
                                        handleConditionChange("countryGroupings", newGroups);
                                      }}
                                      className="h-7 text-xs font-semibold text-slate-600 hover:text-red-600 hover:bg-red-50 hover:border-red-200 border-slate-200 w-full disabled:opacity-40 shadow-2xs"
                                    >
                                      <X className="h-3.5 w-3.5 mr-1" /> {t("flanges.rules.deselectAll" as never)}
                                    </Button>
                                  </div>
                                </div>
                                <div className="flex flex-col gap-1 max-h-[280px] overflow-y-auto">
                                  {towerManufacturers.map((m) => {
                                    const isSelected = group.towerManufacturerIds.includes(m.id);
                                    const cl = calculateDomesticExportClassification(m.country, group.country);
                                    const cName = (COUNTRY_NAMES as Record<string, string>)[m.country || ""] || m.country;
                                    return (
                                      <label key={m.id} className="flex items-center justify-between px-2 py-2 hover:bg-slate-100 rounded-md cursor-pointer text-sm transition-colors">
                                        <div className="flex items-center gap-2.5">
                                          <Checkbox 
                                            checked={isSelected}
                                            onCheckedChange={(checked) => {
                                              let next = [...group.towerManufacturerIds];
                                              if (checked) next.push(m.id);
                                              else next = next.filter(id => id !== m.id);
                                              
                                              const newGroups = [...groupings];
                                              newGroups[groupIdx] = { ...newGroups[groupIdx], towerManufacturerIds: next };
                                              handleConditionChange("countryGroupings", newGroups);
                                            }}
                                          />
                                          <span className="font-medium text-slate-700">{m.name}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                          {group.country && m.country && (
                                            <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider border ${
                                              cl.isDomestic ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-blue-50 text-blue-700 border-blue-200'
                                            }`}>
                                              {cl.classification}
                                            </span>
                                          )}
                                          {cName && <span className="text-[10px] text-muted-foreground bg-slate-200/60 px-1.5 py-0.5 rounded">{cName}</span>}
                                        </div>
                                      </label>
                                    );
                                  })}
                                </div>
                              </PopoverContent>
                            </Popover>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
            {ruleComponentType === "door_frames" ? (
              <div className="p-4 bg-emerald-50/70 border border-emerald-200/80 rounded-xl flex items-center gap-3 text-xs text-emerald-800">
                <DoorOpen className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="font-bold uppercase tracking-wider text-[11px] text-emerald-900">Door Frames (Marcos de Puerta)</p>
                  <p className="mt-0.5 text-emerald-700">
                    {lang === "es"
                      ? "La asignación y precios de marcos de puerta se definen por región y país, sin depender del diámetro."
                      : "Door Frame allocation and pricing are regional per set, independent of diameter."}
                  </p>
                </div>
              </div>
            ) : (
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
            )}
          </div>
        </div>

        {/* ACCIONES (THEN) */}
        <div className="space-y-6">
          <div className="flex items-center justify-between border-b pb-3">
            <div className="flex items-center gap-2">
              <Target className="h-5 w-5 text-blue-600" />
              <h3 className="font-semibold text-lg text-foreground uppercase tracking-wide">{t("flanges.rules.actionsTitle" as never)}</h3>
            </div>
            <Button variant="outline" size="sm" onClick={handleAddRegion} className="h-9 text-xs">
              <Globe2 className="h-4 w-4 mr-1" /> {t("flanges.rules.addRegionBlock" as never)}
            </Button>
          </div>

          <div className="space-y-6">
            {rule.actions.length === 0 ? (
              <p className="text-sm text-muted-foreground italic text-center py-6 bg-slate-50 rounded-xl border border-dashed border-slate-200">{t("flanges.rules.noRegionsYet" as never)}</p>
            ) : (
              rule.actions.map((regionAction, regionIndex) => (
                <div key={regionIndex} className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden shadow-sm relative group">
                  {/* Header: Region Selection */}
                  <div className="bg-slate-100/80 border-b border-slate-200 p-4 flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-3 flex-wrap">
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
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="sm" className="h-9 px-3 text-xs font-semibold bg-white hover:bg-slate-50 border-slate-200 shadow-xs flex items-center gap-2 cursor-pointer">
                            <span className="text-slate-700">
                              {t("flanges.rules.suppliersAssigned" as never).replace("{assigned}", String(regionAction.suppliers.length)).replace("{total}", String(availableContracts.length))}
                            </span>
                            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-[230px] p-1.5 shadow-md">
                          <DropdownMenuItem 
                            onClick={() => handleSelectAllSuppliers(regionIndex)} 
                            className="cursor-pointer text-xs font-semibold text-blue-600 hover:bg-blue-50 flex items-center py-2 px-2.5 rounded-md"
                          >
                            <span>{t("flanges.rules.selectAllCount" as never).replace("{count}", String(availableContracts.length))}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem 
                            onClick={() => handleDeselectAllSuppliers(regionIndex)} 
                            disabled={regionAction.suppliers.length === 0} 
                            className="cursor-pointer text-xs font-semibold text-slate-600 hover:text-red-600 hover:bg-red-50 flex items-center gap-2 py-2 rounded-md disabled:opacity-40"
                          >
                            <X className="h-4 w-4" />
                            <span>{t("flanges.rules.deselectAll" as never)}</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => handleRemoveRegion(regionIndex)} className="h-8 w-8 text-muted-foreground hover:text-red-600 hover:bg-red-50">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  
                  {/* Body: Regional Supplier Checklist */}
                  <div className="p-4 space-y-2.5">
                    {(() => {
                      const sorted = [...availableContracts].sort((a, b) => {
                        const actionA = regionAction.suppliers.find(s => s.contractId === a.id);
                        const actionB = regionAction.suppliers.find(s => s.contractId === b.id);
                        if (actionA && !actionB) return -1;
                        if (!actionA && actionB) return 1;
                        if (actionA && actionB) return actionA.priority - actionB.priority;
                        return a.supplierName.localeCompare(b.supplierName);
                      });

                      if (sorted.length === 0) {
                        return <p className="text-xs text-muted-foreground italic pl-2">{t("flanges.rules.noSuppliersAvailable" as never)}</p>;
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
                                    title={t("flanges.rules.priorityTitle" as never)}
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
                                  {isSelected && <Badge variant="secondary" className="text-[9px] py-0 px-1 bg-blue-50 text-blue-700 border-blue-100 font-semibold">{t("flanges.rules.active" as never)}</Badge>}
                                </div>
                                <p className="text-[11px] text-muted-foreground truncate" title={c.contractName}>{c.contractName}</p>
                              </div>

                              {/* Col 2: Country of Origin */}
                              <div className="space-y-1">
                                <Label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{t("flanges.rules.countryOfOrigin" as never)}</Label>
                                <div className="flex items-center gap-1.5">
                                  <div className="text-xs text-slate-700 font-medium truncate max-w-[120px]" title={(COUNTRY_NAMES as Record<string, string>)[c.supplierCountry] || c.supplierCountry}>
                                    {(COUNTRY_NAMES as Record<string, string>)[c.supplierCountry] || c.supplierCountry}
                                  </div>
                                </div>
                              </div>

                              {/* Col 3: Quota (sets) */}
                              <div className="space-y-1">
                                <Label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{t("flanges.rules.quota" as never)}</Label>
                                {isSelected ? (
                                  <Input 
                                    type="number"
                                    placeholder={t("flanges.rules.quotaPlaceholder" as never)}
                                    value={action.quotaSets ?? ""}
                                    onChange={(e) => handleUpdateSupplierField(regionIndex, c.id, "quotaSets", e.target.value ? Number(e.target.value) : undefined)}
                                    className="bg-slate-50 text-xs h-8 w-full px-2 border-slate-200 font-medium placeholder:italic placeholder:font-normal placeholder:text-[11px]"
                                  />
                                ) : (
                                  <div className="text-[11px] text-slate-400 italic py-1">{t("flanges.rules.notAssigned" as never)}</div>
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
                                    <span className="absolute right-2 text-[10px] text-muted-foreground pointer-events-none font-medium">{t("flanges.rules.weeksAbbr" as never)}</span>
                                  </div>
                                ) : (
                                  <div className="text-[11px] text-slate-400 py-1">
                                    {computed.total > 0 ? `${computed.total} ${t("flanges.rules.weeksAbbr" as never)}` : "-"}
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
