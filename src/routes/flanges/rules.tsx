import { useState, useMemo } from "react";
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
import { Plus, Trash2, Save, MapPin, Target, AlertTriangle, Globe2, ChevronDown, Clock, ChevronRight, ChevronUp, X, DoorOpen, Building2, Check, Search } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { type AdvancedAllocationRule, type TowerManufacturer } from "@/lib/types";
import { getFlangesContracts, getAdvancedAllocationRules, saveAdvancedAllocationRule, deleteAdvancedAllocationRule } from "@/functions/flanges-contracts";
import { getTowerManufacturers } from "@/functions/projects";
import { toast } from "sonner";
import { REGIONS, COUNTRY_NAMES } from "@/lib/constants";
import { calculateDomesticExportClassification, normalizeCountry } from "@/lib/classification";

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
        await (deleteAdvancedAllocationRule as any)({ data: { id: rule.id } });
        setRules(rules.filter((_, i) => i !== index));
        toast.success(t("flanges.rules.toastDeleted" as never));
      }
    } else {
      setRules(rules.filter((_, i) => i !== index));
    }
  };

  const handleSaveRule = async (rule: AdvancedAllocationRule) => {
    // Si usa agrupaciones por país, validar que haya mapeos y que todos tengan fabricantes y países seleccionados
    if (rule.conditions.countryGroupings && rule.conditions.countryGroupings.length > 0) {
      const allValid = rule.conditions.countryGroupings.every((g: any) => {
        const hasCountries = (g.countries && g.countries.length > 0) || (g.country && g.country.trim().length > 0);
        const hasMfrs = g.towerManufacturerIds && g.towerManufacturerIds.length > 0;
        return hasCountries && hasMfrs;
      });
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
      const res = await (saveAdvancedAllocationRule as any)({ data: rule });
      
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
                {lang === "es" ? "Todos" : "All"} ({rules.length})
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
                ⭕ {lang === "es" ? "Bridas" : "Flanges"} ({flangesCount})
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
                🚪 {lang === "es" ? "Marcos de Puerta" : "Door Frames"} ({doorFramesCount})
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

// ============================================================
// REGIONAL CONSTANTS & SMART CLASSIFICATION HELPERS
// ============================================================

const REGIONAL_GROUPS = [
  {
    id: "Europe",
    name: "Europe (CBAM)",
    badge: "CBAM",
    icon: "🇪🇺",
    countries: REGIONS.Europe || [],
  },
  {
    id: "Turkey",
    name: "Turkey",
    icon: "🇹🇷",
    countries: REGIONS.Turkey || ["TR"],
  },
  {
    id: "LATAM",
    name: "Latin America",
    icon: "🌎",
    countries: REGIONS.LATAM || [],
  },
  {
    id: "Asia",
    name: "Asia-Pacific",
    icon: "🌏",
    countries: REGIONS.Asia || [],
  },
  {
    id: "NorthAmerica",
    name: "North America",
    icon: "🇺🇸🇨🇦",
    countries: [...(REGIONS.US || ["US"]), ...(REGIONS.Canada || ["CA"])],
  },
  {
    id: "MEA",
    name: "Middle East & Africa",
    icon: "🌍",
    countries: REGIONS.MEA || [],
  },
];

interface SmartClassificationResult {
  type: "domestic" | "export" | "mixed";
  label: string;
  domesticCount: number;
  exportCount: number;
  isDomestic: boolean;
  tooltip: string;
  badgeClass: string;
  dotClass: string;
}

function getSmartClassification(
  mCountryRaw: string | undefined, 
  projectCountries: string[],
  lang: string = "es"
): SmartClassificationResult | null {
  if (!mCountryRaw || !projectCountries || projectCountries.length === 0) {
    return null;
  }

  if (projectCountries.includes("GLOBAL")) {
    return {
      type: "mixed",
      label: "Global (Dom + Exp)",
      domesticCount: 1,
      exportCount: 1,
      isDomestic: false,
      tooltip: lang === "es" ? "Aplica a todos los proyectos globales, combinando entregas locales y de exportación." : "Applies to all global projects, combining local and export deliveries.",
      badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
      dotClass: "bg-purple-500",
    };
  }

  const mNorm = normalizeCountry(mCountryRaw);
  let domesticCount = 0;
  let exportCount = 0;
  const domesticCountries: string[] = [];
  const exportCountries: string[] = [];

  for (const c of projectCountries) {
    const pNorm = normalizeCountry(c);
    if (pNorm.iso2 === mNorm.iso2) {
      domesticCount++;
      domesticCountries.push(pNorm.name || c);
    } else {
      exportCount++;
      exportCountries.push(pNorm.name || c);
    }
  }

  const factoryCountryName = mNorm.name || mCountryRaw;

  if (domesticCount > 0 && exportCount === 0) {
    return {
      type: "domestic",
      label: `${factoryCountryName} ${lang === "es" ? "Doméstico" : "Domestic"}`,
      domesticCount,
      exportCount: 0,
      isDomestic: true,
      tooltip: lang === "es"
        ? `100% de los proyectos seleccionados (${domesticCountries.join(", ")}) se instalan en el país del fabricante (${factoryCountryName}).`
        : `100% of selected projects (${domesticCountries.join(", ")}) are installed in the manufacturer's country (${factoryCountryName}).`,
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      dotClass: "bg-emerald-500",
    };
  }

  if (exportCount > 0 && domesticCount === 0) {
    const countSuffix = exportCount > 1 ? (lang === "es" ? ` (${exportCount} países)` : ` (${exportCount} countries)`) : "";
    return {
      type: "export",
      label: `${factoryCountryName} ${lang === "es" ? "Exportación" : "Export"}${countSuffix}`,
      domesticCount: 0,
      exportCount,
      isDomestic: false,
      tooltip: lang === "es"
        ? `Todos los proyectos (${exportCountries.slice(0, 4).join(", ")}${exportCountries.length > 4 ? ` +${exportCountries.length - 4}` : ""}) son exportados fuera de ${factoryCountryName}.`
        : `All projects (${exportCountries.slice(0, 4).join(", ")}${exportCountries.length > 4 ? ` +${exportCountries.length - 4}` : ""}) are exported outside of ${factoryCountryName}.`,
      badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
      dotClass: "bg-blue-500",
    };
  }

  return {
    type: "mixed",
    label: lang === "es" ? `Mixto (${domesticCount} Dom · ${exportCount} Exp)` : `Mixed (${domesticCount} Dom · ${exportCount} Exp)`,
    domesticCount,
    exportCount,
    isDomestic: false,
    tooltip: lang === "es"
      ? `Doméstico para ${domesticCountries.join(", ")} y Exportación para ${exportCountries.slice(0, 3).join(", ")}${exportCountries.length > 3 ? ` +${exportCountries.length - 3}` : ""}.`
      : `Domestic for ${domesticCountries.join(", ")} and Export for ${exportCountries.slice(0, 3).join(", ")}${exportCountries.length > 3 ? ` +${exportCountries.length - 3}` : ""}.`,
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
    dotClass: "bg-purple-500",
  };
}

// ============================================================
// REGIONAL COUNTRY PICKER COMPONENT
// ============================================================

function RegionalCountryPicker({
  selectedCountries,
  onChange,
  lang,
}: {
  selectedCountries: string[];
  onChange: (countries: string[]) => void;
  lang: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const isAllEuropeSelected = REGIONS.Europe ? REGIONS.Europe.every(c => selectedCountries.includes(c)) : false;

  const toggleCountry = (code: string) => {
    let next = selectedCountries.filter(c => c !== "GLOBAL");
    if (next.includes(code)) {
      next = next.filter(c => c !== code);
    } else {
      next = [...next, code];
    }
    onChange(next);
  };

  const toggleRegion = (regionCountries: string[]) => {
    let next = selectedCountries.filter(c => c !== "GLOBAL");
    const allSelected = regionCountries.every(c => next.includes(c));
    if (allSelected) {
      next = next.filter(c => !regionCountries.includes(c));
    } else {
      const set = new Set([...next, ...regionCountries]);
      next = Array.from(set);
    }
    onChange(next);
  };

  const selectAllEurope = () => {
    const next = Array.from(new Set([...selectedCountries.filter(c => c !== "GLOBAL"), ...(REGIONS.Europe || [])]));
    onChange(next);
  };

  const selectGlobal = () => {
    onChange(["GLOBAL"]);
  };

  const clearAll = () => {
    onChange([]);
  };

  const filteredGroups = REGIONAL_GROUPS.map(rg => {
    const filteredCountries = rg.countries.filter(c => {
      const name = (COUNTRY_NAMES as Record<string, string>)[c] || "";
      const query = search.toLowerCase().trim();
      return c.toLowerCase().includes(query) || name.toLowerCase().includes(query);
    });
    return { ...rg, countries: filteredCountries };
  }).filter(rg => rg.countries.length > 0);

  const renderTriggerContent = () => {
    if (selectedCountries.length === 0) {
      return <span className="text-muted-foreground">{lang === "es" ? "Seleccionar países o regiones..." : "Select countries or regions..."}</span>;
    }
    if (selectedCountries.includes("GLOBAL")) {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
          <Globe2 className="h-3.5 w-3.5" />
          {lang === "es" ? "Global (Todos los países)" : "Global (All countries)"}
        </span>
      );
    }

    if (isAllEuropeSelected && selectedCountries.length === (REGIONS.Europe?.length || 0)) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
          <span>🇪🇺</span>
          <span>{lang === "es" ? `Toda Europa (CBAM · ${selectedCountries.length} países)` : `All Europe (CBAM · ${selectedCountries.length} countries)`}</span>
        </span>
      );
    }

    const displayCount = 3;
    const firstCodes = selectedCountries.slice(0, displayCount);
    const extraCount = selectedCountries.length - displayCount;

    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        {firstCodes.map(code => {
          const name = (COUNTRY_NAMES as Record<string, string>)[code] || code;
          return (
            <span key={code} className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
              <span className="font-bold text-slate-900">{code}</span>
              <span className="text-[10px] text-slate-500 max-w-[85px] truncate">{name}</span>
            </span>
          );
        })}
        {extraCount > 0 && (
          <span className="text-[11px] font-bold text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
            +{extraCount} {lang === "es" ? "más" : "more"} ({selectedCountries.length} total)
          </span>
        )}
      </div>
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={`w-full min-h-[44px] h-auto justify-between px-3 py-1.5 text-sm font-normal bg-white border-slate-200 shadow-2xs hover:border-blue-300 ${
            selectedCountries.length === 0 ? "border-red-300 ring-1 ring-red-100" : ""
          }`}
        >
          <div className="flex-1 pr-2 text-left">{renderTriggerContent()}</div>
          <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[490px] p-3 max-h-[520px] flex flex-col shadow-xl" align="start">
        <div className="pb-2.5 mb-2 border-b border-slate-100 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600 font-semibold">
            <span>{lang === "es" ? "Selección Rápida por Región" : "Quick Region Selection"}</span>
            <span className="text-[11px] text-slate-400 font-normal">
              {selectedCountries.length} {lang === "es" ? "seleccionados" : "selected"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={selectAllEurope}
              className={`h-7 text-xs font-semibold px-2 border-indigo-200 cursor-pointer ${
                isAllEuropeSelected ? "bg-indigo-600 text-white hover:bg-indigo-700" : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
              }`}
            >
              🇪🇺 {lang === "es" ? "+ Toda Europa (CBAM)" : "+ All Europe (CBAM)"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => toggleRegion(REGIONS.LATAM || [])}
              className="h-7 text-xs font-semibold px-2 bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 cursor-pointer"
            >
              🌎 + LATAM
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => toggleRegion(REGIONS.Asia || [])}
              className="h-7 text-xs font-semibold px-2 bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 cursor-pointer"
            >
              🌏 + Asia
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={selectGlobal}
              className="h-7 text-xs font-semibold px-2 bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 cursor-pointer"
            >
              🌐 Global
            </Button>
            {selectedCountries.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearAll}
                className="h-7 text-xs text-slate-500 hover:text-red-600 hover:bg-red-50 ml-auto px-1.5 cursor-pointer"
              >
                <X className="h-3 w-3 mr-1" /> {lang === "es" ? "Limpiar" : "Clear"}
              </Button>
            )}
          </div>
          <div className="relative">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === "es" ? "Buscar país o código ISO..." : "Search country or ISO code..."}
              className="h-8 text-xs pl-8 pr-3 bg-slate-50 border-slate-200"
            />
            <Globe2 className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-3 pr-1 max-h-[350px]">
          {filteredGroups.map(rg => {
            const allSelected = rg.countries.every(c => selectedCountries.includes(c));
            const selectedInRegion = rg.countries.filter(c => selectedCountries.includes(c)).length;

            return (
              <div key={rg.id} className="border border-slate-200 rounded-lg p-2.5 bg-slate-50/50">
                <div className="flex items-center justify-between mb-2 pb-1 border-b border-slate-200/60">
                  <div className="flex items-center gap-1.5">
                    <span className="text-base">{rg.icon}</span>
                    <span className="text-xs font-bold text-slate-800">{rg.name}</span>
                    {rg.badge && (
                      <span className="text-[9px] font-bold bg-indigo-100 text-indigo-700 px-1.5 py-0.2 rounded border border-indigo-200">
                        {rg.badge}
                      </span>
                    )}
                    <span className="text-[10px] text-muted-foreground ml-1">
                      ({selectedInRegion}/{rg.countries.length})
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleRegion(rg.countries)}
                    className="h-6 text-[11px] font-semibold text-blue-600 hover:bg-blue-50 px-2 cursor-pointer"
                  >
                    {allSelected ? (lang === "es" ? "Quitar región" : "Deselect region") : (lang === "es" ? "Elegir región" : "Select region")}
                  </Button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {rg.countries.map(code => {
                    const isChecked = selectedCountries.includes(code);
                    const name = (COUNTRY_NAMES as Record<string, string>)[code] || code;
                    return (
                      <label
                        key={code}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer text-xs transition-all border ${
                          isChecked ? "bg-white border-blue-300 font-medium text-blue-900 shadow-2xs" : "hover:bg-white/80 border-transparent text-slate-600"
                        }`}
                      >
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={() => toggleCountry(code)}
                          className="h-3.5 w-3.5"
                        />
                        <span className="font-bold text-[11px] text-slate-900">{code}</span>
                        <span className="truncate text-[11px] text-slate-600" title={name}>{name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ============================================================
// REGIONAL TOWER MANUFACTURER PICKER COMPONENT
// ============================================================

function RegionalManufacturerPicker({
  selectedMfrIds,
  onChange,
  towerManufacturers,
  projectCountries,
  lang,
}: {
  selectedMfrIds: string[];
  onChange: (ids: string[]) => void;
  towerManufacturers: TowerManufacturer[];
  projectCountries: string[];
  lang: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const mfrsByCountry = useMemo(() => {
    const groups: Record<string, TowerManufacturer[]> = {};
    for (const m of towerManufacturers) {
      const c = m.country || "Other";
      if (!groups[c]) groups[c] = [];
      groups[c].push(m);
    }
    return groups;
  }, [towerManufacturers]);

  const toggleMfr = (id: string) => {
    if (selectedMfrIds.includes(id)) {
      onChange(selectedMfrIds.filter(i => i !== id));
    } else {
      onChange([...selectedMfrIds, id]);
    }
  };

  const toggleCountryMfrs = (countryCode: string) => {
    const mfrsInCountry = (mfrsByCountry[countryCode] || []).map(m => m.id);
    const allSelected = mfrsInCountry.every(id => selectedMfrIds.includes(id));
    if (allSelected) {
      onChange(selectedMfrIds.filter(id => !mfrsInCountry.includes(id)));
    } else {
      const set = new Set([...selectedMfrIds, ...mfrsInCountry]);
      onChange(Array.from(set));
    }
  };

  const selectAll = () => {
    onChange(towerManufacturers.map(m => m.id));
  };

  const clearAll = () => {
    onChange([]);
  };

  const renderTriggerContent = () => {
    if (selectedMfrIds.length === 0) {
      return <span className="text-muted-foreground">{lang === "es" ? "Seleccionar Fabricante(s)..." : "Select Manufacturer(s)..."}</span>;
    }

    const selectedMfrs = towerManufacturers.filter(m => selectedMfrIds.includes(m.id));
    const maxDisplay = 2;
    const displayed = selectedMfrs.slice(0, maxDisplay);
    const extraCount = selectedMfrs.length - maxDisplay;

    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        {displayed.map(m => {
          const smart = getSmartClassification(m.country, projectCountries, lang);
          return (
            <span key={m.id} className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-md px-2 py-0.5 text-xs font-medium text-slate-800 shadow-2xs">
              <span className="font-semibold text-slate-900">{m.name}</span>
              {smart && (
                <span
                  className={`text-[9px] px-1.5 py-0.2 rounded-full uppercase font-bold tracking-wider border inline-flex items-center gap-1 ${smart.badgeClass}`}
                  title={smart.tooltip}
                >
                  <span className={`w-1.5 h-1.5 rounded-full inline-block ${smart.dotClass}`} />
                  {smart.label}
                </span>
              )}
            </span>
          );
        })}
        {extraCount > 0 && (
          <span className="text-[11px] font-bold text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
            +{extraCount} {lang === "es" ? "más" : "more"} ({selectedMfrIds.length} total)
          </span>
        )}
      </div>
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={`w-full min-h-[44px] h-auto justify-between px-3 py-1.5 text-sm font-normal bg-white border-slate-200 shadow-2xs hover:border-blue-300 ${
            selectedMfrIds.length === 0 ? "border-red-300 ring-1 ring-red-100" : ""
          }`}
        >
          <div className="flex-1 pr-2 text-left">{renderTriggerContent()}</div>
          <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[470px] p-3 max-h-[520px] flex flex-col shadow-xl" align="start">
        <div className="pb-2.5 mb-2 border-b border-slate-100 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600 font-semibold">
            <span>{lang === "es" ? "Fabricantes agrupados por país de fábrica" : "Manufacturers grouped by factory country"}</span>
            <span className="text-[11px] text-slate-400 font-normal">
              {selectedMfrIds.length} {lang === "es" ? "de" : "of"} {towerManufacturers.length}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={selectAll}
              className="h-7 text-xs font-semibold text-blue-600 bg-blue-50/50 hover:bg-blue-100 hover:text-blue-700 border-blue-200 cursor-pointer"
            >
              {lang === "es" ? "Seleccionar Todos" : "Select All"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectedMfrIds.length === 0}
              onClick={clearAll}
              className="h-7 text-xs font-semibold text-slate-600 hover:text-red-600 hover:bg-red-50 hover:border-red-200 border-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <X className="h-3.5 w-3.5 mr-1" /> {lang === "es" ? "Deseleccionar Todos" : "Deselect All"}
            </Button>
          </div>
          <div className="relative">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === "es" ? "Buscar fabricante por nombre..." : "Search manufacturer by name..."}
              className="h-8 text-xs pl-8 pr-3 bg-slate-50 border-slate-200"
            />
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-3 pr-1 max-h-[350px]">
          {Object.entries(mfrsByCountry).map(([countryCode, mfrs]) => {
            const countryName = (COUNTRY_NAMES as Record<string, string>)[countryCode] || countryCode;
            const filteredMfrs = mfrs.filter(m => m.name.toLowerCase().includes(search.toLowerCase().trim()));
            if (filteredMfrs.length === 0) return null;

            const allCountrySelected = filteredMfrs.every(m => selectedMfrIds.includes(m.id));
            const selectedInCountry = filteredMfrs.filter(m => selectedMfrIds.includes(m.id)).length;

            return (
              <div key={countryCode} className="border border-slate-200 rounded-lg p-2.5 bg-slate-50/60">
                <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-slate-200/70">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-900">{countryName}</span>
                    <span className="text-[10px] text-slate-500 bg-slate-200/70 px-1.5 py-0.2 rounded font-medium">
                      {countryCode} · {selectedInCountry}/{filteredMfrs.length}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleCountryMfrs(countryCode)}
                    className="h-6 text-[11px] font-semibold text-blue-600 hover:bg-blue-50 px-2 cursor-pointer"
                  >
                    {allCountrySelected 
                      ? (lang === "es" ? "Quitar país" : "Deselect country") 
                      : (lang === "es" ? `+ Todos en ${countryName}` : `+ All in ${countryName}`)}
                  </Button>
                </div>
                <div className="space-y-1">
                  {filteredMfrs.map(m => {
                    const isChecked = selectedMfrIds.includes(m.id);
                    const smart = getSmartClassification(m.country, projectCountries, lang);

                    return (
                      <label
                        key={m.id}
                        className={`flex items-center justify-between px-2 py-1.5 rounded cursor-pointer text-xs transition-all border ${
                          isChecked ? "bg-white border-blue-300 font-medium text-slate-900 shadow-2xs" : "hover:bg-white/80 border-transparent text-slate-700"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() => toggleMfr(m.id)}
                            className="h-3.5 w-3.5"
                          />
                          <span className="font-semibold text-slate-800">{m.name}</span>
                        </div>
                        {smart && (
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded-full uppercase font-bold tracking-wider border inline-flex items-center gap-1 ${smart.badgeClass}`}
                            title={smart.tooltip}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full inline-block ${smart.dotClass}`} />
                            {smart.label}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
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
        const cList = (firstGroup.countries && firstGroup.countries.length > 0)
          ? firstGroup.countries
          : (firstGroup.country ? [firstGroup.country] : []);

        let cLabel = "Global";
        if (cList.includes("GLOBAL")) {
          cLabel = "Global";
        } else if (cList.length > 0) {
          const isAllEurope = REGIONS.Europe && REGIONS.Europe.every(c => cList.includes(c)) && cList.length === REGIONS.Europe.length;
          if (isAllEurope) {
            cLabel = "Europe (CBAM)";
          } else if (cList.length === 1) {
            cLabel = (COUNTRY_NAMES as Record<string, string>)[cList[0]] || cList[0];
          } else {
            const firstC = (COUNTRY_NAMES as Record<string, string>)[cList[0]] || cList[0];
            cLabel = `${firstC} (+${cList.length - 1} ${lang === "es" ? "países" : "countries"})`;
          }
        }

        const extraG = groupings.length > 1 ? ` (+${groupings.length - 1} ${lang === "es" ? "grupos" : "groups"})` : "";
        const mfrIds = firstGroup.towerManufacturerIds || [];
        const firstMfr = towerManufacturers.find(m => mfrIds.includes(m.id));
        const mfrLabel = mfrIds.length === 1 
          ? (firstMfr?.name || "???") 
          : (firstMfr?.name ? `${firstMfr.name} (+${mfrIds.length - 1})` : "???");

        const marketSuffix = newConditions.marketType === "export" ? " [Export]" : newConditions.marketType === "domestic" ? " [Domestic]" : "";
        const typeSuffix = ruleComponentType === "door_frames" ? (lang === "es" ? "Estrategia Marcos" : "Door Frame Strategy") : (lang === "es" ? "Estrategia" : "Strategy");
        autoName = `[${mfrLabel}] ${cLabel}${extraG}${marketSuffix} ${typeSuffix}`;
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
              <span>⭕ {lang === "es" ? "Bridas" : "Flanges"}</span>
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
              <span>🚪 {lang === "es" ? "Marcos de Puerta" : "Door Frames"}</span>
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
          <div className="flex items-center justify-between border-b pb-3 flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-blue-600" />
              <div>
                <h3 className="font-semibold text-lg text-foreground tracking-wide">{t("flanges.rules.conditionsTitle" as never)}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">{t("flanges.rules.conditionsDesc" as never)}</p>
              </div>
            </div>

            {/* Market Type Selector */}
            <div className="flex items-center gap-2">
              <Label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                {lang === "es" ? "Mercado Objetivo:" : "Target Market:"}
              </Label>
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => handleConditionChange("marketType", "any")}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    (rule.conditions.marketType || "any") === "any"
                      ? "bg-white text-slate-800 shadow-2xs font-bold"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  title={lang === "es" ? "Aplica a cualquier proyecto (doméstico o exportación)" : "Applies to any project (domestic or export)"}
                >
                  🌐 {lang === "es" ? "Todos (Dom + Exp)" : "All (Dom + Exp)"}
                </button>
                <button
                  type="button"
                  onClick={() => handleConditionChange("marketType", "export")}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    rule.conditions.marketType === "export"
                      ? "bg-blue-600 text-white shadow-2xs font-bold"
                      : "text-slate-500 hover:text-blue-700"
                  }`}
                  title={lang === "es" ? "Solo aplica a proyectos clasificados como Exportación" : "Only applies to projects classified as Export"}
                >
                  🔵 {lang === "es" ? "Solo Exportación" : "Export Only"}
                </button>
                <button
                  type="button"
                  onClick={() => handleConditionChange("marketType", "domestic")}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    rule.conditions.marketType === "domestic"
                      ? "bg-emerald-600 text-white shadow-2xs font-bold"
                      : "text-slate-500 hover:text-emerald-700"
                  }`}
                  title={lang === "es" ? "Solo aplica a proyectos clasificados como Domésticos" : "Only applies to projects classified as Domestic"}
                >
                  🟢 {lang === "es" ? "Solo Doméstico" : "Domestic Only"}
                </button>
              </div>
            </div>
          </div>
          
          <div className="space-y-5">
            {(() => {
              let groupings = rule.conditions.countryGroupings;
              if (!groupings) {
                 const pCountries = rule.conditions.projectCountry || [];
                 const mfrIds = rule.conditions.towerManufacturerIds || (rule.conditions.towerManufacturerId ? [rule.conditions.towerManufacturerId] : []);
                 if (pCountries.length > 0 || mfrIds.length > 0) {
                   groupings = [{ country: pCountries[0] || "", countries: pCountries, towerManufacturerIds: mfrIds }];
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
                    <Button variant="outline" size="sm" className="h-8 text-xs bg-slate-50 hover:bg-slate-100 text-blue-600 border-blue-200 hover:border-blue-300 cursor-pointer" onClick={() => {
                      const newGroups = [...groupings, { country: "", countries: [], towerManufacturerIds: [] }];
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
                    {groupings.map((group, groupIdx) => {
                      const selectedCountries: string[] = (group.countries && group.countries.length > 0)
                        ? group.countries
                        : (group.country ? [group.country] : []);

                      const handleUpdateCountries = (nextCountries: string[]) => {
                        const newGroups = [...groupings];
                        newGroups[groupIdx] = {
                          ...newGroups[groupIdx],
                          countries: nextCountries,
                          country: nextCountries[0] || "GLOBAL",
                          region: REGIONS.Europe && nextCountries.length === REGIONS.Europe.length && REGIONS.Europe.every(c => nextCountries.includes(c)) ? "Europe" : undefined
                        };
                        handleConditionChange("countryGroupings", newGroups);
                      };

                      const handleUpdateMfrs = (nextMfrs: string[]) => {
                        const newGroups = [...groupings];
                        newGroups[groupIdx] = {
                          ...newGroups[groupIdx],
                          towerManufacturerIds: nextMfrs
                        };
                        handleConditionChange("countryGroupings", newGroups);
                      };

                      return (
                        <div key={groupIdx} className="flex flex-col gap-4 p-4 bg-slate-50/80 rounded-lg border border-slate-200 relative group transition-all hover:border-slate-300 hover:shadow-sm">
                          <Button variant="ghost" size="icon" className="absolute top-2 right-2 h-7 w-7 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-red-500 hover:bg-red-50 transition-all cursor-pointer" onClick={() => {
                            const newGroups = groupings.filter((_, i) => i !== groupIdx);
                            handleConditionChange("countryGroupings", newGroups);
                          }}>
                            <Trash2 className="h-3.5 w-3.5"/>
                          </Button>
                          
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-1 pr-8">
                            {/* Regional Country Selector for this group */}
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <Label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1">
                                  <Globe2 className="h-3 w-3 text-blue-500" />
                                  {t("flanges.rules.projectCountryLabel" as never)}
                                </Label>
                                {selectedCountries.length > 0 && !selectedCountries.includes("GLOBAL") && (
                                  <span className="text-[10px] font-semibold text-blue-600">
                                    {selectedCountries.length} {lang === "es" ? "países" : "countries"}
                                  </span>
                                )}
                              </div>
                              <RegionalCountryPicker
                                selectedCountries={selectedCountries}
                                onChange={handleUpdateCountries}
                                lang={lang}
                              />
                            </div>

                            {/* Grouped Manufacturers Selector with Smart Classification */}
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <Label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1">
                                  <Building2 className="h-3 w-3 text-slate-500" />
                                  {t("flanges.rules.towerManufacturers" as never)}
                                </Label>
                                {group.towerManufacturerIds.length > 0 && (
                                  <span className="text-[10px] font-semibold text-slate-600">
                                    {group.towerManufacturerIds.length} {lang === "es" ? "torreros" : "builders"}
                                  </span>
                                )}
                              </div>
                              <RegionalManufacturerPicker
                                selectedMfrIds={group.towerManufacturerIds}
                                onChange={handleUpdateMfrs}
                                towerManufacturers={towerManufacturers}
                                projectCountries={selectedCountries}
                                lang={lang}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
            {ruleComponentType === "door_frames" ? (
              <div className="p-4 bg-emerald-50/70 border border-emerald-200/80 rounded-xl flex items-center gap-3 text-xs text-emerald-800">
                <DoorOpen className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="font-bold uppercase tracking-wider text-[11px] text-emerald-900">{lang === "es" ? "Marcos de Puerta (Door Frames)" : "Door Frames"}</p>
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
                          <SelectValue placeholder={lang === "es" ? "Seleccionar Región" : "Select Region"} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Global">Global</SelectItem>
                          <SelectItem value="Europe">{lang === "es" ? "Europa" : "Europe"}</SelectItem>
                          <SelectItem value="Asia">{lang === "es" ? "Asia" : "Asia"}</SelectItem>
                          <SelectItem value="North America">{lang === "es" ? "Norteamérica" : "North America"}</SelectItem>
                          <SelectItem value="South America">{lang === "es" ? "Sudamérica" : "South America"}</SelectItem>
                          <SelectItem value="Africa">{lang === "es" ? "África" : "Africa"}</SelectItem>
                          <SelectItem value="Oceania">{lang === "es" ? "Oceanía" : "Oceania"}</SelectItem>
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
                                    <Clock className="h-2.5 w-2.5 text-blue-600" /> {lang === "es" ? "Plazo de Entrega" : "Lead Time"}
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
                                      placeholder={computed.total > 0 ? String(computed.total) : (lang === "es" ? "ej. 17" : "e.g. 17")}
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
