import { useState, useMemo } from "react";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { Plus, Layers, Check, X, Search } from "lucide-react";
import { NORDEX_TOWER_MODELS } from "@/lib/types";
import { AVAILABLE_STEEL_GRADES } from "@/lib/constants";

export interface SurchargeItem {
  id: string;
  type: string;
  model?: string;
  description: string;
  isIndexed: boolean;
  amount: number;
  currency?: string;
  indexSource?: string;
  formula?: string;
}

export interface AddSurchargeDialogProps {
  onAdd: (s: SurchargeItem) => void;
  availableCurrencies?: string[];
  contractCurrency?: string;
  availableFullTowers?: string[];
  triggerButtonText?: string;
  buttonVariant?: "outline" | "default" | "secondary" | "ghost";
  buttonSize?: "sm" | "default" | "lg";
}

export function AddSurchargeDialog({ 
  onAdd, 
  availableCurrencies = [], 
  contractCurrency = "EUR",
  availableFullTowers = [],
  triggerButtonText,
  buttonVariant = "outline",
  buttonSize = "sm",
}: AddSurchargeDialogProps) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [surchargeType, setSurchargeType] = useState("thickness");
  const [condition, setCondition] = useState("");
  const [amount, setAmount] = useState("");
  const [isIndexed, setIsIndexed] = useState(false);
  const [indexSource, setIndexSource] = useState("");
  const [formula, setFormula] = useState("");
  const [currency, setCurrency] = useState(contractCurrency);

  // Multi-tower selection states
  const [selectedTowers, setSelectedTowers] = useState<string[]>([]);
  const [towerSearch, setTowerSearch] = useState("");

  const towersList: string[] = availableFullTowers.length > 0 ? availableFullTowers : (NORDEX_TOWER_MODELS as unknown as string[]);
  const filteredTowers = useMemo(() => {
    if (!towerSearch.trim()) return towersList;
    const term = towerSearch.toLowerCase().trim();
    return towersList.filter((t: string) => t.toLowerCase().includes(term));
  }, [towersList, towerSearch]);

  const toggleTower = (m: string) => {
    setSelectedTowers(prev => prev.includes(m) ? prev.filter(x => x !== m) : [...prev, m]);
  };
  const selectAllTowers = () => {
    setSelectedTowers(Array.from(new Set([...selectedTowers, ...filteredTowers])));
  };
  const deselectAllTowers = () => {
    setSelectedTowers([]);
  };

  const handleSave = () => {
    if (surchargeType === "tower_model") {
      const modelsToSave = selectedTowers.length > 0 ? selectedTowers : (condition ? [condition] : []);
      if (modelsToSave.length === 0) return;

      modelsToSave.forEach((m, idx) => {
        onAdd({ 
          id: `S-${Date.now()}-${idx}`, 
          type: "tower_model", 
          model: m,
          description: `Modelo ${m}`, 
          isIndexed, 
          amount: Number(amount) || 0, 
          currency: !isIndexed ? contractCurrency : undefined, 
          indexSource: isIndexed ? indexSource : undefined, 
          formula: isIndexed ? formula : undefined 
        });
      });
    } else {
      if (!condition && surchargeType !== "custom") return;
      const typeLabels: Record<string, string> = {
        thickness: lang === "es" ? "Espesor" : "Thickness",
        width: lang === "es" ? "Ancho" : "Width",
        weight: lang === "es" ? "Peso" : "Weight",
        length: lang === "es" ? "Largo" : "Length",
        grade: lang === "es" ? "Calidad" : "Grade",
        z_test: "Z-Testing",
        base_metal: lang === "es" ? "Metal Base" : "Base Metal",
        alloy: lang === "es" ? "Aleación" : "Alloy",
        tower_model: lang === "es" ? "Modelo" : "Model",
        custom: lang === "es" ? "Personalizado" : "Custom",
      };
      
      const finalDesc = surchargeType === "custom" 
        ? condition || (lang === "es" ? "Recargo personalizado" : "Custom surcharge")
        : `${typeLabels[surchargeType] || surchargeType} ${condition}`;
      
      onAdd({ 
        id: `S-${Date.now()}`, 
        type: surchargeType, 
        model: undefined,
        description: finalDesc, 
        isIndexed, 
        amount: Number(amount) || 0, 
        currency: !isIndexed ? contractCurrency : undefined, 
        indexSource: isIndexed ? indexSource : undefined, 
        formula: isIndexed ? formula : undefined 
      });
    }

    setOpen(false); 
    setCondition(""); 
    setSelectedTowers([]);
    setTowerSearch("");
    setSurchargeType("thickness"); 
    setAmount(""); 
    setIsIndexed(false); 
    setIndexSource(""); 
    setFormula(""); 
    setCurrency(contractCurrency);
  };

  const getPlaceholder = (type: string) => {
    switch (type) {
      case "thickness": return "Ej. > 40mm, ≥ 50mm";
      case "width": return "Ej. > 2500mm";
      case "weight": return "Ej. > 15t, > 20t";
      case "length": return "Ej. > 18000mm";
      case "grade": return "Ej. S355ML, S420M";
      case "z_test": return "Ej. Z25, Z35";
      case "base_metal": return "Ej. Metal Surcharge Q3";
      case "alloy": return "Ej. Alloy Surcharge 2026";
      default: return lang === "es" ? "Especificar condición o detalle..." : "Specify details...";
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={buttonVariant} size={buttonSize} className="h-8 text-[12px] gap-1.5">
          <Plus className="h-3.5 w-3.5" /> 
          {triggerButtonText || t("steel.contracts.details.dialog.surcharge.trigger") || (lang === "es" ? "Añadir Recargo" : "Add Surcharge")}
        </Button>
      </DialogTrigger>
      <DialogContent className={cn("sm:max-w-[480px] transition-all", surchargeType === "tower_model" && "sm:max-w-[560px]")}>
        <DialogHeader>
          <DialogTitle>{t("steel.contracts.details.dialog.surcharge.title") || (lang === "es" ? "Añadir Recargo al Contrato" : "Add Surcharge to Contract")}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="grid gap-1.5">
              <Label className="text-[12px] font-semibold">{lang === "es" ? "Tipo de Recargo" : "Surcharge Type"}</Label>
              <select 
                value={surchargeType} 
                onChange={e => setSurchargeType(e.target.value)} 
                className="h-9 text-[13px] rounded-md border border-input bg-background px-3 py-1 shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <optgroup label={lang === "es" ? "Técnicos de Chapa" : "Plate Technical"}>
                  <option value="thickness">{lang === "es" ? "Espesor (Thickness)" : "Thickness"}</option>
                  <option value="width">{lang === "es" ? "Ancho (Width)" : "Width"}</option>
                  <option value="weight">{lang === "es" ? "Peso (Weight)" : "Weight"}</option>
                  <option value="length">{lang === "es" ? "Largo (Length)" : "Length"}</option>
                  <option value="grade">{lang === "es" ? "Calidad / Grado (Grade)" : "Grade"}</option>
                  <option value="z_test">{lang === "es" ? "Z-Testing (Propiedades Z)" : "Z-Testing"}</option>
                </optgroup>
                <optgroup label={lang === "es" ? "Mercado / Indexados" : "Market / Indexed"}>
                  <option value="base_metal">{lang === "es" ? "Recargo Metal Base (Base Metal)" : "Base Metal Surcharge"}</option>
                  <option value="alloy">{lang === "es" ? "Recargo Aleación (Alloy)" : "Alloy Surcharge"}</option>
                </optgroup>
                <optgroup label={lang === "es" ? "Modelos y Personalizados" : "Models & Custom"}>
                  <option value="tower_model">{t("steel.contracts.details.dialog.surcharge.typeTowerModel" as never) || (lang === "es" ? "Modelo Torre (Tower Model)" : "Tower Model")}</option>
                  <option value="custom">{lang === "es" ? "Otro / Personalizado" : "Other / Custom"}</option>
                </optgroup>
              </select>
            </div>
            {surchargeType !== "tower_model" && (
              <div className="grid gap-1.5">
                <Label className="text-[12px] font-semibold">
                  {surchargeType === "custom" 
                    ? (t("steel.contracts.details.dialog.surcharge.desc") || (lang === "es" ? "Descripción" : "Description"))
                    : (lang === "es" ? "Condición / Detalle" : "Condition / Detail")}
                </Label>
                <Input 
                  value={condition} 
                  onChange={e => setCondition(e.target.value)} 
                  placeholder={getPlaceholder(surchargeType)} 
                  list={surchargeType === "grade" ? "surcharge-available-grades" : undefined}
                  className="h-9 text-[13px]" 
                />
                {surchargeType === "grade" && (
                  <datalist id="surcharge-available-grades">
                    {AVAILABLE_STEEL_GRADES.map(g => (
                      <option key={g} value={g} />
                    ))}
                  </datalist>
                )}
              </div>
            )}
          </div>

          {/* Multi-Tower Selector inside Modal when tower_model */}
          {surchargeType === "tower_model" && (
            <div className="space-y-2.5 p-3 rounded-lg bg-muted/10 border border-border">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-[12px] font-bold text-foreground flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-primary" />
                  <span>{t("steel.contracts.strategy.tower.cardTitle" as never) || "Modelos de Torre (Full Tower)"}</span>
                </Label>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={selectAllTowers}
                    className="h-6 text-[10.5px] px-2 gap-1 border-border/80 hover:bg-primary/5 hover:text-primary font-medium"
                  >
                    <Check className="w-3 h-3 text-primary" />
                    {t("steel.contracts.strategy.tower.selectAll" as never) || (lang === "es" ? "Seleccionar todas" : "Select all")}
                    {filteredTowers.length < towersList.length && ` (${filteredTowers.length})`}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={deselectAllTowers}
                    disabled={selectedTowers.length === 0}
                    className="h-6 text-[10.5px] px-2 text-muted-foreground hover:text-danger"
                  >
                    <X className="w-3 h-3" />
                    {t("steel.contracts.strategy.tower.deselectAll" as never) || (lang === "es" ? "Deseleccionar" : "Deselect all")}
                  </Button>
                </div>
              </div>

              {/* Live search input */}
              <div className="relative">
                <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={towerSearch}
                  onChange={e => setTowerSearch(e.target.value)}
                  placeholder={t("steel.contracts.strategy.tower.searchPlaceholder" as never) || (lang === "es" ? "Buscar modelo de torre..." : "Search tower model...")}
                  className="h-7 text-[11.5px] pl-7 pr-6 bg-background"
                />
                {towerSearch && (
                  <button
                    type="button"
                    onClick={() => setTowerSearch("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>

              {/* Selection Summary */}
              <div className="flex items-center justify-between text-[11px] px-0.5">
                <span className="font-semibold text-foreground">
                  {t("steel.contracts.strategy.tower.selectedSummary" as never, { count: selectedTowers.length, total: towersList.length }) || 
                   (lang === "es" ? `${selectedTowers.length} de ${towersList.length} seleccionadas` : `${selectedTowers.length} of ${towersList.length} selected`)}
                </span>
                {selectedTowers.length > 0 && selectedTowers.length < towersList.length && (
                  <span className="text-muted-foreground">
                    {t("steel.contracts.strategy.tower.excludedSummary" as never, { count: towersList.length - selectedTowers.length }) ||
                     (lang === "es" ? `(${towersList.length - selectedTowers.length} excluidas)` : `(${towersList.length - selectedTowers.length} excluded)`)}
                  </span>
                )}
              </div>

              {/* Scrollable multi-select grid */}
              <div className="max-h-44 overflow-y-auto border border-border/70 rounded-md p-1.5 bg-background grid grid-cols-1 sm:grid-cols-2 gap-1 select-none">
                {filteredTowers.length > 0 ? (
                  filteredTowers.map((m: string) => {
                    const isSel = selectedTowers.includes(m);
                    return (
                      <div
                        key={m}
                        onClick={() => toggleTower(m)}
                        className={cn(
                          "flex items-center gap-2 p-1.5 rounded border text-[11px] cursor-pointer transition-colors",
                          isSel
                            ? "border-primary/50 bg-primary/10 text-foreground font-medium shadow-2xs"
                            : "border-border/40 bg-muted/5 hover:bg-muted/30 text-muted-foreground"
                        )}
                      >
                        <Checkbox
                          checked={isSel}
                          onCheckedChange={() => toggleTower(m)}
                          className="data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground shrink-0"
                        />
                        <span className="truncate font-mono text-[10.5px]">{m}</span>
                      </div>
                    );
                  })
                ) : (
                  <div className="col-span-full text-center py-4 text-[11px] text-muted-foreground italic">
                    {t("steel.contracts.strategy.tower.noMatching" as never) || (lang === "es" ? "No se encontraron modelos" : "No matching models")}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <input 
              type="checkbox" 
              id="s-idx-common" 
              checked={isIndexed} 
              onChange={e => setIsIndexed(e.target.checked)} 
              className="rounded h-4 w-4 text-primary focus:ring-primary" 
            />
            <Label htmlFor="s-idx-common" className="text-[12px] font-medium cursor-pointer">
              {t("steel.contracts.details.dialog.surcharge.indexed") || (lang === "es" ? "Recargo indexado a índice / fórmula" : "Indexed surcharge")}
            </Label>
          </div>

          {!isIndexed ? (
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label className="text-[12px] font-semibold">{t("steel.contracts.details.dialog.surcharge.fixed_value") || (lang === "es" ? "Importe Fijo (+)" : "Fixed Amount (+)")}</Label>
                <Input 
                  type="number" 
                  step="any"
                  placeholder="Ej. 25" 
                  value={amount} 
                  onChange={e => setAmount(e.target.value)} 
                  className="h-9 text-[13px] font-semibold text-right" 
                />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-[12px] font-semibold">{t("steel.contracts.details.dialog.surcharge.currency") || (lang === "es" ? "Moneda" : "Currency")}</Label>
                <div className="h-9 flex items-center px-3 rounded-md border border-primary/20 bg-primary/5 text-[13px] font-bold text-primary select-none">
                  {contractCurrency}/t
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label className="text-[12px] font-semibold">{t("steel.contracts.details.dialog.surcharge.index") || (lang === "es" ? "Fuente / Índice" : "Index Source")}</Label>
                <Input 
                  value={indexSource} 
                  onChange={e => setIndexSource(e.target.value)} 
                  placeholder="Ej. Platts TSI, Kallanish" 
                  className="h-9 text-[13px]" 
                />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-[12px] font-semibold">{t("steel.contracts.details.dialog.surcharge.formula") || (lang === "es" ? "Fórmula" : "Formula")}</Label>
                <Input 
                  value={formula} 
                  onChange={e => setFormula(e.target.value)} 
                  placeholder="Ej. Index * 1.05 + 15" 
                  className="h-9 text-[13px] font-mono" 
                />
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} className="h-9 text-[13px]">
            {t("steel.contracts.details.dialog.cancel") || (lang === "es" ? "Cancelar" : "Cancel")}
          </Button>
          <Button 
            onClick={handleSave} 
            disabled={surchargeType === "tower_model" ? selectedTowers.length === 0 : (!condition && surchargeType !== "custom")} 
            className="h-9 text-[13px] bg-primary"
          >
            {surchargeType === "tower_model" && selectedTowers.length > 1
              ? `${t("steel.contracts.details.dialog.save") || (lang === "es" ? "Guardar" : "Save")} (${selectedTowers.length})`
              : (t("steel.contracts.details.dialog.save") || (lang === "es" ? "Guardar" : "Save"))}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

