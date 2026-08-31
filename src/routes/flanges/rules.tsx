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
import { type AdvancedAllocationRule } from "@/lib/types";
import { getFlangesContracts, getAdvancedAllocationRules, saveAdvancedAllocationRule, deleteAdvancedAllocationRule } from "@/functions/flanges-contracts";
import { toast } from "sonner";
import { COUNTRY_NAMES } from "@/lib/constants";

export const Route = createFileRoute("/flanges/rules")({
  loader: async () => {
    const [contracts, dbRules] = await Promise.all([
      getFlangesContracts(),
      getAdvancedAllocationRules()
    ]);
    return { contracts, dbRules };
  },
  component: RulesPage,
});

function RulesPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { contracts, dbRules } = Route.useLoaderData();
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
            <h2 className="text-xl font-bold text-foreground">Flange Allocation Strategies 2027</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Define dynamic rules based on Project Country, Market Type, and Technical Specifications to automate flange allocations.
            </p>
          </div>
          <Button onClick={handleAddRule} className="gap-2">
            <Plus className="h-4 w-4" />
            Crear Nueva Regla
          </Button>
        </div>

        {rules.length === 0 ? (
          <div className="text-center py-12 bg-white/50 rounded-2xl border border-dashed border-border/60">
            <Target className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-foreground">No hay reglas definidas</h3>
            <p className="text-muted-foreground text-sm">Crea tu primera regla de asignación para automatizar las decisiones de compra.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {rules.map((rule, index) => (
              <RuleBuilderCard 
                key={rule.id || index} 
                rule={rule} 
                contracts={activeContracts}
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
  onUpdate, 
  onRemove, 
  onSave, 
  isSaving 
}: { 
  rule: AdvancedAllocationRule, 
  contracts: any[], 
  onUpdate: (r: AdvancedAllocationRule) => void,
  onRemove: () => void,
  onSave: () => void,
  isSaving: boolean
}) {
  const handleAddAction = () => {
    onUpdate({
      ...rule,
      actions: [...rule.actions, { contractId: "", priority: rule.actions.length + 1 }]
    });
  };

  const handleUpdateAction = (index: number, field: string, value: any) => {
    let newMarketType = rule.conditions.marketType;

    if (field === "contractId" && rule.conditions.projectCountry?.length) {
      const selectedContract = contracts.find(c => c.id === value);
      const pCountry = rule.conditions.projectCountry[0];
      
      if (selectedContract) {
        const sCountry = selectedContract.supplierCountry;
        const derivedMarketType = sCountry === pCountry ? "domestic" : "export";
        
        if (!rule.conditions.marketType || rule.conditions.marketType === "any") {
          // Autocompletar el tipo de mercado si estaba en "Cualquier Mercado"
          newMarketType = derivedMarketType;
          toast.info(`Mercado detectado automáticamente: ${derivedMarketType === 'domestic' ? 'Doméstico' : 'Exportación'}`);
        } else if (rule.conditions.marketType !== derivedMarketType) {
          // Intentar auto-cambiar el mercado si no hay conflicto con otros proveedores en la misma regla
          let canAutoFlip = true;
          for (let i = 0; i < rule.actions.length; i++) {
            if (i === index) continue; // Ignorar el que estamos cambiando
            const otherContract = contracts.find(c => c.id === rule.actions[i].contractId);
            if (otherContract) {
              const otherDerived = otherContract.supplierCountry === pCountry ? "domestic" : "export";
              if (otherDerived !== derivedMarketType) {
                canAutoFlip = false;
                break;
              }
            }
          }

          if (canAutoFlip) {
            newMarketType = derivedMarketType;
            toast.info(`Mercado actualizado automáticamente a: ${derivedMarketType === 'domestic' ? 'Doméstico' : 'Exportación'}`);
          } else {
            if (rule.conditions.marketType === "domestic") {
              toast.error(`Conflicto: El proveedor ${selectedContract.supplierName} es de ${COUNTRY_NAMES[sCountry] || sCountry}. Para el mercado "Doméstico" debe coincidir con el país de la regla (${COUNTRY_NAMES[pCountry] || pCountry}). No se puede autocompletar porque hay otros proveedores en la lista.`);
            } else {
              toast.error(`Conflicto: El proveedor ${selectedContract.supplierName} es de ${COUNTRY_NAMES[sCountry] || sCountry}. Para "Exportación", el proveedor no puede estar en el mismo país que dicta la regla. No se puede autocompletar porque hay otros proveedores en la lista.`);
            }
            return; // Block selection
          }
        }
      }
    }

    const newActions = [...rule.actions];
    newActions[index] = { ...newActions[index], [field]: value };
    
    if (newMarketType !== rule.conditions.marketType) {
      onUpdate({ ...rule, conditions: { ...rule.conditions, marketType: newMarketType }, actions: newActions });
    } else {
      onUpdate({ ...rule, actions: newActions });
    }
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
            placeholder="Nombre de la regla (ej. Alemania 2027)"
          />
          {!rule.isActive && <Badge variant="secondary">Inactiva</Badge>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => onUpdate({ ...rule, isActive: !rule.isActive })}>
            {rule.isActive ? "Desactivar" : "Activar"}
          </Button>
          <Button variant="outline" size="sm" onClick={onRemove} className="text-red-500 hover:bg-red-50 hover:text-red-600 border-red-200">
            <Trash2 className="h-4 w-4" />
          </Button>
          <Button size="sm" onClick={onSave} disabled={isSaving} className="gap-2">
            <Save className="h-4 w-4" />
            Guardar
          </Button>
        </div>
      </div>

      <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        <div className="lg:col-span-4 space-y-6">
          <div className="flex items-center gap-2 border-b pb-2">
            <MapPin className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground">Condiciones (IF)</h3>
          </div>
          
          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground font-semibold uppercase">País del Proyecto</Label>
              <Select 
                value={rule.conditions.projectCountry?.[0] || "ALL"} 
                onValueChange={(val) => onUpdate({ ...rule, conditions: { ...rule.conditions, projectCountry: val === "ALL" ? undefined : [val] } })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Cualquier País" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Cualquier País (Global)</SelectItem>
                  {Object.entries(COUNTRY_NAMES).map(([code, name]) => (
                    <SelectItem key={code} value={code}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground font-semibold uppercase">Tipo de Mercado</Label>
              <Select 
                value={rule.conditions.marketType || "any"} 
                onValueChange={(val: any) => {
                  if (val !== "any" && rule.conditions.projectCountry?.length) {
                    const pCountry = rule.conditions.projectCountry[0];
                    // Check existing actions
                    for (const action of rule.actions) {
                      const contract = contracts.find(c => c.id === action.contractId);
                      if (contract) {
                        const sCountry = contract.supplierCountry;
                        if (val === "domestic" && sCountry !== pCountry) {
                          toast.error(`No puedes cambiar a Doméstico: Ya tienes a ${contract.supplierName} (${COUNTRY_NAMES[sCountry] || sCountry}) en la lista.`);
                          return;
                        }
                        if (val === "export" && sCountry === pCountry) {
                          toast.error(`No puedes cambiar a Exportación: Ya tienes a ${contract.supplierName} (${COUNTRY_NAMES[sCountry] || sCountry}) en la lista.`);
                          return;
                        }
                      }
                    }
                  }
                  onUpdate({ ...rule, conditions: { ...rule.conditions, marketType: val } });
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Cualquier Mercado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Cualquier Mercado</SelectItem>
                  <SelectItem value="domestic">Doméstico (Local)</SelectItem>
                  <SelectItem value="export">Exportación</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground font-semibold uppercase text-amber-600 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> Excepción por Diámetro
              </Label>
              <div className="flex gap-2">
                <Input 
                  type="number" 
                  step="0.1" 
                  placeholder="Min Ø" 
                  value={rule.conditions.minDiameter || ""} 
                  onChange={(e) => onUpdate({ ...rule, conditions: { ...rule.conditions, minDiameter: e.target.value ? Number(e.target.value) : undefined } })}
                />
                <Input 
                  type="number" 
                  step="0.1" 
                  placeholder="Max Ø (ej. 5.6)" 
                  value={rule.conditions.maxDiameter || ""} 
                  onChange={(e) => onUpdate({ ...rule, conditions: { ...rule.conditions, maxDiameter: e.target.value ? Number(e.target.value) : undefined } })}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 space-y-6">
          <div className="flex items-center justify-between border-b pb-2">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-emerald-500" />
              <h3 className="font-semibold text-foreground">Acciones & Cupos (THEN)</h3>
            </div>
            <Button variant="outline" size="sm" onClick={handleAddAction} className="h-7 text-xs">
              <Plus className="h-3 w-3 mr-1" /> Añadir Prioridad
            </Button>
          </div>

          <div className="space-y-3">
            {rule.actions.length === 0 ? (
              <p className="text-sm text-muted-foreground italic text-center py-4 bg-slate-50 rounded-lg">Añade proveedores para definir cómo se repartirá la demanda si se cumplen las condiciones.</p>
            ) : (
              rule.actions.map((action, actionIndex) => (
                <div key={actionIndex} className="flex gap-3 items-center bg-slate-50 p-3 rounded-xl border border-slate-100 relative group">
                  <div className="bg-primary text-primary-foreground h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0">
                    {action.priority}
                  </div>
                  
                  <div className="flex-1">
                    <Select 
                      value={action.contractId} 
                      onValueChange={(val) => handleUpdateAction(actionIndex, "contractId", val)}
                    >
                      <SelectTrigger className="bg-white">
                        <SelectValue placeholder="Seleccionar Proveedor" />
                      </SelectTrigger>
                      <SelectContent>
                        {contracts.map(c => (
                          <SelectItem key={c.id} value={c.id}>{c.supplierName} ({c.contractName})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="w-[140px]">
                    <div className="relative">
                      <Input 
                        type="number"
                        placeholder="Cupo (Sets)"
                        value={action.quotaSets || ""}
                        onChange={(e) => handleUpdateAction(actionIndex, "quotaSets", e.target.value ? Number(e.target.value) : undefined)}
                        className="bg-white pr-12"
                      />
                      {(!action.quotaSets || action.quotaSets <= 0) && (
                        <span className="absolute right-3 top-2 text-xs text-muted-foreground pointer-events-none">Resto</span>
                      )}
                    </div>
                  </div>

                  <Button variant="ghost" size="icon" onClick={() => handleRemoveAction(actionIndex)} className="text-muted-foreground hover:text-red-500 hover:bg-red-50 h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))
            )}
          </div>
          
          {rule.actions.length > 0 && !rule.actions.some(a => !a.quotaSets) && (
            <div className="p-3 bg-amber-50 text-amber-800 text-sm rounded-lg border border-amber-200 mt-2 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <p>Has definido cupos exactos para todas las prioridades. Si un proyecto requiere más sets que la suma de todos estos cupos, el exceso quedará sin asignar. (Considera dejar el último proveedor con el Cupo vacío para que absorba "el resto").</p>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
