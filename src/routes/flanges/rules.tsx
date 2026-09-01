import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Save, MapPin, Target, AlertTriangle } from "lucide-react";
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
      getTowerManufacturers().catch(() => [])
    ]);
    return { contracts, dbRules, towerManufacturers };
  },
  component: RulesPage,
});

function RulesPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { contracts, dbRules, towerManufacturers } = Route.useLoaderData();
  const [rules, setRules] = useState<AdvancedAllocationRule[]>(dbRules);
  const [isSaving, setIsSaving] = useState(false);

  const handleAddRule = () => {
    const newRule: AdvancedAllocationRule = {
      id: "",
      name: "Nueva Estrategia",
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
  const handleAddAction = () => {
    onUpdate({
      ...rule,
      actions: [...rule.actions, { contractId: "", priority: rule.actions.length + 1 }]
    });
  };

  const handleConditionChange = (field: string, value: any) => {
    const newConditions = { ...rule.conditions, [field]: value };

    if (newConditions.projectCountry?.[0] && newConditions.towerManufacturerId) {
      const projCountry = newConditions.projectCountry[0];
      const manufacturer = towerManufacturers.find(m => m.id === newConditions.towerManufacturerId);
      
      if (manufacturer && manufacturer.country) {
        newConditions.marketType = projCountry === manufacturer.country ? "domestic" : "export";
      }
    } else {
      newConditions.marketType = "any";
    }

    onUpdate({ ...rule, conditions: newConditions });
  };

  const handleUpdateAction = (index: number, field: string, value: any) => {
    const newActions = [...rule.actions];
    newActions[index] = { ...newActions[index], [field]: value };
    onUpdate({ ...rule, actions: newActions });
  };

  const handleRemoveAction = (index: number) => {
    const newActions = rule.actions.filter((_, i) => i !== index);
    const reordered = newActions.map((a, i) => ({ ...a, priority: i + 1 }));
    onUpdate({ ...rule, actions: reordered });
  };

  return (
    <Card className="border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white overflow-hidden">
      <div className="bg-slate-50 border-b border-slate-100 p-4 flex items-center justify-between">
        <div className="flex items-center gap-3 flex-1">
          <Input 
            value={rule.name} 
            onChange={(e) => onUpdate({ ...rule, name: e.target.value })}
            className="font-bold text-lg bg-transparent border-transparent hover:border-input focus:bg-white max-w-[300px]"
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
            <h3 className="font-semibold text-lg text-foreground">{t("flanges.rules.conditions" as never)}</h3>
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
              <h3 className="font-semibold text-lg text-foreground">{t("flanges.rules.actions" as never)}</h3>
            </div>
            <Button variant="outline" size="sm" onClick={handleAddAction} className="h-9 text-xs">
              <Plus className="h-4 w-4 mr-1" /> {t("flanges.rules.addPriority" as never)}
            </Button>
          </div>

          <div className="space-y-4">
            {rule.actions.length === 0 ? (
              <p className="text-sm text-muted-foreground italic text-center py-6 bg-slate-50 rounded-xl border border-dashed border-slate-200">{t("flanges.rules.actionsEmpty" as never)}</p>
            ) : (
              rule.actions.map((action, actionIndex) => (
                <div key={actionIndex} className="flex gap-4 items-start bg-slate-50 p-5 rounded-xl border border-slate-200 relative group w-full">
                  {/* Left Column: Priority Badge */}
                  <div className="bg-blue-600 text-white h-8 w-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 shadow-sm mt-0.5">
                    {action.priority}
                  </div>
                  
                  {/* Right Column: Stacked Fields */}
                  <div className="flex-1 flex flex-col gap-4">
                    <div className="space-y-1.5 pr-8">
                      <Label className="text-[12px] font-bold text-slate-500 uppercase">{t("flanges.rules.assignedSupplier" as never)}</Label>
                      <Select 
                        value={action.contractId} 
                        onValueChange={(val) => handleUpdateAction(actionIndex, "contractId", val)}
                      >
                        <SelectTrigger className="bg-white text-sm h-12 w-full px-3">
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
                            <SelectItem key={c.id} value={c.id} className="text-sm">{c.supplierName} ({c.contractName})</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex flex-col gap-4 pr-8">
                      <div className="space-y-1.5">
                         <Label className="text-[12px] font-bold text-slate-500 uppercase">{t("flanges.rules.countryOfOrigin" as never)}</Label>
                         <div className="w-full bg-slate-100/70 border border-slate-200 rounded-md h-12 flex items-center px-3 text-sm text-muted-foreground font-medium truncate" title={t("flanges.rules.countryOfOrigin" as never)}>
                            {(() => {
                              const c = contracts.find(c => c.id === action.contractId);
                              return c ? (COUNTRY_NAMES[c.supplierCountry] || c.supplierCountry) : t("flanges.rules.country" as never);
                            })()}
                         </div>
                      </div>
                      
                      <div className="space-y-1.5">
                         <Label className="text-[12px] font-bold text-slate-500 uppercase">{t("flanges.rules.quota" as never)}</Label>
                         <div className="relative">
                            <Input 
                              type="number"
                              placeholder={t("flanges.rules.maxQuota" as never)}
                              value={action.quotaSets || ""}
                              onChange={(e) => handleUpdateAction(actionIndex, "quotaSets", e.target.value ? Number(e.target.value) : undefined)}
                              className="bg-white text-sm h-12 w-full px-3"
                            />
                         </div>
                      </div>
                    </div>
                  </div>

                  <Button variant="ghost" size="icon" onClick={() => handleRemoveAction(actionIndex)} className="absolute top-3 right-3 text-muted-foreground hover:text-red-600 hover:bg-red-50 h-9 w-9 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Trash2 className="h-5 w-5" />
                  </Button>
                </div>
              ))
            )}
          </div>
          
          {rule.actions.length > 0 && !rule.actions.some(a => !a.quotaSets) && (
            <div className="p-4 bg-amber-50 text-amber-800 text-sm rounded-xl border border-amber-200 mt-2 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 mt-0.5 shrink-0" />
              <p>{t("flanges.rules.warningQuotas" as never)}</p>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
